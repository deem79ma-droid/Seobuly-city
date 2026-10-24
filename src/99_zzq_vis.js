// @v 2026102402
// ================= 보이는 것만 제대로, 안 보이는 것은 아끼기 =================
// 1) 캐릭터(행인·다른 플레이어)는 원래 화면 밖이어도 그려졌다(스키닝 메시 frustumCulled=false) → 화면 밖이면 그리지 않음
// 2) 건물 뒤에 완전히 가려진 차·캐릭터는 그리지 않음 (건물 상자에 광선 4개를 쏴서 전부 막힐 때만 — 조금이라도 보이면 그림)
// 3) 화면 밖·가려진 행인/운전자는 뼈대 애니메이션 계산을 건너뜀 (게임 로직·위치는 그대로)
const VIS = {
  on: true, occOn: true, fr: new THREE.Frustum(), pm: new THREE.Matrix4(), sp: new THREE.Sphere(), hid: [], cell: 24, grid: new Map(), boxes: [], _n: -1, stamp: 0,
  stats: { chOff: 0, chOcc: 0, vOcc: 0, rays: 0 },
  // 가림막: 충돌 상자 중 크고 높은 건물 덩어리만 (얇은 벽·울타리·차양·유리는 제외)
  build() {
    if (typeof COLLIDERS === 'undefined' || COLLIDERS.length === this._n) return; this._n = COLLIDERS.length; this.grid.clear(); this.boxes = [];
    const C = this.cell;
    for (const c of COLLIDERS) {
      if (c.circle || c.type !== 'bld' || c.on === false) continue; const w = c.x1 - c.x0, d = c.z1 - c.z0; if (w < 5 || d < 5 || c.y1 - Math.max(c.y0, -5) < 6 || c.y1 > 900) continue;
      const b = { x0: c.x0 + 0.3, x1: c.x1 - 0.3, z0: c.z0 + 0.3, z1: c.z1 - 0.3, y0: Math.max(c.y0, -20), y1: c.y1 - 0.4, s: 0, c };
      // 실제 건물 높이를 넘는 충돌 상자(하늘 끝까지 막는 벽)는 높이를 건물 메시 기준으로 모름 → 120m 넘으면 가림막으로 쓰지 않음
      if (b.y1 - b.y0 > 120) continue; this.boxes.push(b);
      for (let ix = Math.floor(b.x0 / C); ix <= Math.floor(b.x1 / C); ix++) for (let iz = Math.floor(b.z0 / C); iz <= Math.floor(b.z1 / C); iz++) { const k = ix * 100003 + iz; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(b); }
    }
  },
  // 선분(카메라 → 점)이 가림막 상자를 지나는가
  seg(ax, ay, az, bx, by, bz) {
    this.stats.rays++; const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dz), C = this.cell, st = ++this.stamp;
    const n = Math.max(1, Math.ceil(L / (C * 0.5)));
    for (let i = 0; i <= n; i++) {
      const t = i / n, k = Math.floor((ax + dx * t) / C) * 100003 + Math.floor((az + dz * t) / C), a = this.grid.get(k); if (!a) continue;
      for (const b of a) {
        if (b.s === st) continue; b.s = st;
        if (ax > b.x0 && ax < b.x1 && az > b.z0 && az < b.z1 && ay < b.y1) continue; // 카메라가 상자 안(벽에 붙음) → 이 상자는 무시
        let t0 = 0, t1 = 1;
        const slab = (o, d, lo, hi) => { if (Math.abs(d) < 1e-9) return o > lo && o < hi; let u = (lo - o) / d, v = (hi - o) / d; if (u > v) { const w = u; u = v; v = w; } if (u > t0) t0 = u; if (v < t1) t1 = v; return t0 < t1; };
        if (slab(ax, dx, b.x0, b.x1) && slab(az, dz, b.z0, b.z1) && slab(ay, dy, b.y0, b.y1) && t1 < 0.999 && t0 > 0.001) return true;
      }
    }
    return false;
  },
  // 물체(바닥 중심 x,y,z · 반지름 r · 높이 h)가 건물에 완전히 가려졌나 — 양 옆 · 위아래 4점이 모두 막혀야 가려진 것
  occl(cp, x, y, z, r, h) {
    if (!this.occOn || !this.boxes.length) return false; const dx = x - cp.x, dz = z - cp.z, L = Math.hypot(dx, dz); if (L < 6 || L > 700) return false;
    const ux = -dz / L * r, uz = dx / L * r;
    return this.seg(cp.x, cp.y, cp.z, x + ux, y + 0.15, z + uz) && this.seg(cp.x, cp.y, cp.z, x - ux, y + 0.15, z - uz) && this.seg(cp.x, cp.y, cp.z, x + ux, y + h, z + uz) && this.seg(cp.x, cp.y, cp.z, x - ux, y + h, z - uz);
  },
  inView(x, y, z, r) { this.sp.center.set(x, y, z); this.sp.radius = r; return this.fr.intersectsSphere(this.sp); },
  hide(o) { if (o.visible) { o.visible = false; this.hid.push(o); } },
  before(cam) {
    if (!this.on || !G.started) return; const S = this.stats; S.chOff = S.chOcc = S.vOcc = S.rays = 0;
    if ((this._bT = (this._bT || 0) + 1) % 120 === 1) this.build();
    cam.updateMatrixWorld(); this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert()); this.fr.setFromProjectionMatrix(this.pm);
    const cp = cam.position, occ = this.occOn && !(typeof INTERIOR !== 'undefined' && INTERIOR.cur) && cp.y < 160;
    // 캐릭터: 화면 밖(여유 3m — 그림자가 화면 안으로 드리울 수 있으니) 또는 완전히 가려짐 → 이번 프레임은 그리지 않음
    const ch = (c, x, y, z, s) => {
      if (!c || !c.root.visible) return; let off = !this.inView(x, y + 0.9 * s, z, 1.2 * s + 3);
      if (off) S.chOff++; else if (occ && this.occl(cp, x, y, z, 0.6 * s, 1.9 * s)) { off = true; S.chOcc++; }
      c._off = off; if (off) this.hide(c.root);
    };
    for (const p of PEDS) if (p.char && p.char.root.visible) ch(p.char, p.char.root.position.x, p.char.root.position.y, p.char.root.position.z, p.char.root.scale.y || 1);
    if (G.players) for (const rp of G.players.values()) if (rp.char && rp.char.root.visible && rp.char.root.parent === scene) { const o = rp.char.root.position; ch(rp.char, o.x, o.y, o.z, 1); }
    // 차: 부품마다 화면 밖은 three.js가 이미 거름 → 건물에 완전히 가려진 차만 통째로
    for (const v of vehicles.values()) {
      const m = v.mesh; v._off = false; if (v.npcDriver) v.npcDriver._off = false; if (!m || !m.visible || v === ME.vehicle) continue;
      if (!this.inView(m.position.x, m.position.y + 1, m.position.z, (v._occR || 3) + 2)) { v._off = true; if (v.npcDriver) v.npcDriver._off = true; continue; }
      if (!occ) continue; if (!v._occR) { const b = new THREE.Box3().setFromObject(m), sz = b.getSize(new THREE.Vector3()); v._occR = Math.max(1.2, Math.min(8, Math.hypot(sz.x, sz.z) / 2)); v._occH = Math.max(1, Math.min(6, sz.y)); }
      if (this.occl(cp, m.position.x, m.position.y, m.position.z, v._occR, v._occH)) { v._off = true; if (v.npcDriver) v.npcDriver._off = true; S.vOcc++; this.hide(m); }
    }
    if (typeof VLOD !== 'undefined' && occ) for (const pr of VLOD.shown) { if (!pr.visible) continue; const g = pr.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const e = pr.matrix.elements, r = g.boundingSphere.radius; if (this.occl(cp, e[12], e[13], e[14], Math.min(r, 6), Math.min(r * 1.2, 5))) { this.hide(pr); S.vOcc++; } }
  },
  after() { for (const o of this.hid) o.visible = true; this.hid.length = 0; },
  hook() {
    if (typeof PERF === 'undefined' || PERF._vis) return; PERF._vis = true;
    const b0 = PERF.before, a0 = PERF.after;
    PERF.before = function (cam) { b0.call(PERF, cam); if (PERF.on && G.started) { try { VIS.before(cam); } catch (e) { VIS.after(); if (!VIS._e) { VIS._e = 1; console.warn('vis', e); } } } };
    PERF.after = function () { try { VIS.after(); } finally { a0.call(PERF); } };
  },
};
VIS.hook();
// 화면 밖·가려진 캐릭터는 자세(뼈대) 계산 생략 — 다시 보이는 첫 프레임에만 한 번 계산이 밀림
{
  const CP = Character.prototype, up = CP.update;
  CP.update = function (dt, s) {
    if (this._off && this !== ME.char && VIS.on) { this._offDt = (this._offDt || 0) + dt; if (this._offDt < 1) return; dt = Math.min(this._offDt, 0.1); } // 1초에 한 번은 계산(말풍선·상태 갱신)
    this._offDt = 0; return up.call(this, dt, s);
  };
}
if (window.__SBC) Object.assign(window.__SBC, { VIS, THREE });
