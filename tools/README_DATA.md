# 복작복작 미니서울 — 지도 데이터 출처와 만드는 법

`src/seoul_data.js`는 아래 원본 데이터를 `tools/seoul/step*.py`로 가공해 만든 파일입니다. `build.py`가 `/*__SEOUL_DATA__*/` 자리에 넣습니다.

## 출처
| 데이터 | 출처 | 라이선스 |
|---|---|---|
| 한강·지천 물, 간선도로, 다리, 지하철 1~9호선 역·노선, 공원·산, 랜드마크 위치, 동 이름 | © OpenStreetMap 기여자 (Overpass API · Geofabrik south-korea.osm.pbf) | ODbL 1.0 — https://www.openstreetmap.org/copyright |
| 서울 25개 구 경계 | 통계청(KOSTAT) 행정구역 경계 — github.com/southkorea/seoul-maps | 공공누리/원본 저장소 라이선스 |
| 지형 높이 (북한산·도봉산·관악산·남산 등) | Mapzen Terrarium 타일 (AWS Open Data: SRTM, GMTED 등) | 각 원본 출처 표기 조건 |

지도 데이터 © OpenStreetMap contributors. 이 파생 데이터(`src/seoul_data.js`)도 ODbL을 따릅니다.

## 축척과 단순화
- 가로 1:8 (게임 1m = 실제 8m), 서울시청이 (0,0), 북쪽이 −z. 서울 전체가 약 4.9 × 4.4 km 게임 공간.
- 높이: (해발 − 28) / 3.2 — 산이 너무 뾰족해지지 않게 낮췄음.
- 도로: OSM 간선(고속·주간선·보조간선) + 구 안을 채우는 동네 격자. 실제 골목길까지는 넣지 않았음.
- 건물: 실제 건물 외곽선이 아니라 도로로 나뉜 블록마다 절차적으로 생성. 랜드마크만 손으로 모델링.
- 지하철: 실제 역 좌표로 노선을 잇되, 게임용으로 역 수를 줄였고 깊이를 4단으로 나눔.

## 다시 만들기
`tools/seoul/seoul_geo.py`의 `D`(원본 JSON 폴더)를 맞춘 뒤 `step1_base.py` → `step6_emit.py`를 차례로 실행.
