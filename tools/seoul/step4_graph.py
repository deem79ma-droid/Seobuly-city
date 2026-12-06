import pickle, math, numpy as np, json
from shapely.geometry import LineString, Point, Polygon, box, MultiLineString
from shapely.ops import unary_union, polygonize, nearest_points, substring
from shapely.strtree import STRtree
from shapely import contains_xy
from seoul_geo import *
B = pickle.load(open(D1 + 'base.pkl', 'rb')); seoul = B['seoul']; water = B['water']
roads = pickle.load(open(D1 + 'roads.pkl', 'rb'))
Rz = np.load(D1 + 'rast.npz'); E = Rz['E']; GUI = Rz['GUI']; WAT = Rz['WAT']; RR = int(Rz['R'])
def samp(A, x, z):
    i = np.clip(((np.asarray(x) - X0) / RR).round().astype(int), 0, A.shape[1] - 1); j = np.clip(((np.asarray(z) - Z0) / RR).round().astype(int), 0, A.shape[0] - 1)
    return A[j, i]
wbuf = water.buffer(10)
def buildable(x, z):
    x = np.asarray(x, float); z = np.asarray(z, float)
    return (samp(GUI, x, z) > 0) & (samp(E, x, z) < 72) & ~contains_xy(wbuf, x, z)
art = unary_union([q['g'] for q in roads])
artbuf = art.buffer(16)
# ---- 동네 골목 격자 (실제 간선도로 사이를 채우는 가상 격자) ----
SP = 200; OFF = 60
lat = []
def runs(xs, zs):
    ok = buildable(xs, zs); out = []; s = None
    for k, v in enumerate(ok):
        if v and s is None: s = k
        if (not v or k == len(ok) - 1) and s is not None:
            e = k if v else k - 1
            if e - s >= 6: out.append(LineString([(xs[s], zs[s]), (xs[e], zs[e])]))
            s = None
    return out
for gx in np.arange(X0 + OFF, X1, SP):
    zs = np.arange(Z0, Z1, 10.0); lat += runs(np.full_like(zs, gx), zs)
for gz in np.arange(Z0 + OFF, Z1, SP):
    xs = np.arange(X0, X1, 10.0); lat += runs(xs, np.full_like(xs, gz))
latU = unary_union(lat); print('lattice lines', len(lat), flush=True)
# 간선도로에서 쪼갠 뒤, 간선도로와 나란히 겹치는 조각은 버린다
pieces = latU.difference(art.buffer(0.01)) if False else None
noded = unary_union([art, latU])
segs = list(noded.geoms)
from shapely.prepared import prep
artP = prep(art.buffer(0.6)); artbufP = prep(artbuf)
import time; print('noded', len(segs), flush=True)
latkeep = []; artsegs = []
for s in segs:
    if artP.contains(s): artsegs.append(s); continue
    if artbufP.contains(s): continue
    latkeep.append(s)
from shapely.geometry import box as _box
_rb = [_box(x - hx, z - hz, x + hx, z + hz) for k, x, z, hx, hz, a in RESERVE]
_ra = [_box(x - hx, z - hz, x + hx, z + hz) for k, x, z, hx, hz, a in RESERVE if a]
latkeep = [s for s in latkeep if not any(s.intersects(b) for b in _rb)]
artsegs = [s for s in artsegs if not any(s.intersects(b) for b in _ra)]
print('art segs', len(artsegs), 'lattice segs', len(latkeep))
# ---- 도로 속성 붙이기 (폭·이름·다리) ----
rtree = STRtree([q['g'] for q in roads])
def attr(s):
    m = s.interpolate(0.5, normalized=True)
    i = rtree.nearest(m); q = roads[i]
    return q
edges = []
for s in artsegs:
    q = attr(s); edges.append((s, q['w'], q['n'], q['h']))
for s in latkeep: edges.append((s, 10, '', 'local'))
# ---- 그래프 ----
NODES = []; NIDX = {}
def node(x, z):
    k = (round(x / 3), round(z / 3))
    for dk in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
        kk = (k[0] + dk[0], k[1] + dk[1])
        if kk in NIDX:
            n = NIDX[kk]; 
            if math.hypot(NODES[n][0] - x, NODES[n][1] - z) < 4: return n
    NIDX[k] = len(NODES); NODES.append([x, z]); return NIDX[k]
EL = []; seen = set(); watP = prep(water.buffer(-3).buffer(5))
names = []; nameI = {}
def nm(n):
    if n not in nameI: nameI[n] = len(names); names.append(n)
    return nameI[n]
for s, w, n, h in edges:
    cs = list(s.coords)
    for a, b in zip(cs, cs[1:]):
        if math.hypot(b[0] - a[0], b[1] - a[1]) < 0.5: continue
        ia, ib = node(*a), node(*b)
        if ia == ib: continue
        key = (min(ia, ib), max(ia, ib))
        if key in seen: continue
        seen.add(key)
        mx, mz = (NODES[ia][0] + NODES[ib][0]) / 2, (NODES[ia][1] + NODES[ib][1]) / 2
        br = bool(watP.contains(Point(mx, mz)))
        EL.append([ia, ib, w, nm(n), 1 if br else 0, h])
# 끊어진 끝(왕복 분리 정리 때 생긴 틈)을 가까운 도로에 잇기
deg = [0] * len(NODES)
for e in EL: deg[e[0]] += 1; deg[e[1]] += 1
segL = [LineString([NODES[e[0]], NODES[e[1]]]) for e in EL]
st = STRtree(segL)
added = 0
for i, d in enumerate(deg):
    if d != 1: continue
    p = Point(NODES[i]); best = None; bd = 16
    for k in st.query(p.buffer(16)):
        e = EL[k]
        if i in (e[0], e[1]): continue
        dd = segL[k].distance(p)
        if dd < bd: bd = dd; best = k
    if best is None: continue
    e = EL[best]; q = segL[best].interpolate(segL[best].project(p))
    # 가까운 끝점이면 그 노드로, 아니면 그 점을 새 노드로 (선분 분할)
    for end in (e[0], e[1]):
        if math.hypot(NODES[end][0] - q.x, NODES[end][1] - q.y) < 6:
            EL.append([i, end, e[2], e[3], 0, e[5]]); added += 1; break
    else:
        nn = len(NODES); NODES.append([q.x, q.y])
        a, b = e[0], e[1]; e[1] = nn; EL.append([nn, b, e[2], e[3], e[4], e[5]]); EL.append([i, nn, e[2], e[3], 0, e[5]]); added += 1
        segL[best] = LineString([NODES[a], NODES[nn]])
# 끝과 끝 사이 틈(지하차도·등급 바뀌는 곳) 메우기
deg = [0] * len(NODES)
for e in EL: deg[e[0]] += 1; deg[e[1]] += 1
dang = [i for i, d in enumerate(deg) if d == 1]
used = set(); gap = 0
for i in dang:
    if i in used: continue
    best = None; bd = 45
    for k in dang:
        if k == i or k in used: continue
        d = math.hypot(NODES[k][0] - NODES[i][0], NODES[k][1] - NODES[i][1])
        if d < bd: bd = d; best = k
    if best is not None:
        EL.append([i, best, 12, 0, 0, 'gap']); used.add(i); used.add(best); gap += 1
print('gaps', gap)
print('nodes', len(NODES), 'edges', len(EL), 'joined', added, 'bridges', sum(e[4] for e in EL))
pickle.dump({'NODES': NODES, 'EL': EL, 'names': names}, open(D1 + 'graph.pkl', 'wb'))
