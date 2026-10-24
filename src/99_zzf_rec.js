// ================= 4차 P. 업적 · 기록 (177~186) =================
// 177 업적 30개 추가 · 178 가까운 업적 3개 · 179 도감(물고기·동물·장소) · 180 구역 탐험률 · 181 내 기록 카드
// 182 이달의 목표 3개 · 183 기념일 · 184 하루 요약 카드 · 185 업적 순간 자동 사진(선택) · 186 생활 통계
const REC_N = { eat: '끼니', drink: '음료', sleep: '잠', nap: '낮잠', store: '편의점 이용', work: '일한 횟수', fish: '물고기', treasure: '보물 발견', game: '미니게임', busk: '거리 공연', movie: '영화 관람', party: '집들이 파티', emo: '감정 표현', parcel: '택배 보내기', give: '선물', study: '공부', homeCook: '집밥', can: '빈 캔', transit: '대중교통', taxi: '택시', jog: '조깅', trade: '거래', lotto: '복권', bill: '공과금 납부', xferOut: '송금', mealTogether: '같이 먹은 끼니', talk: '대화', perfume: '향수', style: '미용실' };
const ANI_N = { dog: '개', cat: '고양이', cow: '소', pig: '돼지', horse: '말', sheep: '양', deer: '사슴', lion: '사자', wolf: '늑대', boar: '멧돼지', bear: '곰', elephant: '코끼리', giraffe: '기린', zebra: '얼룩말', fox: '여우', rabbit: '토끼', squirrel: '다람쥐', raccoon: '너구리', badger: '오소리', otter: '수달', moose: '무스', goat: '염소', camel: '낙타', hippo: '하마', rhino: '코뿔소', tiger: '호랑이', panda: '판다', polarbear: '북극곰', turtle: '거북', crab: '게', chicken: '닭', duck: '오리', penguin: '펭귄', monkey: '원숭이', kangaroo: '캥거루', crocodile: '악어', flamingo: '플라밍고', owl: '부엉이', eagle: '독수리', goose: '거위', pigeon: '비둘기', crow: '까마귀', seagull: '갈매기', ostrich: '타조', pheasant: '꿩', peacock: '공작' };
const FISH_NAMES = () => [...new Set([...FISH_SEA, ...FISH_FRESH].filter(f => f[1] > 0).map(f => String(f[0]).replace(/[^\uac00-\ud7a3 ]/g, '').trim()))];
const MONTH_POOL = [['eat', '끼니 60번 먹기', 60], ['work$', '일해서 ₩300,000 벌기', 300000], ['fish', '물고기 20마리 낚기', 20], ['transit', '대중교통 20번 타기', 20], ['game', '미니게임 15판', 15], ['emo', '감정 표현 30번', 30], ['sleep', '잠 10번 자기', 10], ['store', '편의점 20번 들르기', 20], ['jog', '조깅 10번', 10], ['can', '빈 캔 50개 줍기', 50], ['study', '공부 10번', 10], ['give', '선물 10번 하기', 10]];
const REC = LIFE2.reg({
  key: 'rec', first: '', days: 0, lastDay: '', ptot: 0, cells: new Set(), fish: [], ani: [], places: [], snap: false, mon: null, anniv: [], dayK: -1, dayC: {}, day0: null, _t: 0, _ct: 0,
  C() { const S = QUEST.S(); return S.e4 || (S.e4 = {}); },
  V() { const S = QUEST.S(); return S.e4v || (S.e4v = {}); },
  load(v) {
    v = v || {}; const N = LIFE2.num; this.first = /^\d{4}-\d\d-\d\d$/.test(v.first) ? v.first : LIFE2.today(); this.days = N(v.days, 0, 99999) | 0; this.lastDay = typeof v.lastDay === 'string' ? v.lastDay.slice(0, 10) : ''; this.ptot = N(v.ptot, 0, 1e9);
    this.cells = new Set(); if (typeof v.cells === 'string') for (let i = 0; i + 3 <= v.cells.length && this.cells.size < 2500; i += 3) { const n = parseInt(v.cells.slice(i, i + 3), 36); if (Number.isFinite(n)) this.cells.add(n); }
    const arr = (a, n) => Array.isArray(a) ? a.filter(x => typeof x === 'string').map(x => x.slice(0, 24)).slice(0, n) : [];
    this.fish = arr(v.fish, 40); this.ani = arr(v.ani, 60); this.places = arr(v.places, 80); this.anniv = Array.isArray(v.anniv) ? v.anniv.filter(n => [7, 30, 100, 365].includes(n)) : []; this.snap = !!v.snap;
    this.mon = v.mon && typeof v.mon.k === 'string' && v.mon.b && typeof v.mon.b === 'object' ? { k: v.mon.k.slice(0, 7), b: v.mon.b, done: Array.isArray(v.mon.done) ? v.mon.done.slice(0, 3) : [] } : null;
    this.dayK = -1; this.dayC = {};
  },
  save() { let cs = ''; for (const n of this.cells) cs += n.toString(36).padStart(3, '0'); return { first: this.first, days: this.days, lastDay: this.lastDay, ptot: Math.round(this.ptot), cells: cs, fish: this.fish, ani: this.ani, places: this.places, anniv: this.anniv, snap: this.snap, mon: this.mon }; },
  on(name, v) { if (!REC_N[name]) return; const C = this.C(); C[name] = (C[name] | 0) + 1; if (name === 'work' && v > 0) { const V = this.V(); V.work = (V.work | 0) + Math.round(v); this.dayC.work$ = (this.dayC.work$ | 0) + Math.round(v); } this.dayC[name] = (this.dayC[name] | 0) + 1; },
  cnt(k) { if (k === 'work$') return this.V().work | 0; return this.C()[k] | 0; },
  // ---------- 179 도감 · 180 탐험 ----------
  cellOf(x, z) { const ix = clamp(Math.floor(x / 100) + 100, 0, 199), iz = clamp(Math.floor(z / 100) + 100, 0, 199); return ix * 200 + iz; },
  explore() {
    if (INTERIOR.cur || ME.dead) return; const a = anchorOf(ME); if (this.cells.size < 2500) this.cells.add(this.cellOf(a.x, a.z));
    if (typeof ANIMALS !== 'undefined') for (const an of ANIMALS) { if (an.state === 'dead' || this.ani.includes(an.kind) || this.ani.length >= 60) continue; if (Math.hypot(an.x - a.x, an.z - a.z) < 14) { this.ani.push(an.kind); toast(`도감: ${ANI_N[an.kind] || an.kind} 발견`, 2200); } }
    if (!this._lm || G.t > this._lmT) { try { this._lm = QUEST.landmarks(); } catch (e) { this._lm = []; } this._lmT = G.t + 120; }
    for (const L of this._lm) { if (this.places.includes(L.n) || this.places.length >= 80) continue; if (Math.hypot(L.x - a.x, L.z - a.z) < (L.r || 14) + 4) { this.places.push(L.n); toast(`도감: 장소 ${L.n}`, 2200); } }
  },
  distTot() {
    if (this._dt) return this._dt; const T = {};
    for (let ix = 0; ix < 200; ix++) for (let iz = 0; iz < 200; iz++) { const x = (ix - 100) * 100 + 50, z = (iz - 100) * 100 + 50; if (Math.abs(x) > 3200 || Math.abs(z) > 3200) continue; const d = districtAt(x, z); if (!d) continue; (T[d] = T[d] || []).push(ix * 200 + iz); }
    return (this._dt = T);
  },
  exploreRate() { const T = this.distTot(); const R = {}; let a = 0, b = 0; for (const [d, L] of Object.entries(T)) { const n = L.filter(c => this.cells.has(c)).length; R[d] = n / L.length; a += n; b += L.length; } R.all = b ? a / b : 0; return R; },
  onFishText(txt) { const t = String(txt || ''); for (const n of FISH_NAMES()) if (t.includes(n) && !this.fish.includes(n)) { this.fish.push(n); setTimeout(() => toast(`도감: 물고기 ${n} 첫 기록`, 2200), 900); break; } },
  // ---------- 182 이달의 목표 ----------
  monKey() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); },
  monGoals(k) { const h = hashStr('mon' + k); const L = MONTH_POOL.slice(); const out = []; for (let i = 0; i < 3; i++) out.push(L.splice((h >>> (i * 5)) % L.length, 1)[0]); return out; },
  monTick() {
    const k = this.monKey(); if (!this.mon || this.mon.k !== k) { const b = {}; for (const g of this.monGoals(k)) b[g[0]] = this.cnt(g[0]); this.mon = { k, b, done: [] }; }
    for (const g of this.monGoals(k)) { if (this.mon.done.includes(g[0])) continue; const p = this.cnt(g[0]) - (this.mon.b[g[0]] | 0); if (p >= g[2] && !ADMIN.on) { this.mon.done.push(g[0]); ME.money += 3000; REP.add(1, '이달의 목표'); announce('이달의 목표 달성', `${g[1]} · +₩3,000`); sfx('levelup'); saveGame(); } }
  },
  // ---------- 183 기념일 ----------
  annivTick() {
    const d0 = new Date(this.first + 'T00:00:00'), n = Math.floor((Date.now() - d0.getTime()) / 864e5);
    for (const m of [7, 30, 100, 365]) if (n >= m && !this.anniv.includes(m)) { this.anniv.push(m); if (!ADMIN.on) { ME.money += 2000; } CINE.big(`서불리 ${m}일 기념`, `처음 온 날(${this.first})부터 ${m}일 · 축하금 ₩2,000`, '#ffd34a', 3500); saveGame(); break; }
  },
  // ---------- 184 하루 요약 ----------
  card(title, lines, ms = 11000) {
    let el = document.getElementById('w4card'); if (!el) { el = document.createElement('div'); el.id = 'w4card'; document.body.appendChild(el); }
    el.innerHTML = `<b>${escHtml(title)}</b>${lines.map(l => `<div>${l}</div>`).join('')}<button type="button">닫기</button>`; el.classList.add('on'); el.querySelector('button').onclick = () => el.classList.remove('on'); clearTimeout(this._cardT); this._cardT = setTimeout(() => el.classList.remove('on'), ms);
  },
  dayTick() {
    const money = () => (ME.money | 0) + ((typeof CARD !== 'undefined' ? CARD.bal : 0) | 0);
    if (this.dayK < 0) { this.dayK = G.day; this.day0 = { m: money(), ach: (ME.ach || []).length, cells: this.cells.size }; this.dayC = {}; return; }
    if (G.day === this.dayK) return; const D = this.dayC, z = this.day0 || { m: money(), ach: 0, cells: 0 }; const dm = money() - z.m;
    const L = [`돈 ${dm >= 0 ? '+' : ''}${fmtMoney(dm)} (현금+카드)`, `일해서 번 돈 ${fmtMoney(D.work$ | 0)} · 일 ${D.work | 0}번`, `끼니 ${D.eat | 0} · 음료 ${D.drink | 0} · 잠 ${(D.sleep | 0) + (D.nap | 0)}`];
    const extra = Object.entries(D).filter(([k, n]) => n && !['work', 'work$', 'eat', 'drink', 'sleep', 'nap', 'talk'].includes(k) && REC_N[k]).slice(0, 4).map(([k, n]) => `${REC_N[k]} ${n}`); if (extra.length) L.push(extra.join(' · '));
    const na = (ME.ach || []).length - z.ach, nc = this.cells.size - z.cells; if (na > 0 || nc > 0) L.push(`업적 +${Math.max(0, na)} · 새로 가 본 곳 +${Math.max(0, nc)}`);
    if (!ADMIN.on && G.started) this.card(`${this.dayK}일차 하루 요약`, L);
    this.dayK = G.day; this.day0 = { m: money(), ach: (ME.ach || []).length, cells: this.cells.size }; this.dayC = {};
  },
  // ---------- 폰 앱 ----------
  open() {
    const R = this.exploreRate(), got = (ME.ach || []).length;
    const it = [
      { ic: '', t: '내 기록 카드', p: '', d: '지금까지 한 일 한눈에', fn: () => setTimeout(() => this.myCard(), 30) },
      { ic: '', t: '이달의 목표', p: '', d: `${this.mon ? this.mon.done.length : 0}/3 달성 · 달마다 바뀐다`, fn: () => setTimeout(() => this.monMenu(), 30) },
      { ic: '', t: '도감', p: '', d: `물고기 ${this.fish.length}/${FISH_NAMES().length} · 동물 ${this.ani.length} · 장소 ${this.places.length}`, fn: () => setTimeout(() => this.dex(), 30) },
      { ic: '', t: '구역 탐험률', p: '', d: `전체 ${(R.all * 100).toFixed(1)}%`, fn: () => setTimeout(() => this.expMenu(), 30) },
      { ic: '', t: '생활 통계', p: '', d: '먹고 자고 일한 횟수', fn: () => setTimeout(() => this.stats(), 30) },
      { ic: '', t: `업적 순간 자동 사진 ${this.snap ? '켜짐' : '꺼짐'}`, p: '', d: '업적을 달성하면 그 순간을 사진 앨범에 저장', fn: () => { this.snap = !this.snap; saveGame(); setTimeout(() => this.open(), 30); } },
      { ic: '', t: '업적 보기', p: '', d: `${got}/${ACH.length}`, fn: () => setTimeout(() => QUEST.openAch(), 30) },
    ];
    UI.openMenu('내 기록 (도감·탐험·목표)', `처음 온 날 <b>${this.first}</b> · 출석 <b>${this.days}일</b> · 플레이 <b>${Math.floor(this.ptot / 3600)}시간 ${Math.floor(this.ptot % 3600 / 60)}분</b>`, it);
  },
  myCard() {
    const R = this.exploreRate(), C = this.C(); const top = Object.entries(C).filter(([k]) => REC_N[k]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${REC_N[k]} ${n}`).join(' · ') || '아직 없음';
    const rows = [['이름', escHtml(ME.name)], ['출석', `${this.days}일 (처음 ${this.first})`], ['플레이 시간', `${Math.floor(this.ptot / 3600)}시간 ${Math.floor(this.ptot % 3600 / 60)}분`], ['업적', `${(ME.ach || []).length} / ${ACH.length}`], ['칭호', typeof SYS !== 'undefined' && SYS.d ? `${SYS.d.tit.length}개${SYS.title() ? ' · 착용 ' + SYS.title() : ''}` : '-'], ['일해서 번 돈', fmtMoney(this.V().work | 0) + ' (기록 시작 뒤)'], ['탐험', `${(R.all * 100).toFixed(1)}% · 도감 ${this.fish.length + this.ani.length + this.places.length}`], ['많이 한 일', top], ['평판', typeof REP !== 'undefined' ? REP.name() : '-']];
    UI.openMenu('내 기록 카드', `<table class="w1tbl">${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`, [{ ic: '', t: '지금 장면 앨범에 남기기', p: '', d: '메뉴를 닫고 지금 화면을 사진 앨범에 저장', fn: () => { UI.closeMenu(); setTimeout(() => { this._snapNow = true; }, 80); toast('앨범에 저장했다'); } }]);
  },
  monMenu() {
    if (!this.mon) this.monTick(); const k = this.monKey(); const G3 = this.monGoals(k);
    UI.openMenu('이달의 목표', `${k} · 하나 달성할 때마다 ₩3,000 + 평판 · 다음 달에 새 목표`, G3.map(g => { const p = Math.max(0, this.cnt(g[0]) - (this.mon.b[g[0]] | 0)); const done = this.mon.done.includes(g[0]); return { ic: '', t: g[1], p: '', d: `${LIFE2.bar(Math.min(100, p / g[2] * 100), done ? '#7dff9a' : '#ffd34a')} ${done ? '달성' : (g[0] === 'work$' ? fmtMoney(p) : p) + ' / ' + (g[0] === 'work$' ? fmtMoney(g[2]) : g[2])}`, dis: true, disMsg: done ? '달성' : '진행 중' }; }));
  },
  dex() {
    const F = FISH_NAMES(); const A = Object.keys(typeof ANIMAL_SPECS !== 'undefined' ? ANIMAL_SPECS : ANI_N);
    const L = [{ ic: '', t: `물고기 ${this.fish.length}/${F.length}`, p: '', d: F.map(n => this.fish.includes(n) ? `<b>${n}</b>` : '?').join(' · '), dis: true, disMsg: '도감' },
      { ic: '', t: `동물 ${this.ani.length}/${A.length}`, p: '', d: A.map(k => this.ani.includes(k) ? `<b>${ANI_N[k] || k}</b>` : '?').join(' · '), dis: true, disMsg: '도감' },
      { ic: '', t: `장소 ${this.places.length}`, p: '', d: this.places.length ? this.places.map(n => escHtml(n)).join(' · ') : '명소·산 정상·랜드마크 근처에 가면 기록된다', dis: true, disMsg: '도감' }];
    UI.openMenu('도감', '물고기는 낚으면, 동물은 14m 안에서 보면, 장소는 가까이 가면 기록된다', L);
  },
  expMenu() {
    const R = this.exploreRate(); UI.openMenu('구역 탐험률', `전체 <b>${(R.all * 100).toFixed(1)}%</b> · 100m 칸 단위 · 건물 안은 세지 않는다`, DISTRICTS.filter(d => R[d.id] !== undefined).map(d => ({ ic: '', t: d.name, p: '', d: `${LIFE2.bar(R[d.id] * 100, '#7fd8ff')} ${(R[d.id] * 100).toFixed(0)}%`, fn: () => NAV.mark(d.cx, d.cz, d.name) })));
  },
  stats() { const C = this.C(); const L = Object.keys(REC_N).map(k => [k, C[k] | 0]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]); UI.openMenu('생활 통계', `기록 시작 뒤 누적 · 일해서 번 돈 ${fmtMoney(this.V().work | 0)}`, L.length ? L.map(([k, n]) => ({ ic: '', t: REC_N[k], p: '', d: `${n}번`, dis: true, disMsg: '통계' })) : [{ ic: '', t: '아직 기록 없음', p: '', d: '먹고 자고 일하면 쌓인다', dis: true, disMsg: '없음' }]); },
  phone() { return { ic: '', t: '내 기록 (도감·탐험·목표)', p: 0, d: `출석 ${this.days}일 · 도감 ${this.fish.length + this.ani.length + this.places.length}`, fn: () => setTimeout(() => this.open(), 30) }; },
  tick(dt) {
    if (LIFE2.playing()) this.ptot += dt; this._t += dt; if (this._t < 1) return; this._t = 0;
    const td = LIFE2.today(); if (td !== this.lastDay) { this.lastDay = td; this.days++; }
    this.explore(); this.dayTick(); if ((this._ct = (this._ct + 1) % 5) === 0) { this.monTick(); this.annivTick(); }
  },
});
// ---------- 177 업적 30개 추가 ----------
{
  const c = k => S => ((S.e4 && S.e4[k]) | 0), A = (id, n, d, k, m, r) => ACH.push({ id: 'w4_' + id, n, d, ok: S => c(k)(S) >= m, pr: S => [c(k)(S), m], r: r || 3000 });
  A('eat', '든든한 하루하루', '끼니 100번 먹기', 'eat', 100); A('drink', '수분 보충', '음료 50번 마시기', 'drink', 50); A('sleep', '꿀잠', '잠 20번 자기', 'sleep', 20); A('store', '편의점 단골', '편의점 30번 이용', 'store', 30);
  A('xfer', '통 큰 친구', '송금 10번', 'xferOut', 10); A('trade', '장사꾼', '거래 5번 성사', 'trade', 5); A('lotto', '한 장만 더', '복권 20장', 'lotto', 20); A('bill', '성실 납부', '공과금 10번 납부', 'bill', 10);
  A('transit', '대중교통 애용', '버스·지하철 30번', 'transit', 30); A('taxi', '택시 손님', '택시 10번', 'taxi', 10); A('jog', '조깅 습관', '조깅 10번', 'jog', 10); A('fish', '낚시꾼', '물고기 50마리', 'fish', 50);
  A('treasure', '보물 사냥꾼', '보물 5번 찾기', 'treasure', 5); A('game', '오락 고수', '미니게임 30판', 'game', 30); A('busk', '거리의 음악가', '거리 공연 10번', 'busk', 10); A('movie', '영화광', '영화 5편', 'movie', 5);
  A('party', '집들이 호스트', '집들이 파티 3번', 'party', 3); A('emo', '표현왕', '감정 표현 50번', 'emo', 50); A('parcel', '택배 보내기', '택배 5번', 'parcel', 5); A('give', '나눔', '선물 10번', 'give', 10);
  A('study', '공부벌레', '공부 10번', 'study', 10); A('cook', '집밥 요리사', '집밥 10번', 'homeCook', 10); A('can', '재활용 달인', '빈 캔 100개', 'can', 100); A('meal', '같이 먹어요', '같이 먹은 끼니 5번', 'mealTogether', 5);
  ACH.push({ id: 'w4_dep', n: '첫 만기', d: '정기예금 만기 받기', ok: S => c('depDone')(S) >= 1 || (S.e4 && S.e4.depDone) > 0, r: 3000 });
  ACH.push({ id: 'w4_att7', n: '일주일 출석', d: '서로 다른 날 7일 접속', ok: () => REC.days >= 7, pr: () => [REC.days, 7], r: 5000 });
  ACH.push({ id: 'w4_att30', n: '한 달 출석', d: '서로 다른 날 30일 접속', ok: () => REC.days >= 30, pr: () => [REC.days, 30], r: 20000 });
  ACH.push({ id: 'w4_dexf', n: '물고기 박사', d: '도감 물고기 10종', ok: () => REC.fish.length >= 10, pr: () => [REC.fish.length, 10], r: 8000 });
  ACH.push({ id: 'w4_dexa', n: '동물 관찰가', d: '도감 동물 10종', ok: () => REC.ani.length >= 10, pr: () => [REC.ani.length, 10], r: 8000 });
  ACH.push({ id: 'w4_exp', n: '서불리 탐험가', d: '전체 탐험률 20%', ok: () => REC.cells.size >= 40 && REC.exploreRate().all >= 0.2, pr: () => [Math.round(REC.exploreRate().all * 100), 20], r: 10000 });
  REC_N.depDone = '예금 만기';
  // 178 가까운 업적 3개: 업적 화면 맨 위에
  LIFE2.menu(/^업적$/, items => { const S = QUEST.S(), got = ME.ach || []; const L = []; for (const a of ACH) { if (got.includes(a.id) || !a.pr) continue; let r = 0, cm = null; try { cm = a.pr(S); r = cm[1] ? cm[0] / cm[1] : 0; } catch (e) { } if (r > 0) L.push([r, a, cm]); } L.sort((x, y) => y[0] - x[0]); const top = L.slice(0, 3).map(([r, a, cm]) => ({ ic: '', t: `거의 다 · ${a.n}`, p: '', d: `${LIFE2.bar(r * 100, '#ffd34a')} ${Math.min(cm[0], cm[1]).toLocaleString('ko-KR')} / ${cm[1].toLocaleString('ko-KR')} · ${a.d}`, dis: true, disMsg: '진행 중' })); return top.concat(items); });
  // 179 물고기 도감: 낚은 순간 알림 글에서 이름을 읽는다
  const _cf = FISH.catchFish; FISH.catchFish = function () { const _t = toast, _a = announce; let txt = ''; toast = function (m) { txt += ' ' + m; return _t.apply(this, arguments); }; announce = function (a, b) { txt += ' ' + a; return _a.apply(this, arguments); }; try { return _cf.apply(this, arguments); } finally { toast = _t; announce = _a; try { REC.onFishText(txt); } catch (e) { } } };
  // 185 업적 달성 순간 자동 사진
  const _ca = QUEST.checkAch; QUEST.checkAch = function () { const n0 = (ME.ach || []).length; const r = _ca.apply(this, arguments); if (REC.snap && (ME.ach || []).length > n0) setTimeout(() => { REC._snapNow = true; }, 400); return r; };
  const st = document.createElement('style'); st.textContent = `#w4card{position:fixed;right:12px;top:120px;z-index:7;width:min(300px,80vw);padding:10px 12px;border-radius:14px;background:rgba(14,18,30,.9);border:1px solid rgba(255,211,74,.4);font:600 12px/1.55 'Noto Sans KR',sans-serif;color:#e8ecf6;transform:translateX(130%);transition:transform .45s;box-shadow:0 12px 30px rgba(0,0,0,.45)}
#w4card.on{transform:none}#w4card b{display:block;color:#ffd34a;font-size:13px;margin-bottom:4px}#w4card button{margin-top:6px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#fff;border-radius:8px;padding:3px 12px;font:700 11px 'Noto Sans KR',sans-serif;cursor:pointer}
body.touch #w4card{top:70px;right:8px;font-size:11px}`; document.head.appendChild(st);
}
