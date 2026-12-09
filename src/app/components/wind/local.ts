/*
 * Local view data, 1–10 km around a place, in Web Mercator.
 * Elevation: AWS Terrain Tiles (terrarium, z12–15, open data, no key).
 * Map: OpenFreeMap vector tiles (OpenMapTiles schema, no key): water, rivers,
 * roads, ski lifts, buildings, peaks and place names.
 * Both are the sources Contour Press uses; the tile decoder follows its code.
 */
const C = 40075016.686;
const D2R = Math.PI / 180;

export interface LocalView { lat: number; lon: number; rangeKm: number; W: number; H: number }
export interface Frame { z: number; mpp: number; scale: number; cx: number; cy: number; W: number; H: number }

/** Mercator frame: metres per screen pixel so the range reaches the nearest edge. */
export function frameFor(v: LocalView, maxZ = 15): Frame {
  const mpp = (v.rangeKm * 1000) / (Math.min(v.W, v.H) / 2);
  const cos = Math.cos(v.lat * D2R);
  // finest zoom whose tiles roughly match the screen, stepping down until the view needs ≤ 30 tiles
  let z = Math.max(8, Math.min(maxZ, Math.round(Math.log2((C * cos) / (256 * mpp)))));
  for (;;) {
    const tileMpp = (C * cos) / (256 * 2 ** z), spanX = (v.W * mpp) / tileMpp / 256, spanY = (v.H * mpp) / tileMpp / 256;
    if ((Math.ceil(spanX) + 1) * (Math.ceil(spanY) + 1) <= 30 || z <= 8) break;
    z--;
  }
  const tileMpp = (C * cos) / (256 * 2 ** z);
  const [cx, cy] = world(v.lat, v.lon, z);
  return { z, mpp, scale: tileMpp / mpp, cx, cy, W: v.W, H: v.H };
}
export function world(lat: number, lon: number, z: number): [number, number] {
  const s = 256 * 2 ** z, l = Math.max(-85, Math.min(85, lat)) * D2R;
  return [((lon + 180) / 360) * s, ((1 - Math.log(Math.tan(l) + 1 / Math.cos(l)) / Math.PI) / 2) * s];
}
export const toScreen = (f: Frame, wx: number, wy: number): [number, number] => [(wx - f.cx) * f.scale + f.W / 2, (wy - f.cy) * f.scale + f.H / 2];
export const toWorld = (f: Frame, x: number, y: number): [number, number] => [f.cx + (x - f.W / 2) / f.scale, f.cy + (y - f.H / 2) / f.scale];

function tileRange(f: Frame, z: number) {
  const k = 2 ** (z - f.z), [x0, y0] = toWorld(f, 0, 0), [x1, y1] = toWorld(f, f.W, f.H);
  return { tx0: Math.floor((x0 * k) / 256), tx1: Math.floor((x1 * k) / 256), ty0: Math.floor((y0 * k) / 256), ty1: Math.floor((y1 * k) / 256), k };
}

async function pixels(blob: Blob) {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(bmp, 0, 0);
  return x.getImageData(0, 0, bmp.width, bmp.height).data;
}

