// @v 2026102501
// ================= 시내버스(실제로 달리는 버스) · 지하철(열차 객차 탑승) · 학교 정규 수업 =================
// 버스: 정류장을 잇는 순환 노선을 3대가 돈다. 위치는 방장과 같은 게임 시각(G.time)으로 계산 → 모두 같은 자리에 보인다.
//       정류장에 서 있는 버스 옆에서 E: 타기(요금은 기존 교통카드/현금 결제) · 정류장에 설 때 E: 내리기
// 지하철: 표를 사면 열차 객차 안에 타고 가며, 터널 불빛이 지나간다. 도착하면 목적지 역 출구로 나온다.
// 학교: 교무실에서 정규 수업(무료 · 25초) — 경험치 + 학업 점수(3번마다 지식 +1) · 8분에 한 번 · 하루 4번 · 돈은 주지 않는다
const BUS2 = {
  ready: false, L: null, T: 0, segs: [], buses: [], ride: null, _bT: 0, N: 3, SP: 11, DW: 9,
  init() {
    if (this.ready || !MOVE.stops || MOVE.stops.length < 4 || typeof ROUTE === 'undefined') return; this.ready = true;
    const C0 = { x: 760, z: 0 }; let S = MOVE.stops.slice().sort((a, b) => Math.hypot(a.x - C0.x, a.z - C0.z) - Math.hypot(b.x - C0.x, b.z - C0.z)).slice(0, 6);
    const cx = S.reduce((s, q) => s + q.x, 0) / S.length, cz = S.reduce((s, q) => s + q.z, 0) / S.length; S.sort((a, b) => Math.atan2(a.z - cz, a.x - cx) - Math.atan2(b.z - cz, b.x - cx));
    const segs = []; let t = 0;
    for (let i = 0; i < S.length; i++) {
      const a = S[i], b = S[(i + 1) % S.length]; let P = null; try { P = ROUTE.plan(a.x, a.z, b.x, b.z); } catch (e) { P = null; }
      if (!P || !P.pts || P.pts.length < 2 || P.len > 3000) { this.ready = false; this.L = null; this._fail = (this._fail || 0) + 1; if (this._fail > 3) this.ready = true; return; }
      segs.push({ k: 'dw', st: a, t0: t, d: this.DW, at: P.pts[0] }); t += this.DW;
      segs.push({ k: 'dr', P, t0: t, d: P.len / this.SP, from: a, to: b }); t += P.len / this.SP;
    }
    this.segs = segs; this.T = t; this.L = S;
    const g = this.geo(); for (let k = 0; k < this.N; k++) { const m = new THREE.Mesh(g, MAT.plain); m.castShadow = G.quality >= 2; m.receiveShadow = false; m.visible = false; scene.add(m); this.buses.push({ m, x: 0, z: 0, yaw: 0, seg: null }); }
  },
  geo() {
    const mb = new MB(); const L = 11, W = 2.5; const B = (x, y, z, w, h, d, c) => mb.box(x, y, z, w, h, d, C(c));
    B(0, 0.45, 0, W, 1.15, L, 0x2a8a4a); B(0, 1.6, 0, W - 0.02, 1.15, L - 0.1, 0x1a2430); B(0, 2.75, 0, W, 0.35, L, 0xf2f4f2); B(0, 3.1, 0, W - 0.4, 0.18, L - 2, 0xd8dcd8); // 몸체 · 창문 띠 · 지붕 · 냉방기
    for (let z = -4.4; z <= 4.4; z += 1.47) B(0, 1.6, z, W + 0.02, 1.15, 0.08, 0x2a8a4a); // 창틀 기둥
    B(0, 0.45, L / 2, W - 0.1, 2.6, 0.06, 0x1a2430); B(0, 2.3, L / 2 + 0.04, 1.6, 0.36, 0.04, 0xffb020); // 앞유리 · 행선지 표시
    B(W / 2 + 0.02, 0.45, 2.6, 0.04, 2.2, 1.1, 0x10161e); B(W / 2 + 0.02, 0.45, -1.4, 0.04, 2.2, 1.1, 0x10161e); // 출입문 (오른쪽)
    B(0, 0.2, 0, W + 0.04, 0.3, L + 0.04, 0x1e1e22); // 범퍼 띠
    for (const z of [3.3, -3.0]) for (const s of [-1, 1]) B(s * (W / 2 - 0.1), 0, z, 0.32, 0.95, 0.95, 0x111111); // 바퀴
    for (const s of [-1, 1]) { B(s * 0.85, 0.75, L / 2 + 0.05, 0.4, 0.22, 0.04, 0xfff4d0); B(s * 0.9, 0.9, -L / 2 - 0.05, 0.3, 0.3, 0.04, 0xc81a1a); }
    return mb.geo();
  },
  clock() { return (G.time || 0) * 60; },
  state(k, out) {
    const T = this.T; let t = ((this.clock() + k * T / this.N) % T + T) % T; let s = this.segs[0];
    for (const q of this.segs) if (t >= q.t0 && t < q.t0 + q.d) { s = q; break; }
    if (s.k === 'dw') { const nx = this.segs[(this.segs.indexOf(s) + 1) % this.segs.length]; const p0 = nx.P.pts[0], p1 = nx.P.pts[Math.min(2, nx.P.pts.length - 1)]; out.x = p0.x; out.z = p0.z; out.yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z); out.dw = s.st; out.left = s.t0 + s.d - t; }
    else { const u = (t - s.t0) * this.SP; const p = ROUTE.pointAt(s.P, u), q = ROUTE.pointAt(s.P, Math.min(s.P.len, u + 3)); out.x = p.x; out.z = p.z; if (Math.hypot(q.x - p.x, q.z - p.z) > 0.2) out.yaw = Math.atan2(q.x - p.x, q.z - p.z); out.dw = null; out.next = s.to; out.left = s.t0 + s.d - t; }
    return out;
  },
  // 이 정류장에 다음 버스가 설 때까지 남은 초
  eta(st) { let best = 1e9; const T = this.T; const sg = this.segs.find(q => q.k === 'dw' && q.st === st); if (!sg) return null; for (let k = 0; k < this.N; k++) { const t = ((this.clock() + k * T / this.N) % T + T) % T; let d = sg.t0 - t; if (d < -sg.d) d += T; best = Math.min(best, Math.max(0, d)); } return best; },
  tick(dt) {
    if (!this.ready) { if ((this._iT = (this._iT || 0) - dt) <= 0) { this._iT = 2; this.init(); } return; }
    if (!this.L) return;
    const cam = camera.position; const vv = ([240, 340, 460, 520][G.quality] || 520);
    this.buses.forEach((b, k) => {
      const yaw0 = b.yaw; this.state(k, b); if (b.yaw === undefined || !Number.isFinite(b.yaw)) b.yaw = yaw0 || 0;
      b.vy = dampAng(b.vy ?? b.yaw, b.yaw, 6, dt);
      const vis = Math.hypot(b.x - cam.x, b.z - cam.z) < vv && !INTERIOR.cur && !SUB2.on; b.m.visible = vis;
      if (vis || (this.ride && this.ride.k === k)) { b.y = groundHeight(b.x, b.z); b.m.position.set(b.x, b.y, b.z); b.m.rotation.y = b.vy; }
    });
    const R = this.ride;
    if (R) {
      const b = this.buses[R.k];
      if (ME.dead || ME.jail || ME.vehicle || INTERIOR.cur) { this.off(null, '버스에서 내렸다'); return; }
      const sy = Math.sin(b.vy), cy = Math.cos(b.vy); ME.x = b.x + cy * 0.4 + sy * 1.5; ME.z = b.z - sy * 0.4 + cy * 1.5; ME.y = (b.y ?? groundHeight(b.x, b.z)) + 0.35; ME.vx = ME.vz = ME.vy = 0; INP.mx = INP.mz = 0;
      if (ME.char) ME.char.root.visible = false;
      if (b.dw && b.dw !== R.from && b.dw !== R.last) { R.last = b.dw; toast(`${b.dw.n} 정류장 — E: 내리기`, 2600); sfx('ui'); }
      if (!b.dw) R.from = null;
    }
    if ((this._bT -= dt) <= 0) { this._bT = 0.3; this.hud(); }
  },
  near(maxD) { const a = ME; let best = null, bd = maxD; this.buses.forEach((b, k) => { if (!b.dw) return; const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < bd) { bd = d; best = { k, b, d }; } }); return best; },
  board(k) {
    if (this.ride || ME.vehicle || MOVE.ride) return; const b = this.buses[k]; if (!b || !b.dw) { toast('버스가 막 떠났다'); return; }
    const f = MOVE.fare(1250); if (f > 0 && !CARD.pay(f)) { toast('요금이 모자라다 (현금+카드)'); sfx('error'); return; }
    if (MOVE.tcard) MOVE.xfer = f === 0 ? -999 : LIFE2.pt;
    this.ride = { k, from: b.dw, last: b.dw, t: 0 }; CAM.pitch = Math.max(CAM.pitch, 0.38); sfx('door'); /* 버스 지붕 너머로 거리가 보이게 */ toast(`시내버스 탑승${f ? ' · ' + fmtMoney(f) : ' · 환승 무료'} — 정류장에 설 때 E로 내린다`, 3200); try { LIFE2.ev('transit'); } catch (e) { }
  },
  off(st, msg) {
    const R = this.ride; if (!R) return; this.ride = null; const b = this.buses[R.k];
    const p = st || b.dw || null; if (p) { ME.x = p.x + 0.8; ME.z = p.z + 0.8; } else { const sy = Math.sin(b.vy), cy = Math.cos(b.vy); ME.x = b.x + cy * 2.8; ME.z = b.z - sy * 2.8; }
    const r = resolveCircle(ME.x, ME.z, 0.35, ME.y, 1.8); ME.x = r.x; ME.z = r.z; ME.y = groundHeight(ME.x, ME.z) + 0.05; ME.vx = ME.vz = ME.vy = 0; ME.fallTop = null;
    if (ME.char) ME.char.root.visible = true; sfx('door'); toast(msg || (p ? `${p.n} 정류장에서 내렸다` : '버스에서 내렸다'), 2600);
  },
  interact(cand) {
    if (!this.L || ME.dead || ME.jail) return;
    if (this.ride) { const b = this.buses[this.ride.k]; if (b.dw) cand(0.1, { label: `${b.dw.n} 정류장에서 내리기`, key: 'E', fn: () => this.off(b.dw) }); return; }
    if (ME.vehicle || INTERIOR.cur || MOVE.ride) return;
    const n = this.near(9); if (n) cand(n.d - 1, { label: `시내버스 타기 (${MOVE.fare(1250) ? fmtMoney(MOVE.fare(1250)) : '환승 무료'}) · ${Math.ceil(n.b.left)}초 뒤 출발`, key: 'E', fn: () => this.board(n.k) });
  },
  hud() {
    let el = document.getElementById('busBan'); if (!el) { el = document.createElement('div'); el.id = 'busBan'; document.body.appendChild(el); }
    let t = '';
    if (this.ride) { const b = this.buses[this.ride.k]; t = b.dw ? `<b>시내버스</b> ${escHtml(b.dw.n)} 정류장 정차 중 · E: 내리기 · ${Math.ceil(b.left)}초 뒤 출발` : `<b>시내버스</b> 다음 정류장: ${escHtml(b.next ? b.next.n : '')} · ${Math.ceil(b.left)}초`; }
    else if (!ME.vehicle && !INTERIOR.cur && this.L) { for (const s of this.L) if (Math.hypot(s.x - ME.x, s.z - ME.z) < 7) { const e = this.eta(s); if (e !== null) t = e < 1 ? `<b>시내버스</b> ${escHtml(s.n)} — 버스가 서 있다 · 가까이 가서 E` : `<b>시내버스</b> ${escHtml(s.n)} — 다음 버스 ${Math.ceil(e)}초 뒤 도착`; break; } }
    if (!t) { if (el.classList.contains('on')) el.classList.remove('on'); return; }
    if (el._t !== t) { el._t = t; el.innerHTML = `<i></i>${t}`; } if (!el.classList.contains('on')) el.classList.add('on');
  },
};

