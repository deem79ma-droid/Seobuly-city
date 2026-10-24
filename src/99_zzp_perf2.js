// @v 2026102401
// ================= 성능 2차: 버벅임 줄이기 =================
// 1) 먼 행인은 '군중 실루엣'(인스턴스 5묶음 = 그리기 5번)으로, 가까운 사람만 진짜 캐릭터로 그린다
// 2) 먼 차(주차·도로 차량)는 부품 수십 개 대신 한 덩어리로 합친 모형으로 그린다
// 3) 안 보이는 큰 묶음(숨긴 캐릭터·차량 등)은 매 프레임 위치 계산을 건너뛴다
// 4) 지형 조각 중 안개 너머는 그리지 않는다
// 5) 성능 자동 조절: 화면이 45fps 아래로 4초 넘게 떨어지면 해상도 → 그래픽 단계를 한 칸씩 낮추고 기억한다
// 6) 돌발 사건·전투기 재질을 미리 컴파일해서 처음 나타날 때 멈칫하지 않게 한다
const CROWD2 = {
  im: null, cap: 0, _selT: 0, _mkT: 0, n: 0,
  FULL: [45, 65, 85, 100], MAXF: [12, 20, 30, 40], // 화면에 또렷이 보이는 거리 안은 진짜 캐릭터
  build() {
    const N = PEDS.length + 4; this.cap = N;
    const mk = (geo, n) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0 }), n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.receiveShadow = true; m.setColorAt(0, new THREE.Color()); scene.add(m); return m; };
    const torso = new THREE.CylinderGeometry(0.165, 0.14, 0.56, 8, 1); torso.scale(1, 1, 0.62); torso.translate(0, 1.18, 0);
    const shoulder = new THREE.SphereGeometry(0.16, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2); shoulder.scale(1.05, 0.35, 0.62); shoulder.translate(0, 1.45, 0);
    const hips = new THREE.CylinderGeometry(0.15, 0.155, 0.16, 8, 1); hips.scale(1, 1, 0.66); hips.translate(0, 0.9, 0);
    const leg = new THREE.CylinderGeometry(0.07, 0.052, 0.86, 6, 1); leg.translate(0, -0.43, 0);
    const shoe = new THREE.BoxGeometry(0.1, 0.07, 0.2); shoe.translate(0, -0.86, 0.04);
    const arm = new THREE.CylinderGeometry(0.05, 0.04, 0.6, 5, 1); arm.translate(0, -0.3, 0);
    const head = new THREE.SphereGeometry(0.112, 10, 8); head.scale(1, 1.12, 1.04); head.translate(0, 1.61, 0.005);
    const neck = new THREE.CylinderGeometry(0.048, 0.055, 0.12, 6, 1); neck.translate(0, 1.47, 0);
    const hair = new THREE.SphereGeometry(0.123, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55); hair.scale(1, 1.1, 1.06); hair.translate(0, 1.625, -0.012);
    this.im = { top: mk(mergeAttrGeos([torso, shoulder]), N), arm: mk(arm, N * 2), leg: mk(mergeAttrGeos([leg, shoe]), N * 2), hip: mk(hips, N), head: mk(mergeAttrGeos([head, neck]), N), hair: mk(hair, N) };
    this.m = { r: new THREE.Matrix4(), l: new THREE.Matrix4(), o: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ'), p: new THREE.Vector3(), s: new THREE.Vector3() };
  },
  cols(p) {
    if (p._ic) return p._ic; const o = p.outfit || (p.outfit = randomOutfit(mulberry32(p.seed || 1))); const C = (v, d) => { try { return new THREE.Color(v || d); } catch (e) { return new THREE.Color(d); } };
    let h = 1; try { h = bodyOf(o).h / 172; } catch (e) { } if (o.age === 'child') h *= 0.72; else if (o.age === 'senior') h *= 0.97;
    const bald = o.hair === 'bald' || o.hair === 'buzz';
    return (p._ic = { top: C(o.topColor, '#6a7a8a'), bot: C(o.bottomColor, '#2a3040'), skin: C(o.skin, '#e0b896'), hair: bald ? C(o.skin, '#e0b896').multiplyScalar(0.85) : C(o.hat && o.hat !== 'none' ? o.hatColor : o.hairColor, '#2a2220'), s: h, w: o.body === 'f' ? 0.92 : 1 });
  },
  // 가까운 순서로 몇 명만 진짜 캐릭터
  select(cam) {
    const q = G.quality | 0, F = this.FULL[q] ?? 40, M = this.MAXF[q] ?? 14, L = this._L || (this._L = []); L.length = 0;
    for (const p of PEDS) { p._fullWant = false; if (p.state === 'parked') continue; const d = Math.hypot(p.x - cam.x, p.z - cam.z); if (d < F + (p._full ? 8 : 0)) L.push([d, p]); }
    L.sort((a, b) => a[0] - b[0]); for (let i = 0; i < L.length && i < M; i++) L[i][1]._fullWant = true;
    for (const p of PEDS) p._full = p._fullWant;
  },
  put(i, p, dt) {
    const I = this.im, K = this.m, c = this.cols(p); if (i >= this.cap) return;
    const st = p.state, lying = st === 'dead' || st === 'knocked', sit = st === 'sit';
    const spd = p.spd || 0; if (!lying && !sit && spd > 0.2) p._iph = ((p._iph || 0) + dt * (2.4 + spd * 1.5)) % (Math.PI * 2); else p._iph = (p._iph || 0) * 0.9;
    const sw = lying || sit ? 0 : Math.sin(p._iph || 0) * Math.min(0.6, 0.1 + spd * 0.13);
    K.e.set(lying ? -Math.PI / 2 : 0, p.yaw || 0, 0); K.q.setFromEuler(K.e); K.p.set(p.x, (p.y || 0) + (lying ? 0.14 : sit ? -0.42 : 0), p.z); K.s.set(c.s * c.w, c.s, c.s * c.w); K.r.compose(K.p, K.q, K.s);
    const part = (im, j, rx, x, y, col) => { K.l.makeRotationX(rx); K.l.setPosition(x, y, 0); K.o.multiplyMatrices(K.r, K.l); im.setMatrixAt(j, K.o); im.setColorAt(j, col); };
    const id = (im, j, col) => { im.setMatrixAt(j, K.r); im.setColorAt(j, col); };
    id(I.top, i, c.top); id(I.hip, i, c.bot); id(I.head, i, c.skin); id(I.hair, i, c.hair);
    const lr = sit ? -Math.PI / 2 : sw; part(I.leg, i * 2, lr, -0.092, 0.9, c.bot); part(I.leg, i * 2 + 1, sit ? lr : -sw, 0.092, 0.9, c.bot);
    part(I.arm, i * 2, -sw * 0.8, -0.215, 1.43, c.top); part(I.arm, i * 2 + 1, sw * 0.8, 0.215, 1.43, c.top);
  },
  finish(n) {
    const I = this.im; this.n = n;
    for (const k in I) { const im = I[k], two = k === 'leg' || k === 'arm'; im.count = two ? n * 2 : n; im.visible = n > 0; if (n) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; } }
  },
};
if (typeof renderPeds === 'function') {
  renderPeds = function (dt, cam) {
    const C = CROWD2; if (!C.im) C.build();
    const view = Q().npcView; if ((C._selT -= dt) <= 0) { C._selT = 0.2; C.select(cam); }
    let n = 0; const gap = IS_TOUCH ? 220 : 90;
    for (const p of PEDS) {
      if (p.state === 'parked') { if (p.char) p.char.root.visible = false; continue; }
      const d = Math.hypot(p.x - cam.x, p.z - cam.z);
      if (d > view) { if (p.char) p.char.root.visible = false; continue; }
      if (!G.isHost && p.tx !== undefined) { p.x = damp(p.x, p.tx, 10, dt); p.z = damp(p.z, p.tz, 10, dt); p.y = damp(p.y, p.ty, 10, dt); p.yaw = dampAng(p.yaw, p.tyaw, 10, dt); }
      let full = p._full;
      // 새 캐릭터 만들기는 무거우므로(수십 ms) 한 번에 한 명씩, 사이를 띄워서
      if (full && !p.char) { const now = performance.now(), fast = ME.vehicle && Math.abs(ME.vehicle.speed || 0) > 6; if (now - C._mkT > gap && (!fast || d < 14)) { C._mkT = now; pedEnsureChar(p); } else full = false; } // 빠르게 달리는 중에는 스쳐 가는 사람을 새로 만들지 않는다
      if (!full) { if (p.char) p.char.root.visible = false; C.put(n++, p, dt); continue; }
      const c = p.char; c.root.visible = true;
      c.root.position.set(p.x, p.y, p.z); c.root.rotation.y = p.yaw;
      const wantShadow = d < 45; if (wantShadow !== p.shadowOn) { c.setShadow(wantShadow); p.shadowOn = wantShadow; }
      const wantDet = d < (G.quality >= 2 ? 22 : 12); if (wantDet !== c.detail) c.setDetail(wantDet);
      const st = p.state === 'dead' ? 'dead' : p.state === 'knocked' ? 'knocked' : p.state === 'sit' ? 'sit' : 'normal';
      if (p.state === 'sit') c.root.position.y = p.y + 0.5 - 0.95;
      c.setWeapon(((p.state === 'fight' || p.state === 'raid') && p.weapon !== 'fist') ? p.weapon : 'fist');
      c.update(dt, { speed: p.spd, grounded: true, state: st, aiming: p.aiming && p.state === 'fight', aimPitch: 0, action: p.act, actionT: p.actT, dance: (p.state === 'club' || p.state === 'dance') ? p.dance : -1, guard: p.state === 'fight' && p.weapon === 'fist', idleLook: 1, work: p.kind === 'worker' && p.state === 'idle' });
    }
    C.finish(n);
  };
}

