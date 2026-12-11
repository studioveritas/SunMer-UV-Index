/*
 * Survey layer for the wind maps, after Contour Press (Mono Survey and Night Run looks):
 * hillshade lit from the north-west, contour lines at a "nice" interval with a
 * bold index contour every fifth line, sea, lakes and rivers, a graticule and a scale bar.
 *
 * Data: a baked European elevation grid (public domain, shadedrelief.com) with
 * Natural Earth coast, lakes and rivers. For regional maps (under ~14° wide) the
 * browser also tries AWS Terrain Tiles (terrarium, the source Contour Press and
 * SunMer Tap use) for sharper relief, and falls back to the baked grid.
 */
import { contours } from "./canvas";

type LL = [number, number];
export interface Geo { bbox: [number, number, number, number]; land: LL[][]; lakes: LL[][]; rivers: LL[][]; source: string; dem: { w: number; h: number; m: Float32Array } }
export interface View { la0: number; la1: number; lo0: number; lo1: number; k: number; s: number; ox: number; oy: number }
export type Sampler = (lat: number, lon: number) => number;

const decode = (d: Uint8ClampedArray, i: number) => d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768;

async function pixels(src: string | Blob) {
  const blob = typeof src === "string" ? await (await fetch(src)).blob() : src;
  const bmp = await createImageBitmap(blob);
  const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(bmp, 0, 0);
  return { w: bmp.width, h: bmp.height, d: x.getImageData(0, 0, bmp.width, bmp.height).data };
}

let europe: Promise<Geo> | null = null;
/** The baked European layer, loaded once per page. */
export function loadEurope(): Promise<Geo> {
  europe ??= (async () => {
    const [meta, img] = await Promise.all([fetch("/geo/europe.json").then((r) => r.json()), pixels("/geo/europe-dem.png")]);
    const m = new Float32Array(img.w * img.h);
    for (let i = 0; i < m.length; i++) m[i] = decode(img.d, i * 4);
    return { ...meta, dem: { w: img.w, h: img.h, m } } as Geo;
  })();
  return europe;
}

export function europeSampler(g: Geo): Sampler {
  const [lo0, la0, lo1, la1] = g.bbox, { w, h, m } = g.dem;
  return (lat, lon) => {
    const x = Math.min(w - 1.001, Math.max(0, ((lon - lo0) / (lo1 - lo0)) * w - 0.5));
    const y = Math.min(h - 1.001, Math.max(0, ((la1 - lat) / (la1 - la0)) * h - 0.5));
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, o = j * w + i;
    return (m[o] * (1 - fx) + m[o + 1] * fx) * (1 - fy) + (m[o + w] * (1 - fx) + m[o + w + 1] * fx) * fy;
  };
}

