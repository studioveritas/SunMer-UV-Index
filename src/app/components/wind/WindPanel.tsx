import type { City } from "@/lib/types";
import type { Spot } from "@/lib/config/spots";
import { beaufort, bestWindow, compassName, drySpells, feelsLike, summitGust, verdictFor, wxDay, wxNow, type Wx } from "@/lib/wx";
import { dtf } from "@/lib/fmt";
import { Compass } from "./Compass";
import { WindFlow } from "./WindFlow";
import { WindStrip } from "./WindStrip";
import { RainChart } from "./RainChart";

const SRC: Record<string, string> = { "met-office": "Met Office", "met-norway": "MET Norway", "open-meteo": "Open-Meteo" };
type Place = City & Partial<Spot>;

/** Wind, gusts and rain for one place: live flow, compass, sport verdict, 24-hour strip, rain chart, dry spells. */
export function WindPanel({ place, wx, now = new Date() }: { place: Place; wx: Wx; now?: Date }) {
  const tz = place.tz;
  const h = wxNow(wx, now);
  if (!h) return null;
  const day = wxDay(wx, tz, 0, now);
  const v = verdictFor(place, h);
  const ski = place.kind === "ski", surf = place.kind === "surf";
  const top = ski ? summitGust(h.gust, place.summit, place.slopes) : null;
  const topTemp = ski && h.temp !== null && place.summit && place.slopes ? h.temp - (6.5 * (place.summit - place.slopes)) / 1000 : null;
  const topWind = ski && h.wind !== null && place.summit && place.slopes ? h.wind * (1.25 + (place.summit - place.slopes) / 4000) : null;
  const feels = feelsLike(h.temp, h.wind);
  const bf = h.wind === null ? null : beaufort(h.wind);
  const t = (iso: string) => dtf("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const dry = drySpells(day, tz);
  const best = bestWindow(place, day, tz);
  const rainToday = day.reduce((s, x) => s + (x.rain ?? 0), 0);
  const snowToday = ski ? day.filter((x) => x.temp !== null && x.temp <= 0.5).reduce((s, x) => s + (x.rain ?? 0), 0) : 0;
  const offshoreFrom = surf && place.facing != null ? (place.facing + 180) % 360 : undefined;

  return (
    <section className="block wind-block" aria-labelledby={`wind-${place.slug}`}>
      <div className="wind-head">
        <p className="label" id={`wind-${place.slug}`}>Wind now{ski ? ` at ${place.slopes?.toLocaleString("en-GB")} m` : ""}</p>
        <p className="note">From {wx.sources.map((s) => SRC[s]).join(", ")}</p>
      </div>
      <div className="wind-grid">
        <div className="wind-flow">
          <WindFlow seed={place.slug} dir={h.dir} wind={h.wind} rough={ski ? 3.4 : 2.2} facing={surf || place.kind === "beach" ? place.facing : undefined} label={`Animated wind from the ${compassName(h.dir)} at ${Math.round(h.wind ?? 0)} km/h`} />
          <div className="compass"><Compass dir={h.dir} wind={h.wind} offshoreFrom={offshoreFrom} /></div>
          <div className="wind-tags">
            <span className={`pill lvl-${v.level}`}>{v.label}</span>
            {surf && place.facing != null && <span className="pill">{compassName(h.dir)} wind, beach faces {compassName(place.facing)}</span>}
          </div>
        </div>
        <div className="wind-stats">
          <p className="wind-big">{h.wind === null ? "–" : Math.round(h.wind)}<small>km/h</small></p>
          <dl className="wind-facts">
            <div><dt>Gusts</dt><dd>{h.gust === null ? "–" : Math.round(h.gust)} <small>km/h</small></dd></div>
            <div><dt>From</dt><dd>{compassName(h.dir)} <small>{h.dir === null ? "" : `${Math.round(h.dir)}°`}</small></dd></div>
            <div><dt>Beaufort</dt><dd>{bf ? bf.force : "–"} <small>{bf?.name.toLowerCase()}</small></dd></div>
            <div><dt>Feels like</dt><dd>{feels === null ? "–" : `${Math.round(feels)}°`} <small>{h.temp === null ? "" : `air ${Math.round(h.temp)}°`}</small></dd></div>
            {ski && <div><dt>Summit gusts</dt><dd>{top === null ? "–" : Math.round(top)} <small>km/h, estimate</small></dd></div>}
            {ski && <div><dt>Feels like at the top</dt><dd>{topTemp === null ? "–" : `${Math.round(feelsLike(topTemp, topWind) ?? topTemp)}°`}</dd></div>}
          </dl>
          {v.detail && <p className="note">{v.detail}</p>}
        </div>
      </div>
      <div className="chart-scroll"><WindStrip hours={day} tz={tz} now={now} /></div>

      <div className="wind-head rain-head">
        <p className="label">{ski ? "Rain and snow" : "Rain"} today</p>
        <p className="note">{rainToday < 0.1 ? "Dry" : `${rainToday.toFixed(1)} mm`}{ski && snowToday >= 1 ? ` · about ${Math.round(snowToday)} cm of snow` : ""}</p>
      </div>
      <div className="chart-scroll"><RainChart hours={day} tz={tz} snowAware={ski} /></div>
      <div className="wind-windows">
        {dry.length ? dry.map((d) => <span key={d.from} className="pill lvl-good">Dry {t(d.from)}–{t(d.to)}</span>) : <span className="pill">No dry spell between 07:00 and 20:00</span>}
        {best && <span className="pill">Best: {t(best.from)}–{t(best.to)}, {best.verdict.label.toLowerCase()}</span>}
      </div>
      {ski && <p className="note">Summit gusts are estimated from slope-height forecasts; lifts close on gusts and direction, so check the resort before you go.</p>}
    </section>
  );
}
