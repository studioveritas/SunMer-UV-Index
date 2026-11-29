"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { readFollow, writeFollow } from "./Star";

export interface TrackItem {
  slug: string; name: string; region: string; kind: string; href: string;
  uv: number | null; wind: number | null; gust: number | null; dirName: string; arrow: number | null;
  rainToday: number; verdict: { label: string; level: string }; best: string | null; extra: string | null;
}
type Sort = "best" | "uv" | "wind" | "rain";
const SCORE: Record<string, number> = { good: 3, ok: 2, warn: 1, bad: 0 };

export function TrackerView({ items }: { items: TrackItem[] }) {
  const [follow, setFollow] = useState<string[] | null>(null);
  const [sort, setSort] = useState<Sort>("best");
  useEffect(() => {
    const sync = () => setFollow(readFollow());
    sync(); window.addEventListener("sunmer:follow", sync);
    return () => window.removeEventListener("sunmer:follow", sync);
  }, []);
  const by = useMemo(() => new Map(items.map((i) => [i.slug, i])), [items]);
  if (!follow) return null;
  const list = follow.map((s) => by.get(s)).filter((x): x is TrackItem => !!x);
  const sorted = [...list].sort((a, b) =>
    sort === "uv" ? (b.uv ?? -1) - (a.uv ?? -1) : sort === "wind" ? (b.gust ?? -1) - (a.gust ?? -1) : sort === "rain" ? a.rainToday - b.rainToday
      : SCORE[b.verdict.level] - SCORE[a.verdict.level] || a.rainToday - b.rainToday);
  const remove = (slug: string) => writeFollow(follow.filter((x) => x !== slug));
  const add = (slug: string) => { if (slug && !follow.includes(slug)) writeFollow([...follow, slug]); };
  const others = items.filter((i) => !follow.includes(i.slug));

  return (
    <>
      <div className="tracker-tools">
        <div className="chips" role="group" aria-label="Sort">
          {([["best", "Best now"], ["uv", "UV"], ["wind", "Wind"], ["rain", "Driest"]] as [Sort, string][]).map(([k, l]) => (
            <button key={k} className="chip" aria-pressed={sort === k} onClick={() => setSort(k)}>{l}</button>
          ))}
        </div>
        <label className="add">
          <span className="label">Add</span>
          <select value="" onChange={(e) => add(e.target.value)} aria-label="Add a place to track">
            <option value="">A city, beach or resort…</option>
            {["city", "surf", "beach", "ski"].map((k) => (
              <optgroup key={k} label={{ city: "Cities", surf: "Surf", beach: "Beaches", ski: "Ski resorts" }[k]}>
                {others.filter((o) => o.kind === k).map((o) => <option key={o.slug} value={o.slug}>{o.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      {sorted.length === 0 ? (
        <p className="empty">Nothing tracked yet. Add a place above, or tap Track on any city, beach or resort.</p>
      ) : (
        <ol className="track-cards">
          {sorted.map((i) => (
            <li key={i.slug} className="track-card">
              <div className="tc-top">
                <Link href={i.href}><b>{i.name}</b><span>{i.region} · {i.kind === "city" ? "city" : i.kind}</span></Link>
                {i.arrow !== null && (
                  <svg viewBox="-14 -14 28 28" width={38} height={38} aria-hidden><g transform={`rotate(${Math.round(i.arrow + 180)})`}><path d="M0 -11 L5.5 4 L0 1.5 L-5.5 4 Z" fill="currentColor" /></g></svg>
                )}
              </div>
              <span className={`pill lvl-${i.verdict.level}`}>{i.verdict.label}</span>
              <dl className="tc-nums">
                <div><dt>UV peak</dt><dd>{i.uv ?? "–"}</dd></div>
                <div><dt>Gust{i.kind === "ski" ? " top" : ""}</dt><dd>{i.gust === null ? "–" : Math.round(i.gust)}</dd></div>
                <div><dt>Rain today</dt><dd>{i.rainToday < 0.1 ? "0" : i.rainToday.toFixed(1)}<small>mm</small></dd></div>
              </dl>
              <p className="tc-best">{i.best ? `Best ${i.best}` : "–"}{i.extra ? ` · ${i.extra}` : ""}</p>
              <button className="tc-remove" onClick={() => remove(i.slug)} aria-label={`Stop tracking ${i.name}`}>Remove</button>
            </li>
          ))}
        </ol>
      )}
      {sorted.length > 1 && (
        <div className="cmp-scroll">
          <table className="cmp">
            <thead><tr><th>Place</th><th>UV peak</th><th>Wind</th><th>Gust</th><th>Rain today</th><th>Now</th></tr></thead>
            <tbody>
              {sorted.map((i) => (
                <tr key={i.slug}><td>{i.name}</td><td>{i.uv ?? "–"}</td><td>{i.wind === null ? "–" : `${Math.round(i.wind)} ${i.dirName}`}</td><td>{i.gust === null ? "–" : Math.round(i.gust)}</td><td>{i.rainToday.toFixed(1)} mm</td><td>{i.verdict.label}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
