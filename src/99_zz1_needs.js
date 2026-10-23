// @v 2026102401
// ================= 생활 욕구 (밥 · 물 · 기력) · 편의점 신상품 · 가방 · 같이 밥 먹기 · 물건 선물 · 식수대 =================
// 1~3  배고픔·목마름·피로: '실제로 플레이한 시간'에만 줄어든다 (메뉴·자리 비움·컷신 중엔 멈춤)
// 4    미니맵 아래 밥·물·잠 게이지
// 5~7  낮으면 불편해진다: 스태미나 회복 절반 / 달리기 느림 / 화면 가장자리 어두움·걸음 느림
//      굶어서 죽지는 않는다(체력 15에서 멈춤) — 짜증 나는 죽음 대신 '해결할 이유'만 준다
// 8    식당·카페·클럽·편의점·도시락·구운 고기·프로틴이 욕구를 채운다
// 9    공원·광장 식수대: 무료로 물
// 10   자는 동안은 게임 시간 기준으로 천천히, 감옥은 급식(40% 아래로 안 내려감), 부활하면 최소 50%
// 11   30%·10% 경고 · 12 난이도(끄기·느긋·보통·현실)
const NEED_K = { h: 1 / 2700, w: 1 / 1800, s: 1 / 4200 }; // 초당 감소량(×100) — 보통 난이도: 밥 45분 · 물 30분 · 기력 70분
const NEED_NAME = { h: '배고픔', w: '목마름', s: '피로' };
const NEED_TIP = { h: '식당·편의점·도시락으로 배를 채우자', w: '생수·음료·식수대(공원)로 목을 축이자', s: '집·호텔 침대에서 자거나 벤치에서 쪽잠' };
const NEED_LEVELS = [[0, '끄기'], [0.5, '느긋 (절반 속도)'], [1, '보통'], [1.5, '현실 (1.5배)']];
const NEEDS = LIFE2.reg({
  key: 'needs', h: 90, w: 90, s: 90, warned: { h: 0, w: 0, s: 0 }, _t: 0, _yawn: 0, _gt: null, _dead: false, hud: null, vig: null, fountains: [], crash: 0,
  k() { const v = G.opt && G.opt.needsK; return v === undefined ? 1 : clamp(+v || 0, 0, 1.5); },
  on_() { return this.k() > 0 && !ADMIN.on; },
  load(v) {
    const n = (x) => LIFE2.num(x, 0, 100, 90);
    if (v) { this.h = n(v.h); this.w = n(v.w); this.s = n(v.s); } else { this.h = 90; this.w = 90; this.s = 90; }
    this.warned = { h: this.h <= 10 ? 2 : this.h <= 30 ? 1 : 0, w: this.w <= 10 ? 2 : this.w <= 30 ? 1 : 0, s: this.s <= 10 ? 2 : this.s <= 30 ? 1 : 0 };
    this.crash = 0; this.makeHud();
  },
  save() { return { h: Math.round(this.h * 10) / 10, w: Math.round(this.w * 10) / 10, s: Math.round(this.s * 10) / 10 }; },
  // 채우기/줄이기 (음식·음료·잠). label이 있으면 짧게 알림
  add(o, label) {
    if (!o) return; let txt = [];
    for (const k of ['h', 'w', 's']) { const d = +o[k] || 0; if (!d) continue; const b = this[k]; this[k] = clamp(this[k] + d, 0, 100); const real = Math.round(this[k] - b); if (real) txt.push(`${{ h: '포만감', w: '수분', s: '기력' }[k]} ${real > 0 ? '+' : ''}${real}`); if (this[k] > 32) this.warned[k] = 0; else if (this[k] > 12 && this.warned[k] > 1) this.warned[k] = 1; }
    if (label && txt.length && this.on_()) toast(`${label} · ${txt.join(' · ')}`, 2200);
    this.paint();
  },
  // ---------- 매 프레임 ----------
  tick(dt) {
    if (!this.fountains.built) this.buildFountains();
    if (!this._p0) { this._p0 = 1; this.paint(); } // 첫 화면부터 게이지가 차 있게
    this._t += dt; if (this._t < 0.5) return; const s = this._t; this._t = 0;
    if (!this.on_()) { this.h = this.w = this.s = 100; ME.needMul = 1; ME.stRegen = 1; this.paint(); return; }
    // 부활: 최소 50%
    if (this._dead && !ME.dead) { for (const k of ['h', 'w', 's']) this[k] = Math.max(this[k], 50); }
    this._dead = !!ME.dead; if (ME.dead) { this.paint(); return; }
    const K = this.k();
    if (ME.sleep) { // 자는 동안: 게임 시간 기준 (빨리 감기로 8시간 자면 배가 조금 고프다)
      const gt = G.day * 24 + G.time; if (this._gt === null) this._gt = gt; const gh = clamp(gt - this._gt, 0, 24); this._gt = gt;
      this.h = Math.max(0, this.h - gh * 2 * K); this.w = Math.max(0, this.w - gh * 3 * K); this.s = Math.min(100, this.s + gh * 16);
      this.paint(); return;
    }
    this._gt = null;
    if (!LIFE2.playing()) { this.paint(); return; }
    const sprint = ME.spd > 7 && !ME.vehicle, swim = !!ME.swim, work = !!(JOBS.chan);
    const R = regionAt(anchorOf(ME).x, anchorOf(ME).z), D = districtAt(anchorOf(ME).x, anchorOf(ME).z), outdoor = !INTERIOR.cur;
    const hot = outdoor && ((D === 22 && G.time >= 9 && G.time < 18) ? 1.7 : R === 'chiga' ? 1.25 : 1);
    const cold = outdoor && R === 'kualp' ? 1.2 : 1;
    const hm = (sprint ? 1.6 : 1) * (swim ? 1.5 : 1) * (work ? 1.3 : 1) * cold;
    const wm = (sprint ? 1.8 : 1) * (swim ? 1.2 : 1) * (work ? 1.2 : 1) * hot * (ME.drunk > 0.3 ? 1.3 : 1);
    const sm = (sprint ? 1.3 : 1) * (work ? 1.2 : 1) * (ME.drunk > 0.3 ? 1.4 : 1);
    this.h = Math.max(0, this.h - 100 * NEED_K.h * hm * K * s);
    this.w = Math.max(0, this.w - 100 * NEED_K.w * wm * K * s);
    this.s = Math.max(0, this.s - 100 * NEED_K.s * sm * K * s);
    if (this.crash > 0) { this.crash -= s; if (this.crash <= 0) { this.s = Math.max(0, this.s - 12); toast('에너지드링크 효과가 떨어졌다 · 기력 -12', 2200); } }
    if (ME.jail) { this.h = Math.max(this.h, 40); this.w = Math.max(this.w, 40); } // 교도소 급식
    // 효과
    ME.stRegen = this.h < 25 ? 0.5 : 1;
    let mul = 1; if (this.w < 25) mul *= 0.9; if (this.s < 15) mul *= 0.85; ME.needMul = mul;
    if (this.w <= 0) ME.stamina = Math.min(ME.stamina, 50);
    if (this.h <= 0 && ME.hp > 15 && !adminGod()) ME.hp = Math.max(15, ME.hp - 0.25 * s);
    if (this.s < 15 && (this._yawn -= s) <= 0) { this._yawn = rnd(35, 55); toast('하아암… 너무 졸리다 · 침대나 벤치에서 잠깐 눈을 붙이자', 2600); }
    // 경고
    for (const k of ['h', 'w', 's']) { const v = this[k], w = this.warned[k];
      if (v <= 10 && w < 2) { this.warned[k] = 2; toast(`${NEED_NAME[k]} 위험 (${Math.round(v)}%) — ${NEED_TIP[k]}`, 4200); sfx('error'); LIFE2.ev('needWarn', k); }
      else if (v <= 30 && w < 1) { this.warned[k] = 1; toast(`${NEED_NAME[k]} ${Math.round(v)}% — ${NEED_TIP[k]}`, 3600); }
    }
    this.paint();
  },
  // ---------- 화면 표시 ----------
  makeHud() {
    if (this.hud) return; const bars = $('#bars'); if (!bars) return;
    const h = document.createElement('div'); h.id = 'needBars';
    h.innerHTML = ['h|밥', 'w|물', 's|잠'].map(x => { const [k, n] = x.split('|'); return `<div class="nb" data-k="${k}"><b>${n}</b><span><i></i></span></div>`; }).join('');
    bars.appendChild(h); this.hud = h; h.title = '배고픔 · 목마름 · 기력';
    const v = document.createElement('div'); v.id = 'w1vig'; document.body.appendChild(v); this.vig = v;
  },
  col(v) { return v > 50 ? 'linear-gradient(90deg,#4ad08a,#9af0b8)' : v > 25 ? 'linear-gradient(90deg,#e8b83a,#ffe08a)' : 'linear-gradient(90deg,#ff4a4a,#ff9a7a)'; },
  paint() {
    if (!this.hud) this.makeHud(); const h = this.hud; if (!h) return;
    const on = this.on_(); if (h.style.display !== (on ? '' : 'none')) h.style.display = on ? '' : 'none';
    if (on) for (const el of h.children) { const k = el.dataset.k, v = this[k]; const i = el.querySelector('i'); const w = v.toFixed(0) + '%'; if (i.style.width !== w) { i.style.width = w; i.style.background = this.col(v); } el.classList.toggle('low', v <= 30 && v > 10); el.classList.toggle('crit', v <= 10); el.title = `${NEED_NAME[k]} ${Math.round(v)}%`; }
    if (this.vig) { const o = on && !ME.dead && this.s < 15 ? (this.s < 5 ? 0.85 : 0.5) : 0; if (+this.vig.style.opacity !== o) this.vig.style.opacity = o; }
  },
  line() { return `밥 ${Math.round(this.h)}% · 물 ${Math.round(this.w)}% · 기력 ${Math.round(this.s)}%`; },
  // ---------- 식수대 (공원·광장) ----------
  buildFountains() {
    this.fountains.built = true; if (typeof BLOCKS === 'undefined') return;
    const spots = [];
    for (const b of BLOCKS) if (b.use === 'park') { const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; spots.push([cx + 6, cz + 6], [cx - 6, cz - 6], [cx + 6, cz - 6]); }
    spots.push([22, 22], [-22, -22], [22, -22]);
    const free = (x, z) => { for (const c of collidersNear(x, z, 3)) { if (c.on === false) continue; if (c.circle ? Math.hypot(c.x - x, c.z - z) < c.r + 0.8 : (x > c.x0 - 0.8 && x < c.x1 + 0.8 && z > c.z0 - 0.8 && z < c.z1 + 0.8)) return false; } for (const t of TREES) if (Math.abs(t.x - x) < 2 && Math.abs(t.z - z) < 2) return false; for (const b of BENCHES) if (Math.hypot(b.x - x, b.z - z) < 2) return false; return true; };
    const mb = new MB(); const seen = new Set();
    for (const [x, z] of spots) {
      const key = Math.round(x / 40) + ',' + Math.round(z / 40); if (seen.has(key) || !free(x, z)) continue; seen.add(key);
      const y = groundHeight(x, z); if (!Number.isFinite(y) || y < LAND - 0.5) continue;
      mb.box(x, y, z, 0.5, 0.95, 0.5, C(0x8a929c)); mb.box(x, y + 0.95, z, 0.7, 0.12, 0.7, C(0xb8c0c8)); mb.box(x, y + 1.07, z, 0.14, 0.12, 0.14, C(0x4aa8e8));
      addCollider(x - 0.3, z - 0.3, x + 0.3, z + 0.3, y + 1.1, 'prop');
      this.fountains.push({ x, z });
    }
    if (this.fountains.length) { const m = new THREE.Mesh(mb.geo(), MAT.plain); m.castShadow = false; m.receiveShadow = true; scene.add(m); }
  },
  interact(cand) {
    if (ME.vehicle || ME.dead || ME.jail || INTERIOR.cur) return;
    for (const f of this.fountains) { const d = Math.hypot(f.x - ME.x, f.z - ME.z); if (d < 1.7) cand(d - 0.2, { label: '식수대 · 물 마시기 (무료)', key: 'E', fn: () => this.fountain() }); }
    if (ME.sitBench && !JOBS.chan) cand(0.05, { label: '벤치에서 쪽잠 (30초 · 기력 +20)', key: 'E', fn: () => this.nap() });
  },
  fountain() {
    if ((this._ft || 0) > G.t) return; this._ft = G.t + 2.5;
    ME.action = 'drink'; ME.actionT = 0; sfx('ui'); this.add({ w: 35 }, '식수대 물'); LIFE2.ev('drink');
  },
  nap() {
    const b = ME.sitBench; if (!b) return;
    JOBS.channel(30, '벤치에서 쪽잠 자는 중 (움직이면 깬다)', () => {
      this.add({ s: 20 }, '쪽잠'); LIFE2.ev('nap');
      const R = regionAt(ME.x, ME.z);
      if (ENV.night > 0.5 && (R === 'kaengjibe' || R === 'plaza') && ME.money > 2000 && Math.random() < 0.3) { const lost = Math.min(5000, Math.floor(ME.money * 0.1)); ME.money -= lost; toast(`자는 사이에 누가 지갑을 뒤졌다 — 현금 ${fmtMoney(lost)} 도난 (밤거리 쪽잠은 위험하다)`, 4200); sfx('error'); }
    });
  },
  // 같이 밥 먹기 (15): 다른 플레이어가 8m 안 같은 공간에 있으면 보너스
  social() {
    for (const rp of G.players.values()) { if (!sameSpace(rp)) continue; if (Math.hypot(rp.x - ME.x, rp.z - ME.z) < 8) { if ((this._soc || 0) > G.t) return; this._soc = G.t + 60; this.add({ h: 10 }); toast(`${rp.name}님과 같이 먹었다 — 포만감 +10 · 평판 조금`, 2600); try { REP.add(0.4, '같이 식사'); } catch (e) { } LIFE2.ev('mealTogether'); return; } }
  },
  ate(h, w, label) { this.add({ h, w }, label); LIFE2.ev('eat'); this.social(); },
});
// ---------- 8. 기존 먹을거리 연동 ----------
{
  const SOUP = /찌개|국밥|냉면|라면|짬뽕|어묵|국수|우동/, COFFEE = /아메리카노|라떼|커피|에스프레소/;
  const _eat = FOOD.eat; FOOD.eat = function (it) {
    const r = _eat.apply(this, arguments);
    try { const [, name, , hp, fx] = it; const h = Math.round((+hp || 0) * 0.9); let w = SOUP.test(name) ? 12 : 0, s = 0;
      if (fx === 'stam') { w += 30; if (COFFEE.test(name)) s += 15; } if (fx === 'drunk') { w += 8; s -= 5; }
      NEEDS.add({ h, w, s }); LIFE2.ev('eat'); if (fx === 'stam' || w >= 25) LIFE2.ev('drink'); NEEDS.social(); } catch (e) { }
    return r;
  };
  const _buy = INTERIOR.buy; INTERIOR.buy = function (price, what) {
    const m0 = ME.money; const r = _buy.apply(this, arguments);
    if (ME.money < m0) { if (what === 'hp') NEEDS.ate(36, 6); else { NEEDS.add({ w: 25, s: 15 }); LIFE2.ev('drink'); } }
    return r;
  };
}
// ---------- 13. 편의점 신상품 · 14. 가방 ----------
// 아이템: [이름, 효과 설명, 사용 함수]. 편의점에서 산 '음료'는 이제 가방에서 마신다 (예전엔 사자마자 마신 것처럼 됐다).
const BAG_ITEMS = {
  food: { n: '도시락', d: '체력 +35 · 포만감 +45', use() { ME.hp = Math.min(100, ME.hp + 35); NEEDS.ate(45, 5, '도시락'); } },
  ebar: { n: '에너지바', d: '포만감 +25 · 스태미나 +40', use() { ME.stamina = Math.min(100, ME.stamina + 40); NEEDS.ate(25, 0, '에너지바'); } },
  water: { n: '생수', d: '수분 +45', use() { NEEDS.add({ w: 45 }, '생수'); LIFE2.ev('drink'); } },
  drink: { n: '음료', d: '수분 +35 · 스태미나 회복', use() { ME.stamina = 100; NEEDS.add({ w: 35 }, '음료'); LIFE2.ev('drink'); } },
  edrink: { n: '에너지드링크', d: '기력 +30 · 수분 +10 (1분 뒤 기력 -12 반동)', use() { NEEDS.add({ s: 30, w: 10 }, '에너지드링크'); NEEDS.crash = 60; LIFE2.ev('drink'); } },
  medkit: { n: '구급상자', d: '체력 +60', use() { ME.hp = Math.min(100, ME.hp + 60); toast('구급상자 · 체력 +60'); } },
};
const BAG_INFO = { meat: ['고기', '날고기는 못 먹는다 — 푸드코트에서 구워 먹거나 공장에 판다'], wood: ['목재', '공장에서 판다'], fish: ['물고기', '물가에서 판다'], repairkit: ['정비키트', '내 차 옆에서 정비'], jerry: ['주유통', '내 차 옆에서 주유'], hay: ['건초', '내 말에게 먹이'], grenade: ['수류탄', 'B 키'], tbomb: ['시한폭탄', 'N 키'], mine: ['지뢰', 'O 키'], card: ['출소카드', '수감 중 E'], rod: ['낚싯대', '물가에서 E'], ticket: ['입장권', '동물원'], lotto: ['즉석 복권', '편의점에서 긁기'] };
const BAG = LIFE2.reg({
  key: 'bag',
  use(k) {
    const I = BAG_ITEMS[k]; if (!I) return false;
    if (!(ME.inv[k] > 0)) { toast(`${I.n}이(가) 없다`); sfx('error'); return false; }
    if (ME.dead || ME.jail && k !== 'food') { toast('지금은 쓸 수 없다'); return false; }
    ME.inv[k]--; ME.action = k === 'medkit' ? null : 'drink'; ME.actionT = 0; sfx('ui'); I.use(); UI.updateInv && UI.updateInv(); return true;
  },
  open() {
    const items = [];
    for (const k in BAG_ITEMS) { const I = BAG_ITEMS[k], n = ME.inv[k] | 0; if (!n) continue; items.push({ ic: '', t: `${I.n} ${n}개 · 사용`, p: '', d: I.d, stay: true, fn: () => { this.use(k); setTimeout(() => this.open(), 20); return true; } }); }
    for (const k in BAG_INFO) { const n = ME.inv[k] | 0; if (!n || k === 'fishV') continue; items.push({ ic: '', t: `${BAG_INFO[k][0]} ${n}개`, p: '', d: BAG_INFO[k][1], dis: true, disMsg: BAG_INFO[k][1] }); }
    if (!items.length) items.push({ ic: '', t: '가방이 비었다', p: '', d: '편의점·식당에서 먹을 것을 사 두자', dis: true, disMsg: '가방이 비었다' });
    UI.openMenu('가방', `${NEEDS.on_() ? NEEDS.line() + ' · ' : ''}체력 ${Math.round(ME.hp)} · 스태미나 ${Math.round(ME.stamina)}`, items);
  },
  phone() { let n = 0; for (const k in BAG_ITEMS) n += ME.inv[k] | 0; return { ic: '', t: '가방', p: 0, d: `먹을 것·마실 것 ${n}개 · ${NEEDS.on_() ? NEEDS.line() : '욕구 끔'}`, fn: () => setTimeout(() => this.open(), 30) }; },
});
// 편의점 메뉴 다시 만들기: 음료는 '사기만' 한다(마시기는 가방에서) + 생수 · 에너지바 · 에너지드링크 · 즉석 복권
INTERIOR.martMenu = function () {
  const night = G.time >= 22 || G.time < 6, disc = p => night ? Math.round(p * 0.7 / 100) * 100 : p;
  const buy = (k, n, msg) => () => { ME.inv[k] = (ME.inv[k] | 0) + n; toast(msg + ` (가방 ${ME.inv[k]}개)`); UI.updateInv && UI.updateInv(); };
  UI.openMenu('편의점', `24시간 영업${night ? ' · <b style="color:#ffd34a">심야 할인 30% (도시락·삼각김밥)</b>' : ''} · 산 것은 휴대폰 ▶ 가방에서 먹고 마신다`, [
    { ic: '', t: '생수', p: 1000, d: '수분 +45', stay: true, fn: buy('water', 1, '생수 +1') },
    { ic: '', t: '음료', p: 2000, d: '수분 +35 · 스태미나 회복', stay: true, fn: buy('drink', 1, '음료 +1') },
    { ic: '', t: '에너지바', p: 1500, d: '포만감 +25 · 스태미나 +40', stay: true, fn: buy('ebar', 1, '에너지바 +1') },
    { ic: '', t: '에너지드링크', p: 2500, d: '기력 +30 · 1분 뒤 반동 -12', stay: true, fn: buy('edrink', 1, '에너지드링크 +1') },
    { ic: '', t: '삼각김밥 (도시락)', p: disc(1500), d: '체력 +35 · 포만감 +45', stay: true, fn: buy('food', 1, '삼각김밥 +1') },
    { ic: '', t: '구급상자', p: 8000, d: '체력 +60', stay: true, fn: buy('medkit', 1, '구급상자 +1') },
    ...(typeof LOTTO !== 'undefined' ? [LOTTO.item()] : []),
  ]);
};
// ---------- 16. 물건 선물 (옆 사람에게 건네기) ----------
const GIFT_ITEMS = ['food', 'water', 'drink', 'ebar', 'edrink'];
const GIVE = {
  menu(rp) {
    const L = GIFT_ITEMS.filter(k => ME.inv[k] > 0).map(k => ({ ic: '', t: `${BAG_ITEMS[k].n} 건네기 (보유 ${ME.inv[k]})`, p: '', d: BAG_ITEMS[k].d, fn: () => this.give(rp, k) }));
    if (!L.length) L.push({ ic: '', t: '건넬 먹을거리가 없다', p: '', dis: true, disMsg: '편의점에서 사 오자' });
    UI.openMenu(`${rp.name}님에게 건네기`, '도시락·생수·음료·에너지바·에너지드링크', L);
  },
  give(rp, k) {
    if (!G.players.has(rp.id) || !sameSpace(rp) || Math.hypot(rp.x - ME.x, rp.z - ME.z) > 4) { toast('너무 멀다 — 옆에 가서 건네자'); return; }
    if (!NET.rate('me-give', 6, 60)) { toast('너무 자주 건넨다 — 잠깐 뒤에'); return; }
    if (!(ME.inv[k] > 0)) return; ME.inv[k]--; UI.updateInv && UI.updateInv();
    NET.send({ t: 'giveItem', to: rp.id, k }); ME.action = 'wave'; ME.actionT = 0; sfx('ui'); toast(`${rp.name}님에게 ${BAG_ITEMS[k].n}을(를) 건넸다`); LIFE2.ev('give');
  },
  recv(m, f) {
    if (!f || !GIFT_ITEMS.includes(m.k) || !NET.rate('give' + f, 6, 60)) return;
    const rp = G.players.get(f); if (!rp || !sameSpace(rp) || Math.hypot(rp.x - ME.x, rp.z - ME.z) > 8) return; // 손으로 건네는 거리만
    ME.inv[m.k] = (ME.inv[m.k] | 0) + 1; UI.updateInv && UI.updateInv(); sfx('coin'); toast(`${rp.name}님이 ${BAG_ITEMS[m.k].n}을(를) 건넸다 — 가방에 넣었다`, 3200);
  },
};