// ---------- 먼 차: 한 덩어리 모형 ----------
const VLOD = {
  D: [90, 130, 170, 220], geo: new Map(), px: new Map(), hid: [], shown: [], mat: null,
  key(v) { return v.model + '|' + v.color; },
  ok(v) { return (v.isTraffic || v.isParked) && !v.owner && (v.kind === 'car' || v.kind === 'bike') && !v.dead && !(v.burnT > 0) && !v.siren && v !== ME.vehicle && !v.driver; },
  merge(v) {
    const root = v.mesh; root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const P = [], N = [], C = [], m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), a = new THREE.Vector3(), col = new THREE.Color(), skip = v.npcDriver ? v.npcDriver.root : null;
    root.traverse(o => {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) return; for (let x = o; x && x !== root; x = x.parent) if (!x.visible || x === skip) return;
      const mt = Array.isArray(o.material) ? o.material[0] : o.material; if (!mt || !o.geometry || !o.geometry.attributes.position) return;
      let g = o.geometry; if (g.index) g = g.toNonIndexed(); if (!g.attributes.normal) g.computeVertexNormals();
      m4.multiplyMatrices(inv, o.matrixWorld); n3.getNormalMatrix(m4);
      col.copy(mt.color || col.setRGB(1, 1, 1)); if (mt.emissive && mt.emissiveIntensity > 0.5) col.add(mt.emissive.clone().multiplyScalar(Math.min(1, mt.emissiveIntensity * 0.3)));
      if (mt.transparent && mt.opacity < 0.9) col.multiplyScalar(0.55); if (mt.map && !mt.color) col.setRGB(0.6, 0.6, 0.6);
      const pa = g.attributes.position, na = g.attributes.normal;
      for (let i = 0; i < pa.count; i++) { a.fromBufferAttribute(pa, i).applyMatrix4(m4); P.push(a.x, a.y, a.z); a.fromBufferAttribute(na, i).applyMatrix3(n3).normalize(); N.push(a.x, a.y, a.z); C.push(col.r, col.g, col.b); }
      if (g !== o.geometry) g.dispose();
    });
    if (!P.length) return null; const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); out.computeBoundingSphere(); return out;
  },
  proxy(v) {
    const k = this.key(v); let pr = this.px.get(v); if (pr && pr._k === k) return pr;
    let g = this.geo.get(k); if (!g) { if (this._built >= 2) return null; this._built++; g = this.merge(v); if (!g) return null; this.geo.set(k, g); }
    if (!this.mat) this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.35 });
    if (!pr) { pr = new THREE.Mesh(g, this.mat); pr.matrixAutoUpdate = false; pr.castShadow = true; pr.receiveShadow = true; pr.visible = false; scene.add(pr); this.px.set(v, pr); } else pr.geometry = g;
    pr._k = k; return pr;
  },
  before(cam) {
    this._built = 0; const D = this.D[G.quality | 0] ?? 50, D2 = D * D, cx = cam.position.x, cz = cam.position.z;
    for (const v of vehicles.values()) {
      const m = v.mesh; if (!m || !m.visible || !this.ok(v)) continue;
      const dx = m.position.x - cx, dz = m.position.z - cz; if (dx * dx + dz * dz < D2) continue;
      const pr = this.proxy(v); if (!pr) continue;
      m.visible = false; this.hid.push(m); pr.visible = true; this.shown.push(pr);
      pr.matrix.compose(m.position, m.quaternion, m.scale); pr.matrixWorldNeedsUpdate = true;
    }
  },
  after() { for (const m of this.hid) m.visible = true; for (const p of this.shown) p.visible = false; this.hid.length = 0; this.shown.length = 0; },
  // 쉬는 시간에 미리 합쳐 두기 (보이는 거리 안의 차부터)
  idle() {
    if (!G.started || typeof camera === 'undefined') return; const cp = camera.position, vv = 600 * 600; let best = null, bd = 1e18;
    for (const v of vehicles.values()) { if (!v.mesh || !this.ok(v) || this.geo.has(this.key(v))) continue; const d = (v.x - cp.x) ** 2 + (v.z - cp.z) ** 2; if (d < bd && d < vv) { bd = d; best = v; } }
    if (best) { const k = this.key(best); const vis = best.mesh.visible; const g = this.merge(best); if (g) this.geo.set(k, g); best.mesh.visible = vis; }
  },
  forget(v) { const pr = this.px.get(v); if (pr) { scene.remove(pr); this.px.delete(v); } },
};

