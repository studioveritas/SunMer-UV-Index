"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { WindMap } from "@/app/components/wind/WindMap";
import { LocalMap } from "@/app/components/wind/LocalMap";
import { useSurvey } from "@/app/components/wind/MapSwitch";
import { DayStrip, Pill, Arrow } from "./parts";
import { KIND_LABEL, SKIN, WHO, burnFrom, compass, coverWindow, fmtTime, type DayPlace } from "./client";

type Filter = "all" | "city" | "sea" | "ski";
/** Opening range by kind of place: a city block, a beach, a ski area. */
import { DEFAULT_KM } from "./GroundMap";
const clampKm = (k: number) => Math.round(Math.min(10, Math.max(1, k)) * 10) / 10;
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" }, { id: "city", label: "Cities" }, { id: "sea", label: "Sea" }, { id: "ski", label: "Snow" },
];

/**
 * Direction A, "Field". The map is the page. Every place sits on live wind
 * over contour terrain; choosing one raises a sheet with its day. On phones
 * the sheet has three snap points (peek, half, full) and follows the finger;
 * on desktop it floats beside the map.
 */
export function Field({ places, now, embedded = false, backLabel = "Europe", label = "Live wind over every city, beach and resort. Tap a dot to fly in." }: { places: DayPlace[]; now: number; embedded?: boolean; backLabel?: string; label?: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  const shown = useMemo(() => places.filter((p) => filter === "all" || (filter === "sea" ? p.kind === "surf" || p.kind === "beach" : p.kind === filter)), [places, filter]);
  const strongest = useMemo(() => [...shown].sort((a, b) => (b.uvMax ?? -1) - (a.uvMax ?? -1))[0], [shown]);
  const [sel, setSel] = useState<string>(strongest?.slug ?? "");
  const place = places.find((p) => p.slug === sel) ?? strongest;
  const sheet = useSheet();
  useEffect(() => { if (!shown.some((p) => p.slug === sel) && strongest) setSel(strongest.slug); }, [shown, sel, strongest]);

  const points = useMemo(() => shown.map((p) => ({ slug: p.slug, href: p.href, name: p.name, lat: p.lat, lon: p.lon, dir: p.dir, wind: p.wind, gust: p.gust })), [shown]);
  const [focus, setFocus] = useState(false);
  const [km, setKm] = useState(3);
  const [kmApplied, setKmApplied] = useState(3);
  const [survey, toggleSurvey] = useSurvey();
  useEffect(() => { const t = setTimeout(() => setKmApplied(km), 280); return () => clearTimeout(t); }, [km]);
  const setRange = (k: number) => setKm(clampKm(k));
  const choose = (slug: string) => {
    const p = places.find((x) => x.slug === slug);
    setSel(slug); setFocus(true);
    if (p) { setKm(DEFAULT_KM[p.kind]); setKmApplied(DEFAULT_KM[p.kind]); }
  };
  const local = useMemo(() => place && { slug: place.slug, name: place.name, lat: place.lat, lon: place.lon, kind: place.kind, wind: place.wind, gust: place.gust, dir: place.dir, tz: place.tz, hours: place.hours.map((h) => ({ t: h.t, uv: h.uv })) }, [place]);

  return (
    <div className={`lab-field${embedded ? " embedded" : ""}`} data-zoomed={focus || undefined}>
      <div className="field-map europe" aria-hidden={focus || undefined}>
        <WindMap points={points} terrain={0.8} label={label} onSelect={choose} selected={place?.slug} />
      </div>

      {focus && local && (
        <div className="field-map local">
          <LocalMap key={local.slug} place={local} rangeKm={kmApplied} displayKm={km} survey={survey} toggleSurvey={toggleSurvey} onRange={setRange} />
        </div>
      )}

      <div className="field-top">
        {focus ? (
          <>
            <button type="button" className="zoom-back" onClick={() => setFocus(false)}><span aria-hidden>←</span> {backLabel}</button>
            <div className="range" role="group" aria-label="Range">
              <button type="button" aria-label="Closer" onClick={() => setRange(km <= 2 ? km - 0.5 : km - 1)} disabled={km <= 1}>−</button>
              <input type="range" min={1} max={10} step={0.5} value={km} onChange={(e) => setRange(+e.target.value)} aria-label="Range in kilometres" aria-valuetext={`${km} kilometres`} />
              <output className="range-v">{km < 10 ? km.toFixed(1).replace(/\.0$/, "") : "10"} km</output>
              <button type="button" aria-label="Wider" onClick={() => setRange(km < 2 ? km + 0.5 : km + 1)} disabled={km >= 10}>+</button>
            </div>
          </>
        ) : embedded ? null : (
        <div className="seg-chips" role="group" aria-label="Show">
          {FILTERS.map((f) => <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>)}
        </div>
        )}
        <label className="field-pick">
          <span className="sr">Jump to a place</span>
          <select value={place?.slug} onChange={(e) => choose(e.target.value)}>
            {[...shown].sort((a, b) => a.name.localeCompare(b.name)).map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
          </select>
        </label>
      </div>

      {!focus && <p className="zoom-hint">Tap a dot to fly in</p>}
      <div className="field-legend" aria-hidden><span className="lg0" />calm<span className="lg3" />breezy<span className="lg5" />gale · dots by gust</div>

      {place && (
        <aside className="sheet" data-state={sheet.state} style={sheet.style} aria-label={`${place.name} today`}>
          <div className="sheet-grab" {...sheet.handlers}>
            <span className="grabber" aria-hidden />
            <div className="sheet-peek">
              <div>
                <p className="lab-k">{KIND_LABEL[place.kind]} · {place.region ? `${place.region}, ` : ""}{place.country}</p>
                <h2 className="sheet-name">{place.name}</h2>
              </div>
              <div className="sheet-uv">
                <span className="lab-k">Peak UV</span>
                <strong>{place.uvMax ?? "–"}</strong>
              </div>
            </div>
            <div className="sheet-quick">
              {place.verdict && <Pill level={place.verdict.level}>{place.verdict.label}</Pill>}
              <span className="q"><Arrow dir={place.dir} size={16} /> {place.wind === null ? "–" : Math.round(place.wind)} km/h {compass(place.dir)}</span>
              <span className="q">{place.rainToday < 0.1 ? "Dry" : `${place.rainToday} mm`}</span>
            </div>
          </div>
          <div className="sheet-body">
            <PlaceDay place={place} now={now} />
          </div>
        </aside>
      )}
    </div>
  );
}

function PlaceDay({ place, now }: { place: DayPlace; now: number }) {
  const cover = coverWindow(place.hours);
  const burn = burnFrom(place.hours, Math.max(now, place.hours[0]?.t ?? now), SKIN[1].med);
  const tiles = [
    { k: "UV now", v: place.uvNow ?? "–", s: WHO(place.uvNow) },
    { k: "Burn, skin II", v: burn === null ? "None" : burn >= 120 ? `${Math.round(burn / 60)} h` : `${burn} min`, s: burn === null ? "Unlikely today" : "Unprotected, from now" },
    { k: place.kind === "ski" ? "Summit gusts" : "Gusts", v: place.gust === null ? "–" : `${Math.round(place.gust)}`, s: "km/h" },
    { k: "Best window", v: place.best ? `${fmtTime(place.best.from, place.tz).slice(0, 2)}–${fmtTime(place.best.to, place.tz).slice(0, 2)}` : "–", s: place.best?.label ?? "" },
  ];
  return (
    <>
      <div className="lab-tiles4">
        {tiles.map((t) => <div key={t.k} className="lab-tile"><span className="lab-k">{t.k}</span><strong>{t.v}</strong><span className="lab-s">{t.s}</span></div>)}
      </div>
      <div className="lab-card">
        <p className="lab-k">Today, hour by hour</p>
        <DayStrip hours={place.hours} tz={place.tz} at={now} band={place.best} />
        <p className="lab-s">Bars UV · arrows wind direction · dots rain · shaded best window</p>
      </div>
      <div className="lab-card lab-cover">
        <p className="lab-k">Cover up</p>
        <p className="lab-line">{cover ? <>From <b>{fmtTime(cover.from, place.tz)}</b> to <b>{fmtTime(cover.to, place.tz)}</b>. {place.kind === "ski" ? "Snow throws it back up at you." : place.kind === "city" ? "Hat and SPF 30." : "Water and sand add to it."}</> : "UV stays under 3 today. No cover needed."}</p>
      </div>
      {(place.sea !== null || place.snowCm !== null) && (
        <div className="lab-tiles4">
          {place.sea !== null && <div className="lab-tile"><span className="lab-k">Sea</span><strong>{Math.round(place.sea)}°</strong></div>}
          {place.waves !== null && <div className="lab-tile"><span className="lab-k">Waves</span><strong>{place.waves} m</strong></div>}
          {place.snowCm !== null && <div className="lab-tile"><span className="lab-k">Snow</span><strong>{place.snowCm} cm</strong></div>}
          {place.fresh !== null && <div className="lab-tile"><span className="lab-k">Fresh 48 h</span><strong>{Math.round(place.fresh)} cm</strong></div>}
        </div>
      )}
      <Link className="lab-open" href={place.href}>Open {place.name} in full →</Link>
    </>
  );
}

/** Bottom sheet with snap points, 1:1 drag, momentum projection and a soft edge. */
function useSheet() {
  const [state, setState] = useState<"peek" | "half" | "full">("peek");
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ y: number; h: number; hist: { y: number; t: number }[] } | null>(null);
  const heights = () => { const vh = window.innerHeight; return { peek: 172, half: Math.round(vh * 0.52), full: Math.round(vh * 0.86) }; };
  const snapTo = (s: "peek" | "half" | "full") => { setDrag(null); setState(s); };
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      if (window.innerWidth > 900) return;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      start.current = { y: e.clientY, h: heights()[state], hist: [{ y: e.clientY, t: e.timeStamp }] };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = start.current; if (!s) return;
      const hs = heights(); let h = s.h + (s.y - e.clientY);
      if (h > hs.full) h = hs.full + (h - hs.full) * 0.25; // rubber band
      if (h < hs.peek) h = hs.peek - (hs.peek - h) * 0.25;
      s.hist.push({ y: e.clientY, t: e.timeStamp }); if (s.hist.length > 5) s.hist.shift();
      setDrag(h);
    },
    onPointerUp: (e: React.PointerEvent) => {
      const s = start.current; start.current = null; if (!s) return;
      const a = s.hist[0], b = s.hist[s.hist.length - 1];
      const v = b.t > a.t ? ((a.y - b.y) / (b.t - a.t)) * 1000 : 0; // px/s, up positive
      const hs = heights(), cur = drag ?? s.h;
      if (Math.abs(b.y - s.y) < 6) { snapTo(state === "peek" ? "half" : state === "half" ? "full" : "half"); return; }
      const projected = cur + (v / 1000) * 0.998 / (1 - 0.998) * 0.35;
      const next = (Object.entries(hs) as ["peek" | "half" | "full", number][]).reduce((best, x) => (Math.abs(x[1] - projected) < Math.abs(best[1] - projected) ? x : best))[0];
      snapTo(next);
    },
  };
  const style = drag !== null ? ({ ["--sheet-h" as string]: `${drag}px`, transition: "none" } as React.CSSProperties) : undefined;
  return { state, snapTo, handlers, style };
}
