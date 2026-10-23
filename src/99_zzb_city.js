// @v 2026102403
// ================= 3차 M. 도시 · 계절 · 새 직업 (133~150) + 길안내·면허·HUD·도움말 손질 =================
// 일기예보 · 계절 색 · 폭염/한파 주의보 · 아침 안개 · 미세먼지 · 축제 달력 · 도시 통계 · 꽃밭 · 방송 자막 · 포장마차 · 자판기 · 공중화장실 · 도서관 공부
// 우체국 택배 · 전입신고 · 소방관 · 빈 캔 줍기 · 야경 명소
// 계절은 기기 날짜가 아니라 UTC 날짜 기준 · 방에서는 방장이 정한 계절을 모두가 쓴다 (예보 메시지에 실어 보냄)
const seasonOfUTC = () => { const m = new Date().getUTCMonth() + 1; return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter'; };
let SEASON = seasonOfUTC();
const SEASON_N = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' };
const W_NAME = { clear: '맑음', cloudy: '흐림', rain: '비' };
const STALL_MENU = [['떡볶이', 3000, 30, 0], ['어묵 국물', 1500, 10, 25], ['호떡', 1000, 15, 0], ['붕어빵', 1000, 12, 0]];
const CITY = LIFE2.reg({
  key: 'city', fq: null, fqT: 0, addr: null, study: 0, studyT: 0, cans: [], canDay: -1, canSold: 0, canSellDay: -1, nightDone: {}, nightDay: -1, inbox: [], dust: false, mask: 0, _t: 0, _alert: '', mesh: null, canMesh: null, _spawned: false, _fire: null,
  load(v) {
    v = v || {}; const N = LIFE2.num; this.addr = Number.isInteger(v.addr) ? v.addr : null; this.study = N(v.study, 0, 99) | 0; this.cans = Array.isArray(v.cans) ? v.cans.map(n => n | 0).filter(n => n >= 0 && n < 40).slice(0, 40) : []; this.canDay = v.canDay ?? -1;
    this.canSold = N(v.canSold, 0, 60) | 0; this.canSellDay = v.canSellDay ?? -1; this.nightDay = v.nightDay ?? -1; this.nightDone = {}; if (v.nightDone && typeof v.nightDone === 'object') for (const k of Object.keys(v.nightDone).slice(0, 5)) this.nightDone[k | 0] = 1;
    this.mask = N(v.mask, 0, 9999); this.inbox = Array.isArray(v.inbox) ? v.inbox.filter(p => p && GIFT_ITEMS.includes(p.k)).slice(0, 10).map(p => ({ k: p.k, n: clamp(p.n | 0, 1, 5), f: String(p.f || '').slice(0, 16), at: 0 })) : [];
  },
  save() { return { addr: this.addr, study: this.study, cans: this.cans, canDay: this.canDay, canSold: this.canSold, canSellDay: this.canSellDay, nightDay: this.nightDay, nightDone: this.nightDone, mask: Math.round(this.mask), inbox: this.inbox.map(p => ({ k: p.k, n: p.n, f: p.f })) }; },
  // ---------- 133 일기예보 (방장이 다음 날씨 3개를 미리 정해 둔다) ----------
  rollW() { return Math.random() < 0.25 ? 'rain' : Math.random() < 0.3 ? 'cloudy' : 'clear'; },
  hostWeather() {
    if (!G.isHost) return; if (!this.fq) { this.fq = [this.rollW(), this.rollW(), this.rollW()]; this.fqT = 0; }
    if (G.weatherT < 2) { G.weather = this.fq.shift(); this.fq.push(this.rollW()); G.weatherT = rnd(240, 600); this.fqT = 0; }
    if ((this.fqT -= 1) <= 0) { this.fqT = 20; NET.send({ t: 'fc', q: this.fq, r: Math.round(G.weatherT), s: SEASON }); }
  },
  onFc(m, f) { if (!Array.isArray(m.q) || m.q.length !== 3 || !m.q.every(w => W_NAME[w])) return; this.fq = m.q.slice(); G.weatherT = clamp(+m.r || 300, 0, 900); if (SEASON_N[m.s] && m.s !== SEASON) this.setSeason(m.s); },
  // 방장 계절로 맞추기 (나무 원래 색을 기억해 두었다가 다시 칠한다 · 꽃밭도 새로)
  setSeason(s) { if (!SEASON_N[s] || s === SEASON) return; SEASON = s; if (this._leaf0) this.seasonTint(); if (this.fMesh) { scene.remove(this.fMesh); this.fMesh.geometry.dispose(); this.fMesh = null; this.buildFlowers(); } },
  soloSeason() { if (!G.isHost) return; const s = seasonOfUTC(); if (s !== SEASON) this.setSeason(s); },
  fcText() { if (!this.fq) return '예보 없음'; const per = 7; const L = [`지금 ${W_NAME[G.weather] || '맑음'} (약 ${Math.max(1, Math.round(G.weatherT / 60))}분 더)`]; this.fq.forEach((w, i) => L.push(`${i ? '그다음' : '다음'} ${W_NAME[w]}`)); return L.join(' → '); },
  // ---------- 134 계절 색 (실제 달 기준 · 나무 색만 바꾼다 · 한 번만) ----------
  seasonTint() {
    const c = new THREE.Color(), t = new THREE.Color();
    if (!this._leaf0) { this._leaf0 = new Map(); for (const tr of TREES) { const M = tr.mesh; if (!M || !M.leaf || !M.leaf.instanceColor) continue; M.leaf.getColorAt(M.i, c); this._leaf0.set(tr, c.getHex()); } }
    const done = new Set(); for (const [tr, hx] of this._leaf0) { const M = tr.mesh; c.setHex(hx); M.leaf.setColorAt(M.i, c); done.add(M.leaf); }
    for (const im of done) im.instanceColor.needsUpdate = true; done.clear();
    if (SEASON === 'summer') return; const AUT = [0xd8742a, 0xe8b030, 0xb8402a, 0xc89a3a], WIN = [0x8a8a7a, 0x9a9488, 0x7a8070], SPR = [0x9ad86a, 0xb8e888, 0x8ac85a];
    for (const tr of TREES) { const M = tr.mesh; if (!M || !M.leaf || !M.leaf.instanceColor || ['pine', 'palm', 'rock', 'cherry', 'acacia'].includes(tr.type)) continue; const r = hash2(Math.floor(tr.x * 7), Math.floor(tr.z * 7));
      c.setHex(this._leaf0.get(tr)); const L = SEASON === 'autumn' ? AUT : SEASON === 'winter' ? WIN : SPR; t.set(L[Math.floor(r * L.length)]); c.lerp(t, SEASON === 'spring' ? 0.4 : 0.55 + r * 0.3); M.leaf.setColorAt(M.i, c); done.add(M.leaf); }
    for (const im of done) im.instanceColor.needsUpdate = true;
  },
  // ---------- 135 주의보 · 136 아침 안개 · 137 미세먼지 ----------
  dustDay() { return hashStr('dust' + G.day) % 5 === 0; },
  alertNow() {
    if (INTERIOR.cur) return ''; const a = anchorOf(ME), R = regionAt(a.x, a.z), t = G.time % 24, clear = G.weather === 'clear';
    if (clear && t >= 11 && t < 16 && (R === 'chiga' || SEASON === 'summer')) return 'heat'; if ((R === 'kualp' && (t < 7 || t >= 19)) || (SEASON === 'winter' && (t < 6 || t >= 21))) return 'cold'; return '';
  },
  envTick() {
    if (!scene.fog) return; const t = G.time % 24; let k = 1;
    if (t >= 5 && t < 8.5 && G.weather !== 'rain' && hashStr('fog' + G.day) % 3 === 0) k *= 1 + 1.6 * Math.sin((t - 5) / 3.5 * Math.PI); // 아침 안개
    this.dust = this.dustDay() && t >= 9 && t < 18 && G.weather !== 'rain';
    if (this.dust) { k *= 1.7; scene.fog.color.lerp(new THREE.Color(0xb8a888), 0.45); }
    if (k !== 1) scene.fog.density *= k;
  },
  alertTick(s) {
    const al = this.alertNow(); if (al !== this._alert) { this._alert = al; if (al) toast(al === 'heat' ? '폭염 주의보 — 물을 자주 마시자 (목마름이 빨리 준다)' : '한파 주의보 — 배가 빨리 고프다 · 실내로', 4000); }
    if (ADMIN.on || !LIFE2.playing() || ME.dead || !NEEDS.on_()) return;
    if (al === 'heat') NEEDS.w = Math.max(0, NEEDS.w - 0.04 * s); else if (al === 'cold') NEEDS.h = Math.max(0, NEEDS.h - 0.03 * s);
    if (this.dust && !INTERIOR.cur) { if (this.mask > 0) this.mask = Math.max(0, this.mask - s); else if ((ME.inv.mask | 0) > 0) { ME.inv.mask--; this.mask = 600; toast('미세먼지 — 마스크를 썼다 (10분)', 2600); UI.updateInv && UI.updateInv(); } else { this._dn = (this._dn || 0) + s; if (this._dn > 30) { this._dn = 0; HEALTH.add(2, '미세먼지'); if (!this._dw) { this._dw = 1; toast('미세먼지 나쁨 — 마스크가 없어 스트레스가 쌓인다 (약국·편의점 ₩1,500)', 4000); } } } }
  },
  // ---------- 140 꽃밭 · 142 포장마차 · 143 자판기 · 144 공중화장실 (공원마다 · 한 덩어리 메시) ----------
  parks() { if (this._pk) return this._pk; const L = []; for (const b of BLOCKS) if (b.use === 'park' || b.use === 'court') { const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = b.ix1 - b.ix0, d = b.iz1 - b.iz0; L.push({ cx, cz, w, d, court: b.use === 'court', region: b.region }); } return (this._pk = L); },
  props() {
    if (this._pr) return this._pr; const P = { flower: [], stall: [], vend: [], wc: [] }; this.parks().forEach((p, i) => {
      const q = (sx, sz) => ({ x: p.cx + sx * p.w / 4, z: p.cz + sz * p.d / 4 });
      if (!p.court) { P.flower.push(q(-1, -1), q(1, 1)); } else P.flower.push(q(-1, -1));
      const e = { x: p.cx - p.w / 2 + 6, z: p.cz + 6 }; P.vend.push(e);
      if (i % 2 === 0) P.wc.push({ x: p.cx + p.w / 2 - 7, z: p.cz - 7 }); if (i % 3 === 0 && !p.court) P.stall.push({ x: p.cx + 7, z: p.cz - p.d / 2 + 7 });
    });
    P.stall.push({ x: -22, z: 48 }, { x: 22, z: 48 }); P.vend.push({ x: -40, z: 10 }, { x: 40, z: -10 });
    for (const k in P) P[k] = P[k].filter(o => { const y = groundHeight(o.x, o.z); o.y = y; return Number.isFinite(y) && Math.abs(y - LAND) < 3 && roadDistAt(o.x, o.z) > 3; });
    return (this._pr = P);
  },
  buildProps() {
    const P = this.props(); const m = new MB();
    for (const f of P.flower) m.box(f.x, f.y, f.z, 5, 0.35, 3, C(0x6a4a30));
    this.buildFlowers();
    for (const s of P.stall) { m.box(s.x, s.y, s.z, 3, 1.0, 1.6, C(0xb8b0a0)); m.box(s.x, s.y + 2.4, s.z, 3.6, 0.15, 2.4, C(0xd84a3a)); for (const dx of [-1.6, 1.6]) m.box(s.x + dx, s.y, s.z + 1.0, 0.1, 2.4, 0.1, C(0x555555)); addCollider(s.x - 1.5, s.z - 0.8, s.x + 1.5, s.z + 0.8, s.y + 1, 'prop'); }
    for (const v of P.vend) { m.box(v.x, v.y, v.z, 1.0, 1.9, 0.8, C(0xc8202a)); m.box(v.x, v.y + 0.9, v.z + 0.41, 0.7, 0.7, 0.02, C(0xe8f4ff)); addCollider(v.x - 0.5, v.z - 0.4, v.x + 0.5, v.z + 0.4, v.y + 1.9, 'prop'); }
    for (const w of P.wc) { m.box(w.x, w.y, w.z, 4, 2.8, 3, C(0xd8d0c0)); m.box(w.x, w.y + 2.8, w.z, 4.4, 0.25, 3.4, C(0x4a6a8a)); m.box(w.x - 1, w.y, w.z + 1.51, 0.9, 2, 0.04, C(0x3a5a8a)); m.box(w.x + 1, w.y, w.z + 1.51, 0.9, 2, 0.04, C(0xc84a5a)); addCollider(w.x - 2, w.z - 1.5, w.x + 2, w.z + 1.5, w.y + 3, 'bld'); }
    const mesh = new THREE.Mesh(m.geo(), MAT.plain); mesh.castShadow = false; mesh.receiveShadow = true; scene.add(mesh); this.mesh = mesh;
  },
  buildFlowers() {
    const P = this.props(); if (!P.flower.length) return; const m = new MB(); const fc = SEASON === 'autumn' ? [0xe8902a, 0xd84a3a, 0xf0d04a] : SEASON === 'winter' ? [0xe8e8f0, 0xc84a5a, 0x7a9a6a] : SEASON === 'spring' ? [0xf4a6c8, 0xf8e070, 0xb88af0] : [0xff5a6a, 0xffd34a, 0x7a8aff];
    for (const f of P.flower) for (let i = 0; i < 12; i++) m.box(f.x - 2 + (i % 6) * 0.8, f.y + 0.35, f.z - 0.9 + Math.floor(i / 6) * 1.6, 0.45, 0.35, 0.45, C(fc[i % 3]));
    const mesh = new THREE.Mesh(m.geo(), MAT.plain); mesh.castShadow = false; scene.add(mesh); this.fMesh = mesh;
  },
  // ---------- 149 빈 캔 줍기 (40개 · 게임 하루마다 다시) ----------
  canSpots() { if (this._cs) return this._cs; const L = []; for (let i = 0; i < 40; i++) { const d = DISTRICTS[(i * 5 + 2) % 15]; const h = hashStr('can' + i); const an = (h % 360) / 57.3, r = 30 + (h >> 5) % 160; const p = JOBS.roadPoint(d.cx + Math.sin(an) * r, d.cz + Math.cos(an) * r); const x = p.x + ((h >> 3) % 3) - 1, z = p.z + ((h >> 7) % 3) - 1; L.push({ x, z, y: groundHeight(x, z) }); } return (this._cs = L); },
  buildCans() { const S = this.canSpots(); const g = new THREE.CylinderGeometry(0.07, 0.07, 0.24, 8); g.rotateZ(Math.PI / 2); const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xc8ccd4, metalness: 0.7, roughness: 0.35 }), S.length); im.castShadow = false; scene.add(im); this.canMesh = im; this.canUpd(); },
  canUpd() { const S = this.canSpots(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(); S.forEach((s, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i); p.set(s.x, s.y + 0.08, s.z); sc.setScalar(this.cans.includes(i) ? 0.0001 : 1); m4.compose(p, q, sc); this.canMesh.setMatrixAt(i, m4); }); this.canMesh.instanceMatrix.needsUpdate = true; },
  // ---------- 150 야경 명소 (지역마다 가장 높은 길가) ----------
  nightSpots() { if (this._ns) return this._ns; const L = []; for (const R of ['seoburi', 'jiolle', 'kaengjibe', 'simone', 'chiga']) { let best = null, by = -1e9; for (const n of NODES) { if (regionAt(n.x, n.z) !== R) continue; const y = groundHeight(n.x, n.z); if (y > by) { by = y; best = n; } } if (best) L.push({ x: best.x, z: best.z, n: placeName(best.x, best.z) }); } return (this._ns = L); },
  onShot() { if (ENV.night < 0.5) return; if (this.nightDay !== G.day) { this.nightDay = G.day; this.nightDone = {}; } const c = camera.position; this.nightSpots().forEach((s, i) => { if (this.nightDone[i] || Math.hypot(s.x - c.x, s.z - c.z) > 30) return; this.nightDone[i] = 1; ME.money += 1000; announce('야경 명소', `${s.n}의 밤 · 사진 상금 ₩1,000 (명소마다 하루 한 번)`); saveGame(); }); },
  // ---------- 146 우체국 택배 ----------
  parcelOpen() {
    const P = [...G.players.values()]; if (!P.length) { toast('같은 방에 받을 사람이 없다'); return; }
    UI.openMenu('우체국 택배', '받는 사람 고르기 · 요금 ₩2,000 · 30초 뒤 도착 · 음식·음료 한 종류 5개까지', P.map(rp => ({ ic: '', t: rp.name, p: '', fn: () => setTimeout(() => this.parcelPick(rp), 30) })));
  },
  parcelPick(rp) {
    const L = GIFT_ITEMS.filter(k => ME.inv[k] > 0); if (!L.length) { toast('보낼 음식·음료가 없다'); return; }
    UI.openMenu(`택배 — ${escHtml(rp.name)}`, '보낼 물건과 개수', L.flatMap(k => [1, 3, 5].filter(n => n <= ME.inv[k]).map(n => ({ ic: '', t: `${BAG_ITEMS[k].n} ${n}개`, p: 2000, d: `보유 ${ME.inv[k]}`, fn: () => {
      if (!G.players.has(rp.id) || !(ME.inv[k] >= n)) return; if (!NET.rate('me-parcel', 6, 60)) { toast('잠깐 뒤에'); return; } ME.inv[k] -= n; UI.updateInv && UI.updateInv(); NET.send({ t: 'parcel', to: rp.id, k, n }); toast(`${rp.name}님에게 택배 발송 — 30초 뒤 도착`, 3000); LIFE2.ev('parcel'); saveGame();
    } }))));
  },
  onParcel(m, f) { const rp = G.players.get(f); if (!rp || !GIFT_ITEMS.includes(m.k) || !(Number.isInteger(m.n) && m.n >= 1 && m.n <= 5) || !NET.rate('pc' + f, 6, 60) || this.inbox.length >= 10) return; this.inbox.push({ k: m.k, n: m.n, f: rp.name, at: LIFE2.pt + 30 }); toast(`${rp.name}님이 택배를 보냈다 — 곧 도착`, 2600); },
  inboxTick() { for (let i = this.inbox.length - 1; i >= 0; i--) { const p = this.inbox[i]; if (LIFE2.pt >= p.at) { this.inbox.splice(i, 1); ME.inv[p.k] = (ME.inv[p.k] | 0) + p.n; UI.updateInv && UI.updateInv(); sfx('coin'); toast(`택배 도착 — ${p.f}님이 보낸 ${BAG_ITEMS[p.k].n} ${p.n}개`, 3500); saveGame(); } } },
  // ---------- 147 전입신고 (주소지 등록 → 접속하면 집 앞에서 시작) ----------
  addrOpen() {
    const H = HOME.myHouses(); if (!H.length) { toast('내 집이 있어야 전입신고를 할 수 있다'); return; }
    UI.openMenu('전입신고', `지금 주소: ${this.addr != null && BUILDINGS[this.addr] ? BUILDINGS[this.addr].name : '없음'} · 등록하면 다음 접속 때 집 앞에서 시작`, H.map(b => ({ ic: '', t: b.name, p: '', d: placeName(b.door.x, b.door.z), fn: () => { this.addr = b.id; toast(`전입신고 완료 — ${b.name}`, 3000); REP.add(1, '전입신고'); saveGame(); } })).concat([{ ic: '', t: '주소 지우기', p: '', fn: () => { this.addr = null; toast('주소를 지웠다'); saveGame(); } }]));
  },
  spawnHome() {
    this._spawned = true; const b = this.addr != null && BUILDINGS[this.addr]; if (!b || !b.door || !HOUSE.keys().includes(b.id) || ME.jail || ME.vehicle || ME.dead) return;
    const { x, z } = this.out(b, 2.5); ME.x = x; ME.z = z; ME.y = groundHeight(x, z) + 0.3; ME.vx = ME.vz = ME.vy = 0; toast(`주소지 ${b.name} 앞에서 시작`, 2600);
  },
  out(b, d) { const [sx, sz] = SIDE_VEC[b.side] || [0, 1]; return { x: b.door.x + sx * d, z: b.door.z + sz * d }; },
  // ---------- 148 소방관 ----------
  fireTask() {
    const a = anchorOf(ME); for (const v of vehicles.values()) if (v.dead && v.kind !== 'horse' && Math.hypot(v.x - a.x, v.z - a.z) < 700) return { kind: 'fire', w2: 1, e: 1, x: v.x, z: v.z, r: 8, car: v.id, label: `차량 화재 진화 — ${placeName(v.x, v.z)}` };
    const L = BUILDINGS.filter(b => b && b.door && !b.plot && regionAt(b.door.x, b.door.z) !== 'agaton' && (d => d > 80 && d < 450)(Math.hypot(b.door.x - a.x, b.door.z - a.z))); if (!L.length) return { kind: 'idle', label: '출동 대기 중', retry: G.t + 15 };
    const b = pick(L); const o = this.out(b, 4); return { kind: 'fire', w2: 1, e: 1, x: o.x, z: o.z, r: 9, label: `건물 화재 신고 — ${b.name || placeName(b.door.x, b.door.z)}` };
  },
  fireFx(t) { if (this._fire) { const i = SMOKERS.indexOf(this._fire); if (i >= 0) SMOKERS.splice(i, 1); this._fire = null; } if (t && t.kind === 'fire') { this._fire = { x: t.x, y: groundHeight(t.x, t.z) + 1.5, z: t.z, rate: 0.03 }; SMOKERS.push(this._fire); } },
  // ---------- 상호작용 ----------
  interact(cand) {
    if (ME.dead || ME.jail) return; const t = JOBS.task;
    if (t && t.kind === 'fire' && !ME.vehicle && !INTERIOR.cur) { const d = Math.hypot(t.x - ME.x, t.z - ME.z); if (d < t.r) cand(d - 0.4, { label: '불 끄기 (소방 호스)', key: 'E', fn: () => JOBS.channel(5, '진화 중 — 호스로 물 뿌리기', () => { JOBS.pay(t.car ? 1100 : 900, t.car ? '차량 화재 진화' : '건물 화재 진화'); REP.add(1, '화재 진압'); this.fireFx(null); JOBS.later(); }) }); }
    if (ME.vehicle) return;
    if (LIFE2.inB(b => b.genre === 'library')) cand(2.4, { label: this.studyT > LIFE2.pt ? `공부 (${Math.ceil(this.studyT - LIFE2.pt)}초 뒤)` : `도서관 공부 (무료 · 20초) · 공부 Lv ${this.lv()}`, key: 'E', fn: () => this.doStudy() });
    if (LIFE2.inB(b => b.genre === 'post')) cand(2.4, { label: '우체국 택배 보내기 (₩2,000)', key: 'E', fn: () => this.parcelOpen() });
    if (LIFE2.inB(b => b.genre === 'pharmacy')) cand(2.6, { label: '마스크 사기 (₩1,500)', key: 'E', fn: () => this.buyMask() });
    if (INTERIOR.cur) return; const P = this.props(), hr = G.time % 24;
    for (const s of P.stall) { const d = Math.hypot(s.x - ME.x, s.z - ME.z); if (d < 3.2) cand(d, { label: hr >= 15 || hr < 1 ? '포장마차' : '포장마차 (오후 3시에 연다)', key: 'E', fn: () => this.stall(hr >= 15 || hr < 1) }); }
    for (const v of P.vend) { const d = Math.hypot(v.x - ME.x, v.z - ME.z); if (d < 2.2) cand(d, { label: '자판기', key: 'E', fn: () => this.vend() }); }
    for (const w of P.wc) { const d = Math.hypot(w.x - ME.x, w.z - ME.z); if (d < 3.5) cand(d, { label: '공중화장실', key: 'E', fn: () => this.wc() }); }
    const S = this.canSpots(); for (let i = 0; i < S.length; i++) { if (this.cans.includes(i)) continue; const d = Math.hypot(S[i].x - ME.x, S[i].z - ME.z); if (d < 1.8) { cand(d, { label: '빈 캔 줍기', key: 'E', fn: () => { if (this.cans.includes(i)) return; this.cans.push(i); ME.inv.can = (ME.inv.can | 0) + 1; this.canUpd(); sfx('ui'); toast(`빈 캔 ${ME.inv.can}개 — 편의점에서 개당 ₩60`, 2000); UI.updateInv && UI.updateInv(); LIFE2.ev('can'); } }); break; } }
  },
  lv() { return this.study >= 15 ? 3 : this.study >= 8 ? 2 : this.study >= 3 ? 1 : 0; },
  doStudy() { if (this.studyT > LIFE2.pt) { toast('머리를 좀 식히자'); return; } JOBS.channel(20, '공부 중 (책 읽는 중)', () => { const l0 = this.lv(); this.study = Math.min(99, this.study + 1); this.studyT = LIFE2.pt + 120; NEEDS.s = Math.max(0, NEEDS.s - 3); const l1 = this.lv(); if (l1 > l0) announce(`공부 Lv ${l1}`, `일 수당 +${l1 * 2}% · 시험 공부가 된다`); else toast(`공부 ${this.study}회 — 다음 Lv까지 ${[3, 8, 15, 99][l0] - this.study}회`, 2600); LIFE2.ev('study'); saveGame(); }); },
  buyMask() { if (CREDIT.blocked() || !CARD.pay(1500)) { toast('돈이 모자라다'); return; } ME.inv.mask = (ME.inv.mask | 0) + 1; UI.updateInv && UI.updateInv(); toast('마스크 1개 — 미세먼지 날 밖에 나가면 자동으로 쓴다', 3000); },
  stall(open) {
    if (!open) { toast('포장마차는 오후 3시부터 새벽 1시까지'); return; }
    UI.openMenu('포장마차', '서불리 길거리 음식 · 바로 먹는다', STALL_MENU.map(([n, p, h, w]) => ({ ic: '', t: n, p, d: `포만감 +${h}${w ? ` · 수분 +${w}` : ''}`, fn: () => { NEEDS.ate(h, w, n); HEALTH.relax(3, '포장마차'); sfx('coin'); } })));
  },
  vend() { UI.openMenu('자판기', '가방에 넣는다', [{ ic: '', t: '생수', p: 1000, d: BAG_ITEMS.water.d, stay: true, fn: () => { ME.inv.water = (ME.inv.water | 0) + 1; UI.updateInv && UI.updateInv(); sfx('ui'); toast('생수 1개'); return true; } }, { ic: '', t: '음료', p: 1500, d: BAG_ITEMS.drink.d, stay: true, fn: () => { ME.inv.drink = (ME.inv.drink | 0) + 1; UI.updateInv && UI.updateInv(); sfx('ui'); toast('음료 1개'); return true; } }]); },
  wc() { const d = LIFE.d; if (d && d.ill && d.ill.k === 'hang') { d.ill.cureAt = d.ill.cureAt ? Math.min(d.ill.cureAt, d.ill.t + 20) : d.ill.t + 20; toast('속이 좀 편해졌다 — 숙취가 빨리 풀린다', 3000); } else { HEALTH.relax(3, '화장실'); toast('개운하다', 1600); } sfx('door'); },
  canSell() { if (this.canSellDay !== G.day) { this.canSellDay = G.day; this.canSold = 0; } const n = Math.min(ME.inv.can | 0, 60 - this.canSold); if (n <= 0) { toast(this.canSold >= 60 ? '오늘은 더 못 받는다 (하루 60개)' : '빈 캔이 없다'); return; } ME.inv.can -= n; this.canSold += n; ME.money += n * 60; sfx('cash'); toast(`빈 캔 ${n}개 — ${fmtMoney(n * 60)}`, 2600); UI.updateInv && UI.updateInv(); saveGame(); },
  // ---------- 138 축제 달력 · 139 도시 통계 · 133 예보 (폰 앱) ----------
  open() {
    const d = SYS.d || {}; const fes = d.fes ? `지금 ${d.fes.name} 축제 (${Math.ceil(d.fes.t / 60)}분 남음)` : `다음 마을 축제까지 약 ${Math.max(1, Math.ceil((d.fesT || 0) / 60))}분`;
    const peds = PEDS.filter(p => p.state !== 'dead' && p.state !== 'parked').length, cars = [...vehicles.values()].filter(v => !v.dead).length, wanted = [...G.players.values()].filter(rp => (rp.wanted || 0) >= 1).length + ((ME.wanted || 0) >= 1 ? 1 : 0);
    const al = this.alertNow(); const it = [
      { ic: '', t: '일기예보', p: '', d: this.fcText(), dis: true, disMsg: '방장이 정한 다음 날씨' },
      { ic: '', t: `계절 · ${SEASON_N[SEASON]}`, p: '', d: `${G.day}일차 ${String(Math.floor(G.time % 24)).padStart(2, '0')}시 · ${this.dustDay() ? '오늘 미세먼지 나쁨 (09~18시) · 마스크 ' + (ME.inv.mask | 0) + '개' : '공기 좋음'}${al ? ' · ' + (al === 'heat' ? '폭염 주의보' : '한파 주의보') : ''}`, dis: true, disMsg: '실제 달에 맞춰 나무 색이 바뀐다' },
      { ic: '', t: '축제 달력', p: '', d: fes, dis: true, disMsg: '축제 장소에 가면 보상' },
      { ic: '', t: '도시 통계', p: '', d: `시민 ${peds}명 · 차량 ${cars}대 · 접속 ${G.players.size + 1}명 · 청결도 ${Math.round(d.clean || 0)}% · 수배 ${wanted}명`, dis: true, disMsg: '실시간' },
      { ic: '', t: '전입신고', p: '', d: this.addr != null && BUILDINGS[this.addr] ? `주소: ${BUILDINGS[this.addr].name}` : '주소 없음 — 정부청사에서 신고', dis: true, disMsg: '정부청사' },
      { ic: '', t: '야경 명소', p: '', d: this.nightSpots().map((s, i) => s.n + (this.nightDay === G.day && this.nightDone[i] ? '(완료)' : '')).join(' · ') + ' — 밤에 사진 찍기', fn: () => { const s = this.nightSpots().find((s, i) => !(this.nightDay === G.day && this.nightDone[i])); if (s) NAV.mark(s.x, s.z, `야경 명소 · ${s.n}`); } },
      { ic: '', t: '택배 보관함', p: '', d: this.inbox.length ? `도착 예정 ${this.inbox.length}건` : '비어 있음', dis: true, disMsg: '우체국에서 보낸다' },
    ];
    UI.openMenu('도시 정보', '예보 · 계절 · 축제 · 통계', it);
  },
  phone() { return [{ ic: '', t: '도시 정보 (예보·통계)', p: 0, d: `${SEASON_N[SEASON]} · ${W_NAME[G.weather] || '맑음'}${this.fq ? ' → ' + W_NAME[this.fq[0]] : ''}`, fn: () => setTimeout(() => this.open(), 30) }, { ic: '', t: '도움말 (새 기능 안내)', p: 0, d: '새 직업 · 운전면허 · 금융 · 함께 놀기', fn: () => setTimeout(() => this.help(), 30) }]; },
  help() { const k0 = GUIDE.findIndex(g => g.w3); UI.openMenu('도움말', '궁금한 걸 골라', GUIDE.map((g, k) => [g, k]).filter(([g]) => g.w3).concat([[{ t: '전체 가이드' }, -1]]).map(([g, k]) => ({ ic: '', t: g.t, p: '', fn: () => setTimeout(() => k < 0 ? openGuide() : openGuide(k), 30) }))); },
  // ---------- HUD 손질: 스트레스 · 몸무게 ----------
  hud() {
    let el = this._hud; if (!el) { const bars = document.getElementById('needBars'); if (!bars) return; el = document.createElement('div'); el.id = 'w3stat'; el.innerHTML = '<div class="nb" data-k="st"><b>스</b><span><i></i></span></div><em></em>'; bars.after(el); this._hud = el; el.title = '스트레스 · 몸무게'; }
    const on = NEEDS.on_(); el.style.display = on ? '' : 'none'; if (!on) return; const s = HEALTH.stress, i = el.querySelector('i'); i.style.width = s.toFixed(0) + '%'; i.style.background = s < 40 ? 'linear-gradient(90deg,#6ab8ff,#a8d8ff)' : s < 70 ? 'linear-gradient(90deg,#e8b83a,#ffe08a)' : 'linear-gradient(90deg,#ff4a4a,#ff9a7a)'; el.querySelector('.nb').title = `스트레스 ${Math.round(s)}`;
    const b = HEALTH.bmi(); const em = el.querySelector('em'); em.textContent = `${HEALTH.kg.toFixed(1)}kg`; em.className = b < 18.5 || b >= 25 ? 'warn' : '';
  },
  tick(dt) {
    if (!this.mesh) { this.buildProps(); this.buildCans(); this.seasonTint(); }
    if (!this._spawned) this.spawnHome();
    this.envTick();
    this._t += dt; if (this._t < 1) return; const s = this._t; this._t = 0;
    if (this.canDay !== G.day) { this.canDay = G.day; if (this.cans.length) { this.cans = []; this.canUpd(); } }
    this.soloSeason(); this.hostWeather(); this.alertTick(s); this.inboxTick(); this.hud();
    const t = JOBS.task; if ((t && t.kind === 'fire') !== !!this._fire || (t && this._fire && (t.x !== this._fire.x || t.z !== this._fire.z))) this.fireFx(JOBS.id === 'firefighter' ? t : null);
  },
});
// ---------- 소방관 직업 등록 ----------
{
  const J = { id: 'firefighter', icon: '', name: '소방관', clean: 1, d: '차량·건물 화재 현장에 출동해 불 끄기 · 범죄 기록 없어야 함', u: { top: 'jacket', topColor: '#2a2a2a', bottom: 'cargo', bottomColor: '#2a2a2a', hat: 'cap', hatColor: '#d8b020' } };
  const gi = JOB_LIST.findIndex(j => j.id === 'gangA'); JOB_LIST.splice(gi < 0 ? JOB_LIST.length : gi, 0, J); JOB_BY[J.id] = J;
  CAREER_REQ.firefighter = { tot: 12 }; CAREER_PAYK.firefighter = 0.6; JOB_TIER.firefighter = 1;
  LIFE2.wrap(JOBS, 'newTask', function () { if (this.id === 'firefighter') { this.task = CITY.fireTask(); if (this.task.kind === 'idle') this.task.retry = G.t + 15; CITY.fireFx(this.task); this.updateHud(); return false; } });
  // 145 도서관 공부: 일 수당 (Lv당 2%)
  const _jp = JOBS.pay; JOBS.pay = function (n, why, key) { if (key !== 'raw' && !ADMIN.on && CITY.lv() > 0) n = n * (1 + CITY.lv() * 0.02); return _jp.call(this, n, why, key); };
  // 편의점: 빈 캔 팔기 · 마스크
  LIFE2.menu(/^편의점$/, items => items.concat([{ ic: '', t: '빈 캔 팔기', p: '', d: `개당 ₩60 · 하루 60개까지 · 가진 캔 ${ME.inv.can | 0}개`, fn: () => CITY.canSell() }, { ic: '', t: '마스크', p: 1500, d: '미세먼지 날 자동으로 쓴다 (10분)', fn: () => { ME.inv.mask = (ME.inv.mask | 0) + 1; UI.updateInv && UI.updateInv(); toast('마스크 1개'); } }]));
  // 정부청사: 전입신고
  LIFE2.menu(/^정부청사$/, items => items.concat([{ ic: '', t: '전입신고 (주소 등록)', p: '', d: CITY.addr != null && BUILDINGS[CITY.addr] ? `지금 주소: ${BUILDINGS[CITY.addr].name}` : '내 집을 주소로 등록 · 접속하면 집 앞에서 시작', fn: () => setTimeout(() => CITY.addrOpen(), 30) }]));
  LIFE2.wrap(PHOTO, 'shot', null, () => CITY.onShot());
  // 방송 자막 (141): 도시 소식이 화면 위에 흘러간다
  LIFE2.wrap(SYS, 'say', null, (r, a) => { const m = String(a[0] || '').trim(); if (!m) return; let el = document.getElementById('w3tick'); if (!el) { el = document.createElement('div'); el.id = 'w3tick'; el.innerHTML = '<b>서불리 방송</b><span></span>'; document.body.appendChild(el); } const sp = el.querySelector('span'); sp.textContent = m; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(CITY._tickT); CITY._tickT = setTimeout(() => el.classList.remove('on'), 12000); });
  Object.assign(BAG_INFO, { can: ['빈 캔', '편의점에서 개당 ₩60 (하루 60개)'], mask: ['마스크', '미세먼지 날 밖에 나가면 자동으로 쓴다'] });
  const st = document.createElement('style'); st.textContent = `
#w3stat{display:flex;gap:6px;align-items:center;width:170px;margin-top:3px}#w3stat .nb{flex:1;display:flex;align-items:center;gap:3px;font:800 10px 'Noto Sans KR',sans-serif;color:#e8ecf6;text-shadow:0 1px 2px #000}
#w3stat .nb b{font-weight:800;min-width:11px}#w3stat .nb span{flex:1;height:6px;border-radius:4px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.12);overflow:hidden}#w3stat .nb i{display:block;height:100%;border-radius:4px}
#w3stat em{font:800 10px 'Noto Sans KR',sans-serif;font-style:normal;color:#e8ecf6;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.15);border-radius:8px;padding:0 5px;text-shadow:0 1px 2px #000}#w3stat em.warn{color:#ffd08a}
#w3tick{position:fixed;left:50%;top:6px;transform:translate(-50%,-140%);z-index:6;display:flex;gap:8px;align-items:center;max-width:min(560px,80vw);padding:4px 12px;border-radius:10px;background:rgba(14,18,30,.82);border:1px solid rgba(255,255,255,.15);font:700 12px 'Noto Sans KR',sans-serif;color:#e8ecf6;pointer-events:none;transition:transform .4s;white-space:nowrap;overflow:hidden}
#w3tick.on{transform:translate(-50%,0)}#w3tick b{color:#ff8a6a;font-weight:900}#w3tick span{overflow:hidden;text-overflow:ellipsis}`; document.head.appendChild(st);
  // 도움말 (가이드에 새 쪽 추가)
  GUIDE.push(
    { ic: '', w3: 1, t: '운전면허 따기', b: ['<b>면허가 없으면</b>: 차는 탈 수 있지만 경찰 근처에서 걸리면 <b>처음엔 경고</b>, 그다음부터 벌금 ₩30,000.', '<b>따는 법</b>: 폰 > 교통 > 운전면허 → 필기(₩5,000 · 5문제 중 4개) → 기능 시험(차를 타고 표시된 3곳을 90초 안에).', '<b>벌점</b>: 신호·과속으로 쌓이고 40점이면 면허 정지. 시간이 지나면 조금씩 줄어든다.', '자전거는 면허 없이 탈 수 있다. 버스·지하철·택시도 있다.'] },
    { ic: '', w3: 1, t: '새 직업 안내', b: ['<b>요리사</b>: 식당 주방에서 주문서 순서대로. <b>버스 기사</b>: 면허 필요 · 정류장 4곳. <b>환경미화원</b>: 누구나 · 쓰레기봉투 수거.', '<b>정비사</b>: 자동차정비 자격증 필요 · 고장 차 수리. <b>기자</b>: 사고·추격 현장 취재 후 신문사에 송고.', '<b>소방관</b> (새로): 범죄 기록 없어야 · 경력 12회 · 차량·건물 화재 현장에서 E 길게 눌러 진화.', '지원은 폰 > 직업. 자격증은 폰 > 자격증. 도서관에서 공부하면 일 수당이 조금 오른다 (최대 +6%).'] },
    { ic: '', w3: 1, t: '돈 관리 (은행·카드·대출)', b: ['<b>현금</b>은 죽으면 일부 잃는다. <b>카드</b>(은행 계좌)에 넣어 두면 안전하고 가게에서 그대로 쓴다.', '<b>예금</b>: 정기예금은 이자 2%. <b>대출</b>: 시민 레벨과 신용이 쌓여야 받을 수 있고, 갚지 않으면 신용불량이 되어 물건을 못 산다.', '<b>가계부</b>에서 오늘 번 돈·쓴 돈을 볼 수 있다. 청구서(병원·견인 등)는 기한 안에 내자.', '미니게임(노래방·볼링 등)은 돈을 벌지 못한다 — 기록과 스트레스 해소용.'] },
    { ic: '', w3: 1, t: '함께 놀기 · 놀거리', b: ['<b>Y 키</b>(폰 > 감정 표현): 감정 표현·빠른 채팅. 사람을 누르면 파티·거래·오목·응원·커플·방명록.', '<b>파티</b>: 가까이 있으면 일 수당 +5% · 함께 의뢰. <b>거래</b>: 양쪽이 확인해야 끝난다.', '<b>놀거리</b>: 노래방·볼링장·다트·사격장·공원 농구·영화관·대관람차(이벤트광장 서쪽)·기념 배지 30개·보물 지도·길거리 공연·인물 카드.', '<b>도시 정보</b>: 일기예보·축제 달력·도시 통계·야경 명소. 미세먼지 날은 마스크를 챙기자.'] },
  );
  Object.assign(APP_ICON_PATH, { people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 8l2 2 4-4', smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01', game: 'M6 9h12a4 4 0 0 1 4 4v1a3 3 0 0 1-5 2l-2-2H9l-2 2a3 3 0 0 1-5-2v-1a4 4 0 0 1 4-4zM8 11v4M6 13h4M16 12h.01M18 14h.01', city: 'M3 21V9l6-4v16M9 21V3h8v18M17 21V10h4v11M12 7h2M12 11h2M12 15h2', help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01' });
  APP_ICONS.unshift([/^사람 찾기/, 'people', 200], [/^감정 표현/, 'smile', 45], [/^놀거리/, 'game', 300], [/^도시 정보/, 'city', 190], [/^도움말/, 'help', 120]);
}
if (window.__SBC) Object.assign(window.__SBC, { SOCIAL, FUN, CITY, GUIDE, SYS, PHOTO, FISH, TREES, BLOCKS, BUILDINGS, GOV, HOUSE, HOME });
