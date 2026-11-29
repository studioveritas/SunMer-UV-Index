"use client";

import { useEffect, useRef } from "react";
import { contours, cssVar, fbm, hashStr, stream } from "./canvas";

/**
 * Local wind over contour terrain. Particles stream in the wind direction and
 * bend along the contour lines (a divergence-free nudge, so they never pile up).
 * For sea spots the side the beach faces is shaded and labelled SEA / LAND.
 */
export function WindFlow({ seed, dir, wind, rough = 2.2, facing, label }: { seed: string; dir: number | null; wind: number | null; rough?: number; facing?: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || dir === null || wind === null) return;
    const s = hashStr(seed) % 997;
    const h = (x: number, y: number, asp: number) => fbm(x * rough * asp, y * rough, s);
    const rad = ((dir + 180) * Math.PI) / 180, ux = Math.sin(rad), uy = -Math.cos(rad);
    const sp = 0.35 + wind / 38, kd = rough > 3 ? 0.22 : 0.1;
    return stream(cv, {
      count: window.innerWidth < 600 ? 420 : 820,
      field: (x, y, W, H) => {
        const asp = W / H, e = 0.01;
        const gx = (h(x + e, y, asp) - h(x - e, y, asp)) / (2 * e), gy = (h(x, y + e, asp) - h(x, y - e, asp)) / (2 * e);
        const side = Math.sign(ux * -gy + uy * gx) || 1;
        const vx = ux - gy * kd * side, vy = uy + gx * kd * side, m = Math.hypot(vx, vy) || 1;
        const lift = 1 + (h(x, y, asp) - 0.5) * (rough > 3 ? 1.2 : 0.4);
        return { vx: (vx / m) * sp * 1.7 * lift, vy: (vy / m) * sp * 1.7 * lift, k: wind * lift };
      },
      background: (b, W, H) => {
        b.clearRect(0, 0, W, H);
        const asp = W / H, lv: number[] = [];
        for (let v = 0.2; v < 0.85; v += 0.035) lv.push(v);
        const major = cssVar(cv, "--contour-major") || "rgba(242,104,63,.34)", minor = cssVar(cv, "--contour-minor") || "rgba(242,104,63,.12)";
        contours(b, W, H, (x, y) => h(x, y, asp), lv, (i) => (i % 5 === 0 ? major : minor), (i) => (i % 5 === 0 ? 1.2 : 0.75));
        if (facing != null) {
          const fr = (facing * Math.PI) / 180, fx = Math.sin(fr), fy = -Math.cos(fr);
          const g = b.createLinearGradient(W / 2 - (fx * W) / 2, H / 2 - (fy * H) / 2, W / 2 + (fx * W) / 2, H / 2 + (fy * H) / 2);
          const sea = cssVar(cv, "--sea-tint") || "rgba(127,127,127,.08)";
          g.addColorStop(0, "transparent"); g.addColorStop(0.55, "transparent"); g.addColorStop(0.56, sea); g.addColorStop(1, sea);
          b.fillStyle = g; b.fillRect(0, 0, W, H);
          b.font = "500 11px 'IBM Plex Mono', monospace"; b.fillStyle = cssVar(cv, "--muted") || "#888"; b.textAlign = "center";
          b.fillText("SEA", W / 2 + fx * W * 0.36, H / 2 + fy * H * 0.36); b.fillText("LAND", W / 2 - fx * W * 0.36, H / 2 - fy * H * 0.36);
        }
      },
    });
  }, [seed, dir, wind, rough, facing]);
  return <canvas ref={ref} className="wind-canvas" aria-label={label} role="img" />;
}
