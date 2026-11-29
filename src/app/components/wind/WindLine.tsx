import { compassName, type WxHour, type Verdict } from "@/lib/wx";
import { WindArrow } from "./Compass";

/** One-line wind and rain summary for list rows. */
export function WindLine({ h, verdict, topGust }: { h: WxHour | null; verdict?: Verdict; topGust?: number | null }) {
  if (!h) return null;
  return (
    <span className="wind-line">
      <WindArrow dir={h.dir} wind={h.wind} size={16} />
      <span>{h.wind === null ? "–" : Math.round(h.wind)} km/h {compassName(h.dir)}</span>
      <span>gust {Math.round(topGust ?? h.gust ?? 0)}{topGust != null ? " top" : ""}</span>
      <span>{(h.rain ?? 0) < 0.1 ? "dry" : `${h.rain} mm/h`}</span>
      {verdict && <span className={`vdot lvl-${verdict.level}`}>{verdict.label}</span>}
    </span>
  );
}
