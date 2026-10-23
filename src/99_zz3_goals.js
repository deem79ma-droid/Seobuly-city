// @v 2026102401
// ================= 하루 목표 · 성장: 출석 · 일일/주간 목표 · 시민 레벨 · 통계 · 최고 기록 · 생활 달력 · 목표 추적 =================
// 날짜는 기기의 실제 날짜(사용자 지역 시간) 기준. 목표 진행은 LIFE2.ev 사건으로만 센다(가만히 서 있어서는 안 오른다).
const GOAL_DEF = {
  walk: { n: '걸어서 이동', u: 'm', t: [800, 1500], r: 1500 },
  drive: { n: '직접 운전해서 이동', u: 'm', t: [2000, 4000], r: 1500 },
  eat: { n: '밥 먹기', u: '번', t: [2, 3], r: 1200 },
  drink: { n: '물·음료 마시기', u: '번', t: [3, 4], r: 1000 },
  work: { n: '일해서 돈 벌기', u: '원', t: [3000, 8000], r: 2500 },
  fish: { n: '물고기 낚기', u: '마리', t: [1, 2], r: 2000 },
  wood: { n: '나무 베어 목재 얻기', u: '개', t: [4, 8], r: 1800 },
  taxi: { n: '택시 타고 도착하기', u: '번', t: [1, 1], r: 1500 },
  sleep: { n: '침대에서 자고 일어나기', u: '번', t: [1, 1], r: 1200 },
  talk: { n: '시민과 대화하기', u: '번', t: [2, 3], r: 1000 },
  lotto: { n: '즉석 복권 긁기', u: '장', t: [1, 1], r: 600 },
};
const WEEK_DEF = {
  walk: { n: '이번 주 걸어서 이동', u: 'm', t: 10000, r: 15000 },
  work: { n: '이번 주 일해서 벌기', u: '원', t: 100000, r: 20000 },
  eat: { n: '이번 주 밥 먹기', u: '번', t: 15, r: 10000 },
  drive: { n: '이번 주 운전', u: 'm', t: 30000, r: 15000 },
  days: { n: '일일 목표 3개 다 끝낸 날', u: '일', t: 4, r: 25000 },
};
const ATT_PAY = [1000, 1500, 2000, 2500, 3000, 4000, 7000];
const LV_TITLE = [[1, '새내기 시민'], [5, '동네 주민'], [10, '성실한 시민'], [15, '믿음직한 이웃'], [20, '모범 시민'], [30, '서불리 토박이'], [40, '도시의 기둥'], [50, '명예 시민']];
const GOALS = LIFE2.reg({
  key: 'goals', att: null, day: null, wk: null, xp: 0, lv: 1, st: null, rec: null, hist: {}, track: null, _t: 0, _px: null, _pz: null, _vx: null, _vz: null, _attDone: false,
  load(v) {
    v = v || {}; const N = LIFE2.num;
    this.att = { last: typeof (v.att && v.att.last) === 'string' ? v.att.last.slice(0, 10) : '', streak: N(v.att && v.att.streak, 0, 9999), best: N(v.att && v.att.best, 0, 9999) };
    this.day = v.day && typeof v.day.d === 'string' && Array.isArray(v.day.L) ? { d: v.day.d.slice(0, 10), L: v.day.L.filter(g => g && GOAL_DEF[g.k]).slice(0, 3).map(g => ({ k: g.k, n: Math.max(1, +g.n || 1), p: N(g.p, 0, 1e9), c: !!g.c })), re: !!v.day.re, b: !!v.day.b } : null;
    this.wk = v.wk && typeof v.wk.w === 'string' && Array.isArray(v.wk.L) ? { w: v.wk.w.slice(0, 10), L: v.wk.L.filter(g => g && WEEK_DEF[g.k]).slice(0, 2).map(g => ({ k: g.k, p: N(g.p, 0, 1e9), c: !!g.c })), dd: Array.isArray(v.wk.dd) ? v.wk.dd.slice(0, 7).map(String) : [] } : null;
    this.xp = Math.floor(N(v.xp, 0, 1e7)); this.lv = Math.floor(N(v.lv, 1, 50, 1));
    const S = v.st || {}; this.st = {}; for (const k of ['play', 'walk', 'drive', 'meals', 'drinks', 'sleeps', 'deaths', 'earned', 'spent', 'goals', 'fish', 'lotto']) this.st[k] = Math.floor(N(S[k], 0, 1e12));
    const R = v.rec || {}; this.rec = { spd: N(R.spd, 0, 2000), cash: N(R.cash, 0, 1e12), streak: N(R.streak, 0, 9999), dayInc: N(R.dayInc, 0, 1e12), dayIncD: typeof R.dayIncD === 'string' ? R.dayIncD.slice(0, 10) : '' };
    this.hist = {}; if (v.hist && typeof v.hist === 'object') for (const k of Object.keys(v.hist).sort().slice(-21)) if (/^\d{4}-\d\d-\d\d$/.test(k)) this.hist[k] = clamp(v.hist[k] | 0, 0, 15);
    this.track = typeof v.track === 'string' ? v.track.slice(0, 8) : null; this._attDone = false; this._px = null; this._ld = performance.now();
    this.ensure();
  },
  save() { return { att: this.att, day: this.day, wk: this.wk, xp: this.xp, lv: this.lv, st: this.st, rec: this.rec, hist: this.hist, track: this.track }; },
  // ---------- 목표 만들기 ----------
  roll(exclude) { const ks = Object.keys(GOAL_DEF).filter(k => !exclude.includes(k)); return ks[Math.floor(Math.random() * ks.length)]; },
  mk(k) { const D = GOAL_DEF[k]; let n = Math.round(rnd(D.t[0], D.t[1])); if (D.u === 'm') n = Math.round(n / 100) * 100; if (D.u === '원') n = Math.round(n / 500) * 500; return { k, n, p: 0, c: false }; },
  ensure() {
    const td = LIFE2.today();
    if (!this.day || this.day.d !== td) { const L = []; for (let i = 0; i < 3; i++) L.push(this.mk(this.roll(L.map(g => g.k)))); this.day = { d: td, L, re: false, b: false }; if (this.track && !GOAL_DEF[this.track]) this.track = null; }
    const wk = LIFE2.week();
    if (!this.wk || this.wk.w !== wk) { const ks = Object.keys(WEEK_DEF).sort(() => Math.random() - 0.5).slice(0, 2); this.wk = { w: wk, L: ks.map(k => ({ k, p: 0, c: false })), dd: [] }; }
  },
  // ---------- 사건 받기 ----------
  on(name, v) {
    const S = this.st; const map = { eat: 'eat', drink: 'drink', work: 'work', fish: 'fish', wood: 'wood', taxi: 'taxi', sleep: 'sleep', talk: 'talk', walk: 'walk', drive: 'drive', lotto: 'lotto' };
    if (name === 'eat') S.meals++; if (name === 'drink') S.drinks++; if (name === 'sleep') S.sleeps++; if (name === 'work') { S.earned += v | 0; this.gainXp(Math.min(30, Math.floor((v | 0) / 500)), true); } if (name === 'fish') S.fish++; if (name === 'lotto') S.lotto++;
    if (name === 'spend') S.spent += v | 0;
    if (name === 'income') this.dayIncome(v | 0);
    const k = map[name]; if (!k) return; this.ensure(); const amt = (name === 'walk' || name === 'drive' || name === 'work' || name === 'wood') ? (+v || 0) : 1;
    for (const g of this.day.L) if (g.k === k && !g.c) { g.p = Math.min(g.n, g.p + amt); if (g.p >= g.n) this.done(g); }
    for (const g of this.wk.L) if (g.k === k && !g.c) { g.p = Math.min(WEEK_DEF[k].t, g.p + amt); if (g.p >= WEEK_DEF[k].t) this.wkDone(g); }
  },
  done(g) {
    g.c = true; const D = GOAL_DEF[g.k]; ME.money += D.r; this.st.goals++; sfx('levelup'); toast(`일일 목표 완료 — ${D.n} · +${fmtMoney(D.r)} · 경험치 +40`, 3600); this.gainXp(40);
    const td = LIFE2.today(); this.hist[td] = (this.hist[td] | 0) + 1;
    if (this.day.L.every(x => x.c) && !this.day.b) { this.day.b = true; ME.money += 5000; this.gainXp(100); setTimeout(() => CINE.big('오늘의 목표 3개 완료', '보너스 +₩5,000 · 경험치 +100', '#7fd88a', 3200), 900); this.hist[td] = (this.hist[td] | 0) | 8; if (!this.wk.dd.includes(td)) { this.wk.dd.push(td); for (const w of this.wk.L) if (w.k === 'days' && !w.c) { w.p = this.wk.dd.length; if (w.p >= WEEK_DEF.days.t) this.wkDone(w); } } }
    if (this.track === g.k) this.track = null; QUEST.updateHud(); saveGame();
  },
  wkDone(g) { g.c = true; const D = WEEK_DEF[g.k]; ME.money += D.r; this.gainXp(300); sfx('levelup'); setTimeout(() => CINE.big('주간 목표 완료', `${D.n} · +${fmtMoney(D.r)} · 경험치 +300`, '#ffd34a', 3200), 400); saveGame(); },
  reroll(i) {
    if (this.day.re) { toast('목표 바꾸기는 하루에 한 번'); return; } const g = this.day.L[i]; if (!g || g.c) return;
    this.day.re = true; const ng = this.mk(this.roll(this.day.L.map(x => x.k))); this.day.L[i] = ng; if (this.track === g.k) this.track = null; toast(`목표를 바꿨다 → ${GOAL_DEF[ng.k].n}`); saveGame();
  },
  // ---------- 레벨 ----------
  need(lv) { return 100 + 40 * (lv - 1); },
  title(lv = this.lv) { let t = LV_TITLE[0][1]; for (const [l, n] of LV_TITLE) if (lv >= l) t = n; return t; },
  gainXp(n, quiet) {
    n = Math.floor(n); if (n <= 0 || ADMIN.on) return; this.xp += n; let up = 0;
    while (this.lv < 50 && this.xp >= this.need(this.lv)) { this.xp -= this.need(this.lv); this.lv++; up++; }
    if (this.lv >= 50) this.xp = Math.min(this.xp, this.need(50));
    if (up) { const pay = this.lv * 500; ME.money += pay; sfx('levelup'); setTimeout(() => CINE.big(`시민 레벨 ${this.lv}`, `${this.title()} · 축하금 +${fmtMoney(pay)}`, '#9ad0ff', 3400), 300); NET.send({ t: 'chat', sys: 1, quiet: 1, m: `${ME.name}님이 시민 레벨 ${this.lv}(${this.title()})이 되었다` }); saveGame(); }
  },
  // ---------- 출석 ----------
  attend() {
    this._attDone = true; const td = LIFE2.today(); if (this.att.last === td || ADMIN.on) return;
    const yd = LIFE2.today(-1); this.att.streak = this.att.last === yd ? this.att.streak + 1 : 1; this.att.last = td; this.att.best = Math.max(this.att.best, this.att.streak);
    this.rec.streak = Math.max(this.rec.streak, this.att.streak);
    const pay = ATT_PAY[(this.att.streak - 1) % 7]; ME.money += pay; this.gainXp(30); this.hist[td] = (this.hist[td] | 0) | 16;
    setTimeout(() => CINE.big(`출석 ${this.att.streak}일째`, `오늘의 출석 보상 +${fmtMoney(pay)}${(this.att.streak % 7) === 0 ? ' · 7일 연속 보너스!' : ` · 내일은 ${fmtMoney(ATT_PAY[this.att.streak % 7])}`}`, '#ffd34a', 3600), 200);
    saveGame();
  },
  dayIncome(a) { const td = LIFE2.today(); if (this._incD !== td) { this._incD = td; this._inc = 0; } this._inc += a; if (this._inc > this.rec.dayInc) { this.rec.dayInc = this._inc; this.rec.dayIncD = td; } },
  // ---------- 매 프레임 ----------
  tick(dt) {
    if (!this._attDone && performance.now() - this._ld > 5000 && !CINE.on) this.attend(); // 들어오고 몇 초 뒤 (화면이 다 뜬 다음)
    this._t += dt; if (this._t < 0.5) return; const s = this._t; this._t = 0;
    if (ADMIN.on) return; this.ensure();
    if (LIFE2.playing()) this.st.play += s;
    // 걷기/운전 거리 (순간이동·택시·관리자 비행은 빼고)
    const v = ME.vehicle;
    if (v && ME.seat === 'd' && !v.taxiCab) { if (this._vx !== null) { const d = Math.hypot(v.x - this._vx, v.z - this._vz); if (d < 60 * s && d > 0.05) { this.st.drive += d; LIFE2.ev('drive', d); } } this._vx = v.x; this._vz = v.z; this._px = null; this.rec.spd = Math.max(this.rec.spd, Math.round(Math.abs(v.speed || 0) * 3.6)); }
    else if (!v && !ME.fly && !ME.dead && !ME.jail && !ME.sleep) { const a = ME; if (this._px !== null && !INTERIOR.cur) { const d = Math.hypot(a.x - this._px, a.z - this._pz); if (d < 12 * s && d > 0.05) { this.st.walk += d; LIFE2.ev('walk', d); } } this._px = INTERIOR.cur ? null : a.x; this._pz = a.z; this._vx = null; }
    else { this._px = null; this._vx = null; }
    if (ME.dead && !this._wasDead) this.st.deaths++; this._wasDead = !!ME.dead;
    this.rec.cash = Math.max(this.rec.cash, Math.floor(ME.money));
  },
  // ---------- 화면: 목표 추적 (오른쪽 위 안내 칸에 한 줄) ----------
  hudLine() { if (!this.track || !this.day) return null; const g = this.day.L.find(x => x.k === this.track && !x.c); if (!g) return null; const D = GOAL_DEF[g.k]; return [`목표 · ${D.n}`, `${this.fmt(g.p, D.u)} / ${this.fmt(g.n, D.u)}`]; },
  fmt(n, u) { return u === '원' ? fmtMoney(n) : u === 'm' ? (n >= 1000 ? (n / 1000).toFixed(1) + 'km' : Math.floor(n) + 'm') : Math.floor(n) + u; },
  // ---------- 폰 앱 ----------
  open() {
    this.ensure(); const it = [];
    const lvP = Math.round(this.xp / this.need(this.lv) * 100);
    this.day.L.forEach((g, i) => { const D = GOAL_DEF[g.k]; it.push({ ic: '', t: `${g.c ? '완료 · ' : ''}${D.n} ${this.fmt(g.p, D.u)}/${this.fmt(g.n, D.u)}`, p: g.c ? '' : fmtMoney(D.r), d: g.c ? '보상을 받았다' : this.track === g.k ? '화면에 추적 중 — 눌러서 끄기' : '눌러서 화면에 추적', stay: true, fn: () => { if (g.c) return true; this.track = this.track === g.k ? null : g.k; QUEST.updateHud(); setTimeout(() => this.open(), 20); return true; } }); });
    if (!this.day.re) it.push({ ic: '', t: '목표 하나 바꾸기 (하루 1번)', p: '', d: '끝내지 않은 목표 중 하나를 새것으로', fn: () => setTimeout(() => UI.openMenu('어떤 목표를 바꿀까?', '진행도는 사라진다', this.day.L.map((g, i) => ({ ic: '', t: GOAL_DEF[g.k].n, p: '', dis: g.c, disMsg: '이미 끝낸 목표', fn: () => { this.reroll(i); setTimeout(() => this.open(), 30); } }))), 30) });
    for (const g of this.wk.L) { const D = WEEK_DEF[g.k]; it.push({ ic: '', t: `주간 · ${D.n} ${this.fmt(g.p, D.u)}/${this.fmt(D.t, D.u)}`, p: g.c ? '' : fmtMoney(D.r), d: g.c ? '완료' : '월요일마다 새로 바뀐다', dis: true, disMsg: g.c ? '이미 끝냈다' : '진행 중' }); }
    it.push({ ic: '', t: '생활 달력', p: '', d: `출석 ${this.att.streak}일 연속 · 최고 ${this.att.best}일`, fn: () => setTimeout(() => this.calendar(), 30) });
    it.push({ ic: '', t: '플레이 통계 · 최고 기록', p: '', d: '걸은 거리 · 운전 · 끼니 · 번 돈 · 최고 속도', fn: () => setTimeout(() => this.stats(), 30) });
    UI.openMenu(`시민 레벨 ${this.lv} · ${this.title()}`, `경험치 ${this.xp}/${this.need(this.lv)} ${LIFE2.bar(lvP, 'linear-gradient(90deg,#4a9aff,#9ad0ff)')}<br>오늘의 목표 ${this.day.L.filter(g => g.c).length}/3${this.day.b ? ' · 보너스 받음' : ' · 3개 다 하면 보너스 ₩5,000'}`, it);
  },
  calendar() {
    const cells = []; for (let i = 13; i >= 0; i--) { const d = LIFE2.today(-i), v = this.hist[d] | 0, n = v & 7; const dd = d.slice(5).replace('-', '/'); cells.push(`<div class="${v & 16 ? 'on' : ''}${i === 0 ? ' today' : ''}"><b>${dd}</b>${v & 16 ? '출석' : '-'}<br>${n ? '목표 ' + n : ''}${v & 8 ? ' 완' : ''}</div>`); }
    UI.openMenu('생활 달력', `지난 14일 · 노란 칸 = 출석 · 연속 ${this.att.streak}일 (최고 ${this.att.best}일)<div class="w1cal">${cells.join('')}</div><small style="opacity:.75">출석 보상: ${ATT_PAY.map(fmtMoney).join(' → ')} (7일마다 반복)</small>`, []);
  },
  stats() {
    const S = this.st, R = this.rec, h = Math.floor(S.play / 3600), m = Math.floor(S.play % 3600 / 60);
    const row = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
    UI.openMenu('플레이 통계', `<table class="w1tbl">${row('플레이 시간', `${h}시간 ${m}분`)}${row('걸은 거리', this.fmt(S.walk, 'm'))}${row('운전한 거리', this.fmt(S.drive, 'm'))}${row('먹은 끼니', S.meals + '번')}${row('마신 횟수', S.drinks + '번')}${row('잠', S.sleeps + '번')}${row('일해서 번 돈', fmtMoney(S.earned))}${row('쓴 돈(가계부)', fmtMoney(S.spent))}${row('끝낸 일일 목표', S.goals + '개')}${row('낚은 물고기', S.fish + '마리')}${row('사망', S.deaths + '번')}</table>
<b style="display:block;margin-top:10px">최고 기록</b><table class="w1tbl">${row('최고 속도', R.spd + 'km/h')}${row('최고 보유 현금', fmtMoney(R.cash))}${row('최장 연속 출석', R.streak + '일')}${row('하루 최대 수입', fmtMoney(R.dayInc) + (R.dayIncD ? ` (${R.dayIncD.slice(5).replace('-', '/')})` : ''))}</table>`, []);
  },
  phone() { this.ensure(); const n = this.day.L.filter(g => g.c).length; return { ic: '', t: '오늘의 목표 · 레벨', p: 0, d: `Lv ${this.lv} ${this.title()} · 목표 ${n}/3 · 출석 ${this.att.streak}일`, fn: () => setTimeout(() => this.open(), 30) }; },
});
// 다른 시스템에서 사건 받기: 낚시 · 나무 · 택시 · 잠 · 대화
{
  const W = (obj, name, fn) => { const o = obj && obj[name]; if (typeof o !== 'function') return; obj[name] = function () { const pre = fn.pre ? fn.pre.apply(this, arguments) : null; const r = o.apply(this, arguments); try { fn.call(this, arguments, pre, r); } catch (e) { } return r; }; };
  const fishPre = () => ME.inv.fish | 0; const fishFn = (a, pre) => { if ((ME.inv.fish | 0) > pre) LIFE2.ev('fish'); }; fishFn.pre = fishPre; W(FISH, 'catchFish', fishFn);
  W(JOBS, 'onTree', ([n]) => LIFE2.ev('wood', +n || 0));
  W(TAXI, 'dropOff', ([arrived]) => { if (arrived) LIFE2.ev('taxi'); });
  W(SLEEP, 'wake', ([why]) => { if (why === 'alarm') LIFE2.ev('sleep'); });
  if (typeof pedAction === 'function') { const _pa = pedAction; pedAction = function (p, a) { const r = _pa.apply(this, arguments); if (a === 'talk') LIFE2.ev('talk'); return r; }; }
  // 오른쪽 위 안내 칸(튜토리얼·의뢰)에 추적 중인 목표 한 줄 더하기 — 모바일에선 가운데 위로 옮겨진다
  const _uh = QUEST.updateHud; QUEST.updateHud = function () {
    const r = _uh.apply(this, arguments); const h = this.hud; if (!h) return r;
    const L = GOALS.hudLine(); if (L) { const b = document.createElement('div'); const t = document.createElement('b'); t.textContent = L[0]; t.style.color = '#9ad0ff'; b.appendChild(t); const s = document.createElement('div'); s.style.cssText = 'opacity:.85;font-size:11px'; s.textContent = L[1]; b.appendChild(s); h.appendChild(b); h.style.display = ''; }
    return r;
  };
}
