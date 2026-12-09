"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { contours, cssVar, fbm, stream, bandColours, bandOf } from "./canvas";
import { MONO_SURVEY, NIGHT_RUN, drawSurvey, europeSampler, loadEurope, terrariumSampler, type Geo, type Sampler } from "./terrain";

const PREF = "sunmer:maplayer";
/** One choice for every map on the site, remembered on this device. */
function useSurvey(): [boolean, () => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => { try { setOn(localStorage.getItem(PREF) === "survey"); } catch {} };
    read(); window.addEventListener(PREF, read);
    return () => window.removeEventListener(PREF, read);
  }, []);
  const toggle = () => { try { localStorage.setItem(PREF, on ? "wind" : "survey"); } catch {} setOn(!on); window.dispatchEvent(new Event(PREF)); };
  return [on, toggle];
}

export interface MapPoint { slug: string; href: string; name: string; lat: number; lon: number; dir: number | null; wind: number | null; gust: number | null }

/**
 * Regional wind map. Places sit at their real latitude and longitude; the flow
 * between them is interpolated from their forecasts (inverse-distance weighting
 * of the wind vectors). Dots are coloured by gusts. Tap a dot to open it.
 */
export function WindMap({ points, terrain = 0.5, label, onSelect, selected }: { points: MapPoint[]; terrain?: number; label: string; onSelect?: (slug: string) => void; selected?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sel = useRef(selected);
  sel.current = selected;
  const router = useRouter();
  const [survey, toggleSurvey] = useSurvey();
  const [geoData, setGeo] = useState<Geo | null>(null);
  const [fine, setFine] = useState<Sampler | null>(null);
  const [step, setStep] = useState<number | null>(null);
  useEffect(() => { if (survey && !geoData) loadEurope().then(setGeo).catch(() => setStep(-1)); }, [survey, geoData]);
  useEffect(() => {
    const cv = ref.current;
    const pts = points.filter((p) => p.dir !== null && p.wind !== null);
    if (!cv || !pts.length) return;
    let la0 = Math.min(...pts.map((p) => p.lat)), la1 = Math.max(...pts.map((p) => p.lat)), lo0 = Math.min(...pts.map((p) => p.lon)), lo1 = Math.max(...pts.map((p) => p.lon));
    const pla = (la1 - la0) * 0.18 + 0.4, plo = (lo1 - lo0) * 0.12 + 0.6; la0 -= pla; la1 += pla; lo0 -= plo; lo1 += plo;
    const k = Math.cos((((la0 + la1) / 2) * Math.PI) / 180);
    const geo = (W: number, H: number) => { const s = Math.min(W / ((lo1 - lo0) * k), H / (la1 - la0)); return { s, ox: (W - (lo1 - lo0) * k * s) / 2, oy: (H - (la1 - la0) * s) / 2 }; };
    const proj = (lat: number, lon: number, W: number, H: number) => { const g = geo(W, H); return [g.ox + (lon - lo0) * k * g.s, g.oy + (la1 - lat) * g.s] as const; };
    const vec = pts.map((p) => { const r = (((p.dir as number) + 180) * Math.PI) / 180; return { ...p, u: Math.sin(r) * (p.wind as number), v: -Math.cos(r) * (p.wind as number) }; });
    const field = (x: number, y: number, W: number, H: number) => {
      let su = 0, sv = 0, sw = 0;
      for (const p of vec) {
        const [px, py] = proj(p.lat, p.lon, W, H);
        const d2 = (px - x * W) ** 2 + (py - y * H) ** 2 + 400;
        const w = 1 / d2; su += p.u * w; sv += p.v * w; sw += w;
      }
      const u = su / sw, v = sv / sw, m = Math.hypot(u, v) || 1, sp = 0.22 + m / 60;
      return { vx: (u / m) * sp * 1.6, vy: (v / m) * sp * 1.6, k: m };
    };
    const land = survey && geoData;
    if (land) {
      const { s, ox, oy } = geo(cv.clientWidth || 800, cv.clientHeight || 500), W = cv.clientWidth || 800, H = cv.clientHeight || 500;
      const ext = { la1: la1 + oy / s, la0: la1 + oy / s - H / s, lo0: lo0 - ox / (k * s), lo1: lo0 - ox / (k * s) + W / (k * s) };
      terrariumSampler(ext, W).then((f) => { if (f) setFine(() => f); });
    }
    return stream(cv, {
      count: Math.round((window.innerWidth < 600 ? 650 : 1300) * (land ? 0.55 : 1)),
      alpha: land ? 0.6 : 1,
      field,
      background: (b, W, H) => {
        b.clearRect(0, 0, W, H);
        if (land) {
          const { s, ox, oy } = geo(W, H), root = document.documentElement.dataset;
          const pal = root.look === "sunmer" && root.mode !== "light" ? NIGHT_RUN : MONO_SURVEY;
          setStep(drawSurvey(b, W, H, { la0, la1, lo0, lo1, k, s, ox, oy }, geoData, fine ?? europeSampler(geoData), pal));
          return;
        }
        const major = cssVar(cv, "--contour-major") || "rgba(242,104,63,.34)", minor = cssVar(cv, "--contour-minor") || "rgba(242,104,63,.12)";
        const lv: number[] = [];
        for (let v = 0.28; v < 0.78; v += 0.06 / Math.max(0.3, terrain)) lv.push(v);
        contours(b, W, H, (x, y) => fbm(x * 5 * (W / H), y * 5, 31), lv, (i) => (i % 3 === 0 ? major : minor), (i) => (i % 3 === 0 ? 1.1 : 0.7));
      },
      overlay: (ctx, W, H) => {
        const cols = bandColours(cv), paper = cssVar(cv, "--paper") || "#000", ink = cssVar(cv, "--ink") || "#fff";
        for (const p of pts) {
          const [x, y] = proj(p.lat, p.lon, W, H);
          ctx.fillStyle = paper; ctx.beginPath(); ctx.arc(x, y, 6.5, 0, 7); ctx.fill();
          ctx.fillStyle = cols[bandOf(p.gust ?? p.wind ?? 0)]; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fill();
          if (p.slug === sel.current) {
            ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke();
            ctx.font = "600 12px 'IBM Plex Mono', monospace"; ctx.textBaseline = "middle"; ctx.lineWidth = 4;
            ctx.strokeStyle = paper; ctx.strokeText(p.name, x + 15, y); ctx.fillStyle = ink; ctx.fillText(p.name, x + 15, y);
          }
        }
        if (W > 520) {
          ctx.font = "500 11px 'IBM Plex Mono', monospace"; ctx.textBaseline = "middle"; ctx.lineWidth = 3;
          const placed: [number, number][] = [];
          for (const p of pts) {
            const [x, y] = proj(p.lat, p.lon, W, H);
            if (placed.some(([a, b]) => Math.abs(a - x) < 84 && Math.abs(b - y) < 14)) continue;
            placed.push([x, y]); ctx.strokeStyle = paper; ctx.strokeText(p.name, x + 9, y); ctx.fillStyle = ink; ctx.fillText(p.name, x + 9, y);
          }
        }
      },
    });
  }, [points, terrain, survey, geoData, fine]);
  const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const cv = ref.current; if (!cv) return;
    const r = cv.getBoundingClientRect(), W = r.width, H = r.height, pts = points.filter((p) => p.dir !== null);
    let la0 = Math.min(...pts.map((p) => p.lat)), la1 = Math.max(...pts.map((p) => p.lat)), lo0 = Math.min(...pts.map((p) => p.lon)), lo1 = Math.max(...pts.map((p) => p.lon));
    const pla = (la1 - la0) * 0.18 + 0.4, plo = (lo1 - lo0) * 0.12 + 0.6; la0 -= pla; la1 += pla; lo0 -= plo; lo1 += plo;
    const k = Math.cos((((la0 + la1) / 2) * Math.PI) / 180), s = Math.min(W / ((lo1 - lo0) * k), H / (la1 - la0)), ox = (W - (lo1 - lo0) * k * s) / 2, oy = (H - (la1 - la0) * s) / 2;
    let best: MapPoint | null = null, bd = 26;
    for (const p of pts) { const d = Math.hypot(ox + (p.lon - lo0) * k * s - (e.clientX - r.left), oy + (la1 - p.lat) * s - (e.clientY - r.top)); if (d < bd) { bd = d; best = p; } }
    if (best) { if (onSelect) onSelect(best.slug); else router.push(best.href); }
  };
  return (
    <>
      <canvas ref={ref} className="wind-canvas" data-survey={survey || undefined} onClick={onClick} aria-label={survey ? `${label} Survey map of the land underneath.` : label} role="img" />
      <div className="map-layer">
        <button type="button" role="switch" aria-checked={survey} className="map-switch" onClick={toggleSurvey}>
          <span className="sw-track" aria-hidden><span className="sw-knob" /></span>
          <span>Survey map</span>
        </button>
        {survey && (
          <p className="map-layer-cap">
            {step === -1 ? "Terrain unavailable" : step ? <>Contours {step.toLocaleString("en-GB")} m · index {(step * 5).toLocaleString("en-GB")} m<br /><span>{fine ? "AWS Terrain Tiles" : "shadedrelief.com"} · Natural Earth</span></> : "Loading terrain…"}
          </p>
        )}
      </div>
    </>
  );
}
