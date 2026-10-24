// ================= 서불리 시티 현실형 대중교통 모듈 =================
// 버스: 실제 차량이 도로를 따라 운행, 정차, 문 개폐, 승하차
// 지하철: 플랫폼 + 열차 도착/정차 연출 + 텔레포트 강화
// 기존 ROUTE, DISTRICTS, Vehicle, MOVE, LIFE2 와 연동

// ---------- 1. 버스 모델 추가 (VMODELS에 합치거나 여기서 확장) ----------
if (typeof VMODELS !== 'undefined') {
  VMODELS.citybus = {
    name: '시내버스', kind: 'bus', price: 0,
    L: 11.2, W: 2.55, clear: 0.42, hood: 1.15, deck: 2.4, roof: 3.15,
    cabF: 1.8, cabR: -4.8, roofF: 1.2, roofR: -4.6,
    wb: [3.2, -3.8], wr: 0.48, max: 28, acc: 3.2, steer: 0.38, grip: 6,
    hp: 2200, seats: 35, doors: 2
  };
}

// ---------- 2. 버스 노선 정의 (구역 기반) ----------
const BUS_ROUTES = [
  {
    id: 'S1', name: '서불리 순환', color: '#1a6ad0',
    stops: [4, 5, 6, 3, 2, 4], // district ids 순환
    interval: 180 // 초 단위 배차
  },
  {
    id: 'J1', name: '지올르-서불리', color: '#d02020',
    stops: [9, 7, 8, 4, 1, 9],
    interval: 240
  },
  {
    id: 'K1', name: '시장-항구', color: '#2a7a4a',
    stops: [10, 12, 6, 5, 10],
    interval: 200
  }
];