// ---------- 나무: 먼 숲은 단순한 모양 · 아주 먼 숲은 안 그림 (300m 조각 단위) ----------
const TREEL = {
  L: null, low: {}, LOD: [260, 360, 480, 600], FAR: [800, 1100, 1500, 1900],
  init() {
    if (this.L || typeof treeMeshes === 'undefined' || !treeMeshes.length) return; this.L = [];
    const typeOf = new Map(); for (const k in TREE_GEO) { const T = TREE_GEO[k]; if (T.leaf) typeOf.set(T.leaf, ['leaf', k]); if (T.trunk) typeOf.set(T.trunk, ['trunk', k]); }
    for (const im of treeMeshes) { const t = typeOf.get(im.geometry); if (!t) continue; if (!im.boundingSphere) im.computeBoundingSphere(); this.L.push({ im, part: t[0], type: t[1], hi: im.geometry, lo: t[0] === 'leaf' ? this.lowOf(t[1], im.geometry) : null, st: 0 }); }
  },
  lowOf(k, g) {
    if (this.low[k] !== undefined) return this.low[k];
    if (k === 'palm' || k === 'rock') return (this.low[k] = null); // 야자잎·바위는 원래도 가볍다
    g.computeBoundingBox(); const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    const base = k === 'pine' ? new THREE.ConeGeometry(0.5, 1, 7, 1) : new THREE.IcosahedronGeometry(0.5, 1);
    const lg = base.index ? base.toNonIndexed() : base; lg.scale(sz.x, sz.y, sz.z); lg.translate(c.x, c.y, c.z); lg.computeVertexNormals();
    const p = lg.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const ty = (p.getY(i) - bb.min.y) / Math.max(0.01, sz.y); const v = 0.62 + 0.38 * ty; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v; }
    lg.setAttribute('color', new THREE.BufferAttribute(col, 3)); return (this.low[k] = lg);
  },
  tick(cam) {
    this.init(); if (!this.L) return; const q = G.quality | 0, LOD = this.LOD[q], FAR = Math.min(this.FAR[q], (Q().view || 1300) * 1.1), x = cam.position.x, z = cam.position.z, hiCam = cam.position.y > 120;
    for (const e of this.L) {
      const b = e.im.boundingSphere, d = Math.hypot(b.center.x - x, b.center.z - z) - b.radius;
      const far = hiCam ? FAR * 1.6 : FAR; const vis = d < (e.part === 'trunk' ? Math.min(far, LOD * 1.6) : far); if (e.im.visible !== vis) e.im.visible = vis;
      if (e.lo) { const g = d > LOD ? e.lo : e.hi; if (e.im.geometry !== g) e.im.geometry = g; }
    }
  },
};

