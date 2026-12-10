export type Level = "good" | "ok" | "warn" | "bad";
export interface DayHour { t: number; hour: number; uv: number; wind: number | null; gust: number | null; dir: number | null; rain: number | null; pop: number | null; temp: number | null }
export interface DayPlace {
  slug: string; name: string; kind: "city" | "surf" | "beach" | "ski"; country: string; region: string | null;
  lat: number; lon: number; tz: string; href: string;
  uvMax: number | null; uvNow: number | null; category: string | null;
  wind: number | null; gust: number | null; dir: number | null;
  verdict: { label: string; level: Level } | null;
  best: { from: number; to: number; label: string; level: Level } | null;
  rainToday: number; sunrise: number | null; sunset: number | null; blurb: string | null;
  hours: DayHour[];
  face: number; sea: number | null; waves: number | null; snowCm: number | null; fresh: number | null; altitude: number | null;
}

export const KIND_LABEL: Record<DayPlace["kind"], string> = { city: "City", surf: "Surf", beach: "Beach", ski: "Ski" };
export const ACTIVITY: Record<DayPlace["kind"], string> = { city: "Run", surf: "Surf", beach: "Beach", ski: "Ski" };

/** UV dose rate → minutes to one MED from time t, linear between hours (skin MED in J/m²). */
export function burnFrom(hours: DayHour[], t: number, med: number, spf = 1): number | null {
  if (!hours.length) return null;
  const uvAt = (x: number) => {
    const i = hours.findIndex((h) => h.t > x);
    if (i <= 0) return i === 0 ? hours[0].uv : hours[hours.length - 1].uv;
    const a = hours[i - 1], b = hours[i], f = (x - a.t) / (b.t - a.t);
    return a.uv + (b.uv - a.uv) * f;
  };
  let dose = 0;
  for (let m = 1; m <= 600; m++) { dose += (uvAt(t + (m - 0.5) * 60e3) * 0.025 * 60) / spf; if (dose >= med) return m; }
  return null;
}

export const WHO = (uv: number | null) => uv === null ? "–" : uv < 3 ? "Low" : uv < 6 ? "Moderate" : uv < 8 ? "High" : uv < 11 ? "Very high" : "Extreme";

export function fmtTime(t: number, tz: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t));
}
export function compass(d: number | null) {
  if (d === null) return "–";
  return ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"][Math.round(((d % 360) + 360) % 360 / 22.5) % 16];
}
/** Protection window: first and last hour with UV ≥ 3. */
export function coverWindow(hours: DayHour[]) {
  const hi = hours.filter((h) => h.uv >= 3);
  return hi.length ? { from: hi[0].t, to: hi[hi.length - 1].t + 3600e3 } : null;
}
