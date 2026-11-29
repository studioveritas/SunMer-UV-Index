import type { WxHour } from "@/lib/wx";
import { dtf } from "@/lib/fmt";
import { band } from "./bands";

/** 24 hours of wind (solid) and gusts (pale) with direction arrows. Drawn on the server. */
export function WindStrip({ hours, tz, now }: { hours: WxHour[]; tz: string; now: Date }) {
  if (!hours.length) return null;
  const W = 720, H = 150, cw = W / 24, base = 100;
  const hourOf = (iso: string) => Number(dtf("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date(iso)));
  const max = Math.max(60, ...hours.map((h) => h.gust ?? h.wind ?? 0));
  const nowH = hourOf(now.toISOString());
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="wind-strip" role="img" aria-label="Wind and gusts over the day">
      {hours.map((h) => {
        const hr = hourOf(h.time), cx = cw * hr + cw / 2;
        const gh = ((h.gust ?? 0) / max) * 72, wh = ((h.wind ?? 0) / max) * 72;
        return (
          <g key={h.time}>
            <rect x={cx - cw * 0.32} y={base - gh} width={cw * 0.64} height={gh} rx={2} className={`wfill w${band(h.gust)} gust`} />
            <rect x={cx - cw * 0.32} y={base - wh} width={cw * 0.64} height={wh} rx={2} className={`wfill w${band(h.wind)}`} />
            {h.dir !== null && <g transform={`translate(${cx},${base - gh - 13}) rotate(${Math.round(h.dir + 180)})`}><path d="M0 -7 L4 3.5 L0 1.3 L-4 3.5 Z" fill="currentColor" /></g>}
            {hr % 3 === 0 && <>
              <text x={cx} y={118} textAnchor="middle" className="t">{String(hr).padStart(2, "0")}:00</text>
              <text x={cx} y={134} textAnchor="middle" className="v">{h.wind === null ? "–" : Math.round(h.wind)}/{h.gust === null ? "–" : Math.round(h.gust)}</text>
            </>}
            {hr === nowH && <rect x={cw * hr + 1} y={2} width={cw - 2} height={138} rx={3} fill="none" stroke="currentColor" strokeWidth={1.5} />}
          </g>
        );
      })}
      <text x={2} y={148} className="t">wind / gust km/h · arrows point where the wind blows</text>
    </svg>
  );
}
