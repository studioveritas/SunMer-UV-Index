"use client";

import { useEffect, useRef, useState } from "react";
import { contours, cssVar, fbm, stream } from "./canvas";
import { frameFor, loadHeights, loadVector, toWorld, type Frame, type Vec } from "./local";
import { MapSwitch } from "./MapSwitch";
import { MONO_SURVEY, NIGHT_RUN } from "./terrain";

export interface LocalPlace { slug: string; name: string; lat: number; lon: number; kind: string; wind: number | null; gust: number | null; dir: number | null }

const niceStep = (x: number) => { const p = 10 ** Math.floor(Math.log10(x)), m = x / p; return (m < 1.5 ? 1 : m < 2.25 ? 2 : m < 3.5 ? 2.5 : m < 7.5 ? 5 : 10) * p; };
const hex = (h: string) => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const mixc = (a: string, b: string, t: number) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",")})`; };

interface Data { f: Frame; g: Float32Array; gw: number; gh: number; cell: number; vec: Vec | null; lo: number; hi: number; centre: number | null; ok: boolean }

/**
 * Close-up of one place, 1–10 km out. Real terrain as SunMer contour lines,
 * or the Contour Press survey sheet; the place's forecast wind flows over it.
 * Scroll or pinch to change the range.
 */
export function LocalMap({ place, rangeKm, displayKm, survey, toggleSurvey, onRange }: { place: LocalPlace; rangeKm: number; displayKm: number; survey: boolean; toggleSurvey: () => void; onRange: (km: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "partial" | "none">("loading");
  const [info, setInfo] = useState<{ step: number; centre: number | null } | null>(null);
  const live = useRef({ displayKm, onRange }); live.current = { displayKm, onRange };

  // 1 · load terrain and map data for this place and range
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    let cancelled = false;
    setState("loading");
    const W = cv.clientWidth || 800, H = cv.clientHeight || 600, f = frameFor({ lat: place.lat, lon: place.lon, rangeKm, W, H });
    (async () => {
      const [h, vec] = await Promise.all([loadHeights(f), loadVector(f)]);
      if (cancelled) return;
      const cell = 3, gw = Math.ceil(W / cell) + 1, gh = Math.ceil(H / cell) + 1, g = new Float32Array(gw * gh);
      let lo = Infinity, hi = -Infinity, miss = 0;
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
        const [wx, wy] = toWorld(f, i * cell, j * cell), e = h.at(wx, wy);
        if (e === null) { g[j * gw + i] = NaN; miss++; continue; }
        g[j * gw + i] = e; if (e < lo) lo = e; if (e > hi) hi = e;
      }
      const [cx, cy] = toWorld(f, W / 2, H / 2), centre = h.at(cx, cy);
      const ok = miss < g.length * 0.5;
      setData({ f, g, gw, gh, cell, vec, lo, hi, centre, ok });
      setState(ok ? (h.loaded < h.total || !vec ? "partial" : "ok") : "none");
    })();
    return () => { cancelled = true; };
  }, [place.lat, place.lon, rangeKm]);

  // 2 · draw: map as the background, wind on top
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const r = (((place.dir ?? 0) + 180) * Math.PI) / 180, k = place.wind ?? 0, sp = 0.35 + k / 45;
    return stream(cv, {
      count: Math.round((window.innerWidth < 600 ? 520 : 1000) * (survey ? 0.6 : 0.85)),
      alpha: survey ? 0.55 : 0.6,
      field: (x, y) => { const a = r + (fbm(x * 3, y * 3, 7) - 0.5) * 0.7; return { vx: Math.sin(a) * sp * 1.5, vy: -Math.cos(a) * sp * 1.5, k }; },
      background: (b, W, H) => {
        b.clearRect(0, 0, W, H);
        const root = document.documentElement.dataset;
        const pal = survey ? (root.look === "sunmer" && root.mode !== "light" ? NIGHT_RUN : MONO_SURVEY) : null;
        const paper = pal?.paper ?? (cssVar(cv, "--paper") || "#0c0c0d");
        b.fillStyle = paper; b.fillRect(0, 0, W, H);
        if (!data) return;
        setInfo(drawLocal(b, W, H, data, pal, cv, place, rangeKm));
      },
    });
  }, [data, survey, place, rangeKm]);

  // 3 · scroll and pinch change the range (instant scale, data follows)
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const { displayKm: d, onRange: set } = live.current; set(d * Math.pow(1.0018, e.deltaY)); };
    const pts = new Map<number, [number, number]>(); let start: { d: number; km: number } | null = null;
    const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const down = (e: PointerEvent) => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) start = { d: dist(), km: live.current.displayKm }; };
    const move = (e: PointerEvent) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2 && start) live.current.onRange((start.km * start.d) / Math.max(10, dist())); };
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); if (pts.size < 2) start = null; };
    cv.addEventListener("wheel", wheel, { passive: false });
    cv.addEventListener("pointerdown", down); cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    return () => { cv.removeEventListener("wheel", wheel); cv.removeEventListener("pointerdown", down); cv.removeEventListener("pointermove", move); cv.removeEventListener("pointerup", up); cv.removeEventListener("pointercancel", up); };
  }, []);

  const zoom = rangeKm / displayKm;
  const caption = state === "loading" ? "Loading terrain…" : state === "none" ? "Local terrain couldn't load. Check the connection." :
    info ? <>Contours {info.step} m · index {info.step * 5} m{info.centre !== null && <><br />{place.name} {Math.round(info.centre).toLocaleString("en-GB")} m</>}<br /><span>AWS Terrain Tiles{data?.vec ? " · OpenFreeMap" : ""}</span></> : null;
  return (
    <>
      <canvas ref={ref} className="wind-canvas local-canvas" style={{ transform: zoom !== 1 ? `scale(${zoom})` : undefined }} aria-label={`${place.name}, ${displayKm.toFixed(1)} km around, ${survey ? "survey map" : "terrain contours"} with today's wind`} role="img" />
      <MapSwitch on={survey} toggle={toggleSurvey} caption={caption} />
    </>
  );
}

