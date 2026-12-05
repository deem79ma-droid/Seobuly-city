import json, pickle, math, numpy as np
from shapely.geometry import LineString, MultiLineString, Point, box
from shapely.ops import unary_union, linemerge
from shapely.strtree import STRtree
from shapely import contains_xy
from seoul_geo import *
B = pickle.load(open(D + 'base.pkl', 'rb')); seoul = B['seoul']; water = B['water']
area = seoul.buffer(25)
rd = json.load(open(D + 'roads.json'))
W_OF = {'motorway': 20, 'trunk': 18, 'primary': 14}
ways = []
for e in rd['elements']:
    t = e['tags']; h = t['highway']
    if '지하' in t.get('name', '') : continue
    pts = [P(p['lon'], p['lat']) for p in e['geometry']]
    ln = LineString(pts)
    if not ln.intersects(area): continue
    ln = ln.intersection(area)
    if ln.is_empty: continue
    parts = [ln] if ln.geom_type == 'LineString' else [g for g in getattr(ln, 'geoms', []) if g.geom_type == 'LineString']
    for p in parts:
        p = p.simplify(2.5)
        if p.length < 6: continue
        ways.append({'g': p, 'n': t.get('name', ''), 'h': h, 'w': W_OF[h], 'br': t.get('bridge') == 'yes'})
print('raw ways', len(ways))
# ---- 왕복 분리 도로(상·하행 2줄)를 1줄로 ----
ways.sort(key=lambda q: (-q['w'], -q['g'].length))
acc = []; bufs = []; tree = None
kept = []
for q in ways:
    g = q['g']
    if bufs:
        tree = STRtree(bufs) if len(bufs) % 50 == 0 or tree is None else tree
    inside = 0.0
    cand = [b for b in bufs[-400:]] if len(bufs) < 400 else None
    near = [bufs[i] for i in (STRtree(bufs).query(g) if bufs else []) if kept[i]['n'] == q['n']]
    if near:
        u = unary_union(near); inside = g.intersection(u).length / g.length
    if inside > 0.5: continue
    kept.append(q); bufs.append(g.buffer(q['w'] * 0.55))
print('kept', len(kept), 'len', int(sum(q['g'].length for q in kept)))
pickle.dump(kept, open(D + 'roads.pkl', 'wb'))