// ---------- 지하철: 객차 안에 타고 이동 ----------
const SUB2 = {
  O: { x: 5400, y: 60, z: -3500 }, on: false, set: null, lights: null, cols: [], r: null, _said: 0, _dist: 0,
  build() {
    if (this.set) { this.set.visible = true; return; }
    const O = this.O, mb = new MB(), gl = new MB(); const B = (x, y, z, w, h, d, c) => mb.box(O.x + x, O.y + y, O.z + z, w, h, d, C(c));
    const L = 18, W = 3.1, H = 2.5;
    B(0, -0.15, 0, L, 0.15, W, 0x8a8e96); B(0, 0, 0, L - 0.4, 0.01, 0.6, 0xc8b060); // 바닥 · 안전선
    B(0, H, 0, L, 0.12, W, 0xe8ecef); // 천장
    for (const s of [-1, 1]) {
      B(0, 0, s * W / 2, L, 0.85, 0.06, 0xd8dde2); B(0, 2.0, s * W / 2, L, 0.5, 0.06, 0xd8dde2); // 창 아래·위 벽
      for (let x = -L / 2; x <= L / 2; x += 3) B(x, 0.85, s * W / 2, 0.22, 1.15, 0.07, 0xc0c6cc); // 창 기둥
      B(0, 0.85, s * (W / 2 + 0.02), L, 1.15, 0.01, 0x0a0c10); // 어두운 터널 창
      B(0, 0, s * (W / 2 - 0.35), L - 3, 0.45, 0.6, 0x3a6ad0); B(0, 0.45, s * (W / 2 - 0.08), L - 3, 0.5, 0.1, 0x3a6ad0); // 긴 의자
      for (let x = -6; x <= 6; x += 4) B(x, 2.15, s * 0.7, 0.04, 0.04, 0.04, 0x999999);
      B(0, 2.1, s * 0.7, L - 1, 0.04, 0.04, 0xb8bcc2); // 손잡이 봉
    }
    for (let x = -6; x <= 6; x += 3) B(x, 0, 0, 0.06, H, 0.06, 0xc8ccd2); // 세로 봉
    B(-L / 2, 0, 0, 0.1, H, W, 0xd0d4d8); B(L / 2, 0, 0, 0.1, H, W, 0xd0d4d8); B(L / 2 - 0.06, 0.2, 0, 0.02, 1.9, 1.2, 0x2a3038); // 앞뒤 벽 · 연결문
    B(0, 2.12, -W / 2 + 0.07, 3.2, 0.3, 0.02, 0x101418); // 노선도 판
    for (let x = -7.5; x <= 7.5; x += 2.5) gl.box(O.x + x, O.y + H - 0.04, O.z, 1.8, 0.05, 0.35, C(0xf4fbff)); // 형광등
    const g = new THREE.Group(); g.add(new THREE.Mesh(mb.geo(), MAT.plain), new THREE.Mesh(gl.geo(), MAT.glow));
    // 노선 안내 (LED 글씨)
    this.sign = canvasTex(512, 48, (x) => { x.fillStyle = '#0a0d12'; x.fillRect(0, 0, 512, 48); }, { repeat: false });
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.29), new THREE.MeshBasicMaterial({ map: this.sign })); sp.position.set(O.x, O.y + 2.27, O.z - W / 2 + 0.09); g.add(sp); this.signM = sp;
    // 창밖 터널 불빛 (흘러간다)
    const lg = new THREE.BoxGeometry(0.9, 0.12, 0.05); const lm = new THREE.MeshBasicMaterial({ color: 0xffd9a0 }); const n = 16; const im = new THREE.InstancedMesh(lg, lm, n); im.frustumCulled = false; g.add(im); this.lights = im;
    scene.add(g); this.set = g;
  },
  drawSign(txt) { const t = this.sign; if (!t || !t.image) return; const x = t.image.getContext('2d'); x.fillStyle = '#0a0d12'; x.fillRect(0, 0, 512, 48); x.fillStyle = '#ff9a2a'; x.font = '900 26px "Noto Sans KR",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 256, 25); t.needsUpdate = true; },
  start(r) {
    this.build(); this.on = true; this.r = r; this._said = 0; this._dist = 0; const O = this.O;
    ME.x = O.x - 1.5; ME.z = O.z + 0.3; ME.y = O.y + 0.02; ME.vx = ME.vz = ME.vy = 0; ME.fallTop = null; r.x = ME.x; r.z = ME.z; CAM.yaw = Math.PI / 2; CAM.pitch = 0.1;
    for (const [x0, z0, x1, z1] of [[-9.2, -1.75, 9.2, -1.5], [-9.2, 1.5, 9.2, 1.75], [-9.3, -1.75, -9.0, 1.75], [9.0, -1.75, 9.3, 1.75]]) this.cols.push(addCollider(O.x + x0, O.z + z0, O.x + x1, O.z + z1, O.y + 2.6, 'bld', null, O.y - 1));
    if (INTERIOR.light && !INTERIOR.cur) { INTERIOR.light.position.set(O.x, O.y + 2.3, O.z); INTERIOR.light.intensity = 30; INTERIOR.light.distance = 22; }
    this.drawSign(`이번 열차는 ${r.to.n}행 열차입니다`); toast(`지하철 탑승 — ${r.to.n}행`, 2600); sfx('door');
  },
  stop() {
    this.on = false; this.r = null; for (const c of this.cols) if (c) removeCollider(c); this.cols = []; if (this.set) this.set.visible = false;
    if (!INTERIOR.cur && INTERIOR.light) INTERIOR.light.intensity = 0;
  },
  tick(dt) {
    if (!this.on) return; const r = MOVE.ride;
    if (!r || r !== this.r) { this.stop(); return; }
    const O = this.O; if (Math.abs(ME.x - O.x) > 9 || Math.abs(ME.z - O.z) > 1.4 || Math.abs(ME.y - O.y) > 2) { ME.x = clamp(ME.x, O.x - 8.6, O.x + 8.6); ME.z = clamp(ME.z, O.z - 1.1, O.z + 1.1); ME.y = O.y + 0.02; ME.vy = 0; }
    r.x = ME.x; r.z = ME.z; if (ENV.rain) ENV.rain.visible = false;
    // 속도: 출발 가속 → 달림 → 감속
    const k = r.t / r.dur, v = k < 0.15 ? k / 0.15 : k > 0.8 ? Math.max(0.05, (1 - k) / 0.2) : 1; this._dist += v * 30 * dt;
    const m4 = new THREE.Matrix4(); for (let i = 0; i < 16; i++) { const side = i % 2 ? 1 : -1; let x = ((i >> 1) * 6 - this._dist) % 48; if (x < -24) x += 48; m4.makeTranslation(O.x + x, O.y + 1.35 + (i % 4 < 2 ? 0 : 0.5), O.z + side * 2.4); this.lights.setMatrixAt(i, m4); } this.lights.instanceMatrix.needsUpdate = true;
    if (v > 0.6 && Math.random() < dt * 2) CAM.shake = Math.max(CAM.shake || 0, 0.08);
    if (!this._said && r.dur - r.t < 4) { this._said = 1; this.drawSign(`이번 역은 ${r.to.n}입니다`); toast(`이번 역은 ${r.to.n}입니다. 내리실 문은 오른쪽입니다`, 3200); sfx('ui'); }
  },
};
// 지하철 표를 사면 객차 장면으로 (요금 결제·도착 처리는 기존 MOVE가 그대로 한다)
{
  const _bd0 = MOVE.board.bind(MOVE);
  MOVE.board = function (kind, to, dur, base) { const had = this.ride; _bd0(kind, to, dur, base); if (!had && this.ride && kind === '지하철' && !SUB2.on) { try { SUB2.start(this.ride); } catch (e) { console.warn('sub2', e); SUB2.stop(); } } };
}
// 객차 안 바닥 · 위치 (지도·NPC에는 출발역에 있는 것으로)
{
  const _fa0 = floorAt; floorAt = function (x, z, y) { const g = _fa0(x, z, y); if (SUB2.on && Math.abs(x - SUB2.O.x) < 10 && Math.abs(z - SUB2.O.z) < 2) return Math.max(g, SUB2.O.y); return g; };
  const _an0 = anchorOf; anchorOf = function (o) { if (o === ME && SUB2.on && SUB2.r) { const p = SUB2.r.to; return { x: p.x, y: groundHeight(p.x, p.z), z: p.z }; } return _an0(o); };
}

