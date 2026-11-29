import crypto from "node:crypto";
import type { City, HourlyValue, ProviderMeta, UvReading } from "../types";
import { cachedFetch, emptyReading, errorMessage, type Provider } from "./base";
import { currentFromHourly, dailyMaxFromHourly, localDate } from "../time";

/**
 * Apple Weather (WeatherKit REST). Hourly, cloud-adjusted UV.
 *
 * Two ways in, tried in this order:
 *  1. Direct: if this project has the four WEATHERKIT_* variables (the same
 *     ones the SunMer Tap project uses), sign a JWT and call WeatherKit.
 *  2. Via SunMer Tap: tap.sunmer.co/api/weather/v1/forecast already wraps
 *     WeatherKit for the app (same Apple Developer account), caches each
 *     0.05° point in Upstash and refines Apple's whole-number UV inside its
 *     rounding band. No secrets needed here. Override with WEATHERKIT_PROXY_URL.
 * Set APPLE_WEATHER=off to switch the source off.
 *
 * Apple gives UV as whole numbers. Both paths refine each hour within Apple's
 * own band (Apple 1 → 0.5–1.49) using sun height and Apple's cloud cover, so
 * the value never leaves what Apple forecast.
 *
 * Attribution: Apple requires the Apple Weather mark and a link to its legal
 * page wherever the data is shown (see AppleWeatherMark in the UI).
 */
export const APPLE_LEGAL_URL = "https://weatherkit.apple.com/legal-attribution.html";
export const APPLE_LOGO = {
  dark: "https://weatherkit.apple.com/assets/branding/en/Apple_Weather_wht_en_2X_090122.png",
  light: "https://weatherkit.apple.com/assets/branding/en/Apple_Weather_blk_en_2X_090122.png",
};
const DEFAULT_PROXY = "https://tap.sunmer.co/api/weather/v1/forecast";

const meta: ProviderMeta = {
  id: "apple-weather",
  name: "Apple Weather",
  institute: "Apple WeatherKit",
  country: "Global",
  kind: "cloud-adjusted",
  resolution: "hourly",
  licence: "WeatherKit terms (Apple Developer Program)",
  attribution: "Weather data: Apple Weather",
  url: APPLE_LEGAL_URL,
  revalidateMinutes: 60,
};

const env = (k: string) => (process.env[k] ?? "").trim();
export const directConfigured = () =>
  !!(env("WEATHERKIT_KEY_ID") && env("WEATHERKIT_PRIVATE_KEY") && env("WEATHERKIT_TEAM_ID") && env("WEATHERKIT_SERVICE_ID"));

/* ---------- direct: JWT (ES256), same scheme as SunMer Tap ---------- */
let cached: { token: string | null; exp: number } = { token: null, exp: 0 };
function token(): string {
  const now = Math.floor(Date.now() / 1000);
  if (cached.token && cached.exp - 60 > now) return cached.token;
  const team = env("WEATHERKIT_TEAM_ID"), sub = env("WEATHERKIT_SERVICE_ID"), kid = env("WEATHERKIT_KEY_ID");
  const pem = env("WEATHERKIT_PRIVATE_KEY").replace(/\\n/g, "\n");
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const exp = now + 3600;
  const data = `${b64({ alg: "ES256", kid, id: `${team}.${sub}` })}.${b64({ iss: team, iat: now, exp, sub })}`;
  const sig = crypto.sign("sha256", Buffer.from(data), { key: pem, dsaEncoding: "ieee-p1363" }).toString("base64url");
  cached = { token: `${data}.${sig}`, exp };
  return cached.token as string;
}

