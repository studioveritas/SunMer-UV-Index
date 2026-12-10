"use client";

import { useEffect, useMemo, useState } from "react";
import { LocalMap } from "../wind/LocalMap";
import { useSurvey } from "../wind/MapSwitch";
import type { DayPlace } from "@/lib/dayTypes";

/** Opening range by kind of place: a city block, a beach, a ski area. */
export const DEFAULT_KM: Record<DayPlace["kind"], number> = { city: 3, beach: 2, surf: 2, ski: 8 };
const clampKm = (k: number) => Math.round(Math.min(10, Math.max(1, k)) * 10) / 10;

/**
 * The ground around one place, 1–10 km out, on the page's timeline: sun and shade
 * for the chosen moment and that hour's wind, shaped by the land.
 */
export function GroundMap({ place, time }: { place: DayPlace; time: number }) {
  const [km, setKm] = useState(DEFAULT_KM[place.kind]);
  const [kmApplied, setKmApplied] = useState(km);
  const [survey, toggleSurvey] = useSurvey();
  useEffect(() => { const t = setTimeout(() => setKmApplied(km), 280); return () => clearTimeout(t); }, [km]);
  const setRange = (k: number) => setKm(clampKm(k));
  const local = useMemo(() => ({
    slug: place.slug, name: place.name, lat: place.lat, lon: place.lon, kind: place.kind, wind: place.wind, gust: place.gust, dir: place.dir, tz: place.tz,
    hours: place.hours.map((h) => ({ t: h.t, uv: Math.round(h.uv * place.face * 10) / 10, wind: h.wind, dir: h.dir, gust: h.gust })),
  }), [place]);
  return (
    <div className="ground">
      <div className="ground-head">
        <p className="lab-k">The ground · drag to move, scroll or pinch to zoom, tap to read a slope</p>
        <div className="range" role="group" aria-label="Range">
          <button type="button" aria-label="Closer" onClick={() => setRange(km <= 2 ? km - 0.5 : km - 1)} disabled={km <= 1}>−</button>
          <input type="range" min={1} max={10} step={0.5} value={km} onChange={(e) => setRange(+e.target.value)} aria-label="Range in kilometres" aria-valuetext={`${km} kilometres`} />
          <output className="range-v">{km < 10 ? km.toFixed(1).replace(/\.0$/, "") : "10"} km</output>
          <button type="button" aria-label="Wider" onClick={() => setRange(km < 2 ? km + 0.5 : km + 1)} disabled={km >= 10}>+</button>
        </div>
      </div>
      <div className="ground-map">
        <LocalMap place={local} rangeKm={kmApplied} displayKm={km} survey={survey} toggleSurvey={toggleSurvey} onRange={setRange} time={time} />
      </div>
    </div>
  );
}