// ---------- 렌더 직전 공통 처리 ----------
function TREELOD(cam) { TREEL.tick(cam); }
// 아주 가는 기둥·케이블(지름 30cm 미만)은 멀면 한두 픽셀도 안 되므로 그리지 않는다 (렌더할 때만 잠깐 숨김)
const THIN = {
  L: [], _t: -1e9, hid: [],
  scan() { const L = []; for (const c of scene.children) { if (!c.isMesh || c.isInstancedMesh || c.children.length) continue; const pr = c.geometry && c.geometry.parameters; if (c.geometry && c.geometry.type === 'CylinderGeometry' && pr && Math.max(pr.radiusTop, pr.radiusBottom) * Math.max(c.scale.x, c.scale.z) < 0.15) L.push(c); } this.L = L; },
  before(cam) { const t = performance.now(); if (t - this._t > 5000) { this._t = t; this.scan(); } const D = [220, 320, 420, 520][G.quality | 0] || 420, D2 = D * D, x = cam.position.x, z = cam.position.z; for (const c of this.L) { if (!c.visible) continue; const dx = c.position.x - x, dz = c.position.z - z; if (dx * dx + dz * dz > D2) { c.visible = false; this.hid.push(c); } } },
  after() { for (const c of this.hid) c.visible = true; this.hid.length = 0; },
};
const PERF2 = {
  _chT: 0,
  before(cam) {
    try { THIN.before(cam); } catch (e) { THIN.after(); }
    try { VLOD.before(cam); } catch (e) { if (!this._e1) { this._e1 = 1; console.warn('vlod', e); } VLOD.after(); }
    // 안개 너머 지형 조각은 그리지 않기 (0.5초마다)
    const t = performance.now();
    if (t - this._chT > 500 && typeof TERRAIN_CHUNKS !== 'undefined') { this._chT = t; const far = (Q().view || 1300) * (cam.position.y > 80 ? 3.2 : 2.2), s = this._s || (this._s = new THREE.Sphere()); for (const m of TERRAIN_CHUNKS) { const b = m.geometry.boundingSphere; m.visible = Math.hypot(b.center.x - cam.position.x, b.center.z - cam.position.z) - b.radius < far; } }
    if (t - (this._trT || 0) > 400) { this._trT = t; try { TREELOD(cam); } catch (e) { if (!this._e2) { this._e2 = 1; console.warn('treelod', e); } } }
    // 숨겨진 큰 묶음은 위치 계산 생략 (보이게 되면 그 프레임에 다시 계산)
    const ch = scene.children; for (let i = 0; i < ch.length; i++) { const c = ch[i]; if (c.matrixWorldAutoUpdate !== c.visible) c.matrixWorldAutoUpdate = c.visible; }
  },
  after() { VLOD.after(); THIN.after(); },
  hook() {
    if (typeof PERF === 'undefined' || PERF._p2) return; PERF._p2 = true;
    const b0 = PERF.before, a0 = PERF.after;
    PERF.before = function (cam) { b0.call(PERF, cam); if (PERF.on && G.started) PERF2.before(cam); };
    PERF.after = function () { try { PERF2.after(); } finally { a0.call(PERF); } };
  },
};
PERF2.hook();
if (typeof PERF !== 'undefined' && PERF.D) { const D = PERF.D; [110, 170, 260, 380].forEach((v, i) => { if (D[i]) D[i][2] = Math.min(D[i][2], v); }); } // 작은 장식(반지름 3m 미만)은 이 거리 밖에서 생략
setInterval(() => { try { VLOD.idle(); } catch (e) { } }, IS_TOUCH ? 260 : 150);
// 운전자 캐릭터는 처음 가까이 올 때 만들어져서 운전 중에 끊겼다 → 쉬는 시간에 가까운 차부터 미리 만들어 둔다
const PREDRV = {
  pick() { if (!G.started || typeof camera === 'undefined') return null; const cp = camera.position; let best = null, bd = 400 * 400; for (const v of vehicles.values()) { const c = v.npcDriver; if (!c || !c._scPend || !v.mesh) continue; const d = (v.x - cp.x) ** 2 + (v.z - cp.z) ** 2; if (d < bd) { bd = d; best = c; } } return best; },
  run(dl) { const c = PREDRV.pick(); if (c && (!dl || dl.didTimeout || dl.timeRemaining() > 6)) { try { c.setOutfit(c._scPend); } catch (e) { } } },
};
setInterval(() => { if (window.requestIdleCallback) requestIdleCallback(PREDRV.run, { timeout: 1500 }); else PREDRV.run(); }, IS_TOUCH ? 500 : 300);

