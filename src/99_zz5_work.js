// @v 2026102402
// ================= 2차 G. 일 · 직업 깊이 (51~64) =================
// 출퇴근 기록 · 근무 평가 · 퇴직금 · 연속 근무 · 긴급 알바 · 새 직업 5종(요리사·버스 기사·환경미화원·정비사·기자) · 자격증 · 채용 정보 · 실업급여 · 이력서
// ---------- 새 직업 5종 ----------
const NEW_JOBS = [
  { id: 'cook', icon: '', name: '요리사', d: '식당 주방에서 주문서대로 요리 · 순서를 틀리면 실패', u: { top: 'doctor', topColor: '#f4f4f4', bottom: 'slacks', bottomColor: '#2a2a2a', hat: 'beanie', hatColor: '#f4f4f4' } },
  { id: 'busdrv', icon: '', name: '버스 기사', clean: 1, d: '차고지에서 회사 버스를 받아 정류장 4곳을 돌며 승객 태우기 · 운전면허 필요', u: { top: 'jacket', topColor: '#2a5a8a', bottom: 'slacks', bottomColor: '#1a2a3a', hat: 'cap', hatColor: '#2a5a8a' } },
  { id: 'cleaner', icon: '', name: '환경미화원', d: '거리의 쓰레기봉투 수거 · 도시 청결도가 올라간다', u: { top: 'vest', topColor: '#e8a018', bottom: 'cargo', bottomColor: '#3a4a5a', hat: 'cap', hatColor: '#e8a018' } },
  { id: 'mechanic', icon: '', name: '정비사', d: '고장 차량 출장 수리 · 다른 플레이어 차 수리 제안 · 정비 자격증 필요', u: { top: 'long', topColor: '#3a4a6a', bottom: 'cargo', bottomColor: '#2a3346', hat: 'cap', hatColor: '#c83a2a' } },
  { id: 'reporter', icon: '', name: '기자', clean: 1, d: '사건·사고 현장을 취재해 서불리 일보에 기사 송고 · 특종은 두 배', u: { top: 'suit', topColor: '#4a4a4a', bottom: 'jeans', bottomColor: '#2a3a5a', glasses: 'glasses' } },
];
{
  const gi = JOB_LIST.findIndex(j => j.id === 'gangA'); JOB_LIST.splice(gi < 0 ? JOB_LIST.length : gi, 0, ...NEW_JOBS);
  for (const j of NEW_JOBS) JOB_BY[j.id] = j;
  Object.assign(CAREER_REQ, { cook: { tot: 8 }, busdrv: { tot: 15, credit: 1 }, mechanic: { tot: 20 }, reporter: { tot: 25, credit: 1 } });
  Object.assign(CAREER_PAYK, { cook: 0.55, busdrv: 0.6, cleaner: 0.45, mechanic: 0.6, reporter: 0.65 });
  Object.assign(JOB_TIER, { cleaner: 0, cook: 1, busdrv: 2, mechanic: 2, reporter: 2 });
}
const CERTS = {
  cook: { n: '조리기능사', fee: 10000, job: 'cook', Q: [
    ['날고기와 채소를 다룰 때 가장 안전한 방법은?', ['도마·칼을 색깔별로 따로 쓴다', '물로만 헹구고 같이 쓴다', '아무 도마나 쓴다'], 0],
    ['식중독을 막는 냉장 보관 온도는?', ['5도 이하', '15도 정도', '25도 정도'], 0],
    ['프라이팬 기름에 불이 붙었다. 올바른 행동은?', ['뚜껑을 덮어 공기를 막는다', '물을 붓는다', '부채질한다'], 0],
    ['조리 전 손 씻기로 맞는 것은?', ['비누로 30초 이상', '물로 5초', '장갑을 끼면 안 씻어도 된다'], 0],
    ['한 번 해동한 고기는?', ['다시 얼리지 않고 바로 조리한다', '다시 얼려도 괜찮다', '실온에 하루 둔다'], 0],
    ['국물 요리의 간은 언제 맞출까?', ['마지막에 맛을 보고', '처음에 한꺼번에', '간은 안 맞춘다'], 0],
    ['조리복과 모자를 쓰는 가장 큰 이유는?', ['위생과 안전', '멋', '손님이 좋아해서'], 0],
  ] },
  mech: { n: '자동차정비기능사', fee: 15000, job: 'mechanic', Q: [
    ['엔진오일 경고등이 켜지면?', ['차를 세우고 오일을 점검한다', '계속 달린다', '와이퍼를 켠다'], 0],
    ['타이어 공기압이 너무 낮으면?', ['연비가 나빠지고 위험하다', '더 빨라진다', '아무 영향이 없다'], 0],
    ['브레이크를 밟을 때 끽 소리가 계속 나면?', ['브레이크 패드를 점검한다', '경적을 울린다', '무시한다'], 0],
    ['방전된 배터리에 점프선을 연결할 때 먼저 잇는 쪽은?', ['양극(+)', '음극(-)', '아무 쪽이나'], 0],
    ['냉각수 뚜껑은 언제 열어야 할까?', ['엔진이 충분히 식은 뒤', '달린 직후 뜨거울 때', '시동이 걸린 채로'], 0],
    ['차를 들어 올리고 밑에서 작업할 때는?', ['잭과 안전 받침대를 함께 쓴다', '잭만 쓴다', '벽돌을 괸다'], 0],
    ['와이퍼 고무를 바꿀 때는?', ['유리에 줄무늬가 남을 때', '비가 안 올 때만', '바꿀 필요가 없다'], 0],
  ] },
};
const COOK_REC = [['김치찌개', ['육수', '김치', '돼지고기', '두부']], ['된장찌개', ['육수', '된장', '애호박', '두부']], ['비빔밥', ['밥', '나물', '고추장', '달걀']], ['볶음밥', ['기름', '달걀', '밥', '간장']], ['라면', ['물 끓이기', '면', '수프', '파']], ['떡볶이', ['육수', '고추장', '떡', '어묵']]];
const COOK_POOL = ['육수', '김치', '돼지고기', '두부', '된장', '애호박', '밥', '나물', '고추장', '달걀', '기름', '간장', '면', '수프', '파', '떡', '어묵', '설탕'];
const FIX_STEPS = ['보닛 열기', '원인 점검', '부품 교체', '시동 확인'], FIX_BAD = ['경적 울리기', '창문 닦기', '라디오 켜기'];
const W_GRADE = [['S', 30, 1.08], ['A', 18, 1.05], ['B', 8, 1.02], ['C', 3, 1], ['D', 1, 1]];
const GIG_SHOPS = ['bakery', 'flower', 'books', 'cinema', 'post', 'laundry', 'hair', 'icecream', 'karaoke', 'arcade', 'dept', 'hyper', 'electro', 'furniture', 'museum', 'library'];
const WORK = LIFE2.reg({
  key: 'work', log: [], wkPaid: '', join: null, unemp: null, cert: {}, certCool: 0, gigs: null, gig: null, streak: 0, _lp: 0, bag: null, story: null, bus: null, _t: 0,
  load(v) {
    v = v || {}; const N = LIFE2.num;
    this.log = Array.isArray(v.log) ? v.log.filter(e => e && /^\d{4}-\d\d-\d\d$/.test(e.d)).slice(-14).map(e => ({ d: e.d, n: Math.floor(N(e.n, 0, 9999)), m: Math.floor(N(e.m, 0, 1e9)) })) : [];
    this.wkPaid = typeof v.wkPaid === 'string' ? v.wkPaid.slice(0, 10) : '';
    this.join = v.join && typeof v.join.j === 'string' ? { j: v.join.j, e: Math.floor(N(v.join.e, 0, 1e6)) } : null;
    this.unemp = v.unemp && v.unemp.n > 0 ? { n: Math.floor(N(v.unemp.n, 0, 5)), t: N(v.unemp.t, 0, 180, 180) } : null;
    this.cert = {}; if (v.cert && typeof v.cert === 'object') for (const k in CERTS) if (v.cert[k]) this.cert[k] = 1;
    this.certCool = N(v.certCool, 0, 600); this.gigs = null; this.gig = null; this.streak = 0;
    if (!this.join && JOBS.id !== 'none') this.join = { j: JOBS.id, e: CAREER.of(JOBS.id) };
  },
  save() { return { log: this.log, wkPaid: this.wkPaid, join: this.join, unemp: this.unemp, cert: this.cert, certCool: Math.round(this.certCool) }; },
  day(d = LIFE2.today()) { let e = this.log.find(x => x.d === d); if (!e && d === LIFE2.today()) { e = { d, n: 0, m: 0 }; this.log.push(e); if (this.log.length > 14) this.log.shift(); } return e || { d, n: 0, m: 0 }; },
  grade(d = LIFE2.today(-1)) { const e = this.log.find(x => x.d === d); if (!e || !e.n) return null; for (const g of W_GRADE) if (e.n >= g[1]) return g; return null; },
  mul() { const g = this.grade(); return (g ? g[2] : 1) * (1 + 0.02 * Math.min(5, this.streak)); },
  // ---------- 매 지급 ----------
  prePay(n, why, key) {
    if (key === 'raw' || ADMIN.on || !(n > 0)) return null;
    const now = LIFE2.pt; this.streak = now - this._lp < 180 && this._lp ? this.streak + 1 : 0; this._lp = now;
    if (this.streak >= 2 && this.streak <= 5) toast(`연속 근무 ${this.streak + 1}번째 — 수당 +${this.streak * 2}%`, 2000);
    return this.mul();
  },
  onPay(delta) { if (ADMIN.on || delta <= 0) return; const e = this.day(); e.n++; e.m += delta; this.weekCheck(); },
  weekCheck() {
    const wk = LIFE2.week(); if (this.wkPaid === wk) return; let days = 0;
    for (let i = 0; i < 7; i++) { const d = LIFE2.today(-i); if (d < wk) break; const e = this.log.find(x => x.d === d); if (e && e.n >= 5) days++; }
    if (days >= 5) { this.wkPaid = wk; ME.money += 10000; setTimeout(() => CINE.big('개근 수당', '이번 주 5일 출근 (하루 5번 이상 근무) · +₩10,000', '#7fd88a', 3200), 500); saveGame(); }
  },
  // ---------- 직업이 바뀔 때: 퇴직금 · 실업급여 ----------
  onSet(prev, silent, crim) {
    const now = JOBS.id; if (prev === now) return;
    const gang = prev === 'gangA' || prev === 'gangB';
    if (prev !== 'none' && !gang && !crim && this.join && this.join.j === prev && !ADMIN.on) {
      const got = CAREER.of(prev) - this.join.e;
      if (got >= 30) { const sv = Math.min(50000, got * 150); ME.money += sv; setTimeout(() => announce('퇴직금', `${JOB_BY[prev] ? JOB_BY[prev].name : prev} 근무 ${got}회 · +${fmtMoney(sv)}`), 700); }
      if (now === 'none' && silent && got >= 20) { this.unemp = { n: 5, t: 180 }; setTimeout(() => toast('실업급여 대상 — 3분마다 ₩1,500씩 5번 (새 직장을 구하면 끝)', 4500), 1400); }
      else if (now === 'none' && !silent) setTimeout(() => toast('스스로 그만두면 실업급여 대상이 아니다', 3000), 1400);
    }
    if (now !== 'none') this.unemp = null;
    this.join = now !== 'none' ? { j: now, e: CAREER.of(now) } : null;
  },
  tick(dt) {
    this._t += dt; if (this._t < 1) return; const s = this._t; this._t = 0;
    if (ADMIN.on || !LIFE2.playing()) return;
    if (this.certCool > 0) this.certCool = Math.max(0, this.certCool - s);
    if (this.unemp && JOBS.id === 'none' && !ME.jail) { if ((this.unemp.t -= s) <= 0) { this.unemp.t = 180; this.unemp.n--; ME.money += 1500; toast(`실업급여 +₩1,500 (남은 ${this.unemp.n}번)`, 2600); if (this.unemp.n <= 0) this.unemp = null; } }
    this.gigTick(); this.busTick(s);
  },
  // ---------- 긴급 알바 공고 (55) ----------
  gigList() {
    if (this.gigs && this.gigs.day === G.day) return this.gigs.L;
    const bs = BUILDINGS.filter(b => b && b.door && GIG_SHOPS.includes(b.genre)); const L = [];
    for (let i = 0; i < 3 && bs.length; i++) { const b = bs[Math.floor(Math.random() * bs.length)]; const h0 = Math.floor((G.time % 24) + 1 + i * 2 + Math.random() * 2) % 24; L.push({ b: b.id, n: b.name || '가게', x: b.door.x, z: b.door.z, h0, pay: Math.round(rnd(1500, 2600) / 100) * 100, done: false }); }
    this.gigs = { day: G.day, L }; return L;
  },
  gigWin(g) { const t = G.time % 24; const d = (t - g.h0 + 24) % 24; return d < 2 ? (d > 0.5 ? 'late' : 'on') : (g.h0 - t + 24) % 24 < 12 ? 'wait' : 'gone'; },
  gigTick() { const g = this.gig; if (g && this.gigWin(g) === 'gone') { this.gig = null; toast(`알바 공고가 끝났다 — ${g.n}`, 3000); } },
  gigOpen() {
    const L = this.gigList(); const hh = h => String(h).padStart(2, '0') + ':00';
    const it = L.map(g => { const w = this.gigWin(g); const mine = this.gig === g; return { ic: '', t: `${g.n} · ${hh(g.h0)}~${hh((g.h0 + 2) % 24)}`, p: fmtMoney(g.pay), d: g.done ? '끝냄' : mine ? '지원함 — 시간에 맞춰 가게 앞에서 E' : w === 'gone' ? '마감' : `${Math.round(Math.hypot(g.x - anchorOf(ME).x, g.z - anchorOf(ME).z))}m · ${w === 'on' || w === 'late' ? '지금 근무 시간' : '근무 전'} · 30분 넘게 늦으면 30% 감액`, dis: g.done || w === 'gone', disMsg: g.done ? '이미 했다' : '마감됐다', fn: () => { this.gig = g; NAV.mark(g.x, g.z, g.n + ' 알바'); } }; });
    UI.openMenu('긴급 알바 공고', `게임 하루마다 새 공고 3개 · 시간이 정해진 단기 알바 (40초)<br>지금 ${hh(Math.floor(G.time % 24))}`, it);
  },
  // ---------- 상호작용 ----------
  interact(cand) {
    if (ME.dead || ME.jail || ME.vehicle || JOBS.chan) return;
    const g = this.gig; if (g && !g.done && !INTERIOR.cur) { const d = Math.hypot(g.x - ME.x, g.z - ME.z); if (d < 5) { const w = this.gigWin(g); cand(d - 0.3, w === 'wait' ? { label: `알바 시작 전 (${String(g.h0).padStart(2, '0')}:00부터)`, key: 'E', fn: () => toast('아직 근무 시간이 아니다') } : { label: `긴급 알바 시작 (40초 · ${fmtMoney(g.pay)}${w === 'late' ? ' · 지각 30% 감액' : ''})`, key: 'E', fn: () => JOBS.channel(40, '긴급 알바 중', () => { const late = this.gigWin(g) === 'late'; g.done = true; this.gig = null; JOBS.pay(Math.round(g.pay * (late ? 0.7 : 1)), `${g.n} 긴급 알바${late ? ' (지각)' : ''}`, 'part'); }) }); } }
    const t = JOBS.task; if (!t || !t.w2 || INTERIOR.cur) return; const d = Math.hypot(t.x - ME.x, t.z - ME.z); if (d > t.r) return;
    if (t.kind === 'cook') cand(d - 0.4, { label: `주방 근무 — ${t.name} (주문서 3장)`, key: 'E', fn: () => this.cookGame(3, 0) });
    if (t.kind === 'trash') cand(d - 0.4, { label: '쓰레기봉투 수거', key: 'E', fn: () => JOBS.channel(2, '쓰레기 수거 중', () => this.trashDone()) });
    if (t.kind === 'fix') cand(d - 0.4, { label: '고장 차량 출장 수리', key: 'E', fn: () => LIFE2.order('출장 수리', '정비 순서대로 누르자 (두 번 틀리면 실패)', FIX_STEPS, FIX_STEPS.concat(FIX_BAD), ok => { if (ok) { JOBS.pay(1500, '출장 수리'); JOBS.later(); } else toast('수리 실패 — 다시 해 보자'); }) });
    if (t.kind === 'scene') cand(d - 0.4, { label: `취재 사진 찍기 — ${t.name}`, key: 'E', fn: () => JOBS.channel(3, '취재 중 (사진 찍는 중)', () => { sfx('ui'); this.story = { v: t.v, n: t.name }; const b = LIFE2.nearB(x => x.genre === 'news'); if (b) { JOBS.task = { kind: 'desk', w2: 1, e: 1, x: b.door.x, z: b.door.z, r: 5, label: `서불리 일보에 기사 송고 (${t.name})` }; JOBS.updateHud(); toast('취재 완료 — 서불리 일보로 가서 기사를 넘기자', 3000); } else { JOBS.pay(t.v, '기사 송고 (온라인)'); this.story = null; JOBS.later(); } }) });
    if (t.kind === 'desk' && this.story) cand(d - 0.4, { label: '기사 송고', key: 'E', fn: () => JOBS.channel(4, '기사 쓰는 중', () => { const s = this.story; this.story = null; JOBS.pay(s.v, `기사 송고 — ${s.n}`); JOBS.later(); }) });
    if (t.kind === 'bus0') cand(d - 0.4, { label: '버스 차고지 — 회사 버스 받기', key: 'E', fn: () => this.busGet() });
  },
  // 다른 플레이어의 망가진 차: 정비사가 수리 제안
  interact2(cand) {
    if (JOBS.id !== 'mechanic' || ME.vehicle || ME.dead) return;
    for (const v of vehicles.values()) { if (!v.owner || v.owner === ME.id || !G.players.has(v.owner) || v.dead || !v.M || v.hp > v.M.hp * 0.85) continue; const d = Math.hypot(v.x - ME.x, v.z - ME.z); if (d < 4) { const rp = G.players.get(v.owner); cand(d, { label: `${rp.name}님 차 수리 제안 (₩5,000)`, key: 'E', fn: () => { if (!NET.rate('mOff', 3, 60)) { toast('잠시 뒤에 다시'); return; } NET.send({ t: 'mOffer', to: v.owner, id: v.id }); toast(`${rp.name}님에게 수리를 제안했다`); } }); break; } }
  },
  onMOffer(m, f) {
    const rp = G.players.get(f); const v = vehicles.get(m.id); if (!rp || rp.jb !== 'mechanic' || !v || v.owner !== ME.id || v.dead || !NET.rate('mo' + f, 3, 60)) return;
    if (Math.hypot(rp.x - v.x, rp.z - v.z) > 8) return;
    UI.openMenu('정비사의 수리 제안', `${escHtml(rp.name)} 정비사가 ${escHtml(v.M.name)} (차체 ${Math.round(v.hp / v.M.hp * 100)}%)를 고쳐 주겠다고 한다`, [
      { ic: '', t: '수리 맡기기', p: '₩5,000', d: '송금하면 바로 100%로 고쳐진다', fn: () => { if (!G.players.has(f) || !vehicles.get(m.id)) return; if (!XFER.send(rp, 5000)) return; v.hp = v.M.hp; v.burnT = 0; VC.save(v); sfx('levelup'); toast('차를 고쳤다'); NET.send({ t: 'mDone', to: f }); } },
      { ic: '', t: '거절', p: '', fn: () => { } }]);
  },
  onMDone(m, f) { if (JOBS.id === 'mechanic' && NET.rate('md' + f, 3, 60) && G.players.has(f)) JOBS.pay(400, '출장 수리 실적'); },
  // ---------- 요리 미니게임 ----------
  cookGame(left, good) {
    if (left <= 0) { if (good) toast(`주문 ${good}/3 완료`); JOBS.later(); return; }
    const [n, seq] = pick(COOK_REC); const ch = seq.slice(); while (ch.length < 6) { const c = pick(COOK_POOL); if (!ch.includes(c)) ch.push(c); }
    LIFE2.order(`주문서 — ${n}`, `레시피: <b>${seq.join(' → ')}</b><br>순서대로 넣자 (두 번 틀리면 실패)`, seq, ch, ok => { if (ok) JOBS.pay(500, `${n} 완성`); else toast(`${n} 실패 — 다음 주문`); setTimeout(() => this.cookGame(left - 1, good + (ok ? 1 : 0)), 300); });
  },
  // ---------- 환경미화원 ----------
  trashDone() { this.bagN = (this.bagN || 0) + 1; JOBS.pay(260, '쓰레기 수거'); try { SYS.d.clean = Math.min(100, SYS.d.clean + 0.6); } catch (e) { } if (this.bagN % 6 === 0) JOBS.pay(800, '수거 차량에 넘김 (6봉투)'); JOBS.newTask(); },
  bagMesh(t) {
    if (!this.bag) { const mb = new MB(); mb.box(0, 0, 0, 0.55, 0.6, 0.45, C(0x1a1a1a)); mb.box(0, 0.6, 0, 0.2, 0.12, 0.2, C(0xe8c040)); this.bag = new THREE.Mesh(mb.geo(), MAT.plain); this.bag.castShadow = false; scene.add(this.bag); }
    this.bag.visible = !!t; if (t) this.bag.position.set(t.x, groundHeight(t.x, t.z), t.z);
  },
  // ---------- 버스 기사 ----------
  busGet() {
    const st = MOVE.stops[0]; if (!st) return; const id = 'bus_' + ME.id; let v = vehicles.get(id);
    if (v && v.driver && v.driver !== ME.id) { toast('버스를 다른 사람이 운전 중이다'); return; }
    if (v) { if (ME.vehicle === v) exitVehicle(true); v.remove(); NET.send({ t: 'vdel', id }); }
    const p = JOBS.roadPoint(st.x + 8, st.z + 8); v = new Vehicle(id, 'van', '#2a6ad0', p.x, p.z, 0, { owner: ME.id }); v.dyn = true; v.ctrl = 'local'; v.mesh.visible = true; v.speed = 0; VC.init(v); v.fuel = 100;
    NET.send({ t: 'vspawn', id, model: 'van', color: '#2a6ad0', x: p.x, z: p.z, yaw: 0, owner: ME.id }); sfx('levelup');
    this.bus = { i: 0, L: MOVE.route(4), hold: 0 }; toast('회사 버스를 받았다 — 타고(F) 첫 정류장으로', 3500); this.busTask();
  },
  busTask() { const b = this.bus; if (!b) return; const s = b.L[b.i]; JOBS.task = { kind: 'busStop', w2: 1, passive: 1, x: s.x, z: s.z, r: 10, label: `다음 정류장: ${s.n} (${b.i + 1}/${b.L.length}) · 버스로 와서 멈추기` }; JOBS.updateHud(); },
  busTick(s) {
    const b = this.bus, t = JOBS.task; if (!b || JOBS.id !== 'busdrv' || !t || t.kind !== 'busStop') return; const v = ME.vehicle;
    if (!v || v.id !== 'bus_' + ME.id || ME.seat !== 'd') return;
    if (Math.hypot(v.x - t.x, v.z - t.z) < t.r && Math.abs(v.speed || 0) < 1.5) { b.hold += s; if (b.hold >= 2) { b.hold = 0; const pax = 1 + Math.floor(Math.random() * 4); JOBS.pay(300 + pax * 60, `${b.L[b.i].n} 정류장 · 승객 ${pax}명`); b.i++; if (b.i >= b.L.length) { JOBS.pay(1200, '노선 완주'); this.bus = null; JOBS.later(); } else this.busTask(); } }
    else b.hold = 0;
  },
  // ---------- 새 직업 업무 만들기 ----------
  newTask(id) {
    const a = anchorOf(ME); const ring = (lo, hi) => { for (let k = 0; k < 24; k++) { const an = Math.random() * TAU, d = rnd(lo, hi); const p = JOBS.roadPoint(a.x + Math.sin(an) * d, a.z + Math.cos(an) * d); const dd = Math.hypot(p.x - a.x, p.z - a.z); if (dd > lo * 0.6 && dd < hi * 1.3 && regionAt(p.x, p.z) !== 'agaton') return p; } return null; };
    if (id === 'cook') { const b = LIFE2.nearB(b => b.kind === 'restaurant'); if (b) return { kind: 'cook', w2: 1, e: 1, x: b.door.x, z: b.door.z, r: 4, name: b.name || '식당', label: `식당 주방 근무 — ${b.name || '식당'}` }; }
    if (id === 'cleaner') { const p = ring(30, 150); if (p) return { kind: 'trash', w2: 1, e: 1, x: p.x, z: p.z, r: 2.6, label: '쓰레기봉투 수거' }; }
    if (id === 'mechanic') { const p = ring(80, 400); if (p) return { kind: 'fix', w2: 1, e: 1, x: p.x, z: p.z, r: 4, label: '고장 차량 출장 수리 요청' }; }
    if (id === 'reporter') {
      let best = null; for (const v of vehicles.values()) if (v.dead && Math.hypot(v.x - a.x, v.z - a.z) < 700) { best = { x: v.x, z: v.z, name: '교통사고 현장', v: 2600 }; break; }
      if (!best) for (const rp of G.players.values()) if ((rp.wanted || 0) >= 2) { const q = anchorOf(rp); best = { x: q.x, z: q.z, name: '경찰 추격 현장', v: 2600 }; break; }
      if (!best) { const f = pick(FACILITIES.filter(f => ['club', 'casino', 'zoo', 'hospital', 'police', 'govt', 'school'].includes(f.type) && Math.hypot(f.x - a.x, f.z - a.z) < 900)); if (f) best = { x: f.x, z: f.z, name: `${f.name || placeName(f.x, f.z)} 취재`, v: 1200 }; }
      if (best) return Object.assign({ kind: 'scene', w2: 1, e: 1, r: 14, label: `취재: ${best.name}${best.v > 2000 ? ' (특종)' : ''}` }, best);
    }
    if (id === 'busdrv') { if (this.bus) { const s = this.bus.L[this.bus.i]; return { kind: 'busStop', w2: 1, passive: 1, x: s.x, z: s.z, r: 10, label: `다음 정류장: ${s.n}` }; } const st = MOVE.stops[0]; if (st) return { kind: 'bus0', w2: 1, e: 1, x: st.x, z: st.z, r: 6, label: `버스 차고지 (${st.n})에서 버스 받기` }; }
    return { kind: 'idle', label: '다음 업무 대기 중', retry: G.t + 15 };
  },
  // ---------- 폰 앱 ----------
  certOpen() {
    const it = Object.entries(CERTS).map(([k, C2]) => ({ ic: '', t: `${C2.n}${this.cert[k] ? ' (취득)' : ''}`, p: this.cert[k] ? '' : C2.fee, d: this.cert[k] ? `${C2.job ? JOB_BY[C2.job].name : '총포사 폭발물 구매'} 지원 가능` : `필기 5문제 중 4개 이상 · ${C2.job ? JOB_BY[C2.job].name : '총포사 폭발물 구매'} 지원에 필요`, dis: !!this.cert[k] || this.certCool > 0, disMsg: this.cert[k] ? '이미 땄다' : `떨어진 직후 — ${Math.ceil(this.certCool)}초 뒤 재응시`, fn: () => LIFE2.quiz(C2.n, C2.Q, 5, 4, r => { this.cert[k] = 1; sfx('levelup'); CINE.big(`${C2.n} 합격`, `${r}/5 정답 · 이제 ${C2.job ? JOB_BY[C2.job].name : '총포사 폭발물 구매'}에 지원할 수 있다`, '#7fd88a', 3200); saveGame(); }, r => { this.certCool = 120; toast(`불합격 (${r}/5) — 2분 뒤 다시 응시`, 3500); sfx('error'); }) }));
    it.push({ ic: '', t: `운전면허${MOVE.lic ? ' (취득)' : ''}`, p: '', d: MOVE.licLine(), fn: () => setTimeout(() => MOVE.licOpen(), 30) });
    UI.openMenu('자격증', '시험 응시료는 응시할 때 낸다 · 떨어지면 2분 뒤 재응시 (플레이 시간)', it);
  },
  recOpen() {
    const row = (a, b, c, d) => `<tr><td>${a}</td><td>${b}</td><td>${c}</td><td>${d}</td></tr>`; let rows = '';
    for (let i = 0; i < 7; i++) { const d = LIFE2.today(-i), e = this.log.find(x => x.d === d); const g = e && e.n ? W_GRADE.find(q => e.n >= q[1]) : null; rows += row(d.slice(5).replace('-', '/') + (i ? '' : ' (오늘)'), e ? e.n + '번' : '-', e ? fmtMoney(e.m) : '-', g ? g[0] : '-'); }
    const g = this.grade(); const wk = LIFE2.week(); let days = 0; for (let i = 0; i < 7; i++) { const d = LIFE2.today(-i); if (d < wk) break; const e = this.log.find(x => x.d === d); if (e && e.n >= 5) days++; }
    const j = this.join && this.join.j === JOBS.id ? CAREER.of(JOBS.id) - this.join.e : 0;
    UI.openMenu('근무 기록 · 평가', `오늘 수당 배율 <b>x${this.mul().toFixed(2)}</b> (어제 평가 ${g ? g[0] : '없음'}${this.streak ? ` · 연속 근무 ${this.streak + 1}번째` : ''})<br>이번 주 개근 ${days}/5일${this.wkPaid === wk ? ' · 수당 받음' : ' · 5일이면 ₩10,000'}${JOBS.id !== 'none' ? ` · 지금 직장 근무 ${j}회 (30회부터 퇴직금)` : ''}${this.unemp ? ` · 실업급여 ${this.unemp.n}번 남음` : ''}
<table class="w1tbl"><tr><td>날짜</td><td>근무</td><td>번 돈</td><td>평가</td></tr>${rows}</table><small style="opacity:.75">평가: 하루 근무 30번 S(+8%) · 18번 A(+5%) · 8번 B(+2%) — 다음 날 수당에 적용</small>`, []);
  },
  jobsOpen() {
    const it = JOB_LIST.filter(j => j.id !== 'none').map(j => { const why = CAREER.why(j.id) || this.certWhy(j.id); const lock = ECON.jobLocked(j.id); return { ic: '', t: `${j.name}${JOBS.id === j.id ? ' (재직 중)' : ''}`, p: '', d: `${lock ? '채용 중단' : why ? why.replace(/^\S+ /, '') : '지원 가능'} · 수입 배율 x${(CAREER_PAYK[j.id] ?? 1).toFixed(2)}${CAREER.reqText(j.id)}`, dis: true, disMsg: lock ? '경기가 나빠 채용 중단' : why || '휴대폰 > 직업에서 지원' }; });
    UI.openMenu('채용 정보', '지금 지원할 수 있는 일 · 조건 · 수입 배율 (직업 메뉴에서 지원)', it);
  },
  resume() {
    const top = Object.entries(CAREER.exp).filter(([k]) => JOB_BY[k] && k !== 'none').sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${JOB_BY[k].name} ${n}회 (${CAREER.rankName(k)})`).join(' · ') || '없음';
    const certs = [...Object.keys(this.cert).map(k => CERTS[k].n), ...(MOVE.lic ? ['운전면허'] : [])].join(' · ') || '없음';
    const good = this.resumeGood();
    UI.openMenu('이력서', `<table class="w1tbl"><tr><td>이름</td><td>${escHtml(ME.name)}</td></tr><tr><td>시민 레벨</td><td>${GOALS.lv} · ${GOALS.title()}</td></tr><tr><td>전체 경력</td><td>${CAREER.total()}회</td></tr><tr><td>주요 경력</td><td>${top}</td></tr><tr><td>자격증</td><td>${certs}</td></tr><tr><td>신용</td><td>${BANK2.csLine()}</td></tr><tr><td>평판</td><td>${REP.name()}</td></tr><tr><td>범죄 기록</td><td>${JOBS.criminal() ? '있음' : '없음'}</td></tr></table><small style="opacity:.8">${good ? '좋은 이력서 — 지원할 때 서류 합격률 +5%' : '시민 레벨 10 · 신용 5등급 이내 · 자격증 1개 이상이면 서류 합격률 +5%'}</small>`, []);
  },
  resumeGood() { return GOALS.lv >= 10 && BANK2.grade() <= 5 && (Object.keys(this.cert).length + (MOVE.lic ? 1 : 0)) >= 1 && !JOBS.criminal(); },
  certWhy(id) { if (id === 'cook' && !this.cert.cook) return '조리기능사 자격증이 필요하다 (폰 > 자격증)'; if (id === 'mechanic' && !this.cert.mech) return '자동차정비기능사 자격증이 필요하다 (폰 > 자격증)'; if (id === 'busdrv' && !MOVE.lic) return '운전면허가 필요하다 (폰 > 자격증)'; return null; },
  phone() {
    const g = this.grade();
    return [
      { ic: '', t: '근무 기록 · 평가', p: 0, d: `오늘 ${this.day().n}번 근무 · 배율 x${this.mul().toFixed(2)}${g ? ' · 어제 ' + g[0] : ''}`, fn: () => setTimeout(() => this.recOpen(), 30) },
      { ic: '', t: '긴급 알바 공고', p: 0, d: this.gig ? `지원함: ${this.gig.n}` : '시간이 정해진 단기 알바 3개', fn: () => setTimeout(() => this.gigOpen(), 30) },
      { ic: '', t: '채용 정보', p: 0, d: '직업별 조건 · 채용 상황', fn: () => setTimeout(() => this.jobsOpen(), 30) },
      { ic: '', t: '이력서', p: 0, d: this.resumeGood() ? '좋은 이력서 (합격률 +5%)' : '경력 · 자격증 · 신용 한 장으로', fn: () => setTimeout(() => this.resume(), 30) },
      { ic: '', t: '자격증', p: 0, d: `${Object.keys(this.cert).length + (MOVE.lic ? 1 : 0)}개 취득`, fn: () => setTimeout(() => this.certOpen(), 30) },
    ];
  },
});
// ---------- 연결 ----------
{
  // 수당 배율(평가·연속 근무)과 근무 기록
  const _jp = JOBS.pay; JOBS.pay = function (n, why, key) { const m = WORK.prePay(n, why, key); if (m && m !== 1) n = n * m; const t0 = ME.money + CARD.bal; const r = _jp.call(this, n, why, key); try { WORK.onPay(ME.money + CARD.bal - t0); } catch (e) { } return r; };
  LIFE2.wrap(JOBS, 'set', function (id, silent) { return { prev: this.id, silent: !!silent, crim: this.criminal() }; }, function (r, a, p) { if (p) WORK.onSet(p.prev, p.silent, p.crim); });
  LIFE2.wrap(JOBS, 'newTask', function () { if (NEW_JOBS.some(j => j.id === this.id)) { this.task = WORK.newTask(this.id); if (this.task && this.task.kind === 'idle') this.task.retry = G.t + 15; WORK.bagMesh(this.task && this.task.kind === 'trash' ? this.task : null); this.updateHud(); return false; } WORK.bagMesh(null); });
  LIFE2.wrap(JOBS, 'later', null, () => WORK.bagMesh(null));
  // 자격증 조건
  { const _w = CAREER.why; CAREER.why = function (id) { return _w.call(this, id) || (ADMIN.on ? null : WORK.certWhy(id)); }; }
  { const _rt = CAREER.reqText; CAREER.reqText = function (id) { const s = _rt.call(this, id); return s + (id === 'cook' ? ' · 조리기능사' : id === 'mechanic' ? ' · 정비기능사' : id === 'busdrv' ? ' · 운전면허' : ''); }; }
  // 좋은 이력서: 서류 합격률 +5%
  { const _pm = REP.passMul; REP.passMul = function () { return (_pm ? _pm.apply(this, arguments) : 1) * (WORK.resumeGood() ? 1.05 : 1); }; }
  // 정비사: 다른 플레이어 차 수리 제안
  LIFE2.reg({ key: 'work2', interact(c) { WORK.interact2(c); } });
}
