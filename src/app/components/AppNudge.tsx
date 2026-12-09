"use client";

import { useEffect, useState } from "react";
import { APP_STORE_URL } from "@/lib/links";

const KEY = "sunmer:app-nudge";
const QUIET_DAYS = 30;

/**
 * Safari on iPhone shows Apple's Smart App Banner (the apple-itunes-app meta tag).
 * Chrome, Firefox, Edge and the Google app on iPhone ignore that tag, so they get
 * this card instead. iPhone and iPad only, never in the installed web app, and a
 * dismissal keeps it away for 30 days.
 */
export function AppNudge() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua);
    const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone;
    let quiet = false;
    try { quiet = Date.now() - Number(localStorage.getItem(KEY) ?? 0) < QUIET_DAYS * 864e5; } catch {}
    if (ios && otherBrowser && !standalone && !quiet) setShow(true);
  }, []);
  if (!show) return null;
  const close = () => { setShow(false); try { localStorage.setItem(KEY, String(Date.now())); } catch {} };
  return (
    <aside className="app-nudge" aria-label="SunMer UV app">
      <span className="nudge-icon" aria-hidden><span className="ico-sm" /></span>
      <span className="nudge-txt">
        <strong>SunMer UV</strong>
        <span>UV &amp; sun timer for iPhone</span>
      </span>
      <a className="nudge-get" href={APP_STORE_URL} target="_blank" rel="noopener" onClick={close}>Get</a>
      <button type="button" className="nudge-x" aria-label="Not now" onClick={close}>×</button>
    </aside>
  );
}
