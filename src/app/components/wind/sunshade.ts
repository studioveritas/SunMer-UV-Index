/*
 * Sun and shade on real terrain.
 * Sun position: NOAA / SunCalc approximations, as in Contour Press "contours of light".
 * For every cell of the local height grid: is the sun above the local horizon
 * (ray-marched shadow), how squarely does it hit the slope, and what does that do
 * to UV compared with flat open ground.
 *
 * UV on a slope = UV(flat) × (diffuse + direct × cos(incidence) / sin(sun altitude)).
 * The diffuse share of UV is large (roughly half at mid-sun, more when the sun is low),
 * so shade cuts UV by about half, not to zero. A modelled guide, not a measurement.
 */
const RAD = Math.PI / 180;

export function sunPos(date: Date, lat: number, lon: number) {
  const d = date.valueOf() / 864e5 - 10957.5;
  const M = RAD * (357.5291 + 0.98560028 * d);
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI, e = RAD * 23.4397;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.sin(L) * Math.cos(e), Math.cos(L));
  const H = RAD * (280.16 + 360.9856235 * d) + RAD * lon - ra, phi = RAD * lat;
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  return { az: (az + Math.PI) % (2 * Math.PI), alt }; // az: compass bearing from north, clockwise
}

/** Sunrise, sunset and solar noon (ms) for the day containing t, sampled every 5 minutes. */
export function sunDay(t: number, lat: number, lon: number) {
  const start = t - 14 * 3600e3;
  let rise: number | null = null, set: number | null = null, noon = t, best = -9;
  let prev = sunPos(new Date(start), lat, lon).alt;
  for (let m = 5; m <= 28 * 60; m += 5) {
    const x = start + m * 60e3, a = sunPos(new Date(x), lat, lon).alt;
    if (prev < 0 && a >= 0 && rise === null && x < t + 12 * 3600e3) rise = x;
    if (prev >= 0 && a < 0 && rise !== null && set === null) set = x;
    if (rise !== null && set === null && a > best) { best = a; noon = x; }
    prev = a;
  }
  return { rise, set, noon, maxAlt: best / RAD };
}

export interface Grid { g: Float32Array; gw: number; gh: number; cell: number; mpp: number }

export interface SunField {
  t: number; az: number; alt: number; diffuse: number;
  lit: Uint8Array;          // 1 = direct sun, 0 = shade, per shade cell
  ratio: Float32Array;      // UV relative to flat open ground
  sw: number; sh: number; scell: number;
}

/** Diffuse share of UV: about half at mid sun, rising as the sun gets low. */
export const diffuseShare = (altDeg: number) => Math.min(0.85, Math.max(0.4, 0.4 + 0.45 * (1 - altDeg / 60)));

export function sunField(G: Grid, t: number, lat: number, lon: number): SunField | null {
  const { az, alt } = sunPos(new Date(t), lat, lon);
  if (alt <= 0.5 * RAD) return null;
  const k = 2, sw = Math.ceil(G.gw / k), sh = Math.ceil(G.gh / k), scell = G.cell * k;
  const lit = new Uint8Array(sw * sh), ratio = new Float32Array(sw * sh);
  const sx = Math.sin(az), sy = -Math.cos(az); // screen: x east, y south
  const sinA = Math.sin(alt), tanA = Math.tan(alt), cosA = Math.cos(alt);
  const cellM = G.cell * G.mpp, fd = diffuseShare(alt / RAD);
  let hmax = -Infinity; for (const v of G.g) if (v > hmax) hmax = v;
  const at = (x: number, y: number) => { const i = Math.round(x), j = Math.round(y); return i < 0 || j < 0 || i >= G.gw || j >= G.gh ? NaN : G.g[j * G.gw + i]; };
  for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) {
    const x = i * k, y = j * k, h = at(x, y), o = j * sw + i;
    if (Number.isNaN(h)) { ratio[o] = NaN; continue; }
    // slope normal from the height grid
    const dx = (at(x + 1, y) - at(x - 1, y)) / (2 * cellM), dy = (at(x, y + 1) - at(x, y - 1)) / (2 * cellM);
    const nl = Math.hypot(dx || 0, dy || 0, 1), cosI = ((-(dx || 0)) * sx * cosA + (-(dy || 0)) * sy * cosA + sinA) / nl;
    // shadow: march towards the sun until the ray clears the highest ground
    let shade = cosI <= 0;
    if (!shade) {
      let step = 1.5, d = step;
      while (true) {
        const px = x + sx * d, py = y + sy * d, hp = at(px, py);
        if (Number.isNaN(hp)) break;
        const ray = h + d * cellM * tanA;
        if (hp > ray + 2) { shade = true; break; }
        if (ray > hmax) break;
        d += step; step = Math.min(8, step * 1.08);
      }
    }
    lit[o] = shade ? 0 : 1;
    ratio[o] = shade ? fd * 0.9 : fd + (1 - fd) * Math.max(0, cosI) / sinA;
  }
  return { t, az, alt, diffuse: fd, lit, ratio, sw, sh, scell };
}

const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
/** What the ground is doing at one screen point: height, slope, the way it faces, sun or shade. */
export function probe(G: Grid, S: SunField | null, x: number, y: number) {
  const i = Math.round(x / G.cell), j = Math.round(y / G.cell);
  const at = (a: number, b: number) => (a < 0 || b < 0 || a >= G.gw || b >= G.gh ? NaN : G.g[b * G.gw + a]);
  const h = at(i, j), cellM = G.cell * G.mpp;
  if (Number.isNaN(h)) return null;
  const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * cellM), dy = (at(i, j + 1) - at(i, j - 1)) / (2 * cellM);
  const slope = Math.atan(Math.hypot(dx || 0, dy || 0)) / RAD;
  const aspect = (Math.atan2(-(dx || 0), dy || 0) / RAD + 360) % 360; // downhill direction, compass
  let lit: boolean | null = null, ratio: number | null = null;
  if (S) { const si = Math.min(S.sw - 1, Math.round(i / 2)), sj = Math.min(S.sh - 1, Math.round(j / 2)), o = sj * S.sw + si; lit = !!S.lit[o]; ratio = S.ratio[o]; }
  return { h, slope, faces: slope < 3 ? "flat" : COMPASS[Math.round(aspect / 22.5) % 16], lit, ratio };
}
