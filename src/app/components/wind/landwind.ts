/*
 * Wind shaped by the land: a simple terrain model over the forecast wind.
 *  · Deflection: air blowing straight up a steep slope is turned to run along it.
 *  · Channelling: low ground between slopes pulls the flow along the valley.
 *  · Exposure: high ground and crests speed up, valley floors slow down.
 *  · Shelter: ground just downwind of a higher ridge is sheltered.
 * Illustrative, not a flow simulation: it shows where wind is likely stronger or
 * calmer than the forecast for the spot, so gust advice lines up with the map.
 */
import type { Grid } from "./sunshade";

export interface WindGrid { vx: Float32Array; vy: Float32Array; f: Float32Array; ww: number; wh: number; wcell: number; maxF: number; minF: number }

export function landWind(G: Grid, dirDeg: number): WindGrid | null {
  const k = 4, ww = Math.ceil(G.gw / k), wh = Math.ceil(G.gh / k), wcell = G.cell * k;
  const vx = new Float32Array(ww * wh), vy = new Float32Array(ww * wh), f = new Float32Array(ww * wh);
  const r = ((dirDeg + 180) * Math.PI) / 180, ux = Math.sin(r), uy = -Math.cos(r); // direction the air moves
  const at = (x: number, y: number) => { const i = Math.round(x), j = Math.round(y); return i < 0 || j < 0 || i >= G.gw || j >= G.gh ? NaN : G.g[j * G.gw + i]; };
  let sum = 0, n = 0, lo = Infinity, hi = -Infinity;
  for (const v of G.g) if (!Number.isNaN(v)) { sum += v; n++; if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!n) return null;
  const mean = sum / n, half = Math.max(30, (hi - lo) / 2), cellM = G.cell * G.mpp;
  const span = 3; // gradient over ±3 cells: smooth enough to read valleys, not every bump
  const upwindM = Math.min(900, Math.max(200, half * 1.5)); // how far upwind to look for sheltering ground
  let maxF = 0, minF = 9;
  for (let j = 0; j < wh; j++) for (let i = 0; i < ww; i++) {
    const x = i * k, y = j * k, h = at(x, y), o = j * ww + i;
    if (Number.isNaN(h)) { vx[o] = ux; vy[o] = uy; f[o] = 1; continue; }
    const gx = (at(x + span, y) - at(x - span, y)) / (2 * span * cellM) || 0, gy = (at(x, y + span) - at(x, y - span)) / (2 * span * cellM) || 0;
    const s = Math.hypot(gx, gy), nx = s ? gx / s : 0, ny = s ? gy / s : 0;
    let wx = ux, wy = uy;
    // deflection: take away much of the uphill component on steep ground
    const up = wx * nx + wy * ny;
    if (up > 0) { const b = 0.85 * Math.min(1, s * 2.2) * up; wx -= b * nx; wy -= b * ny; }
    // channelling: on low ground, lean along the contour (valley axis)
    const rel = Math.max(-1, Math.min(1, (h - mean) / half));
    if (rel < 0 && s > 0.08) {
      let tx = -ny, ty = nx; if (tx * ux + ty * uy < 0) { tx = -tx; ty = -ty; }
      const c = Math.min(0.7, -rel * 0.8);
      wx = wx * (1 - c) + tx * c; wy = wy * (1 - c) + ty * c;
    }
    const wl = Math.hypot(wx, wy) || 1; wx /= wl; wy /= wl;
    // exposure and shelter
    let F = 1 + 0.55 * Math.max(0, rel) - 0.35 * Math.max(0, -rel);
    let shelter = 0;
    for (let d = 120; d <= upwindM; d += 120) {
      const px = x - (ux * d) / cellM, py = y - (uy * d) / cellM, hp = at(px, py);
      if (Number.isNaN(hp)) break;
      const ang = Math.atan2(hp - h, d) * 57.3;
      if (ang > shelter) shelter = ang;
    }
    if (shelter > 8) F *= Math.max(0.35, 1 - (shelter - 8) / 30);
    if (up > 0.2 && rel > 0.2) F *= 1 + 0.25 * Math.min(1, s); // windward slope near the top
    vx[o] = wx; vy[o] = wy; f[o] = F;
    if (F > maxF) maxF = F; if (F < minF) minF = F;
  }
  return { vx, vy, f, ww, wh, wcell, maxF, minF };
}

/** Sample the land wind at normalised canvas coordinates (0–1). */
export function windAt(Wg: WindGrid, x: number, y: number, W: number, H: number) {
  const i = Math.min(Wg.ww - 1, Math.max(0, Math.round((x * W) / Wg.wcell))), j = Math.min(Wg.wh - 1, Math.max(0, Math.round((y * H) / Wg.wcell))), o = j * Wg.ww + i;
  return { vx: Wg.vx[o], vy: Wg.vy[o], f: Wg.f[o] };
}
