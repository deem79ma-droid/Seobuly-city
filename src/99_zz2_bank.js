// @v 2026102401
// ================= 금융: 정기예금 · 신용점수 · 등급별 대출 · 자동이체 · 카드 포인트 · 월급 자동 저축 · 금융 앱 =================
//                   가계부 · 송금 금액 선택 · 즉석 복권
// 돈 규칙 (개연성):
//  - 예금은 은행에 있는 돈이라 죽어도 안전하다. 대신 만기(실제 플레이 15분)까지 묶이고 한도 ₩500만
//  - 대출은 신용점수로 한도·이자가 정해진다. 만기를 넘기면 남은 돈이 '빚'(기존 신용불량 시스템)으로 넘어간다
//  - 시간은 전부 '실제로 플레이한 시간'으로 센다 (메뉴·자리 비움 중엔 멈춤) — 잠깐 비운 사이 연체되지 않게
const DEP_MAX = 5000000, DEP_TERM = 900, DEP_RATE = 0.02;
const LOANS = [
  { id: 'micro', n: '소액 대출', min: 400, max: 50000, rate: 0.2, term: 900 },
  { id: 'std', n: '일반 대출', min: 600, max: 300000, rate: 0.12, term: 1200 },
  { id: 'prime', n: '우대 대출', min: 800, max: 1000000, rate: 0.06, term: 1800 },
];
const CS_GRADE = [[900, 1], [850, 2], [800, 3], [750, 4], [700, 5], [650, 6], [600, 7], [500, 8], [400, 9], [0, 10]];
const BANK2 = LIFE2.reg({
  key: 'bank', _np: 0, dep: [], cs: 600, loan: null, auto: false, pts: 0, pct: 0, _t: 0, _lateN: null, _debt: null,
  load(v) {
    v = v || {}; const N = LIFE2.num;
    this.dep = Array.isArray(v.dep) ? v.dep.slice(0, 3).map(d => ({ amt: Math.floor(N(d && d.amt, 0, DEP_MAX)), left: N(d && d.left, 0, DEP_TERM), done: !!(d && d.done) })).filter(d => d.amt > 0) : [];
    this.cs = Math.round(N(v.cs, 300, 1000, 600));
    this.loan = v.loan && v.loan.p > 0 ? { id: LOANS.some(L => L.id === v.loan.id) ? v.loan.id : 'micro', p: Math.floor(N(v.loan.p, 0, 3e6)), i: Math.floor(N(v.loan.i, 0, 1e6)), left: N(v.loan.left, 0, 1800) } : null;
    if (this.loan) this.loan.T = (LOANS.find(L => L.id === this.loan.id) || LOANS[0]).term;
    this.lc = v.lc && typeof v.lc === 'object' ? { d: N(v.lc.d, -1e7, 1e7) | 0, n: N(v.lc.n, 0, 40) | 0 } : null;
    this.auto = !!v.auto; this.pts = Math.floor(N(v.pts, 0, 1e7)); this.pct = [0, 10, 20, 30].includes(v.pct) ? v.pct : 0;
    this._lateN = null; this._debt = null;
  },
  save() { return { dep: this.dep, cs: this.cs, loan: this.loan, auto: this.auto, pts: this.pts, pct: this.pct, lc: this.lc || null }; },
  // 금융 거래(예금·상환·송금)는 카드 포인트를 주지 않는다 (돌려 막기로 포인트 벌기 방지)
  pay(n) { this._np = 1; try { return CARD.pay(n); } finally { this._np = 0; } },
  depSum() { return this.dep.reduce((a, d) => a + d.amt, 0); },
  grade() { const c = this.score(); for (const [s, g] of CS_GRADE) if (c >= s) return g; return 10; },
  // 빚이 있으면 점수 상한이 내려간다 (신용불량 349 · 빚 있음 599)
  score() { let c = this.cs; if (CREDIT.blocked()) c = Math.min(c, 349); else if ((ME.debt || 0) > 0) c = Math.min(c, 599); return c; },
  csAdd(d, why) { const b = this.cs; this.cs = clamp(Math.round(this.cs + d), 300, 1000); if (this.cs !== b && Math.abs(d) >= 10) toast(`신용점수 ${d > 0 ? '+' : ''}${this.cs - b} (${why}) · ${this.score()}점 ${this.grade()}등급`, 3000); },
  csLine() { return `신용 ${this.score()}점 · ${this.grade()}등급`; },
  // ---------- 매 프레임(0.5초) ----------
  tick(dt) {
    this._t += dt; if (this._t < 0.5) return; const s = this._t; this._t = 0;
    // 연체·압류 감지 → 신용 하락 (청구서 시스템은 그대로 두고 결과만 본다)
    const L = LIFE.d; if (L) { if (this._lateN === null) this._lateN = L.lateN | 0; if ((L.lateN | 0) > this._lateN) { this.csAdd(-25 * ((L.lateN | 0) - this._lateN), '청구서 연체'); this._lateN = L.lateN | 0; } }
    const debt = Math.max(0, ME.debt || 0); if (this._debt === null) this._debt = debt; if (debt > this._debt + 1) this.csAdd(-Math.min(80, 10 + (debt - this._debt) / 5000), '빚 증가'); this._debt = debt;
    if (!LIFE2.playing() || ADMIN.on) return;
    for (const d of this.dep) if (!d.done) { d.left = Math.max(0, d.left - s); if (d.left <= 0) { d.done = true; const it = Math.round(d.amt * DEP_RATE); d.amt += it; toast(`정기예금 만기 — 이자 ${fmtMoney(it)} · 찾을 돈 ${fmtMoney(d.amt)} (은행 창구·금융 앱)`, 5000); sfx('levelup'); LIFE2.ev('depDone', it); } }
    const ln = this.loan; if (ln) { ln.left = Math.max(0, ln.left - s); if (ln.left === 0) this.default(); else if (ln.left < 120 && !ln.warn) { ln.warn = 1; toast(`대출 만기 2분 전 — 남은 돈 ${fmtMoney(ln.p + ln.i)} · 못 갚으면 빚으로 넘어가고 신용이 크게 떨어진다`, 5000); sfx('error'); } }
  },
  // ---------- 예금 ----------
  depOpen(amt) {
    amt = Math.floor(amt); const room = DEP_MAX - this.depSum();
    if (this.dep.length >= 3) { toast('예금은 3건까지 — 만기된 예금을 먼저 찾자'); return; }
    if (amt < 100000) { toast('예금은 ₩100,000부터'); return; }
    if (amt > room) { toast(`예금 한도(${fmtMoney(DEP_MAX)}) 초과 — ${fmtMoney(room)}까지 가능`); return; }
    if (!this.pay(amt)) { toast('돈이 모자라다 (현금 + 카드)'); sfx('error'); return; }
    this.dep.push({ amt, left: DEP_TERM, done: false }); sfx('cash'); toast(`정기예금 ${fmtMoney(amt)} 가입 — 플레이 15분 뒤 만기 · 이자 2% (죽어도 안전)`, 4200); LIFE2.ev('save'); saveGame();
  },
  depTake(i, to) {
    const d = this.dep[i]; if (!d) return;
    let amt = d.amt; if (!d.done) amt = Math.floor(d.amt * 0.99);
    if (to === 'card') { const room = CARD.room(); if (room <= 0) { toast('카드 한도가 꽉 찼다 — 은행 창구에서 현금으로 찾자'); return; } const put = Math.min(room, amt); CARD.bal += put; d.amt = amt - put; if (d.amt > 0) { d.done = true; toast(`카드 한도까지 ${fmtMoney(put)}만 옮겼다 · 남은 ${fmtMoney(d.amt)}`, 3600); } else this.dep.splice(i, 1); }
    else { ME.money += amt; this.dep.splice(i, 1); }
    sfx('cash'); if (!d.done || to !== 'card') toast(`예금 ${d.done ? '찾기' : '중도 해지 (이자 없음 · 수수료 1%)'} — ${fmtMoney(amt)} ${to === 'card' ? '카드로' : '현금으로'}`, 3600); saveGame();
  },
  // ---------- 대출 ----------
  // 대출 한도: 신용점수 + 시민 레벨·경력 조건 + 지금까지 일해서 번 돈의 2배까지 (갓 시작한 사람이 100만 원을 바로 빌리지 못하게)
  gate(L) { const lv = GOALS.lv | 0; if (L.id === 'std' && lv < 5) return `일반 대출은 시민 레벨 5부터 (지금 ${lv})`; if (L.id === 'prime') { if (lv < 15) return `우대 대출은 시민 레벨 15부터 (지금 ${lv})`; if (CAREER.total() < 60) return `우대 대출은 경력 60회부터 (지금 ${CAREER.total()})`; } return ''; },
  cap() { const e = Math.max(0, (GOALS.st && GOALS.st.earned) | 0); return Math.max(50000, Math.floor(e * 2 / 10000) * 10000); },
  offer(L) { if (this.gate(L)) return 0; return Math.min(L.max, this.cap(), Math.max(0, Math.round(L.max * clamp((this.score() - L.min) / 200 + 0.5, 0.3, 1) / 10000) * 10000)); },
  // 대출 상환으로 오르는 신용은 게임 하루에 40점까지
  loanCs() { if (!this.lc || this.lc.d !== G.day) this.lc = { d: G.day, n: 0 }; const n = Math.min(25, 40 - this.lc.n); if (n > 0) { this.lc.n += n; this.csAdd(n, '대출 상환'); } },
  canLoan() { if (this.loan) return '이미 대출이 있다 — 먼저 갚자'; if (CREDIT.blocked() || (ME.debt || 0) > 0) return '빚(체납)이 있으면 대출이 안 된다'; return ''; },
  borrow(L, amt) {
    const why = this.canLoan(); if (why) { toast(why); sfx('error'); return; }
    if (this.score() < L.min) { toast(`${L.n}은 신용 ${L.min}점부터`); return; }
    { const g = this.gate(L); if (g) { toast(g); sfx('error'); return; } }
    amt = Math.min(amt, this.offer(L)); if (amt <= 0) return;
    this.loan = { id: L.id, p: amt, i: Math.round(amt * L.rate), left: L.term, T: L.term }; ME.money += amt; sfx('cash');
    toast(`${L.n} ${fmtMoney(amt)} — 이자 ${fmtMoney(this.loan.i)} · 플레이 ${Math.round(L.term / 60)}분 안에 갚기`, 4600); saveGame();
  },
  owed(early) { const l = this.loan; return l ? l.p + (early ? Math.ceil(l.i / 2) : l.i) : 0; },
  repay(n) {
    const l = this.loan; if (!l) return;
    if (n === 'all') { const due = this.owed(true); if (!this.pay(due)) { toast(`돈이 모자라다 — 전액 ${fmtMoney(due)}`); sfx('error'); return; } const okCs = l.left <= (l.T || 900) / 2; this.loan = null; sfx('levelup'); toast(`대출 전액 상환 (${fmtMoney(due)}) — 일찍 갚아서 이자 절반 감면${okCs ? '' : ' · 너무 빨리 갚아 신용 점수는 그대로'}`, 3600); if (okCs) this.loanCs(); LIFE2.ev('loanDone'); saveGame(); return; }
    n = Math.min(n, l.p + l.i); if (!this.pay(n)) { toast('돈이 모자라다'); sfx('error'); return; }
    const toI = Math.min(l.i, n); l.i -= toI; l.p -= n - toI; sfx('cash');
    if (l.p + l.i <= 0) { const okCs = l.left <= (l.T || 900) / 2; this.loan = null; if (okCs) this.loanCs(); LIFE2.ev('loanDone'); toast('대출을 다 갚았다'); } else toast(`${fmtMoney(n)} 상환 · 남은 돈 ${fmtMoney(l.p + l.i)}`); saveGame();
  },
  default() {
    const l = this.loan; if (!l) return; let amt = l.p + l.i; this.loan = null;
    // 연체되면 은행이 예금·카드 잔액부터 가져간다 (빌린 돈만 쓰고 버티는 걸 막는다)
    for (const d of this.dep) { const t = Math.min(d.amt, amt); d.amt -= t; amt -= t; } this.dep = this.dep.filter(d => d.amt > 0);
    { const t = Math.min(Math.max(0, CARD.bal | 0), amt); CARD.bal -= t; amt -= t; }
    ME.debt = Math.max(0, (ME.debt || 0)) + amt; this._debt = ME.debt; this.csAdd(-120, '대출 연체');
    announce('대출 연체', `갚지 못한 ${fmtMoney(amt)}이(가) 빚으로 넘어갔다`); sfx('error'); saveGame();
  },
  // ---------- 은행 창구 ----------
  counter() {
    const it = [], sc = this.score(), why = this.canLoan();
    it.push({ ic: '', t: `내 신용: ${sc}점 · ${this.grade()}등급`, p: '', d: this.nextLine(), dis: true, disMsg: '청구서를 기한 안에 내고 대출을 제때 갚으면 오른다' });
    it.push({ ic: '', t: '정기예금 가입', p: '', d: `플레이 15분 만기 · 이자 2% · 죽어도 안전 · 예금 ${fmtMoney(this.depSum())}/${fmtMoney(DEP_MAX)}`, fn: () => setTimeout(() => this.depMenu(), 30) });
    this.dep.forEach((d, i) => it.push({ ic: '', t: d.done ? `만기 예금 찾기 ${fmtMoney(d.amt)}` : `예금 ${fmtMoney(d.amt)} · ${Math.ceil(d.left / 60)}분 남음`, p: '', d: d.done ? '현금으로 찾는다' : '두 번 누르면 중도 해지 (이자 없음 · 수수료 1%)', fn: b => { if (!d.done && !LIFE2.confirm(b, `한 번 더 누르면 해지 → ${fmtMoney(Math.floor(d.amt * 0.99))}`)) return true; this.depTake(i, 'cash'); } }));
    if (this.loan) { const l = this.loan, L = LOANS.find(x => x.id === l.id); it.push({ ic: '', t: `${L.n} 남은 돈 ${fmtMoney(l.p + l.i)}`, p: '', d: `만기까지 플레이 ${Math.ceil(l.left / 60)}분`, dis: true, disMsg: '아래에서 갚자' }, { ic: '', t: '₩10,000 갚기', p: '', fn: () => this.repay(10000) }, { ic: '', t: `전액 상환 ${fmtMoney(this.owed(true))}`, p: '', d: '만기 전에 다 갚으면 남은 이자 절반 감면', fn: () => this.repay('all') }); }
    else for (const L of LOANS) { const g = this.gate(L); const ok = sc >= L.min && !why && !g; it.push({ ic: '', t: `${L.n} (최대 ${fmtMoney(ok ? this.offer(L) : L.max)})`, p: '', d: `이자 ${Math.round(L.rate * 100)}% · 플레이 ${L.term / 60}분 · 신용 ${L.min}점 이상`, dis: !ok, disMsg: why || g || `신용 ${L.min}점부터 (지금 ${sc}점)`, fn: () => setTimeout(() => this.loanMenu(L), 30) }); }
    if ((ME.debt || 0) > 0) { it.push({ ic: '', t: '빚 ₩10,000 상환', p: '', d: `남은 빚 ${fmtMoney(ME.debt)}`, fn: () => CREDIT.repay(10000) }, { ic: '', t: '빚 가능한 만큼 상환', p: '', fn: () => CREDIT.repay(Infinity) }); }
    it.push({ ic: '', t: `공과금 자동이체 ${this.auto ? '켜짐' : '꺼짐'}`, p: '', d: '청구서가 오면 바로 자동 납부 (돈이 없으면 평소처럼 청구서)', stay: true, fn: () => { this.auto = !this.auto; toast('공과금 자동이체 ' + (this.auto ? '켜짐' : '꺼짐')); setTimeout(() => this.counter(), 20); return true; } });
    it.push(this.ptsItem());
    UI.openMenu('서불리 은행', `현금 ${fmtMoney(ME.money)} · 카드 ${fmtMoney(CARD.bal)} · 빚 ${fmtMoney(ME.debt || 0)}${CREDIT.blocked() ? ' · 신용불량' : ''}`, it);
  },
  nextLine() { const sc = this.score(); const nx = LOANS.find(L => L.min > sc); return nx ? `${nx.min - sc}점 더 오르면 ${nx.n}(최대 ${fmtMoney(nx.max)})이 열린다` : '모든 대출 상품을 쓸 수 있다'; },
  depMenu() {
    const room = DEP_MAX - this.depSum(), have = Math.max(0, ME.money) + CARD.bal;
    const opts = [100000, 300000, 500000, 1000000, 3000000].filter(a => a <= room).map(a => ({ ic: '', t: `${fmtMoney(a)} 맡기기`, p: '', d: `만기 때 ${fmtMoney(Math.round(a * (1 + DEP_RATE)))}`, dis: a > have, disMsg: '돈이 모자라다', fn: () => this.depOpen(a) }));
    if (room >= 100000 && have >= 100000) { const all = Math.min(room, Math.floor(have / 10000) * 10000); if (all >= 100000) opts.push({ ic: '', t: `가진 돈 거의 다 (${fmtMoney(all)})`, p: '', d: '만 원 단위', fn: () => this.depOpen(all) }); }
    UI.openMenu('정기예금', `한도 남은 ${fmtMoney(room)} · 예금 ${this.dep.length}/3건`, opts.length ? opts : [{ ic: '', t: '더 맡길 수 없다', p: '', dis: true, disMsg: '한도나 건수가 찼다' }]);
  },
  loanMenu(L) {
    const mx = this.offer(L); const steps = [50000, 100000, 300000, 500000, 1000000, 2000000, 3000000].filter(a => a < mx); if (mx > 0) steps.push(mx);
    UI.openMenu(L.n, `이자 ${Math.round(L.rate * 100)}% · 만기 플레이 ${L.term / 60}분 · 내 한도 ${fmtMoney(mx)}<br><small style="opacity:.75">만기를 넘기면 남은 돈이 빚으로 넘어가고 신용이 크게 떨어진다</small>`,
      steps.map(a => ({ ic: '', t: `${fmtMoney(a)} 빌리기`, p: '', d: `갚을 돈 ${fmtMoney(Math.round(a * (1 + L.rate)))}`, fn: () => this.borrow(L, a) })));
  },
  ptsItem() { return { ic: '', t: `카드 포인트 ${this.pts.toLocaleString('ko-KR')}점`, p: '', d: this.pts >= 1000 ? '눌러서 현금으로 바꾸기 (1점 = ₩1)' : '카드로 결제하면 1% 적립 · 1,000점부터 현금으로', dis: this.pts < 1000, disMsg: '1,000점부터 바꿀 수 있다', fn: () => { const n = this.pts; this.pts = 0; ME.money += n; sfx('cash'); toast(`카드 포인트 ${n.toLocaleString('ko-KR')}점 → ${fmtMoney(n)}`); } }; },
  // ---------- 금융 앱 (폰) ----------
  app() {
    const it = [];
    it.push({ ic: '', t: `신용 ${this.score()}점 · ${this.grade()}등급`, p: '', d: this.nextLine(), dis: true, disMsg: '청구서 기한 납부·대출 상환으로 오른다' });
    this.dep.forEach((d, i) => it.push({ ic: '', t: d.done ? `만기 예금 ${fmtMoney(d.amt)} → 카드로` : `예금 ${fmtMoney(d.amt)} · ${Math.ceil(d.left / 60)}분 남음`, p: '', d: d.done ? `카드 한도 남은 ${fmtMoney(CARD.room())} · 현금으로는 은행 창구` : '중도 해지는 은행 창구에서', dis: !d.done, disMsg: '만기 전 — 해지는 은행 창구에서', fn: () => this.depTake(i, 'card') }));
    if (this.loan) { const l = this.loan; it.push({ ic: '', t: `대출 ${fmtMoney(l.p + l.i)} · ${Math.ceil(l.left / 60)}분 남음`, p: '', d: '₩10,000 갚기', stay: true, fn: () => { this.repay(10000); setTimeout(() => this.app(), 20); return true; } }, { ic: '', t: `대출 전액 상환 ${fmtMoney(this.owed(true))}`, p: '', d: '이자 절반 감면', fn: () => this.repay('all') }); }
    it.push({ ic: '', t: `공과금 자동이체 ${this.auto ? '켜짐' : '꺼짐'}`, p: '', stay: true, fn: () => { this.auto = !this.auto; setTimeout(() => this.app(), 20); return true; } });
    it.push({ ic: '', t: `월급 자동 저축 ${this.pct}%`, p: '', d: '일해서 받은 돈의 일부를 카드로 (죽어도 안 잃음) · 눌러서 0→10→20→30%', stay: true, fn: () => { this.pct = (this.pct + 10) % 40; toast(`월급 자동 저축 ${this.pct}%`); setTimeout(() => this.app(), 20); return true; } });
    it.push(this.ptsItem());
    it.push({ ic: '', t: '가계부', p: '', d: LEDGER.todayLine(), fn: () => setTimeout(() => LEDGER.open(), 30) });
    UI.openMenu('금융', `현금 ${fmtMoney(ME.money)} · 카드 ${fmtMoney(CARD.bal)} · 예금 ${fmtMoney(this.depSum())} · 빚 ${fmtMoney(ME.debt || 0)}`, it);
  },
  phone() { return { ic: '', t: '금융 (예금·대출·신용)', p: 0, d: `${this.csLine()}${this.loan ? ` · 대출 ${fmtMoney(this.loan.p + this.loan.i)}` : ''}`, fn: () => setTimeout(() => this.app(), 30) }; },
});
// 은행 창구 → 새 메뉴 · 공과금 자동이체 · 납부 신용 · 카드 포인트 · 월급 자동 저축
CREDIT.bankMenu = function () { BANK2.counter(); };
{
  const _pay = LIFE.pay; LIFE.pay = function (b) { const over = b && b.over; const r = _pay.apply(this, arguments); if (r) { BANK2.csAdd(over ? 2 : 6, '청구서 납부'); LIFE2.ev('bill'); } return r; };
  const _bill = LIFE.bill; LIFE.bill = function (k) {
    const r = _bill.apply(this, arguments);
    try { if (BANK2.auto && this.d && this.d.bills.length) { const b = this.d.bills[this.d.bills.length - 1]; if (ME.money + CARD.bal >= b.amt) { setTimeout(() => { if (this.d.bills.includes(b) && this.pay(b)) toast(`자동이체로 ${b.name} ${fmtMoney(b.amt)} 납부`, 3000); }, 400); } else toast('자동이체 실패 — 돈이 모자라 청구서로 남았다', 3000); } } catch (e) { }
    return r;
  };
  const _cp = CARD.pay; CARD.pay = function (n) { const b0 = this.bal; const r = _cp.apply(this, arguments); if (r && !ADMIN.on && !BANK2._np) { const used = b0 - this.bal; if (used > 0) BANK2.pts += Math.floor(used * 0.01); } return r; };
  const _jp = JOBS.pay; JOBS.pay = function () {
    const m0 = ME.money; const r = _jp.apply(this, arguments); const gain = ME.money - m0;
    if (gain > 0 && !ADMIN.on) { LIFE2.ev('work', gain); if (BANK2.pct > 0) { const mv = Math.min(Math.floor(gain * BANK2.pct / 100), CARD.room()); if (mv > 0) { ME.money -= mv; CARD.bal += mv; } } }
    return r;
  };
}
// ---------- 가계부 ----------
const LEDGER_CAT = [['일', /알바|근무|급여|수당|월급|일당|직업|배달|업무|임금|봉급|순찰|훈련|진료|수확|벌목|사냥|퇴근/], ['식비', /식당|카페|편의점|음식|도시락|푸드|냠|먹|김밥|분식|한식|중식|일식|치킨|버거|술|클럽|급식/], ['교통', /택시|주유|정비|차량|주차|버스|엔진|수리|차고|딜러|자동차|오토바이|헬기/], ['집', /집|임대|건축|공과금|월세|땅|건물|열쇠/], ['금융', /금융|은행|예금|대출|카드|송금|복권|포인트|이자|빚|ATM|증시|주식|토큰/], ['의료', /병원|보험|치료|약|의사|구급/], ['벌금', /벌금|범칙금|압류|벌칙|보석|재판|출소/]];
const LEDGER = LIFE2.reg({
  key: 'ledger', list: [], last: null, _t: 0, lastToast: '', lastToastT: 0, lastMenu: '', lastMenuT: 0,
  load(v) { this.list = v && Array.isArray(v.l) ? v.l.slice(-60).filter(e => Array.isArray(e) && e.length >= 4).map(e => [+e[0] || 0, String(e[1] || '').slice(0, 24), Math.round(+e[2] || 0), String(e[3] || '기타').slice(0, 4)]) : []; this.last = null; },
  save() { return { l: this.list.slice(-60) }; },
  total() { return Math.floor(ME.money) + Math.floor(CARD.bal); },
  where() {
    if (ME.dead) return '사망 — 떨어뜨린 돈';
    if (UI.menuOpen) { const h = document.querySelector('#menuBox h2'); if (h && h.textContent) return h.textContent.trim().slice(0, 24); }
    if (G.t - this.lastMenuT < 1.5 && this.lastMenu) return this.lastMenu;
    if (G.t - this.lastToastT < 2.5 && this.lastToast) return this.lastToast.replace(/[—·(].*$/, '').trim().slice(0, 24) || '기타';
    return '기타';
  },
  cat(w, a) { if (/사망/.test(w)) return '기타'; for (const [c, re] of LEDGER_CAT) if (re.test(w)) return a > 0 && /식비|교통|의료|벌금/.test(c) ? '기타' : c; return a > 0 && JOBS.id !== 'none' && /이번|받|\+/.test(w) ? '일' : '기타'; },
  tick(dt) {
    this._t += dt; if (this._t < 0.4) return; this._t = 0;
    const t = this.total(); if (this.last === null || ADMIN.on) { this.last = t; return; }
    const d = t - this.last; this.last = t; if (!d) return;
    const w = this.where(); const c = this.cat(w, d);
    this.list.push([Date.now(), w, d, c]); if (this.list.length > 60) this.list.splice(0, this.list.length - 60);
    LIFE2.ev(d > 0 ? 'income' : 'spend', Math.abs(d));
  },
  today() { const t0 = new Date(); t0.setHours(0, 0, 0, 0); const k = t0.getTime(); let inc = 0, out = 0; const by = {}; for (const [ts, , a, c] of this.list) { if (ts < k) continue; if (a > 0) inc += a; else out -= a; by[c] = (by[c] || 0) + a; } return { inc, out, by }; },
  todayLine() { const T = this.today(); return `오늘 수입 ${fmtMoney(T.inc)} · 지출 ${fmtMoney(T.out)}`; },
  open() {
    const T = this.today(); const cats = Object.entries(T.by).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    const rows = this.list.slice(-25).reverse().map(([ts, w, a, c]) => { const d = new Date(ts); return `<tr><td>${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</td><td>${escHtml(c)}</td><td>${escHtml(w)}</td><td class="${a > 0 ? 'pos' : 'neg'}">${a > 0 ? '+' : '-'}${fmtMoney(Math.abs(a))}</td></tr>`; }).join('');
    const catHtml = cats.length ? cats.map(([c, a]) => `<b>${escHtml(c)}</b> <span class="${a > 0 ? 'pos' : 'neg'}">${a > 0 ? '+' : '-'}${fmtMoney(Math.abs(a))}</span>`).join(' · ') : '오늘 기록 없음';
    UI.openMenu('가계부', `오늘 수입 <b style="color:#7dff9a">${fmtMoney(T.inc)}</b> · 지출 <b style="color:#ff9a8a">${fmtMoney(T.out)}</b><br><small>${catHtml}</small><table class="w1tbl">${rows || '<tr><td>아직 기록이 없다</td></tr>'}</table>`, [
      { ic: '', t: '기록 지우기', p: '', d: '두 번 누르면 전부 지운다', fn: b => { if (!LIFE2.confirm(b, '한 번 더 누르면 전부 지운다')) return true; this.list = []; toast('가계부를 비웠다'); } }]);
  },
});
{ const _cm = UI.closeMenu; UI.closeMenu = function () { try { const h = document.querySelector('#menuBox h2'); if (this.menuOpen && h && h.textContent) { LEDGER.lastMenu = h.textContent.trim().slice(0, 24); LEDGER.lastMenuT = G.t; } } catch (e) { } return _cm.apply(this, arguments); }; }
{ const _t0 = toast; toast = function (msg, dur) { try { LEDGER.lastToast = String(msg || ''); LEDGER.lastToastT = G.t; } catch (e) { } return _t0.apply(this, arguments); }; }
// ---------- 송금 (금액 선택) ----------
const XFER_AMTS = [1000, 5000, 10000, 50000], XFER_CAP = 100000;
const XFER = {
  rx: new Map(),
  menu(rp) {
    UI.openMenu(`${rp.name}님에게 송금`, `현금 → 카드 순으로 나간다 · 받는 사람은 같은 사람에게서 10분에 ${fmtMoney(XFER_CAP)}까지만 받는다`, XFER_AMTS.map(a => ({ ic: '', t: `${fmtMoney(a)} 보내기`, p: fmtMoney(a), fn: b => { if (a >= 50000 && !LIFE2.confirm(b, `한 번 더 누르면 ${fmtMoney(a)} 송금`)) return true; this.send(rp, a); } })));
  },
  send(rp, a) {
    if (!G.players.has(rp.id)) { toast('상대가 접속해 있지 않다'); return; }
    if (CREDIT.blocked()) { toast('신용불량 상태에서는 송금할 수 없다'); sfx('error'); return; }
    if (!NET.rate('me-xfer', 5, 60)) { toast('송금이 너무 잦다 — 1분 뒤에'); return; }
    if (!BANK2.pay(a)) { toast('돈이 모자라다 (현금 + 카드)'); sfx('error'); return; }
    NET.send({ t: 'xfer', to: rp.id, a }); NET.send({ t: 'chat', m: `${ME.name} → ${rp.name} ${fmtMoney(a)} 송금`, sys: 1 });
    toast(`${rp.name}님에게 ${fmtMoney(a)} 송금 완료`); LIFE2.ev('xferOut', a); return true;
  },
  recv(m, f) {
    if (!f || !XFER_AMTS.includes(m.a)) return; const rp = G.players.get(f); if (!rp) return;
    const now = performance.now() / 1000; const L = (this.rx.get(f) || []).filter(x => now - x[0] < 600); const sum = L.reduce((s, x) => s + x[1], 0);
    if (sum + m.a > XFER_CAP || !NET.rate('xfer' + f, 5, 60)) { toast(`${rp.name}님의 송금을 받지 못했다 (10분 한도 ${fmtMoney(XFER_CAP)})`, 3000); return; }
    L.push([now, m.a]); this.rx.set(f, L); ME.money += m.a; sfx('cash'); toast(`${rp.name}님이 ${fmtMoney(m.a)}을(를) 보냈다`, 3600); LIFE2.ev('xferIn', m.a);
  },
};
// ---------- 즉석 복권 (편의점) ----------
// 장당 ₩1,000 · 게임 하루 5장 · 기대 환수 약 55% (5천 3% · 2천 7% · 1천 15% · 5만 0.2% · 50만 0.002%)
const LOTTO_TBL = [[500000, 0.00002], [50000, 0.002], [5000, 0.03], [2000, 0.07], [1000, 0.15]];
const LOTTO = LIFE2.reg({
  key: 'lotto', day: -1, n: 0, won: 0,
  load(v) { this.day = v ? (v.day | 0) : -1; this.n = v ? clamp(v.n | 0, 0, 5) : 0; this.won = v ? Math.max(0, v.won | 0) : 0; },
  save() { return { day: this.day, n: this.n, won: this.won }; },
  left() { if (this.day !== G.day) return 5; return Math.max(0, 5 - this.n); },
  draw() { const r = Math.random(); let acc = 0; for (const [p, q] of LOTTO_TBL) { acc += q; if (r < acc) return p; } return 0; },
  item() { const l = this.left(); return { ic: '', t: `즉석 복권 (오늘 남은 ${l}장)`, p: 1000, d: '긁어서 같은 금액 3개면 당첨 · 게임 하루 5장', dis: !l, disMsg: '오늘은 더 살 수 없다 — 내일 다시', fn: () => { if (this.day !== G.day) { this.day = G.day; this.n = 0; } this.n++; setTimeout(() => this.scratch(this.draw()), 40); } }; },
  scratch(prize) {
    LIFE2.ev('lotto');
    const sym = [1000, 2000, 5000, 50000, 500000].map(v => v >= 10000 ? (v / 10000) + '만' : (v / 1000) + '천');
    const win = prize ? (prize >= 10000 ? (prize / 10000) + '만' : (prize / 1000) + '천') : null;
    let cells; if (win) cells = [win, win, win]; else { do { cells = [pick(sym), pick(sym), pick(sym)]; } while (cells[0] === cells[1] && cells[1] === cells[2]); }
    UI.openMenu('즉석 복권', '세 칸을 눌러 긁자 · 같은 금액 3개면 그 금액 당첨', [], { extra: `<div class="w1tick">${cells.map((c, i) => `<button type="button" data-i="${i}">긁기</button>`).join('')}</div><div class="desc" id="w1lres" style="text-align:center;min-height:22px"></div>`, after: box => {
      let open = 0, settled = false; const done = () => { if (settled) return; settled = true; const r = box.querySelector('#w1lres') || document.createElement('div'); if (prize) { ME.money += prize; this.won += prize; sfx('levelup'); r.innerHTML = `<b style="color:#7dff9a">당첨! ${fmtMoney(prize)}</b>`; if (prize >= 50000) { announce('복권 당첨!', fmtMoney(prize)); NET.send({ t: 'chat', sys: 1, m: `${ME.name}님이 즉석 복권 ${fmtMoney(prize)} 당첨!` }); } } else { sfx('error'); r.textContent = '꽝 — 다음 기회에'; } saveGame(); };
      box.querySelectorAll('.w1tick button').forEach(b => { b.onclick = () => { if (b.classList.contains('open')) return; b.classList.add('open'); b.textContent = cells[+b.dataset.i]; sfx('ui'); if (++open === 3) done(); }; });
      UI._onClose = () => { if (!settled) { done(); if (prize) toast(`복권을 다 긁지 않고 닫았다 — 당첨금 ${fmtMoney(prize)}은 받았다`, 3200); } };
    } });
  },
});