// ---------- 성능 자동 조절 ----------
const AUTOQ = {
  iv: [], last: 0, bad: 0, cool: 0, t0: 0, prev: null, flat: 0, lock: false,
  loop(t) { requestAnimationFrame(AUTOQ.loop); const A = AUTOQ; if (A.last) { const d = t - A.last; if (d > 0 && d < 1000) { A.iv.push(d); if (A.iv.length > 240) A.iv.shift(); } } A.last = t; },
  ok() { return typeof QOL === 'undefined' || !QOL.o || QOL.o.autoQ !== false; },
  check() {
    const A = this, now = performance.now(); const iv = A.iv.splice(0); if (!G.started || document.hidden || !A.ok() || A.lock) { A.bad = 0; return; }
    if (!A.t0) A.t0 = now; if (now - A.t0 < 15000 || iv.length < 20) return; // 시작 직후(캐릭터·지도 준비 중)는 판단하지 않음
    try { if (winOpen() || (typeof CINE !== 'undefined' && CINE.on) || INTERIOR.cur) { A.bad = 0; return; } } catch (e) { }
    iv.sort((a, b) => a - b); const med = iv[iv.length >> 1], fps = 1000 / med;
    if (A.prev && now - A.prev.t < 9000 && now - A.prev.t > 3500) { // 바로 전 단계가 효과가 없으면(화면 주사율 고정 등) 더 낮추지 않는다
      if (fps < A.prev.fps * 1.08) { if (++A.flat >= 2) { A.lock = true; return; } } else A.flat = 0; A.prev = null;
    }
    // 아주 보수적으로: 30fps 아래가 10초 넘게(5번 연속) 이어질 때만 한 칸씩
    if (fps < 30) A.bad++; else A.bad = 0;
    if (A.bad >= 5 && now > A.cool) { A.bad = 0; A.cool = now + 20000; A.prev = { t: now, fps }; A.step(); }
  },
  step() {
    // 1) 해상도는 최대 15%까지만 (0.925 → 0.85), 조용히
    if (PR_SCALE > 0.86) { PR_SCALE = Math.max(0.85, Math.round((PR_SCALE - 0.075) * 1000) / 1000); try { localStorage.setItem('sbc3d_prs', PR_SCALE); } catch (e) { } try { applyQualityLive(); } catch (e) { } return; }
    // 2) 그래픽 단계는 최고 → 높음 한 번만 (높음 아래로는 절대 자동으로 내리지 않음), 알림 띄움
    if (G.quality < 3) { this.lock = true; return; }
    G.quality = 2; this.lock = true; try { localStorage.setItem('sbc3d_q', G.quality); } catch (e) { }
    try { applyQualityLive(); } catch (e) { } this.shadow();
    toast('화면이 많이 버벅여서 그래픽을 최고 → 높음으로 바꿨다 (설정 > 그래픽 품질에서 되돌리기)', 5000);
  },
  shadow() { // 그림자 지도 크기도 단계에 맞춘다
    try { const q = Q(), s = ENV.sun; if (!s || !q.shadow || !s.castShadow) return; if (s.shadow.mapSize.x !== q.shadow) { s.shadow.mapSize.set(q.shadow, q.shadow); if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; } const R = q.shadow >= 4096 ? 120 : q.shadow >= 2048 ? 95 : 70; ENV.shadowR = R; Object.assign(s.shadow.camera, { left: -R, right: R, top: R, bottom: -R }); s.shadow.camera.updateProjectionMatrix(); } } catch (e) { }
  },
};
if (typeof QOL !== 'undefined') QOL._done = true; // 예전 자동 조절(22fps 기준, 한 번만)은 끄고 이걸로 대신
requestAnimationFrame(AUTOQ.loop); setInterval(() => AUTOQ.check(), 2000);

