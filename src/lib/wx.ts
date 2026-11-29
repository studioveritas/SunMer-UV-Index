import { dtf } from "./fmt";
import type { City } from "./types";
import type { Spot } from "./config/spots";
import { cachedFetch } from "./providers/base";
import { metOfficeRequest } from "./providers/metOffice";
import { metNorwayRequest } from "./providers/metNorway";
import { demoMode } from "./demo";
import { localDate } from "./time";

/**
 * Wind, gusts and rain, hour by hour, from up to three forecasters:
 *  - Met Office Global Spot (cities): the same response the UV layer already
 *    fetched, so no extra calls against the 360-a-day quota.
 *  - MET Norway Locationforecast: the same response as its UV reading.
 *  - Open-Meteo: every place, and the only source for slope altitude at ski
 *    resorts (its `elevation` parameter adjusts temperature to that height).
 * Each hour takes the median of the sources; wind direction is a vector mean.
 * Units: km/h, degrees the wind comes FROM, mm per hour, %, °C.
 */
export interface WxHour {
  time: string; // UTC ISO, start of the hour
  wind: number | null;
  gust: number | null;
  dir: number | null;
  rain: number | null;
  pop: number | null;
  temp: number | null;
}
export type WxSourceId = "met-office" | "met-norway" | "open-meteo";
export interface Wx {
  hours: WxHour[];
  sources: WxSourceId[];
}

const MS = 3.6; // m/s → km/h
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const hourKey = (iso: string) => new Date(Math.floor(Date.parse(iso) / 3600e3) * 3600e3).toISOString();

/* ---------------- parsers ---------------- */
export function parseMetOfficeWx(json: any): WxHour[] {
  const series: any[] = json?.features?.[0]?.properties?.timeSeries ?? [];
  return series.filter((h) => typeof h?.time === "string").map((h) => ({
    time: hourKey(h.time),
    wind: num(h.windSpeed10m) === null ? null : (h.windSpeed10m as number) * MS,
    gust: num(h.windGustSpeed10m) === null ? null : (h.windGustSpeed10m as number) * MS,
    dir: num(h.windDirectionFrom10m),
    rain: num(h.totalPrecipAmount) ?? num(h.precipitationRate),
    pop: num(h.probOfPrecipitation),
    temp: num(h.screenTemperature),
  }));
}

export function parseMetNorwayWx(json: any): WxHour[] {
  const ts: any[] = json?.properties?.timeseries ?? [];
  return ts.filter((t) => typeof t?.time === "string" && t?.data?.next_1_hours).map((t) => {
    const i = t.data.instant?.details ?? {};
    const n = t.data.next_1_hours?.details ?? {};
    return {
      time: hourKey(t.time),
      wind: num(i.wind_speed) === null ? null : i.wind_speed * MS,
      gust: num(i.wind_speed_of_gust) === null ? null : i.wind_speed_of_gust * MS,
      dir: num(i.wind_from_direction),
      rain: num(n.precipitation_amount),
      pop: num(n.probability_of_precipitation),
      temp: num(i.air_temperature),
    };
  });
}

export function parseOpenMeteoWx(json: any): WxHour[] {
  const h = json?.hourly ?? {};
  const t: string[] = h.time ?? [];
  return t.map((time, k) => ({
    time: hourKey(`${time}:00Z`), // requested with timezone=GMT
    wind: num(h.wind_speed_10m?.[k]),
    gust: num(h.wind_gusts_10m?.[k]),
    dir: num(h.wind_direction_10m?.[k]),
    rain: num(h.precipitation?.[k]),
    pop: num(h.precipitation_probability?.[k]),
    temp: num(h.temperature_2m?.[k]),
  }));
}

/* ---------------- consensus ---------------- */
function median(v: number[]): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function vectorDir(items: { dir: number; w: number }[]): number | null {
  if (!items.length) return null;
  let x = 0, y = 0;
  for (const { dir, w } of items) { const r = (dir * Math.PI) / 180; x += Math.sin(r) * (w || 1); y += Math.cos(r) * (w || 1); }
  if (Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9) return items[0].dir;
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}
const r1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

