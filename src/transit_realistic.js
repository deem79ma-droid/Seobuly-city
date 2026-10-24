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
    this.buildStops(); // 기존 MOVE.build 와 연동 가능
    this.spawnBuses();
    this.initSubway();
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

      if (bus.state === 'moving' || bus.state === 'approaching') {
        // 간단한 스티어링 (실제로는 Vehicle 물리 활용)
        const desiredYaw = Math.atan2(dx, dz);
        let dyaw = desiredYaw - bus.yaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        bus.steer = clamp(dyaw * 2.2, -1, 1);
        bus.speed = Math.min(bus.M.max * 0.85, dist > 40 ? bus.M.max * 0.9 : dist * 0.6);

        if (dist < 18) bus.state = 'approaching';
        if (dist < 6) {
          bus.state = 'stopped';
          bus.speed = 0;
          bus.stopTimer = 0;
          bus.doorOpen = true;
          // 정차 안내
          if (Math.random() < 0.3) toast(`버스 도착: ${d.name.split(' ')[0]}`);
        }
      } else if (bus.state === 'stopped') {
        bus.stopTimer += dt;
        bus.speed = 0;
        if (bus.stopTimer > 12) { // 12초 정차
          bus.doorOpen = false;
          bus.state = 'departing';
          bus.stopIndex = (bus.stopIndex + 1) % stops.length;
        }
      } else if (bus.state === 'departing') {
        bus.speed = Math.min(bus.speed + 4 * dt, 8);
        if (bus.speed > 6) bus.state = 'moving';
      }

      // Vehicle 물리 업데이트는 기존 루프에서 처리된다고 가정
      // 필요시 bus.update(dt) 호출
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
        waitTimer: 10,
        atStation: true,
        underY: underY
      });

      // 역 사이 터널 생성
      for (let i = 0; i < line.stations.length; i++) {
        const a = line.stations[i];
        const b = line.stations[(i + 1) % line.stations.length];
        this.buildTunnel(a, b);
      }
    });
  },

  buildTunnel(a, b) {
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

  createTrainMesh(color) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(16, 3.2, 3.0),
      new THREE.MeshStandardMaterial({ color: color, roughness: 0.4 })
    );
    body.position.y = 1.6;
    g.add(body);

    // 창문들
    for (let i = -6; i <= 6; i += 3) {
      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 1.2),
        new THREE.MeshStandardMaterial({ color: 0x88ccff, emissive: 0x112233, roughness: 0.1 })
      );
      win.position.set(i, 1.8, 1.51);
      g.add(win);
      const win2 = win.clone();
      win2.position.z = -1.51;
      g.add(win2);
    }

    // 앞면
    const front = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 2.8, 2.6),
      new THREE.MeshStandardMaterial({ color: 0x222222 })
    );
    front.position.set(8.1, 1.5, 0);
    g.add(front);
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

  // 역 근처에서 열차 탑승 시도
  tryBoardSubway(player) {
    const px = player.x || ME.x, pz = player.z || ME.z;
    const nearStation = this.stations.find(s => Math.hypot(s.x - px, s.z - pz) < 12);
    if (!nearStation) {
      toast('역 플랫폼 근처가 아닙니다');
      return;
    }

    const train = this.subwayTrains.find(tr => {
      const st = tr.line.stations[tr.stationIndex % tr.line.stations.length];
      return tr.state === 'waiting' && st.name === nearStation.name && Math.hypot(tr.mesh.position.x - nearStation.x, tr.mesh.position.z - nearStation.z) < 15;
    });

    if (!train) {
      toast('정차 중인 열차가 없습니다. 잠시 기다려 주세요');
      return;
    }

    // 다음 역 선택 메뉴 (간단하게 다음 역으로)
    const line = train.line;
    const nextIdx = (train.stationIndex + 1) % line.stations.length;
    const nextSt = line.stations[nextIdx];

    const fare = (typeof MOVE !== 'undefined' && MOVE.fare) ? MOVE.fare(1450) : 1450;
    if (fare > 0 && typeof CARD !== 'undefined' && !CARD.pay(fare)) {
      toast('요금이 부족합니다');
      return;
    }

    toast(`${line.name} 탑승 — ${nextSt.name}으로 이동`);
    sfx && sfx('door');

    // 열차에 탑승한 상태로 함께 이동
    player.ridingTrain = train;
    player.rideTarget = nextSt;

    // 열차가 출발할 때 플레이어도 같이 움직이도록 tick에서 처리
  },
};

// ---------- 4. 메인 루프에 연결 (예시) ----------
// 기존 게임 루프의 update/tick 부분에 아래를 추가:
// if (typeof TRANSIT !== 'undefined') TRANSIT.tick(dt);

// 정류장 상호작용 시:
// TRANSIT.tryBoardBus(ME, currentStop);

console.log('서불리 시티 현실형 대중교통 모듈 로드됨');
