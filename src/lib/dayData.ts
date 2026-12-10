import { getAllCitiesUv } from "@/lib/service";
import { getSeaUv, getSnowUv, type SpotUv } from "@/lib/spotService";
import { bestWindow, getWx, summitGust, verdictFor, wxDay, wxNow, type Wx } from "@/lib/wx";
import { uviAt } from "@/lib/burn";
import { COUNTRY_LABEL } from "@/lib/config/spots";
import type { City, CityUv } from "@/lib/types";
import type { Spot } from "@/lib/config/spots";
import type { DayPlace, DayHour } from "./dayTypes";

async function pool<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

const COUNTRY: Record<string, string> = { ...COUNTRY_LABEL, NL: "Netherlands", BE: "Belgium", DE: "Germany", ES: "Spain", PT: "Portugal", IE: "Ireland", DK: "Denmark", LU: "Luxembourg", SE: "Sweden", NO: "Norway" };

/** Today's hours 05:00–22:00 local, UV from the place's curve, weather from the blended forecast. */
function hoursFor(uv: CityUv, wx: Wx, tz: string, now: Date): DayHour[] {
  const day = wxDay(wx, tz, 0, now);
  const hourOf = (t: number) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date(t)));
  const base = day.length ? day.map((h) => Date.parse(h.time)) : Array.from({ length: 24 }, (_, i) => { const d = new Date(now); d.setUTCHours(i, 0, 0, 0); return d.getTime(); });
  return base
    .map((t, i) => {
      const h = day[i];
      return {
        t, hour: hourOf(t),
        uv: Math.round(uviAt(uv.uvCurve, t + 30 * 60e3) * 10) / 10,
        wind: h?.wind ?? null, gust: h?.gust ?? null, dir: h?.dir ?? null, rain: h?.rain ?? null, pop: h?.pop ?? null, temp: h?.temp ?? null,
      };
    })
    .filter((h) => h.hour >= 5 && h.hour <= 22);
}

function build(p: City & Partial<Spot>, uv: CityUv, wx: Wx, extra: Partial<DayPlace>, now: Date): DayPlace {
  const h = wxNow(wx, now);
  const v = h ? verdictFor(p, h) : null;
  const day = wxDay(wx, p.tz, 0, now);
  const best = bestWindow(p, day, p.tz);
  const hours = hoursFor(uv, wx, p.tz, now);
  const ski = p.kind === "ski";
  return {
    slug: p.slug, name: p.name, kind: p.kind ?? "city", country: COUNTRY[p.country] ?? p.country, region: p.region ?? null,
    lat: p.lat, lon: p.lon, tz: p.tz,
    href: p.kind ? `/spot/${p.slug}` : `/city/${p.slug}`,
    uvMax: uv.consensus.todayMax, uvNow: uv.consensus.current, category: uv.consensus.category,
    wind: h?.wind ?? null, gust: ski ? summitGust(h?.gust ?? null, p.summit, p.slopes) : h?.gust ?? null, dir: h?.dir ?? null,
    verdict: v ? { label: v.label, level: v.level } : null,
    best: best ? { from: Date.parse(best.from), to: Date.parse(best.to), label: best.verdict.label, level: best.verdict.level } : null,
    rainToday: Math.round(day.reduce((s, x) => s + (x.rain ?? 0), 0) * 10) / 10,
    sunrise: uv.sun.sunrise ? Date.parse(uv.sun.sunrise) : null, sunset: uv.sun.sunset ? Date.parse(uv.sun.sunset) : null,
    blurb: p.blurb ?? null,
    hours, face: 1, sea: null, waves: null, snowCm: null, fresh: null, altitude: null,
    ...extra,
  };
}

const spotExtra = (s: SpotUv): Partial<DayPlace> => ({
  face: s.face, sea: s.conditions.seaC, waves: s.conditions.waveM,
  snowCm: s.conditions.snowDepthM !== null ? Math.round(s.conditions.snowDepthM * 100) : null,
  fresh: s.conditions.freshCm48h, altitude: s.spot.kind === "ski" ? s.headlineM : null,
});

/** One city's day, from data the city page already has. */
export const cityDay = (city: City, uv: CityUv, wx: Wx, now = new Date()) => build(city as City & Partial<Spot>, uv, wx, {}, now);
/** One spot's day, from data the spot page already has. */
export const spotDay = (s: SpotUv, wx: Wx, now = new Date()) => build(s.spot, s.uv, wx, spotExtra(s), now);

/** Every beach or every resort with today's hour-by-hour UV, wind and rain, for the Field map. */
export async function getDayPlaces(kind: "sea" | "snow" | "city", now = new Date()): Promise<DayPlace[]> {
  const rows: { p: City & Partial<Spot>; uv: CityUv; extra: Partial<DayPlace> }[] = kind === "city"
    ? (await getAllCitiesUv()).map((c) => ({ p: c.city as City & Partial<Spot>, uv: c, extra: {} }))
    : (await (kind === "sea" ? getSeaUv() : getSnowUv())).map((s) => ({ p: s.spot, uv: s.uv, extra: spotExtra(s) }));
  const wxs = await pool(rows, 6, ({ p }) => getWx(p));
  return rows.map((r, i) => build(r.p, r.uv, wxs[i], r.extra, now));
}