// ---------- 3. 버스 시스템 ----------
const TRANSIT = {
  buses: [],
  subwayTrains: [],
  init() {
    console.log('[TRANSIT] init 시작');
    try {
      this.buildStops();
      this.spawnBuses();
      this.initSubway();
      console.log('[TRANSIT] init 완료 — 역:', this.stations ? this.stations.length : 0, '열차:', this.subwayTrains ? this.subwayTrains.length : 0);
      if (typeof toast === 'function') toast('지하철·버스 시스템 로드됨');
    } catch (e) {
      console.error('[TRANSIT] init 오류:', e);
      if (typeof toast === 'function') toast('교통 시스템 오류: ' + e.message);
    }
  },

  buildStops() {
    // 기존 MOVE.stops 와 공유하거나 보강
    if (typeof MOVE !== 'undefined' && MOVE.stops) {
      this.stops = MOVE.stops;
    }
  },

  spawnBuses() {
    if (typeof vehicles === 'undefined' || typeof Vehicle === 'undefined') return;
    BUS_ROUTES.forEach((route) => {
      const count = Math.max(1, Math.min(3, Math.floor(route.stops.length / 2)));
      for (let i = 0; i < count; i++) {
        const stopIdx = Math.floor((i / count) * route.stops.length);
        const d = DISTRICTS.find(q => q.id === route.stops[stopIdx]);
        if (!d) continue;
        const n = ROUTE.nearestOnRoad(d.cx, d.cz);
        if (!n) continue;

        const bus = new Vehicle(
          'bus_' + route.id + '_' + i,
          'citybus',
          route.color,
          n.x, n.z, 0,
          { locked: true, transit: true }
        );
        bus.transitRoute = route;
        bus.stopIndex = stopIdx;
        bus.state = 'moving';
        bus.stopTimer = 0;
        bus.doorOpen = false;
        bus.waypoints = [];
        bus.wpIndex = 0;
        bus.speed = 0;
        this.buses.push(bus);
        if (vehicles.set) vehicles.set(bus.id, bus);
        if (bus.mesh) scene.add(bus.mesh);
      }
    });
  },

  tick(dt) {
    this.tickBuses(dt);
    this.tickSubway(dt);
  },

  // 다음 정류장까지 간단한 웨이포인트 생성
  makeWaypoints(fromX, fromZ, toX, toZ) {
    const wps = [];
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      wps.push({
        x: fromX + (toX - fromX) * t + (Math.random() - 0.5) * 4,
        z: fromZ + (toZ - fromZ) * t + (Math.random() - 0.5) * 4
      });
    }
    // 도로 위 점으로 보정
    return wps.map(w => {
      const n = ROUTE.nearestOnRoad(w.x, w.z);
      return n ? { x: n.x, z: n.z } : w;
    });
  },

  tickBuses(dt) {
    for (const bus of this.buses) {
      if (!bus || bus.dead) continue;
      const route = bus.transitRoute;
      const stops = route.stops;
      const targetId = stops[bus.stopIndex % stops.length];
      const d = DISTRICTS.find(q => q.id === targetId);
      if (!d) continue;

      const targetPos = ROUTE.nearestOnRoad(d.cx + 12, d.cz + 12);
      if (!targetPos) continue;

      // 웨이포인트가 없으면 새로 생성
      if (!bus.waypoints || bus.waypoints.length === 0 || bus.wpIndex >= bus.waypoints.length) {
        bus.waypoints = this.makeWaypoints(bus.x, bus.z, targetPos.x, targetPos.z);
        bus.wpIndex = 0;
      }

      const wp = bus.waypoints[bus.wpIndex];
      if (!wp) continue;

      const dx = wp.x - bus.x;
      const dz = wp.z - bus.z;
      const dist = Math.hypot(dx, dz);

      if (bus.state === 'stopped') {
        bus.stopTimer += dt;
        bus.speed = 0;
        bus.doorOpen = true;
        if (bus.stopTimer > 10) {
          bus.doorOpen = false;
          bus.state = 'moving';
          bus.stopIndex = (bus.stopIndex + 1) % stops.length;
          bus.waypoints = [];
          bus.stopTimer = 0;
        }
      } else {
        // 실제로 위치 이동
        const speed = dist < 15 ? 6 : 14; // 정차 근처에서 감속
        if (dist > 1.5) {
          const step = Math.min(speed * dt, dist);
          bus.x += (dx / dist) * step;
          bus.z += (dz / dist) * step;
          bus.yaw = Math.atan2(dx, dz);
          bus.speed = speed;
          if (bus.mesh) {
            bus.mesh.position.set(bus.x, groundHeight(bus.x, bus.z) + (bus.M.clear || 0.4), bus.z);
            bus.mesh.rotation.y = bus.yaw;
          }
        } else {
          bus.wpIndex++;
          if (bus.wpIndex >= bus.waypoints.length && dist < 8) {
            bus.state = 'stopped';
            bus.stopTimer = 0;
            bus.speed = 0;
          }
        }
      }
    }
  },

  // 플레이어가 정류장 근처에서 버스 탑승 시도
  tryBoardBus(player, stop) {
    const nearby = this.buses.find(b => 
      b.state === 'stopped' && b.doorOpen && 
      Math.hypot(b.x - stop.x, b.z - stop.z) < 12
    );
    if (!nearby) {
      toast('도착한 버스가 없습니다. 잠시 기다려 주세요.');
      return;
    }
    const fare = MOVE.fare ? MOVE.fare(1250) : 1250;
    if (fare > 0 && typeof CARD !== 'undefined' && !CARD.pay(fare)) {
      toast('요금이 부족합니다');
      return;
    }
    // 탑승 처리: 플레이어를 버스에 태움 (위치 고정 또는 내부 상태)
    player.ridingBus = nearby;
    toast(`${nearby.transitRoute.name} 탑승`);
    sfx('door');
  },

  // ---------- 지하철 ----------
  initSubway() {
    this.subwayLines = [
      {
        id: 'L1', name: '1호선', color: '#5a3ad0',
        stations: [
          { id: 4, name: '서불리역', x: 760, z: 25 },
          { id: 1, name: '광장역', x: 25, z: 0 },
          { id: 9, name: '지올르역', x: -340, z: -355 }
        ]
      }
    ];

    this.stations = [];
    this.subwayTrains = [];

    // 역 플랫폼 + 표지판 생성
    this.subwayLines.forEach(line => {
      line.stations.forEach(st => {
        this.buildStation(st, line.color);
      });

      // 열차 생성 (지하에서 시작)
      const train = this.createTrainMesh(line.color);
      const first = line.stations[0];
      const underY = (typeof groundHeight === 'function' ? groundHeight(first.x, first.z) : 0) - 12;
      train.position.set(first.x, underY + 1.2, first.z);
      if (typeof scene !== 'undefined') scene.add(train);
      this.subwayTrains.push({
        mesh: train,
        line: line,
        stationIndex: 0,
        progress: 0,
        state: 'waiting',
        waitTimer: 10 + Math.random() * 10,
        atStation: true,
        doorsOpen: true,
        underY: underY
      });

      // 역 사이 터널 생성
      for (let i = 0; i < line.stations.length; i++) {
        const a = line.stations[i];
        const b = line.stations[(i + 1) % line.stations.length];
        this.buildTunnel(a, b);
      }
    });

    // 지하세계 전체 생성
    this.buildUndergroundWorld();
  },

  // 지하세계 전체 생성
  buildUndergroundWorld() {
    if (typeof THREE === 'undefined' || typeof scene === 'undefined') return;

    this.undergroundGroup = new THREE.Group();
    this.undergroundGroup.name = 'underground_world';
    scene.add(this.undergroundGroup);

    // 각 역 사이에 연결된 터널 + 지하 공간
    const stations = this.subwayLines[0].stations;
    for (let i = 0; i < stations.length; i++) {
      const a = stations[i];
      const b = stations[(i + 1) % stations.length];
      this.buildConnectedTunnel(a, b);
    }

    // 지하 조명 추가
    this.addUndergroundLights();
  },

  buildConnectedTunnel(a, b) {
    const midX = (a.x + b.x) / 2;
    const midZ = (a.z + b.z) / 2;
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const underY = (typeof groundHeight === 'function' ? groundHeight(midX, midZ) : 0) - 14;

    // 메인 터널 (넓게)
    const tunnel = new THREE.Mesh(
      new THREE.BoxGeometry(dist + 4, 6.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x2c333d, roughness: 0.85 })
    );
    tunnel.position.set(midX, underY + 3.2, midZ);
    tunnel.rotation.y = yaw;
    this.undergroundGroup.add(tunnel);

    // 선로 2개
    for (const offset of [-2.2, 2.2]) {
      const track = new THREE.Mesh(
        new THREE.BoxGeometry(dist, 0.12, 1.6),
        new THREE.MeshStandardMaterial({ color: 0x1a1a1a })
      );
      track.position.set(midX + Math.sin(yaw) * offset, underY + 0.1, midZ + Math.cos(yaw) * offset);
      track.rotation.y = yaw;
      this.undergroundGroup.add(track);

      // 레일
      for (const railOff of [-0.5, 0.5]) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(dist, 0.08, 0.12),
          new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.6 })
        );
        rail.position.set(
          midX + Math.sin(yaw) * (offset + railOff),
          underY + 0.2,
          midZ + Math.cos(yaw) * (offset + railOff)
        );
        rail.rotation.y = yaw;
        this.undergroundGroup.add(rail);
      }
    }

    // 터널 천장 조명 (일정 간격)
    const lightCount = Math.floor(dist / 25);
    for (let i = 0; i < lightCount; i++) {
      const t = (i + 0.5) / lightCount;
      const lx = a.x + (b.x - a.x) * t;
      const lz = a.z + (b.z - a.z) * t;
      const lightMesh = new THREE.Mesh(
        new THREE.BoxGeometry(2, 0.15, 0.4),
        new THREE.MeshStandardMaterial({ color: 0xffffee, emissive: 0xffffcc, emissiveIntensity: 0.8 })
      );
      lightMesh.position.set(lx, underY + 5.8, lz);
      this.undergroundGroup.add(lightMesh);
    }
  },

  addUndergroundLights() {
    // 역 플랫폼 조명
    this.stations.forEach(st => {
      const underY = st.underY || -12;
      for (let i = -12; i <= 12; i += 6) {
        const light = new THREE.PointLight(0xffffee, 0.6, 18);
        light.position.set(st.x + i, underY + 4.5, st.z);
        this.undergroundGroup.add(light);
      }
    });
  },
    if (typeof THREE === 'undefined' || typeof scene === 'undefined') return;
    const midX = (a.x + b.x) / 2;
    const midZ = (a.z + b.z) / 2;
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const underY = (typeof groundHeight === 'function' ? groundHeight(midX, midZ) : 0) - 12;

    const tunnel = new THREE.Mesh(
      new THREE.BoxGeometry(dist, 4.5, 5.5),
      new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.8 })
    );
    tunnel.position.set(midX, underY + 2.2, midZ);
    tunnel.rotation.y = yaw;
    scene.add(tunnel);

    // 선로
    const track = new THREE.Mesh(
      new THREE.BoxGeometry(dist, 0.15, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x111111 })
    );
    track.position.set(midX, underY + 0.15, midZ);
    track.rotation.y = yaw;
    scene.add(track);
  },

  buildStation(st, color) {
    if (typeof THREE === 'undefined' || typeof scene === 'undefined') return;
    const g = new THREE.Group();
    const baseY = (typeof groundHeight === 'function' ? groundHeight(st.x, st.z) : 0);
    const underY = baseY - 12; // 지하 12m

    // === 지하 플랫폼 (메인) ===
    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(40, 0.5, 12),
      new THREE.MeshStandardMaterial({ color: 0x4a505c })
    );
    platform.position.set(0, underY + 0.25, 0);
    g.add(platform);

    // 선로 (두 개)
    for (const sz of [-3.5, 3.5]) {
      const track = new THREE.Mesh(
        new THREE.BoxGeometry(42, 0.15, 1.2),
        new THREE.MeshStandardMaterial({ color: 0x222222 })
      );
      track.position.set(0, underY + 0.1, sz);
      g.add(track);
    }

    // 기둥들 (플랫폼)
    for (let i = -16; i <= 16; i += 4) {
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 4.5, 0.4),
        new THREE.MeshStandardMaterial({ color: 0x5a3ad0 })
      );
      pillar.position.set(i, underY + 2.3, 4.5);
      g.add(pillar);
      const p2 = pillar.clone();
      p2.position.z = -4.5;
      g.add(p2);
    }

    // 천장
    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(38, 0.3, 11),
      new THREE.MeshStandardMaterial({ color: 0x2a3038 })
    );
    ceiling.position.set(0, underY + 4.8, 0);
    g.add(ceiling);

    // === 지상 입구 건물 ===
    const entrance = new THREE.Mesh(
      new THREE.BoxGeometry(14, 6, 8),
      new THREE.MeshStandardMaterial({ color: 0x3a4555 })
    );
    entrance.position.set(0, baseY + 3, 18);
    g.add(entrance);

    // 눈에 잘 띄는 분홍 기둥 마커 (테스트용)
    const marker = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 15, 2.5),
      new THREE.MeshStandardMaterial({ color: 0xff00ff, emissive: 0xff00ff, emissiveIntensity: 1.0 })
    );
    marker.position.set(0, baseY + 7.5, 0);
    g.add(marker);

    // 입구 유리
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(10, 4, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x88ccff, transparent: true, opacity: 0.4 })
    );
    glass.position.set(0, baseY + 2.5, 22.1);
    g.add(glass);

    // 역 이름 큰 표지
    const bigSign = new THREE.Mesh(
      new THREE.BoxGeometry(12, 1.5, 0.2),
      new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 0.4 })
    );
    bigSign.position.set(0, baseY + 6.5, 18);
    g.add(bigSign);

    // === 지하 상업시설 (음식점/상점) ===
    const shops = [
      { name: '편의점', x: -12, z: 6, color: 0x2a8a4a },
      { name: '카페', x: -4, z: 6, color: 0x8a5a2a },
      { name: '분식', x: 4, z: 6, color: 0xb04020 },
      { name: '빵집', x: 12, z: 6, color: 0xe0a040 },
      { name: '서점', x: -8, z: -6, color: 0x4a4a8a },
      { name: '잡화점', x: 8, z: -6, color: 0x6a6a6a }
    ];

    shops.forEach(shop => {
      const shopMesh = new THREE.Mesh(
        new THREE.BoxGeometry(6, 3, 3.5),
        new THREE.MeshStandardMaterial({ color: shop.color })
      );
      shopMesh.position.set(shop.x, underY + 1.6, shop.z);
      g.add(shopMesh);

      // 간판
      const shopSign = new THREE.Mesh(
        new THREE.BoxGeometry(5, 0.6, 0.1),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x222222 })
      );
      shopSign.position.set(shop.x, underY + 3.2, shop.z + 1.8);
      g.add(shopSign);
    });

    // 계단 (지상 ↔ 지하)
    const stairs = new THREE.Mesh(
      new THREE.BoxGeometry(4, 0.3, 12),
      new THREE.MeshStandardMaterial({ color: 0x555555 })
    );
    stairs.position.set(0, (baseY + underY) / 2 + 1, 8);
    stairs.rotation.x = -0.35;
    g.add(stairs);

    g.position.set(st.x, 0, st.z);
    scene.add(g);

    this.stations.push({
      ...st,
      mesh: g,
      x: st.x,
      z: st.z,
      underY: underY
    });
  },

  // 실제 시내버스에 가까운 메쉬 (앞문·뒷문, 창문 줄, 노선판)
  createBusMesh(color) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: color, roughness: 0.4, metalness: 0.1 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.6 });
    const glass = new THREE.MeshStandardMaterial({ color: 0xaaddff, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.7 });

    // 차체
    const body = new THREE.Mesh(new THREE.BoxGeometry(11.0, 2.9, 2.5), bodyMat);
    body.position.y = 1.7;
    g.add(body);

    // 지붕
    const roof = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.25, 2.3), new THREE.MeshStandardMaterial({ color: 0xeeeeee }));
    roof.position.y = 3.2;
    g.add(roof);

    // 창문 (양옆 줄)
    for (let i = -4.2; i <= 4.2; i += 1.6) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.0), glass);
      w.position.set(i, 2.15, 1.26);
      g.add(w);
      const w2 = w.clone();
      w2.position.z = -1.26;
      g.add(w2);
    }

    // 앞문 (오른쪽)
    const frontDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.0), dark);
    frontDoor.position.set(3.8, 1.2, 1.26);
    g.add(frontDoor);

    // 뒷문
    const rearDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.0), dark);
    rearDoor.position.set(-2.5, 1.2, 1.26);
    g.add(rearDoor);

    // 앞유리
    const frontWin = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), glass);
    frontWin.position.set(5.45, 2.0, 0);
    frontWin.rotation.y = Math.PI / 2;
    g.add(frontWin);

    // 노선 표시판 (앞)
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.45, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x00ff66, emissiveIntensity: 0.4 })
    );
    sign.position.set(5.4, 2.9, 0);
    g.add(sign);

    // 헤드라이트
    for (const sz of [-0.7, 0.7]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.3, 0.4), new THREE.MeshStandardMaterial({ color: 0xffffee, emissive: 0xffffaa, emissiveIntensity: 0.7 }));
      hl.position.set(5.5, 1.0, sz);
      g.add(hl);
    }

    return g;
  },
    const g = new THREE.Group();

    // 차체 (긴 지하철 편성 느낌)
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(18, 3.4, 2.9),
      new THREE.MeshStandardMaterial({ color: color, roughness: 0.35, metalness: 0.15 })
    );
    body.position.y = 1.7;
    g.add(body);

    // 지붕 곡선 느낌
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(17.6, 0.35, 2.7),
      new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.2 })
    );
    roof.position.y = 3.4;
    g.add(roof);

    // 창문 줄 (양옆)
    for (let i = -7.5; i <= 7.5; i += 2.2) {
      const winMat = new THREE.MeshStandardMaterial({ color: 0xaaddff, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.75 });
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.15), winMat);
      win.position.set(i, 2.05, 1.46);
      g.add(win);
      const win2 = win.clone();
      win2.position.z = -1.46;
      g.add(win2);
    }

    // 출입문 위치 (양옆)
    for (const dx of [-5.5, 0, 5.5]) {
      const door = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, 2.1),
        new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.4 })
      );
      door.position.set(dx, 1.3, 1.46);
      g.add(door);
      const door2 = door.clone();
      door2.position.z = -1.46;
      g.add(door2);
    }

    // 앞면 (운전실 창문)
    const frontGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 1.6, 2.4),
      new THREE.MeshStandardMaterial({ color: 0x88ccee, roughness: 0.05, transparent: true, opacity: 0.6 })
    );
    frontGlass.position.set(9.05, 2.0, 0);
    g.add(frontGlass);

    // 헤드라이트
    for (const sz of [-0.9, 0.9]) {
      const light = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.35, 0.5),
        new THREE.MeshStandardMaterial({ color: 0xffffee, emissive: 0xffffaa, emissiveIntensity: 0.6 })
      );
      light.position.set(9.1, 1.1, sz);
      g.add(light);
    }

    return g;
  },

  tickSubway(dt) {
    for (const tr of this.subwayTrains) {
      const line = tr.line;
      const stations = line.stations;
      const cur = stations[tr.stationIndex % stations.length];
      const next = stations[(tr.stationIndex + 1) % stations.length];

      if (tr.state === 'waiting') {
        tr.waitTimer -= dt;
        if (tr.waitTimer <= 0) {
          tr.state = 'moving';
          tr.progress = 0;
          tr.doorsOpen = false;
          if (typeof toast === 'function') toast(`${line.name} 출발`);
        }
      } else if (tr.state === 'moving') {
        tr.progress += dt * 0.08;
        if (tr.progress >= 1) {
          tr.progress = 1;
          tr.state = 'waiting';
          tr.waitTimer = 10 + Math.random() * 10; // 10~20초 대기
          tr.stationIndex = (tr.stationIndex + 1) % stations.length;
          tr.doorsOpen = true;
          if (typeof toast === 'function') toast(`${line.name} ${next.name} 도착 · 문 열림`);
          if (typeof sfx === 'function') sfx('door');
        }

        const t = tr.progress;
        const x = cur.x + (next.x - cur.x) * t;
        const z = cur.z + (next.z - cur.z) * t;
        const underY = (typeof groundHeight === 'function' ? groundHeight(x, z) : 0) - 14;
        const y = underY + 1.2;
        tr.mesh.position.set(x, y, z);

        const dx = next.x - cur.x, dz = next.z - cur.z;
        tr.mesh.rotation.y = Math.atan2(dx, dz);

        // 탑승 중이면 같이 이동
        if (typeof ME !== 'undefined' && ME.ridingTrain === tr) {
          ME.x = x + 1.2;
          ME.z = z;
          ME.y = underY + 1.6;
          if (tr.progress >= 0.98) {
            ME.ridingTrain = null;
            if (typeof toast === 'function') toast(`${next.name} 도착 — 계단으로 올라가세요`);
            if (typeof sfx === 'function') sfx('door');
            if (typeof LIFE2 !== 'undefined' && LIFE2.ev) LIFE2.ev('transit');
          }
        }
      }
    }
  },

  // 역에서 탑승 (요금 지불 + 대기 중일 때만)
  tryBoardSubway(player) {
    const px = player.x || (typeof ME !== 'undefined' ? ME.x : 0);
    const pz = player.z || (typeof ME !== 'undefined' ? ME.z : 0);
    const py = player.y || (typeof ME !== 'undefined' ? ME.y : 0);

    const nearStation = this.stations.find(s => Math.hypot(s.x - px, s.z - pz) < 16);
    if (!nearStation) {
      if (typeof toast === 'function') toast('역 근처가 아닙니다');
      return;
    }

    // 지하에 있어야 탑승 가능
    if (py > -6) {
      if (typeof toast === 'function') toast('계단으로 지하 플랫폼으로 내려가세요');
      return;
    }

    const train = this.subwayTrains.find(tr => {
      const st = tr.line.stations[tr.stationIndex % tr.line.stations.length];
      return tr.state === 'waiting' && tr.doorsOpen && st.name === nearStation.name;
    });

    if (!train) {
      if (typeof toast === 'function') toast('열차가 아직 도착하지 않았거나 문이 닫혔습니다');
      return;
    }

    const fare = (typeof MOVE !== 'undefined' && MOVE.fare) ? MOVE.fare(1450) : 1450;
    if (fare > 0 && typeof CARD !== 'undefined' && !CARD.pay(fare)) {
      if (typeof toast === 'function') toast('요금이 부족합니다');
      return;
    }

    const line = train.line;
    const nextIdx = (train.stationIndex + 1) % line.stations.length;
    const nextSt = line.stations[nextIdx];

    if (typeof toast === 'function') toast(`${line.name} 탑승 · ${nextSt.name}으로 이동 (대기 ${Math.ceil(train.waitTimer)}초)`);
    if (typeof sfx === 'function') sfx('door');

    player.ridingTrain = train;

    const underY = (typeof groundHeight === 'function' ? groundHeight(nearStation.x, nearStation.z) : 0) - 14;
    player.x = nearStation.x + 1.2;
    player.z = nearStation.z;
    player.y = underY + 1.6;
  },

  // 계단으로 지상/지하 이동
  useStairs(player, station) {
    if (!station) return;
    const underY = station.underY || -12;
    const baseY = (typeof groundHeight === 'function' ? groundHeight(station.x, station.z) : 0);
    const py = player.y || 0;

    if (py > -5) {
      // 지상 → 지하
      player.y = underY + 1.5;
      if (typeof toast === 'function') toast('지하 플랫폼으로 내려왔습니다');
    } else {
      // 지하 → 지상
      player.y = baseY + 0.5;
      if (typeof toast === 'function') toast('지상으로 올라왔습니다');
    }
    if (typeof sfx === 'function') sfx('step');
  },
    for (const tr of this.subwayTrains) {
      const line = tr.line;
      const stations = line.stations;
      const cur = stations[tr.stationIndex % stations.length];
      const next = stations[(tr.stationIndex + 1) % stations.length];

      if (tr.state === 'waiting') {
        tr.waitTimer -= dt;
        if (tr.waitTimer <= 0) {
          tr.state = 'moving';
          tr.progress = 0;
        }
      } else if (tr.state === 'moving') {
        tr.progress += dt * 0.12; // 이동 속도
        if (tr.progress >= 1) {
          tr.progress = 1;
          tr.state = 'waiting';
          tr.waitTimer = 12;
          tr.stationIndex = (tr.stationIndex + 1) % stations.length;
          toast(`${line.name} 열차가 ${next.name}에 도착`);
        }

        const t = tr.progress;
        const x = cur.x + (next.x - cur.x) * t;
        const z = cur.z + (next.z - cur.z) * t;
        const underY = (typeof groundHeight === 'function' ? groundHeight(x, z) : 0) - 12;
        const y = underY + 1.2;
        tr.mesh.position.set(x, y, z);

        // 방향 맞추기
        const dx = next.x - cur.x, dz = next.z - cur.z;
        tr.mesh.rotation.y = Math.atan2(dx, dz);

        // 탑승 중인 플레이어 같이 이동 (지하)
        if (typeof ME !== 'undefined' && ME.ridingTrain === tr) {
          ME.x = x + 1.5;
          ME.z = z;
          ME.y = underY + 1.8;
          if (tr.progress >= 0.98) {
            ME.ridingTrain = null;
            toast(`${next.name} 도착`);
            if (typeof sfx === 'function') sfx('door');
            if (typeof LIFE2 !== 'undefined' && LIFE2.ev) LIFE2.ev('transit');
          }
        }
      }
    }
  },

  // 역 근처에서 열차 탑승 시도 (지상 입구 또는 지하 플랫폼)
  tryBoardSubway(player) {
    const px = player.x || (typeof ME !== 'undefined' ? ME.x : 0);
    const pz = player.z || (typeof ME !== 'undefined' ? ME.z : 0);
    const py = player.y || (typeof ME !== 'undefined' ? ME.y : 0);

    const nearStation = this.stations.find(s => {
      const dist = Math.hypot(s.x - px, s.z - pz);
      // 지상 입구 근처 또는 지하 플랫폼 근처
      return dist < 18 && (py > -5 || py < -8);
    });

    if (!nearStation) {
      toast('역 입구나 지하 플랫폼 근처가 아닙니다');
      return;
    }

    const train = this.subwayTrains.find(tr => {
      const st = tr.line.stations[tr.stationIndex % tr.line.stations.length];
      return tr.state === 'waiting' && st.name === nearStation.name;
    });

    if (!train) {
      toast('정차 중인 열차가 없습니다. 잠시 기다려 주세요');
      return;
    }

    const line = train.line;
    const nextIdx = (train.stationIndex + 1) % line.stations.length;
    const nextSt = line.stations[nextIdx];

    const fare = (typeof MOVE !== 'undefined' && MOVE.fare) ? MOVE.fare(1450) : 1450;
    if (fare > 0 && typeof CARD !== 'undefined' && !CARD.pay(fare)) {
      toast('요금이 부족합니다');
      return;
    }

    toast(`${line.name} 탑승 — ${nextSt.name}으로 이동`);
    if (typeof sfx === 'function') sfx('door');

    player.ridingTrain = train;
    player.rideTarget = nextSt;

    // 즉시 지하 열차 위치로 이동
    const underY = (typeof groundHeight === 'function' ? groundHeight(nearStation.x, nearStation.z) : 0) - 12;
    player.x = nearStation.x + 1.5;
    player.z = nearStation.z;
    player.y = underY + 1.8;
  },
};

// ---------- 4. 메인 루프에 연결 (예시) ----------
// 기존 게임 루프의 update/tick 부분에 아래를 추가:
// if (typeof TRANSIT !== 'undefined') TRANSIT.tick(dt);

// 정류장 상호작용 시:
// TRANSIT.tryBoardBus(ME, currentStop);

  // 디버그용: 콘솔에서 TRANSIT.debug() 호출
  debug() {
    console.log('=== TRANSIT DEBUG ===');
    console.log('THREE:', typeof THREE);
    console.log('scene:', typeof scene);
    console.log('groundHeight:', typeof groundHeight);
    console.log('DISTRICTS:', typeof DISTRICTS, DISTRICTS ? DISTRICTS.length : 0);
    console.log('stations:', this.stations ? this.stations.length : 0);
    console.log('subwayTrains:', this.subwayTrains ? this.subwayTrains.length : 0);
    console.log('buses:', this.buses ? this.buses.length : 0);
    if (this.stations && this.stations[0]) {
      console.log('첫 역 위치:', this.stations[0].x, this.stations[0].z);
    }
  },
