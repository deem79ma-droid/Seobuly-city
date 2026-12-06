# 게임에 넣을 서울 데이터(src/seoul_data.js)를 만든다
import json, pickle, math, re, numpy as np, base64
from shapely.geometry import Point, mapping
from shapely import contains_xy
from shapely.prepared import prep
from seoul_geo import *
B = pickle.load(open(D1 + 'base.pkl', 'rb')); GU = B['GU']; seoul = B['seoul']
water = B['water'].buffer(-2.5).buffer(2.5)
G = pickle.load(open(D1 + 'graph.pkl', 'rb')); BL = pickle.load(open(D1 + 'blocks.pkl', 'rb'))
Rz = np.load(D1 + 'rast.npz'); GUI = Rz['GUI']
dem = dem_sampler()
out = {'S': S, 'LON0': LON0, 'LAT0': LAT0, 'X0': X0, 'X1': X1, 'Z0': Z0, 'Z1': Z1}
# ---- 구 (이름 · 중심 · 단순화한 경계) ----
TIER = {'강남구': 'cap'}
for n in ['서초구', '송파구', '용산구', '마포구', '종로구', '중구', '영등포구', '성동구']: TIER[n] = 'metro'
gus = []
for k, q in enumerate(GU):
    g = q['g']; c = g.representative_point()
    poly = max(g.geoms, key=lambda p: p.area) if hasattr(g, 'geoms') else g
    pts = list(poly.simplify(25).exterior.coords)
    gus.append({'n': q['n'], 't': TIER.get(q['n'], 'reg'), 'cx': round(c.x), 'cz': round(c.y), 'a': round(g.area * S * S / 1e6, 1), 'p': [round(v) for xy in pts for v in xy]})
out['GU'] = gus
# 구 래스터 (10m 칸, 행마다 [값,길이] RLE)
def rle(A):
    o = []
    for row in A:
        v = int(row[0]); n = 0
        for x in row:
            x = int(x)
            if x == v: n += 1
            else: o += [v, n]; v = x; n = 1
        o += [v, n]
    return o
out['GUR'] = {'res': int(Rz['R']), 'w': int(Rz['W']), 'h': int(Rz['H']), 'd': rle(GUI)}
# ---- 높이 (실제 DEM, 20m 칸, 3.5m 단위 uint8) ----
R2 = 50; W2 = int((X1 - X0) / R2) + 1; H2 = int((Z1 - Z0) / R2) + 1
E2 = np.zeros((H2, W2), np.uint8)
for j in range(H2):
    for i in range(W2):
        lon, lat = INV(X0 + i * R2, Z0 + j * R2); E2[j, i] = max(0, min(255, round(dem(lon, lat) / 3.5)))
out['DEM'] = {'res': R2, 'w': W2, 'h': H2, 'k': 3.5, 'b64': base64.b64encode(E2.tobytes()).decode()}
# ---- 물 (한강 · 큰 지천) 5m 칸 RLE ----
R5 = 20; W5 = int((X1 - X0) / R5) + 1; H5 = int((Z1 - Z0) / R5) + 1
xs = X0 + np.arange(W5) * R5; zs = Z0 + np.arange(H5) * R5
XX, ZZ = np.meshgrid(xs, zs)
WM = contains_xy(water, XX, ZZ).astype(np.uint8)
out['WAT'] = {'res': R5, 'w': W5, 'h': H5, 'd': rle(WM)}
# ---- 도로망 ----
N = G['NODES']; out['NODES'] = [round(v * 2) / 2 for xy in N for v in xy]
out['RN'] = G['names']
out['EDGES'] = [v for e in G['EL'] for v in (e[0], e[1], e[2], e[3], e[4])]
# ---- 블록 ----
out['BLOCKS'] = [v for b in BL for v in b]
# ---- 동 이름 ----
dd = json.load(open(D + 'dongs.json')); sp = prep(seoul); dongs = []; seen = set()
for e in dd['elements']:
    n = e['tags'].get('name', '')
    if not re.search(r'동$', n) or re.search(r'\d', n): continue
    x, z = P(e['lon'], e['lat'])
    if not sp.contains(Point(x, z)) or n in seen: continue
    seen.add(n); dongs.append([n, round(x), round(z)])
out['DONG'] = dongs
# ---- 지하철역 (실제 위치) ----
st = {}
for e in json.load(open(D + 'subway.json'))['elements']:
    n = e['tags'].get('name', ''); n = re.sub(r'역$', '', n.split('(')[0])
    if n and n not in st: st[n] = P(e['lon'], e['lat'])