export type Heights = (wx: number, wy: number) => number | null;
const demCache = new Map<string, Promise<Uint8ClampedArray | null>>();
/** Height in metres at a world pixel of the frame's zoom, bilinear; null if the tiles didn't load. */
export async function loadHeights(f: Frame): Promise<{ at: Heights; loaded: number; total: number }> {
  const { tx0, tx1, ty0, ty1 } = tileRange(f, f.z), n = 2 ** f.z;
  const want: [number, number][] = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) want.push([tx, ty]);
  if (want.length > 40) return { at: () => null, loaded: 0, total: want.length };
  const tiles = new Map<string, Uint8ClampedArray>();
  await Promise.all(want.map(async ([tx, ty]) => {
    const key = `${f.z}/${((tx % n) + n) % n}/${ty}`;
    if (!demCache.has(key)) demCache.set(key, fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${key}.png`).then((r) => (r.ok ? r.blob() : Promise.reject())).then(pixels).catch(() => null));
    const d = await demCache.get(key)!;
    if (d) tiles.set(`${tx},${ty}`, d);
  }));
  const px = (gx: number, gy: number) => {
    const t = tiles.get(`${Math.floor(gx / 256)},${Math.floor(gy / 256)}`);
    if (!t) return null;
    const o = ((((gy % 256) + 256) % 256) * 256 + (((gx % 256) + 256) % 256)) * 4;
    return t[o] * 256 + t[o + 1] + t[o + 2] / 256 - 32768;
  };
  const at: Heights = (wx, wy) => {
    const x = wx - 0.5, y = wy - 0.5, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const a = px(i, j), b = px(i + 1, j), c = px(i, j + 1), d = px(i + 1, j + 1);
    if (a === null || b === null || c === null || d === null) return a ?? b ?? c ?? d;
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  };
  return { at, loaded: tiles.size, total: want.length };
}

/* ---------- OpenFreeMap vector tiles (decoder after Contour Press) ---------- */
type Pt = [number, number];
export interface Vec {
  water: Pt[][]; rivers: Pt[][]; streams: Pt[][]; buildings: Pt[][]; wood: Pt[][]; ice: Pt[][];
  roads: Record<"major" | "mid" | "minor" | "path", Pt[][]>; lifts: Pt[][]; rail: Pt[][];
  peaks: { x: number; y: number; name: string; ele: number | null }[]; places: { x: number; y: number; name: string; rank: number; cls: string }[];
}
const TD = new TextDecoder();
class Rd { p = 0; constructor(public b: Uint8Array) {} v() { let r = 0, s = 1, c; do { c = this.b[this.p++]; r += (c & 127) * s; s *= 128; } while (c & 128); return r; } }
function skip(r: Rd, wt: number) { if (wt === 0) r.v(); else if (wt === 1) r.p += 8; else if (wt === 2) { const n = r.v(); r.p += n; } else if (wt === 5) r.p += 4; else throw new Error("wire"); }
interface Layer { name: string; extent: number; keys: string[]; vals: unknown[]; feats: { type: number; tags: number[]; geom: number[] }[] }
function decodeTile(ab: ArrayBuffer) {
  const b = new Uint8Array(ab), r = new Rd(b), out: Record<string, Layer> = {};
  while (r.p < b.length) { const tag = r.v(), f = tag >> 3, wt = tag & 7; if (f === 3 && wt === 2) { const len = r.v(), end = r.p + len; const L = readLayer(r, end); out[L.name] = L; r.p = end; } else skip(r, wt); }
  return out;
}
function readLayer(r: Rd, end: number): Layer {
  const L: Layer = { name: "", extent: 4096, keys: [], vals: [], feats: [] };
  while (r.p < end) { const tag = r.v(), f = tag >> 3, wt = tag & 7;
    if (f === 1) { const n = r.v(); L.name = TD.decode(r.b.subarray(r.p, r.p + n)); r.p += n; }
    else if (f === 2) { const n = r.v(), e = r.p + n; L.feats.push(readFeat(r, e)); r.p = e; }
    else if (f === 3) { const n = r.v(); L.keys.push(TD.decode(r.b.subarray(r.p, r.p + n))); r.p += n; }
    else if (f === 4) { const n = r.v(), e = r.p + n; L.vals.push(readVal(r, e)); r.p = e; }
    else if (f === 5) L.extent = r.v(); else skip(r, wt); }
  return L;
}
function readFeat(r: Rd, end: number) {
  const F = { type: 0, tags: [] as number[], geom: [] as number[] };
  while (r.p < end) { const tag = r.v(), f = tag >> 3, wt = tag & 7;
    if (f === 2 && wt === 2) { const n = r.v(), e = r.p + n; while (r.p < e) F.tags.push(r.v()); }
    else if (f === 3) F.type = r.v();
    else if (f === 4 && wt === 2) { const n = r.v(), e = r.p + n; while (r.p < e) F.geom.push(r.v()); }
    else skip(r, wt); }
  return F;
}
function readVal(r: Rd, end: number): unknown {
  let v: unknown = null;
  while (r.p < end) { const tag = r.v(), f = tag >> 3, wt = tag & 7;
    if (f === 1) { const n = r.v(); v = TD.decode(r.b.subarray(r.p, r.p + n)); r.p += n; }
    else if (f === 2) { v = new DataView(r.b.buffer, r.b.byteOffset + r.p, 4).getFloat32(0, true); r.p += 4; }
    else if (f === 3) { v = new DataView(r.b.buffer, r.b.byteOffset + r.p, 8).getFloat64(0, true); r.p += 8; }
    else if (f === 4 || f === 5) v = r.v();
    else if (f === 6) { const n = r.v(); v = n % 2 ? -(n + 1) / 2 : n / 2; }
    else if (f === 7) v = !!r.v(); else skip(r, wt); }
  return v;
}
const zz = (n: number) => (n >>> 1) ^ -(n & 1);
function geom(g: number[]) {
  const rings: Pt[][] = []; let x = 0, y = 0, cur: Pt[] | null = null, i = 0;
  while (i < g.length) { const c = g[i++], id = c & 7, n = c >> 3;
    if (id === 1 || id === 2) for (let j = 0; j < n; j++) { x += zz(g[i++]); y += zz(g[i++]); if (id === 1) { cur = [[x, y]]; rings.push(cur); } else cur!.push([x, y]); } }
  return rings;
}

let tpl: Promise<string> | null = null;
const vecCache = new Map<string, Promise<Record<string, Layer> | null>>();
/** Map features in screen pixels for the frame. */
export async function loadVector(f: Frame): Promise<Vec | null> {
  tpl ??= fetch("https://tiles.openfreemap.org/planet").then((r) => r.json()).then((j) => j.tiles[0] as string);
  let t: string; try { t = await tpl; } catch { tpl = null; return null; }
  const zv = Math.min(14, f.z), { tx0, tx1, ty0, ty1, k } = tileRange(f, zv), n = 2 ** zv;
  const G: Vec = { water: [], rivers: [], streams: [], buildings: [], wood: [], ice: [], roads: { major: [], mid: [], minor: [], path: [] }, lifts: [], rail: [], peaks: [], places: [] };
  let got = 0;
  const jobs: Promise<void>[] = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const key = `${zv}/${((tx % n) + n) % n}/${ty}`;
    if (!vecCache.has(key)) vecCache.set(key, fetch(t.replace("{z}", String(zv)).replace("{x}", String(((tx % n) + n) % n)).replace("{y}", String(ty)))
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then(async (ab) => { const h = new Uint8Array(ab, 0, 2); if (h[0] === 0x1f && h[1] === 0x8b) ab = await new Response(new Blob([ab]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); return decodeTile(ab); })
      .catch(() => null));
    jobs.push(vecCache.get(key)!.then((T) => {
      if (!T) return; got++;
      const conv = (L: Layer) => (p: Pt): Pt => toScreen(f, ((tx + p[0] / L.extent) * 256) / k, ((ty + p[1] / L.extent) * 256) / k);
      const each = (name: string, fn: (p: Record<string, unknown>, F: Layer["feats"][number], cv: (p: Pt) => Pt) => void) => {
        const L = T[name]; if (!L) return; const cv = conv(L);
        for (const F of L.feats) { const o: Record<string, unknown> = {}; for (let i = 0; i < F.tags.length; i += 2) o[L.keys[F.tags[i]]] = L.vals[F.tags[i + 1]]; fn(o, F, cv); }
      };
      const rings = (F: Layer["feats"][number], cv: (p: Pt) => Pt) => geom(F.geom).map((r) => r.map(cv));
      each("water", (p, F, cv) => { if (F.type === 3 && p.brunnel !== "tunnel") G.water.push(...rings(F, cv)); });
      each("landcover", (p, F, cv) => { if (F.type !== 3) return; if (p.class === "wood") G.wood.push(...rings(F, cv)); if (p.class === "ice") G.ice.push(...rings(F, cv)); });
      each("waterway", (p, F, cv) => { if (F.type === 2 && p.brunnel !== "tunnel") (p.class === "river" || p.class === "canal" ? G.rivers : G.streams).push(...rings(F, cv)); });
      each("building", (_p, F, cv) => { if (F.type === 3) G.buildings.push(...rings(F, cv)); });
      each("transportation", (p, F, cv) => {
        if (F.type !== 2 || p.brunnel === "tunnel") return;
        const c = String(p.class ?? "");
        if (c === "aerialway") return void G.lifts.push(...rings(F, cv));
        if (c === "rail" || c === "transit") return void G.rail.push(...rings(F, cv));
        const bucket = ["motorway", "trunk", "primary"].includes(c) ? "major" : ["secondary", "tertiary"].includes(c) ? "mid" : ["minor", "service"].includes(c) ? "minor" : ["track", "path"].includes(c) ? "path" : null;
        if (bucket) G.roads[bucket].push(...rings(F, cv));
      });
      each("mountain_peak", (p, F, cv) => { const nm = (p["name:latin"] ?? p.name) as string | undefined; if (F.type === 1 && nm) for (const r of geom(F.geom)) { const [x, y] = cv(r[0]); G.peaks.push({ x, y, name: nm, ele: typeof p.ele === "number" ? p.ele : null }); } });
      each("place", (p, F, cv) => { const nm = (p["name:latin"] ?? p.name) as string | undefined; if (F.type === 1 && nm) for (const r of geom(F.geom)) { const [x, y] = cv(r[0]); G.places.push({ x, y, name: nm, rank: Number(p.rank ?? 10), cls: String(p.class ?? "") }); } });
    }));
  }
  await Promise.all(jobs);
  return got ? G : null;
}
