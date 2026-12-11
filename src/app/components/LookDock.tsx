"use client";

import { useEffect, useState } from "react";

export type Look = "sunmer";
export type Mode = "dark" | "light";
const THEME: Record<Mode, string> = { dark: "#0c0c0d", light: "#ffffff" };

function read(): { look: Look; mode: Mode } {
  const d = document.documentElement.dataset;
  return { look: "sunmer", mode: d.mode === "light" ? "light" : "dark" };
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
 * The mode switch: SunMer dark (default) or light, remembered on this device. Lives in the app bar's Display popover.
 */
export function LookControls() {
  const s = useLook();
  function apply(mode: Mode) {
    const root = document.documentElement;
    root.classList.add("look-shift");
    root.dataset.look = "sunmer";
    root.dataset.mode = mode;
    try { localStorage.removeItem("sunmer:look"); localStorage.setItem("sunmer:mode", mode); } catch {}
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME[mode]);
    window.dispatchEvent(new Event("sunmer:look"));
    window.setTimeout(() => root.classList.remove("look-shift"), 450);
  }
  if (!s) return null;
  return (
    <div className="look-controls">
      <p className="pop-label">Mode</p>
      <div className="seg" role="group" aria-label="Mode">
        <button type="button" aria-pressed={s.mode === "dark"} onClick={() => apply("dark")}>Dark</button>
        <button type="button" aria-pressed={s.mode === "light"} onClick={() => apply("light")}>Light</button>
      </div>
    </div>
  );
}
