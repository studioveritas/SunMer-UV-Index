import Link from "next/link";
import { PROVIDERS } from "@/lib/providers";
import { knmiObservedMeta } from "@/lib/providers/knmiObserved";
import { demoMode } from "@/lib/demo";
import { APPLE_LEGAL_URL, APPLE_LOGO } from "@/lib/providers/appleWeather";

export const SUNMER_URL = "https://sunmer.co";
export const APP_STORE_URL = "https://apple.co/48vCGDa";

/** SunMer footer: the brand line, the two ways into SunMer, then the small print. */
export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="site-foot">
      <div className="foot-in">
        <div className="foot-brand">
          <p className="tagline-logo" role="img" aria-label="SunMer. For those who choose to be outside." />
          <div className="foot-ctas">
            <a className="cta cta-app" href={APP_STORE_URL} target="_blank" rel="noopener">
              <span className="cta-k">App Store</span>
              <span className="cta-v">Get the SunMer UV app</span>
              <span className="cta-s">UV &amp; sun timer for iPhone</span>
            </a>
            <a className="cta" href={SUNMER_URL} target="_blank" rel="noopener">
              <span className="cta-k">SunMer.co</span>
              <span className="cta-v">Visit SunMer</span>
              <span className="cta-s">Sun care, clubs and stories</span>
            </a>
          </div>
        </div>

        <nav className="foot-nav" aria-label="Footer">
          <div>
            <p className="pop-label">Explore</p>
            <Link href="/">Cities</Link>
            <Link href="/sea">Sea</Link>
            <Link href="/snow">Snow</Link>
            <Link href="/tracker">Tracker</Link>
          </div>
          <div>
            <p className="pop-label">More</p>
            <Link href="/ground-truth">How accurate is this?</Link>
            <Link href="/share">Post today&apos;s UV</Link>
            <a href={SUNMER_URL} target="_blank" rel="noopener">SunMer.co</a>
            <a href={APP_STORE_URL} target="_blank" rel="noopener">SunMer UV app</a>
          </div>
        </nav>

        <div className="foot-small">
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
          <p className="foot-sign"><span className="logo-move" aria-hidden /> <span>© {year} SunMer · Amsterdam</span></p>
        </div>
      </div>
    </footer>
  );
}
