"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { contours, cssVar, stream } from "./canvas";
import { frameFor, loadHeights, loadVector, toScreen, toWorld, world, type Frame, type Vec } from "./local";
import { MapSwitch } from "./MapSwitch";
import { MONO_SURVEY, NIGHT_RUN } from "./terrain";
import { probe, sunDay, sunField, sunPos, type Grid, type SunField } from "./sunshade";
import { landWind, windAt } from "./landwind";

export interface LocalPlace {
  slug: string; name: string; lat: number; lon: number; kind: string; wind: number | null; gust: number | null; dir: number | null;
  tz?: string; hours?: { t: number; uv: number; wind?: number | null; dir?: number | null; gust?: number | null }[];
}

const niceStep = (x: number) => { const p = 10 ** Math.floor(Math.log10(x)), m = x / p; return (m < 1.5 ? 1 : m < 2.25 ? 2 : m < 3.5 ? 2.5 : m < 7.5 ? 5 : 10) * p; };
// Reads #rgb, #rrggbb and rgb()/rgba(): browsers may hand back "#fff", which the old reader turned into pure blue.
const hex = (h: string) => {
  const s = h.trim();
  const m = s.match(/^rgba?\(([^)]+)\)/i);
  if (m) return m[1].split(/[ ,/]+/).slice(0, 3).map((v) => Math.round(Number.parseFloat(v)) || 0);
  let x = s.replace("#", "");
  if (x.length === 3 || x.length === 4) x = x.slice(0, 3).split("").map((c) => c + c).join("");
  const n = parseInt(x.slice(0, 6), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255];
};
const mixc = (a: string, b: string, t: number) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",")})`; };
const clock = (t: number, tz?: string) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t));
const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const MAX_PAN_KM = 15;

interface Data { f: Frame; g: Float32Array; gw: number; gh: number; cell: number; vec: Vec | null; lo: number; hi: number; centre: number | null; ok: boolean; pxy: [number, number] }

/** UV on flat open ground at time t, from the place's hourly curve. */
function uvAt(hours: { t: number; uv: number }[] | undefined, t: number) {
  if (!hours?.length) return null;
  const i = hours.findIndex((h) => h.t + 1800e3 > t);
  if (i <= 0) return i === 0 ? hours[0].uv : hours[hours.length - 1].uv;
  const a = hours[i - 1], b = hours[i], f = (t - (a.t + 1800e3)) / 3600e3;
  return a.uv + (b.uv - a.uv) * f;
}

/**
 * Close-up of one place, 1–10 km out: real terrain as SunMer contours or the
 * Contour Press survey sheet. Drag to pan (with momentum), scroll or pinch to
 * change the range, tap the ground to read it. The forecast wind is shaped by
 * the land; the Sun layer shows sun and shade and what that does to UV.
 */
export function LocalMap({ place, rangeKm, displayKm, survey, toggleSurvey, onRange, time }: { place: LocalPlace; rangeKm: number; displayKm: number; survey: boolean; toggleSurvey: () => void; onRange: (km: number) => void; time?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "partial" | "none">("loading");
  const [info, setInfo] = useState<{ step: number } | null>(null);
  const [pan, setPan] = useState({ e: 0, n: 0 });            // metres east / north of the place
  const [drag, setDrag] = useState({ x: 0, y: 0, glide: false }); // live offset in px until new data lands
  const [tap, setTap] = useState<{ x: number; y: number } | null>(null);
  const [sunOn, setSunOn] = useState(time !== undefined);
  // With a shared time, start from it: the server and the browser then render the same text.
  const day = useMemo(() => sunDay(time ?? Date.now(), place.lat, place.lon), [place.lat, place.lon]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sunT, setSunT] = useState(() => {
    if (time !== undefined) return time;
    const now = Date.now();
    if (day.rise && day.set && now > day.rise + 30 * 60e3 && now < day.set - 30 * 60e3) return now;
    return day.noon;
  });
  const [sunTApplied, setSunTApplied] = useState(sunT);
  useEffect(() => { if (time !== undefined) setSunT(time); }, [time]);
  useEffect(() => { const t = setTimeout(() => setSunTApplied(sunT), 120); return () => clearTimeout(t); }, [sunT]);
  // the hour's forecast wind (one timeline) or the wind now
  const hourNow = place.hours?.find((h) => sunTApplied >= h.t && sunTApplied < h.t + 3600e3);
  const wDir = time !== undefined && hourNow?.dir != null ? hourNow.dir : place.dir;
  const wSpd = time !== undefined && hourNow?.wind != null ? hourNow.wind : place.wind;
  const live = useRef({ displayKm, onRange, mpp: 1, pan }); live.current = { ...live.current, displayKm, onRange, pan };

  // 1 · load terrain and map data for this place, range and pan
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    let cancelled = false;
    setState("loading");
    const W = cv.clientWidth || 800, H = cv.clientHeight || 600, f = frameFor({ lat: place.lat, lon: place.lon, rangeKm, W, H });
    const tileMpp = f.mpp * f.scale; f.cx += pan.e / tileMpp; f.cy -= pan.n / tileMpp;
    live.current.mpp = f.mpp;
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
      const [px, py] = world(place.lat, place.lon, f.z), pxy = toScreen(f, px, py), centre = h.at(px, py);
      const ok = miss < g.length * 0.5;
      setData({ f, g, gw, gh, cell, vec, lo, hi, centre, ok, pxy });
      setDrag({ x: 0, y: 0, glide: false });
      setState(ok ? (h.loaded < h.total || !vec ? "partial" : "ok") : "none");
    })();
    return () => { cancelled = true; };
  }, [place.lat, place.lon, rangeKm, pan]);

  const grid: Grid | null = useMemo(() => (data?.ok ? { g: data.g, gw: data.gw, gh: data.gh, cell: data.cell, mpp: data.f.mpp } : null), [data]);
  const landwind = useMemo(() => (grid && wDir !== null ? landWind(grid, wDir) : null), [grid, wDir]);
  const sun = useMemo(() => (grid && sunOn ? sunField(grid, sunTApplied, place.lat, place.lon) : null), [grid, sunOn, sunTApplied, place.lat, place.lon]);

  // 2 · draw: map (and sun) as the background, land-shaped wind on top
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const k = wSpd ?? 0, sp = 0.35 + k / 45;
    const base = (((wDir ?? 0) + 180) * Math.PI) / 180, bx = Math.sin(base), by = -Math.cos(base);
    return stream(cv, {
      count: Math.round((window.innerWidth < 600 ? 520 : 1000) * (survey ? 0.6 : 0.85)),
      alpha: survey ? 0.6 : 0.65,
      field: (x, y, W, H) => {
        if (!landwind) return { vx: bx * sp * 1.5, vy: by * sp * 1.5, k };
        const w = windAt(landwind, x, y, W ?? 800, H ?? 600);
        return { vx: w.vx * sp * 1.5 * w.f, vy: w.vy * sp * 1.5 * w.f, k: k * w.f };
      },
      background: (b, W, H) => {
        b.clearRect(0, 0, W, H);
        const root = document.documentElement.dataset;
        const pal = survey ? (root.look === "sunmer" && root.mode !== "light" ? NIGHT_RUN : MONO_SURVEY) : null;
        const paper = pal?.paper ?? (cssVar(cv, "--paper") || "#0c0c0d");
        b.fillStyle = paper; b.fillRect(0, 0, W, H);
        if (!data) return;
        setInfo(drawLocal(b, W, H, data, pal, cv, place, rangeKm, sun));
      },
    });
  }, [data, survey, place, rangeKm, landwind, sun, wSpd, wDir]);

  // 3 · gestures: drag to pan (momentum), scroll / pinch for range, tap to read the ground
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const { displayKm: d, onRange: set } = live.current; set(d * Math.pow(1.0018, e.deltaY)); };
    const pts = new Map<number, [number, number]>(); let pinch: { d: number; km: number } | null = null;
    let one: { x0: number; y0: number; hist: { x: number; y: number; t: number }[]; moved: boolean } | null = null;
    const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const down = (e: PointerEvent) => {
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { cv.setPointerCapture(e.pointerId); one = { x0: e.clientX, y0: e.clientY, hist: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }], moved: false }; }
      if (pts.size === 2) { pinch = { d: dist(), km: live.current.displayKm }; one = null; setDrag({ x: 0, y: 0, glide: false }); }
    };
    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2 && pinch) { live.current.onRange((pinch.km * pinch.d) / Math.max(10, dist())); return; }
      if (one) {
        const dx = e.clientX - one.x0, dy = e.clientY - one.y0;
        if (!one.moved && Math.hypot(dx, dy) < 6) return; // hysteresis before a drag commits
        one.moved = true; one.hist.push({ x: e.clientX, y: e.clientY, t: e.timeStamp }); if (one.hist.length > 6) one.hist.shift();
        setDrag({ x: dx, y: dy, glide: false }); setTap(null);
      }
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
      if (!one) return;
      const o = one; one = null;
      if (!o.moved) { const r = cv.getBoundingClientRect(); setTap({ x: e.clientX - r.left, y: e.clientY - r.top }); return; }
      const a = o.hist[0], b = o.hist[o.hist.length - 1], dt = Math.max(1, b.t - a.t);
      const vx = ((b.x - a.x) / dt) * 1000, vy = ((b.y - a.y) / dt) * 1000;             // px/s
      const lim = Math.min(cv.clientWidth, cv.clientHeight) * 0.25, real = o.hist.length >= 3 && dt >= 24; // momentum only after a real gesture
      const proj = (v: number) => Math.max(-lim, Math.min(lim, ((v / 1000) * 0.99) / (1 - 0.99))); // momentum, snappy and capped
      const dx = e.clientX - o.x0 + (real ? proj(vx) : 0), dy = e.clientY - o.y0 + (real ? proj(vy) : 0);
      setDrag({ x: dx, y: dy, glide: true });
      const mpp = live.current.mpp, p = live.current.pan;
      let ne = p.e - dx * mpp, nn = p.n + dy * mpp; const d = Math.hypot(ne, nn), max = MAX_PAN_KM * 1000;
      if (d > max) { ne *= max / d; nn *= max / d; }
      setPan({ e: ne, n: nn });
    };
    cv.addEventListener("wheel", wheel, { passive: false });
    cv.addEventListener("pointerdown", down); cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    return () => { cv.removeEventListener("wheel", wheel); cv.removeEventListener("pointerdown", down); cv.removeEventListener("pointermove", move); cv.removeEventListener("pointerup", up); cv.removeEventListener("pointercancel", up); };
  }, []);

  const zoom = rangeKm / displayKm;
  const panned = Math.hypot(pan.e, pan.n) > 30;
  const sunNow = sunPos(new Date(sunT), place.lat, place.lon);
  const uvFlat = uvAt(place.hours, sunT);
  const here = grid && data ? probe(grid, sun, data.pxy[0], data.pxy[1]) : null;
  const read = tap && grid ? probe(grid, sun, tap.x, tap.y) : null;
  const windTxt = landwind && wSpd != null ? `Wind ${Math.round(wSpd)} km/h${time !== undefined ? ` at ${clock(sunTApplied, place.tz)}` : ""} · ${Math.round(wSpd * landwind.minF)}–${Math.round(wSpd * landwind.maxF)} with the terrain` : null;
  const caption = state === "loading" ? "Loading terrain…" : state === "none" ? "Local terrain couldn't load. Check the connection." :
    info ? <>Contours {info.step} m · index {info.step * 5} m{data?.centre != null && <><br />{place.name} {Math.round(data.centre).toLocaleString("en-GB")} m</>}{windTxt && <><br />{windTxt}</>}<br /><span>AWS Terrain Tiles{data?.vec ? " · OpenFreeMap" : ""} · wind and sun modelled</span></> : null;

  return (
    <>
      <canvas ref={ref} className="wind-canvas local-canvas" style={{ transform: zoom !== 1 || drag.x || drag.y ? `translate(${drag.x}px, ${drag.y}px) scale(${zoom})` : undefined, transition: drag.glide ? "transform .45s cubic-bezier(.2,.9,.25,1)" : "none" }}
        aria-label={`${place.name}, ${displayKm.toFixed(1)} km around, ${survey ? "survey map" : "terrain contours"} with today's wind shaped by the land${sunOn ? `, sun and shade at ${clock(sunT, place.tz)}` : ""}. Drag to move, scroll to change range, tap to read the ground.`} role="img" />
      <MapSwitch on={survey} toggle={toggleSurvey} caption={caption} />

      {read && tap && (
        <div className="probe" style={{ left: tap.x, top: tap.y }} role="status">
          <b>{Math.round(read.h).toLocaleString("en-GB")} m</b>
          <span>{read.faces === "flat" ? "Flat" : `Faces ${read.faces} · ${Math.round(read.slope)}°`}</span>
          {read.lit !== null && <span className={read.lit ? "sun-y" : "sun-n"}>{read.lit ? "In sun" : "In shade"}{uvFlat !== null && read.ratio !== null ? ` · UV ${(uvFlat * read.ratio).toFixed(1)}` : ""}{read.ratio !== null ? ` (×${read.ratio.toFixed(1)})` : ""}</span>}
          {read.lit === null && <span className="hint">Turn on Sun to see light here</span>}
          <button type="button" aria-label="Close" onClick={() => setTap(null)}>×</button>
        </div>
      )}

      <div className="local-tools">
        {panned && <button type="button" className="lt-btn" onClick={() => { setPan({ e: 0, n: 0 }); setTap(null); }}>⌖ Recentre on {place.name}</button>}
        <div className={`sunbox${sunOn ? " on" : ""}`}>
          <button type="button" role="switch" aria-checked={sunOn} className="map-switch" onClick={() => setSunOn(!sunOn)}>
            <span className="sw-track" aria-hidden><span className="sw-knob" /></span><span>Sun &amp; shade</span>
          </button>
          {sunOn && day.rise && day.set && (
            <>
              {time === undefined ? (
                <label className="sun-row">
                  <span className="sun-t">{clock(sunT, place.tz)}</span>
                  <input type="range" min={day.rise} max={day.set} step={5 * 60e3} value={sunT} onChange={(e) => setSunT(+e.target.value)} aria-label="Time of day for sun and shade" aria-valuetext={clock(sunT, place.tz)} />
                </label>
              ) : (
                <p className="sun-row"><span className="sun-t">{clock(sunT, place.tz)}</span><span className="sun-follow">Follows the plan above</span></p>
              )}
              <p className="sun-read">
                Sun {Math.round((sunNow.alt * 180) / Math.PI)}° high, from the {COMPASS[Math.round(((sunNow.az * 180) / Math.PI) / 22.5) % 16]}
                {uvFlat !== null && <> · UV {uvFlat.toFixed(1)} on open flat ground</>}
                {here && here.lit !== null && <><br />{place.name}: {here.lit ? "in sun" : "in shade"}{uvFlat !== null && here.ratio !== null ? `, UV ≈ ${(uvFlat * here.ratio).toFixed(1)}` : ""}</>}
                {place.kind === "ski" && <><br /><span>Snow reflects up to 80% more UV on top of this.</span></>}
              </p>
              <p className="sun-key"><i className="k-hot" /> More UV than flat <i className="k-shade" /> Shade (about half)</p>
            </>
          )}
          {sunOn && (!day.rise || !day.set) && <p className="sun-read">The sun doesn&apos;t rise or set today here.</p>}
        </div>
      </div>
    </>
  );
}

