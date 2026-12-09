import Link from "next/link";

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
