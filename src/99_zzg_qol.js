// ================= 4차 Q. 품질 · 편의 · 접근성 (187~200) =================
// 187 PC 키 바꾸기 · 188 왼손 모드 · 189 글자 크기 · 190 색약 모드 · 191 소리 자막 · 192 성능 자동 조절 · 193 드로우콜(99_zzc_perf.js)
// 194 로딩 팁 · 195 첫 접속 안내 카드 · 196 저장 상태 · 197 오류 신고 복사 · 198 랭킹 업적 수 서버 검사(worker) · 199 저장 백업 3개 · 200 뒤로가기로 메뉴 닫기
const KEY_ACTS = [['e', '상호작용'], ['f', '차 타기·내리기'], ['m', '지도'], ['g', '춤'], ['k', '사진 모드'], ['j', '경찰 신고'], ['h', '경적'], ['y', '감정 표현']];
const LOAD_TIPS = ['폰(P)에서 꾸미기 · 치안 · 내 기록 앱이 새로 생겼다', '미용실에서 머리 모양과 색을 바꿀 수 있다', '경찰서 앞에서 자수하면 형량이 30% 줄어든다', '도감은 물고기를 낚거나 동물을 가까이서 보면 채워진다', '현금은 죽으면 일부 잃는다 — 카드에 넣어 두자', '감정 표현은 Y 키 · 사람을 누르면 거래·파티·오목', '설정 > 접근성에서 글자 크기·왼손 모드·키를 바꿀 수 있다', '이달의 목표는 달마다 바뀐다', '거래는 양쪽이 확인한 뒤 방장이 한 번에 교환한다', '저사양 폰이면 그래픽을 낮음으로 두자 — 먼 차는 자동으로 숨는다'];
const QOL = {
  o: { keys: {}, lefty: false, fs: 0, cb: false, cap: true, autoQ: true },
  errs: [], saveT: 0, saveOk: true, saveErr: '', _fail: 0,
  load() { try { const v = JSON.parse(localStorage.getItem('sbc3d_qol') || '{}'); if (v && typeof v === 'object') { const k = {}; for (const [a] of KEY_ACTS) if (typeof (v.keys || {})[a] === 'string' && /^[a-z]$/.test(v.keys[a])) k[a] = v.keys[a]; this.o = { keys: k, lefty: !!v.lefty, fs: clamp(v.fs | 0, 0, 2), cb: !!v.cb, cap: v.cap !== false, autoQ: v.autoQ !== false }; } } catch (e) { } this.buildMap(); this.applyCss(); },
  store() { try { localStorage.setItem('sbc3d_qol', JSON.stringify(this.o)); } catch (e) { } },
  // ---------- 187 키 바꾸기 ----------
  buildMap() { const P = {}; for (const [a] of KEY_ACTS) { const x = this.o.keys[a]; if (x && x !== a) { P[x] = a; if (!(a in P)) P[a] = x; } } this.P = P; },
  keyMenu() {
    const it = KEY_ACTS.map(([a, n]) => ({ ic: '', t: `${n}: ${(this.o.keys[a] || a).toUpperCase()}`, p: '', d: '누른 뒤 바꿀 키를 누르기 (영문자만 · W A S D 제외)', fn: () => { this._cap = a; toast(`${n} — 새 키를 누르세요`, 3000); } }));
    it.push({ ic: '', t: '키 설정 처음대로', p: '', fn: () => { this.o.keys = {}; this.store(); this.buildMap(); toast('키를 처음대로 돌렸다'); setTimeout(() => this.keyMenu(), 30); } });
    UI.openMenu('키 바꾸기 (PC)', '바꾼 키끼리는 서로 자리를 바꾼다 · 채팅 입력 중엔 바뀌지 않는다', it);
  },
  onKey(e) {
    if (!e.isTrusted) return; const t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA') return; const k = typeof keyOf === 'function' ? keyOf(e) : (e.key || '').toLowerCase();
    if (this._cap && e.type === 'keydown') { const a = this._cap; e.preventDefault(); e.stopImmediatePropagation(); if (k === 'escape') { this._cap = null; return; } if (!/^[a-z]$/.test(k) || 'wasd'.includes(k)) { toast('영문자만 (W A S D 제외)'); return; } const used = Object.entries(this.o.keys).find(([b, x]) => x === k && b !== a); if (used) { toast('이미 다른 동작에 쓴 키다'); return; } this._cap = null; if (k === a) delete this.o.keys[a]; else this.o.keys[a] = k; this.store(); this.buildMap(); toast(`${KEY_ACTS.find(x => x[0] === a)[1]} → ${k.toUpperCase()}`); if (UI.menuOpen) setTimeout(() => this.keyMenu(), 30); return; }
    const to = this.P && this.P[k]; if (!to) return; e.preventDefault(); e.stopImmediatePropagation();
    dispatchEvent(new KeyboardEvent(e.type, { key: to, code: 'Key' + to.toUpperCase(), repeat: e.repeat, bubbles: true, cancelable: true }));
  },
  // ---------- 188 왼손 모드 ----------
  lefty(on) {
    const T = document.getElementById('touch'); if (!T) return; if (!!this._lf === on) return; this._lf = on;
    T.querySelectorAll('.tb').forEach(b => { if (/^(tPhone|tMore)$/.test(b.id)) return; const s = b.style; const l = s.left, r = s.right; s.left = r || ''; s.right = l || ''; });
    document.body.classList.toggle('w4lefty', on);
  },
  // ---------- 189 · 190 화면 ----------
  applyCss() {
    document.body.classList.toggle('w4fs1', this.o.fs === 1); document.body.classList.toggle('w4fs2', this.o.fs === 2); document.body.classList.toggle('w4cb', this.o.cb);
    if (UI.touchBtns || document.querySelector('#touch .tb')) this.lefty(this.o.lefty);
  },
  // ---------- 191 소리 자막 ----------
  CAP: { pistol: '총소리', smg: '총소리', shotgun: '총소리', rifle: '총소리', sniper: '총소리', explode: '폭발음', horn: '경적', siren: '사이렌', roar: '맹수 울음', bark: '개 짖는 소리', missile: '미사일 소리' },
  caption(type, x, z) {
    if (!this.o.cap || !G.started || x === undefined || z === undefined) return; const n = this.CAP[type]; if (!n) return; const dx = x - camera.position.x, dz = z - camera.position.z, d = Math.hypot(dx, dz); if (d < 4 || d > 160) return;
    const now = performance.now(); this._ct = this._ct || {}; if (now - (this._ct[type] || 0) < 3000) return; this._ct[type] = now;
    const f = new THREE.Vector3(); camera.getWorldDirection(f); const a = Math.atan2(f.x * dz - f.z * dx, f.x * dx + f.z * dz); const dirs = ['앞', '오른쪽 앞', '오른쪽', '오른쪽 뒤', '뒤', '왼쪽 뒤', '왼쪽', '왼쪽 앞']; const i = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
    let el = document.getElementById('w4cap'); if (!el) { el = document.createElement('div'); el.id = 'w4cap'; document.body.appendChild(el); } const line = document.createElement('div'); line.textContent = `[${n}] ${dirs[(8 - i) % 8]} ${Math.round(d)}m`; el.appendChild(line); while (el.children.length > 3) el.firstChild.remove(); setTimeout(() => line.remove(), 2600);
  },
  // ---------- 192 성능 자동 조절 ----------
  _fr: 0, _fw: 0, _low: 0, _done: false,
  fpsLoop() { this._fr++; requestAnimationFrame(() => this.fpsLoop()); },
  fpsCheck() {
    const n = this._fr; this._fr = 0; if (!this.o.autoQ || this._done || !G.started || document.hidden || !LIFE2.playing() || G.quality <= 0) { this._low = 0; return; }
    const fps = n / 10; if (fps < 22) this._low++; else this._low = 0;
    if (this._low >= 2) { this._done = true; this._low = 0; G.quality = Math.max(0, G.quality - 1); try { localStorage.setItem('sbc3d_q', G.quality); } catch (e) { } try { applyQualityLive(); } catch (e) { } toast(`화면이 버벅여서 그래픽을 ${['낮음', '보통', '높음', '최고'][G.quality]}으로 낮췄다 (설정 > 접근성에서 끄기)`, 5000); }
  },
  // ---------- 194 로딩 팁 · 195 첫 접속 안내 ----------
  tips() { const L = document.getElementById('loading'); if (!L || document.getElementById('w4tip')) return; const t = document.createElement('div'); t.id = 'w4tip'; L.appendChild(t); let i = Math.floor(Math.random() * LOAD_TIPS.length); const show = () => { t.textContent = '팁 · ' + LOAD_TIPS[i++ % LOAD_TIPS.length]; }; show(); this._tipI = setInterval(() => { if (L.classList.contains('hidden')) return; show(); }, 3500); },
  intro() {
    let seen = ''; try { seen = localStorage.getItem('sbc3d_w4seen') || ''; } catch (e) { } if (seen) return; try { localStorage.setItem('sbc3d_w4seen', '1'); } catch (e) { }
    if (typeof QUEST !== 'undefined' && typeof QUEST.tut === 'number') return; // 처음 시작한 사람은 튜토리얼이 먼저 (안내 카드 겹침 방지)
    REC.card('새로 생긴 것 (4차)', ['<b style="display:inline;color:#7fd8ff;font-size:12px">꾸미기</b> 미용실 · 코디 3벌 · 폰 케이스 · 번호판 · 반려동물 이름', '<b style="display:inline;color:#7fd8ff;font-size:12px">치안</b> 수배 게시판 · 자수 · 사회봉사 · 가석방 · 경비원 직업', '<b style="display:inline;color:#7fd8ff;font-size:12px">기록</b> 도감 · 탐험률 · 이달의 목표 · 하루 요약', '<b style="display:inline;color:#7fd8ff;font-size:12px">설정</b> 글자 크기 · 왼손 모드 · 색약 · 소리 자막 · 키 바꾸기'], 16000);
  },
  // ---------- 196 저장 상태 · 199 백업 ----------
  saveTxt() { if (!this.saveT) return '아직 저장 안 함'; const s = Math.round((Date.now() - this.saveT) / 1000); return `${this.saveOk ? '마지막 저장' : '저장 실패'} ${s < 60 ? s + '초' : Math.floor(s / 60) + '분'} 전${this.saveOk ? '' : ' · ' + this.saveErr}`; },
  saveFail(why) { this.saveOk = false; this.saveErr = why; this.saveT = Date.now(); if (Date.now() - this._fail > 120000) { this._fail = Date.now(); toast(`저장이 안 됐다 — ${why}`, 5000); } },
  backup() {
    if (typeof ACCT !== 'undefined' && ACCT.on) return; try { const cur = localStorage.getItem('sbc3d_save'); if (!cur) return; const L = this.baks(); if (L[0] && Date.now() - L[0].t < 600000) return; L.unshift({ t: Date.now(), d: G.day, s: cur }); localStorage.setItem('sbc3d_baks', JSON.stringify(L.slice(0, 3))); } catch (e) { }
  },
  baks() { try { const L = JSON.parse(localStorage.getItem('sbc3d_baks') || '[]'); return Array.isArray(L) ? L.filter(b => b && typeof b.s === 'string') : []; } catch (e) { return []; } },
  bakMenu() {
    if (typeof ACCT !== 'undefined' && ACCT.on) { UI.openMenu('저장 백업', '로그인 계정은 서버에 저장되어 기기 백업을 쓰지 않는다', []); return; }
    const L = this.baks(); UI.openMenu('저장 백업 (이 기기)', '10분마다 자동으로 3개까지 · 되돌리면 그 시점으로 다시 시작한다', L.length ? L.map((b, i) => ({ ic: '', t: `백업 ${i + 1} · ${new Date(b.t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`, p: '', d: `${b.d | 0}일차 · 두 번 누르면 이 백업으로 되돌리고 다시 시작`, fn: btn => { if (!LIFE2.confirm(btn, '한 번 더 누르면 되돌리고 다시 시작')) return true; this._restoring = true; try { localStorage.setItem('sbc3d_save', b.s); } catch (e) { } location.reload(); } })) : [{ ic: '', t: '백업 없음', p: '', d: '10분쯤 놀면 생긴다', dis: true, disMsg: '없음' }]);
  },
  // ---------- 197 오류 신고 ----------
  errText() { const v = (document.querySelector('meta[name=sbc-ver]') || {}).content || ''; return [`서불리 시티 오류 보고 ${new Date().toISOString()}`, `버전 ${v} · 품질 ${G.quality} · ${navigator.userAgent}`, `위치 ${Math.round(ME.x)},${Math.round(ME.z)} · ${G.online ? (G.isHost ? '방장' : '참가자') : '혼자'} · 그리기 ${PERF._last.calls}`, ...this.errs.slice(-10)].join('\n'); },
  errMenu() {
    const txt = this.errText(); UI.openMenu('오류 신고', `오류 ${this.errs.length}건 기록 · 아래 글을 복사해서 보내 주세요 (자동으로 보내지 않는다)`, [{ ic: '', t: '복사하기', p: '', fn: () => { try { navigator.clipboard.writeText(txt).then(() => toast('복사했다'), () => toast('복사가 안 되면 글을 길게 눌러 복사')); } catch (e) { toast('복사가 안 되면 글을 길게 눌러 복사'); } return true; } }], { extra: `<textarea readonly style="width:100%;height:140px;margin-top:8px;background:rgba(0,0,0,.35);color:#cfd6e6;border:1px solid rgba(255,255,255,.15);border-radius:8px;font:11px monospace">${escHtml(txt)}</textarea>` });
  },
  // ---------- 설정 앱 ----------
  open() {
    const o = this.o, re = () => { this.store(); this.applyCss(); setTimeout(() => this.open(), 30); };
    UI.openMenu('접근성 · 편의 설정', `저장 상태: <b>${this.saveTxt()}</b>`, [
      { ic: '', t: `글자 크기 · ${['보통', '크게', '아주 크게'][o.fs]}`, p: '', fn: () => { o.fs = (o.fs + 1) % 3; re(); } },
      { ic: '', t: `왼손 모드 ${o.lefty ? '켜짐' : '꺼짐'}`, p: '', d: '폰: 조이스틱과 버튼 좌우 바꾸기', fn: () => { o.lefty = !o.lefty; re(); } },
      { ic: '', t: `색약 모드 ${o.cb ? '켜짐' : '꺼짐'}`, p: '', d: '게이지·지도 색 대비를 바꾼다 (빨강·초록 구분)', fn: () => { o.cb = !o.cb; re(); } },
      { ic: '', t: `소리 자막 ${o.cap ? '켜짐' : '꺼짐'}`, p: '', d: '총소리·경적·사이렌이 어느 쪽에서 났는지 글자로', fn: () => { o.cap = !o.cap; re(); } },
      { ic: '', t: `성능 자동 조절 ${o.autoQ ? '켜짐' : '꺼짐'}`, p: '', d: '계속 버벅이면 그래픽을 한 단계 낮춘다', fn: () => { o.autoQ = !o.autoQ; re(); } },
      { ic: '', t: '키 바꾸기 (PC)', p: '', d: KEY_ACTS.filter(([a]) => o.keys[a]).map(([a, n]) => `${n} ${o.keys[a].toUpperCase()}`).join(' · ') || '기본 키', fn: () => setTimeout(() => this.keyMenu(), 30) },
      { ic: '', t: '저장 백업 되돌리기', p: '', d: '이 기기에 자동 백업 3개', fn: () => setTimeout(() => this.bakMenu(), 30) },
      { ic: '', t: '오류 신고 (복사)', p: '', d: `기록된 오류 ${this.errs.length}건`, fn: () => setTimeout(() => this.errMenu(), 30) },
    ]);
  },
};
QOL.load();
{
  addEventListener('keydown', e => QOL.onKey(e), true); addEventListener('keyup', e => QOL.onKey(e), true);
  const _s = sfx; sfx = function (type, x, z) { const r = _s.apply(this, arguments); try { QOL.caption(String(type), x, z); } catch (e) { } return r; };
  requestAnimationFrame(() => QOL.fpsLoop()); setInterval(() => QOL.fpsCheck(), 10000);
  QOL.tips();
  // 저장 상태: 기기 저장 실패 · 계정 저장 결과
  const _si = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { try { const r = _si.call(this, k, v); if (k === 'sbc3d_save') { QOL.saveOk = true; QOL.saveT = Date.now(); } return r; } catch (e) { if (k === 'sbc3d_save') QOL.saveFail('기기 저장 공간이 꽉 찼다'); throw e; } };
  if (typeof ACCT !== 'undefined') { const _c = ACCT.call; ACCT.call = function (o) { const p = _c.apply(this, arguments); if (o && o.op === 'save' && p && p.then) p.then(r => { if (r && r.ok) { QOL.saveOk = true; QOL.saveT = Date.now(); } else if (r && r.err && r.err !== 'slow') QOL.saveFail(r.err === 'busy' ? '다른 기기에서 플레이 중' : r.err === 'tok' ? '로그인 만료' : '서버 응답 오류'); }, () => QOL.saveFail('인터넷 연결')); return p; }; }
  const _sg = saveGame; saveGame = function () { if (QOL._restoring) return; return _sg.apply(this, arguments); };
  setInterval(() => { if (G.started && !ADMIN.on) QOL.backup(); }, 60000);
  // 오류 모으기 (보내지 않는다 · 복사만)
  addEventListener('error', e => { QOL.errs.push(`${new Date().toTimeString().slice(0, 8)} ${String(e.message || e.error || '').slice(0, 200)} @${String(e.filename || '').split('/').pop()}:${e.lineno || 0}`); if (QOL.errs.length > 30) QOL.errs.shift(); });
  addEventListener('unhandledrejection', e => { QOL.errs.push(`${new Date().toTimeString().slice(0, 8)} 처리 안 된 오류 ${String(e.reason && (e.reason.message || e.reason) || '').slice(0, 200)}`); if (QOL.errs.length > 30) QOL.errs.shift(); });
  { const _ce = console.error; console.error = function () { try { QOL.errs.push(`${new Date().toTimeString().slice(0, 8)} ${[...arguments].map(a => String(a && a.message || a)).join(' ').slice(0, 200)}`); if (QOL.errs.length > 30) QOL.errs.shift(); } catch (e) { } return _ce.apply(this, arguments); }; }
  // 200 뒤로가기: 메뉴가 열려 있으면 메뉴만 닫는다
  const _om = UI.openMenu; UI.openMenu = function () { try { if (!(history.state && history.state.sbcMenu)) history.pushState({ sbcMenu: 1 }, ''); } catch (e) { } return _om.apply(this, arguments); };
  const _omap = UI.openMap; UI.openMap = function () { try { if (!(history.state && history.state.sbcMenu)) history.pushState({ sbcMenu: 1 }, ''); } catch (e) { } return _omap.apply(this, arguments); };
  addEventListener('popstate', () => { if (UI.menuOpen) UI.closeMenu(); else if (UI.mapOpen) UI.closeMap(); else if (typeof SHARE !== 'undefined' && SHARE.isOpen && SHARE.isOpen()) SHARE.hide(); });
  LIFE2.reg({ key: 'qol', phone() { return { ic: '', t: '접근성 · 편의 설정', p: 0, d: QOL.saveTxt(), fn: () => setTimeout(() => QOL.open(), 30) }; }, tick() { if (!this._i) { this._i = 1; QOL.applyCss(); setTimeout(() => QOL.intro(), 6000); } } });
  const st = document.createElement('style'); st.textContent = `#w4tip{max-width:min(520px,86vw);text-align:center;font:600 13px 'Noto Sans KR',sans-serif;color:#9fb0c8;min-height:20px}
#w4cap{position:fixed;left:50%;bottom:150px;transform:translateX(-50%);z-index:6;display:flex;flex-direction:column;align-items:center;gap:3px;pointer-events:none}#w4cap div{padding:2px 10px;border-radius:8px;background:rgba(0,0,0,.62);font:800 12px 'Noto Sans KR',sans-serif;color:#fff;white-space:nowrap}
body.w4fs1 #menuBox,body.w4fs1 #toasts,body.w4fs1 #chat,body.w4fs1 #bigMsg,body.w4fs1 #w4card{zoom:1.12}body.w4fs2 #menuBox,body.w4fs2 #toasts,body.w4fs2 #chat,body.w4fs2 #bigMsg,body.w4fs2 #w4card{zoom:1.25}
body.w4lefty #joy{left:auto;right:8px}body.w4lefty #look{right:auto;left:0}
body.w4cb #needBars,body.w4cb #w3stat,body.w4cb #mini,body.w4cb #bigmap,body.w4cb .hbar,body.w4cb #bars,body.w4cb .w1bar{filter:url(#w4cbF)}`; document.head.appendChild(st);
  const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); sv.setAttribute('width', '0'); sv.setAttribute('height', '0'); sv.style.position = 'absolute';
  sv.innerHTML = '<filter id="w4cbF" color-interpolation-filters="linearRGB"><feColorMatrix type="matrix" values="0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0"/><feComponentTransfer><feFuncB type="linear" slope="1.25"/></feComponentTransfer></filter>'; document.body.appendChild(sv);
}
APP_ICONS.unshift([/^꾸미기/, 'star', 320], [/^치안/, 'shield', 215], [/^내 기록/, 'chart', 45], [/^접근성/, 'sliders', 230]);
if (window.__SBC) { Object.assign(window.__SBC, { STYLE, LAW4, REC, QOL, PERF, ACH, QUEST, SEASON_CLOTH, ANIMALS, CITY }); Object.defineProperty(window.__SBC, 'SEASON', { get: () => SEASON, configurable: true }); }
// 방장 탭이 백그라운드여도(화면 갱신 멈춤) 거래 시간 초과 처리는 돌아가게
setInterval(() => { try { SOCIAL.hostTrTick(); } catch (e) { } }, 3000);
