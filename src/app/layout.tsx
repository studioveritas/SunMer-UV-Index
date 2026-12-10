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
import "./chrome.css";
import "./day.css";
import { SiteHeader } from "./components/SiteHeader";
import { SiteFooter } from "./components/SiteFooter";
import { AppNudge } from "./components/AppNudge";
import { APP_STORE_ID } from "@/lib/links";
import { SNOW_SPOTS } from "@/lib/config/spots";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: "SunMer UV",
  description: "Today's UV across European cities, cross-checked across national weather services.",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/brand/favicon.svg", type: "image/svg+xml" }, { url: "/icon-192.png" }], apple: "/apple-touch-icon.png" },
  // Safari on iPhone: Apple's Smart App Banner for the SunMer UV app
  itunes: { appId: APP_STORE_ID },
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
        <a className="skip" href="#main">Skip to content</a>
        <SiteHeader snowSlugs={SNOW_SPOTS.map((x) => x.slug)} />
        <div id="main">{children}</div>
        <SiteFooter />
        <AppNudge />
      </body>
    </html>
  );
}
