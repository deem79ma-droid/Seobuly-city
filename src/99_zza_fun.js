// @v 2026102403
// ================= 3차 L. 놀거리 · 미니게임 (117~132) =================
// 노래방 · 볼링 · 다트 · 오목 · 레이스 · 낚시 대회 · 퀴즈 쇼 · 사격장 · 농구 · 영화관 · 대관람차 · 기념 배지 · 보물 지도 · 길거리 공연 · 사진 콘테스트 · 인물 카드
// 미니게임은 돈을 벌지 못한다 (기록 · 스트레스 해소 · 하루 한 번 작은 상금만) — 반복으로 돈 찍어내기 방지
const QUIZ_SB = [
  ['서불리시티에서 카드 잔액 한도는?', ['100만 원', '10만 원', '1000만 원'], 0],
  ['이벤트광장은 몇 구역?', ['1구역', '5구역', '9구역'], 0],
  ['병원 건강보험 본인부담은?', ['30%', '70%', '100%'], 0],
  ['정기예금 이자는?', ['2%', '20%', '0.2%'], 0],
  ['갱단 레드 크루의 근거지는?', ['11구역', '3구역', '16구역'], 0],
  ['헬기를 탈 수 있는 곳 표시는?', ['H', 'P', 'T'], 0],
  ['벌점이 몇 점이면 면허 정지?', ['40점', '10점', '100점'], 0],
  ['죽어도 잃지 않는 것은?', ['집 열쇠', '현금', '들고 있던 총'], 0],
];
const PEOPLE_CARDS = [['김하늘', '시장 상인', 30], ['박지훈', '택시 기사', 30], ['이서연', '바리스타', 30], ['최민재', '경찰관', 25], ['정유나', '간호사', 25], ['강도현', '소방관', 22], ['조수아', '기자', 22], ['윤태호', '정비사', 22], ['한별', '버스 기사', 18], ['오세라', '요리사', 18], ['임도윤', '변호사', 14], ['서지아', '사진가', 14], ['배하준', '어부', 12], ['신예린', '가수', 10], ['문지호', '농구 선수', 9], ['장미르', '사냥꾼', 8], ['노을', '화가', 6], ['한서불', '시장님', 3], ['레드 보스', '갱단 두목', 2], ['전설의 어부', '???', 1]];
const FILMS = [['서불리의 봄', ['벚꽃이 흩날리는 이벤트광장.', '두 사람은 매일 같은 벤치에 앉았다.', '"내일도 여기서 만나요."', '그리고 봄이 지나갔다.']], ['택시 드라이버', ['밤 11시, 서불리 다운타운.', '마지막 손님이 탔다.', '"지올르까지요. 급해요."', '그날 밤, 미터기는 멈추지 않았다.']], ['항구의 고양이', ['서불리 항구의 아침.', '생선 상자 위의 고양이 한 마리.', '어부들은 그 고양이를 선장이라 불렀다.', '오늘도 선장은 바다를 본다.']], ['레이스 오브 메사', ['치가커렌 메사 협곡.', '모래 바람 속 두 대의 차.', '결승선까지 300m.', '승자는… 다음 편에서.']]];
const PHOTO_THEME = [['밤 풍경', () => ENV.night > 0.5], ['비 오는 날', () => G.weather === 'rain'], ['높은 곳에서', () => camera.position.y > 45], ['친구와 함께', () => [...G.players.values()].some(rp => Math.hypot(rp.x - camera.position.x, rp.z - camera.position.z) < 18)], ['내 차', () => [...vehicles.values()].some(v => v.owner === ME.id && Math.hypot(v.x - camera.position.x, v.z - camera.position.z) < 14)], ['바닷가', () => { for (const d of [6, 14, 24]) { const x = camera.position.x + Math.sin(CAM.yaw) * d, z = camera.position.z + Math.cos(CAM.yaw) * d; if (terrainH(x, z) < LAND - 1.2) return true; } return false; }]];
const FUN = LIFE2.reg({
  key: 'fun', best: {}, badges: [], cards: {}, cardDay: -1, cardN: 0, cardDone: false, quizDay: -1, mapDay: -1, tre: null, contest: {}, photoDay: -1, guitar: false, buskT: 0, cool: {}, _t: 0, race: null, omok: null, wheel: null, ride: null, bmesh: null,
  load(v) {
    v = v || {}; const N = LIFE2.num; this.best = {}; if (v.best && typeof v.best === 'object') for (const [k, n] of Object.entries(v.best).slice(0, 20)) this.best[String(k).slice(0, 10)] = N(n, 0, 1e5) | 0;
    this.badges = Array.isArray(v.badges) ? [...new Set(v.badges.map(n => n | 0).filter(n => n >= 0 && n < 30))] : [];
    this.cards = {}; if (v.cards && typeof v.cards === 'object') for (const [k, n] of Object.entries(v.cards)) if (+k >= 0 && +k < PEOPLE_CARDS.length) this.cards[+k] = N(n, 0, 999) | 0;
    this.cardDay = v.cardDay | 0; this.cardN = N(v.cardN, 0, 10) | 0; this.cardDone = !!v.cardDone; this.quizDay = v.quizDay ?? -1; this.mapDay = v.mapDay ?? -1; this.photoDay = v.photoDay ?? -1; this.guitar = !!v.guitar;
    this.tre = v.tre && Number.isFinite(+v.tre.x) ? { x: +v.tre.x, z: +v.tre.z, n: String(v.tre.n || '').slice(0, 30), d: v.tre.d | 0 } : null;
  },
  save() { return { best: this.best, badges: this.badges, cards: this.cards, cardDay: this.cardDay, cardN: this.cardN, cardDone: this.cardDone, quizDay: this.quizDay, mapDay: this.mapDay, photoDay: this.photoDay, guitar: this.guitar, tre: this.tre }; },
  rec(k, sc, name) { const b = this.best[k] | 0; if (sc > b) { this.best[k] = sc; toast(`${name} 최고 기록 ${sc}점!`, 2600); sfx('levelup'); saveGame(); } HEALTH.relax(6 + Math.min(10, sc / 20), name); LIFE2.ev('game', k); },
  // ---------- 공통: 타이밍 미니게임 (막대가 초록 칸에 올 때 누르기) ----------
  timing(title, desc, rounds, speed, done) {
    let r = 0, pos = 0, dir = 1, raf = 0, fin = false; const sc = []; let zone = 0.5; const tok = {}; this._tm = tok;
    const html = `<div class="w3tm"><div class="w3bar"><i class="z"></i><i class="c"></i></div><div class="w3inf"></div><button type="button" class="w3go">지금!</button></div>`;
    UI.openMenu(title, desc, [], { extra: html, after: box => {
      const bar = box.querySelector('.w3bar'), c = box.querySelector('.c'), z = box.querySelector('.z'), inf = box.querySelector('.w3inf'), btn = box.querySelector('.w3go');
      const newZone = () => { zone = 0.2 + Math.random() * 0.6; z.style.left = (zone * 100 - 6) + '%'; }; newZone();
      let last = performance.now(); const loop = now => { if (fin) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; pos += dir * dt * speed * (1 + r * 0.06); if (pos > 1) { pos = 1; dir = -1; } if (pos < 0) { pos = 0; dir = 1; } c.style.left = (pos * 100) + '%'; raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop);
      const hit = () => { if (fin) return; const s = Math.max(0, 1 - Math.abs(pos - zone) / 0.35); sc.push(s); r++; sfx(s > 0.8 ? 'coin' : s > 0.4 ? 'ui' : 'error'); inf.textContent = `${r}/${rounds} · ${s > 0.9 ? '완벽!' : s > 0.6 ? '좋아' : s > 0.3 ? '아깝다' : '빗나감'}`; if (r >= rounds) { fin = true; cancelAnimationFrame(raf); removeEventListener('keydown', key); setTimeout(() => { if (this._tm === tok) UI.closeMenu(); done(sc); }, 500); } else newZone(); };
      const key = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hit(); } }; addEventListener('keydown', key); btn.onclick = hit; inf.textContent = `0/${rounds} · 초록 칸에서 지금!${IS_TOUCH ? '' : ' (Space)'}`;
      UI._onClose = () => { if (this._tm === tok) this._tm = null; if (!fin) { fin = true; cancelAnimationFrame(raf); removeEventListener('keydown', key); } };
    } });
  },
  pay(p) { if (CREDIT.blocked() || !CARD.pay(p)) { toast('돈이 모자라다'); sfx('error'); return false; } return true; },
  // 117 노래방
  karaoke() { if (!this.pay(3000)) return; const song = pick(['서불리 블루스', '항구의 밤', '벚꽃 엔딩 (서불리 버전)', '지올르 트로트']); this.timing(`노래방 — ${song}`, '박자에 맞춰 누르자 (8소절)', 8, 1.6, sc => { const p = Math.round(sc.reduce((a, b) => a + b, 0) / 8 * 100); announce(`노래 점수 ${p}점`, p >= 90 ? '가수 데뷔해도 되겠다!' : p >= 60 ? '분위기 좋았다' : '다음엔 더 잘할 거야'); this.rec('karaoke', p, '노래방'); }); },
  // 118 볼링
  bowling() { if (!this.pay(4000)) return; this.timing('볼링 (3프레임)', '홀수 번째 = 방향 · 짝수 번째 = 힘', 6, 1.4, sc => { let tot = 0; const L = []; for (let i = 0; i < 6; i += 2) { const p = Math.min(10, Math.round(10 * Math.pow(sc[i] * 0.6 + sc[i + 1] * 0.4, 1.3))); tot += p === 10 ? 20 : p; L.push(p === 10 ? '스트라이크' : p + '핀'); } announce(`볼링 ${tot}점`, L.join(' · ')); this.rec('bowling', tot, '볼링'); }); },
  // 119 다트
  darts() { if (!this.pay(1000)) return; this.timing('다트 (3발)', '가운데에 가까울수록 높은 점수', 3, 2.0, sc => { const pts = sc.map(s => s > 0.95 ? 50 : Math.round(s * 20) * (s > 0.8 ? 3 : s > 0.6 ? 2 : 1)); const t = pts.reduce((a, b) => a + b, 0); announce(`다트 ${t}점`, pts.join(' + ')); this.rec('darts', t, '다트'); }); },
  // 124 사격장
  range() { if (!this.pay(1500)) return; this.timing('사격장 (10발)', `사격 스킬 Lv ${ME.skills.shoot} — 스킬이 높을수록 막대가 느리다`, 10, 2.2 - ME.skills.shoot * 0.2, sc => { const t = Math.round(sc.reduce((a, b) => a + b, 0) * 10); announce(`사격 ${t}점 / 100`, t >= 90 ? '명사수!' : '연습하면 는다'); this.rec('range', t, '사격장'); }); },
  // 125 농구
  hoops() { if (this.cool.hoop > LIFE2.pt) { toast('숨 좀 고르고'); return; } this.cool.hoop = LIFE2.pt + 20; this.timing('자유투 (5개)', '공원 농구 골대 · 무료', 5, 1.7, sc => { const n = sc.filter(s => s > 0.55).length; announce(`자유투 ${n}/5`, n === 5 ? '퍼펙트!' : ''); this.rec('hoops', n * 20, '농구'); ME.stamina = Math.max(0, ME.stamina - 10); }); },
  // 123 퀴즈 쇼
  quizShow() { if (this.quizDay === G.day) { toast('퀴즈 쇼는 게임 하루에 한 번 — 내일 또 나오자'); return; } this.quizDay = G.day; LIFE2.quiz('서불리 퀴즈 쇼', QUIZ_SB, 5, 4, r => { ME.money += 2000; REP.add(1, '퀴즈 쇼 우승'); CINE.big('퀴즈 쇼 우승', `${r}/5 정답 · 상금 ₩2,000`, '#ffd34a', 2800); saveGame(); }, r => { toast(`퀴즈 쇼 ${r}/5 — 아쉽게 탈락 (내일 다시)`, 3000); saveGame(); }); },
  // 126 영화관
  movie() {
    if (!this.pay(5000)) return; const [t, L] = pick(FILMS); const date = (SOCIAL.partner() && SOCIAL.near(SOCIAL.partner(), 15)) || SOCIAL.partyIds().some(id => SOCIAL.near(G.players.get(id), 15));
    let el = document.getElementById('w3film'); if (!el) { el = document.createElement('div'); el.id = 'w3film'; document.body.appendChild(el); } let i = -1; el.style.display = 'flex';
    const next = () => { i++; if (i >= L.length + 1) { el.style.display = 'none'; HEALTH.relax(date ? 30 : 15, date ? '영화 데이트' : '영화'); toast(date ? '영화 데이트 — 스트레스가 크게 풀렸다' : '재미있는 영화였다', 3000); LIFE2.ev('movie'); return; } el.innerHTML = i === 0 ? `<b>${escHtml(t)}</b>` : `<span>${escHtml(L[i - 1])}</span>`; setTimeout(next, 3200); }; next();
    el.onclick = () => { i = L.length; };
  },
  // 132 인물 카드
  cardPack() {
    if (this.cardDay !== G.day) { this.cardDay = G.day; this.cardN = 0; } if (this.cardN >= 10) { toast('카드 팩은 하루 10개까지'); return false; } if (!this.pay(1000)) return false; this.cardN++;
    let tot = 0; for (const c of PEOPLE_CARDS) tot += c[2]; let r = Math.random() * tot, k = 0; for (let i = 0; i < PEOPLE_CARDS.length; i++) { r -= PEOPLE_CARDS[i][2]; if (r <= 0) { k = i; break; } }
    const nw = !this.cards[k]; this.cards[k] = (this.cards[k] | 0) + 1; const C2 = PEOPLE_CARDS[k]; toast(`인물 카드 — ${C2[0]} (${C2[1]})${nw ? ' · 새 카드!' : ''}`, 3000); sfx(C2[2] <= 3 ? 'levelup' : 'coin');
    if (!this.cardDone && Object.keys(this.cards).length >= PEOPLE_CARDS.length) { this.cardDone = true; ME.money += 20000; CINE.big('인물 카드 완성', '20장 모두 모았다 · 보상 ₩20,000', '#ffd34a', 3200); } saveGame(); return true;
  },
  cardsOpen() { UI.openMenu('인물 카드 도감', `${Object.keys(this.cards).length}/${PEOPLE_CARDS.length}장 · 편의점 카드 팩 ₩1,000 (하루 10개)`, PEOPLE_CARDS.map((c, i) => ({ ic: '', t: this.cards[i] ? `${c[0]} · ${c[1]}` : '???', p: '', d: this.cards[i] ? `${this.cards[i]}장 · 희귀도 ${c[2] <= 3 ? '전설' : c[2] <= 10 ? '희귀' : '보통'}` : '아직 없다', dis: true, disMsg: '도감' }))); },
  // 128 기념 배지
  badgeSpots() { if (this._bs) return this._bs; const L = []; for (let i = 0; i < 30; i++) { const d = DISTRICTS[(i * 7) % 15]; const h = hashStr('badge' + i); const an = (h % 360) / 57.3, r = 40 + (h >> 4) % 140; const p = JOBS.roadPoint(d.cx + Math.sin(an) * r, d.cz + Math.cos(an) * r); const n = ROUTE.nearestOnRoad(p.x, p.z); const E = n && EDGES[n.e]; const off = E ? E.w / 2 + 1.4 : 3; const x = p.x + (E && E.axis === 'z' ? off : 0), z = p.z + (E && E.axis === 'x' ? off : 0); L.push({ x, z, y: groundHeight(x, z) }); } return (this._bs = L); },
  buildBadges() {
    const S = this.badgeSpots(); const g = new THREE.OctahedronGeometry(0.32, 0); const m = new THREE.MeshStandardMaterial({ color: 0xffd34a, emissive: 0x6a4a00, metalness: 0.6, roughness: 0.3 });
    this.bmesh = new THREE.InstancedMesh(g, m, S.length); this.bmesh.castShadow = false; this.bupd(0); scene.add(this.bmesh);
  },
  bupd(t) { const S = this.badgeSpots(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), ax = new THREE.Vector3(0, 1, 0); q.setFromAxisAngle(ax, t); S.forEach((s, i) => { const got = this.badges.includes(i); p.set(s.x, s.y + 1.1 + Math.sin(t * 2 + i) * 0.12, s.z); sc.setScalar(got ? 0.0001 : 1); m4.compose(p, q, sc); this.bmesh.setMatrixAt(i, m4); }); this.bmesh.instanceMatrix.needsUpdate = true; },
  // 129 보물 지도
  treBuy() {
    if (this.mapDay === G.day) { toast('보물 지도는 게임 하루에 한 장'); return; } const L = BENCHES.filter(b => !PRISONS.some(p => b.x > p.x0 - 5 && b.x < p.x1 + 5 && b.z > p.z0 - 5 && b.z < p.z1 + 5) && regionAt(b.x, b.z) !== 'agaton'); if (!L.length || !this.pay(2000)) return;
    const b = pick(L); const an = Math.random() * TAU; this.tre = { x: b.x + Math.sin(an) * 3, z: b.z + Math.cos(an) * 3, n: placeName(b.x, b.z), d: G.day }; this.mapDay = G.day;
    NAV.mark(b.x + rnd(-40, 40), b.z + rnd(-40, 40), '보물 지도 (대략)'); announce('보물 지도', `"${this.tre.n}의 벤치 옆을 파 보라" — 표시는 대략적인 위치다`); saveGame();
  },
  // 130 길거리 공연
  busk() {
    if (!this.guitar) { toast('기타가 없다 — 전자상가에서 살 수 있다'); return; } if (ME.vehicle || INTERIOR.cur) { toast('밖에서 공연하자'); return; } if (this.buskT > LIFE2.pt) { toast(`목을 쉬자 — ${Math.ceil(this.buskT - LIFE2.pt)}초 뒤`); return; }
    JOBS.channel(20, '길거리 공연 중 (기타 연주)', () => { this.buskT = LIFE2.pt + 120; const n = PEDS.filter(q => q.state !== 'dead' && q.state !== 'parked' && Math.hypot(q.x - ME.x, q.z - ME.z) < 20).length + [...G.players.values()].filter(rp => SOCIAL.near(rp, 20)).length; const plaza = regionAt(ME.x, ME.z) === 'plaza' ? 1.3 : 1; const c = Math.min(600, Math.round(40 * n * plaza / 10) * 10); if (c > 0) { ME.money += c; sfx('coin'); toast(`관객 ${n}명 — 동전 ${fmtMoney(c)}`, 3000); } else toast('아무도 안 들었다… 사람 많은 곳으로 가자', 3000); HEALTH.relax(6, '공연'); LIFE2.ev('busk'); });
  },
  // 131 사진 콘테스트
  theme() { return PHOTO_THEME[hashStr('ph' + G.day) % PHOTO_THEME.length]; },
  onShot() { const th = this.theme(); if (this.photoDay === G.day) return; let ok = false; try { ok = th[1](); } catch (e) { } if (ok) { this.photoDay = G.day; ME.money += 2000; REP.add(1, '사진 콘테스트'); announce('사진 콘테스트 입상', `오늘 주제 "${th[0]}" · 상금 ₩2,000`); saveGame(); } },
  // 122 낚시 대회 (게임 시각 06~09시)
  fishOn() { const t = G.time % 24; return t >= 6 && t < 9; },
  onFish(v) { if (!this.fishOn() || v <= 0) return; const C2 = this.contest; if (C2.d !== G.day) { this.contest = { d: G.day, me: 0, L: {}, done: false }; } const c = this.contest; if (v > c.me) { c.me = v; toast(`낚시 대회 기록 ${fmtMoney(v)}짜리`, 2400); NET.send({ t: 'fishC', v, d: G.day }); } },
  onFishC(m, f) { const rp = G.players.get(f); if (!rp || (m.d | 0) !== G.day || !NET.rate('fc' + f, 6, 60)) return; if (this.contest.d !== G.day) this.contest = { d: G.day, me: 0, L: {}, done: false }; this.contest.L[rp.name] = clamp(m.v | 0, 0, 40000); },
  fishEnd() { const c = this.contest; if (!c.d || c.d !== G.day || c.done || this.fishOn() || G.time % 24 < 9) return; c.done = true; if (!c.me) return; const top = Math.max(0, ...Object.values(c.L)); if (c.me >= top) { ME.money += 3000; REP.add(1, '낚시 대회'); announce('낚시 대회 우승', `가장 값진 물고기 ${fmtMoney(c.me)} · 상금 ₩3,000`); } else toast(`낚시 대회 끝 — 1등 ${fmtMoney(top)}, 내 기록 ${fmtMoney(c.me)}`, 4000); },
  // 127 대관람차 (이벤트광장 근처 · 모형 하나 + 도는 바퀴 하나)
  buildWheel() {
    const sp = { x: -78, z: 70 }; const y = groundHeight(sp.x, sp.z); if (!Number.isFinite(y)) return; const R = 11, H = R + 3;
    const base = new MB(); for (const zz of [-1.2, 1.2]) for (const sx of [-1, 1]) { const L = C(0x9aa2ae), bx = sx * 5, z0 = sp.z + 0.6 + zz; const a = [sp.x + bx - 0.3, y, z0], b = [sp.x + bx + 0.3, y, z0], c = [sp.x + 0.3, y + H, z0], d = [sp.x - 0.3, y + H, z0]; base.quad(a, b, c, d, L); base.quad(d, c, b, a, L); } base.box(sp.x, y, sp.z - 2.5, 7, 0.4, 3, C(0x5a5f6a)); base.box(sp.x, y + 0.4, sp.z - 3.6, 3, 1.4, 1.2, C(0xd04a5a));
    const bm = new THREE.Mesh(base.geo(), MAT.plain); scene.add(bm); addCollider(sp.x - 3.5, sp.z - 4.2, sp.x + 3.5, sp.z + 0.4, y + 1.4, 'prop');
    const w = new MB(); const Wc = C(0xe8e8f0), Sc = C(0xb8bcc8);
    const q2 = (a, b, c, d, col) => { w.quad(a, b, c, d, col); w.quad(d, c, b, a, col); }; // 양면
    for (let i = 0; i < 48; i++) { const a0 = i / 48 * TAU, a1 = (i + 1) / 48 * TAU; const P = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
      for (const z of [-0.6, 0.6]) q2(P(a0, R - 0.3, z), P(a1, R - 0.3, z), P(a1, R + 0.3, z), P(a0, R + 0.3, z), Wc); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, nx = -Math.sin(a) * 0.09, ny = Math.cos(a) * 0.09, ex = Math.cos(a) * R, ey = Math.sin(a) * R;
      for (const z of [-0.6, 0.6]) q2([nx, ny, z], [ex + nx, ey + ny, z], [ex - nx, ey - ny, z], [-nx, -ny, z], Sc);
      w.box(ex, ey - 1.3, 0, 1.3, 1.2, 1.3, C([0xff6a6a, 0xffd34a, 0x6ab8ff, 0x7fd88a][i % 4])); }
    w.box(0, -0.6, 0, 1.2, 1.2, 1.6, C(0x6a6e78));
    const wm = new THREE.Mesh(w.geo(), MAT.plain); wm.position.set(sp.x, y + H, sp.z + 0.6); wm.castShadow = false; scene.add(wm); this.wheel = { m: wm, x: sp.x, z: sp.z, y: y + H };
  },
  rideTick(dt) {
    const W = this.wheel; if (W) W.m.rotation.z += dt * 0.05;
    const r = this.ride; if (!r) return; r.t += dt; if (ME.dead || Math.hypot(ME.x - r.x, ME.z - r.z) > 2 || r.t > 24) { this.ride = null; LIFE2.line(null); if (r.t > 24) { HEALTH.relax(12, '대관람차'); toast('대관람차 한 바퀴 — 도시가 한눈에 보였다'); } return; }
    const a = -Math.PI / 2 + r.t / 24 * TAU; camera.position.set(W.x + Math.cos(a) * 11 * 0.2, W.y + Math.sin(a) * 11, W.z + 2); camera.lookAt(0, W.y * 0.4, 40); LIFE2.line(`대관람차 · ${Math.ceil(24 - r.t)}초 (움직이면 내린다)`);
  },
  // 120 오목 (11x11) — 컴퓨터 또는 사람
  omokNew(vs, me) { this.omok = { b: new Array(121).fill(0), vs, me: me || 1, turn: 1, over: 0, last: -1 }; this.omokDraw(); },
  omokInvite(rp) { if (!NET.rate('omok', 3, 60)) return; NET.send({ t: 'omok', to: rp.id, op: 'inv' }); toast(`${rp.name}님에게 오목 신청`); },
  onOmok(m, f) {
    const rp = G.players.get(f); if (!rp) return; const O = this.omok;
    if (m.op === 'inv') { if (!NET.rate('oi' + f, 3, 60)) return; UI.openMenu('오목 신청', `${escHtml(rp.name)}님이 오목을 두자고 한다 (상대가 흑 · 먼저)`, [{ ic: '', t: '두기', p: '', fn: () => { NET.send({ t: 'omok', to: f, op: 'acc' }); setTimeout(() => this.omokNew(f, 2), 40); } }, { ic: '', t: '거절', p: '', fn: () => { } }]); return; }
    if (m.op === 'acc') { this.omokNew(f, 1); toast(`${rp.name}님과 오목 시작 — 나는 흑 (먼저)`); return; }
    if (!O || O.vs !== f) return;
    if (m.op === 'q') { O.over = 3; toast('상대가 오목을 그만뒀다'); this.omokDraw(); return; }
    if (m.op === 'mv') { const i = m.i | 0; const them = 3 - O.me; if (O.over || O.turn !== them || i < 0 || i > 120 || O.b[i]) return; this.omokPut(i, them); }
  },
  omokPut(i, c) { const O = this.omok; O.b[i] = c; O.last = i; if (this.omokWin(i, c)) O.over = c; else if (!O.b.includes(0)) O.over = 3; else O.turn = 3 - c; this.omokDraw(); if (O.over && O.over !== 3) { const won = O.over === O.me; toast(won ? '오목 승리!' : '오목 패배…', 3000); if (won) this.rec('omok', (this.best.omok | 0) + 1, '오목 승리 수'); } else if (O.vs === 'ai' && O.turn === 2 && !O.over) setTimeout(() => this.omokAI(), 350); },
  omokWin(i, c) { const B = this.omok.b, x0 = i % 11, y0 = (i / 11) | 0; for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { let n = 1; for (const s of [1, -1]) { let x = x0 + dx * s, y = y0 + dy * s; while (x >= 0 && x < 11 && y >= 0 && y < 11 && B[y * 11 + x] === c) { n++; x += dx * s; y += dy * s; } } if (n >= 5) return true; } return false; },
  omokAI() {
    const O = this.omok; if (!O || O.over) return; const B = O.b; let best = -1, bs = -1;
    const line = (i, c) => { const x0 = i % 11, y0 = (i / 11) | 0; let sc = 0; for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { let n = 0, open = 0; for (const s of [1, -1]) { let x = x0 + dx * s, y = y0 + dy * s; while (x >= 0 && x < 11 && y >= 0 && y < 11 && B[y * 11 + x] === c) { n++; x += dx * s; y += dy * s; } if (x >= 0 && x < 11 && y >= 0 && y < 11 && !B[y * 11 + x]) open++; } sc += n >= 4 ? 10000 : n === 3 ? (open === 2 ? 1500 : 300) : n === 2 ? (open === 2 ? 120 : 30) : n === 1 ? 8 : 0; } return sc; };
    for (let i = 0; i < 121; i++) if (!B[i]) { const s = line(i, 2) * 1.1 + line(i, 1) + Math.random() * 3 + (5 - Math.abs(5 - i % 11) - Math.abs(5 - ((i / 11) | 0))) * 0.5; if (s > bs) { bs = s; best = i; } }
    if (best >= 0) this.omokPut(best, 2);
  },
  omokDraw() {
    const O = this.omok; if (!O) return; const nm = O.vs === 'ai' ? '컴퓨터' : (SOCIAL.rpName(O.vs) || '상대');
    const st = O.over ? (O.over === 3 ? '끝' : O.over === O.me ? '승리!' : '패배') : O.turn === O.me ? '내 차례' : `${nm} 차례`;
    const cells = O.b.map((v, i) => `<button type="button" data-i="${i}" class="${v === 1 ? 'k' : v === 2 ? 'w' : ''}${i === O.last ? ' l' : ''}"></button>`).join('');
    this._odraw = true; UI.openMenu(`오목 — ${escHtml(nm)}`, `나: ${O.me === 1 ? '흑' : '백'} · ${st}`, [], { extra: `<div class="w3omok">${cells}</div>`, after: box => {
      box.querySelectorAll('.w3omok button').forEach(b => { b.onclick = () => { const i = +b.dataset.i; if (O.over || O.turn !== O.me || O.b[i]) return; if (O.vs !== 'ai') NET.send({ t: 'omok', to: O.vs, op: 'mv', i }); this.omokPut(i, O.me); }; });
      UI._onClose = () => { if (this._odraw) return; if (this.omok === O && !O.over && O.vs !== 'ai') NET.send({ t: 'omok', to: O.vs, op: 'q' }); if (this.omok === O) this.omok = null; };
    } }); this._odraw = false;
  },
  // 121 레이스 (근처 사람들과 · 차 운전석)
  raceStart() {
    const v = ME.vehicle; if (!v || ME.seat !== 'd' || v.kind === 'heli') { toast('차 운전석에서 시작하자'); return; } if (this.race) return;
    const L = []; let x = v.x, z = v.z; for (let k = 0; k < 3; k++) { let p = null; for (let j = 0; j < 20 && !p; j++) { const an = Math.random() * TAU, d = rnd(150, 260); const q = JOBS.roadPoint(x + Math.sin(an) * d, z + Math.cos(an) * d); if (Math.hypot(q.x - x, q.z - z) > 100 && regionAt(q.x, q.z) !== 'agaton') p = q; } if (!p) return; L.push({ x: Math.round(p.x), z: Math.round(p.z) }); x = p.x; z = p.z; }
    const id = (Date.now() % 1e6) | 0; NET.send({ t: 'race', id, cp: L }); this.raceGo(id, L, ME.id);
  },
  onRace(m, f) { const rp = G.players.get(f); if (!rp || !SOCIAL.near(rp, 80) || !Array.isArray(m.cp) || m.cp.length !== 3 || this.race || !NET.rate('rc' + f, 2, 60)) return; const L = m.cp.map(p => ({ x: clamp(+p.x || 0, -4000, 4000), z: clamp(+p.z || 0, -4000, 4000) })); UI.openMenu('레이스 신청', `${escHtml(rp.name)}님이 레이스를 연다 — 5초 뒤 출발 (차 운전석에서)`, [{ ic: '', t: '참가', p: '', fn: () => this.raceGo(m.id | 0, L, f) }, { ic: '', t: '안 함', p: '', fn: () => { } }]); },
  raceGo(id, L, host) { this.race = { id, L, i: 0, t: -5, host, res: {} }; NAV.mark(L[0].x, L[0].z, '레이스 1/3'); announce('레이스', '5초 뒤 출발 — 표시된 3곳을 차례로'); sfx('ui'); },
  raceTick(dt) {
    const R = this.race; if (!R) return; const prev = R.t; R.t += dt; if (prev < 0 && R.t >= 0) { announce('출발!', ''); sfx('levelup'); } if (R.t < 0) { LIFE2.line(`레이스 출발까지 ${Math.ceil(-R.t)}`); return; }
    if (R.t > 180) { this.race = null; LIFE2.line(null); toast('레이스 시간 초과'); return; }
    const v = ME.vehicle; const p = R.L[R.i]; LIFE2.line(`레이스 ${R.i + 1}/3 · ${R.t.toFixed(1)}초`);
    if (v && ME.seat === 'd' && Math.hypot(v.x - p.x, v.z - p.z) < 14) { R.i++; sfx('coin'); if (R.i >= 3) { const t = Math.round(R.t * 10) / 10; NET.send({ t: 'raceF', id: R.id, s: t }); R.res[ME.name] = t; this.raceDone(); } else NAV.mark(R.L[R.i].x, R.L[R.i].z, `레이스 ${R.i + 1}/3`); }
  },
  raceDone() { const R = this.race; this.race = null; LIFE2.line(null); UI.waypoint = null; const t = R.res[ME.name]; const others = Object.entries(R.res).filter(([n]) => n !== ME.name); const rank = 1 + others.filter(([, s]) => s < t).length; announce(`레이스 도착 ${t}초`, rank === 1 ? '지금까지 1등!' : `${rank}등`); this.rec('race', Math.max(0, Math.round(1000 - t * 5)), '레이스'); this._lastRace = R; },
  onRaceF(m, f) { const rp = G.players.get(f); if (!rp) return; const s = clamp(+m.s || 0, 1, 999); const R = this.race || (this._lastRace && this._lastRace.id === (m.id | 0) ? this._lastRace : null); if (!R || R.id !== (m.id | 0)) return; R.res[rp.name] = s; toast(`레이스 — ${rp.name} 도착 ${s}초`, 2600); },
  // ---------- 상호작용 ----------
  interact(cand) {
    if (ME.vehicle || ME.dead || ME.jail) return;
    const inB = g => LIFE2.inB(b => b.genre === g);
    if (inB('karaoke')) cand(2.4, { label: '노래방 — 노래 부르기 (₩3,000)', key: 'E', fn: () => this.karaoke() });
    if (inB('bowling')) cand(2.4, { label: '볼링 치기 (₩4,000)', key: 'E', fn: () => this.bowling() });
    if (inB('pub') || inB('jazz')) cand(2.4, { label: '다트 던지기 (₩1,000)', key: 'E', fn: () => this.darts() });
    if (inB('tv')) cand(2.4, { label: this.quizDay === G.day ? '퀴즈 쇼 (오늘은 끝 — 내일 다시)' : '서불리 퀴즈 쇼 참가 (하루 한 번)', key: 'E', fn: () => this.quizShow() });
    if (inB('cinema')) cand(2.4, { label: '영화 보기 (₩5,000 · 함께 보면 데이트)', key: 'E', fn: () => this.movie() });
    if ((inB('electro') || inB('dept')) && !this.guitar) cand(2.5, { label: '악기 코너 — 통기타 사기 (₩30,000)', key: 'E', fn: () => { if (this.pay(30000)) { this.guitar = true; toast('통기타를 샀다 — 폰 > 놀거리 > 길거리 공연', 3500); saveGame(); } } });
    if (INTERIOR.cur) return;
    for (const h of this.hoopsL()) { const d = Math.hypot(h.x - ME.x, h.z - ME.z); if (d < 4) cand(d, { label: '농구 골대 — 자유투 5개', key: 'E', fn: () => this.hoops() }); }
    if (this.wheel) { const d = Math.hypot(this.wheel.x - ME.x, this.wheel.z - 4 - ME.z); if (d < 4 && !this.ride) cand(d, { label: '대관람차 타기 (₩2,000 · 24초)', key: 'E', fn: () => { if (this.pay(2000)) { this.ride = { t: 0, x: ME.x, z: ME.z }; sfx('door'); } } }); }
    for (const b of BENCHES) { const d = Math.hypot(b.x - ME.x, b.z - ME.z); if (d < 2.2 && regionAt(b.x, b.z) === 'plaza') { cand(d + 0.5, { label: '벤치 오목 (컴퓨터와)', key: 'E', fn: () => this.omokNew('ai', 1) }); break; } }
    const T = this.tre; if (T && T.d === G.day) { const d = Math.hypot(T.x - ME.x, T.z - ME.z); if (d < 6) cand(d, { label: '보물 파기 (4초)', key: 'E', fn: () => JOBS.channel(4, '땅 파는 중', () => { if (!this.tre) return; this.tre = null; const a = Math.round(rnd(1000, 6000) / 100) * 100; ME.money += a; sfx('cash'); announce('보물 발견!', `${fmtMoney(a)}이 든 상자`); UI.waypoint = null; LIFE2.ev('treasure'); saveGame(); }) }); }
  },
  hoopsL() { if (this._hp) return this._hp; const L = []; for (const b of BLOCKS) if (b.use === 'court') { const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = b.ix1 - b.ix0, d = b.iz1 - b.iz0; for (const s of [-1, 1]) L.push({ x: cx + w / 4 + s * 11.6, z: cz + d / 4 }); } return (this._hp = L); },
  tick(dt) {
    if (!this.bmesh) { this.buildBadges(); this.buildWheel(); }
    this.rideTick(dt); this.raceTick(dt);
    this._bt = (this._bt || 0) + dt; this.bupd(this._bt);
    this._t += dt; if (this._t < 0.5) return; this._t = 0; if (ME.vehicle || ME.dead) return;
    const S = this.badgeSpots(); for (let i = 0; i < S.length; i++) { if (this.badges.includes(i)) continue; if (Math.hypot(S[i].x - ME.x, S[i].z - ME.z) < 2 && Math.abs(S[i].y - ME.y) < 3) { this.badges.push(i); ME.money += 500; sfx('levelup'); const n = this.badges.length; toast(`기념 배지 ${n}/30 — ₩500`, 2600); if (n % 10 === 0) { REP.add(2, '배지 수집'); announce(`기념 배지 ${n}개`, n === 30 ? '서불리 탐험가 — 모두 모았다!' : '평판 +2'); } saveGame(); } }
    this.fishEnd();
  },
  open() {
    const th = this.theme(); const it = [
      { ic: '', t: '미니게임 최고 기록', p: '', d: Object.entries(this.best).map(([k, v]) => `${({ karaoke: '노래방', bowling: '볼링', darts: '다트', range: '사격', hoops: '농구', omok: '오목 승', race: '레이스' })[k] || k} ${v}`).join(' · ') || '아직 없다', dis: true, disMsg: '노래방·볼링장·술집·총포사·공원 골대에서' },
      { ic: '', t: '기념 배지', p: '', d: `${this.badges.length}/30 · 도시 곳곳 금빛 배지 (가까이 가면 줍는다)`, dis: true, disMsg: '도시를 돌아다니며 찾자' },
      { ic: '', t: '인물 카드 도감', p: '', d: `${Object.keys(this.cards).length}/${PEOPLE_CARDS.length}`, fn: () => setTimeout(() => this.cardsOpen(), 30) },
      { ic: '', t: '보물 지도 사기', p: 2000, d: this.tre && this.tre.d === G.day ? `${this.tre.n} 벤치 옆` : '게임 하루 한 장 · 벤치 근처 땅 파기', dis: this.mapDay === G.day, disMsg: '오늘은 이미 샀다', fn: () => this.treBuy() },
      { ic: '', t: '길거리 공연', p: '', d: this.guitar ? '20초 연주 · 사람이 많을수록 동전 (2분에 한 번)' : '기타가 필요하다 (전자상가·백화점)', fn: () => this.busk() },
      { ic: '', t: '레이스 열기', p: '', d: '차 운전석 · 80m 안 사람에게 신청 · 3구간', fn: () => this.raceStart() },
      { ic: '', t: '오목 (컴퓨터)', p: '', d: '11줄 오목 · 친구와는 사람 메뉴에서', fn: () => setTimeout(() => this.omokNew('ai', 1), 30) },
      { ic: '', t: `오늘의 사진 콘테스트: ${th[0]}`, p: '', d: this.photoDay === G.day ? '오늘 입상했다' : '주제에 맞게 사진 모드로 찍으면 ₩2,000 (하루 한 번)', dis: true, disMsg: '사진 모드(K)로 찍자' },
      { ic: '', t: '낚시 대회', p: '', d: this.fishOn() ? `진행 중 (06~09시) · 내 기록 ${fmtMoney(this.contest.d === G.day ? this.contest.me : 0)}` : '매일 게임 시각 06~09시 · 가장 값진 물고기 1등 ₩3,000', dis: true, disMsg: '물가에서 낚시' },
    ];
    UI.openMenu('놀거리', '노래방 · 볼링장 · 술집 다트 · 총포사 사격장 · 방송국 퀴즈 · 영화관 · 공원 농구 · 광장 대관람차', it);
  },
  phone() { return { ic: '', t: '놀거리 (미니게임·수집)', p: 0, d: `배지 ${this.badges.length}/30 · 카드 ${Object.keys(this.cards).length}/${PEOPLE_CARDS.length}`, fn: () => setTimeout(() => this.open(), 30) }; },
});
{
  const st = document.createElement('style'); st.textContent = `
.w3tm{margin:10px 0;text-align:center}.w3bar{position:relative;height:26px;border-radius:13px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.15);overflow:hidden}
.w3bar .z{position:absolute;top:0;bottom:0;width:12%;background:linear-gradient(180deg,#3aa860,#22744a)}.w3bar .c{position:absolute;top:-2px;bottom:-2px;width:5px;margin-left:-2px;background:#ffd34a;box-shadow:0 0 8px #ffd34a}
.w3inf{margin:8px 0;font:800 13px 'Noto Sans KR',sans-serif;color:#e8ecf6}.w3go{min-width:160px;min-height:52px;border-radius:14px;border:1px solid #7fd88a;background:linear-gradient(160deg,#2e7a4a,#1d5434);color:#fff;font:900 16px 'Noto Sans KR',sans-serif;cursor:pointer}
.w3omok{display:grid;grid-template-columns:repeat(11,1fr);gap:2px;margin:8px auto;max-width:330px;background:#c89a5a;padding:4px;border-radius:8px}
.w3omok button{aspect-ratio:1;border:0;border-radius:50%;background:rgba(0,0,0,.08);padding:0;cursor:pointer;min-width:0}.w3omok button.k{background:#111}.w3omok button.w{background:#f4f4f4}.w3omok button.l{outline:2px solid #ff4a4a}
#w3film{position:fixed;inset:0;z-index:50;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.94);color:#f4f0e8;font:700 20px 'Noto Sans KR',serif;text-align:center;padding:30px;cursor:pointer}#w3film b{font-size:30px;letter-spacing:2px}`; document.head.appendChild(st);
  // 낚시: 대회 기록 (잡은 물고기 값)
  const _cf = FISH.catchFish; FISH.catchFish = function () { const v0 = ME.inv.fishV | 0; const r = _cf.apply(this, arguments); try { FUN.onFish((ME.inv.fishV | 0) - v0); } catch (e) { } return r; };
  // 사진: 콘테스트
  LIFE2.wrap(PHOTO, 'shot', null, () => FUN.onShot());
  // 편의점: 인물 카드 팩 · 총포사: 사격장
  LIFE2.menu(/^편의점$/, items => items.concat([{ ic: '', t: '인물 카드 팩', p: '', d: `랜덤 인물 카드 1장 ₩1,000 · 도감 ${Object.keys(FUN.cards).length}/${PEOPLE_CARDS.length}`, stay: true, fn: () => { FUN.cardPack(); return true; } }]));
  LIFE2.menu(/총포사$/, items => items.concat([{ ic: '', t: '사격장 (10발)', p: '', d: '점수제 표적 사격 ₩1,500 · 기록만 (상금 없음)', fn: () => setTimeout(() => FUN.range(), 30) }]));
}
