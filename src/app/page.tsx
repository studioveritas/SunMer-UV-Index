import Link from "next/link";
import { getAllCitiesUv } from "@/lib/service";
import { displayDate } from "@/lib/palette";
import { PaletteDots, Sky } from "./ui";
import { getCity } from "@/lib/config/cities";
import { sunInfo } from "@/lib/service";
import { SEASON_COPY, seasonFor } from "@/lib/season";
import { wxSummaries } from "@/lib/wxList";
import { WindLine } from "./components/wind/WindLine";
import { WindMap } from "./components/wind/WindMap";
import { Headlines, headlinesFor } from "./components/Headlines";

export const revalidate = 900;

export default async function Home() {
  const cities = await getAllCitiesUv();
  const wx = await wxSummaries(cities.map((c) => c.city));
  const ranked = [...cities].sort((a, b) => (b.consensus.todayMax ?? -1) - (a.consensus.todayMax ?? -1));
  const top = ranked[0]?.consensus.todayMax ?? null;
  const { phase } = sunInfo(getCity("amsterdam")!);
  const season = SEASON_COPY[seasonFor(new Date())];

  return (
    <div className="page" data-phase={phase}>
      <Sky uvi={top} phase={phase} />
      <main className="panel">
        <div className="head">
          <div>
            <h1 className="label">Today's UV across Europe <PaletteDots /></h1>
            <p className="sublabel">{cities.length} cities, strongest sun first</p>
          </div>
          <p className="label">{displayDate(new Date(), "Europe/Amsterdam")}</p>
        </div>
        <p className="season-note">
          <span className="label">{season.name}</span>{" "}
          <Link href={`/${season.lead}`}>{season[season.lead]}</Link>
        </p>

        <Headlines label="Headlines across the cities" items={headlinesFor(cities.map(({ city, consensus }) => ({ slug: city.slug, name: city.name, href: `/city/${city.slug}`, uv: consensus.todayMax, gust: wx[city.slug]?.h?.gust ?? null, wind: wx[city.slug]?.h?.wind ?? null })), "Cities")} />

        <div className="map-wrap">
          <WindMap
            label="Animated wind across the cities"
            points={cities.map(({ city }) => ({ slug: city.slug, href: `/city/${city.slug}`, name: city.name, lat: city.lat, lon: city.lon, dir: wx[city.slug]?.h?.dir ?? null, wind: wx[city.slug]?.h?.wind ?? null, gust: wx[city.slug]?.h?.gust ?? null }))}
          />
          <p className="map-tag"><span className="label">Wind now</span> dots by gust strength</p>
        </div>

        <ol className="cities">
          {ranked.map(({ city, consensus }) => (
            <li key={city.slug}>
              <Link href={`/city/${city.slug}`}>
                <span>
                  <span className="name">{city.name}</span>
                  <span className="country">{city.country}</span>
                  <WindLine h={wx[city.slug]?.h ?? null} verdict={wx[city.slug]?.verdict} />
                </span>
                <span className="track" aria-hidden>
                  <span
                    style={{
                      ["--w" as string]: `${Math.min(100, ((consensus.todayMax ?? 0) / 12) * 100)}%`,
                      // keep one colour scale across all rows: UV 12 = scarlet-violet end
                      ["--full" as string]: `${(100 / Math.max(1, Math.min(100, ((consensus.todayMax ?? 0) / 12) * 100))) * 100}%`,
                    }}
                  />
                </span>
                <span className="uv" aria-label={`Peak UV ${consensus.todayMax ?? "unknown"}`}>{consensus.todayMax ?? "–"}</span>
              </Link>
            </li>
          ))}
        </ol>
        <p className="note" style={{ marginTop: "2rem" }}>
          <Link href="/ground-truth">How accurate is this? We check satellite and forecasts against RIVM's ground station every day.</Link>{" "}
          · <Link href="/share">Post today&apos;s UV to Instagram</Link>
        </p>
      </main>
    </div>
  );
}