function drawLocal(b: CanvasRenderingContext2D, W: number, H: number, d: Data, P: typeof MONO_SURVEY | null, cv: HTMLCanvasElement, place: LocalPlace, rangeKm: number, sun: SunField | null) {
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
  // sun and shade: shade cooled, slopes that take more UV than flat ground warmed
  if (sun) {
    const dark = P ? P.dark : document.documentElement.dataset.mode !== "light";
    const img = new ImageData(sun.sw, sun.sh), q = img.data;
    for (let o = 0; o < sun.sw * sun.sh; o++) {
      const r = sun.ratio[o], p = o * 4;
      if (Number.isNaN(r)) continue;
      if (!sun.lit[o]) { q[p] = dark ? 8 : 34; q[p + 1] = dark ? 18 : 52; q[p + 2] = dark ? 40 : 38; q[p + 3] = dark ? 150 : 90; }
      else if (r > 1.05) { const a = Math.min(1, (r - 1.05) / 0.9); q[p] = 242; q[p + 1] = 104; q[p + 2] = 63; q[p + 3] = Math.round(a * (dark ? 120 : 80)); }
    }
    const off = document.createElement("canvas"); off.width = sun.sw; off.height = sun.sh; off.getContext("2d")!.putImageData(img, 0, 0);
    b.save(); b.imageSmoothingQuality = "high"; b.drawImage(off, 0, 0, sun.sw * sun.scell, sun.sh * sun.scell); b.restore();
  }
  const poly = (rs: [number, number][][], fill?: string, stroke?: string, w = 1) => {
    if (!rs.length) return; b.beginPath();
    for (const r of rs) r.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y)));
    if (fill) { b.fillStyle = fill; b.fill("nonzero"); } // one fill for all tiles: overlapping tile edges paint once
    if (stroke) { b.strokeStyle = stroke; b.lineWidth = w; b.stroke(); }
  };
  const lines = (rs: [number, number][][], stroke: string, w: number, dash?: number[]) => { if (!rs.length) return; b.save(); if (dash) b.setLineDash(dash); b.beginPath(); for (const r of rs) r.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y))); b.strokeStyle = stroke; b.lineWidth = w; b.lineCap = "round"; b.lineJoin = "round"; b.stroke(); b.restore(); };
  const water = P ? (P.dark ? "#0b2236" : "#cfe0e6") : mixc(paper, "#5b9fb0", 0.3);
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
    lines(vec.rivers, P ? (P.dark ? "rgba(110,160,210,.7)" : "rgba(60,110,150,.75)") : mixc(paper, "#3f8798", 0.55), 1.4);
    lines(vec.streams, P ? (P.dark ? "rgba(110,160,210,.45)" : "rgba(60,110,150,.5)") : mixc(paper, "#3f8798", 0.38), 0.7);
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
  for (let k = ringKm; k <= rangeKm * 1.45 + Math.hypot(d.pxy[0] - W / 2, d.pxy[1] - H / 2) / pxPerKm; k += ringKm) { const R = k * pxPerKm; b.beginPath(); b.arc(d.pxy[0], d.pxy[1], R, 0, 7); b.stroke(); b.fillText(`${k} km`, d.pxy[0], d.pxy[1] - R - 3); }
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
  const [cx, cy] = d.pxy;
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
