import { describe, expect, it } from "vitest";
import { probe, sunDay, sunField, sunPos, type Grid } from "@/app/components/wind/sunshade";
import { landWind } from "@/app/components/wind/landwind";

const deg = (r: number) => (r * 180) / Math.PI;
/** A ridge running east–west through the middle of a 200×200 grid, 600 m high, 10 m per cell. */
function ridge(): Grid {
  const gw = 200, gh = 200, g = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) g[j * gw + i] = Math.max(0, 600 - Math.abs(j - 100) * 12);
  return { g, gw, gh, cell: 1, mpp: 10 };
}

describe("sun position", () => {
  it("puts Amsterdam's midday sun about 14° high, due south, on 9 December", () => {
    const d = sunDay(Date.UTC(2026, 11, 9, 11, 40), 52.37, 4.9);
    const p = sunPos(new Date(d.noon), 52.37, 4.9);
    expect(deg(p.alt)).toBeGreaterThan(13); expect(deg(p.alt)).toBeLessThan(15.5);
    expect(Math.abs(deg(p.az) - 180)).toBeLessThan(5);
    expect(d.rise).not.toBeNull(); expect(d.set).not.toBeNull();
  });
});

describe("sun and shade", () => {
  it("shades the north side of an east–west ridge at noon and boosts the south face", () => {
    const G = ridge(), S = sunField(G, Date.UTC(2026, 11, 9, 11, 40), 46, 7.7)!;
    expect(S).not.toBeNull();
    const north = probe(G, S, 100, 112 - 30)!, south = probe(G, S, 100, 112)!; // y grows southwards
    expect(north.lit).toBe(false); expect(north.ratio!).toBeLessThan(0.8);
    expect(south.lit).toBe(true); expect(south.ratio!).toBeGreaterThan(1.3);
    expect(south.faces).toBe("S");
  });
});

describe("wind shaped by the land", () => {
  it("speeds up on the crest and shelters the lee of a ridge", () => {
    const G = ridge(), W = landWind(G, 180)!; // wind from the south, blowing north (up the screen)
    const at = (x: number, y: number) => W.f[Math.round(y / 4) * W.ww + Math.round(x / 4)];
    expect(at(100, 100)).toBeGreaterThan(1.2);            // crest
    expect(at(100, 84)).toBeLessThan(at(100, 116));        // lee (north) calmer than windward (south)
    expect(W.maxF).toBeGreaterThan(W.minF);
  });
});
