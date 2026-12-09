"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { contours, cssVar, fbm, fit, hashStr } from "@/app/components/wind/canvas";
import { DayStrip, Pill, Arrow } from "./parts";
import { ACTIVITY, compass, coverWindow, fmtTime, type LabPlace } from "./client";

type Act = "all" | LabPlace["kind"];
const ACTS: { id: Act; label: string }[] = [
  { id: "all", label: "Everything" }, { id: "city", label: "Run" }, { id: "surf", label: "Surf" }, { id: "beach", label: "Beach" }, { id: "ski", label: "Ski" },
];
const RANK = { good: 0, ok: 1, warn: 2, bad: 3 } as const;

/** The headline a tile leads with: the decision, not the data. */
function headline(p: LabPlace): { kicker: string; line: string } {
  const best = p.best ? `${fmtTime(p.best.from, p.tz)}–${fmtTime(p.best.to, p.tz)}` : null;
  const lv = p.verdict?.level;
  const kicker = p.verdict?.label ?? "No wind data";
  if (lv === "bad") return { kicker, line: p.kind === "ski" ? "Lifts at risk. Check before you go up" : "Sit this one out" };
  if (lv === "warn") return { kicker, line: best ? `Wait for ${best}` : "Pick your moment" };
  return { kicker, line: best ? `Go ${best}` : "Go when you like" };
}

/**
 * Direction C, "Board". Organised by what you want to do, not where it is.
 * Each place is a tile with its own contour portrait (drawn from its name,
 * shaped by its terrain: swell lines at sea, a summit at a resort, a street
 * grid in a city), warmer the stronger its sun. The best bet takes the big tile.
 */
export function Board({ places, now }: { places: LabPlace[]; now: number }) {
  const [act, setAct] = useState<Act>("all");
  const [sort, setSort] = useState<"best" | "sun" | "calm">("best");
  const [all, setAll] = useState(false);
  const list = useMemo(() => {
    const l = places.filter((p) => act === "all" || p.kind === act);
    return l.sort((a, b) => {
      if (sort === "sun") return (b.uvMax ?? -1) - (a.uvMax ?? -1);
      if (sort === "calm") return (a.gust ?? 99) - (b.gust ?? 99);
      return (RANK[a.verdict?.level ?? "bad"] - RANK[b.verdict?.level ?? "bad"]) || (a.gust ?? 99) - (b.gust ?? 99);
    });
  }, [places, act, sort]);

  return (
    <div className="board">
      <header className="board-head">
        <div>
          <p className="lab-k">What are you doing today?</p>
          <div className="act-tabs" role="tablist" aria-label="Activity">
            {ACTS.map((a) => (
              <button key={a.id} role="tab" type="button" aria-selected={act === a.id} onClick={() => { setAct(a.id); setAll(false); }}>
                {a.label}<span className="n">{a.id === "all" ? places.length : places.filter((p) => p.kind === a.id).length}</span>
              </button>
            ))}
          </div>
        </div>
        <label className="board-sort">
          <span className="lab-k">Order</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="best">Best conditions first</option>
            <option value="sun">Strongest sun first</option>
            <option value="calm">Calmest first</option>
          </select>
        </label>
      </header>

      <ol className="bento">
        {(all ? list : list.slice(0, 15)).map((p, i) => <Tile key={p.slug} p={p} size={i === 0 ? "xl" : i < 3 ? "wide" : "sq"} now={now} />)}
      </ol>
      {list.length > 15 && (
        <div className="board-more">
          <button type="button" className="lab-btn ghost" onClick={() => setAll((a) => !a)}>{all ? "Show the top 15" : `Show all ${list.length}`}</button>
        </div>
      )}
    </div>
  );
}

function Tile({ p, size, now }: { p: LabPlace; size: "xl" | "wide" | "sq"; now: number }) {
  const h = headline(p);
  const cover = coverWindow(p.hours);
  return (
    <li className={`tile-b ${size} kind-${p.kind}`}>
      <Link href={p.href} className="tile-link" aria-label={`${p.name}: ${h.line}. Peak UV ${p.uvMax ?? "unknown"}.`}>
        <Portrait p={p} />
        <div className="tile-top">
          <span className="lab-k">{ACTIVITY[p.kind]} · {p.region ?? p.country}</span>
          <span className="tile-uv"><small>UV</small>{p.uvMax ?? "–"}</span>
        </div>
        <div className="tile-bottom">
          <h3 className="tile-name">{p.name}</h3>
          <p className="tile-line">{h.line}</p>
          <div className="tile-meta">
            {p.verdict && <Pill level={p.verdict.level}>{h.kicker}</Pill>}
            <span className="q"><Arrow dir={p.dir} size={14} />{p.wind === null ? "–" : Math.round(p.wind)} {compass(p.dir)}</span>
            {size !== "sq" && <span className="q">{p.rainToday < 0.1 ? "Dry" : `${p.rainToday} mm`}</span>}
            {size !== "sq" && cover && <span className="q">Cover {fmtTime(cover.from, p.tz)}–{fmtTime(cover.to, p.tz)}</span>}
          </div>
          {size !== "sq" && <div className="tile-strip"><DayStrip hours={p.hours} tz={p.tz} at={now} band={p.best} height={size === "xl" ? 110 : 80} labels={size === "xl"} /></div>}
          {size === "xl" && p.blurb && <p className="lab-s tile-blurb">{p.blurb}.</p>}
        </div>
      </Link>
    </li>
  );
}

/** A contour portrait of the place, seeded by its name and shaped by its kind. */
function Portrait({ p }: { p: LabPlace }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const draw = () => {
      const { ctx, W, H } = fit(cv);
      ctx.clearRect(0, 0, W, H);
      const s = hashStr(p.slug) % 997, a = W / H;
      const px = 0.3 + ((s % 40) / 100), py = 0.35 + ((s % 23) / 100);
      const field = p.kind === "ski"
        ? (x: number, y: number) => 1 - Math.hypot((x - px) * a, y - py) * 0.9 + fbm(x * 4 * a, y * 4, s) * 0.35
        : p.kind === "surf" || p.kind === "beach"
          ? (x: number, y: number) => y * 1.1 + fbm(x * 2.2 * a, y * 6, s) * 0.32 + Math.sin(x * 9 + s) * 0.02
          : (x: number, y: number) => fbm(x * 3.2 * a, y * 3.2, s) * 0.8 + (Math.round(x * 8 * a) % 2) * 0.01;
      const heat = Math.min(1, Math.max(0, ((p.uvMax ?? 0) - 1) / 8));
      const line = cssVar(cv, "--lab-line") || "#E2512F";
      const big = W > 420;
      const lv: number[] = []; for (let v = 0.05; v < 1.4; v += (big ? 0.06 : 0.075) - heat * 0.02) lv.push(v);
      ctx.globalAlpha = big ? 0.42 : 0.14 + heat * 0.42;
      contours(ctx, W, H, field, lv, () => line, (i) => (i % 4 === 0 ? 1.2 : 0.55));
      ctx.globalAlpha = 1;
    };
    draw();
    const ro = new ResizeObserver(draw); ro.observe(cv);
    window.addEventListener("sunmer:look", draw);
    return () => { ro.disconnect(); window.removeEventListener("sunmer:look", draw); };
  }, [p.slug, p.kind, p.uvMax]);
  return <canvas ref={ref} className="portrait" aria-hidden />;
}