export function mergeWx(series: WxHour[][]): WxHour[] {
  const by = new Map<string, WxHour[]>();
  for (const s of series) for (const h of s) { const a = by.get(h.time) ?? []; a.push(h); by.set(h.time, a); }
  return [...by.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([time, hs]) => {
    const pick = (k: keyof WxHour) => hs.map((h) => h[k]).filter((v): v is number => typeof v === "number");
    const wind = median(pick("wind"));
    let gust = median(pick("gust"));
    if (gust !== null && wind !== null && gust < wind) gust = wind;
    return {
      time, wind: r1(wind), gust: r1(gust),
      dir: vectorDir(hs.filter((h) => h.dir !== null).map((h) => ({ dir: h.dir as number, w: h.wind ?? 1 }))),
      rain: r1(median(pick("rain"))), pop: median(pick("pop")), temp: r1(median(pick("temp"))),
    };
  });
}

/* ---------------- fetch ---------------- */
type Place = City & Partial<Pick<Spot, "kind" | "slopes" | "facing">>;

function openMeteoRequest(p: Place) {
  const key = (process.env.OPEN_METEO_API_KEY ?? "").trim();
  const host = key ? "customer-api.open-meteo.com" : "api.open-meteo.com";
  const elev = p.kind === "ski" && p.slopes ? `&elevation=${p.slopes}` : "";
  return `https://${host}/v1/forecast?latitude=${p.lat}&longitude=${p.lon}${elev}` +
    "&hourly=wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation,precipitation_probability,temperature_2m" +
    `&wind_speed_unit=kmh&forecast_days=7&timezone=GMT${key ? `&apikey=${key}` : ""}`;
}

async function source<T>(fn: () => Promise<T>): Promise<T | null> {
  try { return await fn(); } catch { return null; }
}

export async function getWx(p: Place): Promise<Wx> {
  if (demoMode) return demoWx(p);
  const ski = p.kind === "ski";
  const useMetOffice = !!process.env.MET_OFFICE_API_KEY && !p.skip?.includes("met-office");
  const useMetNo = !!process.env.METNO_USER_AGENT && !ski; // valley point; slopes come from Open-Meteo
  const [mo, mn, om] = await Promise.all([
    useMetOffice ? source(async () => { const r = metOfficeRequest(p); return parseMetOfficeWx(await (await cachedFetch(r.url, r.revalidateMinutes, r.init)).json()); }) : null,
    useMetNo ? source(async () => { const r = metNorwayRequest(p); return parseMetNorwayWx(await (await cachedFetch(r.url, r.revalidateMinutes, r.init)).json()); }) : null,
    source(async () => parseOpenMeteoWx(await (await cachedFetch(openMeteoRequest(p), 60)).json())),
  ]);
  const sources: WxSourceId[] = [];
  const list: WxHour[][] = [];
  if (mo?.length) { sources.push("met-office"); list.push(mo); }
  if (mn?.length) { sources.push("met-norway"); list.push(mn); }
  if (om?.length) { sources.push("open-meteo"); list.push(om); }
  return { hours: mergeWx(list), sources };
}

/* ---------------- views of the series ---------------- */
/** The 24 local hours of a day (offset 0 = today), padded with nulls where a source has gaps. */
export function wxDay(wx: Wx, tz: string, offset = 0, now = new Date()): WxHour[] {
  const target = localDate(new Date(now.getTime() + offset * 864e5), tz);
  const out = wx.hours.filter((h) => localDate(new Date(h.time), tz) === target);
  return out;
}
export function wxNow(wx: Wx, now = new Date()): WxHour | null {
  const k = hourKey(now.toISOString());
  return wx.hours.find((h) => h.time === k) ?? wx.hours.find((h) => Date.parse(h.time) > now.getTime()) ?? null;
}

