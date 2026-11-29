"use client";

import { useEffect, useState } from "react";

export type Look = "sunmer" | "vibrant";
export type Mode = "dark" | "light";
const THEME: Record<string, string> = { "sunmer-dark": "#0c0c0d", "sunmer-light": "#ffffff", "vibrant-light": "#fbfaf8", "vibrant-dark": "#fbfaf8" };

function read(): { look: Look; mode: Mode } {
  const d = document.documentElement.dataset;
  return { look: d.look === "vibrant" ? "vibrant" : "sunmer", mode: d.mode === "light" ? "light" : "dark" };
}

/** Current look and mode, kept in step with the dock. */
export function useLook() {
  const [s, setS] = useState<{ look: Look; mode: Mode } | null>(null);
  useEffect(() => {
    setS(read());
    const on = () => setS(read());
    window.addEventListener("sunmer:look", on);
    return () => window.removeEventListener("sunmer:look", on);
  }, []);
  return s;
}

/**
 * The look switch everyone sees: SunMer (dark or light) or Vibrant.
 * SunMer dark leads; the choice is remembered on this device.
 */
export function LookDock() {
  const s = useLook();
  function apply(look: Look, mode: Mode) {
    const root = document.documentElement;
    root.dataset.look = look;
    root.dataset.mode = mode;
    try { localStorage.setItem("sunmer:look", look); localStorage.setItem("sunmer:mode", mode); } catch {}
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME[`${look}-${mode}`]);
    window.dispatchEvent(new Event("sunmer:look"));
  }
  if (!s) return null;
  return (
    <div className="dock" role="group" aria-label="Look">
      <span className="seg">
        <button aria-pressed={s.look === "sunmer"} onClick={() => apply("sunmer", s.mode)}>SunMer</button>
        <button aria-pressed={s.look === "vibrant"} onClick={() => apply("vibrant", s.mode)}>Vibrant</button>
      </span>
      {s.look === "sunmer" && (
        <>
          <span className="sep" aria-hidden />
          <span className="seg">
            <button aria-pressed={s.mode === "dark"} onClick={() => apply("sunmer", "dark")}>Dark</button>
            <button aria-pressed={s.mode === "light"} onClick={() => apply("sunmer", "light")}>Light</button>
          </span>
        </>
      )}
    </div>
  );
}
