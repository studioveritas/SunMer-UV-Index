import type { Wx } from "@/lib/wx";
import { wxDaily } from "@/lib/wx";
import { dtf } from "@/lib/fmt";
import { WindArrow } from "./Compass";

/** Seven days of wind and rain: midday direction, strongest gust, total rain. */
export function WxWeek({ wx, tz }: { wx: Wx; tz: string }) {
  const days = wxDaily(wx, tz);
  if (!days.length) return null;
  return (
    <section className="block">
      <p className="label">Wind and rain this week</p>
      <ol className="wx-week">
        {days.map((d, i) => (
          <li key={d.date}>
            <span className="d">{i === 0 ? "Today" : dtf("en-GB", { timeZone: tz, weekday: "short" }).format(new Date(`${d.date}T12:00:00Z`))}</span>
            <WindArrow dir={d.dir} wind={d.wind} size={30} />
            <span className="g">{d.maxGust === null ? "–" : Math.round(d.maxGust)}<small>gust</small></span>
            <span className="r">{d.rain < 0.3 ? "Dry" : `${Math.round(d.rain)} mm`}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
