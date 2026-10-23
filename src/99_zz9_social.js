// @v 2026102403
// ================= 3차 K. 사회 · 멀티 (101~116) =================
// 감정 표현 · 파티 · 거래 · 빠른 채팅 · 방 공지 · 동호회 · 선물 카드 · 커플 · 집들이 · 차단 · 사진 앨범 · 방명록 · 사람 찾기 · 공동 의뢰 · 응원 · 방 투표
const EMO = [['박수', '짝짝짝!'], ['엄지', '최고!'], ['인사', '안녕하세요!'], ['하트', '사랑해요'], ['웃음', '하하하'], ['놀람', '헉!'], ['화남', '흥!'], ['슬픔', '흑흑…']];
const QUICK = ['안녕하세요', '고마워요', '같이 해요', '잠깐만요', '좋아요', '미안해요', '여기로 와요', '수고했어요'];
const CARD_MSG = ['생일 축하해!', '고마워!', '힘내!', '오늘도 수고했어', '친구 하자!', '맛있게 먹어'];
const GB_MSG = ['집 예쁘다!', '놀러 왔다 감', '다음에 또 올게', '초대 고마워', '이웃사촌 반가워요', '집들이 축하해요'];
const CLUB_COL = ['#ff8a5a', '#5ab8ff', '#7fd88a', '#ffd34a', '#d07aff', '#ff6a9a'];
const BLOCKABLE = new Set(['chat', 'sms', 'emo', 'trOff', 'trOk', 'gcard', 'cpReq', 'cpOk', 'pInv', 'cheer', 'homeKey', 'gb', 'omok', 'race', 'mOffer', 'parcel', 'giveItem', 'hparty']);
const SOCIAL = LIFE2.reg({
  key: 'social', club: null, couple: null, block: [], gb: [], party: new Set(), pinv: null, tr: null, cheerT: 0, _cheer: {}, notice: '', poll: null, myVote: -1, votes: {}, pq: null, pqT: 0, hpT: 0, _t: 0, _nt: 0,
  load(v) {
    v = v || {}; this.club = v.club && typeof v.club.n === 'string' ? { n: cleanName(v.club.n).slice(0, 8), c: clamp(v.club.c | 0, 0, CLUB_COL.length - 1) } : null;
    this.couple = v.couple && typeof v.couple.n === 'string' ? { n: cleanName(v.couple.n) } : null;
    this.block = Array.isArray(v.block) ? v.block.filter(n => typeof n === 'string').map(n => n.slice(0, 16)).slice(0, 30) : [];
    this.gb = Array.isArray(v.gb) ? v.gb.filter(g => g && typeof g.n === 'string' && GB_MSG[g.c | 0]).slice(-20).map(g => ({ n: cleanName(g.n), c: g.c | 0, d: String(g.d || '').slice(0, 10) })) : [];
    this.hpT = LIFE2.num(v.hpT, 0, 1800);
    // 끝나지 않은 거래 보관분: 방에 다시 들어가면 방장에게 결과를 물어보고, 혼자이거나 1시간이 지나면 돌려받는다
    const E = v.esc; this.esc = null;
    if (E && typeof E.n === 'string' && typeof E.w === 'string') { const mine = this.trClean(E.mine), theirs = this.trClean(E.theirs); if (mine && theirs) this.esc = { n: E.n.slice(0, 12), w: E.w, wn: String(E.wn || '').slice(0, 16), mine, theirs, t: Number.isFinite(+E.t) ? +E.t : Date.now(), ask: 0 }; }
  },
  save() { return { club: this.club, couple: this.couple, block: this.block, gb: this.gb, hpT: Math.round(this.hpT), esc: this.esc ? { n: this.esc.n, w: this.esc.w, wn: this.esc.wn, mine: this.esc.mine, theirs: this.esc.theirs, t: this.esc.t } : null }; },
  rpName(id) { const rp = G.players.get(id); return rp ? String(rp.name || '').slice(0, 16) : ''; },
  blocked(id) { const n = this.rpName(id); return !!n && this.block.includes(n); },
  near(rp, r) { return rp && sameSpace(rp) && Math.hypot(rp.x - ME.x, rp.z - ME.z) < r; },
  // ---------- 101 감정 표현 · 104 빠른 채팅 ----------
  emoOpen() {
    UI.openMenu('감정 표현 · 빠른 채팅', 'Y 키로 언제든 · 머리 위 말풍선과 동작으로 보인다', EMO.map(([n, s], i) => ({ ic: '', t: n, p: '', d: s, fn: () => this.emo(i) })).concat(QUICK.map(q => ({ ic: '', t: q, p: '', d: '채팅으로 보내기', fn: () => { if (!NET.rate('me-chat', 5, 5)) return; UI.chatLine(displayName(ME.id, ME.name), q); ME.char.say(q); NET.send({ t: 'chat', m: q }); } }))));
  },
  emo(i) { if (!NET.rate('me-emo', 6, 10)) return; const e = EMO[i]; if (!e) return; ME.char.say(e[1]); ME.action = 'wave'; ME.actionT = 0; ME._emoUntil = performance.now() + 1800; NET.send({ t: 'emo', e: i }); LIFE2.ev('emo'); },
  onEmo(m, f) { const rp = G.players.get(f); const e = EMO[m.e | 0]; if (!rp || !e || !NET.rate('emo' + f, 6, 10)) return; rp.char.say(e[1]); rp.act = 'wave'; rp.actT = 0; rp._emoUntil = performance.now() + 1800; },
  // ---------- 102 파티 ----------
  partyIds() { for (const id of [...this.party]) if (!G.players.has(id)) this.party.delete(id); return [...this.party]; },
  pInvite(rp) { if (this.partyIds().length >= 3) { toast('파티는 4명까지'); return; } if (!NET.rate('pInv', 4, 60)) return; NET.send({ t: 'pInv', to: rp.id }); toast(`${rp.name}님에게 파티 초대를 보냈다`); },
  onPInv(m, f) { const rp = G.players.get(f); if (!rp || !NET.rate('pi' + f, 3, 60)) return; UI.openMenu('파티 초대', `${escHtml(rp.name)}님이 파티에 초대했다 · 지도에 서로 보이고, 가까이서 함께 일하면 수당 +5%`, [{ ic: '', t: '참가', p: '', fn: () => { NET.send({ t: 'pAcc', to: f }); } }, { ic: '', t: '거절', p: '', fn: () => { } }]); },
  onPAcc(m, f) { if (!G.players.has(f)) return; this.party.add(f); const ids = [ME.id, ...this.partyIds()]; for (const id of this.partyIds()) NET.send({ t: 'pList', to: id, ids }); toast(`${this.rpName(f)}님이 파티에 들어왔다`); sfx('levelup'); },
  onPList(m, f) { if (!Array.isArray(m.ids) || !m.ids.includes(f) || !m.ids.includes(ME.id)) return; this.party = new Set(m.ids.filter(id => typeof id === 'string' && id !== ME.id && G.players.has(id)).slice(0, 3)); toast(`파티 ${this.party.size + 1}명`); },
  pLeave() { for (const id of this.partyIds()) NET.send({ t: 'pLeave', to: id }); this.party.clear(); this.pq = null; toast('파티를 나왔다'); },
  onPLeave(m, f) { if (this.party.delete(f)) toast(`${this.rpName(f)}님이 파티를 나갔다`); },
  partyNear(r = 60) { return this.partyIds().some(id => this.near(G.players.get(id), r)); },
  // ---------- 114 공동 의뢰 ----------
  pqStart() {
    if (!this.partyIds().length) { toast('파티원이 있어야 한다'); return; } if (LIFE2.pt < this.pqT) { toast(`공동 의뢰는 ${Math.ceil((this.pqT - LIFE2.pt) / 60)}분 뒤에`); return; }
    const a = anchorOf(ME); const pt = (lo, hi) => { for (let k = 0; k < 20; k++) { const an = Math.random() * TAU, d = rnd(lo, hi); const p = JOBS.roadPoint(a.x + Math.sin(an) * d, a.z + Math.cos(an) * d); if (regionAt(p.x, p.z) !== 'agaton') return p; } return null; };
    const A = pt(120, 260), B = A && pt(300, 500); if (!A || !B) return; const q = { a: { x: Math.round(A.x), z: Math.round(A.z) }, b: { x: Math.round(B.x), z: Math.round(B.z) } };
    for (const id of this.partyIds()) NET.send({ t: 'pq', to: id, q }); this.pqSet(q);
  },
  onPq(m, f) { if (!this.party.has(f) || !m.q || !m.q.a || !m.q.b) return; const n = v => clamp(+v || 0, -4000, 4000); this.pqSet({ a: { x: n(m.q.a.x), z: n(m.q.a.z) }, b: { x: n(m.q.b.x), z: n(m.q.b.z) } }); },
  pqSet(q) { this.pq = { a: q.a, b: q.b, st: 0, t: 600 }; NAV.mark(q.a.x, q.a.z, '공동 의뢰: 짐 싣기'); announce('공동 이사 의뢰', '파티원 모두 표시된 곳에 모이면 짐을 싣는다 (10분)'); },
  pqTick(s) {
    const q = this.pq; if (!q) return; q.t -= s; if (q.t <= 0 || !this.partyIds().length) { this.pq = null; toast('공동 의뢰 실패 — 시간 초과 또는 파티 해산'); return; }
    const P = q.st ? q.b : q.a; const all = Math.hypot(anchorOf(ME).x - P.x, anchorOf(ME).z - P.z) < 15 && this.partyIds().every(id => { const rp = G.players.get(id); const p = rp && anchorOf(rp); return p && Math.hypot(p.x - P.x, p.z - P.z) < 15; });
    if (!all) return; sfx('levelup');
    if (!q.st) { q.st = 1; NAV.mark(q.b.x, q.b.z, '공동 의뢰: 짐 내리기'); toast('짐을 실었다 — 다같이 도착지로', 3000); }
    else { this.pq = null; this.pqT = LIFE2.pt + 300; JOBS.pay(3000, '공동 이사 의뢰'); REP.add(1, '공동 의뢰'); UI.waypoint = null; }
  },
  // ---------- 103 거래 창 ----------
  trOpen(rp) {
    if (!this.near(rp, 6)) { toast('가까이(6m) 가서 거래하자'); return; }
    if (!this.tr || this.tr.id !== rp.id) this.tr = { id: rp.id, mine: { it: {}, a: 0 }, theirs: null, okMe: 0, okThem: '' };
    const T = this.tr; const tot = Object.values(T.mine.it).reduce((a, n) => a + n, 0);
    const it = GIFT_ITEMS.map(k => ({ ic: '', t: `${BAG_ITEMS[k].n} 올리기`, p: '', d: `올림 ${T.mine.it[k] | 0} · 가방 ${ME.inv[k] | 0}`, dis: (T.mine.it[k] | 0) >= (ME.inv[k] | 0) || tot >= 5, disMsg: tot >= 5 ? '물건은 5개까지' : '가방에 더 없다', fn: () => { T.mine.it[k] = (T.mine.it[k] | 0) + 1; T.okMe = 0; this.trSend(); setTimeout(() => this.trOpen(rp), 20); } }));
    it.push({ ic: '', t: `돈: ${T.mine.a ? fmtMoney(T.mine.a) : '없음'}`, p: '', d: '눌러서 바꾸기 (0 · 1천 · 5천 · 1만 · 5만)', fn: () => { const L = [0, 1000, 5000, 10000, 50000]; T.mine.a = L[(L.indexOf(T.mine.a) + 1) % L.length]; T.okMe = 0; this.trSend(); setTimeout(() => this.trOpen(rp), 20); } });
    it.push({ ic: '', t: '올린 것 비우기', p: '', fn: () => { T.mine = { it: {}, a: 0 }; T.okMe = 0; this.trSend(); setTimeout(() => this.trOpen(rp), 20); } });
    it.push({ ic: '', t: T.okMe ? '확인함 — 상대를 기다리는 중' : '이대로 거래 확인', p: '', d: '둘 다 확인하면 바로 교환된다', dis: !T.theirs || !!T.okMe, disMsg: T.theirs ? '이미 확인했다' : '상대가 아직 아무것도 안 올렸다', fn: () => { T.okMe = 1; NET.send({ t: 'trOk', to: rp.id, h: this.trHash(T.theirs, T.mine) }); this.trTry(rp); setTimeout(() => this.tr && this.trOpen(rp), 20); } });
    it.push({ ic: '', t: '거래 취소', p: '', fn: () => { NET.send({ t: 'trOff', to: rp.id, x: 1 }); this.tr = null; } });
    const desc = s => s ? (Object.entries(s.it).filter(([, n]) => n).map(([k, n]) => `${BAG_ITEMS[k].n} ${n}`).concat(s.a ? [fmtMoney(s.a)] : []).join(' · ') || '없음') : '아직 없음';
    UI.openMenu(`거래 — ${escHtml(rp.name)}`, `내가 줄 것: <b>${desc(T.mine)}</b><br>받을 것: <b>${desc(T.theirs)}</b>${T.okThem ? ' (상대 확인함)' : ''}`, it);
  },
  trHash(a, b) { const f = s => s ? GIFT_ITEMS.map(k => s.it[k] | 0).join('.') + ':' + (s.a | 0) : '-'; return f(a) + '|' + f(b); },
  trSend() { const T = this.tr; if (!T || !NET.rate('trs', 20, 10)) return; NET.send({ t: 'trOff', to: T.id, it: T.mine.it, a: T.mine.a }); },
  onTrOff(m, f) {
    const rp = G.players.get(f); if (!rp) return; if (m.x) { if (this.tr && this.tr.id === f) { this.tr = null; toast('상대가 거래를 취소했다'); if ((UI.menuOpen && /^거래/.test(LIFE2._title || ''))) UI.closeMenu(); } return; }
    const it = {}; let tot = 0; for (const k of GIFT_ITEMS) { const n = clamp((m.it && m.it[k]) | 0, 0, 5); if (n && tot + n <= 5) { it[k] = n; tot += n; } } const a = [0, 1000, 5000, 10000, 50000].includes(m.a) ? m.a : 0;
    if (!this.tr || this.tr.id !== f) { if (!this.near(rp, 8)) return; this.tr = { id: f, mine: { it: {}, a: 0 }, theirs: null, okMe: 0, okThem: '' }; toast(`${rp.name}님이 거래를 시작했다 — 사람 메뉴에서 거래`, 3500); }
    this.tr.theirs = { it, a }; this.tr.okMe = 0; this.tr.okThem = '';
  },
  onTrOk(m, f) { const T = this.tr; if (!T || T.id !== f) return; T.okThem = String(m.h || ''); const rp = G.players.get(f); if (rp) this.trTry(rp); },
  // 거래 확정 (웨이브4 · 원자적 교환): 두 사람이 각자 올린 것을 먼저 '보관'(차감·저장)하고 방장에게 알린다.
  // 방장이 양쪽 보관을 다 받고 내용이 맞으면 둘 모두에게 '교환'을, 12초 안에 안 맞으면 '되돌리기'를 보낸다.
  // 한쪽만 받고 다른 쪽은 안 내는 일이 없다 (서버 모드에서는 서버도 보관 기록이 있어야 교환을 전달한다)
  trC(o) { return o ? GIFT_ITEMS.map(k => (o.it && o.it[k]) | 0).join('.') + ':' + (o.a | 0) : '-'; },
  trClean(o) { const it = {}; let tot = 0; if (!o || typeof o !== 'object') return null; for (const k of GIFT_ITEMS) { const n = (o.it && o.it[k]) | 0; if (n < 0 || n > 5) return null; if (n) { it[k] = n; tot += n; } } if (tot > 5 || ![0, 1000, 5000, 10000, 50000].includes(o.a | 0)) return null; return { it, a: o.a | 0 }; },
  trTry(rp) {
    const T = this.tr; if (!T || !T.okMe || !T.okThem) return; if (T.okThem !== this.trHash(T.mine, T.theirs)) { toast('거래 내용이 바뀌었다 — 다시 확인하자'); T.okMe = 0; T.okThem = ''; return; }
    if (this.esc) { toast('앞의 거래를 마무리하는 중이다'); return; }
    if (!this.near(rp, 8)) { toast('너무 멀어서 거래가 취소됐다'); this.tr = null; return; }
    for (const [k, n] of Object.entries(T.mine.it)) if ((ME.inv[k] | 0) < n) { toast('가방에 물건이 모자라 거래 실패'); this.tr = null; return; }
    if (T.mine.a && CREDIT.blocked()) { toast('신용불량 상태에서는 돈을 줄 수 없다'); this.tr = null; return; }
    if (T.mine.a && ME.money < T.mine.a) { toast('현금이 모자라 거래 실패 (거래 돈은 현금으로)'); sfx('error'); this.tr = null; return; }
    if (T.theirs && T.theirs.a) { const now = performance.now() / 1000; const L = (XFER.rx.get(rp.id) || []).filter(x => now - x[0] < 600); if (L.reduce((a, x) => a + x[1], 0) + T.theirs.a > XFER_CAP) { toast(`같은 사람에게서 10분에 ${fmtMoney(XFER_CAP)}까지만 받는다`); this.tr = null; return; } }
    // 1단계: 내 것을 보관(차감)하고 저장 → 방장에게 보관 알림
    for (const [k, n] of Object.entries(T.mine.it)) ME.inv[k] -= n; ME.money -= T.mine.a | 0;
    this.esc = { n: Math.random().toString(36).slice(2, 10), w: rp.id, wn: rp.name, mine: this.trClean(T.mine), theirs: this.trClean(T.theirs) || { it: {}, a: 0 }, t: Date.now(), ask: 0 };
    this.tr = null; UI.updateInv && UI.updateInv(); saveGame();
    const put = { t: 'trPut', n: this.esc.n, w: rp.id, mine: this.esc.mine, theirs: this.esc.theirs };
    if (G.isHost) this.onTrPut(put, ME.id); else NET.send(put);
    toast('교환 중 — 잠깐만', 2000); if ((UI.menuOpen && /^거래/.test(LIFE2._title || ''))) UI.closeMenu();
  },
  // 방장: 보관 알림 모으기
  _hq: new Map(), _hlog: new Map(),
  hostOut(P, msg) { if (P === ME.id) this.onTrRes(msg, ME.id); else NET.send(Object.assign({ to: P }, msg)); },
  onTrPut(m, f) {
    if (!G.isHost || !f || typeof m.w !== 'string' || m.w === f || typeof m.n !== 'string' || m.n.length > 12) return;
    if (f !== ME.id && !NET.rate('trput' + f, 6, 60)) return;
    const mine = this.trClean(m.mine), theirs = this.trClean(m.theirs); if (!mine || !theirs) { this.hostOut(f, { t: 'trBack', n: m.n }); return; }
    const key = [f, m.w].sort().join('|'); let e = this._hq.get(key); if (!e) { if (this._hq.size > 40) this._hq.clear(); e = { puts: new Map(), t: performance.now() }; this._hq.set(key, e); }
    e.puts.set(f, { n: m.n, mine, theirs }); const o = e.puts.get(m.w); if (!o) return;
    this._hq.delete(key); const A = e.puts.get(f);
    const ok = this.trC(A.mine) === this.trC(o.theirs) && this.trC(A.theirs) === this.trC(o.mine) && (f === ME.id || G.players.has(f)) && (m.w === ME.id || G.players.has(m.w));
    const out = (P, my, other, oid) => { const msg = ok ? { t: 'trGo', n: my.n, g: oid, gn: other.n, o: other.mine } : { t: 'trBack', n: my.n }; this._hlog.set(P + '|' + my.n, { msg, t: performance.now() }); this.hostOut(P, msg); };
    out(f, A, o, m.w); out(m.w, o, A, f);
    if (this._hlog.size > 200) { const now = performance.now(); for (const [k, v] of this._hlog) if (now - v.t > 3600e3) this._hlog.delete(k); }
  },
  onTrAsk(m, f) { if (!G.isHost || !f || typeof m.n !== 'string' || !NET.rate('trask' + f, 6, 60)) return; this.hostTrTick(); const r = this._hlog.get(f + '|' + m.n); if (r) { this.hostOut(f, r.msg); return; } for (const e of this._hq.values()) for (const [pid, p] of e.puts) if (pid === f && p.n === m.n) return; this.hostOut(f, { t: 'trBack', n: m.n }); },
  hostTrTick() { if (!G.isHost) return; const now = performance.now(); for (const [k, e] of this._hq) if (now - e.t > 12000) { this._hq.delete(k); for (const [pid, p] of e.puts) { const msg = { t: 'trBack', n: p.n }; this._hlog.set(pid + '|' + p.n, { msg, t: now }); this.hostOut(pid, msg); } } },
  // 2단계: 방장 결과 받기 (교환 또는 되돌리기)
  onTrRes(m, f) {
    const E = this.esc; if (!E || m.n !== E.n) return; if (f !== ME.id && f !== G.hostId) return;
    if (m.t === 'trGo' && m.g === E.w && this.trC(this.trClean(m.o)) === this.trC(E.theirs)) {
      const o = E.theirs; for (const [k, n] of Object.entries(o.it)) ME.inv[k] = (ME.inv[k] | 0) + n; if (o.a) { ME.money += o.a; const now = performance.now() / 1000; const L = (XFER.rx.get(E.w) || []).filter(x => now - x[0] < 600); L.push([now, o.a]); XFER.rx.set(E.w, L); }
      this.esc = null; UI.updateInv && UI.updateInv(); sfx('cash'); toast('거래 완료'); LIFE2.ev('trade'); saveGame();
      if (E.mine.a || o.a) NET.send({ t: 'chat', m: `${ME.name} ↔ ${E.wn || '상대'} 거래 완료`, sys: 1 });
    } else this.trRefund(m.t === 'trBack' ? '거래가 성사되지 않아 올린 것을 돌려받았다' : '거래 내용이 맞지 않아 되돌렸다');
  },
  trRefund(why) { const E = this.esc; if (!E) return; for (const [k, n] of Object.entries(E.mine.it)) ME.inv[k] = (ME.inv[k] | 0) + n; ME.money += E.mine.a | 0; this.esc = null; UI.updateInv && UI.updateInv(); toast(why, 3500); saveGame(); },
  escTick() {
    const E = this.esc; if (!E) return; const age = Date.now() - E.t;
    if (!G.online) { if (age > 3600e3) this.trRefund('끝나지 않은 거래를 되돌렸다 (1시간 지남)'); return; }
    if (age > 15000 && Date.now() - E.ask > 8000) { E.ask = Date.now(); const q = { t: 'trAsk', n: E.n }; if (G.isHost) this.onTrAsk(q, ME.id); else NET.send(q); }
  },
  // ---------- 105 방 공지 · 116 방 투표 (방장) ----------
  hostOpen() {
    const presets = ['오늘 저녁 9시 광장 모임', 'PvP는 서로 동의할 때만', '도로에서 천천히 달려요', '새로 온 분 환영해요', '공지 지우기'];
    const polls = [['오늘 모일 장소는?', ['이벤트광장', '서불리 다운타운', '시모느 아일랜드']], ['다음에 같이 할 것은?', ['레이스', '낚시 대회', '공동 의뢰']], ['방 분위기 투표', ['평화롭게', '자유롭게']]];
    UI.openMenu('방장 도구', '방 공지와 간단한 투표 (방장만)', presets.map(p => ({ ic: '', t: p === '공지 지우기' ? p : `공지: ${p}`, p: '', fn: () => { this.setNotice(p === '공지 지우기' ? '' : p); } })).concat(polls.map(([q, o]) => ({ ic: '', t: `투표: ${q}`, p: '', d: o.join(' / '), fn: () => { this.poll = { q, o, id: Date.now() % 1e6 }; this.votes = {}; this.myVote = -1; NET.send({ t: 'poll', q, o, id: this.poll.id }); this.pollOpen(); } }))));
  },
  setNotice(s) { if (!G.isHost && G.online) return; this.notice = cleanText(s, 60); this.showNotice(); NET.send({ t: 'notice', s: this.notice }); },
  showNotice() { let el = document.getElementById('w3notice'); if (!el) { el = document.createElement('div'); el.id = 'w3notice'; document.body.appendChild(el); } el.textContent = this.notice ? '방 공지 · ' + this.notice : ''; el.style.display = this.notice ? '' : 'none'; },
  onNotice(m) { this.notice = cleanText(m.s, 60); this.showNotice(); },
  onPoll(m) { if (!Array.isArray(m.o)) return; this.poll = { q: cleanText(m.q, 40), o: m.o.slice(0, 3).map(x => cleanText(x, 20)), id: m.id | 0 }; this.myVote = -1; announce('방 투표', this.poll.q + ' — 폰 > 사람 찾기에서 투표'); },
  pollOpen() { const P = this.poll; if (!P) { toast('진행 중인 투표가 없다'); return; } const cnt = P.o.map((_, i) => Object.values(this.votes).filter(v => v === i).length); UI.openMenu(`투표 — ${escHtml(P.q)}`, this.myVote >= 0 ? `내 표: ${escHtml(P.o[this.myVote])}` : '하나를 고르자', P.o.map((o, i) => ({ ic: '', t: o, p: '', d: G.isHost || !G.online ? `${cnt[i]}표` : '', fn: () => { this.myVote = i; if (G.isHost || !G.online) { this.votes[ME.id] = i; this.pollBcast(); } else NET.send({ t: 'vote', to: G.hostId, id: P.id, i }); toast('투표했다'); } }))); },
  onVote(m, f) { if (!G.isHost || !this.poll || (m.id | 0) !== this.poll.id || !G.players.has(f)) return; const i = m.i | 0; if (i < 0 || i >= this.poll.o.length) return; this.votes[f] = i; this.pollBcast(); },
  pollBcast() { if (!this.poll || !NET.rate('pollR', 4, 2)) return; const c = this.poll.o.map((_, i) => Object.values(this.votes).filter(v => v === i).length); NET.send({ t: 'pollR', id: this.poll.id, c }); },
  onPollR(m) { if (!this.poll || (m.id | 0) !== this.poll.id || !Array.isArray(m.c)) return; this.poll.c = m.c.slice(0, 3).map(n => n | 0); toast(`투표 현황 — ${this.poll.o.map((o, i) => `${o} ${this.poll.c[i] | 0}`).join(' · ')}`, 2600); },
  // ---------- 106 동호회 ----------
  clubOpen() {
    const names = ['산책 모임', '드라이브 클럽', '낚시 동호회', '맛집 탐방', '야경 사진부', '서불리 러너스'];
    UI.openMenu('동호회', this.club ? `지금: <b style="color:${CLUB_COL[this.club.c]}">${escHtml(this.club.n)}</b> · 이름표 위에 보인다` : '모임 이름을 고르면 다른 사람 화면에서 이름표 위에 보인다', names.map((n, i) => ({ ic: '', t: n, p: this.club ? 1000 : 5000, d: this.club ? '이름 바꾸기 ₩1,000' : '창단비 ₩5,000', fn: () => { this.club = { n, c: i % CLUB_COL.length }; HOUSE._hkT = 0; toast(`동호회 "${n}"`); saveGame(); } })).concat(this.club ? [{ ic: '', t: '동호회 탈퇴', p: '', fn: () => { this.club = null; HOUSE._hkT = 0; } }] : []));
  },
  tag() { const L = []; if (this.club) L.push(this.club.n + '|' + this.club.c); else L.push(''); L.push(this.couple ? this.couple.n : ''); return L.join('~'); },
  onTag(rp, s) {
    if (typeof s !== 'string' || s.length > 60) return; if (rp._tg === s) return; rp._tg = s; const [c, cp] = s.split('~'); const [n, ci] = String(c || '').split('|');
    const txt = [n ? `[${cleanName(n).slice(0, 8)}]` : '', cp ? `커플 · ${cleanName(cp)}` : ''].filter(Boolean).join(' ');
    if (rp._tagS) { disposeSprite(rp._tagS); rp._tagS = null; } if (!txt || !rp.char || !rp.char.root) return;
    rp._tagS = textSprite(txt, CLUB_COL[clamp(ci | 0, 0, CLUB_COL.length - 1)], 'rgba(0,0,0,.45)', 34); rp._tagS.position.y = 2.45; rp.char.root.add(rp._tagS);
  },
  // ---------- 107 선물 카드 ----------
  giftCard(rp) {
    if (!this.near(rp, 4)) { toast('옆에 가서 건네자'); return; }
    UI.openMenu('선물 + 메시지 카드', `${escHtml(rp.name)}님에게 · 먼저 물건을 고른다`, GIFT_ITEMS.map(k => ({ ic: '', t: BAG_ITEMS[k].n, p: '', d: `가방 ${ME.inv[k] | 0}`, dis: !(ME.inv[k] > 0), disMsg: '가방에 없다', fn: () => setTimeout(() => UI.openMenu('카드 문구', BAG_ITEMS[k].n + ' 포장', CARD_MSG.map((c, i) => ({ ic: '', t: c, p: '', fn: () => { const n0 = ME.inv[k] | 0; GIVE.give(rp, k); if ((ME.inv[k] | 0) < n0) NET.send({ t: 'gcard', to: rp.id, k, c: i }); } }))), 30) })));
  },
  onGcard(m, f) { const rp = G.players.get(f); const c = CARD_MSG[m.c | 0]; if (!rp || !c || !GIFT_ITEMS.includes(m.k) || !NET.rate('gc' + f, 6, 60)) return; announce(`${rp.name}님의 선물`, `${BAG_ITEMS[m.k].n} · "${c}"`); sfx('levelup'); },
  // ---------- 108 커플 ----------
  cpItem(rp) {
    const nm = String(rp.name || '').slice(0, 16);
    if (this.couple && this.couple.n === nm) return { ic: '', t: '커플 헤어지기', p: '', d: '커플 칭호가 사라진다', fn: b => { if (!LIFE2.confirm(b, '정말 헤어질까?')) return true; this.couple = null; HOUSE._hkT = 0; toast('커플을 끝냈다'); saveGame(); } };
    if (this.couple) return null;
    return { ic: '', t: '커플 신청', p: '', d: '서로 동의하면 커플 칭호 · 함께 있으면 스트레스가 풀린다', fn: () => { if (!NET.rate('cp', 2, 60)) { toast('잠시 뒤에'); return; } this._cpTo = rp.id; NET.send({ t: 'cpReq', to: rp.id }); toast('커플 신청을 보냈다'); } };
  },
  onCpReq(m, f) { const rp = G.players.get(f); if (!rp || this.couple || !NET.rate('cq' + f, 2, 60)) return; UI.openMenu('커플 신청', `${escHtml(rp.name)}님이 커플 신청을 했다`, [{ ic: '', t: '수락', p: '', fn: () => { this.couple = { n: String(rp.name).slice(0, 16) }; HOUSE._hkT = 0; NET.send({ t: 'cpOk', to: f }); announce('커플 탄생', `${rp.name}님과 커플이 되었다`); saveGame(); } }, { ic: '', t: '거절', p: '', fn: () => { } }]); },
  onCpOk(m, f) { const rp = G.players.get(f); if (!rp || this.couple || this._cpTo !== f) return; this._cpTo = null; this.couple = { n: String(rp.name).slice(0, 16) }; HOUSE._hkT = 0; announce('커플 탄생', `${rp.name}님과 커플이 되었다`); sfx('levelup'); saveGame(); },
  partner() { if (!this.couple) return null; for (const rp of G.players.values()) if (rp.name === this.couple.n) return rp; return null; },
  // ---------- 109 집들이 파티 ----------
  hparty(b) {
    if (this.hpT > 0) { toast(`파티는 ${Math.ceil(this.hpT / 60)}분 뒤에 다시`); return; } if (!CARD.pay(20000)) { toast('파티 음식값 ₩20,000이 모자라다'); return; }
    this.hpT = 1800; HEALTH.relax(25, '집들이'); REP.add(2, '집들이'); NET.send({ t: 'hparty', b: b.id }); CINE.big('집들이 파티', '근처 사람들 스트레스 -15 · 평판 +2', '#ffd34a', 2600); LIFE2.ev('party'); saveGame();
  },
  onHparty(m, f) { const rp = G.players.get(f); if (!rp || !this.near(rp, 25) || !NET.rate('hp' + f, 2, 120)) return; HEALTH.relax(15, '집들이 파티'); toast(`${rp.name}님 집들이 — 맛있게 먹었다`, 3000); },
  // ---------- 110 차단 ----------
  blockItem(rp) { const n = String(rp.name || '').slice(0, 16); const on = this.block.includes(n); return { ic: '', t: on ? '차단 풀기' : '차단 (채팅·문자·요청 숨김)', p: '', fn: () => { if (on) this.block = this.block.filter(x => x !== n); else { this.block.push(n); this.block = this.block.slice(-30); } toast(on ? `${n} 차단 해제` : `${n} 차단 — 채팅·문자·요청이 안 보인다`); saveGame(); } }; },
  // ---------- 111 사진 앨범 ----------
  album() { try { return JSON.parse(localStorage.getItem('sbc3d_album') || '[]').slice(-12); } catch (e) { return []; } },
  addPhoto() {
    try { const src = renderer.domElement; const c = document.createElement('canvas'); c.width = 192; c.height = Math.round(192 * src.height / Math.max(1, src.width)); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); const L = this.album(); L.push({ u: c.toDataURL('image/jpeg', 0.6), d: `${G.day}일차 ${String(Math.floor(G.time)).padStart(2, '0')}시 · ${placeName(ME.x, ME.z)}` }); localStorage.setItem('sbc3d_album', JSON.stringify(L.slice(-12))); } catch (e) { }
  },
  albumOpen() {
    const L = this.album(); const html = L.length ? `<div class="w3album">${L.map((p, i) => `<figure><img src="${p.u}" alt=""><figcaption>${escHtml(p.d)}</figcaption></figure>`).reverse().join('')}</div>` : '사진 모드(K · 폰 > 사진)로 찍으면 여기에 작게 모인다 (최근 12장 · 이 기기에만)';
    UI.openMenu('사진 앨범', html, L.length ? [{ ic: '', t: '앨범 비우기', p: '', fn: b => { if (!LIFE2.confirm(b, '모두 지울까?')) return true; localStorage.removeItem('sbc3d_album'); } }] : []);
  },
  // ---------- 112 방명록 ----------
  gbOpen() { UI.openMenu('방명록', this.gb.length ? '' : '친구가 내 집 앞에서 남긴 글이 여기에 쌓인다', this.gb.slice().reverse().map(g => ({ ic: '', t: `${g.n}: ${GB_MSG[g.c]}`, p: '', d: g.d, dis: true, disMsg: '내 집 방명록' })).concat(this.gb.length ? [{ ic: '', t: '방명록 비우기', p: '', fn: () => { this.gb = []; saveGame(); } }] : [])); },
  onGb(m, f) { const rp = G.players.get(f); const id = +m.b; if (!rp || !GB_MSG[m.c | 0] || !HOUSE.keys().includes(id) || !NET.rate('gb' + f, 3, 300)) return; this.gb.push({ n: String(rp.name).slice(0, 16), c: m.c | 0, d: LIFE2.today() }); this.gb = this.gb.slice(-20); NOTI.push(`방명록 — ${rp.name}: ${GB_MSG[m.c | 0]}`); toast(`${rp.name}님이 방명록을 남겼다`, 3000); saveGame(); },
  // ---------- 113 사람 찾기 ----------
  peopleOpen() {
    const a = anchorOf(ME); const L = [...G.players.values()].map(rp => { const p = anchorOf(rp); return [rp, Math.hypot(p.x - a.x, p.z - a.z), p]; }).sort((x, y) => x[1] - y[1]);
    const it = L.map(([rp, d, p]) => ({ ic: '', t: `${rp.name || '이웃'}${this.party.has(rp.id) ? ' (파티)' : ''}${this.couple && this.couple.n === rp.name ? ' (커플)' : ''}`, p: '', d: `${placeName(p.x, p.z)} 근처 · ${d < 1000 ? '1km 안' : distTxt(Math.round(d / 500) * 500) + ' 쯤'} · ${(JOB_BY[rp.jb] || {}).name || '무직'}`, fn: () => NAV.mark(Math.round(p.x / 60) * 60, Math.round(p.z / 60) * 60, `${rp.name} 근처`) }));
    if (this.partyIds().length) it.push({ ic: '', t: '공동 이사 의뢰 시작', p: '', d: '파티원 모두 모여 짐 싣고 옮기기 · 각자 ₩3,000 · 5분에 한 번', fn: () => this.pqStart() }, { ic: '', t: '파티 나가기', p: '', fn: () => this.pLeave() });
    if (this.poll) it.push({ ic: '', t: `투표 중: ${this.poll.q}`, p: '', fn: () => setTimeout(() => this.pollOpen(), 30) });
    if (G.isHost || !G.online) it.push({ ic: '', t: '방장 도구 (공지 · 투표)', p: '', fn: () => setTimeout(() => this.hostOpen(), 30) });
    it.push({ ic: '', t: '동호회', p: '', d: this.club ? this.club.n : '없음', fn: () => setTimeout(() => this.clubOpen(), 30) }, { ic: '', t: '방명록', p: '', d: `${this.gb.length}개`, fn: () => setTimeout(() => this.gbOpen(), 30) }, { ic: '', t: '사진 앨범', p: '', d: `${this.album().length}장`, fn: () => setTimeout(() => this.albumOpen(), 30) });
    UI.openMenu('사람 찾기', L.length ? `접속 중 ${L.length}명 · 위치는 대략 (동네 단위)` : '같은 방에 다른 사람이 없다', it);
  },
  // ---------- 115 응원 ----------
  cheerItem(rp) { if (!rp.jb || rp.jb === 'none') return null; return { ic: '', t: '일 응원하기', p: '', d: '상대는 1분 동안 수당 +5% · 나는 스트레스 조금 해소', dis: (this._cheer[rp.id] || 0) > LIFE2.pt || !this.near(rp, 20), disMsg: this.near(rp, 20) ? '방금 응원했다 (3분)' : '가까이(20m)에서 응원하자', fn: () => { this._cheer[rp.id] = LIFE2.pt + 180; NET.send({ t: 'cheer', to: rp.id }); HEALTH.relax(3, '응원'); ME.char.say('힘내요!'); REP.add(0.2, '응원'); } }; },
  onCheer(m, f) { const rp = G.players.get(f); if (!rp || !this.near(rp, 25) || !NET.rate('ch' + f, 1, 170)) return; this.cheerT = LIFE2.pt + 60; rp.char.say('힘내요!'); toast(`${rp.name}님이 응원했다 — 1분 동안 수당 +5%`, 3000); },
  payMul() { let m = 1; if (this.cheerT > LIFE2.pt) m *= 1.05; if (this.partyNear(60)) m *= 1.05; return m; },
  // ---------- 매 프레임 ----------
  interact(cand) {
    if (ME.vehicle || ME.dead || INTERIOR.cur) return;
    // 남의 집 문 앞: 방명록
    for (const rp of G.players.values()) { if (!Array.isArray(rp.keys)) continue; for (const id of rp.keys.slice(0, 6)) { const b = BUILDINGS[id]; if (!b || !b.door) continue; const d = Math.hypot(b.door.x - ME.x, b.door.z - ME.z); if (d < 3) { cand(d + 0.6, { label: `${rp.name}님 집 방명록 남기기`, key: 'E', fn: () => UI.openMenu('방명록 남기기', `${escHtml(rp.name)}님 집 (${escHtml(b.name)})`, GB_MSG.map((c, i) => ({ ic: '', t: c, p: '', fn: () => { if (!NET.rate('me-gb', 3, 120)) { toast('잠시 뒤에'); return; } NET.send({ t: 'gb', to: rp.id, b: id, c: i }); toast('방명록을 남겼다'); } }))) }); return; } } }
  },
  tick(dt) {
    this._t += dt; if (this._t < 1) return; const s = this._t; this._t = 0;
    if (this.hpT > 0 && LIFE2.playing()) this.hpT = Math.max(0, this.hpT - s);
    this.pqTick(s); this.hostTrTick(); this.escTick();
    const pr = this.partner(); if (pr && this.near(pr, 20) && LIFE2.playing()) HEALTH.stress = Math.max(0, HEALTH.stress - 0.05 * s);
    if (G.isHost && this.notice && (this._nt -= s) <= 0) { this._nt = 30; NET.send({ t: 'notice', s: this.notice }); }
    for (const rp of G.players.values()) if (rp._tg && !rp.char.root.children.includes(rp._tagS) && rp._tagS) { rp._tg = null; }
  },
  phone() { return { ic: '', t: '사람 찾기 · 파티 · 동호회', p: 0, d: `접속 ${G.players.size}명${this.party.size ? ` · 파티 ${this.party.size + 1}명` : ''}${this.poll ? ' · 투표 중' : ''}`, fn: () => setTimeout(() => this.peopleOpen(), 30) }; },
  phone2() { return { ic: '', t: '감정 표현 · 빠른 채팅', p: 0, d: 'Y 키', fn: () => setTimeout(() => this.emoOpen(), 30) }; },
});
// ---------- 연결 ----------
{
  const st = document.createElement('style'); st.textContent = `
#w3notice{position:absolute;left:50%;transform:translateX(-50%);top:calc(40px + env(safe-area-inset-top));max-width:70vw;padding:5px 14px;border-radius:12px;background:rgba(40,30,8,.82);border:1px solid rgba(255,211,74,.5);color:#ffe9a8;font:800 12.5px 'Noto Sans KR',sans-serif;pointer-events:none;z-index:6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.w3album{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:6px}.w3album figure{margin:0}.w3album img{width:100%;border-radius:8px;display:block}.w3album figcaption{font-size:10px;opacity:.75;margin-top:2px;line-height:1.25}
body.touch .w3album{grid-template-columns:repeat(2,1fr)}`; document.head.appendChild(st);
  LIFE2.menu(/^내 집$/, items => { const b = INTERIOR.cur && INTERIOR.cur.b; if (!b) return items; return items.concat([{ ic: '', t: '집들이 파티 열기', p: 20000, d: SOCIAL.hpT > 0 ? `${Math.ceil(SOCIAL.hpT / 60)}분 뒤에 다시` : '근처 25m 사람들 스트레스 -15 · 평판 +2 (30분에 한 번)', free: true, dis: SOCIAL.hpT > 0, disMsg: '조금 뒤에', fn: () => SOCIAL.hparty(b) }]); });
  LIFE2.menus.unshift([/./, (it, t) => { LIFE2._title = t; return it; }]);
  // Y 키: 감정 표현
  addEventListener('keydown', e => { if (!G.started || e.repeat || winOpen() || PHOTO.on) return; const t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA') return; if (e.key && e.key.toLowerCase() === 'y') SOCIAL.emoOpen(); });
  // 사람 메뉴(다른 플레이어 E)에 거래 · 선물 카드 · 파티 · 커플 · 응원 · 차단
  LIFE2.menu(/./, (items, title) => { const rp = SOCIAL._rp; if (!rp || !title.includes(rp.name || '\u0000')) return items; return items.concat([
    { ic: '', t: '거래', p: '', d: '물건(5개까지)·돈을 올리고 둘 다 확인하면 교환', fn: () => setTimeout(() => SOCIAL.trOpen(rp), 30) },
    { ic: '', t: '선물 + 메시지 카드', p: '', d: '물건에 카드 문구를 붙여 건넨다', fn: () => setTimeout(() => SOCIAL.giftCard(rp), 30) },
    SOCIAL.party.has(rp.id) ? null : { ic: '', t: '파티 초대', p: '', d: '지도에 서로 표시 · 함께 일하면 +5%', fn: () => SOCIAL.pInvite(rp) },
    SOCIAL.cpItem(rp), SOCIAL.cheerItem(rp), { ic: '', t: '오목 두기', p: '', d: '둘이서 오목 (폰처럼 화면에서)', fn: () => FUN.omokInvite(rp) }, SOCIAL.blockItem(rp)].filter(Boolean)); });
  LIFE2.wrap(UI, 'openPlayer', function (rp) { SOCIAL._rp = rp; }, function () { SOCIAL._rp = null; });
  // 차단: 차단한 사람의 채팅·요청은 화면에 안 띄운다 (방장은 다른 사람에게 중계만 한다)
  const _od = NET.onData; NET.onData = function (m, conn) { try { const fid = (G.isHost && conn && conn.pid && !NET.wsMode) ? conn.pid : m && m.f; if (m && BLOCKABLE.has(m.t) && fid && SOCIAL.blocked(fid)) { if (G.isHost && !NO_RELAY.has(m.t) && m.to !== ME.id) this.relay(m, conn); return; } } catch (e) { } return _od.apply(this, arguments); };
  // 수당: 응원 · 파티
  const _jp = JOBS.pay; JOBS.pay = function (n, why, key) { if (key !== 'raw' && !ADMIN.on) { const m = SOCIAL.payMul(); if (m !== 1) n = n * m; } return _jp.call(this, n, why, key); };
  // 사진: 앨범
  LIFE2.wrap(PHOTO, 'shot', null, () => SOCIAL.addPhoto());
  // 파티원 지도 표시
  Object.assign(BADGE, { pt: ['파', '#ff8a5a'] });
  const _dm = JOBS.drawMini; JOBS.drawMini = function (x, toS, clampS) { const r = _dm.apply(this, arguments); try { for (const id of SOCIAL.partyIds()) { const rp = G.players.get(id); const p = anchorOf(rp); const q = clampS(toS(p.x, p.z)); mapBadge(x, 'pt', q[0], q[1], 12); } } catch (e) { } return r; };
  const _db = JOBS.drawBig; JOBS.drawBig = function (x, P) { const r = _db.apply(this, arguments); try { for (const id of SOCIAL.partyIds()) { const rp = G.players.get(id); const p = anchorOf(rp); const q = P(p.x, p.z); mapBadge(x, 'pt', q[0], q[1], 16); } } catch (e) { } return r; };
  HOST_ONLY.add('notice'); HOST_ONLY.add('poll'); HOST_ONLY.add('pollR');
}
