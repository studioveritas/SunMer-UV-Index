import Link from "next/link";
import { dtf } from "@/lib/fmt";
import type { City } from "@/lib/types";
import type { Spot } from "@/lib/config/spots";
import { beaufort, bestWindow, compassName, summitGust, verdictFor, wxDay, wxNow, type Wx } from "@/lib/wx";

type Place = City & Partial<Spot>;

export type Headline = { label: string; value: string; unit?: string; sub: string; href?: string; tone?: "uv" | "wind" | "calm" };

/**
 * The dashboard's first band: three or four headline tiles that answer the
 * page's question before any scrolling. Each tile names its place and links to it.
 */
export function Headlines({ items, label }: { items: Headline[]; label: string }) {
  return (
    <section className="tiles" aria-label={label}>
      {items.map((t) => {
        const body = (
          <>
            <span className="tile-k">{t.label}</span>
            <span className="tile-v">{t.value}{t.unit && <small>{t.unit}</small>}</span>
            <span className="tile-s">{t.sub}</span>
          </>
        );
        return t.href ? (
          <Link key={t.label} href={t.href} className={`tile tone-${t.tone ?? "uv"}`}>{body}</Link>
        ) : (
          <div key={t.label} className={`tile tone-${t.tone ?? "uv"}`}>{body}</div>
        );
      })}
    </section>
  );
}

type Row = { slug: string; name: string; href: string; uv: number | null; gust: number | null; wind: number | null };

/** Strongest sun, gentlest sun, strongest gusts, calmest: the four facts a list page leads with. */
export function headlinesFor(rows: Row[], noun: string): Headline[] {
  const uv = rows.filter((r) => r.uv !== null).sort((a, b) => b.uv! - a.uv!);
  const gust = rows.filter((r) => r.gust !== null).sort((a, b) => b.gust! - a.gust!);
  const out: Headline[] = [];
  if (uv[0]) out.push({ label: "Strongest sun", value: String(uv[0].uv), unit: "uvi", sub: uv[0].name, href: uv[0].href, tone: "uv" });
  if (uv.length > 1) out.push({ label: "Gentlest sun", value: String(uv[uv.length - 1].uv), unit: "uvi", sub: uv[uv.length - 1].name, href: uv[uv.length - 1].href, tone: "calm" });
  if (gust[0]) out.push({ label: "Strongest gusts", value: String(Math.round(gust[0].gust!)), unit: "km/h", sub: gust[0].name, href: gust[0].href, tone: "wind" });
  if (gust.length > 1) {
    const calm = gust[gust.length - 1];
    out.push({ label: "Calmest", value: String(Math.round(calm.gust!)), unit: "km/h", sub: calm.name, href: calm.href, tone: "calm" });
  }
  if (!out.length) out.push({ label: noun, value: String(rows.length), sub: "Waiting for sources", tone: "calm" });
  return out;
}

/**
 * Detail pages: the four answers before the scroll. Wind now, gusts (summit gusts
 * at a resort), rain today, and the best three hours by wind and rain.
 */
export function detailHeadlines(place: Place & { summit?: number }, wx: Wx, tz: string, now = new Date()): Headline[] {
  const h = wxNow(wx, now);
  const day = wxDay(wx, tz, 0, now);
  const ski = place.kind === "ski";
  const time = (iso: string) => dtf("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  const hour = (iso: string) => time(iso).slice(0, 2);
  const out: Headline[] = [];
  if (h) {
    const v = verdictFor(place, h);
    out.push({ label: "Wind now", value: h.wind === null ? "–" : String(Math.round(h.wind)), unit: "km/h", sub: [h.dir !== null ? `From ${compassName(h.dir)}` : null, v.label].filter(Boolean).join(" · "), tone: "wind" });
    const g = ski ? summitGust(h.gust, place.summit, place.slopes) : h.gust;
    out.push({ label: ski ? "Summit gusts" : "Gusts", value: g === null ? "–" : String(Math.round(g)), unit: "km/h", sub: g === null ? "No gust data" : `Force ${beaufort(g).force}, ${beaufort(g).name.toLowerCase()}`, tone: "calm" });
  }
  if (day.length) {
    const rain = day.reduce((s, x) => s + (x.rain ?? 0), 0);
    const pop = Math.max(0, ...day.map((x) => x.pop ?? 0));
    out.push({ label: ski ? "Rain or snow today" : "Rain today", value: rain < 0.1 ? "Dry" : rain.toFixed(1), unit: rain < 0.1 ? undefined : "mm", sub: pop ? `Chance up to ${Math.round(pop)}%` : "No rain expected", tone: "calm" });
    const best = bestWindow(place, day, tz);
    if (best) out.push({ label: "Best window", value: `${hour(best.from)}–${hour(best.to)}`, sub: `${time(best.from)} to ${time(best.to)} · ${best.verdict.label}`, tone: "calm" });
  }
  return out;
}
