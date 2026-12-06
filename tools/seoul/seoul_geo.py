# 복작복작 미니서울 — 실제 서울 데이터(OSM·KOSTAT·DEM)를 게임 좌표로 바꾸는 공통 함수
import math, json, os
import numpy as np
S = 1.0                       # 가로 축척 1:1 (실제 크기)
LON0, LAT0 = 126.978, 37.5665 # 서울시청 = 게임 (0,0)
KX = math.cos(math.radians(LAT0)) * 111320 / S
KZ = 110950 / S
def P(lon, lat): return ((lon - LON0) * KX, -(lat - LAT0) * KZ)   # 북쪽 = -z
def INV(x, z): return (x / KX + LON0, LAT0 - z / KZ)
X0, X1, Z0, Z1 = -20000, 19600, -17600, 18000   # 게임 지도 범위 (m)
D = os.path.dirname(os.path.abspath(__file__)) + '/../data/'  # 원본
D1 = os.path.dirname(os.path.abspath(__file__)) + '/../data1/'  # 1:1 결과
def dem_sampler():
    big = np.load(D + 'dem_big.npy'); z, X0t, Y0t = map(int, open(D + 'dem_meta.txt').read().split())
    n = 2 ** z
    def f(lon, lat):
        px = ((lon + 180) / 360 * n - X0t) * 256
        py = ((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n - Y0t) * 256
        i, j = int(px), int(py); tx, ty = px - i, py - j
        a, b, c, d = big[j, i], big[j, i + 1], big[j + 1, i], big[j + 1, i + 1]
        return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty
    return f
# 랜드마크·특수 시설 자리 (건물 블록·골목을 비워 둔다). (키, 경도, 위도, 반폭x, 반폭z, 간선도로도 지우나)
RES_LL = [('plaza', 127.0600, 37.5126, 62, 50, True), ('army', 126.9800, 37.5320, 82, 62, True),
    ('gbg', 126.9770, 37.5800, 40, 58, True), ('lotte', 127.1025, 37.5126, 20, 20, False), ('seokchon', 127.1037, 37.5094, 34, 22, False),
    ('b63', 126.9402, 37.5198, 16, 16, False), ('assembly', 126.9140, 37.5318, 32, 26, False), ('ddp', 127.0092, 37.5665, 24, 20, False),
    ('jamsil', 127.0730, 37.5152, 30, 30, False), ('wcs', 126.8972, 37.5683, 30, 26, False), ('seoulst', 126.9707, 37.5547, 20, 14, False),
    ('cityhall', 126.9779, 37.5663, 14, 12, False), ('hij', 127.0095, 37.5711, 10, 10, False), ('srm', 126.9753, 37.5600, 10, 10, False),
    ('gocheok', 126.8671, 37.4982, 22, 22, False), ('farm', 126.808, 37.575, 30, 22, True), ('capitol', 127.0475, 37.5172, 34, 26, False)]
RESERVE = [(k,) + tuple(round(v) for v in P(lon, lat)) + (hx, hz, a) for k, lon, lat, hx, hz, a in RES_LL]
