import { describe, expect, it } from "vitest";
import { parseMetOfficeWx, parseMetNorwayWx, parseOpenMeteoWx, mergeWx, surfVerdict, liftVerdict, feelsLike, beaufort, compassName, drySpells, summitGust, wxDaily, demoWx } from "../src/lib/wx";

describe("wind and rain parsers", () => {
  it("reads Met Office Global Spot (m/s → km/h)", () => {
    const j = { features: [{ properties: { timeSeries: [{ time: "2026-11-29T12:00Z", windSpeed10m: 5, windGustSpeed10m: 10, windDirectionFrom10m: 225, totalPrecipAmount: 0.4, probOfPrecipitation: 40, screenTemperature: 8 }] } }] };
    expect(parseMetOfficeWx(j)).toEqual([{ time: "2026-11-29T12:00:00.000Z", wind: 18, gust: 36, dir: 225, rain: 0.4, pop: 40, temp: 8 }]);
  });
  it("reads MET Norway (instant + next hour)", () => {
    const j = { properties: { timeseries: [{ time: "2026-11-29T12:00:00Z", data: { instant: { details: { wind_speed: 2.5, wind_speed_of_gust: 5, wind_from_direction: 270, air_temperature: 6 } }, next_1_hours: { details: { precipitation_amount: 1.2, probability_of_precipitation: 80 } } } }, { time: "2026-11-29T18:00:00Z", data: { instant: { details: {} } } }] } };
    const h = parseMetNorwayWx(j);
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ wind: 9, gust: 18, dir: 270, rain: 1.2, pop: 80, temp: 6 });
  });
  it("reads Open-Meteo hourly (GMT)", () => {
    const j = { hourly: { time: ["2026-11-29T12:00"], wind_speed_10m: [20], wind_gusts_10m: [35], wind_direction_10m: [200], precipitation: [0], precipitation_probability: [10], temperature_2m: [9] } };
    expect(parseOpenMeteoWx(j)[0]).toEqual({ time: "2026-11-29T12:00:00.000Z", wind: 20, gust: 35, dir: 200, rain: 0, pop: 10, temp: 9 });
  });
});

describe("consensus", () => {
  it("takes medians and a speed-weighted vector direction (350° and 10° → near north, not 180°)", () => {
    const t = "2026-11-29T12:00:00.000Z";
    const m = mergeWx([[{ time: t, wind: 10, gust: 20, dir: 350, rain: 0, pop: 0, temp: 5 }], [{ time: t, wind: 30, gust: 50, dir: 10, rain: 2, pop: 90, temp: 7 }]]);
    expect(m[0].wind).toBe(20);
    expect(m[0].gust).toBe(35);
    expect(Math.min(m[0].dir!, 360 - m[0].dir!)).toBeLessThan(10); // weighted toward the stronger 10° wind
  });
  it("never reports gusts below the wind", () => {
    const t = "2026-11-29T12:00:00.000Z";
    expect(mergeWx([[{ time: t, wind: 30, gust: 20, dir: 0, rain: 0, pop: 0, temp: 0 }]])[0].gust).toBe(30);
  });
});

describe("verdicts and helpers", () => {
  const h = (dir: number, wind = 20) => ({ time: "", wind, gust: wind * 1.5, dir, rain: 0, pop: 0, temp: 10 });
  it("surf: wind from the land is offshore", () => {
    expect(surfVerdict(h(90), 270).label).toBe("Offshore"); // east wind, west-facing beach
    expect(surfVerdict(h(270), 270).label).toBe("Onshore");
    expect(surfVerdict(h(0), 270).label).toBe("Cross-shore");
    expect(surfVerdict(h(90, 5), 270).label).toBe("Glassy");
  });
  it("ski: summit gust thresholds", () => {
    expect(liftVerdict(40).label).toBe("Lifts running");
    expect(liftVerdict(60).label).toBe("Some wind holds");
    expect(liftVerdict(80).label).toBe("Wind holds likely");
    expect(liftVerdict(95).label).toBe("Top lifts likely shut");
    expect(summitGust(50, 3300, 2300)!).toBeGreaterThan(50);
  });
  it("wind chill, Beaufort, compass", () => {
    expect(feelsLike(0, 30)!).toBeLessThan(-5);
    expect(feelsLike(15, 30)).toBe(15);
    expect(beaufort(25).force).toBe(4);
    expect(compassName(225)).toBe("SW");
  });
  it("finds dry spells in the daytime", () => {
    const base = Date.parse("2026-11-29T00:00:00Z");
    const day = Array.from({ length: 24 }, (_, i) => ({ time: new Date(base + i * 3600e3).toISOString(), wind: 10, gust: 15, dir: 0, rain: i >= 12 && i < 14 ? 2 : 0, pop: 0, temp: 5 }));
    const s = drySpells(day, "UTC");
    expect(s.map((x) => [x.from.slice(11, 16), x.to.slice(11, 16)])).toEqual([["07:00", "12:00"], ["14:00", "20:00"]]);
  });
  it("demo weather gives a week of daily totals", () => {
    const wx = demoWx({ slug: "x", name: "X", country: "NL", lat: 52.4, lon: 4.9, tz: "Europe/Amsterdam" });
    expect(wxDaily(wx, "Europe/Amsterdam").length).toBeGreaterThanOrEqual(6);
  });
});
