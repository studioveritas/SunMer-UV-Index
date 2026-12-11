"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Arrow, Pill } from "./parts";
import { WHO, compass, coverWindow, fmtTime, type DayHour, type DayPlace } from "./client";
import { GroundMap } from "./GroundMap";

export function uvAt(hours: DayHour[], t: number) {
  const i = hours.findIndex((h) => h.t + 1800e3 > t);
  if (i <= 0) return i === 0 ? hours[0].uv : hours[hours.length - 1]?.uv ?? 0;
  const a = hours[i - 1], b = hours[i], f = (t - (a.t + 1800e3)) / 3600e3;
  return Math.round((a.uv + (b.uv - a.uv) * f) * 10) / 10;
}
export const hourAt = (hours: DayHour[], t: number) => hours.find((h) => t >= h.t && t < h.t + 3600e3) ?? hours[hours.length - 1];

/**
 * Plan your day: the day's UV as nested contour lines (a hill of light) with one
 * time control. The readings, the plan and the ground map below all follow it:
 * one timeline for UV, wind, rain, sun and shade.
 */
export function PlaceDay({ place, now }: { place: DayPlace; now: number }) {
  // UV that reaches the face: water, sand and snow reflect it back up
  const hours = useMemo(() => place.hours.map((h) => ({ ...h, uv: Math.round(h.uv * place.face * 10) / 10 })), [place]);
  const t0 = hours[0]?.t ?? now, t1 = (hours[hours.length - 1]?.t ?? now) + 3600e3;
  const clampT = (x: number) => Math.min(t1 - 60e3, Math.max(t0, x));
  const [t, setRaw] = useState(() => clampT(now));
  const setT = (x: number) => setRaw(clampT(x));
  useEffect(() => { setRaw(clampT(Date.now())); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- start at the visitor's now, not the cached page's
  if (!hours.length) return null;

  const uv = uvAt(hours, t), h = hourAt(hours, t);
  const up = place.sunrise !== null && place.sunset !== null && t >= place.sunrise && t <= place.sunset;
  const leftMin = up ? Math.round((place.sunset! - t) / 60e3) : null;
  const cover = coverWindow(hours);
  const inBest = place.best && t >= place.best.from && t < place.best.to;

  return (
    <section className="placeday" aria-label="Plan your day">
      <header className="dl-head">
        <p className="lab-k">Plan your day · one timeline for UV, wind, rain, sun and shade</p>
        <h2 className="dl-title">{place.name}<span>, at <time>{fmtTime(t, place.tz)}</time></span></h2>
      </header>

      <Hill hours={hours} t={t} setT={setT} place={{ ...place, hours }} />

      <div className="dl-now" aria-live="polite">
        <div className="dl-big">
          <span className="lab-k">UV at {fmtTime(t, place.tz)}{place.kind !== "city" && place.face !== 1 ? " · on your face" : ""}</span>
          <strong>{uv}</strong>
          <span className="lab-s">{WHO(uv)}{uv >= 3 ? " · cover up" : ""}</span>
        </div>
        <div className="dl-grid">
          <div className="lab-tile">
            <span className="lab-k">Daylight</span>
            <strong>{leftMin === null ? (place.sunrise !== null && t < place.sunrise ? "Before sunrise" : "After dark") : leftMin >= 60 ? `${Math.floor(leftMin / 60)} h ${leftMin % 60}′` : `${leftMin}′`}</strong>
            <span className="lab-s">{place.sunrise !== null && place.sunset !== null ? leftMin !== null ? `left · sunset ${fmtTime(place.sunset, place.tz)}` : t < place.sunrise ? `Sunrise ${fmtTime(place.sunrise, place.tz)}` : `Sunset was ${fmtTime(place.sunset, place.tz)}` : "–"}</span>
          </div>
          <div className="lab-tile">
            <span className="lab-k">Wind</span>
            <strong className="with-arrow"><Arrow dir={h?.dir ?? null} size={26} />{h?.wind == null ? "–" : Math.round(h.wind)}<small>km/h</small></strong>
            <span className="lab-s">{compass(h?.dir ?? null)} · gusts {h?.gust == null ? "–" : Math.round(h.gust)}</span>
          </div>
          <div className="lab-tile">
            <span className="lab-k">Rain</span>
            <strong>{(h?.rain ?? 0) < 0.1 ? "Dry" : `${h!.rain!.toFixed(1)}`}{(h?.rain ?? 0) >= 0.1 && <small>mm</small>}</strong>
            <span className="lab-s">Chance {h?.pop == null ? "–" : `${Math.round(h.pop)}%`}</span>
          </div>
          <div className="lab-tile">
            <span className="lab-k">Air</span>
            <strong>{h?.temp == null ? "–" : `${Math.round(h.temp)}°`}</strong>
            <span className="lab-s">{inBest ? "Inside the best window" : place.best ? `Best ${fmtTime(place.best.from, place.tz)}–${fmtTime(place.best.to, place.tz)}` : ""}</span>
          </div>
        </div>
      </div>

      <div className="lab-card dl-plan">
        <p className="lab-k">The plan</p>
        <p className="lab-line">
          {place.best ? <>Go <b>{fmtTime(place.best.from, place.tz)}–{fmtTime(place.best.to, place.tz)}</b>: {place.best.label.toLowerCase()}. </> : null}
          {cover ? <>Cover up <b>{fmtTime(cover.from, place.tz)}–{fmtTime(cover.to, place.tz)}</b>, when UV is 3 or more. </> : <>UV stays under 3 all day. </>}
          {place.rainToday >= 0.1 ? <>{place.rainToday} mm of rain in total.</> : <>No rain expected.</>}
        </p>
        <div className="plan-acts">
          {place.best && <button type="button" className="lab-btn" onClick={() => setT(place.best!.from + 1800e3)}>Jump to best window</button>}
          <button type="button" className="lab-btn ghost" onClick={() => setT(Date.now())}>Back to now</button>
        </div>
        {place.verdict && <p className="lab-s">Right now: <Pill level={place.verdict.level}>{place.verdict.label}</Pill></p>}
      </div>

      <GroundMap place={place} time={t} />
    </section>
  );
}

/** Nested contour lines of the day's UV, a scrubber laid on top. */
function Hill({ hours, t, setT, place }: { hours: DayHour[]; t: number; setT: (t: number) => void; place: DayPlace }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(1000);
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(300, Math.round(el.clientWidth))));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  const H = W < 600 ? 260 : 320, base = H - 52, top = 30;
  const t0 = hours[0]?.t ?? 0, t1 = (hours[hours.length - 1]?.t ?? 0) + 3600e3;
  const x = (tt: number) => ((tt - t0) / (t1 - t0)) * W;
  const max = Math.max(3, ...hours.map((h) => h.uv));
  const ref = useRef<SVGSVGElement>(null);
  const pts = useMemo(() => {
    const out: [number, number][] = [];
    for (let k = 0; k <= 120; k++) { const tt = t0 + ((t1 - t0) * k) / 120; out.push([x(tt), uvAt(hours, tt)]); }
    return out;
  }, [hours, t0, t1, W]); // eslint-disable-line react-hooks/exhaustive-deps
  const rings = 14;
  const path = (f: number) => "M" + pts.map(([px, u]) => `${px.toFixed(1)} ${(base - (u / max) * (base - top) * f).toFixed(1)}`).join(" L");
  const at = x(t), uNow = uvAt(hours, t), yNow = base - (uNow / max) * (base - top);
  const three = base - (3 / max) * (base - top);
  const fromPointer = (cx: number) => { const r = ref.current!.getBoundingClientRect(); setT(t0 + ((cx - r.left) / r.width) * (t1 - t0)); };
  const fmt = (tt: number) => new Intl.DateTimeFormat("en-GB", { timeZone: place.tz, hour: "2-digit", hourCycle: "h23" }).format(new Date(tt));
  return (
    <div className="hill-wrap" ref={wrap}>
      <svg ref={ref} className="hill" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"
        role="slider" tabIndex={0} aria-label="Time of day" aria-valuemin={t0} aria-valuemax={t1} aria-valuenow={t} aria-valuetext={fmtTime(t, place.tz)}
        onPointerDown={(e) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); fromPointer(e.clientX); }}
        onPointerMove={(e) => { if (e.buttons) fromPointer(e.clientX); }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 3600e3 : 900e3;
          if (e.key === "ArrowRight") { setT(t + step); e.preventDefault(); }
          if (e.key === "ArrowLeft") { setT(t - step); e.preventDefault(); }
          if (e.key === "Home") setT(t0);
          if (e.key === "End") setT(t1);
        }}>
        {place.best && <rect x={x(place.best.from)} y={top - 20} width={x(place.best.to) - x(place.best.from)} height={base - top + 20} className="hill-best" />}
        {Array.from({ length: rings }, (_, i) => (i + 1) / rings).map((f, i) => (
          <path key={f} d={path(f)} className={i === rings - 1 ? "hill-ridge" : i % 4 === 3 ? "hill-major" : "hill-minor"} />
        ))}
        {max >= 3 && <><line x1="0" x2={W} y1={three} y2={three} className="hill-three" /><text x="6" y={three - 6} className="hill-lbl">UV 3 · cover up above</text></>}
        <line x1="0" x2={W} y1={base} y2={base} className="lab-axis" />
        {hours.filter((h) => h.hour % (W < 600 ? 3 : 2) === 0).map((h) => <text key={h.t} x={x(h.t) + 3} y={base + 22} className="hill-tick">{fmt(h.t)}</text>)}
        {place.best && <text x={x(place.best.from) + 6} y={top - 6} className="hill-lbl best">Best window</text>}
        <line x1={at} x2={at} y1={top - 20} y2={base + 30} className="hill-cursor" />
        <circle cx={at} cy={yNow} r="9" className="hill-sun" />
        <rect x={at - 26} y={base + 30} width="52" height="20" rx="10" className="hill-thumb" />
        <text x={at} y={base + 44} textAnchor="middle" className="hill-thumb-t">{fmtTime(t, place.tz)}</text>
      </svg>
      <p className="lab-s hill-help">Drag across the hill, or use ← → (shift for whole hours). Each line is a contour of today&apos;s UV; the sun marks the moment.</p>
    </div>
  );
}
