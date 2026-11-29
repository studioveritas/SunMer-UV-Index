"""Tileable SunMer contour pattern (same method as the SunMer Tap app):
periodic Gaussian bumps on a torus, contoured with marching squares.
Writes public/contour-{dark,light,slab}.svg. Run: python3 scripts/make-contours.py"""
import math, random
random.seed("sunmer-pack")
N, SIZE = 96, 560
bumps = [dict(x=random.random(), y=random.random(), a=(random.random()-.5)*2.4, s=.06+random.random()*.12) for _ in range(16)]
def f(x, y):
    v = 0
    for b in bumps:
        dx = abs(x-b["x"]); dy = abs(y-b["y"]); dx = min(dx, 1-dx); dy = min(dy, 1-dy)
        v += b["a"]*math.exp(-(dx*dx+dy*dy)/(2*b["s"]*b["s"]))
    return v
g = [[f(i/N, j/N) for i in range(N+1)] for j in range(N+1)]  # periodic: column N == column 0
k = SIZE/N
SEG = {1:[(3,0)],2:[(0,1)],3:[(3,1)],4:[(1,2)],5:[(3,0),(1,2)],6:[(0,2)],7:[(3,2)],8:[(2,3)],9:[(0,2)],10:[(0,1),(2,3)],11:[(1,2)],12:[(1,3)],13:[(0,1)],14:[(0,3)]}
def paths(levels):
    out = {}
    for li, lv in enumerate(levels):
        d = []
        for j in range(N):
            for i in range(N):
                a, b, c, e = g[j][i], g[j][i+1], g[j+1][i+1], g[j+1][i]
                idx = (a>lv)|(b>lv)<<1|(c>lv)<<2|(e>lv)<<3
                if idx in (0, 15): continue
                x, y = i*k, j*k
                pts = [(x+k*(lv-a)/(b-a), y), (x+k, y+k*(lv-b)/(c-b)), (x+k*(lv-e)/(c-e), y+k), (x, y+k*(lv-a)/(e-a))]
                for p, q in SEG[idx]:
                    d.append(f"M{pts[p][0]:.1f} {pts[p][1]:.1f}L{pts[q][0]:.1f} {pts[q][1]:.1f}")
        out[li] = "".join(d)
    return out
levels = [-1.2, -0.85, -0.5, -0.2, 0.2, 0.5, 0.85, 1.2, 1.6]
P = paths(levels)
def svg(stroke, op_major, op_minor, width=1.3):
    body = "".join(f'<path d="{P[i]}" stroke-opacity="{op_major if i % 3 == 1 else op_minor}" stroke-width="{width*1.15 if i % 3 == 1 else width}"/>' for i in P)
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" viewBox="0 0 {SIZE} {SIZE}"><g fill="none" stroke="{stroke}" stroke-linecap="round">{body}</g></svg>'
open("public/contour-dark.svg", "w").write(svg("#F2683F", .55, .28))
open("public/contour-light.svg", "w").write(svg("#E2512F", .5, .24))
open("public/contour-slab.svg", "w").write(svg("#5a1206", .55, .32, 1.4))
print("ok", {k: len(v) for k, v in P.items()})
