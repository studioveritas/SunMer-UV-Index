"use client";

import { useLook } from "./LookDock";

/** Post-format preview in the visitor's current look. */
export function ShareThumb({ slug, alt }: { slug: string; alt: string }) {
  const ls = useLook();
  const look = ls ? `sunmer&mode=${ls.mode}` : null;
  // eslint-disable-next-line @next/next/no-img-element
  return look ? <img src={`/api/card/${slug}?format=post&look=${look}`} alt={alt} loading="lazy" /> : <div style={{ aspectRatio: "4 / 5" }} />;
}
