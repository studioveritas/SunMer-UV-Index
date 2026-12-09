import Link from "next/link";

export const metadata = { title: "SunMer UV Lab" };

const DIRS = [
  {
    href: "/lab/field", k: "A", name: "Field", q: "Where is it good?",
    idea: "The map is the page. Live wind runs over SunMer contour terrain across all 76 places; tap one and its day rises in a sheet.",
    diff: ["Navigation is spatial, not a list", "One place at a time, in context", "Sheet with three snap points, follows the finger"],
    refs: "21st: Magnetic Drawer (animbits), Drawer with snap points (Wensity Labs)",
    risk: "Dots crowd on small screens; the list is one tap away in the picker. Canvas needs the text equivalent the sheet gives.",
    fit: "Trip planning, comparing a coast or a range, first visits.",
  },
  {
    href: "/lab/day", k: "B", name: "Day Line", q: "When should I go?",
    idea: "One place, one day, one control. Today's UV is drawn as nested contour lines, a hill of light. Scrub it and every reading answers for that moment.",
    diff: ["Time is the hierarchy, not the metric", "A single scrubber drives every widget", "Ends in a plan: go, cover up, rain"],
    refs: "21st: Timeline Scrubber (Sajad Entesari), Playback Scrubber (SLtowl)",
    risk: "Hides the comparison between places. The slider needs keyboard support (done) and a large touch target.",
    fit: "Daily use for a home city or a booked trip; the SunMer app's core question.",
  },
  {
    href: "/lab/board", k: "C", name: "Board", q: "What can I do today?",
    idea: "Organised by activity, ordered by conditions. Every place gets a generated contour portrait, warmer with stronger sun. The best bet takes the big tile.",
    diff: ["Activity before geography", "Tiles lead with a decision (Go 08–11), not a number", "Imagery made from each place's own terrain type"],
    refs: "21st: Bento Grid (Aceternity), Bento Mini UI (sajad), Bento Grid Hero (lndev-ui)",
    risk: "Verdict sentences simplify; the number sits beside them. Mixed tile sizes need a strict order on screen readers (it follows rank).",
    fit: "Weekend decisions, social sharing, the brand's 'choose to be outside' voice.",
  },
];

export default function LabIndex() {
  return (
    <main className="lab-index">
      <p className="lab-k">Experiment · 21st UI explore</p>
      <h1 className="lab-h1">Three ways to read the same sky</h1>
      <p className="lab-lede">The same live data, brand, contour lines and widgets, rebuilt around three different questions. A copy of the site; nothing here is on sunmertracker.co.</p>
      <ol className="dir-cards">
        {DIRS.map((d) => (
          <li key={d.k}>
            <Link href={d.href} className="dir-card">
              <span className="dir-k">{d.k}</span>
              <h2>{d.name}</h2>
              <p className="dir-q">{d.q}</p>
              <p>{d.idea}</p>
              <ul>{d.diff.map((x) => <li key={x}>{x}</li>)}</ul>
              <dl>
                <dt>References</dt><dd>{d.refs}</dd>
                <dt>Risks</dt><dd>{d.risk}</dd>
                <dt>Best for</dt><dd>{d.fit}</dd>
              </dl>
              <span className="lab-open">Open {d.name} →</span>
            </Link>
          </li>
        ))}
      </ol>
      <p className="lab-s">Kept the same in all three: SunMer tokens, logo and footer, Display switch (SunMer dark/light, Vibrant), real data from Met Office, MET Norway, Open-Meteo, KNMI, CAMS and Apple Weather, keyboard and reduced-motion support.</p>
    </main>
  );
}