// ---------- 지하철역 입구 (계단 지붕 · 표지 기둥) ----------
const STN2 = {
  done: false,
  build() {
    if (this.done || !MOVE.subs || !MOVE.subs.length) return; this.done = true; const mb = new MB(), gl = new MB();
    for (const s of MOVE.subs) {
      const y = groundHeight(s.x, s.z); if (!Number.isFinite(y)) continue; const x = s.x + 3.4, z = s.z;
      mb.box(x, y - 0.02, z, 2.8, 0.06, 4.2, C(0x2a2e36)); // 입구 바닥
      for (let i = 0; i < 6; i++) mb.box(x, y - 0.05 - i * 0.02, z - 1.6 + i * 0.6, 2.4, 0.05, 0.5, C(i % 2 ? 0x3a3f48 : 0x4a505a)); // 내려가는 계단 (어둡게)
      for (const sx of [-1, 1]) { mb.box(x + sx * 1.35, y, z, 0.1, 1.0, 4.2, C(0x9aa2ac)); mb.box(x + sx * 1.35, y + 1.0, z, 0.14, 0.06, 4.3, C(0xd8dde2)); } // 난간
      mb.box(x, y + 2.5, z, 3.2, 0.12, 4.6, C(0x6a3ad0)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.box(x + sx * 1.5, y, z + sz * 2.2, 0.1, 2.5, 0.1, C(0x8a8e96)); // 유리 지붕 틀
      mb.box(x + 1.8, y, z - 2.6, 0.3, 3.4, 0.3, C(0x2a2e36)); gl.box(x + 1.8, y + 3.4, z - 2.6, 0.7, 0.7, 0.7, C(0x7a5aff)); // 표지 기둥 (보라 불빛)
    }
    const g = new THREE.Group(); g.add(new THREE.Mesh(mb.geo(), MAT.plain), new THREE.Mesh(gl.geo(), MAT.glow)); g.children[0].receiveShadow = true; scene.add(g); this.g = g;
    for (const s of MOVE.subs) { try { const sp = textSprite(`지하철 ${s.n}`, '#ffffff', 'rgba(70,40,170,.85)', 40); const y = groundHeight(s.x, s.z); sp.position.set(s.x + 5.2, y + 4.4, s.z - 2.6); sp.scale.multiplyScalar(0.55); scene.add(sp); } catch (e) { } }
  },
};

// ---------- 학교 정규 수업 ----------
const SCHOOL2 = LIFE2.reg({
  key: 'school2', last: 0, day: '', n: 0, pts: 0,
  load(v) { v = v || {}; const N = LIFE2.num; this.last = N(v.last, 0, 9e15); this.day = String(v.day || ''); this.n = N(v.n, 0, 10); this.pts = N(v.pts, 0, 99); },
  save() { return { last: this.last, day: this.day, n: this.n, pts: this.pts }; },
  left() { return Math.max(0, Math.ceil((this.last + 8 * 60000 - Date.now()) / 1000)); },
  can() { if (this.day !== LIFE2.today()) { this.day = LIFE2.today(); this.n = 0; } if (this.n >= 4) return '오늘 수업은 다 들었다 (하루 4번)'; const l = this.left(); if (l > 0) return `다음 수업까지 ${Math.floor(l / 60)}분 ${l % 60}초`; return ''; },
  attend() {
    const why = this.can(); if (why) { toast(why); sfx('error'); return; }
    JOBS.channel(25, '정규 수업 듣는 중', () => {
      const why2 = this.can(); if (why2) return; this.last = Date.now(); this.n++; this.pts++;
      try { GOALS.gainXp(50); } catch (e) { }
      let up = ''; if (this.pts >= 3 && ME.skills && ME.skills.study < 5) { this.pts = 0; ME.skills.study++; up = ` · 지식 레벨 ${ME.skills.study}`; }
      announce('수업 끝', `경험치 +50 · 학업 점수 ${this.pts}/3${up}`); sfx('levelup'); try { HEALTH.relax && HEALTH.relax(4, '수업'); } catch (e) { } saveGame();
    });
  },
  tick(dt) {
    try { BUS2.tick(dt); } catch (e) { if (!BUS2._e) { BUS2._e = 1; console.warn('bus2', e); } }
    try { SUB2.tick(dt); } catch (e) { if (!SUB2._e) { SUB2._e = 1; console.warn('sub2', e); } }
    if (!STN2.done && (this._sT = (this._sT || 0) - dt) <= 0) { this._sT = 2; try { STN2.build(); } catch (e) { STN2.done = true; console.warn('stn2', e); } }
  },
  interact(cand) { BUS2.interact(cand); },
});
LIFE2.menu(/학교$/, items => { const why = SCHOOL2.can(); return [{ ic: '', t: '정규 수업 듣기 (무료 · 25초)', p: '', d: why || `경험치 +50 · 학업 점수 ${SCHOOL2.pts}/3 (3점마다 지식 +1) · 8분에 한 번 · 하루 4번`, dis: !!why, disMsg: why, fn: () => setTimeout(() => SCHOOL2.attend(), 30) }].concat(items); });
{
  const st = document.createElement('style'); st.textContent = `
#busBan{display:none;align-items:center;gap:8px;padding:6px 14px;border-radius:12px;background:linear-gradient(180deg,rgba(14,40,26,.9),rgba(8,26,16,.88));border:1px solid rgba(90,220,140,.4);color:#e2ffe9;font:700 13px 'Noto Sans KR',sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.35);pointer-events:none;white-space:nowrap;max-width:min(560px,92vw);overflow:hidden;text-overflow:ellipsis}
#busBan.on{display:flex}#busBan i{flex:0 0 9px;height:9px;border-radius:50%;background:#3ad46a;box-shadow:0 0 10px #3ad46a}#busBan b{color:#fff;font-weight:900}
#topStack>#busBan,#midTop>#busBan{order:4}
body.touch #busBan{font-size:11.5px;padding:5px 10px}`;
  document.head.appendChild(st);
  if (typeof LAYOUT !== 'undefined' && !LAYOUT.ids.includes('busBan')) LAYOUT.ids.splice(4, 0, 'busBan');
}
if (window.__SBC) Object.assign(window.__SBC, { BUS2, SUB2, STN2, SCHOOL2, MOVE, ROUTE, CAM, INP });
