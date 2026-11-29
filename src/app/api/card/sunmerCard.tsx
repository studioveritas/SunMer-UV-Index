import { dtf } from "@/lib/fmt";
import type { CityUv } from "@/lib/types";
import { whoBand } from "@/lib/who";
import { bestHours } from "@/lib/bestHours";

const time = (iso: string, tz: string) =>
  dtf("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const dateLine = (d: Date, tz: string) =>
  dtf("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(d);

/**
 * SunMer Instagram card, after the Day Shield pack: black (or white) ground with
 * orange contour lines, the name set wide and heavy, the UV number in an
 * orange-red slab with dark contour lines.
 * `contour` and `slab` are SVG data URIs (the renderer draws them as images).
 */
export function SunMerCard({ uv, width, height, host, badge, mode, contour, slab }: {
  uv: CityUv; width: number; height: number; host: string; badge?: string; mode: "dark" | "light"; contour: string; slab: string;
}) {
  const { city } = uv;
  const night = uv.phase === "night";
  const day = night && uv.outlook[0] ? new Date(`${uv.outlook[0].date}T12:00:00Z`) : new Date();
  const value = night ? uv.outlook[0]?.max ?? null : uv.consensus.todayMax;
  const band = whoBand(night ? uv.outlook[0]?.category ?? null : uv.consensus.category);
  const best = bestHours(uv.uvCurve, day, city.lat, city.lon, new Date(0));
  const paper = mode === "dark" ? "#0C0C0D" : "#FFFFFF";
  const ink = mode === "dark" ? "#F5F3F0" : "#1B1B1D";
  const muted = mode === "dark" ? "#A29C96" : "#6C6A6F";
  const num = value === null ? "–" : String(value);
  const wide = width / height > 1.4;
  const u = wide ? height / 630 : width / 1080;
  const tall = height / width > 1.5;
  const square = height / width < 1.1;

  const label = { fontFamily: "Plex Mono Medium", fontSize: 26 * u, color: ink, textTransform: "uppercase" as const, letterSpacing: 1 * u };
  const facts: [string, string][] = [
    ["Level", band ? band.label : "No data"],
    ["Protect", best.protectFrom && best.protectUntil ? `${time(best.protectFrom, city.tz)}–${time(best.protectUntil, city.tz)}` : "Not needed"],
    ["Sunset", uv.sun.sunset ? time(uv.sun.sunset, city.tz) : "–"],
  ];
  const slabStyle = {
    display: "flex", position: "relative" as const, overflow: "hidden" as const, borderRadius: 6 * u,
    backgroundImage: "linear-gradient(155deg, #C93A22, #E2512F 55%, #F2683F)",
  };
  const Slab = ({ w, h, size }: { w: number | string; h: number; size: number }) => (
    <div style={{ ...slabStyle, width: w, height: h, padding: 28 * u, flexDirection: "column", justifyContent: "space-between" }}>
      <img src={slab} width={1400 * u} height={1400 * u} style={{ position: "absolute", left: 0, top: 0, opacity: 0.9 }} />
      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "Plex Mono Medium", fontSize: 24 * u, color: "#0C0C0D", textTransform: "uppercase" }}>
        <span>{night ? "Tomorrow's peak UV" : "Peak UV today"}</span>
        <span style={{ backgroundColor: "#0C0C0D", color: "#F5F3F0", padding: `${6 * u}px ${12 * u}px`, borderRadius: 4 * u }}>{band ? band.label : "–"}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", fontFamily: "Zalando Expanded", fontSize: size, lineHeight: 0.8, letterSpacing: -size * 0.06, color: "#0C0C0D" }}>{num}</div>
    </div>
  );

  if (wide) {
    return (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", backgroundColor: paper, padding: 44 * u, overflow: "hidden" }}>
        <img src={contour} width={width} height={width} style={{ position: "absolute", left: 0, top: 0, opacity: mode === "dark" ? 0.5 : 0.42 }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "50%", paddingRight: 28 * u }}>
          <div style={{ ...label, fontSize: 20 * u, display: "flex" }}>{`${dateLine(day, city.tz)}${badge ? ` · ${badge}` : ""}`}</div>
          <div style={{ display: "flex", fontFamily: "Zalando Expanded", fontSize: (city.name.length > 12 ? 52 : 68) * u, lineHeight: 1, letterSpacing: -2.5 * u, color: ink }}>{city.name}</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {facts.slice(0, 2).map(([k, v]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", ...label, fontSize: 18 * u, borderTop: `1px solid ${muted}`, paddingTop: 8 * u, marginTop: 8 * u }}><span>{k}</span><span>{v}</span></div>
            ))}
            <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "Plex Mono Medium", fontSize: 16 * u, color: muted, marginTop: 14 * u }}><span>SunMer UV</span><span>{host}</span></div>
          </div>
        </div>
        <Slab w="50%" h={542 * u} size={(num.length > 2 ? 230 : 300) * u} />
      </div>
    );
  }

  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", position: "relative", backgroundColor: paper, padding: `${(tall ? 150 : square ? 52 : 64) * u}px ${64 * u}px`, overflow: "hidden" }}>
      <img src={contour} width={height} height={height} style={{ position: "absolute", left: 0, top: 0, opacity: mode === "dark" ? 0.5 : 0.42 }} />
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span style={label}>{dateLine(day, city.tz)}</span>
        <span style={label}>{badge ?? city.country}</span>
      </div>
      <div style={{ display: "flex", fontFamily: "Zalando Expanded", fontSize: (city.name.length > 12 ? 104 : 136) * (square ? 0.8 : 1) * u, lineHeight: 0.98, letterSpacing: -5 * u, color: ink, marginTop: (tall ? 70 : square ? 24 : 40) * u }}>{city.name}</div>
      <div style={{ display: "flex", marginTop: (tall ? 56 : square ? 24 : 36) * u }}>
        <Slab w="100%" h={(tall ? 980 : square ? 400 : 560) * u} size={(num.length > 2 ? (tall ? 480 : square ? 260 : 330) : tall ? 640 : square ? 330 : 440) * u} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: 34 * u }}>
        {(square ? facts.slice(0, 2) : facts).map(([k, v]) => (
          <div key={k} style={{ display: "flex", justifyContent: "space-between", ...label, fontSize: (tall ? 32 : 28) * u, borderTop: `${2 * u}px solid ${mode === "dark" ? "rgba(245,243,240,0.18)" : "rgba(27,27,29,0.16)"}`, paddingTop: 12 * u, paddingBottom: 12 * u }}>
            <span>{k}</span><span>{v}</span>
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", left: 64 * u, right: 64 * u, bottom: (tall ? 140 : 48) * u, display: "flex", justifyContent: "space-between", fontFamily: "Plex Mono Medium", fontSize: 22 * u, color: muted }}>
        <span>SunMer UV</span><span>{host}</span>
      </div>
    </div>
  );
}
