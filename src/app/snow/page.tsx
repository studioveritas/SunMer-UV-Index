import Link from "next/link";
import type { Metadata } from "next";
import { getSnowUv } from "@/lib/spotService";
import { getCity } from "@/lib/config/cities";
import { sunInfo } from "@/lib/service";
import { displayDate } from "@/lib/palette";
import { Sky } from "../ui";
import { SeasonNote } from "../components/SeasonNote";
import { SpotList } from "../components/SpotList";
import { wxSummaries } from "@/lib/wxList";
import { WindMap } from "../components/wind/WindMap";
import { Headlines, headlinesFor } from "../components/Headlines";

export const revalidate = 900;
export const metadata: Metadata = { title: "Snow: UV in the Alps", description: "UV on the slopes at the top ski resorts in France, Austria, Italy and Switzerland, corrected for altitude and snow." };

export default async function SnowPage() {
  const spots = await getSnowUv();
  const wx = await wxSummaries(spots.map((s) => s.spot));
  const top = Math.max(-1, ...spots.map((s) => s.uv.consensus.todayMax ?? -1));
  const { phase } = sunInfo(getCity("munich")!);
  return (
    <div className="page" data-phase={phase}>
      <Sky uvi={top < 0 ? null : top} phase={phase} />
      <main className="panel">
        <div className="head">
          <div>
            <h1 className="label">Today&apos;s UV on the slopes</h1>
            <p className="sublabel">{spots.length} ski resorts in France, Austria, Italy and Switzerland</p>
          </div>
          <p className="label">{displayDate(new Date(), "Europe/Paris")}</p>
        </div>
        <SeasonNote mode="snow" />
        <Headlines label="Headlines across the resorts" items={headlinesFor(spots.map(({ spot, uv }) => ({ slug: spot.slug, name: spot.name, href: `/spot/${spot.slug}`, uv: uv.consensus.todayMax, gust: wx[spot.slug]?.topGust ?? wx[spot.slug]?.h?.gust ?? null, wind: wx[spot.slug]?.h?.wind ?? null })), "Resorts")} />

        <div className="map-wrap">
          <WindMap
            label="Animated wind over the ski resorts"
            terrain={1}
            points={spots.map(({ spot }) => ({ slug: spot.slug, href: `/spot/${spot.slug}`, name: spot.name, lat: spot.lat, lon: spot.lon, dir: wx[spot.slug]?.h?.dir ?? null, wind: wx[spot.slug]?.h?.wind ?? null, gust: wx[spot.slug]?.topGust ?? wx[spot.slug]?.h?.gust ?? null }))}
          />
          <p className="map-tag"><span className="label">Wind now</span> dots by summit gust strength · tap one</p>
        </div>
        <SpotList wx={wx} groups={[
          { title: "France", spots: spots.filter((s) => s.spot.country === "FR") },
          { title: "Austria", spots: spots.filter((s) => s.spot.country === "AT") },
          { title: "Italy", spots: spots.filter((s) => s.spot.country === "IT") },
          { title: "Switzerland", spots: spots.filter((s) => s.spot.country === "CH") },
        ]} />
        <p className="note" style={{ marginTop: "2rem" }}>
          Peak UV at typical skiing altitude, corrected for height and snow cover. Open a resort for the summit and village. <Link href="/sea">Sea</Link> · <Link href="/">Cities</Link>
        </p>
      </main>
    </div>
  );
}
