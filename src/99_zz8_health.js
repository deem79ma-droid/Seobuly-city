// @v 2026102402
// ================= 2차 J. 건강 확장 (93~100) =================
// 체중 · 운동 기록 · 약국 · 식중독 · 스트레스 · 헌혈 · 119 구급차 · 건강검진 결과표
ILLS.food = { n: '식중독', ic: '', nxt: null, after: 0, drain: 1.6, work: 0.7, rest: 40, cough: '배가 살살 아프다…', self: 150 };
const PHARM = [
  ['감기약', 1200, '감기만 · 60초 뒤에 낫는다', i => i && i.k === 'cold', 60],
  ['숙취해소제', 1500, '숙취 · 15초 뒤에 낫는다', i => i && i.k === 'hang', 15],
  ['소화제', 1000, '식중독 · 40초 뒤에 낫는다', i => i && i.k === 'food', 40],
  ['파스', 800, '체력 +12 · 스트레스 -3', () => true, 0],
];
const HEALTH = LIFE2.reg({
  key: 'health', kg: 66, stress: 0, fAge: 0, _fN: 0, ex: {}, blood: 0, _t: 0, _jog: 0, _px: null, _pz: 0, _dead: false, _relax: {}, ambBoost: false,
  load(v) { v = v || {}; const N = LIFE2.num; this.kg = N(v.kg, 45, 120, 66); this.stress = N(v.stress, 0, 100); this.fAge = N(v.fAge, 0, 1e5); this.blood = N(v.blood, 0, 1200); this.ex = {}; if (v.ex && typeof v.ex === 'object') for (const [d, o] of Object.entries(v.ex).slice(-14)) if (o && typeof o === 'object') this.ex[d] = { j: N(o.j, 0, 1e6) | 0, g: N(o.g, 0, 99) | 0 }; },
  save() { return { kg: Math.round(this.kg * 10) / 10, stress: Math.round(this.stress), fAge: Math.round(this.fAge), blood: Math.round(this.blood), ex: this.ex }; },
  bmi() { return this.kg / (1.72 * 1.72); },
  kgTxt() { const b = this.bmi(); return `${this.kg.toFixed(1)}kg (${b < 18.5 ? '저체중' : b < 23 ? '정상' : b < 25 ? '과체중' : '비만'})`; },
  day() { const k = String(G.day); return this.ex[k] || (this.ex[k] = { j: 0, g: 0 }); },
  add(n, why) { if (ADMIN.on || !LIFE2.playing()) return; const o = this.stress; this.stress = clamp(this.stress + n, 0, 100); if (o < 70 && this.stress >= 70) toast(`스트레스가 높다 (${why}) — 일 능률이 떨어진다 · 잠·샤워·운동·놀거리로 풀자`, 4000); },
  relax(n, why) { const k = why || 'x'; if ((this._relax[k] || 0) > LIFE2.pt) return; this._relax[k] = LIFE2.pt + 60; const o = this.stress; this.stress = Math.max(0, this.stress - n); if (o - this.stress >= 5) toast(`스트레스 -${Math.round(o - this.stress)} (${why})`, 1800); },
  workMul() { return !ADMIN.on && this.stress >= 70 ? 0.9 : 1; },
  tick(dt) {
    if (ADMIN.on) return;
    // 조깅 거리 (94)
    if (!ME.vehicle && !ME.dead && !ME.swim && !INTERIOR.cur) { if (this._px !== null) { const d = Math.hypot(ME.x - this._px, ME.z - this._pz); if (d / Math.max(dt, 1e-3) > 6.5 && d < 3) this._jog += d; } this._px = ME.x; this._pz = ME.z; } else this._px = null;
    if (ME.dead && !this._dead) { this._dead = true; this.add(20, '사망'); } else if (!ME.dead && this._dead) { this._dead = false; if (this.ambBoost) { this.ambBoost = false; ME.hp = Math.max(ME.hp, 60); toast('구급대 응급처치 — 체력 60으로 깨어났다', 3000); } }
    this._t += dt; if (this._t < 1) return; const s = this._t; this._t = 0; if (!LIFE2.playing()) return;
    if (this._jog >= 100) { const m = Math.floor(this._jog); this._jog -= m; const D = this.day(); const b = Math.floor(D.j / 1000); D.j += m; if (Math.floor(D.j / 1000) > b) { this.kg = Math.max(55, this.kg - 0.3); this.relax(8, '조깅'); toast(`오늘 조깅 ${(D.j / 1000).toFixed(1)}km — 체중 -0.3kg`, 2400); LIFE2.ev('jog'); } }
    // 식중독 (96): 가방 도시락이 오래되면 상한다 (냉장고에 넣으면 시간이 멈춘다)
    const f = ME.inv.food | 0; if (f > this._fN) { if (!this._fN) this.fAge = 0; } this._fN = f; if (f > 0) this.fAge += s; else this.fAge = 0;
    // 스트레스 (97)
    let ds = 0; if ((ME.wanted | 0) > 0) ds += 0.12; if (ME.jail) ds += 0.05; if ((ME.debt || 0) > 0) ds += 0.02; if (LIFE.d && LIFE.d.ill) ds += 0.03; if (LIFE.d && LIFE.d.bills.some(b => b.over)) ds += 0.03; if (JOBS.chan) ds += 0.02;
    if (SLEEP.on) ds -= 1.2; else if (INTERIOR.cur && RESIDENTIAL.includes(INTERIOR.cur.b.kind) && !JOBS.isTrespass(INTERIOR.cur.b)) ds -= 0.08; else if (!ds) ds = -0.02;
    this.stress = clamp(this.stress + ds * s, 0, 100);
    if (this.blood > 0) this.blood = Math.max(0, this.blood - s);
    // 체중 (93): 배부른데 또 먹으면 조금씩 찌고, 오래 굶으면 빠진다
    if (NEEDS.on_() && NEEDS.h < 15) this.kg = Math.max(45, this.kg - s * 0.0015);
  },
  ate(hBefore) { if (!NEEDS.on_()) return; if (hBefore > 85) this.kg = Math.min(120, this.kg + 0.4); },
  // ---------- 약국 (95) ----------
  pharm() {
    const i = LIFE.d && LIFE.d.ill;
    UI.openMenu('약국', `병원보다 싸지만 효과가 느리다 · 지금 ${i ? ILLS[i.k].n : '건강함'}`, PHARM.map(([n, p, d, ok, sec]) => ({ ic: '', t: n, p, d, dis: !ok(i), disMsg: '지금 증상에는 맞지 않는 약이다', fn: () => { const I = LIFE.d && LIFE.d.ill; if (sec) { if (!I || !ok(I)) return; I.cureAt = I.cureAt ? Math.min(I.cureAt, I.t + sec) : I.t + sec; toast(`${n}을(를) 먹었다 — ${sec}초 뒤 나아질 것이다`, 3000); } else { ME.hp = Math.min(100, ME.hp + 12); this.relax(3, '파스'); toast('파스를 붙였다 — 체력 +12'); } LIFE2.ev('pharm'); } })));
  },
  // ---------- 헌혈 (98) ----------
  donate() { if (this.blood > 0) { toast(`헌혈은 ${Math.ceil(this.blood / 60)}분 뒤에 다시 할 수 있다`); return; } if (ME.hp < 60) { toast('체력이 60 이상일 때만 헌혈할 수 있다'); return; } if (LIFE.d && LIFE.d.ill) { toast('아플 때는 헌혈할 수 없다'); return; } this.blood = 1200; ME.hp = Math.max(1, ME.hp - 15); ME.inv.drink = (ME.inv.drink | 0) + 1; ME.inv.ebar = (ME.inv.ebar | 0) + 1; REP.add(1, '헌혈'); this.relax(5, '헌혈'); sfx('levelup'); toast('헌혈 고마워요 — 음료·에너지바를 받았다 · 평판 +1 (20분 뒤 다시)', 4000); LIFE2.ev('blood'); saveGame(); },
  // ---------- 119 (99) ----------
  amb() {
    const L = [{ ic: '', t: '나에게 구급차 (₩8,000)', p: 8000, d: `체력 50 미만일 때 · 10초 뒤 응급처치로 체력 80 · 지금 ${Math.round(ME.hp)}`, dis: ME.hp >= 50 || ME.dead || !!this._ambT, disMsg: ME.hp >= 50 ? '체력이 충분하다 (50 미만일 때만)' : '구급차가 오는 중', fn: () => { this._ambT = setTimeout(() => { this._ambT = null; if (ME.dead) return; ME.hp = Math.max(ME.hp, 80); sfx('levelup'); toast('구급대원 응급처치 — 체력 80', 3000); }, 10000); sfx('siren', ME.x, ME.z); toast('119 신고 — 구급차가 10초 뒤 도착한다', 3000); } }];
    const a = anchorOf(ME);
    for (const rp of G.players.values()) { const q = anchorOf(rp); const d = Math.hypot(q.x - a.x, q.z - a.z); L.push({ ic: '', t: `${rp.name || '이웃'}에게 구급차 (₩5,000)`, p: 5000, d: `${rp.dead ? '쓰러져 있다 — 깨어날 때 체력 60' : '다쳤다면 체력 70까지 응급처치'} · ${distTxt(d)}`, dis: !rp.dead && d > 80, disMsg: '쓰러졌거나 가까이(80m) 있는 사람만', fn: () => { if (!NET.rate('amb', 3, 60)) return; NET.send({ t: 'amb', to: rp.id }); toast(`${rp.name}님에게 구급차를 보냈다`); REP.add(0.5, '구급차 호출'); } }); }
    UI.openMenu('119 구급차', '쓰러진 친구·다친 나에게', L);
  },
  onAmb(m, f) { const rp = G.players.get(f); if (!rp || !NET.rate('ambR' + f, 2, 60)) return; announce('119 구급차', `${rp.name || '이웃'}님이 구급차를 불러 줬다`); sfx('siren', ME.x, ME.z); if (ME.dead) this.ambBoost = true; else setTimeout(() => { if (!ME.dead && ME.hp < 70) { ME.hp = 70; toast('구급대원 응급처치 — 체력 70', 3000); } }, 8000); },
  // ---------- 건강검진 결과표 (100) ----------
  report() {
    const d = LIFE.d || LIFE.fresh(); const i = d.ill; let j = 0, g = 0; for (let k = 0; k < 7; k++) { const o = this.ex[String(G.day - k)]; if (o) { j += o.j; g += o.g; } }
    const row = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
    const html = `<table class="w1tbl">${row('체력 · 스태미나', `${Math.round(ME.hp)} · ${Math.round(ME.stamina)}`)}${NEEDS.on_() ? row('포만감 · 수분 · 기력', `${Math.round(NEEDS.h)} · ${Math.round(NEEDS.w)} · ${Math.round(NEEDS.s)}`) : ''}${row('질병', i ? `${ILLS[i.k].n} (${Math.round(i.t)}초째)` : '없음')}${row('체중', this.kgTxt())}${row('스트레스', `${Math.round(this.stress)} / 100${this.stress >= 70 ? ' · 일 능률 -10%' : ''}`)}${row('최근 7일 운동', `조깅 ${(j / 1000).toFixed(1)}km · 헬스 ${g}회 · 체력 Lv ${ME.skills.fit}`)}${row('건강보험', LIFE.insLine())}${row('청구서', `${d.bills.length}건`)}</table>`;
    const tip = this.stress >= 70 ? '스트레스를 낮추자 (잠 · 샤워 · 운동 · 노래방·찜질방·영화)' : i ? '치료를 서두르자' : this.bmi() >= 25 ? '운동을 늘려 보자' : '전반적으로 건강하다';
    UI.openMenu('건강검진 결과표', html + `<div style="margin-top:6px;opacity:.85">소견: ${tip}</div>`, []);
  },
  exOpen() { const L = []; for (let k = 0; k < 7; k++) { const o = this.ex[String(G.day - k)] || { j: 0, g: 0 }; L.push({ ic: '', t: `${G.day - k}일차${k ? '' : ' (오늘)'}`, p: '', d: `조깅 ${(o.j / 1000).toFixed(2)}km · 헬스 ${o.g}회 ${LIFE2.bar(Math.min(100, o.j / 30 + o.g * 33), '#7fd88a')}`, dis: true, disMsg: '1km마다 체중 -0.3kg · 헬스 1회마다 스트레스 -8' }); }
    UI.openMenu('운동 기록', `체력 Lv ${ME.skills.fit}/5 · ${this.kgTxt()} · 달리기(Shift)로 뛴 거리가 기록된다`, L); },
  phone() { return { ic: '', t: '건강 (운동·스트레스·119)', p: 0, d: `스트레스 ${Math.round(this.stress)} · ${this.kgTxt()}`, fn: () => setTimeout(() => UI.openMenu('건강', `스트레스 ${Math.round(this.stress)} · ${this.kgTxt()}`, [
    { ic: '', t: '건강 상태 한눈에', p: '', d: '결과표 (정식 검진은 병원)', fn: () => setTimeout(() => this.report(), 30) },
    { ic: '', t: '운동 기록', p: '', d: '조깅 · 헬스 7일', fn: () => setTimeout(() => this.exOpen(), 30) },
    { ic: '', t: '119 구급차', p: '', d: '나 또는 쓰러진 친구', fn: () => setTimeout(() => this.amb(), 30) },
    { ic: '', t: '가까운 약국', p: '', d: '감기약·숙취해소제·소화제·파스', fn: () => { const b = LIFE2.nearB(q => q.genre === 'pharmacy'); if (b) NAV.mark(b.door.x, b.door.z, b.name); else toast('약국을 찾지 못했다'); } },
  ]), 30) }; },
  interact(cand) { if (ME.vehicle || ME.dead) return; const b = LIFE2.inB(q => q.genre === 'pharmacy'); if (b) cand(2.4, { label: '약국 — 약 사기', key: 'E', fn: () => this.pharm() }); },
});
{
  // 스트레스가 높으면 일 능률 -10%
  const _wm = LIFE.workMul; LIFE.workMul = function () { return _wm.call(this) * HEALTH.workMul(); };
  // 먹을 때: 체중 · 상한 도시락
  const _ate = NEEDS.ate; NEEDS.ate = function (h) { const hb = this.h; const r = _ate.apply(this, arguments); HEALTH.ate(hb); return r; };
  const F = BAG_ITEMS.food; const _fu = F.use; F.use = function () { const old = HEALTH.fAge; const r = _fu.apply(this, arguments); if (old > 1800 && !ADMIN.on && Math.random() < 0.35) setTimeout(() => LIFE.start('food', '오래된 도시락을 먹었다 (냉장고에 두면 안 상한다)'), 1500); return r; };
  // 헬스장: 운동 기록 + 스트레스 해소
  LIFE2.menu(/헬스장$/, items => items.map(it => /웨이트|복싱/.test(it.t) ? Object.assign({}, it, { fn: function () { const r = it.fn.apply(this, arguments); const D = HEALTH.day(); D.g++; HEALTH.relax(8, '헬스'); return r; } }) : it));
  // 놀거리에서 돈을 쓰면 스트레스가 풀린다
  LIFE2.menu(/노래방|찜질방|영화관|볼링|오락실|재즈바|요가|아쿠아리움|동물원|카페/, items => items.map(it => typeof it.fn === 'function' && !it.dis && it.p > 0 ? Object.assign({}, it, { fn: function () { const r = it.fn.apply(this, arguments); HEALTH.relax(12, '여가'); return r; } }) : it));
  // 병원: 건강검진 결과표 (100) · 헌혈 (98)
  LIFE2.menu(/병원$/, items => items.map(it => /건강검진/.test(it.t) ? Object.assign({}, it, { t: '건강검진 (결과표 · 스태미나 회복)', fn: function () { const r = it.fn.apply(this, arguments); setTimeout(() => HEALTH.report(), 60); return r; } }) : it).concat([{ ic: '', t: '헌혈', p: '', d: HEALTH.blood > 0 ? `${Math.ceil(HEALTH.blood / 60)}분 뒤 가능` : '체력 -15 · 음료·에너지바 · 평판 +1 (20분에 한 번)', dis: HEALTH.blood > 0, disMsg: '조금 뒤에 다시', fn: () => HEALTH.donate() }]));
}
// ---------- 앱 아이콘 · 디버그 ----------
APP_ICONS.unshift([/^근무 기록/, 'clip', 35], [/알바 공고/, 'brief', 20], [/^채용 정보/, 'news', 200], [/^이력서/, 'clip', 260], [/^자격증/, 'trophy', 45], [/^부동산/, 'home', 120], [/^온라인 쇼핑/, 'bag', 320], [/^교통/, 'car', 210], [/^건강/, 'heart', 350]);
if (window.__SBC) Object.assign(window.__SBC, { WORK, HOME, MOVE, HEALTH, JOBS, CAREER, LIFE, TRAFFIC_LAW, VC, PARKING, vehicles, Vehicle, REP, BANK2 });
