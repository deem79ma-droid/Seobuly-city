// @v 2026102402
// ================= 2차 H. 집 · 부동산 (65~78) =================
// 수납장 · 냉장고 · 샤워 · 집에서 요리 · 재택 근무 · 월세 · 세입자 · 시세 · 부동산 앱 · 집 초대 · 온라인 쇼핑 · 택배 · 도어락 · 이사
const ST_KEYS = { box: ['medkit', 'wood', 'repairkit', 'jerry', 'hay', 'rod'], fridge: ['food', 'water', 'drink', 'ebar', 'edrink', 'meat', 'fish'] };
const ST_NAME = k => (BAG_ITEMS[k] && BAG_ITEMS[k].n) || (BAG_INFO[k] && BAG_INFO[k][0]) || k;
const ST_CAP = { apartment: 20, house: 30, villa: 40, home: 15, plot: 40 };
const SHOP_ITEMS = [['food', 1500], ['water', 1000], ['drink', 2000], ['ebar', 1500], ['edrink', 2500], ['medkit', 8000]];
const REMOTE_JOB = { lawyer: [900, '서면 작성'], civil: [700, '민원 처리'], statoff: [800, '통계 분석'], realtor: [700, '매물 정리'], reporter: [600, '기사 마감'] };
const HOME = LIFE2.reg({
  key: 'home', st: {}, dl: {}, ten: {}, rent: null, guest: {}, parcels: [], _t: 0, _door: null, _showerT: 0, _remoteT: 0, _remoteN: 0, _remoteD: 0, sid: 1,
  load(v) {
    v = v || {}; const N = LIFE2.num; this.st = {}; const ok = new Set([...ST_KEYS.box, ...ST_KEYS.fridge]);
    if (v.st && typeof v.st === 'object') for (const [h, o] of Object.entries(v.st).slice(0, 12)) { if (!o || typeof o !== 'object') continue; const q = {}; for (const [k, n] of Object.entries(o)) if (ok.has(k) && n > 0) q[k] = N(n, 0, 99) | 0; this.st[String(h).slice(0, 12)] = q; }
    this.dl = {}; if (v.dl && typeof v.dl === 'object') for (const [h, l] of Object.entries(v.dl).slice(0, 12)) this.dl[h] = N(l, 0, 2) | 0;
    this.ten = {}; if (v.ten && typeof v.ten === 'object') for (const [h, t] of Object.entries(v.ten).slice(0, 2)) this.ten[h] = N(t, 0, 600) | 0;
    this.rent = v.rent && Number.isFinite(+v.rent.b) ? { b: +v.rent.b, left: N(v.rent.left, 0, 1440 * 3) } : null;
    this.parcels = Array.isArray(v.parcels) ? v.parcels.slice(0, 3).filter(p => p && SHOP_ITEMS.some(s => s[0] === p.k)).map(p => ({ k: p.k, n: N(p.n, 1, 10) | 0, at: N(p.at, 0, 200), b: Number.isFinite(+p.b) ? +p.b : -1, id: this.sid++ })) : [];
    this._remoteN = N(v.rn, 0, 5) | 0; this._remoteD = N(v.rd, 0, 1e6) | 0;
  },
  save() { return { st: this.st, dl: this.dl, ten: this.ten, rent: this.rent ? { b: this.rent.b, left: Math.round(this.rent.left) } : null, parcels: this.parcels.map(p => ({ k: p.k, n: p.n, at: Math.round(p.at), b: p.b })), rn: this._remoteN, rd: this._remoteD }; },
  hid(b) { return b.plot ? 'p' + b.plot.id : String(b.id); },
  own(b) { if (!b) return false; if (b.plot) return b.plot.owner === ME.id; return b.kind === 'home' || HOUSE.keys().includes(b.id); },
  cap(b) { return b.plot ? ST_CAP.plot : (ST_CAP[b.kind] || 20); },
  myHouses() { const L = []; for (const id of HOUSE.keys()) { const b = BUILDINGS[id]; if (b) L.push(b); } return L; },
  // ---------- 수납장 · 냉장고 (65·66) ----------
  storage(b, kind) {
    const h = this.hid(b); const S = this.st[h] || (this.st[h] = {}); const keys = ST_KEYS[kind]; const used = Object.values(S).reduce((a, n) => a + n, 0); const cap = this.cap(b);
    const it = [];
    for (const k of keys) { const inB = ME.inv[k] | 0, inS = S[k] | 0; if (!inB && !inS) continue;
      it.push({ ic: '', t: `${ST_NAME(k)} 넣기`, p: '', d: `가방 ${inB}개 · 보관 ${inS}개`, dis: !inB || used >= cap, disMsg: !inB ? '가방에 없다' : '칸이 꽉 찼다', fn: () => { ME.inv[k]--; S[k] = inS + 1; LIFE2.ev('store', k); UI.updateInv && UI.updateInv(); saveGame(); setTimeout(() => this.storage(b, kind), 20); } });
      it.push({ ic: '', t: `${ST_NAME(k)} 꺼내기`, p: '', d: `보관 ${inS}개`, dis: !inS, disMsg: '보관한 게 없다', fn: () => { S[k] = inS - 1; if (!S[k]) delete S[k]; ME.inv[k] = inB + 1; LIFE2.ev('takeOut', k); UI.updateInv && UI.updateInv(); saveGame(); setTimeout(() => this.storage(b, kind), 20); } }); }
    UI.openMenu(kind === 'fridge' ? '냉장고' : '수납장', `${b.name} · ${used}/${cap}칸 · 집에 둔 물건은 죽어도 안 잃는다${kind === 'fridge' ? ' · 냉장고 음식은 상하지 않는다' : ''}`, it.length ? it : [{ ic: '', t: '넣을 물건이 없다', p: '', dis: true, disMsg: kind === 'fridge' ? '음식·음료·고기·물고기를 넣을 수 있다' : '구급상자·목재·정비키트·주유통·건초·낚싯대' }]);
  },
  // ---------- 집 안 메뉴 ----------
  menu(b) {
    const own = this.own(b); const st = this.st[this.hid(b)] || {}; const n = Object.values(st).reduce((a, x) => a + x, 0); const rj = REMOTE_JOB[JOBS.cur.id];
    const it = [
      { ic: '', t: '수납장', p: '', d: own ? `물건 보관 · ${n}/${this.cap(b)}칸` : '집주인만 쓸 수 있다', dis: !own, disMsg: '내 집이 아니다 (월세·초대)', fn: () => setTimeout(() => this.storage(b, 'box'), 30) },
      { ic: '', t: '냉장고', p: '', d: own ? '음식·음료 보관 (상하지 않는다)' : '집주인만 쓸 수 있다', dis: !own, disMsg: '내 집이 아니다 (월세·초대)', fn: () => setTimeout(() => this.storage(b, 'fridge'), 30) },
      { ic: '', t: '샤워', p: '', d: '젖은 몸 말리기 · 숙취 빨리 회복 · 스트레스 -10', dis: LIFE2.pt < this._showerT, disMsg: '방금 씻었다', fn: () => this.shower() },
      { ic: '', t: '집에서 요리', p: '', d: `날고기·물고기 → 도시락 (고기 ${ME.inv.meat | 0} · 물고기 ${ME.inv.fish | 0})`, dis: !(ME.inv.meat > 0 || ME.inv.fish > 0), disMsg: '요리할 재료(고기·물고기)가 없다', fn: () => this.cook() },
      { ic: '', t: '재택 근무', p: '', d: rj ? `${rj[1]} 30초 · 사무실의 70% (게임 하루 5번 · 3분에 한 번)` : '변호사·공무원·통계청·부동산중개인·기자만', dis: !rj || !this.remoteOk(), disMsg: !rj ? '집에서 할 수 있는 직업이 아니다' : this._remoteN >= 5 ? '오늘은 재택 근무를 다 했다' : '조금 쉬었다가', fn: () => this.remote() },
    ];
    UI.openMenu(own ? '내 집' : `${b.name} (${this.rent && this.rent.b === b.id ? '월세' : '초대받은 집'})`, `${b.name}${this.dl[this.hid(b)] ? ` · 도어락 ${this.dl[this.hid(b)]}단계` : ''}`, it);
  },
  shower() { LIFE2.pt; this._showerT = LIFE2.pt + 60; const d = LIFE.d; if (d) { d.wet = 0; if (d.ill && d.ill.k === 'hang') d.ill.cureAt = d.ill.cureAt ? Math.min(d.ill.cureAt, d.ill.t + 10) : d.ill.t + 10; } if (typeof HEALTH !== 'undefined') HEALTH.relax(10, '샤워'); sfx('ui'); toast('개운하게 씻었다 — 젖은 몸이 마르고 숙취가 빨리 풀린다', 3000); },
  cook() { if (JOBS.chan) return; JOBS.channel(5, '요리하는 중', () => { const k = ME.inv.meat > 0 ? 'meat' : ME.inv.fish > 0 ? 'fish' : null; if (!k) return; ME.inv[k]--; ME.inv.food = (ME.inv.food | 0) + 1; LIFE2.ev('homeCook'); if (typeof HEALTH !== 'undefined') HEALTH.fAge = 0; UI.updateInv && UI.updateInv(); sfx('cash'); toast(`${k === 'meat' ? '고기' : '생선'} 요리 완성 — 도시락 +1`); saveGame(); }); },
  remoteOk() { if (this._remoteD !== G.day) { this._remoteD = G.day; this._remoteN = 0; } return this._remoteN < 5 && LIFE2.pt >= this._remoteT; },
  remote() { const rj = REMOTE_JOB[JOBS.cur.id]; if (!rj || !this.remoteOk() || JOBS.chan) return; JOBS.channel(30, `재택 근무 · ${rj[1]}`, () => { if (!REMOTE_JOB[JOBS.cur.id] || !this.remoteOk()) return; this._remoteN++; this._remoteT = LIFE2.pt + 180; JOBS.pay(Math.round(rj[0] * 0.7), `재택 근무 (${rj[1]})`); saveGame(); }); },
  // ---------- 월세 (70) ----------
  rentPrice(b) { return Math.max(1000, Math.round(HOUSE.price(b) * 0.02 / 100) * 100); },
  rentItem(b) {
    if (b.plot || !HOUSE_PRICE[b.kind]) return null; const p = this.rentPrice(b);
    if (this.rent && this.rent.b === b.id) return { ic: '', t: '월세 연장 (게임 하루)', p, d: `남은 기간 ${Math.ceil(this.rent.left / 60)}분 · 최대 3일`, dis: this.rent.left > 1440 * 2, disMsg: '이미 충분히 남았다', fn: () => { this.rent.left += 1440; toast('월세 연장'); saveGame(); } };
    return { ic: '', t: '월세로 빌리기 (게임 하루)', p, d: `사지 않고 하루(플레이 24분) 동안 내 집처럼 · 수납장 제외${this.rent ? ' · 지금 빌린 집은 해지된다' : ''}`, dis: !!HOUSE.ownerName(b), disMsg: '주인이 있는 집이다', fn: () => { this.rent = { b: b.id, left: 1440 }; sfx('levelup'); toast(`${b.name} 월세 계약 — 하루 동안 들어갈 수 있다`, 3000); LIFE2.ev('rent'); saveGame(); } };
  },
  // ---------- 세입자 (71) ----------
  tenToggle(b) {
    const h = String(b.id);
    if (this.ten[h] !== undefined) { delete this.ten[h]; toast(`${b.name} 세입자 계약 종료 — 다시 들어갈 수 있다`); saveGame(); return; }
    if (Object.keys(this.ten).length >= 2) { toast('세입자는 집 2채까지만'); return; }
    if (INTERIOR.cur && INTERIOR.cur.b === b) { toast('집에서 나간 뒤 세를 놓자'); return; }
    this.ten[h] = 600; sfx('ui'); toast(`${b.name}에 세입자가 들어왔다 — 10분마다 집값의 1% · 계약 중엔 못 들어간다`, 3500); saveGame();
  },
  // ---------- 시세 (72): 지역·날짜·청결도 → 0.8 ~ 1.2 ----------
  idx(region, day = G.day) { let h = 0; for (const c of String(region || 'x')) h = (h * 31 + c.charCodeAt(0)) % 997; const v = 1 + 0.1 * Math.sin(day * 0.9 + h) + 0.05 * Math.sin(day * 0.37 + h * 2) + ((SYS.d && Number.isFinite(SYS.d.clean) ? SYS.d.clean : 50) - 50) / 1000; return clamp(v, 0.8, 1.2); },
  // 건물에는 지역 값이 따로 없어서(그래서 '지역별 시세'에 undefined가 나왔다) 문 위치로 지역을 구한다
  reg(b) { if (!b) return ''; if (b.region) return b.region; if (b._rg === undefined) { const x = b.door ? b.door.x : b.x, z = b.door ? b.door.z : b.z; b._rg = Number.isFinite(x) && Number.isFinite(z) ? regionAt(x, z) : ''; } return b._rg; },
  graph(region) { const L = []; for (let k = 6; k >= 0; k--) L.push(this.idx(region, G.day - k)); const ch = '▁▂▃▄▅▆▇'; return L.map(v => ch[clamp(Math.round((v - 0.8) / 0.4 * 6), 0, 6)]).join(''); },
  // ---------- 부동산 앱 (73) ----------
  open() {
    const a = anchorOf(ME); const it = [];
    for (const b of this.myHouses()) { const h = String(b.id); const t = this.ten[h] !== undefined; it.push({ ic: '', t: `${b.name}${t ? ' · 세입자' : ''}`, p: '', d: `시세 ${fmtMoney(HOUSE.price(b))} · 도어락 ${this.dl[h] | 0}단계 · ${t ? '10분마다 1% 수입' : '눌러서 관리'}`, fn: () => setTimeout(() => this.manage(b), 30) }); }
    if (this.rent) { const b = BUILDINGS[this.rent.b]; if (b) it.push({ ic: '', t: `월세 · ${b.name}`, p: '', d: `남은 기간 ${Math.ceil(this.rent.left / 60)}분 · 눌러서 길안내`, fn: () => NAV.mark(b.door.x, b.door.z, b.name) }); }
    const regs = [...new Set(BUILDINGS.filter(b => b && HOUSE_PRICE[b.kind]).map(b => this.reg(b)))].filter(r => r && REGIONS[r]).slice(0, 6);
    it.push({ ic: '', t: '지역별 시세 (7일)', p: '', d: regs.map(r => `${(REGIONS[r] || {}).name || r} ${this.graph(r)} ${Math.round(this.idx(r) * 100)}%`).join('<br>'), dis: true, disMsg: '시세는 날마다 바뀐다 · 동네가 깨끗하면 조금 오른다' });
    const fs = BUILDINGS.filter(b => b && HOUSE_PRICE[b.kind] && b.door && !HOUSE.keys().includes(b.id) && !HOUSE.ownerName(b)).map(b => [b, Math.hypot(b.door.x - a.x, b.door.z - a.z)]).sort((p, q) => p[1] - q[1]).slice(0, 5);
    for (const [b, d] of fs) it.push({ ic: '', t: `매물 · ${b.name}`, p: '', d: `${fmtMoney(HOUSE.price(b))} · 월세 ${fmtMoney(this.rentPrice(b))}/일 · ${distTxt(d)}`, fn: () => NAV.mark(b.door.x, b.door.z, b.name) });
    if (this.guestList().length) it.push({ ic: '', t: '초대받은 집', p: '', d: this.guestList().join(' · '), dis: true, disMsg: '30분 동안 들어갈 수 있다' });
    UI.openMenu('부동산', `내 집 ${this.myHouses().length}채 · 세입자 ${Object.keys(this.ten).length}/2`, it);
  },
  guestList() { const L = []; for (const [id, t] of Object.entries(this.guest)) if (t > LIFE2.pt) { const b = BUILDINGS[+id]; if (b) L.push(`${b.name} ${Math.ceil((t - LIFE2.pt) / 60)}분`); } return L; },
  manage(b) {
    const h = String(b.id); const lv = this.dl[h] | 0; const others = this.myHouses().filter(q => q !== b);
    const it = [
      { ic: '', t: '길안내', p: '', d: b.name, fn: () => NAV.mark(b.door.x, b.door.z, b.name) },
      { ic: '', t: this.ten[h] !== undefined ? '세입자 계약 끝내기' : '세입자 받기', p: '', d: this.ten[h] !== undefined ? '다시 들어갈 수 있다' : '10분마다 집값의 1% · 가끔 수리비 청구 · 그동안 못 들어간다', fn: () => this.tenToggle(b) },
      { ic: '', t: lv >= 2 ? '도어락 최고 단계' : `도어락 ${lv + 1}단계 설치`, p: lv >= 2 ? '' : [30000, 80000][lv], d: lv >= 2 ? '자물쇠 따기 성공률 35% 수준으로' : `자물쇠 따기 성공률 x${[0.6, 0.35][lv]}`, dis: lv >= 2, disMsg: '이미 최고 단계', fn: () => { this.dl[h] = lv + 1; HOUSE._hkT = 0; sfx('levelup'); toast(`${b.name} 도어락 ${lv + 1}단계`); saveGame(); } },
      { ic: '', t: '친구 초대 (30분 출입)', p: '', d: '같은 방에 있는 사람에게 이 집 출입 허락', dis: !G.players.size, disMsg: '같은 방에 다른 사람이 없다', fn: () => setTimeout(() => UI.openMenu('누구를 초대할까?', b.name, [...G.players.values()].slice(0, 8).map(rp => ({ ic: '', t: rp.name || '이웃', p: '', d: '30분 동안 이 집 문이 열린다', fn: () => { if (!NET.rate('homeKey', 6, 60)) return; NET.send({ t: 'homeKey', to: rp.id, b: b.id }); toast(`${rp.name}님을 ${b.name}에 초대했다`); } }))), 30) },
      { ic: '', t: '이사 (수납장·냉장고 옮기기)', p: 5000, d: others.length ? `보관한 물건을 다른 내 집으로` : '옮길 다른 집이 없다', dis: !others.length || !Object.keys(this.st[h] || {}).length, disMsg: others.length ? '옮길 물건이 없다' : '내 집이 하나뿐이다', fn: () => setTimeout(() => UI.openMenu('어디로 옮길까?', '이삿짐센터 ₩5,000 (이미 냈다)', others.map(q => ({ ic: '', t: q.name, p: '', d: '', fn: () => { this.move(h, this.hid(q)); toast(`${q.name}(으)로 짐을 옮겼다`); } }))), 30) },
    ];
    UI.openMenu(b.name, `시세 ${fmtMoney(HOUSE.price(b))} (지역 지수 ${Math.round(this.idx(this.reg(b)) * 100)}%) · 팔면 60%`, it);
  },
  move(from, to) { const A = this.st[from]; if (!A) return; const B = this.st[to] || (this.st[to] = {}); for (const [k, n] of Object.entries(A)) B[k] = (B[k] | 0) + n; delete this.st[from]; saveGame(); },
  // ---------- 온라인 쇼핑 · 택배 (75·76) ----------
  shop() {
    const home = this.myHouses()[0]; const dest = home ? home.name + ' 문 앞' : '가까운 우체국';
    UI.openMenu('온라인 쇼핑', `가게 값 +10% · 배송비 ₩2,500 · 플레이 2분 뒤 <b>${dest}</b>에 도착 (한 번에 3건까지)`, SHOP_ITEMS.map(([k, p]) => ({ ic: '', t: `${ST_NAME(k)} 5개`, p: Math.round(p * 5 * 1.1 / 100) * 100 + 2500, d: BAG_ITEMS[k] ? BAG_ITEMS[k].d : '', dis: this.parcels.length >= 3, disMsg: '배송 중인 택배가 3건이다', fn: () => { this.parcels.push({ k, n: 5, at: 120, b: home ? home.id : -1, id: this.sid++ }); toast(`주문 완료 — 2분 뒤 ${dest} 도착`, 3000); LIFE2.ev('order'); saveGame(); } })));
  },
  parcelSpot(p) { if (p.b >= 0) { const b = BUILDINGS[p.b]; if (b && b.door && HOUSE.keys().includes(b.id)) return { x: b.door.x, z: b.door.z, n: b.name + ' 문 앞' }; } const po = LIFE2.nearB(q => q.genre === 'post', anchorOf(ME).x, anchorOf(ME).z); return po ? { x: po.door.x, z: po.door.z, n: po.name } : null; },
  // ---------- 매 프레임 ----------
  interact(cand) {
    if (ME.vehicle || ME.dead || ME.jail) return;
    const I = INTERIOR.cur; if (I && I.b && RESIDENTIAL.includes(I.b.kind) && !JOBS.isTrespass(I.b)) cand(2.6, { label: '집 메뉴 (수납장 · 냉장고 · 샤워 · 요리 · 재택 근무)', key: 'E', fn: () => this.menu(I.b) });
    if (I) return;
    for (const p of this.parcels) { if (p.at > 0) continue; const s = this.parcelSpot(p); if (!s) continue; const d = Math.hypot(s.x - ME.x, s.z - ME.z); if (d < 3.5) { cand(d, { label: `택배 받기 (${ST_NAME(p.k)} ${p.n}개)`, key: 'E', fn: () => { const i = this.parcels.indexOf(p); if (i < 0) return; this.parcels.splice(i, 1); ME.inv[p.k] = (ME.inv[p.k] | 0) + p.n; sfx('cash'); toast(`택배 수령 — ${ST_NAME(p.k)} +${p.n}`); UI.updateInv && UI.updateInv(); saveGame(); } }); break; } }
  },
  tick(dt) {
    this._t += dt; if (this._t < 1) return; const s = this._t; this._t = 0; if (ADMIN.on || !LIFE2.playing()) return;
    if (this.rent) { this.rent.left -= s; if (this.rent.left <= 0) { const b = BUILDINGS[this.rent.b]; this.rent = null; toast(`${b ? b.name : '빌린 집'} 월세 기간이 끝났다`, 3500); } }
    for (const p of this.parcels) if (p.at > 0) { p.at -= s; if (p.at <= 0) { const sp = this.parcelSpot(p); NOTI && NOTI.push && NOTI.push(`택배 도착 — ${sp ? sp.n : '우체국'}`); toast(`택배 도착 — ${sp ? sp.n : '우체국'}에서 받자`, 3500); sfx('ui'); } }
    for (const h of Object.keys(this.ten)) { const b = BUILDINGS[+h]; if (!b || !HOUSE.keys().includes(b.id)) { delete this.ten[h]; continue; } this.ten[h] -= s; if (this.ten[h] <= 0) { this.ten[h] = 600; const a = Math.round(HOUSE.price(b) * 0.01 / 100) * 100; ME.money += a; LIFE2.ev('rentIn', a); toast(`${b.name} 월세 수입 +${fmtMoney(a)}`); sfx('cash'); if (Math.random() < 0.15) LIFE.bill('rep', Math.round(rnd(3000, 8000) / 100) * 100, 300); } }
  },
  onKey(m, f) { const rp = G.players.get(f); const id = +m.b; if (!rp || !Number.isFinite(id) || !Array.isArray(rp.keys) || !rp.keys.includes(id) || !BUILDINGS[id]) return; if (!NET.rate('hk' + f, 6, 60)) return; this.guest[id] = LIFE2.pt + 1800; toast(`${rp.name}님이 ${BUILDINGS[id].name}에 초대했다 — 30분 동안 들어갈 수 있다`, 4000); sfx('ui'); },
  hl() { const o = {}; for (const id of HOUSE.keys()) if (this.dl[String(id)]) o[id] = this.dl[String(id)]; return o; },
  phone() { return { ic: '', t: '부동산 · 내 집', p: 0, d: `내 집 ${this.myHouses().length}채${this.rent ? ' · 월세 중' : ''}${this.parcels.length ? ` · 택배 ${this.parcels.length}건` : ''}`, fn: () => setTimeout(() => this.open(), 30) }; },
  phone2() { return { ic: '', t: '온라인 쇼핑', p: 0, d: this.parcels.length ? this.parcels.map(p => p.at > 0 ? `${ST_NAME(p.k)} ${Math.ceil(p.at)}초` : `${ST_NAME(p.k)} 도착`).join(' · ') : '집 앞·우체국으로 택배 배송', fn: () => setTimeout(() => this.shop(), 30) }; },
});
BILL_KIND.rep = '집 수리비';
{
  // 월세·초대받은 집도 '내 집'처럼 열린다 (팔기·수납장은 열쇠 주인만)
  const _mine = HOUSE.mine; HOUSE.mine = function (b) { if (_mine.call(this, b)) return true; if (!b || b.plot) return false; if (HOME.rent && HOME.rent.b === b.id && HOME.rent.left > 0) return true; return (HOME.guest[b.id] || 0) > LIFE2.pt; };
  // 세 놓은 집은 못 들어간다
  LIFE2.wrap(INTERIOR, 'enter', function (b) { if (b && HOME.ten[String(b.id)] !== undefined && HOUSE.keys().includes(b.id) && !ADMIN.on) { toast('세입자가 살고 있다 — 부동산 앱에서 계약을 끝내야 들어갈 수 있다', 3000); return false; } });
  // 시세 (72)
  const _price = HOUSE.price; HOUSE.price = function (b) { return Math.round(_price.call(this, b) * HOME.idx(b && HOME.reg(b)) / 1000) * 1000; };
  // 도어락 (77)
  const _ch = HOUSE.chance; HOUSE.chance = function () { let c = _ch.call(this); const b = (this.picking && this.picking.b) || HOME._door; if (b && !b.plot) { const oid = this.ownerId(b); const rp = oid && G.players.get(oid); const lv = rp && rp.hl ? rp.hl[b.id] | 0 : 0; if (lv) c *= [1, 0.6, 0.35][lv] || 1; } return c; };
  // 문 앞 메뉴에 '월세로 빌리기'
  LIFE2.wrap(HOUSE, 'door', function (b) { HOME._door = b; }, function () { HOME._door = null; });
  LIFE2.menu(/./, (items, title) => { const b = HOME._door; if (!b || !title.includes(b.name)) return items; const r = HOME.rentItem(b); return r ? items.concat([r]) : items; });
  // 집을 팔면 짐은 다른 집(없으면 처음 집)으로 자동 이사 (78)
  LIFE2.wrap(HOUSE, 'sell', function (b) { return b ? { h: String(b.id), had: HOUSE.keys().includes(b.id) } : null; }, function (r, a, pre) { if (!pre || !pre.had || HOUSE.keys().includes(+pre.h)) return; delete HOME.ten[pre.h]; delete HOME.dl[pre.h]; const nb = HOME.myHouses()[0]; const home = BUILDINGS.find(q => q && q.kind === 'home'); const to = nb ? HOME.hid(nb) : home ? HOME.hid(home) : null; if (to && HOME.st[pre.h]) { HOME.move(pre.h, to); toast('보관하던 짐은 이삿짐센터가 옮겨 줬다', 3000); } });
}
