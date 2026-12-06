import pickle, math, numpy as np
from shapely.geometry import LineString, Polygon, box, Point
from shapely.ops import unary_union, polygonize
from shapely.prepared import prep
from shapely import contains_xy
from seoul_geo import *
B = pickle.load(open(D1 + 'base.pkl', 'rb')); seoul = B['seoul']; water = B['water']
G = pickle.load(open(D1 + 'graph.pkl', 'rb')); N = G['NODES']; EL = G['EL']
Rz = np.load(D1 + 'rast.npz'); E = Rz['E']; GUI = Rz['GUI']; RR = int(Rz['R'])
def samp(A, x, z):
    i = np.clip(((np.asarray(x) - X0) / RR).round().astype(int), 0, A.shape[1] - 1); j = np.clip(((np.asarray(z) - Z0) / RR).round().astype(int), 0, A.shape[0] - 1)
    return A[j, i]
lines = [LineString([N[e[0]], N[e[1]]]) for e in EL]
roadsBuf = unary_union([l.buffer(e[2] / 2 + 1.5, cap_style=2) for l, e in zip(lines, EL)])
faces = list(polygonize(unary_union(lines)))
print('faces', len(faces))
okArea = prep(seoul.buffer(-4).difference(water.buffer(8)))
def maxrect(mask):
    # 0/1 마스크에서 가장 큰 직사각형 (히스토그램 방식)
    H, W = mask.shape; h = np.zeros(W, int); best = (0, 0, 0, 0, 0)
    for j in range(H):
        h = np.where(mask[j], h + 1, 0)
        st = []
        for i in range(W + 1):
            cur = h[i] if i < W else 0
            s = i
            while st and st[-1][1] >= cur:
                s, hh = st.pop()
                a = hh * (i - s)
                if a > best[0]: best = (a, s, j - hh + 1, i - 1, j)
            st.append((s, cur))
    return best
BL = []
RES = 4.0
from shapely.geometry import box as _box
_rb = unary_union([_box(x - hx - 3, z - hz - 3, x + hx + 3, z + hz + 3) for k, x, z, hx, hz, a in RESERVE])
free = seoul.buffer(-4).difference(_rb).difference(water.buffer(8)).difference(roadsBuf)
import shapely
from multiprocessing import Pool
T = 1200
def clip(g, a, b, c, d):
    try:
        r = shapely.clip_by_rect(g, a, b, c, d)
        return r if r.is_valid else r.buffer(0)
    except Exception:
        try: return g.intersection(box(a, b, c, d))
        except Exception: return shapely.Polygon()
def do_tile(t):
    tx, tz = t; out = []
    tp = clip(free, tx, tz, tx + T, tz + T)
    if tp.is_empty: return out
    for gx in np.arange(tx, tx + T, 120):
        for gz in np.arange(tz, tz + T, 120):
            inner = clip(tp, gx, gz, gx + 120, gz + 120)
            if inner.is_empty: continue
            parts = inner.geoms if hasattr(inner, 'geoms') else [inner]
            for p in parts:
                if p.geom_type != 'Polygon' or p.area < 900: continue
                x0, z0, x1, z1 = p.bounds
                xs = np.arange(x0, x1, RES) + RES / 2; zs = np.arange(z0, z1, RES) + RES / 2
                XX, ZZ = np.meshgrid(xs, zs)
                m = contains_xy(p, XX, ZZ) & (samp(E, XX, ZZ) < 75) & (samp(GUI, XX, ZZ) > 0)
                for it in range(6):
                    a, i0, j0, i1, j1 = maxrect(m)
                    w = (i1 - i0 + 1) * RES; d = (j1 - j0 + 1) * RES
                    if w < 28 or d < 28 or a * RES * RES < 1000: break
                    bx0, bz0 = xs[i0] - RES / 2, zs[j0] - RES / 2; bx1, bz1 = bx0 + w, bz0 + d
                    m[j0:j1 + 1, i0:i1 + 1] = False
                    nx = max(1, round(w / 140)); nz = max(1, round(d / 140))
                    for a_ in range(nx):
                        for b_ in range(nz):
                            cx0 = bx0 + w * a_ / nx; cx1 = bx0 + w * (a_ + 1) / nx; cz0 = bz0 + d * b_ / nz; cz1 = bz0 + d * (b_ + 1) / nz
                            if nx > 1 and a_ > 0: cx0 += 4
                            if nz > 1 and b_ > 0: cz0 += 4
                            mx, mz = (cx0 + cx1) / 2, (cz0 + cz1) / 2
                            if not okArea.contains(Point(mx, mz)): continue
                            g = int(samp(GUI, mx, mz))
                            if g == 0: continue
                            out.append([round(cx0, 1), round(cz0, 1), round(cx1, 1), round(cz1, 1), g - 1])
    return out
tiles = [(tx, tz) for tx in np.arange(X0 + 20, X1, T) for tz in np.arange(Z0 + 20, Z1, T)]
print('tiles', len(tiles), flush=True)
with Pool(6) as pool:
    for r in pool.imap_unordered(do_tile, tiles, chunksize=4): BL += r
BL.sort(key=lambda b: (b[1], b[0]))
print('blocks', len(BL), 'area', int(sum((b[2] - b[0]) * (b[3] - b[1]) for b in BL)))
pickle.dump(BL, open(D1 + 'blocks.pkl', 'wb'))