/* ---------- refine whole-number UV inside Apple's rounding band ---------- */
const D2R = Math.PI / 180;
export function sunAltitude(ms: number, lat: number, lon: number): number {
  const d = ms / 864e5 - 10957.5;
  const g = (357.529 + 0.98560028 * d) * D2R, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R, e = (23.439 - 0.00000036 * d) * D2R;
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const ha = (gmst * 15 + lon) * D2R - ra;
  return Math.asin(Math.sin(lat * D2R) * Math.sin(dec) + Math.cos(lat * D2R) * Math.cos(dec) * Math.cos(ha)) / D2R;
}
export function refineUv(apple: number | null | undefined, ms: number, lat: number, lon: number, cloud: number | null | undefined): number {
  const a = Math.max(0, apple ?? 0);
  const alt = sunAltitude(ms + 30 * 60e3, lat, lon);
  if (alt <= 0) return 0;
  const clear = 12.5 * Math.pow(Math.cos((90 - alt) * D2R), 2.4);
  const est = clear * (1 - 0.75 * Math.pow(Math.min(1, Math.max(0, cloud ?? 0)), 3.4));
  // Stay inside [a − 0.5, a + 0.4] after rounding to one decimal, so the value still rounds to Apple's.
  const lo = a === 0 ? 0 : a - 0.5, hi = a + 0.4;
  return Math.min(hi, Math.max(lo, Math.round(est * 10) / 10));
}

/** WeatherKit forecastHourly → hourly UV (UTC ISO times). */
export function parseWeatherKit(json: any, lat: number, lon: number): HourlyValue[] {
  const hours: any[] = json?.forecastHourly?.hours ?? [];
  return hours
    .filter((h) => typeof h?.uvIndex === "number" && typeof h?.forecastStart === "string")
    .map((h) => {
      const ms = Date.parse(h.forecastStart);
      return { time: new Date(ms).toISOString(), uvi: refineUv(h.uvIndex, ms, lat, lon, h.cloudCover) };
    });
}

/** SunMer Tap's Open-Meteo-shaped response (local times + utc_offset_seconds) → hourly UV (UTC). */
export function parseTapProxy(json: any): HourlyValue[] {
  const times: string[] = json?.hourly?.time ?? [];
  const values: (number | null)[] = json?.hourly?.uv_index ?? [];
  const off = Number(json?.utc_offset_seconds ?? 0) * 1000;
  return times
    .map((t, i) => ({ time: new Date(Date.parse(`${t}:00Z`) - off).toISOString(), uvi: values[i] }))
    .filter((h): h is HourlyValue => typeof h.uvi === "number" && !Number.isNaN(Date.parse(h.time)));
}

async function hourlyFor(city: City): Promise<HourlyValue[]> {
  if (directConfigured()) {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start.getTime() + 5 * 864e5);
    const q = new URLSearchParams({ dataSets: "forecastHourly", hourlyStart: start.toISOString(), hourlyEnd: end.toISOString(), timezone: city.tz });
    const res = await cachedFetch(`https://weatherkit.apple.com/api/v1/weather/en/${city.lat}/${city.lon}?${q}`, meta.revalidateMinutes, {
      headers: { Authorization: `Bearer ${token()}` },
    });
    return parseWeatherKit(await res.json(), city.lat, city.lon);
  }
  const base = env("WEATHERKIT_PROXY_URL") || DEFAULT_PROXY;
  const res = await cachedFetch(`${base}?latitude=${city.lat}&longitude=${city.lon}&hourly=uv_index,cloud_cover&forecast_days=5&timezone=auto`, meta.revalidateMinutes);
  return parseTapProxy(await res.json());
}

export const appleWeather: Provider = {
  meta,
  isConfigured: () => env("APPLE_WEATHER").toLowerCase() !== "off",
  covers: () => true,
  async fetchCity(city: City): Promise<UvReading> {
    try {
      const hourly = await hourlyFor(city);
      if (!hourly.length) return emptyReading(meta, "error", "No hourly UV in response");
      const daily = dailyMaxFromHourly(hourly, city.tz);
      const today = localDate(new Date(), city.tz);
      return {
        ...emptyReading(meta, "ok"),
        hourly,
        daily,
        current: currentFromHourly(hourly),
        todayMax: daily.find((d) => d.date === today)?.max ?? null,
      };
    } catch (e) {
      return emptyReading(meta, "error", errorMessage(e));
    }
  },
};
