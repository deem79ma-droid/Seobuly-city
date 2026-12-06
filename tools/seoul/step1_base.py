import json, math, pickle, numpy as np
from shapely.geometry import shape, Polygon, MultiPolygon, LineString, Point, mapping
from shapely.ops import unary_union, polygonize, transform
from shapely import prepared
import shapely
from seoul_geo import *
# ---- 25개 구 ----
g = json.load(open(D + 'gu.json'))
GU = []
for f in g['features']:
    geom = transform(lambda x, y, z=None: P(x, y), shape(f['geometry']))
    GU.append({'n': f['properties']['name'], 'g': geom.buffer(0)})
seoul = unary_union([q['g'] for q in GU])
print('gu', len(GU), 'seoul area(game m2)', int(seoul.area), 'bounds', [int(v) for v in seoul.bounds])
# ---- 한강·지천 물 ----
r = json.load(open(D + 'river.json'))
polys = []
for e in r['elements']:
    if e['type'] == 'way' and e.get('geometry'):
        pts = [P(p['lon'], p['lat']) for p in e['geometry']]
        if len(pts) >= 4 and pts[0] == pts[-1]: polys.append(Polygon(pts).buffer(0))
    elif e['type'] == 'relation':
        outers, inners = [], []
        for m in e['members']:
            if m.get('type') != 'way' or not m.get('geometry'): continue
            ln = LineString([P(p['lon'], p['lat']) for p in m['geometry']])
            (inners if m.get('role') == 'inner' else outers).append(ln)
        o = list(polygonize(unary_union(outers))); i = list(polygonize(unary_union(inners))) if inners else []
        if o:
            pg = unary_union(o)
            if i: pg = pg.difference(unary_union(i))
            polys.append(pg.buffer(0))
water = unary_union(polys).intersection(Polygon([(X0, Z0), (X1, Z0), (X1, Z1), (X0, Z1)]))
water = water.buffer(0.6).buffer(-0.6)
print('water area', int(water.area))
pickle.dump({'GU': GU, 'seoul': seoul, 'water': water}, open(D1 + 'base.pkl', 'wb'))
