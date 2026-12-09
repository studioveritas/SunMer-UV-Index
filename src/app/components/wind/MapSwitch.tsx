"use client";

import { useEffect, useState } from "react";

const PREF = "sunmer:maplayer";
/** One Survey choice for every map on the site, remembered on this device. */
export function useSurvey(): [boolean, () => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => { try { setOn(localStorage.getItem(PREF) === "survey"); } catch {} };
    read(); window.addEventListener(PREF, read);
    return () => window.removeEventListener(PREF, read);
  }, []);
  const toggle = () => { try { localStorage.setItem(PREF, on ? "wind" : "survey"); } catch {} setOn(!on); window.dispatchEvent(new Event(PREF)); };
  return [on, toggle];
}

export function MapSwitch({ on, toggle, caption }: { on: boolean; toggle: () => void; caption?: React.ReactNode }) {
  return (
    <div className="map-layer">
      <button type="button" role="switch" aria-checked={on} className="map-switch" onClick={toggle}>
        <span className="sw-track" aria-hidden><span className="sw-knob" /></span>
        <span>Survey map</span>
      </button>
      {caption && <p className="map-layer-cap">{caption}</p>}
    </div>
  );
}
