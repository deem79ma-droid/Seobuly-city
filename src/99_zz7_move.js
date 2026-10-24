// @v 2026102402
// ================= 2차 I. 교통 (79~92) =================
// 시내버스 · 정류장 · 지하철 · 교통카드 · 벌점/면허 정지 · 견인 · 주유 할인 카드 · 내 차 위치 · 자동차 보험 · 운전면허 · 졸음운전 · 길안내 음성 · 교통 정보 · 도색
const BUS_D = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 17, 20];
const SUB_D = [[4, '서불리역'], [1, '광장역'], [9, '지올르역']];
const LIC_Q = [
  ['신호등이 노란불로 바뀌었다. 정지선 앞이라면?', ['멈춘다', '속도를 높여 지나간다', '경적을 울린다'], 0],
  ['시내 일반도로의 제한속도는 보통?', ['시속 50km', '시속 100km', '제한이 없다'], 0],
  ['술을 한 잔만 마셨다. 운전은?', ['하면 안 된다', '조금은 괜찮다', '밤에는 괜찮다'], 0],
  ['횡단보도에 사람이 건너고 있다면?', ['멈춰서 다 건널 때까지 기다린다', '경적을 울리고 지나간다', '속도를 올려 먼저 지나간다'], 0],
  ['구급차가 사이렌을 울리며 뒤에서 온다면?', ['길 가장자리로 비켜 준다', '같이 빨리 달린다', '앞을 막는다'], 0],
  ['길이 막힐 때 인도로 달려도 될까?', ['안 된다', '막히면 괜찮다', '밤에는 괜찮다'], 0],
  ['운전 중 너무 졸리다면?', ['안전한 곳에 세우고 쉰다', '창문을 열고 계속 달린다', '빨리 가려고 속도를 높인다'], 0],
  ['앞차와의 거리는?', ['충분히 띄운다', '바짝 붙는다', '상관없다'], 0],
];
const PAINT = [['#d8d8dc', '펄 화이트'], ['#1a1a1e', '미드나잇 블랙'], ['#b8202a', '레이싱 레드'], ['#1a4ab0', '딥 블루'], ['#2a7a4a', '브리티시 그린'], ['#e8b020', '선샤인 옐로'], ['#8a8e96', '건메탈'], ['#e86a1a', '오렌지']];
const MOVE = LIFE2.reg({
  key: 'move', stops: [], subs: [], lic: false, susp: 0, pts: 0, test: null, tcard: false, xfer: -999, fuelCard: false, carIns: null, myCar: null, ride: null, _t: 0, _nav: null, _navT: 0, _sleepT: 0, _nolicT: 0, mesh: null, voice: false, _said: '',
  load(v, sv) {
    const had = !!v || !!(sv && sv.money !== undefined); v = v || {}; const N = LIFE2.num;
    // 예전부터 하던 사람(2차 이전 저장)은 운전면허를 가진 것으로 본다
    this.lic = v.lic !== undefined ? !!v.lic : !!(sv && (sv.money !== undefined) && (sv.w1 || (sv.career && Object.keys(sv.career.exp || {}).length)));
    this.susp = N(v.susp, 0, 1200); this.pts = N(v.pts, 0, 200); this.tcard = !!v.tcard; this.fuelCard = !!v.fuelCard; this.voice = !!v.voice;
    this.carIns = v.carIns && typeof v.carIns === 'object' ? { wait: N(v.carIns.wait, 0, 180), t: N(v.carIns.t, 0, 600, 600) } : null;
    this.myCar = v.myCar && Number.isFinite(+v.myCar.x) ? { x: +v.myCar.x, z: +v.myCar.z, n: String(v.myCar.n || '내 차').slice(0, 20) } : null;
    this.warned = !!v.warned; this.guided = !!v.guided;
    // 웨이브3 이전 저장(guided 기록 없음): 무면허 안내는 다시 띄우지 않고, 이미 벌점·정지·범칙금 기록이 있으면 경고도 받은 것으로 친다
    if (v.guided === undefined && had) { this.guided = true; if (this.pts > 0 || this.susp > 0 || ((ME.stats && ME.stats.fines) | 0) > 0 || v.lic) this.warned = true; }
    this.test = null; this.ride = null;
  },
  save() { return { lic: this.lic, susp: Math.round(this.susp), pts: Math.round(this.pts), tcard: this.tcard, fuelCard: this.fuelCard, voice: this.voice, carIns: this.carIns ? { wait: Math.round(this.carIns.wait), t: Math.round(this.carIns.t) } : null, myCar: this.myCar, warned: this.warned, guided: this.guided }; },
  // ---------- 정류장 · 역 만들기 (모형 하나로 묶음) ----------
  build() {
    if (this.mesh) return; const mb = new MB();
    for (const id of BUS_D) { const d = DISTRICTS.find(q => q.id === id); if (!d) continue; const n = ROUTE.nearestOnRoad(d.cx + 30, d.cz + 30); if (!n) continue; const E = EDGES[n.e]; const off = E.w / 2 + 1.6; const x = n.x + (E.axis === 'x' ? 0 : off), z = n.z + (E.axis === 'x' ? off : 0); const y = groundHeight(x, z); if (!Number.isFinite(y)) continue;
      mb.box(x, y, z, 0.12, 2.6, 0.12, C(0x8a929c)); mb.box(x, y + 2.25, z, 0.7, 0.55, 0.08, C(0x1a6ad0)); mb.box(x, y + 2.3, z + 0.05, 0.5, 0.18, 0.02, C(0xffffff)); this.stops.push({ id, n: d.name.replace(/^(\S+) /, '$1 '), x, z }); }
    for (const [id, nm] of SUB_D) { const d = DISTRICTS.find(q => q.id === id); if (!d) continue; const n = ROUTE.nearestOnRoad(d.cx - 40, d.cz - 40); if (!n) continue; const E = EDGES[n.e]; const off = E.w / 2 + 3; const x = n.x + (E.axis === 'x' ? 6 : off), z = n.z + (E.axis === 'x' ? off : 6); const y = groundHeight(x, z); if (!Number.isFinite(y)) continue;
      mb.box(x, y, z, 3.2, 0.25, 2.2, C(0x3a3f4a)); mb.box(x - 1.5, y, z, 0.12, 2.4, 2.2, C(0x5a3ad0)); mb.box(x + 1.5, y, z, 0.12, 2.4, 2.2, C(0x5a3ad0)); mb.box(x, y + 2.4, z, 3.4, 0.2, 2.4, C(0x2a2f3a)); mb.box(x, y + 2.75, z, 1.2, 0.5, 0.12, C(0x5a3ad0)); this.subs.push({ n: nm, x, z }); }
    this.mesh = new THREE.Mesh(mb.geo(), MAT.plain); this.mesh.castShadow = false; this.mesh.receiveShadow = true; scene.add(this.mesh);
  },
  route(n) { const a = anchorOf(ME); const L = this.stops; if (!L.length) return []; let i0 = 0, bd = 1e9; L.forEach((s, i) => { const d = Math.hypot(s.x - a.x, s.z - a.z); if (d < bd) { bd = d; i0 = i; } }); const out = []; for (let k = 1; k <= n; k++) out.push(L[(i0 + k) % L.length]); return out; },
  fare(base) { let f = base; if (this.tcard) { f -= 200; if (LIFE2.pt - this.xfer < 300) f = 0; } return Math.max(0, f); },
  // ---------- 타기 (버스 · 지하철): 기다리는 동안 화면이 어두워지고, 움직이면 내린다 ----------
  board(kind, to, dur, base) {
    if (this.ride || JOBS.chan) return; const f = this.fare(base);
    if (f > 0 && !CARD.pay(f)) { toast('요금이 모자라다'); sfx('error'); return; }
    if (this.tcard) this.xfer = f === 0 ? -999 : LIFE2.pt; // 갈아타기 할인은 한 번
    this.ride = { kind, to, t: 0, dur, x: ME.x, z: ME.z }; sfx('door'); toast(`${kind} 탑승 — ${to.n}까지 약 ${Math.round(dur)}초${f ? ` · ${fmtMoney(f)}` : ' · 환승 무료'}`, 3000);
  },
  rideTick(dt) {
    const r = this.ride; let el = document.getElementById('w2ride'); if (!r) { if (el && el.style.display !== 'none') el.style.display = 'none'; return; }
    if (!el) { el = document.createElement('div'); el.id = 'w2ride'; el.innerHTML = '<div><span></span><small></small><i><b></b></i></div>'; document.body.appendChild(el); }
    if (ME.dead || ME.jail || ME.vehicle || Math.hypot(ME.x - r.x, ME.z - r.z) > 1.5) { this.ride = null; el.style.display = 'none'; toast('중간에 내렸다'); return; }
    r.t += dt; el.style.display = 'flex'; el.querySelector('span').textContent = `${r.kind} 타고 ${r.to.n}(으)로 가는 중`; el.querySelector('small').textContent = `${Math.max(0, Math.ceil(r.dur - r.t))}초 · 움직이면 내린다`; el.querySelector('b').style.width = Math.min(100, r.t / r.dur * 100) + '%';
    if (r.t >= r.dur) { this.ride = null; el.style.display = 'none'; ME.x = r.to.x + 1.2; ME.z = r.to.z + 1.2; ME.y = groundHeight(ME.x, ME.z) + 0.05; ME.vx = ME.vz = ME.vy = 0; ME.fallTop = null; sfx('door'); toast(`${r.to.n} 도착`); LIFE2.ev('transit'); }
  },
  busMenu(st) {
    const a = anchorOf(ME); const L = this.stops.filter(s => s !== st).map(s => [s, Math.hypot(s.x - a.x, s.z - a.z)]).sort((p, q) => p[1] - q[1]);
    UI.openMenu(`시내버스 · ${st.n} 정류장`, `기본요금 ₩1,250${this.tcard ? ' · 교통카드 ₩1,050 · 5분 안 갈아타기 무료' : ' · 교통카드(편의점)면 할인'}<br>타고 가는 동안 화면이 어두워진다 (움직이면 내린다)`, L.map(([s, d]) => ({ ic: '', t: s.n, p: this.fare(1250) ? fmtMoney(this.fare(1250)) : '무료', d: `${distTxt(d)} · 약 ${Math.round(8 + d / 30)}초`, fn: () => this.board('시내버스', s, 8 + d / 30, 1250) })));
  },
  subMenu(st) {
    const a = anchorOf(ME); UI.openMenu(`지하철 · ${st.n}`, `요금 ₩1,450${this.tcard ? ' · 교통카드 ₩1,250 · 5분 안 갈아타기 무료' : ''} · 어느 역이든 약 12초`, this.subs.filter(s => s !== st).map(s => ({ ic: '', t: s.n, p: this.fare(1450) ? fmtMoney(this.fare(1450)) : '무료', d: distTxt(Math.hypot(s.x - a.x, s.z - a.z)), fn: () => this.board('지하철', s, 12, 1450) })));
  },
  interact(cand) {
    if (ME.vehicle || ME.dead || ME.jail || INTERIOR.cur || this.ride) return;
    for (const s of this.stops) { const d = Math.hypot(s.x - ME.x, s.z - ME.z); if (d < 3) cand(d - 0.2, { label: `버스 정류장 (${s.n}) — 노선 보고 타기`, key: 'E', fn: () => this.busMenu(s) }); }
    for (const s of this.subs) { const d = Math.hypot(s.x - ME.x, s.z - ME.z); if (d < 3.5) cand(d - 0.2, { label: `지하철 ${s.n} — 내려가기 (계단으로 걸어가도 된다)`, key: 'E', fn: () => this.subMenu(s) }); }
    const t = this.test; if (t && t.i < t.L.length) { /* 기능 시험은 차 안에서 진행 */ }
  },
  // ---------- 벌점 · 면허 ----------
  addPts(n, why) { if (ADMIN.on) return; this.pts += n; toast(`벌점 +${n} (${why}) · 누적 ${Math.round(this.pts)}점 — 40점이면 면허 정지`, 3500); if (this.pts >= 40 && this.lic) { this.pts = 0; this.susp = 600; announce('운전면허 정지', '벌점 40점 — 플레이 10분 동안 운전하면 무면허 운전'); } saveGame(); },
  canDrive() { return this.lic && this.susp <= 0; },
  licLine() { return this.lic ? (this.susp > 0 ? `정지 중 (${Math.ceil(this.susp / 60)}분 남음)` : `벌점 ${Math.round(this.pts)}점`) : '없음 — 필기(₩5,000) + 기능 시험'; },
  licOpen() {
    if (this.lic) { UI.openMenu('운전면허', `${this.licLine()} · 벌점은 플레이 10분마다 5점씩 줄어든다`, []); return; }
    UI.openMenu('운전면허 시험', '1) 필기: 5문제 중 4개 이상 2) 기능: 차를 타고 표시된 3곳을 90초 안에 지나기 (단속에 걸리면 탈락)', [
      { ic: '', t: '필기 시험 보기', p: 5000, d: this.written ? '이미 합격 — 기능 시험만 남았다' : '응시료 ₩5,000', dis: !!this.written, disMsg: '필기는 이미 합격', fn: () => LIFE2.quiz('운전면허 필기', LIC_Q, 5, 4, r => { this.written = 1; sfx('levelup'); toast(`필기 합격 (${r}/5) — 차를 타고 기능 시험을 시작하자`, 3500); }, r => { toast(`필기 불합격 (${r}/5)`, 3000); sfx('error'); }) },
      { ic: '', t: '기능 시험 시작', p: '', d: '차 운전석에서 시작 · 90초 · 단속에 걸리면 탈락', dis: !this.written, disMsg: '필기부터 합격하자', fn: () => this.testStart() }]);
  },
  testStart() {
    const v = ME.vehicle; if (!v || ME.seat !== 'd' || v.kind !== 'car') { toast('차 운전석에 타고 시작하자 (폰 > 자격증 > 운전면허)'); return; }
    const L = []; let x = v.x, z = v.z; for (let k = 0; k < 3; k++) { let p = null; for (let j = 0; j < 20 && !p; j++) { const an = Math.random() * TAU, d = rnd(70, 140); const q = JOBS.roadPoint(x + Math.sin(an) * d, z + Math.cos(an) * d); if (Math.hypot(q.x - x, q.z - z) > 50) p = q; } if (!p) break; L.push(p); x = p.x; z = p.z; }
    this.test = { L, i: 0, t: 90, f0: this._fines | 0 }; NAV.mark(L[0].x, L[0].z, '기능 시험 1/3'); toast('기능 시험 시작 — 90초 안에 표시된 곳 3개', 3500);
  },
  testTick(dt) {
    const t = this.test; if (!t) return; t.t -= dt; const v = ME.vehicle;
    if ((this._fines | 0) > t.f0) { this.test = null; UI.waypoint = null; toast('기능 시험 탈락 — 교통 법규 위반', 3500); sfx('error'); return; }
    if (t.t <= 0) { this.test = null; UI.waypoint = null; toast('기능 시험 탈락 — 시간 초과', 3500); sfx('error'); return; }
    const p = t.L[t.i]; if (v && p && Math.hypot(v.x - p.x, v.z - p.z) < 12) { t.i++; sfx('ui'); if (t.i >= t.L.length) { this.test = null; this.lic = true; this.written = 0; UI.waypoint = null; CINE.big('운전면허 합격', '이제 무면허 단속 걱정 없이 운전할 수 있다', '#7fd88a', 3400); saveGame(); } else NAV.mark(t.L[t.i].x, t.L[t.i].z, `기능 시험 ${t.i + 1}/3`); }
  },
  // ---------- 매 프레임 ----------
  tick(dt) {
    if (!this.mesh) this.build();
    this.rideTick(dt); this.testTick(dt);
    const v = ME.vehicle, drv = v && ME.seat === 'd';
    // 졸음운전 (89): 기력이 바닥이면 꾸벅 — 핸들이 살짝 돌아간다
    if (drv && v.kind !== 'heli' && NEEDS.on_() && NEEDS.s < 15 && Math.abs(v.speed || 0) > 8 && !ADMIN.on) { if ((this._sleepT -= dt) <= 0) { this._sleepT = rnd(14, 28) * (NEEDS.s < 5 ? 0.5 : 1); v.yaw += rnd(-0.18, 0.18); CAM.shake = 0.25; toast('꾸벅… 졸음운전이다! 쉼터나 집에서 쉬자', 2600); sfx('error'); } }
    // 내 차 위치 (86): 내릴 때 기억
    if (this._lastV && !v) { const lv = this._lastV; if (lv.owner === ME.id && lv.kind !== 'horse') this.myCar = { x: lv.x, z: lv.z, n: (lv.M && lv.M.name) || '내 차' }; }
    this._lastV = drv ? v : (v ? this._lastV : null);
    this.navTick(dt);
    this._t += dt; if (this._t < 1) return; const s = this._t; this._t = 0;
    if (ADMIN.on) return; const play = LIFE2.playing();
    if (play) { if (this.susp > 0) this.susp = Math.max(0, this.susp - s); if (this.pts > 0) this.pts = Math.max(0, this.pts - s * 5 / 600); }
    // 무면허 단속 (처음 걸리면 경고 · 면허 없는 새 사람에게는 처음 운전할 때 안내)
    if (drv && !this.lic && !this.guided && !this.test && (v.kind === 'car' || v.kind === 'bike') && v.model !== 'bicycle') { this.guided = true; announce('운전면허가 없다', '경찰 근처에서 걸리면 처음엔 경고, 그다음부터 벌금 · 폰 > 교통 > 운전면허 (필기 ₩5,000 → 도로 주행)'); saveGame(); }
    if (drv && (v.kind === 'car' || v.kind === 'bike') && v.model !== 'bicycle' && !this.canDrive() && Math.abs(v.speed || 0) > 4 && TRAFFIC_LAW.copsNear(v.x, v.z, 50) && LIFE2.pt > this._nolicT) { this._nolicT = LIFE2.pt + 120; if (!this.lic && !this.warned) { this.warned = true; sfx('error'); announce('무면허 운전 경고', '처음이라 경고만 했다 — 다음에 걸리면 벌금 ₩30,000 · 폰 > 교통 > 운전면허에서 시험을 보자'); saveGame(); } else { TRAFFIC_LAW.cool = 0; TRAFFIC_LAW.fine(30000, this.lic ? '면허 정지 중 운전' : '무면허 운전', false); } }
    // 자동차 보험료
    const I = this.carIns; if (I && play) { if (I.wait > 0) { I.wait = Math.max(0, I.wait - s); if (!I.wait) toast('자동차 보험 대기기간 끝 — 정비소 수리비 50% 할인', 3000); } if ((I.t -= s) <= 0) { I.t = 600; if (CARD.pay(4000)) toast('자동차 보험료 ₩4,000 자동이체', 2400); else { this.carIns = null; toast('보험료를 못 내서 자동차 보험이 해지됐다', 3500); } } }
    this.towTick(s);
  },
  // ---------- 견인 (84): 시내 인도·횡단보도에 세워 둔 내 차 ----------
  towTick(s) {
    const id = PARKING.cur; const v = id && vehicles.get(id); if (!v || v.owner !== ME.id || ME.vehicle === v || v.driver) { this._towT = 0; return; }
    const R = regionAt(v.x, v.z); const city = ['seoburi', 'jiolle', 'kaengjibe', 'plaza', 'simone'].includes(R); const rd = roadDistAt(v.x, v.z); const bad = city && rd > 0.6 && rd < 3.5 && Math.hypot(v.x - ME.x, v.z - ME.z) > 40 && !PARKING_LOTS.some(l => Math.hypot(l.cx - v.x, l.cz - v.z) < 40);
    if (!bad) { this._towT = 0; return; } this._towT = (this._towT || 0) + s;
    if (this._towT === s) toast('내 차가 인도에 서 있다 — 2분 안에 옮기지 않으면 견인된다', 3500);
    if (this._towT > 120) { this._towT = 0; v.remove(); NET.send({ t: 'vdel', id: v.id }); PARKING.cur = null; this.myCar = null; LIFE.bill('tow', 20000, 300); announce('차량 견인', '불법 주차로 견인됐다 — 견인료 청구서 · 경찰서 "압류 차량 찾기"·주차장에서 다시 꺼낼 수 있다'); }
  },
  // ---------- 길안내 음성 (90) ----------
  navTick(dt) {
    const v = ME.vehicle, wp = UI.waypoint; if (!v || ME.seat !== 'd' || !wp || v.kind === 'heli' || v.kind === 'horse') { if (this._nav) { this._nav = null; LIFE2.line(null); } else if (!this.ride) LIFE2.line(null); return; }
    if ((this._navT -= dt) <= 0) {
      this._navT = 2; try { const from = ROUTE.nearestOnRoad(v.x, v.z), to = ROUTE.nearestOnRoad(wp.x, wp.z); const r = from && to ? ROUTE.astar(from, to) : null; this._nav = r ? r.nodes.map(i => NODES[i]) : null; } catch (e) { this._nav = null; }
    }
    const P = this._nav; if (!P) { LIFE2.line(null); return; }
    // 3차: 실제 다음 갈림길만 안내 — 이미 지난 첫 교차로는 버리고, 목적지 바로 앞(80m)이나 마지막 도로점의 꺾임은 '직진'으로 본다
    const pts = P.concat([{ x: wp.x, z: wp.z }]);
    while (pts.length > 2) { const a = pts[0], b = pts[1]; const sx = b.x - a.x, sz = b.z - a.z, l = Math.hypot(sx, sz) || 1; const pr = ((v.x - a.x) * sx + (v.z - a.z) * sz) / l; if (pr > 2 || Math.hypot(a.x - v.x, a.z - v.z) < 6) pts.shift(); else break; }
    let px = v.x, pz = v.z, acc = 0, msg = null, tot = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i]; const d0 = Math.hypot(a.x - px, a.z - pz); tot += d0;
      if (!msg && i < pts.length - 2) { const b = pts[i + 1]; const ax = a.x - px, az = a.z - pz, bx = b.x - a.x, bz = b.z - a.z; const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz); const nearDest = Math.hypot(a.x - wp.x, a.z - wp.z) < 80;
        if (la > 6 && lb > 6 && !nearDest) { const cr = (ax * bz - az * bx) / (la * lb), dt2 = (ax * bx + az * bz) / (la * lb); if (dt2 < 0.8) msg = [tot, dt2 < -0.6 ? '유턴' : cr > 0 ? '우회전' : '좌회전']; } }
      px = a.x; pz = a.z; }
    const rd = m => m < 100 ? Math.max(10, Math.round(m / 10) * 10) : m < 1000 ? Math.round(m / 50) * 50 : m;
    const dleft = Math.max(tot, Math.hypot(wp.x - v.x, wp.z - v.z) * 0.9);
    if (Math.hypot(wp.x - v.x, wp.z - v.z) < 30) { LIFE2.line('<b>목적지 도착</b> · 안전한 곳에 세우자'); return; }
    if (!msg) { LIFE2.line(`<b>직진</b> · 목적지까지 ${distTxt(rd(dleft))}`); return; }
    if (msg[0] > 500) { LIFE2.line(`<b>직진 ${distTxt(rd(msg[0]))}</b> · 목적지까지 ${distTxt(rd(dleft))}`); return; }
    const txt = `<b>${distTxt(rd(msg[0]))}</b> 앞 ${msg[1]} · 목적지까지 ${distTxt(rd(dleft))}`; LIFE2.line(txt);
    if (this.voice && msg[0] < 120 && msg[0] > 40 && this._said !== msg[1] + Math.round(msg[0] / 200)) { this._said = msg[1] + Math.round(msg[0] / 200); try { const u = new SpeechSynthesisUtterance(`${Math.round(msg[0] / 10) * 10}미터 앞 ${msg[1]}`); u.lang = 'ko-KR'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { } }
  },
  // ---------- 폰 앱 ----------
  info() {
    const a = anchorOf(ME); const it = [];
    for (const v of vehicles.values()) if (v.dead && v.kind !== 'horse') { const d = Math.hypot(v.x - a.x, v.z - a.z); if (d < 1500) it.push([d, { ic: '', t: `사고 차량 · ${placeName(v.x, v.z)}`, p: '', d: `${distTxt(d)} · 우회 권장`, fn: () => NAV.mark(v.x, v.z, '사고 현장') }]); }
    for (const rp of G.players.values()) if ((rp.wanted || 0) >= 2) { const q = anchorOf(rp); const d = Math.hypot(q.x - a.x, q.z - a.z); it.push([d, { ic: '', t: `경찰 추격 중 · ${placeName(q.x, q.z)}`, p: '', d: `${distTxt(d)} · 주의`, dis: true, disMsg: '위험 지역' }]); }
    it.sort((p, q) => p[0] - q[0]);
    UI.openMenu('교통 정보', `${G.weather === 'rain' ? '비 — 노면이 미끄럽다 · ' : ''}지금 위치 제한속도 ${TRAFFIC_LAW.limit(a.x, a.z)}km/h · 단속 카메라·교통경찰 운영 중`, it.length ? it.slice(0, 10).map(x => x[1]) : [{ ic: '', t: '사고·추격 정보 없음 — 원활', p: '', dis: true, disMsg: '도로가 원활하다' }]);
  },
  open() {
    const it = [
      { ic: '', t: '운전면허', p: '', d: this.licLine(), fn: () => setTimeout(() => this.licOpen(), 30) },
      { ic: '', t: '내 차 찾기', p: '', d: this.myCar ? `${this.myCar.n} · ${placeName(this.myCar.x, this.myCar.z)}` : '마지막으로 내린 내 차 위치가 없다', dis: !this.myCar, disMsg: '내 차에서 내린 기록이 없다', fn: () => NAV.mark(this.myCar.x, this.myCar.z, this.myCar.n) },
      { ic: '', t: '가까운 버스 정류장', p: '', d: '정류장 E — 노선 보고 타기', fn: () => { const a = anchorOf(ME); const s = this.stops.slice().sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0]; if (s) NAV.mark(s.x, s.z, s.n + ' 정류장'); } },
      { ic: '', t: '가까운 지하철역', p: '', d: this.subs.map(s => s.n).join(' · '), fn: () => { const a = anchorOf(ME); const s = this.subs.slice().sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0]; if (s) NAV.mark(s.x, s.z, s.n); } },
      { ic: '', t: '교통 정보', p: '', d: '사고 · 추격 · 날씨', fn: () => setTimeout(() => this.info(), 30) },
      { ic: '', t: `길안내 음성 ${this.voice ? '켜짐' : '꺼짐'}`, p: '', d: '운전 중 갈림길 안내를 소리로 (기기 음성)', stay: true, fn: () => { this.voice = !this.voice; setTimeout(() => this.open(), 20); return true; } },
    ];
    UI.openMenu('교통', `교통카드 ${this.tcard ? '있음' : '없음 (편의점)'} · 주유 할인 카드 ${this.fuelCard ? '있음' : '없음 (주유소)'} · 자동차 보험 ${this.carIns ? (this.carIns.wait > 0 ? '대기 중' : '가입') : '없음 (정비소)'}`, it);
  },
  phone() { return { ic: '', t: '교통 (버스·지하철·면허)', p: 0, d: `면허 ${this.licLine()}${this.myCar ? ' · 내 차 위치 있음' : ''}`, fn: () => setTimeout(() => this.open(), 30) }; },
  onVcol(m, f) { const v = vehicles.get(m.id); const c = PAINT.find(p => p[0] === m.c); if (!v || !c || v.owner !== f || !NET.rate('vc' + f, 6, 60)) return; v.color = c[0]; if (v.bodyMat) v.bodyMat.color.set(c[0]); },
});
BILL_KIND.tow = '견인료';
// ---------- 연결 ----------
{
  // 벌점 (83): 기존 단속(과속·신호위반·인도 주행·음주)에 벌점이 붙는다
  LIFE2.wrap(TRAFFIC_LAW, 'fine', function () { return G.t >= this.cool; }, function (r, a, ok) { if (!ok) return; MOVE._fines = (MOVE._fines | 0) + 1; const w = String(a[1] || ''); const n = /음주/.test(w) ? 40 : /신호/.test(w) ? 15 : /과속/.test(w) ? ((m => m && +m[1] - +m[2] > 20)(/(\d+)km\/h \(제한 (\d+)/.exec(w)) ? 15 : 10) : /인도/.test(w) ? 10 : /무면허|정지 중/.test(w) ? 0 : 5; if (n) MOVE.addPts(n, w.replace(/\s*\(.*$/, '')); });
  // 지도·미니맵: 정류장 · 역
  Object.assign(BADGE, { bus: ['버', '#1a6ad0'], sub: ['지', '#5a3ad0'], mycar: ['내', '#e8601a'] });
  const _dm = JOBS.drawMini; JOBS.drawMini = function (x, toS, clampS) { const r = _dm.apply(this, arguments); try { const a = anchorOf(ME); for (const s of MOVE.stops) if (Math.hypot(s.x - a.x, s.z - a.z) < 260) { const q = toS(s.x, s.z); mapBadge(x, 'bus', q[0], q[1], 11); } for (const s of MOVE.subs) { const q = clampS(toS(s.x, s.z)); if (Math.hypot(s.x - a.x, s.z - a.z) < 400) mapBadge(x, 'sub', q[0], q[1], 12); } } catch (e) { } return r; };
  const _db = JOBS.drawBig; JOBS.drawBig = function (x, P) { const r = _db.apply(this, arguments); try { for (const s of MOVE.stops) { const q = P(s.x, s.z); mapBadge(x, 'bus', q[0], q[1], 13); } for (const s of MOVE.subs) { const q = P(s.x, s.z); mapBadge(x, 'sub', q[0], q[1], 16); } if (MOVE.myCar) { const q = P(MOVE.myCar.x, MOVE.myCar.z); mapBadge(x, 'mycar', q[0], q[1], 15); } } catch (e) { } return r; };
  // 편의점: 교통카드 (82)
  LIFE2.menu(/^편의점$/, items => { if (MOVE.tcard) return items; return items.concat([{ ic: '', t: '교통카드', p: 2500, d: '버스·지하철 ₩200 할인 · 5분 안 갈아타기 무료', fn: () => { MOVE.tcard = true; toast('교통카드를 샀다 — 카드 잔액에서 요금이 나간다'); } }]); });
  // 주유소: 주유 할인 카드 (85) — 주유비 5% 할인
  LIFE2.menu(/주유소/, items => {
    if (MOVE.fuelCard) return items.map(it => typeof it.p === 'number' && /주유/.test(it.t) && !/주유통/.test(it.t) && it.p > 0 ? Object.assign({}, it, { p: Math.round(it.p * 0.95), d: (it.d || '') + ' · 할인 카드 5%' }) : it);
    return items.concat([{ ic: '', t: '주유 할인 카드 발급', p: 20000, d: '앞으로 주유비 5% 할인 (한 번만 사면 된다)', fn: () => { MOVE.fuelCard = true; toast('주유 할인 카드 발급 — 다음 주유부터 5% 할인'); saveGame(); } }]);
  });
  // 정비소: 자동차 보험 (87) · 도색 (92)
  LIFE2.menu(/자동차 정비소/, items => {
    const I = MOVE.carIns; const on = I && I.wait <= 0;
    let L = items.map(it => on && typeof it.p === 'number' && /수리|엔진/.test(it.t) && it.p > 0 ? Object.assign({}, it, { p: Math.round(it.p * 0.5 / 100) * 100, d: (it.d || '') + ' · 보험 50%' }) : it);
    L = L.concat([I ? { ic: '', t: '자동차 보험 해지', p: '', d: I.wait > 0 ? `대기 ${Math.ceil(I.wait)}초 남음` : '수리비 50% 할인 중 · 10분마다 ₩4,000', fn: () => { MOVE.carIns = null; toast('자동차 보험을 해지했다'); } } : { ic: '', t: '자동차 보험 가입', p: 6000, d: '첫 보험료 · 3분(플레이) 뒤부터 정비소 수리비 50% · 10분마다 ₩4,000 자동이체', fn: () => { MOVE.carIns = { wait: 180, t: 600 }; toast('자동차 보험 가입 — 3분 뒤부터 적용', 3000); saveGame(); } }]);
    const nv = VC.nearMine(6); if (nv && nv.owner === ME.id && nv.kind === 'car') L.push({ ic: '', t: '차량 도색', p: '', d: '색을 골라 칠한다 (₩15,000)', fn: () => setTimeout(() => UI.openMenu('차량 도색', `${nv.M.name} · 지금 색 ${nv.color}`, PAINT.map(([c, n]) => ({ ic: '', t: n, p: 15000, d: c, fn: () => { nv.color = c; if (nv.bodyMat) nv.bodyMat.color.set(c); const g = (ME.garage || []).find(q => q.id === nv.id); if (g) g.color = c; NET.send({ t: 'vcol', id: nv.id, c }); sfx('levelup'); toast(`${n}(으)로 칠했다`); saveGame(); } }))), 30) });
    return L;
  });
}
