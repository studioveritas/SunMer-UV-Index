import type { City } from "./types";
import type { Spot } from "./config/spots";
import { getWx, summitGust, verdictFor, wxNow, type Verdict, type WxHour } from "./wx";

export interface WxSummary { h: WxHour | null; verdict?: Verdict; topGust?: number | null }

/** Current-hour wind and rain for a list of places, a few at a time. */
export async function wxSummaries(places: (City & Partial<Spot>)[]): Promise<Record<string, WxSummary>> {
  const out: Record<string, WxSummary> = {};
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(6, places.length) }, async () => {
    while (i < places.length) {
      const p = places[i++];
      const wx = await getWx(p);
      const h = wxNow(wx);
      out[p.slug] = { h, verdict: h ? verdictFor(p, h) : undefined, topGust: p.kind === "ski" ? summitGust(h?.gust ?? null, p.summit, p.slopes) : undefined };
    }
  }));
  return out;
}
