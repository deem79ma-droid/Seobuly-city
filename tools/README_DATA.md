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
- **실제 크기 1:1** (게임 1m = 실제 1m), 서울시청이 (0,0), 북쪽이 −z. 지도 범위 X −20,000…19,600 · Z −17,600…18,000 (약 39.6 × 35.6 km, 서울 25개 구 ≈ 36 × 30 km).
- 높이: 해발 − 28 m (실제 표고 그대로, 도심 평지 기준). 지형 격자 20 m, 물 20 m, 표고 50 m, 구 경계 40 m.
- 블록 6만여 개는 게임에서 플레이어 주변 400 m 타일만 상세히 짓고(CITYSTREAM), 먼 곳은 상자 실루엣(InstancedMesh)으로 그린다.
- (2026-12 이전 1:8 판은 git 기록의 `tools/seoul` 이전 버전 참고)
- 도로: OSM 간선(고속·주간선·보조간선) + 구 안을 채우는 동네 격자. 실제 골목길까지는 넣지 않았음.
- 건물: 실제 건물 외곽선이 아니라 도로로 나뉜 블록마다 절차적으로 생성. 랜드마크만 손으로 모델링.
- 지하철: 실제 역 좌표로 노선을 잇되, 게임용으로 역 수를 줄였고 깊이를 4단으로 나눔.

## 다시 만들기
`tools/seoul/seoul_geo.py`의 `D`(원본 JSON 폴더)와 `D1`(1:1 결과 폴더)을 맞춘 뒤 `step1_base.py` → `step6_emit.py`를 차례로 실행 (`D1/out_seoul_data.js`를 `src/seoul_data.js`로 복사). step5는 1.2 km 타일을 6프로세스로 나눠 계산.