/* ---------------- derived ---------------- */
const BF = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
const BF_NAMES = ["Calm", "Light air", "Light breeze", "Gentle breeze", "Moderate breeze", "Fresh breeze", "Strong breeze", "Near gale", "Gale", "Strong gale", "Storm", "Violent storm", "Hurricane force"];
export function beaufort(kmh: number): { force: number; name: string } {
  const i = BF.findIndex((t) => kmh < t);
  const force = i === -1 ? 12 : i;
  return { force, name: BF_NAMES[force] };
}
/** Wind chill (JAG/TI, as used by the Met Office): for 10 °C and below with wind of 5 km/h or more. */
export function feelsLike(t: number | null, kmh: number | null): number | null {
  if (t === null) return null;
  if (kmh === null || t > 10 || kmh < 5) return t;
  return 13.12 + 0.6215 * t - 11.37 * kmh ** 0.16 + 0.3965 * t * kmh ** 0.16;
}
const DIRS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const compassName = (deg: number | null) => (deg === null ? "–" : DIRS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16]);
export const angleBetween = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/** Summit gusts are stronger than at slope height; a rule of thumb, labelled as an estimate. */
export function summitGust(gust: number | null, summitM?: number, slopesM?: number): number | null {
  if (gust === null || !summitM || !slopesM) return gust;
  return gust * (1.25 + Math.max(0, summitM - slopesM) / 4000);
}

export type Verdict = { label: string; level: "good" | "ok" | "warn" | "bad"; detail: string };
export function surfVerdict(h: WxHour, facing: number): Verdict {
  if (h.wind === null || h.dir === null) return { label: "No wind data", level: "ok", detail: "" };
  if (h.wind < 8) return { label: "Glassy", level: "good", detail: "Barely any wind: clean, smooth faces." };
  const offshoreFrom = (facing + 180) % 360;
  const d = angleBetween(h.dir, offshoreFrom);
  if (d <= 45) return { label: "Offshore", level: "good", detail: `Wind from the ${compassName(h.dir)} blows off the land at a beach facing ${compassName(facing)}: clean faces.` };
  if (d < 80) return { label: "Cross-offshore", level: "ok", detail: "Angled off the land: mostly clean." };
  if (d <= 135) return { label: "Cross-shore", level: "warn", detail: "Blowing along the beach: bumpy, waves break at angles." };
  return { label: "Onshore", level: "bad", detail: `Wind from the ${compassName(h.dir)} blows in from the sea: choppy and crumbly.` };
}
export function liftVerdict(topGust: number | null): Verdict {
  if (topGust === null) return { label: "No wind data", level: "ok", detail: "" };
  const g = Math.round(topGust);
  if (topGust >= 90) return { label: "Top lifts likely shut", level: "bad", detail: `Summit gusts near ${g} km/h.` };
  if (topGust >= 72) return { label: "Wind holds likely", level: "bad", detail: `Summit gusts near ${g} km/h: exposed chairs and gondolas may stop.` };
  if (topGust >= 55) return { label: "Some wind holds", level: "warn", detail: `Gusts near ${g} km/h up top: lifts may slow.` };
  return { label: "Lifts running", level: "good", detail: "Wind is no problem for lifts." };
}
export function outdoorVerdict(h: WxHour): Verdict {
  const rain = h.rain ?? 0, gust = h.gust ?? 0;
  if (rain >= 1.5) return { label: "Wet", level: "bad", detail: "" };
  if (gust >= 60) return { label: "Blustery", level: "bad", detail: "" };
  if (rain >= 0.3 || gust >= 40) return { label: "Mixed", level: "warn", detail: "" };
  return { label: "Dry and calm", level: "good", detail: "" };
}
export function verdictFor(p: Place & { summit?: number }, h: WxHour): Verdict {
  if (p.kind === "surf" && p.facing != null) return surfVerdict(h, p.facing);
  if (p.kind === "ski") return liftVerdict(summitGust(h.gust, p.summit, p.slopes));
  return outdoorVerdict(h);
}

