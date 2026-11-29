/** Wind speed bands (km/h) → CSS classes w0..w5; colours per look live in wind.css. */
export const BAND_EDGES = [10, 20, 30, 45, 60];
export const band = (kmh: number | null) => (kmh === null ? 0 : BAND_EDGES.filter((e) => kmh >= e).length);