// ---------- 미리 컴파일 (처음 나타날 때 멈칫 방지) ----------
const PREWARM = {
  done: false, keep: [],
  run() {
    if (this.done || !G.started || typeof renderer === 'undefined') return; this.done = true;
    const t0 = performance.now(), tmp = new THREE.Scene(), g = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1), M = (m) => { this.keep.push(m); const o = new THREE.Mesh(box, m); g.add(o); return o; };
    const tex = (typeof EVT !== 'undefined' && EVT._m && EVT._m.glowTex) || (() => { const c = document.createElement('canvas'); c.width = c.height = 4; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    M(new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.95, metalness: 0.2, emissive: 0xff5a10, emissiveIntensity: 1.6, flatShading: true }));
    M(new THREE.MeshStandardMaterial({ color: 0x5a6672, roughness: 0.45, metalness: 0.55 }));
    M(new THREE.MeshBasicMaterial({ color: 0x1a120c, transparent: true, opacity: 0.8, depthWrite: false }));
    M(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, map: tex }));
    M(new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, roughness: 0.3 }));
    const jets = []; try { if (typeof ADF !== 'undefined' && ADF.mesh) { ADF.mesh(); for (const j of ADF.jets || []) { const m = j.m || j.mesh || j; if (m && m.isObject3D) jets.push([m, m.visible]); } } } catch (e) { }
    // 작은 임시 장면만 컴파일한다 (조명·환경은 본 장면 것을 그대로 → 같은 셰이더). 가능하면 비동기(병렬 컴파일)
    tmp.add(g); for (const [m] of jets) { m.visible = true; tmp.add(m); }
    const back = () => { for (const [m, v] of jets) { m.visible = v; scene.add(m); } this.ms = Math.round(performance.now() - t0); };
    try { if (renderer.compileAsync) renderer.compileAsync(tmp, camera, scene).then(back, back); else { renderer.compile(tmp, camera, scene); back(); } } catch (e) { back(); }
  },
};
setTimeout(function pw() { if (!G.started) return setTimeout(pw, 3000); const go = () => PREWARM.run(); if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else go(); }, 20000);

if (window.__SBC) Object.assign(window.__SBC, { CROWD2, VLOD, PERF2, AUTOQ, PREWARM, TERRAIN_CHUNKS, effPR, applyQualityLive, get PR_SCALE() { return PR_SCALE; } });
