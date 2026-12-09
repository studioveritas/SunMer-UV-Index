/* Client-only drawing helpers shared by the wind map and the local flow. */
export function n2(x: number, y: number, seed: number) {
  const f = (i: number, j: number) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + seed * 1442695; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(f(xi, yi), f(xi + 1, yi), u), l(f(xi, yi + 1), f(xi + 1, yi + 1), u), v);
}
export const fbm = (x: number, y: number, s: number) => n2(x, y, s) * 0.55 + n2(x * 2.1, y * 2.1, s + 1) * 0.28 + n2(x * 4.3, y * 4.3, s + 2) * 0.17;
export const hashStr = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

export function fit(cv: HTMLCanvasElement) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const ctx = cv.getContext("2d")!; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, W, H, dpr };
}
export const cssVar = (el: Element, n: string) => getComputedStyle(el).getPropertyValue(n).trim();

const SEG: Record<number, [number, number][]> = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[0, 2]], 10: [[0, 1], [2, 3]], 11: [[1, 2]], 12: [[1, 3]], 13: [[0, 1]], 14: [[0, 3]] };
/** Marching-squares contour lines of field(x,y) over the canvas (x, y in 0..1). */
export function contours(ctx: CanvasRenderingContext2D, W: number, H: number, field: (x: number, y: number) => number, levels: number[], stroke: (i: number) => string, width: (i: number) => number) {
  const cols = Math.ceil(W / 8) + 1, rows = Math.ceil(H / 8) + 1, sx = W / (cols - 1), sy = H / (rows - 1), g = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) g[j * cols + i] = field(i / (cols - 1), j / (rows - 1));
  levels.forEach((lv, li) => {
    ctx.beginPath();
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = g[j * cols + i], b = g[j * cols + i + 1], c = g[(j + 1) * cols + i + 1], d = g[(j + 1) * cols + i];
      const idx = (a > lv ? 1 : 0) | (b > lv ? 2 : 0) | (c > lv ? 4 : 0) | (d > lv ? 8 : 0);
      if (idx === 0 || idx === 15) continue;
      const x = i * sx, y = j * sy;
      const e = [[x + sx * (lv - a) / (b - a), y], [x + sx, y + sy * (lv - b) / (c - b)], [x + sx * (lv - d) / (c - d), y + sy], [x, y + sy * (lv - a) / (d - a)]];
      for (const [p, q] of SEG[idx]) { ctx.moveTo(e[p][0], e[p][1]); ctx.lineTo(e[q][0], e[q][1]); }
    }
    ctx.strokeStyle = stroke(li); ctx.lineWidth = width(li); ctx.stroke();
  });
}
/** Colour for a speed, from the look's --w0..--w5 variables. */
export function bandColours(el: Element) { return [0, 1, 2, 3, 4, 5].map((i) => cssVar(el, `--w${i}`) || "#888"); }
export const bandOf = (k: number) => [10, 20, 30, 45, 60].filter((e) => k >= e).length;

/**
 * A particle stream: short trails advected through field(), redrawn each frame
 * over a fixed background. Pauses off-screen; a still frame under reduced motion.
 */
export function stream(cv: HTMLCanvasElement, opts: { field: (x: number, y: number, W: number, H: number) => { vx: number; vy: number; k: number }; count: number; background: (ctx: CanvasRenderingContext2D, W: number, H: number) => void; overlay?: (ctx: CanvasRenderingContext2D, W: number, H: number) => void; alpha?: number }) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const bg = document.createElement("canvas"), trail = document.createElement("canvas");
  let L = fit(cv), cols = bandColours(cv), parts: { x: number; y: number; a: number }[] = [], raf = 0, visible = true, alive = true;
  const layout = () => {
    L = fit(cv); cols = bandColours(cv);
    bg.width = trail.width = cv.width; bg.height = trail.height = cv.height;
    const b = bg.getContext("2d")!; b.setTransform(L.dpr, 0, 0, L.dpr, 0, 0); opts.background(b, L.W, L.H);
    parts = Array.from({ length: opts.count }, () => ({ x: Math.random() * L.W, y: Math.random() * L.H, a: (Math.random() * 80) | 0 }));
    if (reduce) still();
  };
  const still = () => {
    const { ctx, W, H } = L; ctx.clearRect(0, 0, W, H); ctx.drawImage(bg, 0, 0, W, H); ctx.lineCap = "round";
    for (let i = 0; i < opts.count / 3; i++) {
      let x = Math.random() * W, y = Math.random() * H, k = 0; ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 14; s++) { const f = opts.field(x / W, y / H, W, H); x += f.vx; y += f.vy; k = f.k; ctx.lineTo(x, y); }
      ctx.strokeStyle = cols[bandOf(k)]; ctx.lineWidth = 1.2; ctx.stroke();
    }
    opts.overlay?.(ctx, W, H);
  };
  const frame = () => {
    if (!alive) return;
    if (visible) {
      const { ctx, W, H, dpr } = L, t = trail.getContext("2d")!;
      t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = "destination-in"; t.fillStyle = "rgba(0,0,0,.92)"; t.fillRect(0, 0, trail.width, trail.height);
      t.globalCompositeOperation = "source-over"; t.setTransform(dpr, 0, 0, dpr, 0, 0); t.lineCap = "round";
      for (const p of parts) {
        const f = opts.field(p.x / W, p.y / H, W, H), nx = p.x + f.vx, ny = p.y + f.vy;
        t.strokeStyle = cols[bandOf(f.k)]; t.lineWidth = f.k > 45 ? 1.8 : 1.3; t.beginPath(); t.moveTo(p.x, p.y); t.lineTo(nx, ny); t.stroke();
        p.x = nx; p.y = ny; p.a++;
        if (p.a > 90 || p.x < 0 || p.x > W || p.y < 0 || p.y > H) { p.x = Math.random() * W; p.y = Math.random() * H; p.a = 0; }
      }
      ctx.clearRect(0, 0, W, H); ctx.drawImage(bg, 0, 0, W, H); ctx.globalAlpha = opts.alpha ?? 1; ctx.drawImage(trail, 0, 0, W, H); ctx.globalAlpha = 1; opts.overlay?.(ctx, W, H);
    }
    raf = requestAnimationFrame(frame);
  };
  layout();
  const ro = new ResizeObserver(() => layout()); ro.observe(cv);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(cv);
  const onLook = () => layout(); window.addEventListener("sunmer:look", onLook);
  if (!reduce) raf = requestAnimationFrame(frame);
  return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); window.removeEventListener("sunmer:look", onLook); };
}
