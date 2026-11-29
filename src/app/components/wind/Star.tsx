"use client";

import { useEffect, useState } from "react";

export const FOLLOW_KEY = "sunmer:follow";
export const DEFAULT_FOLLOW = ["hossegor", "fistral", "zermatt", "verbier", "val-thorens", "amsterdam"];
export function readFollow(): string[] {
  try { const v = localStorage.getItem(FOLLOW_KEY); return v ? (JSON.parse(v) as string[]) : DEFAULT_FOLLOW; } catch { return DEFAULT_FOLLOW; }
}
export function writeFollow(list: string[]) {
  try { localStorage.setItem(FOLLOW_KEY, JSON.stringify(list)); } catch {}
  window.dispatchEvent(new Event("sunmer:follow"));
}

/** Track or untrack a place; tracked places appear on /tracker. Remembered on this device. */
export function Star({ slug, name }: { slug: string; name: string }) {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    const sync = () => setOn(readFollow().includes(slug));
    sync(); window.addEventListener("sunmer:follow", sync);
    return () => window.removeEventListener("sunmer:follow", sync);
  }, [slug]);
  if (on === null) return null;
  return (
    <button className="star" aria-pressed={on} onClick={() => { const l = readFollow(); writeFollow(on ? l.filter((x) => x !== slug) : [...l, slug]); }}>
      <svg viewBox="0 0 24 24" aria-hidden width={16} height={16}><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill="currentColor" /></svg>
      <span>{on ? "Tracking" : `Track ${name}`}</span>
    </button>
  );
}
