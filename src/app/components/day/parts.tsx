import type { DayHour, Level } from "@/lib/dayTypes";

const UV_FILL = (uv: number) => (uv < 1 ? "var(--lab-uv0)" : uv < 3 ? "var(--lab-uv1)" : uv < 6 ? "var(--lab-uv2)" : uv < 8 ? "var(--lab-uv3)" : "var(--lab-uv4)");

/**
 * One strip, three readings: UV as bars, wind as arrows sized by speed
 * (pointing where the wind blows), rain as drops under the axis.
 * `at` marks a chosen time; `band` shades a window (best hours).
 */
export function DayStrip({ hours, tz, at, band, height = 120, labels = true }: { hours: DayHour[]; tz: string; at?: number | null; band?: { from: number; to: number } | null; height?: number; labels?: boolean }) {
  if (!hours.length) return null;
  const W = 600, H = height, top = 22, base = H - 26, n = hours.length, bw = W / n;
  const maxUv = Math.max(4, ...hours.map((h) => h.uv));
  const t0 = hours[0].t, t1 = hours[n - 1].t + 3600e3, x = (t: number) => ((t - t0) / (t1 - t0)) * W;
  const fmt = (t: number) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(new Date(t));
  return (
    <svg className="lab-strip" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="UV, wind and rain through the day">
      {band && <rect x={x(band.from)} y={top - 6} width={Math.max(0, x(band.to) - x(band.from))} height={base - top + 6} className="lab-band" rx="3" />}
      {hours.map((h, i) => {
        const bh = Math.max(1.5, (h.uv / maxUv) * (base - top - 18));
        return (
          <g key={h.t}>
            <rect x={i * bw + bw * 0.18} y={base - bh} width={bw * 0.64} height={bh} rx="1.5" style={{ fill: UV_FILL(h.uv) }} />
            {h.dir !== null && h.wind !== null && i % 2 === 0 && (
              <g transform={`translate(${i * bw + bw / 2} ${top - 8}) rotate(${h.dir + 180})`}>
                <path d={`M0 ${-3 - Math.min(5, h.wind / 8)} L3 4 L0 2 L-3 4 Z`} className="lab-arrow" />
              </g>
            )}
            {(h.rain ?? 0) >= 0.1 && <circle cx={i * bw + bw / 2} cy={base + 7} r={Math.min(3.4, 1.2 + (h.rain ?? 0))} className="lab-drop" />}
          </g>
        );
      })}
      <line x1="0" x2={W} y1={base} y2={base} className="lab-axis" />
      {at != null && at >= t0 && at <= t1 && <line x1={x(at)} x2={x(at)} y1={top - 14} y2={base + 2} className="lab-now" />}
      {labels && hours.filter((h) => h.hour % 3 === 0).map((h) => (
        <text key={h.t} x={x(h.t) + 2} y={H - 3} className="lab-tick">{fmt(h.t)}</text>
      ))}
    </svg>
  );
}

export function Pill({ level, children }: { level?: Level; children: React.ReactNode }) {
  return <span className={`lab-pill ${level ? `lv-${level}` : ""}`}>{children}</span>;
}

export function Arrow({ dir, size = 22 }: { dir: number | null; size?: number }) {
  if (dir === null) return null;
  return (
    <svg width={size} height={size} viewBox="-12 -12 24 24" aria-hidden className="lab-arrow-big">
      <g transform={`rotate(${dir + 180})`}><path d="M0 -10 L6 6 L0 3 L-6 6 Z" /></g>
    </svg>
  );
}
