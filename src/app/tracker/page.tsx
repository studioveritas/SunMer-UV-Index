import type { Metadata } from "next";
import { getAllCitiesUv, sunInfo } from "@/lib/service";
import { getSeaUv, getSnowUv } from "@/lib/spotService";
import { getCity } from "@/lib/config/cities";
import { getWx, wxNow, wxDay, verdictFor, bestWindow, compassName, summitGust, type Wx } from "@/lib/wx";
import { displayDate } from "@/lib/palette";
import { dtf } from "@/lib/fmt";
import { Sky } from "../ui";
import { ModeNav } from "../components/ModeNav";
import { TrackerView, type TrackItem } from "../components/wind/TrackerView";
import type { City } from "@/lib/types";
import type { Spot } from "@/lib/config/spots";

export const revalidate = 900;
export const metadata: Metadata = { title: "Tracker: your spots", description: "UV, wind, gusts and rain at the cities, beaches and resorts you track, side by side." };

async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

function item(place: City & Partial<Spot>, uv: number | null, wx: Wx, extra: string | null): TrackItem {
  const now = new Date(), h = wxNow(wx, now), day = wxDay(wx, place.tz, 0, now);
  const t = (iso: string) => dtf("en-GB", { timeZone: place.tz, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const best = bestWindow(place, day, place.tz);
  const v = h ? verdictFor(place, h) : { label: "No data", level: "ok" };
  return {
    slug: place.slug, name: place.name, region: place.region ?? place.country, kind: place.kind ?? "city",
    href: place.kind ? `/spot/${place.slug}` : `/city/${place.slug}`, uv,
    wind: h?.wind ?? null, gust: place.kind === "ski" ? summitGust(h?.gust ?? null, place.summit, place.slopes) : h?.gust ?? null,
    dirName: compassName(h?.dir ?? null), arrow: h?.dir ?? null,
    rainToday: Math.round(day.reduce((s, x) => s + (x.rain ?? 0), 0) * 10) / 10,
    verdict: { label: v.label, level: v.level }, best: best ? `${t(best.from)}–${t(best.to)}` : null, extra,
  };
}

export default async function TrackerPage() {
  const [cities, sea, snow] = await Promise.all([getAllCitiesUv(), getSeaUv(), getSnowUv()]);
  const places: { p: City & Partial<Spot>; uv: number | null; extra: string | null }[] = [
    ...cities.map((c) => ({ p: c.city as City & Partial<Spot>, uv: c.consensus.todayMax, extra: null })),
    ...sea.map((s) => ({ p: s.spot, uv: s.uv.consensus.todayMax, extra: s.conditions.waveM !== null ? `${s.conditions.waveM} m waves` : null })),
    ...snow.map((s) => ({ p: s.spot, uv: s.uv.consensus.todayMax, extra: s.conditions.freshCm48h !== null ? `${Math.round(s.conditions.freshCm48h)} cm fresh` : null })),
  ];
  const wxs = await pool(places, 6, ({ p }) => getWx(p));
  const items = places.map(({ p, uv, extra }, i) => item(p, uv, wxs[i], extra));
  const { phase } = sunInfo(getCity("amsterdam")!);
  return (
    <div className="page" data-phase={phase}>
      <Sky uvi={null} phase={phase} />
      <main className="panel">
        <div className="head">
          <div>
            <h1 className="label">Your spots</h1>
            <p className="sublabel">UV, wind and rain side by side</p>
          </div>
          <p className="label">{displayDate(new Date(), "Europe/Amsterdam")}</p>
        </div>
        <ModeNav active="tracker" />
        <p className="season-note">Tap Track on any city, beach or resort and it lands here, with the best three hours of the day. Kept on this device.</p>
        <TrackerView items={items} />
      </main>
    </div>
  );
}
