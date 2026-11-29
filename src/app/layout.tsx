import type { Metadata, Viewport } from "next";
import "@fontsource/jost/300.css";
import "@fontsource/jost/400.css";
import "@fontsource/roboto-mono/400.css";
import "@fontsource/ibm-plex-mono/300.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/zalando-sans/400.css";
import "@fontsource/zalando-sans/700.css";
import "@fontsource/zalando-sans-expanded/800.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./globals.css";
import "./vibrant.css";
import "./sunmer.css";
import "./wind.css";
import { PROVIDERS } from "@/lib/providers";
import { knmiObservedMeta } from "@/lib/providers/knmiObserved";
import { demoMode } from "@/lib/demo";
import { LookDock } from "./components/LookDock";
import { APPLE_LEGAL_URL, APPLE_LOGO } from "@/lib/providers/appleWeather";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: "SunMer UV",
  description: "Today's UV across European cities, cross-checked across national weather services.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "SunMer UV", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#0c0c0d", width: "device-width", initialScale: 1 };

/**
 * Two looks: SunMer (leads, dark by default, with a light mode) and Vibrant.
 * Order: ?look= / ?mode= in the URL, then this device's last choice, then SunMer dark.
 * Runs before paint, so there is no flash of the wrong look.
 */
const lookScript = `(function(){try{var q=new URLSearchParams(location.search),s=function(k){try{return localStorage.getItem(k)}catch(e){return null}};
var l=q.get("look")||s("sunmer:look"),m=q.get("mode")||s("sunmer:mode");l=l==="vibrant"?"vibrant":"sunmer";m=m==="light"?"light":"dark";
var r=document.documentElement;r.dataset.look=l;r.dataset.mode=m;
var t=document.querySelector('meta[name="theme-color"]');if(t)t.setAttribute("content",l==="vibrant"?"#fbfaf8":m==="light"?"#ffffff":"#0c0c0d");}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-look="sunmer" data-mode="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: lookScript }} />
      </head>
      <body>
        <div className="field-clip" aria-hidden="true">
          <span className="field" />
          <span className="field-low" />
        </div>
        {children}
        <LookDock />
        <footer>
          <a className="apple-mark" href={APPLE_LEGAL_URL} target="_blank" rel="noopener noreferrer" aria-label="Apple Weather: data sources and legal attribution">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="on-light" src={APPLE_LOGO.light} alt="Apple Weather" height={14} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="on-dark" src={APPLE_LOGO.dark} alt="Apple Weather" height={14} />
            <span>Data sources</span>
          </a>
          <p>{[...PROVIDERS.map((p) => p.meta.attribution), knmiObservedMeta.attribution, "Ground measurements: RIVM/opendata"].join(". ")}.</p>
          {demoMode && <p>Demo data. Synthetic values for design review, not real UV.</p>}
          <p>UV levels follow the WHO Global Solar UV Index. Forecasts and estimates, not medical advice.</p>
        </footer>
      </body>
    </html>
  );
}
