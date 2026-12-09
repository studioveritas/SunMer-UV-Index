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
 * The look switch: SunMer (dark or light) or Vibrant. SunMer dark leads;
 * the choice is remembered on this device. Lives in the app bar's Display popover.
 */
export function LookControls() {
  const s = useLook();
  function apply(look: Look, mode: Mode) {
    const root = document.documentElement;
    root.classList.add("look-shift");
    root.dataset.look = look;
    root.dataset.mode = mode;
    try { localStorage.setItem("sunmer:look", look); localStorage.setItem("sunmer:mode", mode); } catch {}
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME[`${look}-${mode}`]);
    window.dispatchEvent(new Event("sunmer:look"));
    window.setTimeout(() => root.classList.remove("look-shift"), 450);
  }
  if (!s) return null;
  return (
    <div className="look-controls">
      <p className="pop-label">Look</p>
      <div className="seg" role="group" aria-label="Look">
        <button type="button" aria-pressed={s.look === "sunmer"} onClick={() => apply("sunmer", s.mode)}>SunMer</button>
        <button type="button" aria-pressed={s.look === "vibrant"} onClick={() => apply("vibrant", s.mode)}>Vibrant</button>
      </div>
      <p className="pop-label">Mode</p>
      <div className="seg" role="group" aria-label="Mode">
        <button type="button" disabled={s.look !== "sunmer"} aria-pressed={s.look === "sunmer" && s.mode === "dark"} onClick={() => apply("sunmer", "dark")}>Dark</button>
        <button type="button" disabled={s.look !== "sunmer"} aria-pressed={s.look === "sunmer" && s.mode === "light"} onClick={() => apply("sunmer", "light")}>Light</button>
      </div>
      {s.look !== "sunmer" && <p className="pop-note">Vibrant follows the sun. Dark and light are SunMer modes.</p>}
    </div>
  );
}