EXTRA = {'서울역': (126.9707, 37.5547), '영등포': (126.9071, 37.5156), '용산': (126.9648, 37.5298), '동대문역사문화공원': (127.0079, 37.5655), '역삼': (127.0364, 37.5006), '청량리': (127.0471, 37.5803), '노량진': (126.9425, 37.5140), '신도림': (126.8913, 37.5088), '구로': (126.8822, 37.5032)}
for k, v in EXTRA.items(): st[k] = P(*v)
out['STNALL'] = {k: [round(v[0]), round(v[1])] for k, v in st.items()}
from metro_lines import LINES
out['MLINES'] = LINES
out['RES'] = RESERVE
# ---- 랜드마크 (실제 위경도) ----
LM = [
 ('gbg', '경복궁', 126.9770, 37.5796), ('ghm', '광화문', 126.9768, 37.5760), ('ghsq', '광화문광장', 126.9769, 37.5725),
 ('cgc', '청계천', 126.9780, 37.5692), ('ntower', 'N서울타워', 126.9882, 37.5512), ('lotte', '롯데월드타워', 127.1025, 37.5126),
 ('b63', '63빌딩', 126.9402, 37.5198), ('assembly', '국회의사당', 126.9140, 37.5318), ('coex', '코엑스', 127.0592, 37.5116),
 ('gnst', '강남역', 127.0276, 37.4979), ('hongdae', '홍대 거리', 126.9245, 37.5560), ('itaewon', '이태원', 126.9946, 37.5345),
 ('ddp', '동대문디자인플라자(DDP)', 127.0092, 37.5665), ('jamsil', '잠실종합운동장', 127.0730, 37.5152), ('seoulst', '서울역', 126.9707, 37.5547),
 ('cityhall', '서울시청', 126.9779, 37.5663), ('hij', '흥인지문(동대문)', 127.0095, 37.5711), ('srm', '숭례문(남대문)', 126.9753, 37.5600),
 ('myeongdong', '명동', 126.9850, 37.5636), ('garosu', '가로수길', 127.0229, 37.5205), ('seongsu', '성수동 카페거리', 127.0557, 37.5446),
 ('wcs', '서울월드컵경기장', 126.8972, 37.5683), ('seoulforest', '서울숲', 127.0374, 37.5444), ('lotteworld', '롯데월드', 127.0981, 37.5111),
 ('olympic', '올림픽공원', 127.1214, 37.5206), ('ifc', 'IFC 서울', 126.9258, 37.5252), ('sevit', '세빛섬', 126.9960, 37.5113),
 ('gimpo', '김포공항', 126.7906, 37.5583), ('noryangjin', '노량진수산시장', 126.9405, 37.5136), ('gwangjang', '광장시장', 126.9996, 37.5700),
 ('insadong', '인사동', 126.9850, 37.5740), ('bukchon', '북촌한옥마을', 126.9830, 37.5826), ('cdg', '창덕궁', 126.9910, 37.5794),
 ('dsg', '덕수궁', 126.9751, 37.5658), ('snu', '서울대학교', 126.9519, 37.4600), ('gocheok', '고척스카이돔', 126.8671, 37.4982),
 ('childpark', '서울어린이대공원', 127.0745, 37.5481), ('haneul', '하늘공원', 126.8850, 37.5683), ('botanic', '서울식물원', 126.8350, 37.5695),
 ('garak', '가락시장', 127.1100, 37.4925), ('court', '서울법원종합청사', 127.0055, 37.4925), ('mnd', '용산 국방부', 126.9790, 37.5355),
 ('bukhansan', '북한산 백운대', 126.9778, 37.6586), ('gwanaksan', '관악산', 126.9640, 37.4448), ('namsan', '남산', 126.9907, 37.5509),
 ('dobongsan', '도봉산', 127.0155, 37.6989), ('suraksan', '수락산', 127.0812, 37.6983), ('bulamsan', '불암산', 127.0985, 37.6591),
 ('inwangsan', '인왕산', 126.9580, 37.5852), ('bugaksan', '북악산', 126.9726, 37.5928), ('achasan', '아차산', 127.1037, 37.5617),
 ('cheonggye', '청계산', 127.0560, 37.4440), ('umyeonsan', '우면산', 127.0080, 37.4700),
 ('hp_yd', '여의도한강공원', 126.9330, 37.5284), ('hp_bp', '반포한강공원', 126.9960, 37.5100), ('hp_ts', '뚝섬한강공원', 127.0670, 37.5296),
 ('hp_js', '잠실한강공원', 127.0820, 37.5183), ('hp_mw', '망원한강공원', 126.8950, 37.5550), ('hp_ic', '이촌한강공원', 126.9700, 37.5170),
 ('hp_nj', '난지한강공원', 126.8770, 37.5660), ('hp_gn', '광나루한강공원', 127.1200, 37.5450),
 ('capitol', '서울나라 정부청사', 127.0475, 37.5172), ('samsunghosp', '삼성서울병원', 127.0857, 37.4881), ('snuh', '서울대학교병원', 126.9990, 37.5796),
 ('severance', '세브란스병원', 126.9408, 37.5622), ('asan', '서울아산병원', 127.1081, 37.5268), ('seveluck', '세븐럭 카지노 (코엑스)', 127.0595, 37.5100),
]
out['LM'] = [[k, n] + [round(v, 1) for v in P(lon, lat)] for k, n, lon, lat in LM]
out['CGC'] = [[round(v * 8 / S, 1) for v in ln] if isinstance(ln, list) else round(ln * 8 / S, 1) for ln in json.load(open(D + 'cgc.json'))]  # 청계천 물길 (OSM)
# 랜드마크 높이 (실제 지형, 게임 단위)
open(D1 + 'out_seoul_data.js', 'w').write('/* 복작복작 미니서울 — 실제 서울 데이터. tools/step*.py가 만든다. 원본: OpenStreetMap(ODbL) · 통계청 행정구역(southkorea/seoul-maps) · Mapzen Terrarium DEM(SRTM 등) */\nconst SEOUL_DATA = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
import os; print('bytes', os.path.getsize(D1 + 'out_seoul_data.js'), 'dongs', len(dongs), 'stations', len(st))
