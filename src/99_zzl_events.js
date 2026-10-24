// @v 2026102501
// ================= 재미 업데이트: 도시 돌발 사건 · 현상금 · 술래잡기 · 벼락 · 희귀품 · 거리의 소소한 사건 =================
// 원칙: 방장이 사건을 정하고 모두에게 같은 상태를 보낸다(ev2). 보상은 방장만 줄 수 있고(HOST_ONLY), 서버도 종류별 상한·받는 사람별 한도를 검사한다.
// 게스트는 '하겠다'는 요청(ev2q)만 보낸다 → 방장이 거리·순서·횟수를 확인한다 (먼저 온 사람 한 명 · 한 사람 몇 번까지).
const EV_K = {
  meteor: { n: '유성 낙하', c: '#ff8a3a', dur: 240 },
  van: { n: '현금 수송차 사고', c: '#4fd2ff', dur: 200 },
  thief: { n: '소매치기 추격', c: '#ff5a6a', dur: 85 },
  parcel: { n: '주인 잃은 택배', c: '#ffd34a', dur: 240 },
};
// 보상 상한 (연속 참여 보너스 최대 x1.3 포함) — 서버 worker.js EV_CAP과 같아야 한다
const EV_CAP = { meteor: 15600, vanHelp: 3900, vanBag: 10400, thief: 7800, parcel: 4550, bounty: 15000, tag: 2000 };
const EV_ITEMS = {
  carp: { n: '황금 잉어', d: '낚시하다 아주 드물게', v: 15000 },
  amber: { n: '호박 속 곤충', d: '나무를 베다 아주 드물게', v: 12000 },
  coin: { n: '1970년 10원 동전', d: '빈 캔을 줍다 드물게', v: 8000 },
  ring: { n: '옛 금반지', d: '보물 상자 바닥에서', v: 20000 },
  meteor: { n: '운석 조각', d: '유성 낙하 현장에서 가장 먼저 캐면 · 연구소가 분석 뒤 돌려준 것이라 팔 수 없다', v: 0 },
  glass: { n: '번개 유리', d: '벼락 맞은 땅에서 (뇌우 때)', v: 9000 },
  duck: { n: '고무 오리', d: '주인 잃은 택배 속에서', v: 300 },
  clover: { n: '네잎클로버', d: '풀밭을 걷다 아주 드물게', v: 2000 },
};
if (typeof CRIMES !== 'undefined') { CRIMES.cashTheft = { name: '현금 가방 절도', s: 45, f: 15000, c: 2 }; CRIMES.embezzle = { name: '점유이탈물 횡령', s: 20, f: 5000, c: 1 }; }
if (typeof BADGE !== 'undefined') { BADGE.evt = ['!', '#ff7a1a']; BADGE.evb = ['현', '#d0283a']; BADGE.evg = ['술', '#2a9a6a']; }
const EVT = LIFE2.reg({
  key: 'evt', cur: null, bt: [], tg: null, gl: [], lg: [], storm: 0, seq: 0,
  items: {}, fd: '', fn: 0, part: 0, best: 0, md: '', ma: 0, luck: 0, _ended: new Set(), _inv: new Set(),
  load(v) {
    v = v || {}; const N = LIFE2.num; this.items = {};
    if (v.items && typeof v.items === 'object') for (const k of Object.keys(EV_ITEMS)) if (v.items[k]) this.items[k] = N(v.items[k], 0, 99) | 0;
    this.fd = String(v.fd || '').slice(0, 10); this.fn = N(v.fn, 0, 9) | 0; this.part = N(v.part, 0, 1e6) | 0; this.best = N(v.best, 0, 99) | 0; this.md = String(v.md || '').slice(0, 10); this.ma = N(v.ma, 0, 1e6) | 0;
  },
  save() { return { items: this.items, fd: this.fd, fn: this.fn, part: this.part, best: this.best, md: this.md, ma: this.ma }; },
  // ---------- 공통 ----------
  me() { return { id: ME.id, x: ME.x, z: ME.z, veh: !!ME.vehicle, dead: !!ME.dead, inside: !!INTERIOR.cur, wanted: ME.wanted | 0, jail: !!ME.jail, name: ME.name }; },
  who(id) { if (id === ME.id) return this.me(); const rp = G.players.get(id); if (!rp) return null; return { id, x: rp.tx ?? rp.x, z: rp.tz ?? rp.z, veh: !!rp.veh, dead: !!rp.dead, inside: (rp.bi ?? -1) >= 0, wanted: rp.wanted | 0, jail: !!rp.jail, name: rp.name || '플레이어' }; },
  all() { const L = [this.me()]; for (const id of G.players.keys()) { const w = this.who(id); if (w) L.push(w); } return L; },
  nameOf(id) { const w = this.who(id); return w ? w.name : '누군가'; },
  where(x, z) { const r = REGIONS[regionAt(x, z)]; return r ? r.name : '도시'; },
  send(m) { if (G.online) NET.send(m); },
  // 방장 → 한 사람
  to(id, m) { m.t = 'ev2'; if (id === ME.id) this.onHost(m); else { m.to = id; this.send(m); } },
  ask(m) { m.t = 'ev2q'; if (G.isHost) this.hostReq(m, ME.id); else this.send(m); },
  // ---------- 네트워크 ----------
  onNet(m, f) {
    if (m.t === 'ev2q') { if (G.isHost && f && NET.rate('eq' + f, 8, 5)) this.hostReq(m, f); return; }
    if (m.t === 'ev2' && !G.isHost) this.onHost(m);
  },
  onHost(m) {
    const a = m.a;
    if (a === 'st') this.applySt(m);
    else if (a === 'zap') this.zapFx(+m.x || 0, +m.z || 0);
    else if (a === 'fx') this.impactFx(+m.x || 0, +m.z || 0);
    else if (a === 'aw' && (!m.to || m.to === ME.id)) this.onAw(m);
    else if (a === 'open' && (!m.to || m.to === ME.id)) this.onOpen(m);
    else if (a === 'no' && (!m.to || m.to === ME.id)) { toast(String(m.s || '할 수 없다').slice(0, 60), 2600); sfx('error'); }
    else if (a === 'note' && (!m.to || m.to === ME.id)) toast(String(m.s || '').slice(0, 80), 4500);
  },
  // 방장이 보내는 전체 상태 (사건 · 현상금 · 술래잡기 · 번개 유리 · 기록 · 뇌우)
  stMsg() { const c = this.cur; return { t: 'ev2', a: 'st', e: c ? Object.assign({}, c, { left: Math.round(c.left) }) : null, b: this.bt.map(b => ({ id: b.id, n: b.n, amt: b.amt, left: Math.round(b.left) })), g: this.tg ? Object.assign({}, this.tg, { left: Math.round(this.tg.left) }) : null, gl: this.gl, lg: this.lg.slice(-6), sm: this.storm ? 1 : 0 }; },
  push() { if (!G.isHost) return; this._pT = 4; this.send(this.stMsg()); },
  setTag(g) {
    if (!g) { this.tg = null; return; }
    const ps = g.ps.slice(0, 12).filter(x => typeof x === 'string').map(x => x.slice(0, 40));
    const tt = {}; if (g.tt && typeof g.tt === 'object') for (const id of ps) tt[id] = clamp(+g.tt[id] || 0, 0, 999);
    this.tg = { id: g.id | 0, ph: g.ph === 'run' ? 'run' : 'join', x: +g.x || 0, z: +g.z || 0, left: clamp(+g.left || 0, 0, 200), ps, it: typeof g.it === 'string' ? g.it : null, tt, prev: typeof g.prev === 'string' ? g.prev : null, nb: 0, by: String(g.by || ''), n: String(g.n || '').slice(0, 14) };
  },
  tagWatch() { // 술래가 바뀌면 알림 (방장 포함 모두)
    const T = this.tg, it = T && T.ph === 'run' ? T.it : null; if (it === this._lastIt) return; const was = this._lastIt; this._lastIt = it;
    if (!T || !T.ps.includes(ME.id)) return;
    if (it === ME.id) { announce('술래가 됐다!', '2m 안의 다른 참가자를 터치해 넘기자 (3초 무적)'); sfx('error'); }
    else if (was === ME.id && it) { toast(`술래를 ${this.nameOf(it)}님에게 넘겼다!`, 2400); sfx('coin'); }
  },
  applySt(m) {
    const e = m.e && typeof m.e === 'object' && EV_K[m.e.k] && Number.isFinite(+m.e.x) && Number.isFinite(+m.e.z) ? m.e : null;
    if (!(e && this._ended.has(e.id))) this.setCur(e); // 끝난 사건이 늦게 온 것은 무시
    this.bt = Array.isArray(m.b) ? m.b.slice(0, 8).filter(b => b && typeof b.id === 'string').map(b => ({ id: b.id, n: String(b.n || '').slice(0, 14), amt: clamp(b.amt | 0, 0, EV_CAP.bounty), left: clamp(+b.left || 0, 0, 600) })) : [];
    const g = m.g && typeof m.g === 'object' && Array.isArray(m.g.ps) ? m.g : null; this.setTag(g);
    this.gl = Array.isArray(m.gl) ? m.gl.slice(0, 3).filter(q => q && Number.isFinite(+q.x)).map(q => ({ id: q.id | 0, x: +q.x, z: +q.z })) : [];
    this.lg = Array.isArray(m.lg) ? m.lg.slice(-6).map(s => String(s).slice(0, 60)) : [];
    const sm = m.sm ? 1 : 0; if (sm && !this.storm) this.stormWarn(); this.storm = sm;
  },
  setCur(e) {
    const old = this.cur;
    if (old && (!e || e.id !== old.id)) { this._ended.add(old.id); this.clearView(); if (UI.waypoint && UI.waypoint._ev === old.id) UI.waypoint = null; }
    if (e && (!old || e.id !== old.id)) { this.cur = e; this.startView(e); this.announceEv(e); }
    else if (e) { Object.assign(this.cur, e); }
    else this.cur = null;
  },
  announceEv(e) {
    const K = EV_K[e.k]; const d = Math.hypot(e.x - ME.x, e.z - ME.z); const w = this.where(e.x, e.z);
    const sub = { meteor: `${w} 쪽 하늘에서 불덩이가 떨어졌다 — 식은 뒤 가장 먼저 캐면 천문연구소 사례금`, van: `${w} 도로 — 돈 가방이 흩어졌다 · 수습을 도우면 사례금, 챙기면 범죄`, thief: `${w} — 도망치는 소매치기를 붙잡으면 시민 포상금 (때려도 수배 안 됨)`, parcel: `${w} 도로에 상자가 떨어졌다 — 우체국에 갖다 주면 사례금` }[e.k];
    if (d < 1400 && !ME.jail) { announce(K.n, sub); if (!UI.waypoint) UI.waypoint = { x: e.x, z: e.z, label: K.n, _ev: e.id }; } else toast(`${K.n} — ${w} (${distTxt(d)}) · 폰 > 돌발 사건`, 4000);
  },
  stormWarn() { if (!INTERIOR.cur) toast('뇌우 주의보 — 넓은 들판·높은 곳은 벼락 위험 (차 안은 안전)', 5000); },
  // ---------- 방장: 사건 고르기 ----------
  H: null,
  hostInit() { if (this.H) return; this.H = { next: rnd(70, 120), lastK: '', st: new Map(), ws: new Map(), btCool: new Map(), pair: new Map(), hunt: new Map(), ex: new Map(), tagCool: new Map(), openCool: new Map(), zap: rnd(15, 30), wasRain: false, glId: 1 }; this.seq = (Date.now() % 100000) * 10; },
  outdoorPlayers() { return this.all().filter(p => !p.dead && !p.inside && !p.jail); },
  cityR(x, z) { const r = regionAt(x, z); return r === 'plaza' || r === 'seoburi' || r === 'jiolle' || r === 'kaengjibe' || r === 'chiga' || r === 'kualp'; },
  roadSpot(p, a, b) {
    const r = edgeNearPoint(p.x, p.z, a, b); if (!r) return null; const E = EDGES[r.e]; const A = NODES[E.a], B = NODES[E.b]; const dx = (B.x - A.x) / E.len, dz = (B.z - A.z) / E.len;
    const off = E.w / 2 - 1.2; const x = A.x + dx * r.t - dz * off, z = A.z + dz * r.t + dx * off; if (terrainH(x, z) < LAND - 0.5) return null; return { x, z, yaw: Math.atan2(dx, dz) };
  },
  landSpot(p) {
    for (let k = 0; k < 50; k++) {
      const a = Math.random() * TAU, r = rnd(200, 520); const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      if (x < HM.x0 + 50 || x > HM.x1 - 50 || z < HM.z0 + 50 || z > HM.z1 - 50 || regionAt(x, z) === 'sea') continue;
      if (terrainH(x, z) < LAND - 0.5 || roadDistAt(x, z) < 14) continue; const y = groundHeight(x, z); if (resolveCircle(x, z, 4, y, 3).hit) continue;
      if (BLOCKS.some(b => x > b.x0 - 6 && x < b.x1 + 6 && z > b.z0 - 6 && z < b.z1 + 6)) continue;
      if (Math.abs(groundHeight(x + 3, z) - y) > 2.2 || Math.abs(groundHeight(x, z + 3) - y) > 2.2) continue; // 너무 가파른 곳 제외
      return { x, z };
    }
    return null;
  },
  hostStart(force) {
    const P = this.outdoorPlayers(); if (!P.length) return false; const p = pick(P);
    const night = typeof ENV !== 'undefined' && ENV.night > 0.5;
    const opts = [['meteor', night ? 3 : 1.5], ['van', 2], ['thief', this.cityR(p.x, p.z) ? 3 : 0], ['parcel', 2]].filter(o => o[1] > 0 && o[0] !== this.H.lastK);
    let tot = opts.reduce((s, o) => s + o[1], 0), r = Math.random() * tot, k = opts[0][0]; for (const o of opts) { if ((r -= o[1]) <= 0) { k = o[0]; break; } } if (force && EV_K[force]) k = force;
    const id = ++this.seq; let e = null;
    if (k === 'meteor') { const s = this.landSpot(p); if (s) e = { id, k, x: s.x, z: s.z, ph: 'fall', age: 0, hot: 25, by: null, big: Math.random() < 0.2 ? 1 : 0, sa: Math.random() * TAU }; }
    else if (k === 'van') { const s = this.roadSpot(p, 110, 360); if (s) { const bags = []; for (let i = 0; i < 5; i++) { const a = rnd(0, TAU), rr = rnd(2.5, 6); bags.push({ x: +(s.x + Math.sin(a) * rr).toFixed(2), z: +(s.z + Math.cos(a) * rr).toFixed(2), a: Math.round(rnd(3000, 8000) / 500) * 500, by: 0 }); } e = { id, k, x: s.x, z: s.z, yaw: s.yaw, bags, help: [], took: {} }; } }
    else if (k === 'parcel') { const s = this.roadSpot(p, 80, 300); if (s) { const po = LIFE2.nearB(b => b.genre === 'post', s.x, s.z); if (po) e = { id, k, x: s.x, z: s.z, px: po.door.x, pz: po.door.z, car: null }; } }
    else if (k === 'thief') {
      const L = PEDS.filter(q => q.kind === 'civ' && (q.state === 'walk' || q.state === 'idle') && !q._thief && terrainH(q.x, q.z) > LAND - 0.5 && Math.hypot(q.x - p.x, q.z - p.z) > 25 && Math.hypot(q.x - p.x, q.z - p.z) < 110);
      if (L.length) { const q = pick(L); q._thief = id; q.state = 'flee'; q.timer = 999; q.fx = p.x; q.fz = p.z; q.hp = 90; q.dance = -1; q._tT = 0; e = { id, k, x: q.x, z: q.z, pid: q.id, seed: q.seed, by: null };
        const v = PEDS.find(o => o !== q && o.kind === 'civ' && o.state !== 'dead' && o.state !== 'parked' && Math.hypot(o.x - q.x, o.z - q.z) < 18); if (v) this.pedSay(v, '도둑이야! 저 사람 잡아 주세요!'); this.pedSay(q, '비켜요, 비켜!'); }
    }
    if (!e) return false; e.left = EV_K[k].dur; this.H.lastK = k; this.setCur(e); this.push(); return true;
  },
  pedSay(p, s) { if (p.char) p.char.say(s, 3.5); this.send({ t: 'pedSay', id: p.id, s }); },
  hostEnd(txt) { const c = this.cur; if (!c) return; if (c.k === 'thief') { const q = PEDS[c.pid]; if (q && q._thief === c.id) { q._thief = null; if (q.state === 'flee') { q.state = 'walk'; q.timer = 5; } } } if (txt) this.lg.push(txt); while (this.lg.length > 12) this.lg.shift(); this.setCur(null); this.H.next = rnd(150, 330); this.push(); if (txt) toast(txt, 3500); },
  // 보상 (방장만) — 연속 참여: 최근 3개 사건 안에 또 받으면 +10%씩 (최대 x1.3)
  award(to, k, base, item, extra) {
    let mul = 1, n = 0;
    if (k !== 'bounty' && k !== 'tag') { const s = this.H.st.get(to) || { n: 0, last: -99 }; s.n = this.seq - s.last <= 3 ? Math.min(4, s.n + 1) : 1; s.last = this.seq; this.H.st.set(to, s); n = s.n; mul = 1 + 0.1 * (n - 1); }
    const amt = Math.min(EV_CAP[k], Math.round(base * mul / 100) * 100);
    this.to(to, Object.assign({ a: 'aw', k, amt, sn: n, it: item || undefined }, extra || {}));
  },
  no(to, s) { this.to(to, { a: 'no', s }); },
  hostReq(m, f) {
    const c = this.cur; const w = this.who(f); if (!w) return;
    if (m.a === 'tagOpen') return this.tagOpen(f, w);
    if (m.a === 'tagJoin') return this.tagJoin(f, w, m.id | 0);
    if (m.a === 'tagLeave') { if (this.tg) { this.tg.ps = this.tg.ps.filter(x => x !== f); this.push(); } return; }
    if (m.a === 'glass') { const i = this.gl.findIndex(q => q.id === (m.id | 0)); if (i < 0) return this.no(f, '이미 누가 주웠다'); const q = this.gl[i]; if (w.veh || w.dead || Math.hypot(w.x - q.x, w.z - q.z) > 5) return this.no(f, '너무 멀다'); this.gl.splice(i, 1); this.to(f, { a: 'aw', k: 'glass', amt: 0, it: 'glass' }); this.push(); return; }
    if (!c || (m.id | 0) !== c.id) return this.no(f, '이미 끝난 사건이다');
    if (w.veh || w.dead || w.inside || w.jail) return this.no(f, '걸어서 가까이 가야 한다');
    const d = Math.hypot(w.x - c.x, w.z - c.z);
    if (c.k === 'meteor' && m.c === 'mine') {
      if (c.ph !== 'cool') return this.no(f, '아직 너무 뜨겁다'); if (c.by) return this.no(f, '이미 누가 캤다'); if (d > 7) return this.no(f, '너무 멀다');
      c.by = f; this.award(f, 'meteor', c.big ? 12000 : 9000, 'meteor'); this.hostEnd(`${w.name}님이 ${c.big ? '큰 ' : ''}운석 조각을 캤다`); return;
    }
    if (c.k === 'van') {
      if (m.c === 'help') { if (d > 9) return this.no(f, '너무 멀다'); if (c.help.includes(f)) return this.no(f, '이미 도왔다'); if (c.help.length >= 4) return this.no(f, '일손이 충분하다'); if (c.took[f]) return this.no(f, '가방을 챙긴 사람은 보안업체가 거절했다');
        c.help.push(f); this.award(f, 'vanHelp', 3000); if (c.help.length >= 3) this.hostEnd(`보안업체가 현장을 수습했다 (도운 시민 ${c.help.length}명 · 사라진 가방 ${c.bags.filter(b => b.by).length}개)`); else this.push(); return; }
      if (m.c === 'bag') { const b = c.bags[m.i | 0]; if (!b || b.by) return this.no(f, '이미 누가 가져갔다'); if (Math.hypot(w.x - b.x, w.z - b.z) > 3.5) return this.no(f, '너무 멀다'); if ((c.took[f] | 0) >= 2) return this.no(f, '더는 들 수 없다'); if (c.help.includes(f)) return this.no(f, '수습을 도운 사람이 가방을 챙기면 말이 안 된다');
        b.by = 1; c.took[f] = (c.took[f] | 0) + 1; this.award(f, 'vanBag', b.a, null, { crime: 1 }); if (c.bags.every(q => q.by)) this.hostEnd('돈 가방이 모두 사라졌다 — 경찰이 수사 중'); else this.push(); return; }
    }
    if (c.k === 'parcel') {
      if (m.c === 'carry') { if (c.car) return this.no(f, '이미 누가 들고 갔다'); if (d > 4) return this.no(f, '너무 멀다'); c.car = f; c.left = Math.max(c.left, 200); this.push(); return; }
      if (m.c === 'deliver') { if (c.car !== f) return this.no(f, '들고 있는 택배가 없다'); if (Math.hypot(w.x - c.px, w.z - c.pz) > 14) return this.no(f, '우체국 앞에서 맡겨야 한다'); this.award(f, 'parcel', 3500); this.hostEnd(`${w.name}님이 주인 잃은 택배를 우체국에 맡겼다`); return; }
      if (m.c === 'open') { if (c.car ? c.car !== f : d > 4) return this.no(f, '너무 멀다'); const L = pick([[['food', 2]], [['drink', 2], ['water', 1]], [['duck', 1]], [['ebar', 2]], [['water', 3]], [['duck', 1], ['edrink', 1]]]); this.to(f, { a: 'open', loot: L }); this.hostEnd('누군가 택배를 몰래 뜯어 봤다…'); return; }
    }
  },
  hostTick(dt) {
    const H = this.H; const c = this.cur;
    if (c) {
      c.left -= dt;
      if (c.k === 'meteor') { c.age = (c.age || 0) + dt; if (c.ph === 'fall' && c.age >= 3.6) { c.ph = 'hot'; this.send({ t: 'ev2', a: 'fx', x: c.x, z: c.z }); this.impactFx(c.x, c.z); this.push(); } else if (c.ph === 'hot' && c.age >= 3.6 + c.hot) { c.ph = 'cool'; this.push(); } if (c.left <= 0) return this.hostEnd('운석은 천문연구소가 회수해 갔다'); }
      else if (c.k === 'van') { if (c.left <= 0) return this.hostEnd(`보안업체가 남은 가방을 회수했다 (도운 시민 ${c.help.length}명)`); }
      else if (c.k === 'parcel') { if (c.car) { const w = this.who(c.car); if (!w || w.dead || w.jail) return this.hostEnd('택배를 들고 가던 사람이 쓰러졌다 — 택배는 분실됐다'); c.x = w.x; c.z = w.z; } if (c.left <= 0) return this.hostEnd('택배는 결국 주인을 찾지 못했다'); }
      else if (c.k === 'thief') {
        const q = PEDS[c.pid]; if (!q || q.seed !== c.seed || q.state === 'dead' || q.state === 'parked') return this.hostEnd('소매치기가 골목으로 사라졌다');
        if (q._thief !== c.id && !c.by) { q._thief = c.id; q.state = 'flee'; q.timer = 999; } // 방장이 바뀌었을 때 이어받기
        c.x = q.x; c.z = q.z;
        if (!c.by) {
          let near = 1e9; for (const p of this.all()) { if (p.dead || p.inside) continue; const dd = Math.hypot(p.x - q.x, p.z - q.z); near = Math.min(near, dd); if (!p.veh && dd < 1.5) { this.thiefCaught(q, p.id); break; } }
          if (!c.by && (near > 170 || c.left <= 0)) return this.hostEnd('소매치기가 골목으로 사라졌다');
        } else if (c.left <= 0) return this.hostEnd(null);
      }
    } else if ((H.next -= dt) <= 0) { if (!this.hostStart()) H.next = 20; }
    // 뇌우: 비가 올 때 절반쯤은 천둥번개
    const rain = G.weather === 'rain'; if (rain !== H.wasRain) { H.wasRain = rain; this.storm = rain && Math.random() < 0.55 ? 1 : 0; this.push(); }
    if (this.storm && (G.rainAmt || 0) > 0.6 && (H.zap -= dt) <= 0) { H.zap = rnd(18, 45); this.hostZap(); }
    this.gl = this.gl.filter(q => (q.t = (q.t ?? 150) - dt) > 0);
    this.bountyTick(dt); this.tagTick(dt);
    if ((this._pT = (this._pT || 0) - dt) <= 0) this.push();
  },
  thiefCaught(q, by) {
    const c = this.cur; if (!c || c.by) return; c.by = by; c.left = 8; q._thief = null; q.state = 'surrender'; q.timer = 8; q.spd = 0; this.pedSay(q, '아이고, 잘못했어요!');
    const v = PEDS.find(o => o !== q && o.kind === 'civ' && o.state !== 'dead' && Math.hypot(o.x - q.x, o.z - q.z) < 25); if (v) this.pedSay(v, '고맙습니다! 제 지갑이에요!');
    this.award(by, 'thief', 6000); this.lg.push(`${this.nameOf(by)}님이 소매치기를 붙잡았다`); this.push();
  },
  // ---------- 벼락 ----------
  hostZap() {
    const P = this.outdoorPlayers(); if (!P.length) return; const p = pick(P); const near = Math.random() < 0.15; const a = Math.random() * TAU, r = near ? rnd(2, 4.5) : rnd(12, 70);
    const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; this.send({ t: 'ev2', a: 'zap', x: +x.toFixed(1), z: +z.toFixed(1) }); this.zapFx(x, z);
    if (Math.random() < 0.25 && terrainH(x, z) > LAND - 0.5 && this.gl.length < 3) { this.gl.push({ id: this.H.glId++, x: +x.toFixed(1), z: +z.toFixed(1), t: 150 }); this.push(); }
  },
  // ---------- 현상금 (★3 이상 30초) ----------
  bountyTick(dt) {
    const H = this.H; if ((this._bT = (this._bT || 0) - dt) > 0) return; this._bT = 1; let ch = false;
    const ps = this.all(); const seen = new Set();
    for (const p of ps) {
      seen.add(p.id); const b = this.bt.find(x => x.id === p.id);
      if (p.wanted >= 3 && !p.jail && !p.dead) { if (!H.ws.has(p.id)) H.ws.set(p.id, G.t); if (!b && G.t - H.ws.get(p.id) >= 30 && G.t > (H.btCool.get(p.id) || 0)) { this.bt.push({ id: p.id, n: p.name, amt: 3000 * Math.min(5, p.wanted), left: 240 }); this.lg.push(`현상금 수배: ${p.name} ${fmtMoney(3000 * Math.min(5, p.wanted))}`); ch = true; } else if (b) { const na = 3000 * Math.min(5, p.wanted); if (na !== b.amt) { b.amt = Math.max(b.amt, na); ch = true; } } }
      else { H.ws.delete(p.id); if (b) { this.bt = this.bt.filter(x => x !== b); H.btCool.set(p.id, G.t + 300); this.lg.push(p.jail ? `현상범 ${p.name} — 경찰에 체포됨` : `현상범 ${p.name} — 수배 해제`); ch = true; } }
    }
    for (const b of this.bt.slice()) { b.left -= 1; if (!seen.has(b.id)) { this.bt = this.bt.filter(x => x !== b); ch = true; continue; } if (b.left <= 0) { this.bt = this.bt.filter(x => x !== b); H.btCool.set(b.id, G.t + 600); this.lg.push(`${b.n}님이 현상금 추격을 따돌렸다`); ch = true; } }
    if (ch) this.push();
  },
  // 쓰러뜨린 사람(hunter)이 현상범(victim)을 제압 — 방장이 실제 오간 피해 기록(hitAck)으로만 판단
  hostDowned(victim, hunter) {
    if (!G.isHost || !this.H || !victim || !hunter || victim === hunter || /^n/.test(String(hunter))) return; const b = this.bt.find(x => x.id === victim); if (!b) return;
    const h = this.who(hunter); if (!h || h.wanted > 0) { this.bt = this.bt.filter(x => x !== b); this.H.btCool.set(victim, G.t + 300); this.lg.push(`현상범 ${b.n} 쓰러짐 (수배자끼리 싸움 — 현상금 없음)`); this.push(); return; }
    const pk = hunter + '|' + victim; const H = this.H; const hc = (H.hunt.get(hunter) || []).filter(t => G.t - t < 3600);
    this.bt = this.bt.filter(x => x !== b); H.btCool.set(victim, G.t + 600); H.ex.set(pk, G.t + 900);
    if (G.t < (H.pair.get(pk) || 0) || hc.length >= 3) { this.lg.push(`${h.name}님이 현상범 ${b.n}을 제압 (같은 상대·한도 초과 — 현상금 없음)`); this.push(); return; }
    H.pair.set(pk, G.t + 1800); hc.push(G.t); H.hunt.set(hunter, hc);
    this.award(hunter, 'bounty', b.amt); this.lg.push(`${h.name}님이 현상범 ${b.n}을 제압했다`); this.push();
  },
  // ---------- 술래잡기 (원하는 사람만 · 방장이 판정) ----------
  tagOpen(f, w) {
    const H = this.H; if (this.tg) return this.no(f, '이미 술래잡기가 열려 있다'); if (w.veh || w.inside || w.dead) return this.no(f, '밖에서 걸어 다닐 때 열 수 있다'); if (G.t < (H.openCool.get(f) || 0)) return this.no(f, '조금 뒤에 다시 열 수 있다');
    H.openCool.set(f, G.t + 120); this.tg = { id: ++this.seq, ph: 'join', x: +w.x.toFixed(1), z: +w.z.toFixed(1), left: 20, ps: [f], it: null, tt: {}, by: f, n: w.name }; this.push();
  },
  tagJoin(f, w, id) { const T = this.tg; if (!T || T.id !== id || T.ph !== 'join') return this.no(f, '모집이 끝났다'); if (T.ps.includes(f)) return; if (T.ps.length >= 12) return this.no(f, '자리가 다 찼다'); if (w.veh || Math.hypot(w.x - T.x, w.z - T.z) > 150) return this.no(f, '너무 멀다 (걸어서 150m 안)'); T.ps.push(f); this.push(); },
  tagTick(dt) {
    const T = this.tg; if (!T) return; T.left -= dt;
    if (T.ph === 'join') { if (T.left > 0) return; if (T.ps.length < 2) { this.tg = null; this.lg.push('술래잡기 — 사람이 모이지 않았다'); this.push(); return; } T.ph = 'run'; T.left = 150; T.it = pick(T.ps); T.nb = G.t + 3; T.prev = null; this.push(); return; }
    T.tt[T.it] = (T.tt[T.it] || 0) + dt; if ((this._gT = (this._gT || 0) - dt) > 0 && T.left > 0) return; this._gT = 0.2;
    const pos = {}; for (const id of T.ps.slice()) { const w = this.who(id); if (!w || w.dead || w.veh || w.inside || Math.hypot(w.x - T.x, w.z - T.z) > 140) { T.ps = T.ps.filter(x => x !== id); if (w) this.to(id, { a: 'note', s: w.veh ? '술래잡기 — 차를 타서 빠졌다' : '술래잡기 — 놀이 구역(140m)을 벗어나 빠졌다' }); continue; } pos[id] = w; }
    if (!T.ps.includes(T.it) && T.ps.length) { T.it = pick(T.ps); T.nb = G.t + 3; this.push(); }
    if (T.ps.length < 2 || T.left <= 0) return this.tagEnd();
    if (G.t > T.nb) { const a = pos[T.it]; for (const id of T.ps) { if (id === T.it || id === T.prev) continue; const b = pos[id]; if (a && b && Math.hypot(a.x - b.x, a.z - b.z) < 2.0) { T.prev = T.it; T.it = id; T.nb = G.t + 3; this.push(); break; } } }
  },
  tagEnd() {
    const T = this.tg; this.tg = null; if (!T) return; const ps = T.ps; let win = null, bt = 1e9; for (const id of ps) { const t = T.tt[id] || 0; if (t < bt) { bt = t; win = id; } }
    if (win && ps.length >= 2) { this.lg.push(`술래잡기 우승: ${this.nameOf(win)} (술래였던 시간 ${Math.round(bt)}초)`); for (const id of ps) this.to(id, { a: 'aw', k: 'tagEnd', amt: 0, win: id === win ? 1 : 0, n: ps.length });
      if (ps.length >= 3 && G.t > (this.H.tagCool.get(win) || 0)) { this.H.tagCool.set(win, G.t + 900); this.award(win, 'tag', 2000); } }
    this.push();
  },
  // ---------- 보상 받기 (모든 사람) ----------
  onAw(m) {
    const k = String(m.k || ''); const it = EV_ITEMS[m.it] ? m.it : null;
    if (k === 'tagEnd') { GOALS.gainXp(m.win ? 80 : 40); HEALTH.relax && HEALTH.relax(8, '술래잡기'); announce(m.win ? '술래잡기 우승!' : '술래잡기 끝', m.win ? `${m.n | 0}명 중 술래였던 시간이 가장 짧았다 · 경험치 +80` : '경험치 +40'); return; }
    if (k === 'glass') { this.addItem('glass', true); return; }
    let amt = clamp(Math.floor(+m.amt || 0), 0, EV_CAP[k] || 0);
    const today = LIFE2.today(); if (this.md !== today) { this.md = today; this.ma = 0; }
    let capped = false; if (amt > 0 && this.ma + amt > 100000) { amt = Math.max(0, 100000 - this.ma); capped = true; }
    this.ma += amt; ME.money += amt; if (amt) sfx('cash');
    const T = { meteor: ['운석 조각을 캤다!', '천문연구소 사례금'], vanHelp: ['현장 수습 완료', '서불 시큐리티 사례금 · 평판 +2'], vanBag: ['돈 가방을 챙겼다', '현금 가방 절도 — 경찰이 쫓는다'], thief: ['소매치기 검거!', '시민 포상금 · 평판 +3'], parcel: ['택배를 맡겼다', '우체국 사례금 · 평판 +3'], bounty: ['현상범 제압!', '서불리 경찰청 현상금'], tag: ['술래잡기 상금', '3명 이상 놀이 우승'] }[k] || ['보상', ''];
    announce(T[0], `${amt ? '+' + fmtMoney(amt) + ' · ' : ''}${T[1]}${m.sn > 1 ? ` · 연속 참여 ${m.sn}번째 +${(m.sn - 1) * 10}%` : ''}${capped ? ' · 오늘 사건 보상 한도(₩100,000)에 닿았다' : ''}`);
    if (k === 'vanBag') { addWanted(2); JOBS.crime('cashTheft'); }
    else { const rep = { vanHelp: 2, thief: 3, parcel: 3, meteor: 1, bounty: 2 }[k]; if (rep) REP.add(rep, EV_K[k] ? EV_K[k].n : '현상범 제압'); this.part++; this.best = Math.max(this.best, m.sn | 0); GOALS.gainXp(50); }
    LIFE2.ev('event', k); if (it) this.addItem(it, true); saveGame();
  },
  onOpen(m) {
    const L = Array.isArray(m.loot) ? m.loot.slice(0, 3) : []; const got = [];
    for (const r of L) { if (!Array.isArray(r)) continue; const k = String(r[0]), n = clamp(r[1] | 0, 1, 3); if (k === 'duck') { this.addItem('duck', false); got.push('고무 오리'); } else if (['food', 'water', 'drink', 'ebar', 'edrink'].includes(k)) { ME.inv[k] = (ME.inv[k] | 0) + n; got.push(`${(BAG_ITEMS[k] && BAG_ITEMS[k].n) || k} ${n}개`); } }
    announce('택배를 뜯어 봤다', got.join(' · ') || '빈 상자였다');
    const wit = PEDS.some(p => p.state !== 'dead' && p.state !== 'parked' && Math.hypot(p.x - ME.x, p.z - ME.z) < 22) || [...G.players.values()].some(rp => Math.hypot(rp.x - ME.x, rp.z - ME.z) < 25);
    if (wit) JOBS.crime('embezzle'); else REP.add(-3, '남의 택배를 뜯음'); saveGame();
  },
  // ---------- 희귀품 ----------
  addItem(k, quiet) { if (!EV_ITEMS[k]) return; this.items[k] = Math.min(99, (this.items[k] | 0) + 1); if (!quiet) toast(`희귀품: ${EV_ITEMS[k].n} — 폰 > 돌발 사건 > 희귀품 도감`, 3500); else toast(`${EV_ITEMS[k].n}을(를) 얻었다 — 희귀품 도감`, 3000); sfx('levelup'); saveGame(); },
  rare(k, p) {
    const today = LIFE2.today(); if (this.fd !== today) { this.fd = today; this.fn = 0; } if (this.fn >= 3) return; // 하루 3개까지 (반복 노가다 방지)
    if (Math.random() >= p * (G.t < this.luck ? 2 : 1)) return; this.fn++;
    const I = EV_ITEMS[k]; announce('희귀품 발견!', `${I.n} — 감정가 ${fmtMoney(I.v)} · 폰 > 돌발 사건 > 희귀품 도감`); this.items[k] = Math.min(99, (this.items[k] | 0) + 1); sfx('levelup'); saveGame();
  },
  on(name) {
    if (name === 'fish') this.rare('carp', 0.012); else if (name === 'wood') this.rare('amber', 0.015); else if (name === 'can') this.rare('coin', 0.02); else if (name === 'treasure') this.rare('ring', 0.1);
  },
  // ---------- 상호작용 (E) ----------
  interact(cand) {
    if (ME.vehicle || ME.dead || ME.jail || INTERIOR.cur) return; const c = this.cur;
    for (const q of this.gl) { const d = Math.hypot(q.x - ME.x, q.z - ME.z); if (d < 3) cand(d, { label: '번개 유리 줍기', key: 'E', fn: () => this.ask({ a: 'glass', id: q.id }) }); }
    if (!c) return; const d = Math.hypot(c.x - ME.x, c.z - ME.z);
    if (c.k === 'meteor' && d < 6 && !c.by) cand(d, { label: c.ph === 'cool' ? '운석 조각 캐기 (5초)' : '운석이 아직 뜨겁다 — 식을 때까지 기다리자', key: 'E', fn: () => { if (c.ph !== 'cool') { toast('지글지글… 아직 손댈 수 없다'); return; } JOBS.channel(5, '운석 캐는 중', () => this.ask({ a: 'claim', id: c.id, c: 'mine' })); } });
    if (c.k === 'van') {
      if (d < 7) cand(d + 0.5, { label: '사고 현장 수습 돕기 (6초 · 사례금)', key: 'E', fn: () => JOBS.channel(6, '현장 수습 중', () => this.ask({ a: 'claim', id: c.id, c: 'help' })) });
      c.bags.forEach((b, i) => { if (b.by) return; const db = Math.hypot(b.x - ME.x, b.z - ME.z); if (db < 2.6) cand(db, { label: '돈 가방 챙기기 (범죄 · 수배 ★2)', key: 'E', fn: () => { UI.openMenu('돈 가방', '남의 돈이다. 챙기면 현금 가방 절도로 수배된다.', [{ ic: '', t: '챙긴다 (범죄)', p: '', d: '수배 ★2 · 범죄 기록', fn: () => this.ask({ a: 'claim', id: c.id, c: 'bag', i }) }, { ic: '', t: '그만둔다', p: '', fn: () => { } }]); } }); });
    }
    if (c.k === 'parcel') {
      if (!c.car && d < 3) cand(d, { label: '주인 잃은 택배 살펴보기', key: 'E', fn: () => UI.openMenu('주인 잃은 택배', `받는 사람 이름이 빗물에 번져 안 보인다. 가까운 우체국(${whereTxt(c.px, c.pz)})에 맡기면 주인을 찾아 준다.`, [{ ic: '', t: '들고 가서 우체국에 맡기기', p: '', d: '사례금 ₩3,500 · 평판 +3', fn: () => this.ask({ a: 'claim', id: c.id, c: 'carry' }) }, { ic: '', t: '몰래 열어 보기', p: '', d: '뭐가 들었을지 모른다 · 누가 보면 점유이탈물 횡령', fn: () => this.ask({ a: 'claim', id: c.id, c: 'open' }) }]) });
      if (c.car === ME.id) { const dp = Math.hypot(c.px - ME.x, c.pz - ME.z); if (dp < 10) cand(dp, { label: '우체국에 택배 맡기기', key: 'E', fn: () => this.ask({ a: 'claim', id: c.id, c: 'deliver' }) }); }
    }
  },
  // ---------- 매 프레임 ----------
  tick(dt) {
    if (G.isHost) { this.hostInit(); try { this.hostTick(dt); } catch (e) { if (!this._he) { this._he = 1; console.error('evt host', e); } } }
    else { if (this.cur) this.cur.left -= dt; if (this.tg) this.tg.left -= dt; for (const b of this.bt) b.left -= dt; }
    this.viewTick(dt); this.hud(); this.tagInvite(); this.tagWatch(); this.street(dt);
    const c = this.cur; if (c && c.k === 'parcel' && c.car === ME.id && (!UI.waypoint || UI.waypoint._ev !== c.id + 0.5)) { UI.waypoint = { x: c.px, z: c.pz, label: '우체국에 택배 맡기기', _ev: c.id + 0.5 }; }
  },
  // ---------- 화면 위 안내 한 줄 ----------
  hud() {
    if ((this._hT = (this._hT || 0) - G.dt) > 0) return; this._hT = 0.25;
    let el = document.getElementById('evBan'); if (!el) { el = document.createElement('div'); el.id = 'evBan'; document.body.appendChild(el); }
    let t = '', col = '#ff8a3a'; const c = this.cur, a = anchorOf(ME), mm = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
    const T = this.tg, myB = this.bt.find(b => b.id === ME.id);
    if (T && T.ps.includes(ME.id)) { col = '#3ad08a'; t = T.ph === 'join' ? `<b>술래잡기</b> 모집 중 ${T.ps.length}명 · ${Math.ceil(T.left)}초 뒤 시작` : T.it === ME.id ? `<b>내가 술래!</b> 가까이 가서 터치 · ${mm(T.left)}` : `<b>술래잡기</b> 술래: ${escHtml(this.nameOf(T.it))} · ${Math.round(Math.hypot((this.who(T.it) || a).x - a.x, (this.who(T.it) || a).z - a.z))}m · ${mm(T.left)}`; }
    else if (myB) { col = '#ff4a5a'; t = `<b>내게 현상금 ${fmtMoney(myB.amt)}</b> · ${mm(myB.left)} 버티면 따돌린다`; }
    else if (c) {
      col = EV_K[c.k].c; const d = Math.round(Math.hypot(c.x - a.x, c.z - a.z)); let s = '';
      if (c.k === 'meteor') s = c.ph === 'fall' ? '떨어지는 중' : c.ph === 'hot' ? `식는 중 ${Math.max(0, Math.ceil(c.hot + 3.6 - (c.age || 0)))}초` : '캘 수 있다';
      else if (c.k === 'van') s = `가방 ${c.bags.filter(b => !b.by).length}개 · 도운 시민 ${c.help.length}/3`;
      else if (c.k === 'parcel') s = c.car ? (c.car === ME.id ? `우체국까지 ${Math.round(Math.hypot(c.px - a.x, c.pz - a.z))}m` : `${escHtml(this.nameOf(c.car))}님이 들고 가는 중`) : '도로에 떨어져 있다';
      else if (c.k === 'thief') s = c.by ? `${escHtml(this.nameOf(c.by))}님이 붙잡았다` : '도망치는 중';
      t = `<b>${EV_K[c.k].n}</b> ${escHtml(this.where(c.x, c.z))} ${d}m · ${s} · ${mm(c.left)}`;
    } else if (this.bt.length) { const b = this.bt[0]; const w = this.who(b.id); col = '#ff4a5a'; t = `<b>현상금 ${fmtMoney(b.amt)}</b> ${escHtml(b.n)}${w ? ' · ' + Math.round(Math.hypot(w.x - a.x, w.z - a.z)) + 'm' : ''} · 수배 없는 시민이 제압하면 지급`; }
    if (!t) { if (el.classList.contains('on')) el.classList.remove('on'); return; }
    if (el._t !== t) { el._t = t; el.innerHTML = `<i style="background:${col}"></i>${t}`; } if (!el.classList.contains('on')) el.classList.add('on');
  },
  tagInvite() {
    const T = this.tg; if (!T || T.ph !== 'join' || T.ps.includes(ME.id) || this._inv.has(T.id) || ME.vehicle || INTERIOR.cur) return;
    if (Math.hypot(T.x - ME.x, T.z - ME.z) > 150) return; this._inv.add(T.id);
    if (winOpen()) { toast(`${T.n}님이 술래잡기를 연다 — 폰 > 돌발 사건에서 참가`, 4000); return; }
    UI.openMenu('술래잡기 초대', `${escHtml(T.n)}님이 근처에서 술래잡기를 연다 · 2분 30초 · 술래였던 시간이 가장 짧은 사람이 우승 (3명 이상이면 상금 ₩2,000) · 차를 타거나 140m 밖으로 나가면 빠진다`, [{ ic: '', t: '참가', p: '', fn: () => this.ask({ a: 'tagJoin', id: T.id }) }, { ic: '', t: '안 함', p: '', fn: () => { } }]);
  },
  // ---------- 3D 표시 ----------
  V: null, labels: new Map(),
  mats() {
    if (this._m) return this._m;
    const glowTex = canvasTex(32, 128, x => { const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,.9)'); x.fillStyle = g; x.fillRect(0, 0, 32, 128); }, { repeat: false });
    this._m = { glowTex, pillar: new THREE.CylinderGeometry(1.2, 1.2, 60, 16, 1, true), rock: new THREE.IcosahedronGeometry(1, 1), ring: new THREE.RingGeometry(0.75, 1, 40), box: new THREE.BoxGeometry(1, 1, 1) };
    return this._m;
  },
  startView(e) {
    this.clearView(); const M = this.mats(); const g = new THREE.Group(); const y = groundHeight(e.x, e.z); g.position.set(e.x, y, e.z); scene.add(g); const V = this.V = { g, e, y, parts: {} };
    const pm = new THREE.MeshBasicMaterial({ color: new THREE.Color(EV_K[e.k].c), map: M.glowTex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const pil = new THREE.Mesh(M.pillar, pm); pil.position.y = 30; pil.renderOrder = 5; V.parts.pil = pil; if (e.k !== 'thief') g.add(pil);
    if (e.k === 'meteor') {
      const rm = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.95, metalness: 0.2, emissive: 0xff5a10, emissiveIntensity: 1.6, flatShading: true });
      const rock = new THREE.Mesh(M.rock, rm); rock.scale.set(e.big ? 1.3 : 0.9, e.big ? 0.95 : 0.7, e.big ? 1.15 : 0.85); rock.rotation.set(0.4, 1.1, 0.2); rock.position.y = 0.35; g.add(rock); V.parts.rock = rock;
      const cr = new THREE.Mesh(M.ring, new THREE.MeshBasicMaterial({ color: 0x1a120c, transparent: true, opacity: 0.8, depthWrite: false })); cr.rotation.x = -Math.PI / 2; cr.scale.setScalar(e.big ? 5 : 3.8); cr.position.y = 0.06; g.add(cr);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd8a0 })); ball.visible = false; scene.add(ball); V.parts.ball = ball;
      g.visible = e.ph !== 'fall';
    } else if (e.k === 'van') {
      const body = new THREE.Group(); body.rotation.y = e.yaw || 0; body.rotation.z = 0.12; g.add(body);
      const sm = new THREE.MeshStandardMaterial({ color: 0x5a6672, roughness: 0.45, metalness: 0.55 }); const dk = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6 });
      const b1 = new THREE.Mesh(M.box, sm); b1.scale.set(2.2, 2.3, 4.0); b1.position.set(0, 1.55, -0.6); body.add(b1);
      const b2 = new THREE.Mesh(M.box, sm); b2.scale.set(2.1, 1.5, 1.5); b2.position.set(0, 1.15, 2.1); body.add(b2);
            const wh = new THREE.Mesh(M.box, dk); wh.scale.set(2.3, 0.7, 4.6); wh.position.set(0, 0.35, 0.2); body.add(wh);
      const lamp = new THREE.Mesh(M.box, new THREE.MeshBasicMaterial({ color: 0xff9a20 })); lamp.scale.set(0.5, 0.18, 0.3); lamp.position.set(0, 2.78, -0.6); body.add(lamp); V.parts.lamp = lamp;
      const bm = new THREE.MeshStandardMaterial({ color: 0x3a4a2a, roughness: 0.85, emissive: 0x203010, emissiveIntensity: 0.5 });
      const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.42, 0.32), bm, 5); inst.frustumCulled = false; scene.add(inst); V.parts.bags = inst; this.bagsUpd();
    } else if (e.k === 'parcel') {
      const pm2 = new THREE.MeshStandardMaterial({ color: 0xb8864a, roughness: 0.9 }); const bx = new THREE.Mesh(M.box, pm2); bx.scale.set(0.8, 0.55, 0.6); bx.position.y = 0.3; bx.rotation.y = 0.5; g.add(bx); V.parts.box = bx;
      const tp = new THREE.Mesh(M.box, new THREE.MeshStandardMaterial({ color: 0xd8d0b0, roughness: 0.6 })); tp.scale.set(0.82, 0.57, 0.12); tp.position.y = 0.3; tp.rotation.y = 0.5; g.add(tp); V.parts.tape = tp;
    }
    if (e.k === 'meteor' && e.ph === 'fall' && (e.age || 0) < 3.5) V.fall = { t: e.age || 0, sx: Math.sin(e.sa || 0) * 520, sz: Math.cos(e.sa || 0) * 520 };
  },
  bagsUpd() { const V = this.V; if (!V || !V.parts.bags) return; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(); V.e.bags.forEach((b, i) => { p.set(b.x, groundHeight(b.x, b.z) + 0.22, b.z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.3); s.setScalar(b.by ? 0 : 1); m.compose(p, q, s); V.parts.bags.setMatrixAt(i, m); }); V.parts.bags.instanceMatrix.needsUpdate = true; },
  clearView() { const V = this.V; if (!V) return; scene.remove(V.g); if (V.parts.ball) scene.remove(V.parts.ball); if (V.parts.bags) scene.remove(V.parts.bags); this.V = null; },
  label(key, txt, bg, x, y, z) {
    let L = this.labels.get(key); if (!L || L.txt !== txt) { if (L) disposeSprite(L.s); const s = textSprite(txt, '#fff', bg, 40); s.material.depthTest = false; s.renderOrder = 20; scene.add(s); L = { s, txt, base: s.scale.clone() }; this.labels.set(key, L); }
    L.s.position.set(x, y, z); L.seen = true; const d = Math.hypot(camera.position.x - x, camera.position.z - z); L.s.scale.copy(L.base).multiplyScalar(clamp(d / 14, 1, 9)); L.s.visible = d < 600;
  },
  viewTick(dt) {
    const V = this.V; const c = this.cur;
    if (V && c) {
      const t = performance.now() / 1000; if (V.parts.pil) { V.parts.pil.material.opacity = 0.35 + Math.sin(t * 2) * 0.12; const d = Math.hypot(camera.position.x - c.x, camera.position.z - c.z); V.parts.pil.visible = d > 25 && d < 1500; }
      if (c.k === 'meteor') {
        if (V.fall) { V.fall.t += dt; const k = clamp(V.fall.t / 3.6, 0, 1); const b = V.parts.ball; b.visible = k < 1; const bx = c.x + V.fall.sx * (1 - k), by = V.y + 420 * (1 - k) * (1 - k * 0.25), bz = c.z + V.fall.sz * (1 - k); b.position.set(bx, by, bz);
          for (let i = 0; i < 4; i++) FX.emit(true, bx + rnd(-1, 1), by + rnd(-1, 1), bz + rnd(-1, 1), rnd(-2, 2), rnd(-2, 2), rnd(-2, 2), 1.2, 3.5, 7, 1, 0.55, 0.2, 1, 0, 0.5);
          if (k >= 1) { V.fall = null; V.g.visible = true; } }
        else V.g.visible = true;
        if (V.parts.rock) { const hot = c.ph !== 'cool'; V.parts.rock.material.emissiveIntensity = hot ? 1.4 + Math.sin(t * 6) * 0.4 : 0.35 + Math.sin(t * 2) * 0.15; if (hot && Math.random() < dt * 8) FX.emit(false, c.x + rnd(-1, 1), V.y + 1, c.z + rnd(-1, 1), rnd(-0.3, 0.3), rnd(1, 2), rnd(-0.3, 0.3), 2.5, 1, 3, 0.35, 0.33, 0.32, 0.5, -0.2, 0.5); }
      } else if (c.k === 'van') { this.label('van', '서불 시큐리티 현금 수송차', 'rgba(20,60,110,.9)', c.x, V.y + 3.6, c.z); if (V.parts.lamp) V.parts.lamp.visible = Math.floor(t * 3) % 2 === 0; if (Math.random() < dt * 6) FX.emit(false, c.x + rnd(-0.5, 0.5), V.y + 2, c.z + rnd(-0.5, 0.5), rnd(-0.3, 0.3), rnd(1, 2.2), rnd(-0.3, 0.3), 3, 0.8, 3, 0.3, 0.3, 0.32, 0.5, -0.2, 0.4); const tk = c.bags.map(b => b.by).join(); if (V._bk !== tk) { V._bk = tk; this.bagsUpd(); } }
      else if (c.k === 'parcel') { const car = !!c.car; if (V.parts.box) V.parts.box.visible = V.parts.tape.visible = !car; V.parts.pil.visible = V.parts.pil.visible && !car; if (car) { const w = c.car === ME.id ? ME : G.players.get(c.car); if (w) this.label('pc', '택배 든 사람', 'rgba(150,110,20,.9)', w.x, (w.y || 0) + 2.6, w.z); } }
      else if (c.k === 'thief') { const q = PEDS[c.pid]; if (q && q.state !== 'parked') this.label('th', c.by ? '붙잡힌 소매치기' : '소매치기', 'rgba(200,30,45,.92)', q.x, (q.y || 0) + 2.5, q.z); }
    }
    for (const b of this.bt) { if (b.id === ME.id) continue; const rp = G.players.get(b.id); if (rp) this.label('b' + b.id, `현상금 ${fmtMoney(b.amt)}`, 'rgba(170,20,35,.9)', rp.x, (rp.y || 0) + 2.75, rp.z); }
    const T = this.tg; if (T && T.ph === 'run' && T.it && T.it !== ME.id && T.ps.includes(ME.id)) { const rp = G.players.get(T.it); if (rp) this.label('tg', '술래', 'rgba(30,140,90,.92)', rp.x, (rp.y || 0) + 2.75, rp.z); }
    for (const q of this.gl) this.label('gl' + q.id, '번개 유리', 'rgba(60,90,160,.85)', q.x, groundHeight(q.x, q.z) + 0.8, q.z);
    for (const [k, L] of this.labels) { if (!L.seen) { disposeSprite(L.s); this.labels.delete(k); } else L.seen = false; }
    if (this._bolt) { this._bolt.t -= dt; this._bolt.m.visible = this._bolt.t > 0 && Math.floor(this._bolt.t * 30) % 3 !== 0; if (this._bolt.t <= -0.1) { scene.remove(this._bolt.m); this._bolt.m.geometry.dispose(); this._bolt = null; } }
  },
  impactFx(x, z) {
    const y = groundHeight(x, z); const d = Math.hypot(ME.x - x, ME.z - z);
    for (let i = 0; i < 60; i++) FX.emit(false, x, y + 0.5, z, rnd(-9, 9), rnd(3, 14), rnd(-9, 9), rnd(1.5, 3), 1, 4, 0.35, 0.28, 0.22, 0.9, 9, 0.6);
    for (let i = 0; i < 30; i++) FX.emit(true, x, y + 0.5, z, rnd(-14, 14), rnd(4, 18), rnd(-14, 14), 0.8, 1.2, 0.2, 1, 0.6, 0.2, 1, 12, 0.3);
    if (FX.boom) { FX.boom.position.set(x, y + 4, z); FX.boomT = 1.2; } sfx('explode', x, z, 1.5);
    if (d < 400 && !INTERIOR.cur) CAM.shake = Math.min(0.8, CAM.shake + 0.6 * (1 - d / 400));
    if (d < 9 && !ME.vehicle && !INTERIOR.cur) ME.knock((ME.x - x) / (d || 1) * 6, (ME.z - z) / (d || 1) * 6);
  },
  zapFx(x, z) {
    const y = groundHeight(x, z); const d = Math.hypot(ME.x - x, ME.z - z); if (d > 2500) return;
    const P = []; let px = x, pz = z, py = y + 260; const segs = 16; for (let i = 0; i < segs; i++) { const ny = py - (py - y) / (segs - i); const nx = px + rnd(-6, 6), nz = pz + rnd(-6, 6); P.push(px, py, pz, i === segs - 1 ? x : nx, i === segs - 1 ? y : ny, i === segs - 1 ? z : nz); if (i === 6 || i === 10) { P.push(nx, ny, nz, nx + rnd(-25, 25), ny - rnd(20, 40), nz + rnd(-25, 25)); } px = nx; py = ny; pz = nz; }
    if (this._bolt) { scene.remove(this._bolt.m); this._bolt.m.geometry.dispose(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const m = new THREE.LineSegments(g, this._boltM || (this._boltM = new THREE.LineBasicMaterial({ color: 0xe8f0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))); m.frustumCulled = false; scene.add(m); this._bolt = { m, t: 0.28 };
    for (let i = 0; i < 24; i++) FX.emit(true, x, y + 0.3, z, rnd(-6, 6), rnd(1, 8), rnd(-6, 6), 0.5, 0.6, 0.1, 0.8, 0.85, 1, 1, 10, 0.3);
    if (FX.boom) { FX.boom.position.set(x, y + 6, z); FX.boomT = 0.5; }
    if (!INTERIOR.cur) { let f = document.getElementById('evFlash'); if (!f) { f = document.createElement('div'); f.id = 'evFlash'; document.body.appendChild(f); } f.style.transition = 'none'; f.style.opacity = String(clamp(0.55 - d / 3000, 0.12, 0.55)); requestAnimationFrame(() => { f.style.transition = 'opacity .45s'; f.style.opacity = '0'; }); }
    // 천둥: 소리는 초속 340m — 멀수록 늦게, 작게
    const c = AU.ctx; if (c) { const t0 = c.currentTime + Math.min(6, d / 340); const v = clamp(1.3 - d / 2000, 0.15, 1.3); AU.noiseHit(t0, 2.6, 220, 0.4, v, 0); AU.tone(t0, 1.6, 70, 28, v * 0.8, 0); if (d < 200) AU.noiseHit(t0, 0.25, 2600, 0.8, v * 0.7, 0); }
    if (d < 4.5 && !INTERIOR.cur) {
      if (ME.vehicle) toast('바로 옆에 벼락! — 차 안이라 무사했다 (차체가 전기를 흘려보낸다)', 4000);
      else if (!ME.dead) { const dm = Math.min(12, Math.max(0, ME.hp - 20)); if (dm > 0) ME.takeDamage(dm, 'lightning', 'boom'); ME.knock((ME.x - x) / (d || 1) * 7, (ME.z - z) / (d || 1) * 7); ME.char && ME.char.say('으아아악!', 2.5); toast('벼락이 바로 옆에 떨어졌다! 머리카락이 쭈뼛 선다', 3500); }
    }
  },
  // ---------- 거리의 소소한 사건 (나만 겪는 · 돈 없음) ----------
  street(dt) {
    if ((this._sT = (this._sT || 0) - dt) > 0 || ME.dead || ME.jail || ME.vehicle || INTERIOR.cur || !LIFE2.playing()) return; this._sT = 1;
    const r = regionAt(ME.x, ME.z); const moving = ME.spd > 0.5; this._sec = (this._sec || 0) + 1;
    // 비둘기 (광장·서불리 · 아주 드물게) → 행운 5분
    if ((r === 'plaza' || r === 'seoburi') && this._sec % 30 === 0 && Math.random() < 0.012 && G.t > (this._pg || 0)) { this._pg = G.t + 1800; this.luck = G.t + 300; ME.char && ME.char.say('으악, 비둘기가…!', 3); toast('머리 위로 비둘기가 실례를 했다… 행운이 온다던데? (5분 동안 희귀품 확률 2배)', 5000); this.npcLine('어머, 괜찮으세요? 그거 행운이래요!'); }
    // 빗길 미끄러짐 (전력 질주 중)
    if (G.weather === 'rain' && (G.rainAmt || 0) > 0.6 && ME.spd > 7 && ME.grounded && Math.random() < 0.004 && G.t > (this._sl || 0)) { this._sl = G.t + 120; ME.knock(Math.sin(ME.yaw) * 3, Math.cos(ME.yaw) * 3); ME.char && ME.char.say('으앗!', 2); toast('빗길에 미끄러졌다!', 2200); setTimeout(() => this.npcLine(pick(['괜찮으세요?!', '푸흡… 아, 죄송해요. 괜찮아요?', '비 오는 날엔 천천히 걸어요!'])), 700); }
    // 네잎클로버 (풀밭 걷기)
    if ((r === 'disanbay' || r === 'plaza') && moving && roadDistAt(ME.x, ME.z) > 8 && this._sec % 20 === 0) this.rare('clover', 0.004);
    // NPC가 내 모습에 반응한다
    if (this._sec % 7 === 0 && Math.random() < 0.45) {
      let s = null; const c = this.cur;
      if (ME.wanted >= 2) s = pick(['저 사람… 뉴스에 나온 수배범 아니야?', '눈 마주치지 마…', '경찰 불러야 하나?']);
      else if (c && Math.hypot(c.x - ME.x, c.z - ME.z) < 400) s = { meteor: '방금 그거 봤어요? 하늘에서 불덩이가!', van: '저기 현금 수송차가 넘어졌대요!', thief: '방금 소매치기가 이쪽으로 뛰어갔어요!', parcel: '길에 택배 상자 떨어진 거 봤어요?' }[c.k];
      else if (ME.dance >= 0) s = pick(['춤 잘 추시네요!', '오, 나도 같이 춰도 돼요?']);
      else if (G.weather === 'rain' && (G.rainAmt || 0) > 0.6) s = pick(['우산도 없이 다니세요?', '비 쫄딱 맞으셨네…']);
      else if (typeof NEEDS !== 'undefined' && NEEDS.on_() && NEEDS.h < 20) s = '배에서 꼬르륵 소리 나는데요?';
      else if (ME.money >= 1000000 && Math.random() < 0.4) s = '저 사람한테서 부자 냄새가 나…';
      else if (typeof ENV !== 'undefined' && ENV.night > 0.6 && Math.random() < 0.4) s = '이 시간에 산책하세요?';
      if (s) this.npcLine(s);
    }
    // 춤추면 근처 시민이 따라 춘다
    if (ME.dance >= 0) { this._dn = (this._dn || 0) + 1; if (this._dn === 3 && G.t > (this._dj || 0)) { this._dj = G.t + 25; let n = 0; for (const p of PEDS) { if (n >= 2) break; if (p.kind === 'civ' && (p.state === 'walk' || p.state === 'idle') && Math.hypot(p.x - ME.x, p.z - ME.z) < 10 && Math.random() < 0.6) { pedAction(p, 'dance', Math.floor(Math.random() * 8)); n++; } } if (n) toast(`근처 시민 ${n}명이 따라 춤춘다`, 2200); } } else this._dn = 0;
  },
  npcLine(s) { let best = null, bd = 9; for (const p of PEDS) { if (p.kind !== 'civ' || p.state === 'dead' || p.state === 'parked' || !p.char || (p._ln || 0) > G.t) continue; const d = Math.hypot(p.x - ME.x, p.z - ME.z); if (d < bd) { bd = d; best = p; } } if (best) { best._ln = G.t + 40; best.char.say(s, 3.5); } },
  // ---------- 폰 앱 ----------
  phone() { const c = this.cur; return { ic: '', t: '돌발 사건', p: 0, d: c ? `지금: ${EV_K[c.k].n}` : this.bt.length ? `현상금 수배 ${this.bt.length}명` : '사건 · 현상금 · 술래잡기 · 희귀품 도감', fn: () => setTimeout(() => this.open(), 30) }; },
  open() {
    const c = this.cur, a = anchorOf(ME); const L = [];
    if (c) L.push({ ic: '', t: `지금: ${EV_K[c.k].n}`, p: '', d: `${this.where(c.x, c.z)} · ${whereTxt(c.x, c.z)} · 남은 ${Math.max(0, Math.ceil(c.left))}초 · 누르면 길안내`, fn: () => { UI.waypoint = { x: c.x, z: c.z, label: EV_K[c.k].n, _ev: c.id }; toast('길안내 시작'); } });
    else L.push({ ic: '', t: '지금은 조용하다', p: '', d: '사건은 예고 없이 일어난다 — 유성 · 현금 수송차 사고 · 소매치기 · 주인 잃은 택배', dis: true, disMsg: '곧 무슨 일이 생길지도' });
    for (const b of this.bt) { const w = this.who(b.id); L.push({ ic: '', t: `현상금 ${fmtMoney(b.amt)} — ${b.n}`, p: '', d: `${w ? whereTxt(w.x, w.z) : ''} · ${Math.ceil(b.left)}초 · 수배 없는 시민이 제압하면 경찰청이 지급 (같은 상대는 30분에 한 번 · 시간당 3번)`, dis: b.id === ME.id, disMsg: '내게 걸린 현상금이다', fn: () => { if (w) { UI.waypoint = { x: w.x, z: w.z, label: '현상범' }; toast('현상범 위치 표시 (계속 움직인다)'); } } }); }
    const T = this.tg; L.push(T ? { ic: '', t: T.ph === 'join' ? `술래잡기 참가 (${T.ps.length}명 모집 중)` : `술래잡기 진행 중 (${T.ps.length}명)`, p: '', d: T.ps.includes(ME.id) ? '참가 중 · 누르면 그만두기' : T.ph === 'join' ? `${whereTxt(T.x, T.z)} · 150m 안에서 걸어서` : '이번 판이 끝나면 다시 열 수 있다', fn: () => { if (T.ps.includes(ME.id)) this.ask({ a: 'tagLeave' }); else if (T.ph === 'join') this.ask({ a: 'tagJoin', id: T.id }); } } : { ic: '', t: '술래잡기 열기', p: '', d: '근처(150m) 사람에게 초대 · 2분 30초 · 3명 이상이면 우승 상금 ₩2,000 (15분에 한 번)', fn: () => { if (!G.online || !G.players.size) { toast('같이 놀 사람이 있어야 한다'); return; } this.ask({ a: 'tagOpen' }); toast('술래잡기 모집을 열었다 (20초)'); } });
    const own = Object.keys(EV_ITEMS).filter(k => this.items[k]).length;
    L.push({ ic: '', t: `희귀품 도감 ${own}/${Object.keys(EV_ITEMS).length}`, p: '', d: `오늘 찾은 희귀품 ${this.fd === LIFE2.today() ? this.fn : 0}/3 · ${G.t < this.luck ? '행운 중 (확률 2배)' : '낚시·벌목·빈 캔·보물·풀밭·사건에서'}`, fn: () => setTimeout(() => this.book(), 30) });
    L.push({ ic: '', t: '오늘의 사건 기록', p: '', d: this.lg.length ? this.lg[this.lg.length - 1] : '아직 없다', fn: () => setTimeout(() => UI.openMenu('사건 기록', '이 방에서 일어난 일', (this.lg.length ? this.lg.slice().reverse() : ['아직 없다']).map(s => ({ ic: '', t: s, p: '', dis: true, disMsg: s })).concat([{ ic: '', t: '돌아가기', p: '', fn: () => setTimeout(() => this.open(), 30) }])), 30) });
    L.push({ ic: '', t: `내 기록: 사건 보상 ${this.part}번 · 최고 연속 ${this.best}`, p: '', d: '사건 3개 안에 또 참여하면 연속 보너스 +10%씩 (최대 +30%) · 하루 사건 보상 한도 ₩100,000', dis: true, disMsg: '부지런히 다녀 보자' });
    UI.openMenu('돌발 사건', '도시에서 예고 없이 벌어지는 일들', L);
  },
  book() {
    const L = Object.entries(EV_ITEMS).map(([k, I]) => { const n = this.items[k] | 0; return { ic: '', t: n ? `${I.n} x${n}` : '??? (아직 못 찾았다)', p: '', d: n ? `${I.d}${I.v ? ' · 감정가 ' + fmtMoney(I.v) : ''}` : I.d, dis: !n || !I.v, disMsg: !n ? '어딘가에 있다' : '팔 수 없는 기념품', fn: () => setTimeout(() => this.sell(k), 30) }; });
    UI.openMenu('희귀품 도감', '수집가 앱으로 팔 수 있다 (택배비 10%)', L.concat([{ ic: '', t: '돌아가기', p: '', fn: () => setTimeout(() => this.open(), 30) }]));
  },
  sell(k) { const I = EV_ITEMS[k]; if (!I || !I.v || !(this.items[k] > 0)) return; const v = Math.round(I.v * 0.9); UI.openMenu(`${I.n} 팔기`, `수집가 앱 · 택배비 10% 빼고 ${fmtMoney(v)}`, [{ ic: '', t: `팔기 (+${fmtMoney(v)})`, p: '', fn: () => { if (!(this.items[k] > 0)) return; this.items[k]--; ME.money += v; sfx('cash'); toast(`${I.n}을(를) 팔았다 +${fmtMoney(v)}`); saveGame(); setTimeout(() => this.book(), 30); } }, { ic: '', t: '그만두기', p: '', fn: () => setTimeout(() => this.book(), 30) }]); },
});
// ---------- 기존 시스템에 끼워 넣기 ----------
{
  const st = document.createElement('style'); st.textContent = `
#evBan{display:none;align-items:center;gap:8px;padding:6px 14px;border-radius:12px;background:linear-gradient(180deg,rgba(18,22,36,.88),rgba(10,13,22,.86));border:1px solid rgba(255,255,255,.14);color:#e8ecf6;font:700 13px 'Noto Sans KR',sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.4);pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;backdrop-filter:blur(6px)}
#evBan.on{display:flex}#evBan i{flex:0 0 9px;height:9px;border-radius:50%;box-shadow:0 0 10px currentColor;animation:evPulse 1.2s infinite}#evBan b{color:#fff;font-weight:900}
@keyframes evPulse{50%{opacity:.35}}
#topStack>#evBan,#midTop>#evBan{order:3}
body.touch #evBan{font-size:11.5px;padding:5px 10px}
#evFlash{position:fixed;inset:0;background:#eef4ff;pointer-events:none;z-index:5;opacity:0}`; document.head.appendChild(st);
  if (typeof LAYOUT !== 'undefined' && !LAYOUT.ids.includes('evBan')) LAYOUT.ids.splice(3, 0, 'evBan');
  // 소매치기: 지쳐 가는 도주 (처음엔 빠르다가 점점 느려진다 · 가장 가까운 추격자를 피해 달린다)
  const _pf = pedFlee; pedFlee = function (p, dt) {
    if (!p._thief) return _pf.apply(this, arguments);
    p._tT = (p._tT || 0) + dt; p.spd = lerp(8.4, 6.0, clamp(p._tT / 50, 0, 1)); let nx = null, nd = 1e9; for (const q of EVT.all()) { if (q.inside) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < nd) { nd = d; nx = q; } }
    if (nx) { p.fx = nx.x; p.fz = nx.z; } const dx = p.x - (p.fx ?? p.x + 1), dz = p.z - (p.fz ?? p.z); p.yaw = dampAng(p.yaw, Math.atan2(dx, dz) + Math.sin(G.t * 1.7 + p.id) * 0.5, 4, dt);
    const ox = p.x, oz = p.z; p.x += Math.sin(p.yaw) * p.spd * dt; p.z += Math.cos(p.yaw) * p.spd * dt; const r = resolveCircle(p.x, p.z, 0.3, p.y, 1.7); if (r.hit) p.yaw += Math.PI * 0.6 * (p.id % 2 ? 1 : -1); p.x = r.x; p.z = r.z;
    if (terrainH(p.x, p.z) < LAND - 0.5) { p.x = ox; p.z = oz; p.yaw += Math.PI * 0.7; } p.y = groundHeight(p.x, p.z, p.y + 1);
  };
  // 소매치기를 때리면: 수배 대신 붙잡힘 (시민 체포) — 방장에서만 판정
  const _pd = pedDamage; pedDamage = function (p, amt, from) {
    if (p && p._thief && EVT.cur && EVT.cur.k === 'thief' && EVT.cur.pid === p.id) { if (G.isHost && from && !/^n/.test(String(from))) EVT.thiefCaught(p, String(from)); return; }
    if (p && p.state === 'surrender' && EVT.cur && EVT.cur.k === 'thief' && EVT.cur.pid === p.id) return; // 이미 붙잡힌 사람을 때리면 안 된다
    return _pd.apply(this, arguments);
  };
  // 현상범 제압 판정: 쓰러진 사람(hitAck dead)이 보낸 기록 · 방장이 쓰러진 경우
  LIFE2.wrap(POLICE, 'hostSee', null, (r, args) => { const m = args[0], src = args[1]; if (m && m.t === 'hitAck' && m.dead && src) EVT.hostDowned(String(src), String(m.a || m.to || '')); });
  LIFE2.wrap(POLICE, 'hostSelfHit', null, (r, args) => { if (ME.dead) EVT.hostDowned(ME.id, String(args[0] || '')); });
  // 정당한 현상금 집행은 신고해도 무혐의
  LIFE2.wrap(POLICE, 'hostReport', (a, v) => { const H = EVT.H; if (!H) return; const k = String(a) + '|' + String(v); if ((H.ex.get(k) || 0) > G.t) { H.ex.delete(k); const s = '수사 결과: 현상금 집행(정당한 제압)으로 확인돼 무혐의 처리됐다'; if (v === ME.id) toast(s, 4500); else EVT.to(String(v), { a: 'note', s }); return false; } });
  // 지도 표시
  LIFE2.wrap(JOBS, 'drawMini', null, (r, args) => { const [x, toS, clampS] = args; const c = EVT.cur; if (c) { const s = clampS(toS(c.x, c.z)); mapBadge(x, 'evt', s[0], s[1], 15, '!'); } for (const b of EVT.bt) { if (b.id === ME.id) continue; const w = EVT.who(b.id); if (w) { const s = clampS(toS(w.x, w.z)); mapBadge(x, 'evb', s[0], s[1], 14); } } const T = EVT.tg; if (T && T.ph === 'join' && !T.ps.includes(ME.id)) { const s = clampS(toS(T.x, T.z)); mapBadge(x, 'evg', s[0], s[1], 14); } });
  LIFE2.wrap(JOBS, 'drawBig', null, (r, args) => { const [x, P] = args; const c = EVT.cur; if (c) { const s = P(c.x, c.z); mapBadge(x, 'evt', s[0], s[1], 20, EV_K[c.k].n); } for (const b of EVT.bt) { const w = EVT.who(b.id); if (w && b.id !== ME.id) { const s = P(w.x, w.z); mapBadge(x, 'evb', s[0], s[1], 18, '현상금'); } } });
  // 네트워크: 사건 상태·보상은 방장만 보낼 수 있다 · 중계하지 않는다
  if (typeof HOST_ONLY !== 'undefined') HOST_ONLY.add('ev2'); if (typeof NO_RELAY !== 'undefined') { NO_RELAY.add('ev2'); NO_RELAY.add('ev2q'); }
}
if (window.__SBC) Object.assign(window.__SBC, { EVT, EV_CAP });
