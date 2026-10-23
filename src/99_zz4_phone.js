// @v 2026102401
// ================= 폰 도우미: 알림 센터 · 즐겨찾기 장소 · 집으로 길안내 · 알람 시계 · 위치 공유 · 친구 목록 =================
// ---------- 알림 센터: 지나간 안내 문구를 모아 둔다 (기기에만 저장 · 최근 50개) ----------
const NOTI = LIFE2.reg({
  key: 'noti', L: [], unread: 0, _dirty: false, _t: 0,
  load() { try { const a = JSON.parse(localStorage.getItem('sbc3d_noti') || '[]'); this.L = Array.isArray(a) ? a.filter(x => Array.isArray(x) && typeof x[1] === 'string').slice(-50) : []; } catch (e) { this.L = []; } this.unread = 0; },
  push(txt, big) {
    txt = String(txt || '').replace(/\s+/g, ' ').trim().slice(0, 120); if (!txt || !LIFE2.ready) return;
    const last = this.L[this.L.length - 1]; if (last && last[1] === txt && Date.now() - last[0] < 3000) return;
    this.L.push([Date.now(), txt, big ? 1 : 0]); if (this.L.length > 50) this.L.splice(0, this.L.length - 50); this.unread = Math.min(99, this.unread + 1); this._dirty = true;
  },
  tick(dt) { this._t += dt; if (this._t < 5 || !this._dirty) return; this._t = 0; this._dirty = false; try { localStorage.setItem('sbc3d_noti', JSON.stringify(this.L)); } catch (e) { } },
  open() {
    this.unread = 0; const hm = ts => { const d = new Date(ts); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    const rows = this.L.slice().reverse().map(x => `<tr><td style="white-space:nowrap;opacity:.7">${hm(x[0])}</td><td${x[2] ? ' style="color:#ffd34a"' : ''}>${escHtml(x[1])}</td></tr>`).join('');
    UI.openMenu('알림 센터', this.L.length ? `최근 알림 ${this.L.length}개 · 이 기기에만 저장 (시각은 기기 시간)<table class="w1tbl">${rows}</table>` : '아직 받은 알림이 없다', this.L.length ? [{ ic: '', t: '알림 모두 지우기', p: '', d: '두 번 누르면 지운다', fn: b => { if (!LIFE2.confirm(b, '한 번 더 누르면 지운다')) return true; this.L = []; this._dirty = true; toast('알림을 지웠다'); } }] : []);
  },
  phone() { return { ic: '', t: '알림 센터', p: 0, d: this.unread ? `안 읽은 알림 ${this.unread}개` : `최근 ${this.L.length}개`, fn: () => setTimeout(() => this.open(), 30) }; },
});
{
  const _t1 = toast; toast = function (msg) { try { NOTI.push(msg); } catch (e) { } return _t1.apply(this, arguments); };
  const _a1 = announce; announce = function (a, b) { try { NOTI.push(String(a ?? '') + (b ? ' — ' + b : ''), 1); } catch (e) { } return _a1.apply(this, arguments); };
}
// ---------- 즐겨찾기 장소 (5곳) · 집으로 길안내 ----------
const inMap = (x, z) => Number.isFinite(x) && Number.isFinite(z) && x > HM.x0 && x < HM.x1 && z > HM.z0 && z < HM.z1;
const FAV = LIFE2.reg({
  key: 'fav', L: [],
  load(v) { this.L = v && Array.isArray(v.L) ? v.L.filter(f => f && inMap(+f.x, +f.z)).slice(0, 5).map(f => ({ n: String(f.n || '장소').slice(0, 20), x: +f.x, z: +f.z })) : []; },
  save() { return { L: this.L }; },
  add() {
    if (this.L.length >= 5) { toast('즐겨찾기는 5곳까지 — 하나를 지우고 다시'); return; }
    const a = anchorOf(ME); const I = INTERIOR.cur; const n = (I && I.b && I.b.name ? I.b.name : placeName(a.x, a.z)).slice(0, 20);
    if (this.L.some(f => Math.hypot(f.x - a.x, f.z - a.z) < 15)) { toast('이미 근처를 즐겨찾기 해 뒀다'); return; }
    this.L.push({ n, x: Math.round(a.x * 10) / 10, z: Math.round(a.z * 10) / 10 }); sfx('ui'); toast(`즐겨찾기에 넣었다 — ${n}`); saveGame();
  },
  open() {
    const it = this.L.map((f, i) => ({ ic: '', t: f.n, p: '', d: `${Math.round(Math.hypot(f.x - anchorOf(ME).x, f.z - anchorOf(ME).z))}m · 눌러서 길안내`, fn: () => NAV.mark(f.x, f.z, f.n) }));
    it.push({ ic: '', t: `지금 있는 곳 즐겨찾기 (${this.L.length}/5)`, p: '', d: placeName(anchorOf(ME).x, anchorOf(ME).z), dis: this.L.length >= 5, disMsg: '5곳이 다 찼다', fn: () => { this.add(); setTimeout(() => this.open(), 30); } });
    if (this.L.length) it.push({ ic: '', t: '즐겨찾기 지우기', p: '', d: '하나를 골라 지운다', fn: () => setTimeout(() => UI.openMenu('어느 곳을 지울까?', '', this.L.map((f, i) => ({ ic: '', t: f.n, p: '', fn: () => { this.L.splice(i, 1); toast(`지웠다 — ${f.n}`); saveGame(); setTimeout(() => this.open(), 30); } }))), 30) });
    UI.openMenu('즐겨찾기 장소', '자주 가는 곳을 5곳까지 저장 · 누르면 지도에 길안내', it);
  },
  homes() {
    const L = [];
    for (const id of HOUSE.keys()) { const b = getBuilding(id); if (b && b.door) L.push({ n: b.name || '내 집', x: b.door.x, z: b.door.z }); }
    for (const p of PLOTS) if (p && p.owner === ME.id && p.state === 'done') L.push({ n: (ME.homePlot === p.id ? '우리 집 (스폰)' : '내가 지은 집'), x: p.x, z: p.z });
    return L;
  },
  goHome() {
    const L = this.homes(); if (!L.length) { toast('아직 집이 없다 — 집을 사거나 땅에 지어 보자'); return; }
    if (L.length === 1) { NAV.mark(L[0].x, L[0].z, L[0].n); return; }
    const a = anchorOf(ME); L.sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z));
    setTimeout(() => UI.openMenu('어느 집으로?', '가까운 순서', L.map(h => ({ ic: '', t: h.n, p: '', d: `${Math.round(Math.hypot(h.x - a.x, h.z - a.z))}m`, fn: () => NAV.mark(h.x, h.z, h.n) }))), 30);
  },
  phone() { const h = this.homes().length; return [{ ic: '', t: '즐겨찾기 장소', p: 0, d: `${this.L.length}/5곳 저장`, fn: () => setTimeout(() => this.open(), 30) }, { ic: '', t: '집으로 길안내', p: 0, d: h ? `내 집 ${h}곳` : '아직 집이 없다', fn: () => this.goHome() }]; },
});
// ---------- 알람 시계 (게임 시간 기준) ----------
const ALARM = LIFE2.reg({
  key: 'alarm', on: false, h: 7, rep: false, _prev: null,
  load(v) { v = v || {}; this.on = !!v.on; this.h = Math.floor(LIFE2.num(v.h, 0, 23, 7)); this.rep = !!v.rep; this._prev = null; },
  save() { return { on: this.on, h: this.h, rep: this.rep }; },
  tick() {
    const t = G.time % 24; const p = this._prev; this._prev = t; if (!this.on || p === null) return;
    const dl = (t - p + 24) % 24, d1 = (this.h - p + 24) % 24; if (dl > 3 || !(d1 > 0 && d1 <= dl)) return; // 방장 시간 맞춤처럼 크게 건너뛴 건 무시
    sfx('levelup'); CINE.big(`알람 ${String(this.h).padStart(2, '0')}:00`, this.rep ? '매일 울린다 · 폰 > 알람 시계에서 끄기' : '알람이 꺼졌다', '#ffd34a', 3000);
    if (ME.sleep && SLEEP.on) SLEEP.wake('early');
    if (!this.rep) this.on = false; if (navigator.vibrate) try { navigator.vibrate([120, 80, 120]); } catch (e) { }
  },
  open() {
    const it = [6, 7, 8, 9, 12, 18, 21, 23].map(h => ({ ic: '', t: `${String(h).padStart(2, '0')}:00`, p: '', d: this.on && this.h === h ? '설정됨' : '', fn: () => { this.h = h; this.on = true; toast(`알람 ${String(h).padStart(2, '0')}:00 (게임 시간)${this.rep ? ' · 매일' : ''}`); saveGame(); } }));
    it.push({ ic: '', t: this.rep ? '반복: 매일' : '반복: 한 번만', p: '', d: '눌러서 바꾸기', stay: true, fn: () => { this.rep = !this.rep; setTimeout(() => this.open(), 20); return true; } });
    if (this.on) it.push({ ic: '', t: '알람 끄기', p: '', fn: () => { this.on = false; toast('알람을 껐다'); } });
    UI.openMenu('알람 시계', `게임 시간 기준 (하루 = 실제 24분) · 지금 ${String(Math.floor(G.time) % 24).padStart(2, '0')}:${String(Math.floor((G.time % 1) * 60)).padStart(2, '0')}<br>${this.on ? `알람 ${String(this.h).padStart(2, '0')}:00 · ${this.rep ? '매일' : '한 번'}` : '알람 꺼짐'} · 자는 중이면 깨운다`, it);
  },
  phone() { return { ic: '', t: '알람 시계', p: 0, d: this.on ? `${String(this.h).padStart(2, '0')}:00 ${this.rep ? '매일' : '한 번'}` : '꺼짐', fn: () => setTimeout(() => this.open(), 30) }; },
});
// ---------- 위치 공유 · 친구 목록 ----------
const LOC = LIFE2.reg({
  key: 'loc', rx: [],
  load() { this.rx = []; },
  send(rp) {
    if (!G.online || !rp) return; if (!NET.rate('locOut', 6, 60)) { toast('위치는 잠시 뒤에 다시 보내자'); return; }
    const a = anchorOf(ME); NET.send({ t: 'locShare', to: rp.id, x: Math.round(a.x), z: Math.round(a.z) }); sfx('ui'); toast(`${rp.name}님에게 내 위치를 보냈다 — ${placeName(a.x, a.z)}`);
  },
  recv(m, f) {
    if (!f || !inMap(+m.x, +m.z) || !NET.rate('loc' + f, 4, 60)) return; const rp = G.players.get(f); if (!rp) return;
    const nm = String(rp.name || '').slice(0, 16); this.rx = this.rx.filter(r => r.f !== f); this.rx.unshift({ f, n: nm, x: +m.x, z: +m.z, ts: Date.now() }); this.rx.length = Math.min(this.rx.length, 8);
    sfx('ui'); toast(`${nm}님이 위치를 보냈다 — ${placeName(+m.x, +m.z)} · 폰 > 위치 공유`, 4000);
  },
  pick(fn, title) {
    const L = [...G.players.values()];
    UI.openMenu(title, G.online ? '' : '온라인 방에서만 쓸 수 있다', L.length ? L.map(rp => ({ ic: '', t: rp.name, p: '', d: placeName(anchorOf(rp).x, anchorOf(rp).z), fn: () => fn(rp) })) : [{ ic: '', t: '접속한 사람이 없다', p: '', dis: true, disMsg: '혼자 있다' }]);
  },
  open() {
    const it = [{ ic: '', t: '내 위치 보내기', p: '', d: '받는 사람을 고른다', dis: !G.online || !G.players.size, disMsg: '같이 접속한 사람이 없다', fn: () => setTimeout(() => this.pick(rp => this.send(rp), '누구에게 위치를 보낼까?'), 30) }];
    for (const r of this.rx) { const min = Math.floor((Date.now() - r.ts) / 60000); it.push({ ic: '', t: `${r.n}님의 위치`, p: '', d: `${placeName(r.x, r.z)} · ${min ? min + '분 전' : '방금'} · 눌러서 길안내`, fn: () => NAV.mark(r.x, r.z, r.n + '님이 보낸 위치') }); }
    UI.openMenu('위치 공유', '친구에게 내 위치를 보내거나, 받은 위치로 길안내', it);
  },
  phone() { return { ic: '', t: '위치 공유', p: 0, d: this.rx.length ? `받은 위치 ${this.rx.length}개` : '친구에게 내 위치 보내기', fn: () => setTimeout(() => this.open(), 30) }; },
});
const FRIENDS = LIFE2.reg({
  key: 'friends', L: [],
  load(v) { this.L = v && Array.isArray(v.L) ? [...new Set(v.L.filter(n => typeof n === 'string' && n.trim()).map(n => n.slice(0, 16)))].slice(0, 30) : []; },
  save() { return { L: this.L }; },
  has(n) { return this.L.includes(String(n || '').slice(0, 16)); },
  online(n) { for (const rp of G.players.values()) if (rp.name === n) return rp; return null; },
  add(rp) { const n = String(rp.name || '').slice(0, 16); if (!n || this.has(n)) return; if (this.L.length >= 30) { toast('친구는 30명까지'); return; } this.L.push(n); sfx('ui'); toast(`${n}님을 친구 목록에 넣었다`); saveGame(); },
  item(rp) { const n = String(rp.name || '').slice(0, 16); return this.has(n) ? null : { ic: '', t: '친구 추가', p: '', d: '친구 목록에 넣고 접속하면 바로 찾기', fn: () => this.add(rp) }; },
  one(n) {
    const rp = this.online(n); const it = [];
    if (rp) {
      it.push({ ic: '', t: '길안내', p: '', d: placeName(anchorOf(rp).x, anchorOf(rp).z), fn: () => { const a = anchorOf(rp); NAV.mark(a.x, a.z, n + '님'); } });
      it.push({ ic: '', t: '문자 보내기', p: '', fn: () => setTimeout(() => SMS.write(rp), 30) });
      it.push({ ic: '', t: '송금', p: '', d: '금액을 골라서', fn: () => setTimeout(() => XFER.menu(rp), 30) });
      it.push({ ic: '', t: '내 위치 보내기', p: '', fn: () => LOC.send(rp) });
    }
    it.push({ ic: '', t: '친구 목록에서 지우기', p: '', d: '두 번 누르면 지운다', fn: b => { if (!LIFE2.confirm(b, '한 번 더 누르면 지운다')) return true; this.L = this.L.filter(x => x !== n); toast(`${n}님을 친구 목록에서 지웠다`); saveGame(); setTimeout(() => this.open(), 30); } });
    UI.openMenu(n, rp ? '지금 같은 방에 접속해 있다' : '지금은 접속해 있지 않다 (같은 이름으로 들어오면 접속으로 보인다)', it);
  },
  open() {
    const L = this.L.map(n => ({ n, rp: this.online(n) })).sort((a, b) => (b.rp ? 1 : 0) - (a.rp ? 1 : 0));
    const it = L.map(({ n, rp }) => ({ ic: '', t: n, p: '', d: rp ? '접속 중 · ' + placeName(anchorOf(rp).x, anchorOf(rp).z) : '접속 안 함', fn: () => setTimeout(() => this.one(n), 30) }));
    const nf = [...G.players.values()].filter(rp => !this.has(rp.name));
    if (nf.length) it.push({ ic: '', t: '접속한 사람을 친구로', p: '', d: `${nf.length}명`, fn: () => setTimeout(() => UI.openMenu('누구를 친구로?', '', nf.map(rp => ({ ic: '', t: rp.name, p: '', fn: () => { this.add(rp); setTimeout(() => this.open(), 30); } }))), 30) });
    UI.openMenu('친구 목록', `친구 ${this.L.length}/30 · 접속 중 ${L.filter(x => x.rp).length}명 · 사람을 누르면 길안내·문자·송금`, it.length ? it : [{ ic: '', t: '아직 친구가 없다', p: '', dis: true, disMsg: '다른 사람을 눌러 친구 추가' }]);
  },
  phone() { const on = this.L.filter(n => this.online(n)).length; return { ic: '', t: '친구 목록', p: 0, d: this.L.length ? `${this.L.length}명 · 접속 ${on}명` : '사람을 눌러 친구 추가', fn: () => setTimeout(() => this.open(), 30) }; },
});
// ---------- 새 앱 아이콘 (선 아이콘 · 기존 목록보다 먼저 맞춘다) ----------
Object.assign(APP_ICON_PATH, {
  bag: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2', ledger: 'M5 3h14v18H5zM9 7h6M9 11h6M9 15h3', goal: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12l3 3 5-6',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0', pin: 'M12 21s-7-6-7-12a7 7 0 0 1 14 0c0 6-7 12-7 12zM12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  alarm: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l3 2M3 6l3-3M21 6l-3-3', share: 'M12 21s-6-5-6-10a6 6 0 0 1 12 0c0 5-6 10-6 10zM12 11h.01M17 4l3-2M19 8h3',
  friends: 'M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM1 20a7 7 0 0 1 14 0M16 11a3 3 0 1 0 0-6M17 14a6 6 0 0 1 6 6',
});
APP_ICONS.unshift([/^가방/, 'bag', 35], [/^금융/, 'bank', 150], [/가계부/, 'ledger', 100], [/오늘의 목표|시민 레벨/, 'goal', 135], [/알림 센터/, 'bell', 45], [/즐겨찾기/, 'pin', 0], [/집으로/, 'home', 25], [/알람/, 'alarm', 15], [/위치 공유/, 'share', 175], [/친구 목록/, 'friends', 280]);
if (window.__SBC) Object.assign(window.__SBC, { LIFE2, NEEDS, BAG, GIVE, BANK2, LEDGER, XFER, LOTTO, GOALS, NOTI, FAV, ALARM, LOC, FRIENDS, CARD, QUEST, FOOD, INTERIOR, NAV, HOUSE, SLEEP, CINE, CREDIT, PLOTS });
// ---------- 12. 생활 욕구 난이도 (설정 탭) ----------
LIFE2.reg({
  key: 'needsOpt',
  phone() {
    const K = [[0, '끔'], [0.5, '느긋하게'], [1, '보통'], [1.5, '빡빡하게']]; const cur = NEEDS.k();
    return { ic: '', t: '생활 욕구 난이도', p: 0, d: (K.find(x => x[0] === cur) || K[2])[1] + ' · 배고픔·목마름·피로가 줄어드는 빠르기', fn: () => setTimeout(() => UI.openMenu('생활 욕구 난이도', '배고픔·목마름·피로가 줄어드는 빠르기 · 이 기기에만 저장', K.map(([v, n]) => ({ ic: '', t: n, p: '', d: v === cur ? '지금 설정' : v === 0 ? '욕구 게이지를 숨기고 효과도 없앤다' : `보통의 ${v}배 빠르기`, fn: () => { G.opt.needsK = v; COMFORT.save(); toast(`생활 욕구 — ${n}`); } }))), 30) };
  },
});
