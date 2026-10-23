// ================= 4차 O. 치안 · 범죄 (163~176) =================
// 163 지명수배 게시판 · 164 경찰 많은 곳(순찰 빈도) · 165 가석방(보석금) · 166 자수 · 167 사회봉사 · 168 범죄 기록 열람 · 169 경범죄 기록 소멸
// 170 위장(검문 있음) · 171 목격자 수 · 172 CCTV · 173 경비원 직업 · 174 도난 차량 신고 · 175 경찰 출동 알림 · 176 교도소 작업
const LAW4 = LIFE2.reg({
  key: 'law4', work: null, log: [], lastCrime: -1, svcDay: -99, svc: null, jw: 0, jterm: '', disg: false, chkT: 0, eta: null, _w0: 0, _t: 0, rptT: {},
  load(v) {
    v = v || {}; this.log = Array.isArray(v.log) ? v.log.filter(e => e && typeof e.k === 'string').slice(-40).map(e => ({ d: e.d | 0, h: clamp(e.h | 0, 0, 23), k: cleanText(e.k, 20), s: clamp(e.s | 0, 0, 999), w: clamp(e.w | 0, 0, 99), cc: !!e.cc })) : [];
    this.lastCrime = Number.isFinite(+v.lastCrime) ? +v.lastCrime : G.day; this.svcDay = Number.isFinite(+v.svcDay) ? +v.svcDay : -99; this.jw = clamp(v.jw | 0, 0, 20); this.jterm = String(v.jterm || '').slice(0, 20); this.disg = false; this.svc = null;
  },
  save() { return { log: this.log, lastCrime: this.lastCrime, svcDay: this.svcDay, jw: this.jw, jterm: this.jterm }; },
  // ---------- 171 목격자 수 ----------
  witnesses(x, z, r = 25) { let n = 0; for (const q of PEDS) { if (q.state === 'dead' || q.state === 'parked' || !(q.kind === 'civ' || q.kind === 'worker' || q.kind === 'medic' || q.kind === 'police')) continue; if (Math.abs(q.x - x) < r && Math.abs(q.z - z) < r && Math.hypot(q.x - x, q.z - z) < r) n++; } for (const rp of G.players.values()) if (!rp.dead && Math.hypot(rp.x - x, rp.z - z) < r) n++; return n; },
  // ---------- 172 CCTV ----------
  cams() {
    if (this._cams) return this._cams; const L = [];
    for (const id of [1, 3, 4]) { const d = DISTRICTS.find(q => q.id === id); if (!d) continue; for (let i = 0; i < 6; i++) { const h = hashStr('cctv' + id + ':' + i); const an = (h % 360) / 57.3, r = 25 + (h >> 4) % 140; try { const p = JOBS.roadPoint(d.cx + Math.sin(an) * r, d.cz + Math.cos(an) * r); const y = groundHeight(p.x, p.z); if (Number.isFinite(y)) L.push({ x: p.x, z: p.z, y, yaw: an }); } catch (e) { } } }
    return (this._cams = L);
  },
  buildCams() {
    const L = this.cams(); if (!L.length) { this._built = true; return; } const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 6), new THREE.MeshStandardMaterial({ color: 0x8a8f99, roughness: 0.6 }), L.length);
    const box = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.2, 0.5), new THREE.MeshStandardMaterial({ color: 0xe8e8ee, roughness: 0.4 }), L.length);
    L.forEach((c, i) => { q.setFromAxisAngle(Y, c.yaw); p.set(c.x, c.y + 2.1, c.z); m4.compose(p, q, s); pole.setMatrixAt(i, m4); p.set(c.x + Math.sin(c.yaw) * 0.2, c.y + 4.1, c.z + Math.cos(c.yaw) * 0.2); m4.compose(p, q, s); box.setMatrixAt(i, m4); });
    pole.castShadow = box.castShadow = false; scene.add(pole); scene.add(box); this._built = true;
  },
  camNear(x, z, r = 28) { return this.cams().some(c => Math.hypot(c.x - x, c.z - z) < r); },
  // 범죄가 기록될 때: 목격자 수 · CCTV · 기록 남기기
  onCrime(kind, rec0) {
    if (ADMIN.on) return; const add = Math.round(JOBS.record - rec0); if (add <= 0) return; const c = CRIMES[kind]; const a = anchorOf(ME);
    const w = this.witnesses(a.x, a.z); const cc = !INTERIOR.cur && this.camNear(a.x, a.z);
    this.log.push({ d: G.day, h: Math.floor(G.time % 24), k: c ? c.name : kind, s: add, w, cc }); if (this.log.length > 40) this.log.shift(); this.lastCrime = G.day;
    setTimeout(() => { toast(`목격자 ${w}명${cc ? ' · CCTV에 찍혔다' : ''}`, 2600); if (cc && ME.wanted === 0 && !ME.jail && Math.random() < (this.disg ? 0.25 : 0.5)) { addWanted(1); toast('CCTV 영상으로 경찰이 신원을 확인했다 — 수배', 3200); } }, 600);
  },
  // ---------- 170 위장 ----------
  disgOn() { if (this.disg) { this.disg = false; WARDROBE.apply(); toast('위장을 풀었다'); return; } if ((ME.inv.mask | 0) < 1) { toast('마스크가 있어야 한다 (편의점 ₩1,500)'); return; } ME.inv.mask--; UI.updateInv && UI.updateInv(); this.disg = true; WARDROBE.apply(); toast('모자·선글라스·마스크로 위장했다 — 목격자가 덜 알아본다 · 경찰은 수상하게 본다', 3800); },
  disgTick() {
    if (!this.disg || G.t < this.chkT) return; if (ME.jail || ME.dead) { this.disg = false; WARDROBE.apply(); return; }
    const cop = PEDS.find(q => q.kind === 'police' && q.state !== 'dead' && q.state !== 'parked' && Math.hypot(q.x - ME.x, q.z - ME.z) < 10);
    if (cop) { this.chkT = G.t + 120; this.disg = false; WARDROBE.apply(); if (cop.char) cop.char.say('잠깐요, 얼굴 좀 보여 주시죠', 3); toast('검문 — 경찰이 위장을 벗겼다', 3200); if (ME.wanted === 0 && JOBS.criminal() && Math.random() < 0.3) { addWanted(1); toast('전과가 확인돼 수배됐다', 3000); } }
  },
  // ---------- 175 경찰 출동 알림 ----------
  etaTick(s) {
    if (ME.wanted > 0 && this._w0 === 0 && !ME.jail) {
      let d = 1e9; for (const q of PEDS) if (q.kind === 'police' && q.state !== 'dead' && q.state !== 'parked') d = Math.min(d, Math.hypot(q.x - ME.x, q.z - ME.z)); for (const v of vehicles.values()) if (v.M && v.M.police && v.mesh.visible && !v.dead) d = Math.min(d, Math.hypot(v.x - ME.x, v.z - ME.z));
      this.eta = { t: clamp(Math.round((d > 1e8 ? 600 : d) / 9), 6, 90) };
    }
    this._w0 = ME.wanted | 0; if (!this.eta) return this.etaHud(); if (ME.wanted === 0 || ME.jail) this.eta = null; else this.eta.t = Math.max(0, this.eta.t - s); this.etaHud();
  },
  etaHud() { let el = document.getElementById('w4eta'); const on = this.eta && this.eta.t > 0; if (!on) { if (el) el.style.display = 'none'; return; } if (!el) { el = document.createElement('div'); el.id = 'w4eta'; document.body.appendChild(el); } el.style.display = ''; el.textContent = `경찰 출동 — 도착까지 약 ${Math.ceil(this.eta.t)}초`; },
  // ---------- 165 가석방 · 176 교도소 작업 ----------
  termKey() { const j = ME.jail; return j ? j.pr + ':' + j.cell + ':' + Math.round(j.total) : ''; },
  paroleCost() { const j = ME.jail; return j ? Math.max(5000, Math.ceil(j.t) * 250) : 0; },
  paroleWhy() { const j = ME.jail; if (!j) return '수감 중이 아니다'; if ((j.fails | 0) > 0) return '탈옥을 시도해서 가석방이 안 된다'; if (j.total - j.t < j.total / 2) return `형기의 절반을 채워야 한다 (${Math.ceil(j.total / 2 - (j.total - j.t))}초 더)`; if (ME.money < this.paroleCost()) return '보석금이 모자라다'; return ''; },
  parole() { const w = this.paroleWhy(); if (w) { toast(w); return; } const c = this.paroleCost(); ME.money -= c; sfx('cash'); LAW.release(`가석방 — 보석금 ${fmtMoney(c)}을 냈다 · 범죄 기록은 남는다`); saveGame(); },
  jailCand() {
    const j = ME.jail; if (!j) return null; const k = this.termKey(); if (this.jterm !== k) { this.jterm = k; this.jw = 0; }
    if (this.jw >= 8) return { label: '교도소 작업 — 이번 형기에 할 수 있는 만큼 다 했다', key: 'E', fn: () => toast('작업은 형기마다 8번까지') };
    if (this.work) return { label: `봉투 접는 중… ${Math.max(0, Math.ceil(this.work.end - G.t))}초 (움직이면 중단)`, key: 'E', fn: () => { } };
    return { label: `교도소 작업 (봉투 접기 6초 · 형량 -12초 · ${this.jw}/8)`, key: 'E', fn: () => { this.work = { end: G.t + 6, x: ME.x, z: ME.z }; toast('봉투 접기 시작 — 6초 동안 가만히', 2000); sfx('ui'); } };
  },
  // 감옥 안 작업은 직업 채널(감옥에선 멈춤)과 따로 센다
  workTick() {
    const w = this.work; if (!w) return; if (!ME.jail || ME.dead || Math.hypot(ME.x - w.x, ME.z - w.z) > 1.5) { this.work = null; toast('작업이 중단됐다'); return; }
    if (G.t < w.end) return; this.work = null; ME.jail.t = Math.max(5, ME.jail.t - 12); this.jw++; toast(`작업 완료 — 남은 형량 ${Math.ceil(ME.jail.t)}초`); sfx('coin'); saveGame();
  },
  // ---------- 166 자수 · 167 사회봉사 ----------
  station() { let best = null, bd = 1e9; for (const f of FACILITIES) if (f.type === 'police') { const d = Math.hypot(f.x - ME.x, f.z - ME.z); if (d < bd) { bd = d; best = f; } } return best ? { f: best, d: bd } : null; },
  surrender() {
    if (ME.wanted <= 0 || ME.jail) return; const wr = ME.warrant; const s = Math.max(60, ME.wanted * 60, wr ? wr.s : 0, Math.ceil(JOBS.record)); const s2 = Math.max(30, Math.round(s * 0.7));
    toast(`자수했다 — 형량 ${s}초 → ${s2}초 (30% 감경)`, 4000); LAW._courtS = s2; try { LAW.arrest(); } finally { LAW._courtS = undefined; }
  },
  svcWhy() { if (ME.wanted > 0) return '수배 중이면 먼저 자수하자'; if (!JOBS.criminal()) return '범죄 기록이 없다'; if (JOBS.record > 150) return '가벼운 범죄(남은 형량 150초 이하)만 봉사로 갈음된다'; if (this.svcDay === G.day) return '사회봉사는 게임 하루 한 번'; return ''; },
  svcStart() {
    const w = this.svcWhy(); if (w) { toast(w); return; } const st = this.station(); const c = st ? st.f : ME; const L = [];
    for (let i = 0; i < 4; i++) { const an = Math.random() * 6.28, r = 25 + Math.random() * 35; try { const p = JOBS.roadPoint(c.x + Math.sin(an) * r, c.z + Math.cos(an) * r); L.push(p); } catch (e) { } }
    if (!L.length) return; this.svc = { L, i: 0 }; this.svcDay = G.day; NAV.mark(L[0].x, L[0].z, '사회봉사: 쓰레기 줍기 1/' + L.length); toast('사회봉사 시작 — 표시된 곳 4곳의 쓰레기를 줍자', 3500); saveGame();
  },
  // ---------- 173 경비원 ----------
  guardTask() {
    const a = anchorOf(ME); const G2 = ['dept', 'hyper', 'electro', 'museum', 'gallery', 'convention', 'arena'];
    const L = BUILDINGS.filter(b => b && b.door && G2.includes(b.genre) && Math.hypot(b.door.x - a.x, b.door.z - a.z) < 900); if (!L.length) return { kind: 'idle', label: '경비 대기 중', retry: G.t + 15 };
    const b = pick(L); const o = CITY.out(b, 5); const P = [o, CITY.out(b, 14), CITY.out(b, 24)];
    return { kind: 'guard', w2: 1, e: 1, pts: P, i: 0, x: P[0].x, z: P[0].z, r: 4, b: b.name || placeName(b.door.x, b.door.z), label: `경비 순찰 1/3 — ${b.name || placeName(b.door.x, b.door.z)}` };
  },
  // ---------- 163 · 164 · 168 · 174 폰 앱 ----------
  open() {
    const it = [];
    it.push({ ic: '', t: '지명수배 게시판', p: '', d: '지금 수배 중인 사람 · 별 · 있는 곳', fn: () => setTimeout(() => this.board(), 30) });
    it.push({ ic: '', t: '경찰 많은 곳', p: '', d: '구역별 경찰관·순찰차 수 (지금 기준)', fn: () => setTimeout(() => this.patrol(), 30) });
    it.push({ ic: '', t: '내 범죄 기록', p: '', d: `${this.log.length}건 · ${JOBS.criminal() ? `남은 형량 ${Math.ceil(JOBS.record)}초` : '깨끗함'}`, fn: () => setTimeout(() => this.records(), 30) });
    it.push({ ic: '', t: this.disg ? '위장 풀기' : '위장하기 (마스크 1개)', p: '', d: '목격자·CCTV가 덜 알아본다 · 경찰 10m 안이면 검문', fn: () => this.disgOn() });
    const mine = [...vehicles.values()].filter(v => v.owner === ME.id && v.driver && v.driver !== ME.id && G.players.has(v.driver));
    it.push({ ic: '', t: '도난 차량 신고', p: '', d: mine.length ? `내 차를 ${mine.map(v => G.players.get(v.driver).name).join(', ')}이(가) 몰고 있다` : '지금 내 차를 몰고 있는 사람이 없다', dis: !mine.length, disMsg: '도난 차량이 없다', fn: () => { for (const v of mine) { NET.send({ t: 'stolen', to: v.driver, v: v.id }); } toast('112에 도난 차량을 신고했다'); } });
    if (ME.jail) it.push({ ic: '', t: `가석방 신청 (보석금 ${fmtMoney(this.paroleCost())})`, p: '', d: this.paroleWhy() || '형기 절반 이상 · 탈옥 시도 없음 · 범죄 기록은 남는다', dis: !!this.paroleWhy(), disMsg: this.paroleWhy(), fn: () => this.parole() });
    UI.openMenu('치안 (수배·경찰·기록)', `경찰서 앞에서: <b>자수</b>(형량 30% 감경) · <b>사회봉사</b>(가벼운 범죄 기록 -60초) · 경범죄는 3일 동안 조용하면 기록 소멸`, it);
  },
  board() {
    const L = []; if (ME.wanted > 0) L.push({ ic: '', t: `${ME.name} (나)`, p: '', d: `수배 ${ME.wanted}단계 · ${placeName(ME.x, ME.z)}`, dis: true, disMsg: '나' });
    for (const rp of G.players.values()) if ((rp.wanted | 0) > 0) L.push({ ic: '', t: rp.name, p: '', d: `수배 ${rp.wanted | 0}단계 · ${placeName(rp.x, rp.z)}`, fn: () => NAV.mark(rp.x, rp.z, `수배자 ${rp.name}`) });
    UI.openMenu('지명수배 게시판', L.length ? '누르면 대략 위치를 지도에 표시 (신고·체포는 경찰 직업으로)' : '지금 수배 중인 사람이 없다', L.length ? L : [{ ic: '', t: '조용한 도시', p: '', d: '수배자 없음', dis: true, disMsg: '없음' }]);
  },
  patrol() {
    const C = {}; for (const q of PEDS) if (q.kind === 'police' && q.state !== 'dead' && q.state !== 'parked') { const d = districtAt(q.x, q.z); C[d] = (C[d] || 0) + 1; } for (const v of vehicles.values()) if (v.M && v.M.police && v.mesh.visible && !v.dead) { const d = districtAt(v.x, v.z); C[d] = (C[d] || 0) + 2; }
    const max = Math.max(1, ...Object.values(C)); const L = DISTRICTS.map(d => ({ d, n: C[d.id] || 0 })).sort((a, b) => b.n - a.n);
    UI.openMenu('경찰 많은 곳', '경찰관 1 · 순찰차 2로 셈 · 지금 순간 기준이라 계속 바뀐다', L.map(({ d, n }) => ({ ic: '', t: d.name, p: '', d: `${LIFE2.bar(n / max * 100, n >= max * 0.6 ? '#5a8aff' : '#8a9ab8')} ${n ? (n >= max * 0.6 ? '많음' : '보통') : '거의 없음'}`, fn: () => NAV.mark(d.cx, d.cz, d.name) })));
  },
  records() {
    const L = this.log.slice().reverse().map(e => ({ ic: '', t: `${e.k} (+${e.s}초)`, p: '', d: `${e.d}일차 ${String(e.h).padStart(2, '0')}시 · 목격자 ${e.w}명${e.cc ? ' · CCTV' : ''}`, dis: true, disMsg: '기록' }));
    UI.openMenu('내 범죄 기록', `${JOBS.criminal() ? `남은 형량 <b>${Math.ceil(JOBS.record)}초</b> (감옥·사회봉사·소멸로 줄어든다)` : '지금은 범죄자가 아니다'} · 최근 40건`, L.length ? L : [{ ic: '', t: '기록 없음', p: '', d: '깨끗하다', dis: true, disMsg: '없음' }]);
  },
  onStolen(m, f) {
    const v = ME.vehicle; if (!v || v.id !== m.v || v.owner !== f || ME.seat !== 'd' || ADMIN.on) return; if (G.t < (this.rptT[f] || 0)) return; this.rptT[f] = G.t + 60;
    const rp = G.players.get(f); addWanted(1); toast(`${rp ? rp.name : '차 주인'}이(가) 도난 차량으로 신고했다 — 수배`, 3500); if (!(JOBS.cnt && JOBS.cnt.car && this._jk === v.id)) { this._jk = v.id; JOBS.crime('car'); }
  },
  phone() { return { ic: '', t: '치안 (수배·경찰·기록)', p: 0, d: `${ME.wanted > 0 ? `수배 ${ME.wanted}단계` : '수배 없음'} · 기록 ${this.log.length}건`, fn: () => setTimeout(() => this.open(), 30) }; },
  interact(cand) {
    if (ME.dead || ME.jail || ME.vehicle) return; const t = JOBS.task;
    if (t && t.kind === 'guard' && !INTERIOR.cur) { const d = Math.hypot(t.x - ME.x, t.z - ME.z); if (d < t.r) cand(d - 0.4, { label: `순찰 확인 (${t.i + 1}/3)`, key: 'E', fn: () => JOBS.channel(3, '순찰 확인 중 — 문단속 살피기', () => { if (JOBS.task !== t) return; t.i++; if (t.i >= t.pts.length) { JOBS.pay(800, '경비 순찰'); REP.add(0.5, '경비'); JOBS.later(); return; } t.x = t.pts[t.i].x; t.z = t.pts[t.i].z; t.label = `경비 순찰 ${t.i + 1}/3 — ${t.b}`; JOBS.updateHud(); }) }); }
    const S = this.svc; if (S) { const p = S.L[S.i]; const d = Math.hypot(p.x - ME.x, p.z - ME.z); if (d < 4) cand(d - 0.4, { label: `사회봉사 — 쓰레기 줍기 (${S.i + 1}/${S.L.length})`, key: 'E', fn: () => JOBS.channel(3, '쓰레기 줍는 중', () => { if (this.svc !== S) return; S.i++; if (S.i >= S.L.length) { this.svc = null; UI.waypoint = null; const was = JOBS.record; JOBS.record = Math.max(0, JOBS.record - 60); toast(`사회봉사 끝 — 남은 형량 ${Math.ceil(was)}초 → ${Math.ceil(JOBS.record)}초`, 3500); REP.add(1, '사회봉사'); if (typeof INMATE !== 'undefined') INMATE.tag(); saveGame(); return; } NAV.mark(S.L[S.i].x, S.L[S.i].z, `사회봉사: 쓰레기 줍기 ${S.i + 1}/${S.L.length}`); }) }); }
    if (INTERIOR.cur) return; const st = this.station(); if (!st || st.d > 6) return;
    if (ME.wanted > 0) cand(st.d, { label: '자수하기 (형량 30% 감경 · 재판 없이)', key: 'E', fn: () => this.surrender() });
    else if (JOBS.criminal() && !this.svc) cand(st.d + 0.2, { label: `사회봉사 신청${this.svcWhy() ? ' — ' + this.svcWhy() : ' (형량 -60초)'}`, key: 'E', fn: () => this.svcStart() });
  },
  tick(dt) {
    if (!this._built && G.started) this.buildCams(); this.workTick();
    this._t += dt; if (this._t < 1) return; const s = this._t; this._t = 0;
    this.disgTick(); this.etaTick(s);
    // 169 경범죄 기록 소멸: 게임 3일 동안 새 범죄가 없고 남은 형량이 60초 이하
    if (JOBS.criminal() && JOBS.record <= 60 && !ME.jail && ME.wanted === 0 && G.day - this.lastCrime >= 3) { JOBS.record = 0; this.lastCrime = G.day; toast('3일 동안 조용히 지내서 가벼운 범죄 기록이 소멸됐다', 4000); if (typeof INMATE !== 'undefined') INMATE.tag(); saveGame(); }
  },
});
{
  const _cr = JOBS.crime; JOBS.crime = function (kind) { const r0 = this.record; const r = _cr.apply(this, arguments); try { LAW4.onCrime(kind, r0); } catch (e) { } return r; };
  const _wi = LAWX.witness; LAWX.witness = function () { const r = _wi.apply(this, arguments); if (r && LAW4.disg && r !== ME && r.kind !== 'police' && Math.random() < 0.35) return null; return r; };
  const _li = LAW.interact; LAW.interact = function () { const r = _li.apply(this, arguments); if (r) return r; try { return LAW4.jailCand(); } catch (e) { return null; } };
  const J = { id: 'guard', icon: '', name: '경비원', clean: 1, d: '백화점·박물관·전자상가 주변 순찰 (3곳 확인) · 범죄 기록 없어야 함', u: { top: 'shirt', topColor: '#2a3a5a', bottom: 'slacks', bottomColor: '#1c1c22', hat: 'cap', hatColor: '#1c1c22' } };
  const gi = JOB_LIST.findIndex(j => j.id === 'gangA'); JOB_LIST.splice(gi < 0 ? JOB_LIST.length : gi, 0, J); JOB_BY[J.id] = J;
  CAREER_REQ.guard = { tot: 6 }; CAREER_PAYK.guard = 0.55; JOB_TIER.guard = 1;
  LIFE2.wrap(JOBS, 'newTask', function () { if (this.id === 'guard') { this.task = LAW4.guardTask(); if (this.task.kind === 'idle') this.task.retry = G.t + 15; this.updateHud(); return false; } });
  const st = document.createElement('style'); st.textContent = `#w4eta{position:fixed;left:50%;top:44px;transform:translateX(-50%);z-index:6;padding:4px 12px;border-radius:10px;background:rgba(60,14,20,.82);border:1px solid rgba(255,120,120,.4);font:800 12px 'Noto Sans KR',sans-serif;color:#ffd0d0;pointer-events:none;white-space:nowrap}`; document.head.appendChild(st);
}
