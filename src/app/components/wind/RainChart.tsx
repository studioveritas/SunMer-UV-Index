import type { WxHour } from "@/lib/wx";
import { dtf } from "@/lib/fmt";

/** Rain per hour (bars) and chance of rain (line). Outlined bars fall as snow (air at or below 0.5 °C). */
export function RainChart({ hours, tz, snowAware = false }: { hours: WxHour[]; tz: string; snowAware?: boolean }) {
  if (!hours.length) return null;
  const W = 720, H = 180, cw = W / 24, top = 12, base = 142;
  const hourOf = (iso: string) => Number(dtf("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date(iso)));
  const max = Math.max(2, ...hours.map((h) => h.rain ?? 0));
  const pts = hours.filter((h) => h.pop !== null).map((h) => `${(cw * hourOf(h.time) + cw / 2).toFixed(1)},${(base - ((h.pop as number) / 100) * (base - top)).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="rain-chart" role="img" aria-label="Rain by hour and chance of rain">
      <line x1={0} x2={W} y1={base} y2={base} className="axis" />
      {[1, 2, 4, 8].filter((v) => v <= max).map((v) => {
        const y = base - (v / max) * (base - top);
        return <g key={v}><line x1={0} x2={W} y1={y} y2={y} className="grid" /><text x={W - 2} y={y - 4} textAnchor="end" className="t">{v} mm</text></g>;
      })}
      {hours.map((h) => {
        const hr = hourOf(h.time), cx = cw * hr + cw / 2, bh = ((h.rain ?? 0) / max) * (base - top);
        const snow = snowAware && h.temp !== null && h.temp <= 0.5 && (h.rain ?? 0) > 0;
        return (
          <g key={h.time}>
            {bh > 0 && <rect x={cx - cw * 0.3} y={base - bh} width={cw * 0.6} height={bh} rx={2} className={snow ? "snowbar" : "rainbar"} />}
            {hr % 3 === 0 && <text x={cx} y={base + 16} textAnchor="middle" className="t">{String(hr).padStart(2, "0")}:00</text>}
          </g>
        );
      })}
      {pts && <polyline points={pts} fill="none" stroke="currentColor" strokeWidth={1.5} />}
      <text x={2} y={H - 4} className="t">bars: rain mm/h{snowAware ? " (outlined: falls as snow)" : ""} · line: chance of rain %</text>
    </svg>
  );
}