/** Dry spells (rain under 0.2 mm/h) between 07:00 and 20:00 local. */
export function drySpells(day: WxHour[], tz: string): { from: string; to: string }[] {
  const hourOf = (iso: string) => Number(dtf("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date(iso)));
  const out: { from: string; to: string }[] = [];
  let run = null as { from: string; to: string } | null;
  for (const h of day) {
    const hr = hourOf(h.time);
    if (hr < 7 || hr > 19) continue;
    if ((h.rain ?? 0) < 0.2) {
      const end = new Date(Date.parse(h.time) + 3600e3).toISOString();
      run = run ? { ...run, to: end } : { from: h.time, to: end };
    } else if (run) { out.push(run); run = null; }
  }
  if (run) out.push(run);
  return out;
}

/** Best three hours in a row between 08:00 and 18:00, by the sport's verdict, rain and gusts. */
export function bestWindow(p: Place & { summit?: number }, day: WxHour[], tz: string): { from: string; to: string; verdict: Verdict } | null {
  const hourOf = (iso: string) => Number(dtf("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date(iso)));
  const pts = { good: 3, ok: 2, warn: 1, bad: 0 } as const;
  const score = (h: WxHour) => pts[verdictFor(p, h).level] - (h.rain ?? 0) * 0.6 - (p.kind === "ski" ? 0 : Math.max(0, (h.gust ?? 0) - 40) / 30);
  const hs = day.filter((h) => { const x = hourOf(h.time); return x >= 8 && x <= 17; });
  let best: { i: number; s: number } | null = null;
  for (let i = 0; i + 2 < hs.length; i++) {
    const s = (score(hs[i]) + score(hs[i + 1]) + score(hs[i + 2])) / 3;
    if (!best || s > best.s) best = { i, s };
  }
  if (!best) return null;
  const mid = hs[best.i + 1];
  return { from: hs[best.i].time, to: new Date(Date.parse(hs[best.i + 2].time) + 3600e3).toISOString(), verdict: verdictFor(p, mid) };
}

/** Day totals for the week strip. */
export function wxDaily(wx: Wx, tz: string, days = 7, now = new Date()) {
  return Array.from({ length: days }, (_, d) => {
    const hs = wxDay(wx, tz, d, now);
    const mid = hs.find((h) => Number(dtf("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date(h.time))) === 13) ?? hs[Math.floor(hs.length / 2)];
    const gusts = hs.map((h) => h.gust).filter((v): v is number => v !== null);
    const rain = hs.reduce((t, h) => t + (h.rain ?? 0), 0);
    return { date: localDate(new Date(now.getTime() + d * 864e5), tz), hours: hs.length, maxGust: gusts.length ? Math.max(...gusts) : null, rain: Math.round(rain * 10) / 10, dir: mid?.dir ?? null, wind: mid?.wind ?? null };
  }).filter((d) => d.hours > 0);
}

/* ---------------- demo ---------------- */
/** Consistent sample weather: an Atlantic low moving east, winds circling it, rain near its centre. */
export function demoWx(p: Place): Wx {
  const start = new Date(); start.setUTCHours(0, 0, 0, 0);
  const hours: WxHour[] = [];
  for (let k = 0; k < 7 * 24; k++) {
    const t = k;
    const c = { lat: 56 + 2.5 * Math.sin(t / 38), lon: -22 + t * 0.36 };
    const dx = (p.lon - c.lon) * Math.cos((p.lat * Math.PI) / 180) * 111, dy = (p.lat - c.lat) * 111;
    const r = Math.hypot(dx, dy) + 1, R = 750, vt = 14 * (r / R) * Math.exp(1 - r / R);
    const u = (-dy / r) * vt - 0.28 * (dx / r) * vt + 3, v = (dx / r) * vt - 0.28 * (dy / r) * vt + 0.6;
    const exposure = p.kind === "ski" ? 0.6 : p.kind ? 0.78 : 0.6;
    const wind = Math.hypot(u, v) * 3.6 * exposure * (1 + 0.12 * Math.sin(((k % 24) - 8) / 24 * 2 * Math.PI));
    const rain = Math.max(0, 3 * Math.exp(-((r / 650) ** 2)) - 0.4 + 0.5 * Math.sin(k / 5 + p.lon));
    hours.push({
      time: new Date(start.getTime() + k * 3600e3).toISOString(),
      wind: r1(wind), gust: r1(wind * 1.45), dir: ((Math.atan2(-u, -v) * 180) / Math.PI + 360) % 360,
      rain: r1(rain), pop: Math.round(Math.min(100, (1 - Math.exp(-rain * 1.6)) * 100)),
      temp: r1(14.5 - 0.42 * (p.lat - 40) - (p.kind === "ski" && p.slopes ? 6.5 * p.slopes / 1000 : 0) + 1.6 * Math.sin(((k % 24) - 9) / 24 * 2 * Math.PI)),
    });
  }
  return { hours, sources: ["open-meteo"] };
}
