"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Arrow, Pill } from "./parts";
import { KIND_LABEL, SKIN, WHO, burnFrom, compass, coverWindow, fmtTime, type LabHour, type LabPlace } from "./client";

const GROUPS = [{ id: "city", label: "Cities" }, { id: "sea", label: "Sea" }, { id: "ski", label: "Snow" }] as const;
const groupOf = (p: LabPlace) => (p.kind === "city" ? "city" : p.kind === "ski" ? "ski" : "sea");

function uvAt(hours: LabHour[], t: number) {
  const i = hours.findIndex((h) => h.t + 1800e3 > t);
  if (i <= 0) return i === 0 ? hours[0].uv : hours[hours.length - 1]?.uv ?? 0;
  const a = hours[i - 1], b = hours[i], f = (t - (a.t + 1800e3)) / 3600e3;
  return Math.round((a.uv + (b.uv - a.uv) * f) * 10) / 10;
}
const hourAt = (hours: LabHour[], t: number) => hours.find((h) => t >= h.t && t < h.t + 3600e3) ?? hours[hours.length - 1];

/**
 * Direction B, "Day Line". One place, one day, one control. The day's UV is
 * drawn as nested contour lines, a hill of light; drag the scrubber (or use
 * the arrow keys) and every reading below answers for that moment.
 */
export function DayLine({ places, now, initial }: { places: LabPlace[]; now: number; initial: string }) {
  const [slug, setSlug] = useState(initial);
  const place = places.find((p) => p.slug === slug) ?? places[0];
  const [group, setGroup] = useState<string>(groupOf(place));
  const hours = place.hours;
  const t0 = hours[0]?.t ?? now, t1 = (hours[hours.length - 1]?.t ?? now) + 3600e3;
  const [t, setT] = useState(() => Math.min(t1 - 60e3, Math.max(t0, now)));
  const [skin, setSkin] = useState(1);
  const clampT = (x: number) => Math.min(t1 - 60e3, Math.max(t0, x));
  const pick = (s: string) => { const p = places.find((x) => x.slug === s)!; setSlug(s); const a = p.hours[0]?.t ?? now, b = (p.hours[p.hours.length - 1]?.t ?? now) + 3600e3; setT(Math.min(b - 60e3, Math.max(a, now))); };

  const uv = uvAt(hours, t), h = hourAt(hours, t);
  const burn = burnFrom(hours, t, SKIN[skin].med);
  const cover = coverWindow(hours);
  const inBest = place.best && t >= place.best.from && t < place.best.to;
  const list = places.filter((p) => groupOf(p) === group).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="dayline">
      <div className="dl-picker">
        <div className="seg-chips" role="group" aria-label="Kind of place">
          {GROUPS.map((g) => (
            <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => { setGroup(g.id); const first = places.filter((p) => groupOf(p) === g.id).sort((a, b) => (b.uvMax ?? 0) - (a.uvMax ?? 0))[0]; if (first) pick(first.slug); }}>{g.label}</button>
          ))}
        </div>
        <label className="field-pick">
          <span className="sr">Place</span>
          <select value={place.slug} onChange={(e) => pick(e.target.value)}>
            {list.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
          </select>
        </label>
      </div>

      <header className="dl-head">
        <p className="lab-k">{KIND_LABEL[place.kind]} · {place.region ? `${place.region}, ` : ""}{place.country}</p>
        <h1 className="dl-title">{place.name}<span>, at <time>{fmtTime(t, place.tz)}</time></span></h1>
      </header>

      <Hill hours={hours} t={t} setT={(x) => setT(clampT(x))} place={place} />

      <section className="dl-now" aria-live="polite">
        <div className="dl-big">
          <span className="lab-k">UV at {fmtTime(t, place.tz)}</span>
          <strong>{uv}</strong>
          <span className="lab-s">{WHO(uv)}{uv >= 3 ? " · cover up" : ""}</span>
        </div>
        <div className="dl-grid">
          <div className="lab-tile">
            <span className="lab-k">Burn from now</span>
            <strong>{burn === null ? "None" : burn >= 120 ? `${Math.round(burn / 60)} h` : `${burn}′`}</strong>
            <div className="skins" role="group" aria-label="Skin type">
              {SKIN.map((s, i) => <button key={s.roman} type="button" aria-pressed={skin === i} onClick={() => setSkin(i)} style={{ ["--tone" as string]: s.tone }} title={s.describe}><span className="sr">Skin type </span>{s.roman}</button>)}
            </div>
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
      </section>

      <section className="lab-card dl-plan">
        <p className="lab-k">The plan</p>
        <p className="lab-line">
          {place.best ? <>Go <b>{fmtTime(place.best.from, place.tz)}–{fmtTime(place.best.to, place.tz)}</b>: {place.best.label.toLowerCase()}. </> : null}
          {cover ? <>Cover up <b>{fmtTime(cover.from, place.tz)}–{fmtTime(cover.to, place.tz)}</b>, when UV is 3 or more. </> : <>UV stays under 3 all day. </>}
          {place.rainToday >= 0.1 ? <>{place.rainToday} mm of rain in total.</> : <>No rain expected.</>}
        </p>
        <div className="plan-acts">
          {place.best && <button type="button" className="lab-btn" onClick={() => setT(place.best!.from + 1800e3)}>Jump to best window</button>}
          <button type="button" className="lab-btn ghost" onClick={() => setT(clampT(now))}>Back to now</button>
          <Link className="lab-open" href={place.href}>Full page →</Link>
        </div>
        {place.verdict && <p className="lab-s">Right now: <Pill level={place.verdict.level}>{place.verdict.label}</Pill></p>}
      </section>
    </div>
  );
}

/** Nested contour lines of the day's UV, a scrubber laid on top. */
function Hill({ hours, t, setT, place }: { hours: LabHour[]; t: number; setT: (t: number) => void; place: LabPlace }) {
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