const tileCache = new Map<string, Promise<Sampler | null>>();
/** Sharper relief for a regional view from AWS Terrain Tiles; null if they can't be reached. */
export function terrariumSampler(v: { la0: number; la1: number; lo0: number; lo1: number }, widthPx: number): Promise<Sampler | null> {
  const span = v.lo1 - v.lo0;
  if (span > 14) return Promise.resolve(null);
  const z = Math.max(4, Math.min(9, Math.round(Math.log2((360 / span) * (widthPx / 256) * 0.7))));
  const key = [z, v.la0, v.la1, v.lo0, v.lo1].map((x) => x.toFixed(2)).join("|");
  if (!tileCache.has(key)) tileCache.set(key, (async () => {
    const n = 2 ** z, world = 256 * n;
    const px = (lat: number, lon: number): LL => {
      const l = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
      return [((lon + 180) / 360) * world, ((1 - Math.log(Math.tan(l) + 1 / Math.cos(l)) / Math.PI) / 2) * world];
    };
    const [x0, y0] = px(v.la1, v.lo0), [x1, y1] = px(v.la0, v.lo1);
    const tx0 = Math.floor(x0 / 256), tx1 = Math.floor(x1 / 256), ty0 = Math.max(0, Math.floor(y0 / 256)), ty1 = Math.min(n - 1, Math.floor(y1 / 256));
    if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 30) return null;
    const tiles = new Map<string, { d: Uint8ClampedArray }>();
    let ok = 0;
    await Promise.all(Array.from({ length: (tx1 - tx0 + 1) * (ty1 - ty0 + 1) }, async (_, k) => {
      const tx = tx0 + (k % (tx1 - tx0 + 1)), ty = ty0 + Math.floor(k / (tx1 - tx0 + 1));
      try {
        const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${((tx % n) + n) % n}/${ty}.png`, { mode: "cors" });
        if (!r.ok) return;
        tiles.set(`${tx},${ty}`, await pixels(await r.blob())); ok++;
      } catch { /* offline or blocked: fall back */ }
    }));
    if (ok < (tx1 - tx0 + 1) * (ty1 - ty0 + 1)) return null;
    return (lat: number, lon: number) => {
      const [gx, gy] = px(lat, lon), t = tiles.get(`${Math.floor(gx / 256)},${Math.floor(gy / 256)}`);
      if (!t) return 0;
      return decode(t.d, ((Math.floor(gy) & 255) * 256 + (Math.floor(gx) & 255)) * 4);
    };
  })());
  return tileCache.get(key)!;
}

/* ---------- Palettes: Contour Press looks, mapped to the SunMer modes ---------- */
// Reads #rgb, #rrggbb and rgb()/rgba(): browsers may hand back "#fff", which the old reader turned into pure blue.
const hex = (h: string) => {
  const s = h.trim();
  const m = s.match(/^rgba?\(([^)]+)\)/i);
  if (m) return m[1].split(/[ ,/]+/).slice(0, 3).map((v) => Math.round(Number.parseFloat(v)) || 0);
  let x = s.replace("#", "");
  if (x.length === 3 || x.length === 4) x = x.slice(0, 3).split("").map((c) => c + c).join("");
  const n = parseInt(x.slice(0, 6), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255];
};
const mix = (a: string, b: string, t: number) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",")})`; };
export interface SurveyPal { name: string; paper: string; ink: string; accent: string; dark: boolean }
export const MONO_SURVEY: SurveyPal = { name: "Mono Survey", paper: "#F2F1EC", ink: "#151515", accent: "#E2512F", dark: false };
export const NIGHT_RUN: SurveyPal = { name: "Night Run", paper: "#050C15", ink: "#7C8691", accent: "#FF4826", dark: true };

const niceStep = (x: number) => { const p = 10 ** Math.floor(Math.log10(x)), m = x / p; return (m < 1.5 ? 1 : m < 2.25 ? 2 : m < 3.5 ? 2.5 : m < 7.5 ? 5 : 10) * p; };

/**
 * Draw the survey sheet under the wind. Returns the contour interval in metres
 * (for the map's caption).
 */
export function drawSurvey(ctx: CanvasRenderingContext2D, W: number, H: number, v: View, geo: Geo, sample: Sampler, P: SurveyPal): number {
  const proj = (lat: number, lon: number): LL => [v.ox + (lon - v.lo0) * v.k * v.s, v.oy + (v.la1 - lat) * v.s];
  const inv = (x: number, y: number): LL => [v.la1 - (y - v.oy) / v.s, v.lo0 + (x - v.ox) / (v.k * v.s)];
  const m = (t: number) => mix(P.paper, P.ink, t);

  // 1 · height grid at ~3 px
  const c = 3, gw = Math.ceil(W / c) + 1, gh = Math.ceil(H / c) + 1, g = new Float32Array(gw * gh);
  let max = 0;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const [la, lo] = inv(i * c, j * c), e = sample(la, lo); g[j * gw + i] = e; if (e > max) max = e; }

  // 2 · paper, then hillshade (Contour Press: light from the north-west, exaggerated to the scale)
  ctx.fillStyle = P.paper; ctx.fillRect(0, 0, W, H);
  const metresPerCell = (c / v.s) * 111320;
  const ex = Math.max(2, Math.min(40, metresPerCell / 900));
  const img = new ImageData(gw, gh), d = img.data, pap = hex(P.paper), ink = hex(P.ink), water = hex(P.dark ? "#01050b" : "#dfe6e8");
  const Lx = -0.5, Ly = -0.5, Lz = Math.SQRT1_2;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const o = j * gw + i, e = g[o], q = o * 4;
    if (e <= 0) { d[q] = water[0]; d[q + 1] = water[1]; d[q + 2] = water[2]; d[q + 3] = P.dark ? 235 : 200; continue; }
    const dx = (g[j * gw + Math.min(gw - 1, i + 1)] - g[j * gw + Math.max(0, i - 1)]) / (2 * metresPerCell);
    const dy = (g[Math.min(gh - 1, j + 1) * gw + i] - g[Math.max(0, j - 1) * gw + i]) / (2 * metresPerCell);
    const nx = -dx * ex, ny = -dy * ex, nl = Math.hypot(nx, ny, 1), sh = Math.max(0, (nx * Lx + ny * Ly + Lz) / nl);
    let t: number, col: number[];
    if (!P.dark) { t = Math.min(1, Math.max(0, (Math.SQRT1_2 - sh) / Math.SQRT1_2 * 1.25)) * 0.55; col = ink; }
    else { t = 0.16 + Math.max(-0.12, Math.min(1, (sh - 0.55) / 0.45)) * 0.62; col = ink; } // Night Run: land lifted, lit slopes catch the light
    const low = Math.min(1, e / 2500) * (P.dark ? 0.14 : 0.06); // a whisper of height tint
    d[q] = pap[0] + (col[0] - pap[0]) * (t + low); d[q + 1] = pap[1] + (col[1] - pap[1]) * (t + low); d[q + 2] = pap[2] + (col[2] - pap[2]) * (t + low); d[q + 3] = 255;
  }
  const off = document.createElement("canvas"); off.width = gw; off.height = gh; off.getContext("2d")!.putImageData(img, 0, 0);
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(off, 0, 0, gw * c, gh * c); ctx.restore();

  // 3 · contours: about 14 lines over the highest ground in view, bold index every fifth
  const step = Math.max(50, niceStep(Math.max(200, max) / 14));
  const field = (x: number, y: number) => { const fx = x * (W / c), fy = y * (H / c), i = Math.min(gw - 2, Math.floor(fx)), j = Math.min(gh - 2, Math.floor(fy)), ax = fx - i, ay = fy - j, o = j * gw + i;
    return (g[o] * (1 - ax) + g[o + 1] * ax) * (1 - ay) + (g[o + gw] * (1 - ax) + g[o + gw + 1] * ax) * ay; };
  const levels: number[] = []; for (let l = step; l < max && levels.length < 60; l += step) levels.push(l);
  contours(ctx, W, H, field, levels, (i) => ((i + 1) % 5 === 0 ? m(P.dark ? 0.95 : 0.78) : m(P.dark ? 0.55 : 0.38)), (i) => ((i + 1) % 5 === 0 ? 1.15 : 0.55));

  // 4 · water: lakes, rivers, coast
  const path = (r: LL[], close: boolean) => { ctx.beginPath(); r.forEach(([lo, la], n) => { const [x, y] = proj(la, lo); if (n) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); if (close) ctx.closePath(); };
  ctx.fillStyle = `rgb(${water.join(",")})`; ctx.strokeStyle = m(0.7); ctx.lineWidth = 0.7;
  for (const r of geo.lakes) { path(r, true); ctx.fill(); ctx.stroke(); }
  ctx.strokeStyle = P.dark ? "rgba(120,160,200,.45)" : "rgba(70,110,140,.55)"; ctx.lineWidth = 0.7;
  for (const r of geo.rivers) { path(r, false); ctx.stroke(); }
  ctx.strokeStyle = m(0.85); ctx.lineWidth = 1.1;
  for (const r of geo.land) { path(r, true); ctx.stroke(); }

  // 5 · graticule with edge labels (Mono Survey grid)
  const [laTop, loLeft] = inv(0, 0), [laBot, loRight] = inv(W, H), span = loRight - loLeft;
  const gs = span > 30 ? 5 : span > 12 ? 2 : span > 5 ? 1 : 0.5;
  ctx.save(); ctx.setLineDash([2, 4]); ctx.strokeStyle = m(0.3); ctx.lineWidth = 0.6;
  ctx.font = "500 9.5px 'IBM Plex Mono', monospace"; ctx.fillStyle = m(0.6); ctx.textBaseline = "top";
  for (let lo = Math.ceil(loLeft / gs) * gs; lo <= loRight; lo += gs) { const [x] = proj(0, lo); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); ctx.fillText(`${Math.abs(+lo.toFixed(1))}°${lo < 0 ? "W" : "E"}`, x + 3, 4); }
  for (let la = Math.ceil(laBot / gs) * gs; la <= laTop; la += gs) { const [, y] = proj(la, 0); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); ctx.fillText(`${+la.toFixed(1)}°N`, 4, y + 3); }
  ctx.restore();

  // 6 · scale bar, bottom right
  const kmPerPx = (111.32 * v.k) / (v.k * v.s);
  const want = kmPerPx * Math.min(140, W * 0.18), nice = [10, 20, 25, 50, 100, 200, 250, 500, 1000].reduce((b, x) => (Math.abs(x - want) < Math.abs(b - want) ? x : b));
  const len = nice / kmPerPx, bx = W - len - 18, by = H - 22;
  ctx.fillStyle = m(0.85); ctx.fillRect(bx, by, len / 2, 3); ctx.fillStyle = m(0.35); ctx.fillRect(bx + len / 2, by, len / 2, 3);
  ctx.strokeStyle = m(0.85); ctx.lineWidth = 0.8; ctx.strokeRect(bx, by, len, 3);
  ctx.font = "500 9.5px 'IBM Plex Mono', monospace"; ctx.fillStyle = m(0.85); ctx.textBaseline = "bottom"; ctx.textAlign = "right";
  ctx.fillText(`${nice} km`, bx + len, by - 3); ctx.textAlign = "left"; ctx.fillText("0", bx, by - 3);
  return step;
}
