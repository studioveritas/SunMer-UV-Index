"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LookControls } from "./LookDock";

type Mode = "cities" | "sea" | "snow" | "tracker";
const ITEMS: { id: Mode; href: string; label: string; hint: string }[] = [
  { id: "cities", href: "/", label: "Cities", hint: "UV across European cities" },
  { id: "sea", href: "/sea", label: "Sea", hint: "Surf and beach spots" },
  { id: "snow", href: "/snow", label: "Snow", hint: "Ski resorts" },
  { id: "tracker", href: "/tracker", label: "Tracker", hint: "Your followed spots" },
];

function activeMode(path: string, snow: Set<string>): Mode | null {
  if (path === "/" || path.startsWith("/city/")) return "cities";
  if (path.startsWith("/sea")) return "sea";
  if (path.startsWith("/snow")) return "snow";
  if (path.startsWith("/tracker")) return "tracker";
  if (path.startsWith("/spot/")) return snow.has(path.split("/")[2] ?? "") ? "snow" : "sea";
  return null;
}

/**
 * The app bar: SunMer mark (home), the four modes, and the display control.
 * A translucent material that content scrolls under. On phones the modes move
 * to a bottom tab bar, where the thumb is, and the bar keeps only the mark.
 */
export function SiteHeader({ snowSlugs }: { snowSlugs: string[] }) {
  const path = usePathname() ?? "/";
  const active = activeMode(path, new Set(snowSlugs));
  const [open, setOpen] = useState(false);
  const pop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !pop.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  useEffect(() => setOpen(false), [path]);

  const nav = (cls: string) => (
    <nav className={cls} aria-label="Modes">
      {ITEMS.map((i) => (
        <Link key={i.id} href={i.href} title={i.hint} aria-current={active === i.id ? "page" : undefined}>
          <span className={`ico ico-${i.id}`} aria-hidden />
          <span className="txt">{i.label}</span>
        </Link>
      ))}
    </nav>
  );

  return (
    <>
      <header className="appbar">
        <div className="appbar-in">
          <Link href="/" className="brand" aria-label="SunMer UV, home">
            <span className="logo" aria-hidden />
            <span className="brand-uv">UV</span>
          </Link>
          <a className="motto" href="https://sunmer.co" aria-label="Move in the Light: SunMer.co" target="_blank" rel="noopener">
            <span className="logo-move" aria-hidden />
          </a>
          {nav("modenav top")}
          <div className="display" ref={pop}>
            <button type="button" className="display-btn" aria-expanded={open} aria-controls="display-pop" onClick={() => setOpen((o) => !o)}>
              <span className="ico ico-display" aria-hidden />
              <span className="txt">Display</span>
            </button>
            <div id="display-pop" className="display-pop" data-open={open} role="dialog" aria-label="Display">
              <LookControls />
            </div>
          </div>
        </div>
      </header>
      {nav("modenav tabbar")}
    </>
  );
}
