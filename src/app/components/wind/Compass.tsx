import { band } from "./bands";

/** Compass rose with the wind arrow pointing where the wind blows to; optional green arc for the offshore sector. */
export function Compass({ dir, wind, offshoreFrom }: { dir: number | null; wind: number | null; offshoreFrom?: number }) {
  const ticks = Array.from({ length: 36 }, (_, i) => {
    const a = (i * 10 * Math.PI) / 180, major = i % 9 === 0, r0 = major ? 40 : 44;
    return <line key={i} x1={Math.sin(a) * r0} y1={-Math.cos(a) * r0} x2={Math.sin(a) * 48} y2={-Math.cos(a) * 48} stroke="currentColor" strokeOpacity={major ? 0.9 : 0.35} strokeWidth={major ? 1.6 : 1} />;
  });
  const arc = (a0: number, a1: number, r: number) => {
    const p = (a: number) => [Math.sin((a * Math.PI) / 180) * r, -Math.cos((a * Math.PI) / 180) * r];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  };
  return (
    <svg viewBox="-60 -60 120 120" className="compass-svg" role="img" aria-label={dir === null ? "No wind direction" : `Wind from ${Math.round(dir)} degrees`}>
      {ticks}
      {offshoreFrom != null && <path d={arc(offshoreFrom - 45, offshoreFrom + 45, 48)} fill="none" className="offshore-arc" strokeWidth={5} strokeLinecap="round" />}
      {["N", "E", "S", "W"].map((d, i) => (
        <text key={d} x={Math.sin((i * Math.PI) / 2) * 30} y={-Math.cos((i * Math.PI) / 2) * 30 + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill="currentColor">{d}</text>
      ))}
      {dir !== null && (
        <g transform={`rotate(${Math.round(dir + 180)})`}>
          <path d="M0 -46 L9 -20 L2.5 -24 L2.5 22 L-2.5 22 L-2.5 -24 L-9 -20 Z" className={`wfill w${band(wind)}`} stroke="var(--paper)" strokeWidth={1.2} />
        </g>
      )}
      <circle r={4} fill="currentColor" />
    </svg>
  );
}

/** Small arrow for rows and day cells: points where the wind blows to. */
export function WindArrow({ dir, wind, size = 22 }: { dir: number | null; wind: number | null; size?: number }) {
  if (dir === null) return null;
  return (
    <svg viewBox="-14 -14 28 28" width={size} height={size} aria-hidden className="warrow">
      <g transform={`rotate(${Math.round(dir + 180)})`}><path d="M0 -11 L5.5 4 L0 1.5 L-5.5 4 Z" className={`wfill w${band(wind)}`} /></g>
    </svg>
  );
}