function drawLocal(b: CanvasRenderingContext2D, W: number, H: number, d: Data, P: typeof MONO_SURVEY | null, cv: HTMLCanvasElement, place: LocalPlace, rangeKm: number) {
  const { g, gw, gh, cell, f, vec } = d;
  const ink = P?.ink ?? (cssVar(cv, "--ink") || "#f5f3f0"), paper = P?.paper ?? (cssVar(cv, "--paper") || "#0c0c0d");
  const m = (t: number) => mixc(paper, ink, t);
  const accent = "#E2512F";
  const field = (x: number, y: number) => { const fx = x * (W / cell), fy = y * (H / cell), i = Math.min(gw - 2, Math.floor(fx)), j = Math.min(gh - 2, Math.floor(fy)), ax = fx - i, ay = fy - j, o = j * gw + i;
    const v = (g[o] * (1 - ax) + g[o + 1] * ax) * (1 - ay) + (g[o + gw] * (1 - ax) + g[o + gw + 1] * ax) * ay; return Number.isNaN(v) ? -1e9 : v; };

  // hillshade (survey only): Contour Press light from the north-west
  {
    const img = new ImageData(gw, gh), px = img.data, pa = hex(paper), ik = hex(ink), cellM = cell * f.mpp, ex = 1.5;
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const o = j * gw + i, q = o * 4, e = g[o];
      if (Number.isNaN(e)) { px[q + 3] = 0; continue; }
      const dx = (g[j * gw + Math.min(gw - 1, i + 1)] - g[j * gw + Math.max(0, i - 1)]) / (2 * cellM), dy = (g[Math.min(gh - 1, j + 1) * gw + i] - g[Math.max(0, j - 1) * gw + i]) / (2 * cellM);
      const nx = -dx * ex, ny = -dy * ex, sh = Math.max(0, (nx * -0.5 + ny * -0.5 + Math.SQRT1_2) / Math.hypot(nx, ny, 1));
      const dark = P ? P.dark : document.documentElement.dataset.mode !== "light" && document.documentElement.dataset.look === "sunmer", amt = P ? 1 : 0.3;
      const t = (dark ? 0.08 + Math.max(-0.08, Math.min(1, (sh - 0.55) / 0.45)) * 0.36 : Math.min(1, Math.max(0, (Math.SQRT1_2 - sh) / Math.SQRT1_2 * 1.25)) * 0.5) * amt;
      px[q] = pa[0] + (ik[0] - pa[0]) * t; px[q + 1] = pa[1] + (ik[1] - pa[1]) * t; px[q + 2] = pa[2] + (ik[2] - pa[2]) * t; px[q + 3] = 255;
    }
    const off = document.createElement("canvas"); off.width = gw; off.height = gh; off.getContext("2d")!.putImageData(img, 0, 0);
    b.save(); b.imageSmoothingQuality = "high"; b.drawImage(off, 0, 0, gw * cell, gh * cell); b.restore();
  }
  const poly = (rs: [number, number][][], fill?: string, stroke?: string, w = 1) => {
    if (!rs.length) return; b.beginPath();
    for (const r of rs) r.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y)));
    if (fill) { b.fillStyle = fill; b.fill("evenodd"); }
    if (stroke) { b.strokeStyle = stroke; b.lineWidth = w; b.stroke(); }
  };
  const lines = (rs: [number, number][][], stroke: string, w: number, dash?: number[]) => { if (!rs.length) return; b.save(); if (dash) b.setLineDash(dash); b.beginPath(); for (const r of rs) r.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y))); b.strokeStyle = stroke; b.lineWidth = w; b.lineCap = "round"; b.lineJoin = "round"; b.stroke(); b.restore(); };
  const water = P ? (P.dark ? "#0b2236" : "#cfe0e6") : mixc(paper, "#4aa3df", 0.22);
  if (vec && P) { poly(vec.wood, P.dark ? "rgba(124,134,145,.10)" : "rgba(21,21,21,.05)"); poly(vec.ice, P.dark ? "rgba(255,255,255,.10)" : "rgba(255,255,255,.55)"); }
  if (vec) poly(vec.water, water); // fill only: the sea is cut along tile edges, outlines would draw a grid

  // contours: about 14 lines over the relief in view, bold index every fifth
  const relief = Math.max(20, d.hi - Math.max(0, d.lo)), step = Math.max(5, niceStep(relief / 24));
  const lv: number[] = []; for (let l = Math.ceil(Math.max(0.5, d.lo) / step) * step; l < d.hi && lv.length < 120; l += step) lv.push(l);
  const isIdx = (i: number) => Math.round(lv[i] / step) % 5 === 0;
  if (P) contours(b, W, H, field, lv, (i) => (isIdx(i) ? m(P.dark ? 0.95 : 0.8) : m(P.dark ? 0.62 : 0.42)), (i) => (isIdx(i) ? 1.2 : 0.6));
  else {
    contours(b, W, H, field, lv, (i) => (isIdx(i) ? "rgba(242,104,63,.9)" : "rgba(242,104,63,.42)"), (i) => (isIdx(i) ? 1.5 : 0.8));
  }

  if (vec) {
    lines(vec.rivers, P ? (P.dark ? "rgba(110,160,210,.7)" : "rgba(60,110,150,.75)") : mixc(paper, "#4aa3df", 0.5), 1.4);
    lines(vec.streams, P ? (P.dark ? "rgba(110,160,210,.45)" : "rgba(60,110,150,.5)") : mixc(paper, "#4aa3df", 0.35), 0.7);
    if (P) {
      if (rangeKm <= 4) poly(vec.buildings, m(P.dark ? 0.35 : 0.5));
      lines(vec.roads.path, m(0.55), 0.7, [3, 3]);
      lines(vec.roads.minor, m(0.6), 1.6); lines(vec.roads.minor, paper, 0.7);
      lines(vec.roads.mid, m(0.75), 2.6); lines(vec.roads.mid, P.dark ? m(0.3) : "#fff", 1.5);
      lines(vec.roads.major, m(0.85), 3.4); lines(vec.roads.major, P.dark ? m(0.45) : "#f6e7c8", 2.2);
      lines(vec.rail, m(0.8), 1.2, [6, 3]);
    }
    // ski lifts: SunMer orange with towers
    lines(vec.lifts, accent, 1.4);
    b.fillStyle = accent; for (const r of vec.lifts) for (const [x, y] of r) { b.beginPath(); b.arc(x, y, 1.8, 0, 7); b.fill(); }
  }

  // distance rings from the place, labelled
  const pxPerKm = 1000 / f.mpp, ringKm = niceStep(rangeKm / 2.2);
  b.save(); b.setLineDash([2, 5]); b.strokeStyle = P ? m(0.55) : mixc(paper, ink, 0.4); b.lineWidth = 0.9;
  b.font = "500 10px 'IBM Plex Mono', monospace"; b.fillStyle = P ? m(0.75) : mixc(paper, ink, 0.6); b.textAlign = "center"; b.textBaseline = "bottom";
  for (let k = ringKm; k <= rangeKm * 1.45; k += ringKm) { const R = k * pxPerKm; b.beginPath(); b.arc(W / 2, H / 2, R, 0, 7); b.stroke(); b.fillText(`${k} km`, W / 2, H / 2 - R - 3); }
  b.restore();

  // peaks and places
  b.font = "500 10.5px 'IBM Plex Mono', monospace"; b.textBaseline = "middle"; b.lineWidth = 3;
  const halo = (t: string, x: number, y: number, col: string) => { b.strokeStyle = paper; b.strokeText(t, x, y); b.fillStyle = col; b.fillText(t, x, y); };
  if (vec) {
    const placed: [number, number][] = [];
    const free = (x: number, y: number, w: number) => { if (x < 6 || y < 14 || x + w > W - 6 || y > H - 30) return false; if (placed.some(([a, c]) => Math.abs(a - x) < w && Math.abs(c - y) < 14)) return false; placed.push([x, y]); return true; };
    for (const p of vec.peaks.filter((q) => q.x > 0 && q.x < W && q.y > 0 && q.y < H).sort((a, c) => (c.ele ?? 0) - (a.ele ?? 0)).slice(0, 18)) {
      const t = p.ele ? `${p.name} ${Math.round(p.ele).toLocaleString("en-GB")}` : p.name;
      if (!free(p.x, p.y, t.length * 6.3)) continue;
      b.fillStyle = P ? m(0.85) : ink; b.beginPath(); b.moveTo(p.x, p.y - 5); b.lineTo(p.x + 4.5, p.y + 3); b.lineTo(p.x - 4.5, p.y + 3); b.closePath(); b.fill();
      halo(t, p.x + 7, p.y, P ? m(0.85) : mixc(paper, ink, 0.8));
    }
    b.font = "600 11.5px 'IBM Plex Mono', monospace";
    for (const p of vec.places.filter((q) => q.x > 0 && q.x < W && q.y > 0 && q.y < H).sort((a, c) => a.rank - c.rank).slice(0, 14)) {
      if (p.name === place.name || !free(p.x, p.y, p.name.length * 7)) continue;
      halo(p.name, p.x - (p.name.length * 3.4), p.y, P ? m(0.9) : ink);
    }
  }

  // the place
  const cx = W / 2, cy = H / 2;
  b.fillStyle = paper; b.beginPath(); b.arc(cx, cy, 9, 0, 7); b.fill();
  b.fillStyle = accent; b.beginPath(); b.arc(cx, cy, 6, 0, 7); b.fill();
  b.strokeStyle = accent; b.lineWidth = 1.5; b.beginPath(); b.arc(cx, cy, 15, 0, 7); b.stroke();
  b.font = "700 13px 'IBM Plex Mono', monospace"; b.lineWidth = 4;
  halo(`${place.name}${d.centre !== null ? ` · ${Math.round(d.centre).toLocaleString("en-GB")} m` : ""}`, cx + 20, cy, P ? P.ink : ink);

  // scale bar and north
  const want = rangeKm * 0.5, nice = niceStep(want), len = nice * pxPerKm, bx = W - len - 18, by = H - 22;
  b.fillStyle = P ? m(0.85) : ink; b.fillRect(bx, by, len / 2, 3); b.fillStyle = P ? m(0.35) : mixc(paper, ink, 0.35); b.fillRect(bx + len / 2, by, len / 2, 3);
  b.font = "500 10px 'IBM Plex Mono', monospace"; b.textBaseline = "bottom"; b.textAlign = "right"; b.fillStyle = P ? m(0.85) : ink; b.fillText(`${nice} km`, bx + len, by - 3); b.textAlign = "left";
  b.beginPath(); b.moveTo(W - 22, 52); b.lineTo(W - 16, 66); b.lineTo(W - 22, 62); b.lineTo(W - 28, 66); b.closePath(); b.fill();
  b.textAlign = "center"; b.textBaseline = "top"; b.fillText("N", W - 22, 70); b.textAlign = "left";
  return { step, centre: d.centre };
}
