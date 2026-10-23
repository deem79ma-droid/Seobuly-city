// @v 2026102401
// ================= 생활 기반 1차 (기능 1~50) — 공통 틀 =================
// 1차 기능들(욕구 · 금융 · 하루 목표 · 폰 편의)은 모두 LIFE2에 등록한다.
//   - 저장: saveGame()이 LIFE2.save()를 펼쳐 넣는다 → 세이브의 w1 칸 하나에 모듈별로 들어간다
//   - 불러오기: loadWorld()에서 LIFE2.load(sv) → 옛 세이브(w1 없음)는 모듈마다 기본값으로 시작
//   - 매 프레임: frame()에서 LIFE2.tick(dt)
//   - 상호작용(E) 후보: findInteract()에서 LIFE2.interact(cand)
//   - 휴대폰 앱: openPhoneNow()에서 LIFE2.phoneItems()
//   - 사건 알림(먹기·일하기·걷기 …): LIFE2.ev(이름, 값) → 목표·통계가 받아서 센다
const LIFE2 = {
  mods: [], ready: false,
  reg(m) { this.mods.push(m); return m; },
  save() { const o = {}; for (const m of this.mods) if (m.save) { try { o[m.key] = m.save(); } catch (e) { console.warn('w1 save', m.key, e); } } return { w1: o }; },
  load(sv) {
    const o = sv && sv.w1 && typeof sv.w1 === 'object' && !Array.isArray(sv.w1) ? sv.w1 : {};
    for (const m of this.mods) if (m.load) { try { const v = o[m.key]; m.load(v && typeof v === 'object' ? v : null, sv); } catch (e) { console.warn('w1 load', m.key, e); } }
    this.ready = true;
  },
  _err: {},
  tick(dt) {
    if (!G.started || !this.ready) return;
    if (this.playing()) this.pt += dt;
    for (const m of this.mods) if (m.tick) { try { m.tick(dt); } catch (e) { if (!this._err[m.key]) { this._err[m.key] = 1; console.error('w1 tick ' + m.key, e); } } }
  },
  interact(cand) { if (!this.ready) return; for (const m of this.mods) if (m.interact) { try { m.interact(cand); } catch (e) { console.warn(e); } } },
  phoneItems() { const L = []; if (!this.ready) return L; for (const m of this.mods) if (m.phone) { try { const r = m.phone(); if (Array.isArray(r)) L.push(...r); else if (r) L.push(r); } catch (e) { console.warn(e); } } return L; },
  ev(name, v) { if (!this.ready || ADMIN.on) return; for (const m of this.mods) if (m.on) { try { m.on(name, v); } catch (e) { console.warn(e); } } },
  // 실제로 플레이 중인가 (메뉴·지도·컷신·자리 비움이면 아니다)
  playing() { return typeof LIFE !== 'undefined' && LIFE.playing ? LIFE.playing() : !winOpen(); },
  // 오늘 날짜 (기기 시계 · 사용자 지역 시간) 'YYYY-MM-DD'
  today(off = 0) { const d = new Date(Date.now() + off * 86400000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); },
  // 이번 주 키 (월요일 날짜)
  week() { const d = new Date(); const k = (d.getDay() + 6) % 7; return this.today(-k); },
  num(v, a, b, def = 0) { v = +v; return Number.isFinite(v) ? clamp(v, a, b) : def; },
  // 메뉴 설명 줄: 막대 그래프 한 줄
  bar(v, col) { return `<span class="w1bar"><i style="width:${clamp(v, 0, 100).toFixed(0)}%;background:${col}"></i></span>`; },
  // 두 번 누르면 실행되는 확인(큰돈이 아닌 중요한 동작: 해지·교체 등)
  confirm(b, msg) { if (b && b.dataset.w1cf !== '1') { b.dataset.w1cf = '1'; b.classList.add('confirm'); const d = b.querySelector('.d') || b.querySelector('.t'); if (d) { d._o = d._o || d.textContent; d.textContent = msg || '한 번 더 누르면 실행'; } setTimeout(() => { if (!b.isConnected) return; b.dataset.w1cf = ''; b.classList.remove('confirm'); if (d && d._o) d.textContent = d._o; }, 2600); return false; } return true; },
};
// ---------- 공통 스타일 (PR #6 화면 스타일과 같은 계열) ----------
(() => {
  const st = document.createElement('style'); st.id = 'w1Css';
  st.textContent = `
.w1bar{display:inline-block;vertical-align:middle;width:90px;height:7px;border-radius:5px;background:rgba(255,255,255,.12);overflow:hidden;margin:0 6px}
.w1bar i{display:block;height:100%}
#needBars{display:flex;gap:5px;width:170px}
#needBars .nb{flex:1;display:flex;align-items:center;gap:3px;font:800 10px 'Noto Sans KR',sans-serif;color:#e8ecf6;text-shadow:0 1px 2px #000}
#needBars .nb b{font-weight:800;min-width:11px}
#needBars .nb span{flex:1;height:6px;border-radius:4px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.12);overflow:hidden}
#needBars .nb span i{display:block;height:100%;transition:width .4s,background .4s}
#needBars .nb.low b{color:#ffb03a}#needBars .nb.crit b{color:#ff5a5a;animation:w1blink 1s infinite}
@keyframes w1blink{50%{opacity:.35}}
body.touch #needBars{width:96px;gap:3px}body.touch #needBars .nb{font-size:9px}
@media (max-height:380px){body.touch #needBars{width:84px}}
#w1vig{position:fixed;inset:0;pointer-events:none;z-index:4;opacity:0;transition:opacity 1.2s;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 45%,rgba(4,6,14,.85) 100%)}
.w1cal{display:grid;grid-template-columns:repeat(7,1fr);gap:5px;margin:8px 0}
.w1cal div{border-radius:9px;padding:5px 2px;text-align:center;font-size:11px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);line-height:1.35}
.w1cal div.on{background:linear-gradient(180deg,rgba(255,211,74,.22),rgba(255,211,74,.08));border-color:rgba(255,211,74,.45)}
.w1cal div.today{outline:2px solid #7fd8ff}
.w1cal div b{display:block;font-size:12px}
.w1tick{display:flex;gap:8px;justify-content:center;margin:12px 0}
.w1tick button{width:72px;height:72px;border-radius:14px;border:1px solid rgba(255,255,255,.18);background:linear-gradient(160deg,#c9ccd6,#8a8f9e);color:#111;font:900 15px 'Noto Sans KR',sans-serif;cursor:pointer}
.w1tick button.open{background:linear-gradient(160deg,#20263a,#141827);color:#ffd34a}
.w1tbl{width:100%;border-collapse:collapse;font-size:12px;margin-top:6px}
.w1tbl td{padding:4px 6px;border-bottom:1px solid rgba(255,255,255,.07)}
.w1tbl td:last-child{text-align:right;white-space:nowrap}
.w1tbl .pos{color:#7dff9a}.w1tbl .neg{color:#ff9a8a}
`;
  document.head.appendChild(st);
})();
// ================= 2차 공통 도구 =================
// 메뉴 끼워 넣기: 기존 가게·병원·정비소 메뉴에 항목을 더하거나 가격을 바꾼다 (제목으로 찾는다)
LIFE2.menus = [];
LIFE2.menu = (re, fn) => { LIFE2.menus.push([re, fn]); };
{
  const _om = UI.openMenu; UI.openMenu = function (title, desc, items, opts) {
    if (Array.isArray(items) && LIFE2.ready) for (const [re, fn] of LIFE2.menus) if (re.test(String(title || ''))) { try { const r = fn(items, String(title || ''), desc); if (Array.isArray(r)) items = r; } catch (e) { console.warn('w2 menu', e); } }
    return _om.call(this, title, desc, items, opts);
  };
}
// 함수 감싸기: before가 false를 돌려주면 원래 함수를 부르지 않는다 · after(결과, 인자, before 값)
LIFE2.wrap = (obj, name, before, after) => {
  const o = obj && obj[name]; if (typeof o !== 'function') return;
  obj[name] = function () { let pre; if (before) { try { pre = before.apply(this, arguments); } catch (e) { console.warn('w2 wrap', name, e); } if (pre === false) return; } const r = o.apply(this, arguments); if (after) { try { after.call(this, r, arguments, pre); } catch (e) { console.warn('w2 wrap', name, e); } } return r; };
};
// 가까운 건물 (장르) · 가까운 시설 (종류)
LIFE2.nearB = (test, x = anchorOf(ME).x, z = anchorOf(ME).z, max = 1e9) => { let best = null, bd = max; for (const b of BUILDINGS) { if (!b || !b.door || !test(b)) continue; const d = Math.hypot(b.door.x - x, b.door.z - z); if (d < bd) { bd = d; best = b; } } return best; };
LIFE2.nearF = (type, x = anchorOf(ME).x, z = anchorOf(ME).z) => { let best = null, bd = 1e9; for (const f of FACILITIES) { if (f.type !== type) continue; const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; best = f; } } return best; };
LIFE2.inB = test => { const I = INTERIOR.cur; return I && I.b && test(I.b) ? I.b : null; };
// 플레이 시간(초) — 실제로 플레이한 시간만 센다
LIFE2.pt = 0;
// 객관식 시험: Q = [[질문, [보기…], 정답 번호]] · n문제 중 pass개 이상 맞히면 ok()
LIFE2.quiz = (title, Q, n, pass, ok, fail) => {
  const L = Q.slice().sort(() => Math.random() - 0.5).slice(0, n); let i = 0, right = 0;
  const ask = () => {
    if (i >= L.length) { setTimeout(() => { if (right >= pass) ok(right); else fail(right); }, 30); return; }
    const [q, opts, a] = L[i];
    const ord = opts.map((o, k) => k).sort(() => Math.random() - 0.5); // 보기 순서를 섞는다
    setTimeout(() => UI.openMenu(`${title} · ${i + 1}/${L.length}`, escHtml(q), ord.map(k => ({ ic: '', t: opts[k], p: '', fn: () => { if (k === a) { right++; sfx('ui'); } else sfx('error'); i++; ask(); } }))), 40);
  };
  ask();
};
// 버튼 순서 맞히기 (요리 · 정비 미니게임)
LIFE2.order = (title, desc, seq, choices, done) => {
  const sh = choices.slice().sort(() => Math.random() - 0.5); let k = 0, bad = 0, fin = false;
  UI.openMenu(title, desc, [], { extra: `<div class="w2btns">${sh.map((c, i) => `<button type="button" data-i="${i}">${escHtml(c)}</button>`).join('')}</div><div class="desc" id="w2ores" style="text-align:center;min-height:20px"></div>`, after: box => {
    const r = box.querySelector('#w2ores');
    const end = ok => { if (fin) return; fin = true; setTimeout(() => { UI.closeMenu(); done(ok, bad); }, ok ? 450 : 700); };
    box.querySelectorAll('.w2btns button').forEach(b => { b.onclick = () => { if (fin || b.classList.contains('ok')) return; const c = sh[+b.dataset.i]; if (c === seq[k]) { b.classList.add('ok'); k++; sfx('ui'); if (r) r.textContent = `${k}/${seq.length}`; if (k >= seq.length) end(true); } else { bad++; b.classList.add('ng'); setTimeout(() => b.classList.remove('ng'), 300); sfx('error'); if (bad >= 2) { if (r) r.textContent = '순서가 틀렸다 — 실패'; end(false); } } }; });
    UI._onClose = () => { if (!fin) { fin = true; done(false, bad); } };
  } });
};
{
  const st = document.createElement('style'); st.id = 'w2Css';
  st.textContent = `
.w2btns{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}
.w2btns button{min-height:48px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:linear-gradient(160deg,#2a3150,#1a1f33);color:#e8ecf6;font:800 13px 'Noto Sans KR',sans-serif;cursor:pointer;padding:6px}
.w2btns button.ok{background:linear-gradient(160deg,#2e7a4a,#1d5434);border-color:#7fd88a;color:#fff}
.w2btns button.ng{background:linear-gradient(160deg,#8a2a2a,#5a1a1a)}
#w2line{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(150px + env(safe-area-inset-bottom));padding:6px 14px;border-radius:12px;background:rgba(12,16,28,.78);border:1px solid rgba(255,255,255,.12);color:#e8ecf6;font:800 13px 'Noto Sans KR',sans-serif;pointer-events:none;display:none;white-space:nowrap;z-index:6;box-shadow:0 6px 18px rgba(0,0,0,.35)}
#w2line b{color:#ffd34a}
body.touch #w2line{bottom:auto;top:calc(56px + env(safe-area-inset-top));font-size:12px}
#w2ride{position:fixed;inset:0;pointer-events:none;z-index:7;display:none;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(6,10,20,.25),rgba(6,10,20,.75))}
#w2ride div{padding:14px 22px;border-radius:16px;background:rgba(12,16,28,.85);border:1px solid rgba(255,255,255,.14);color:#fff;font:800 15px 'Noto Sans KR',sans-serif;text-align:center}
#w2ride small{display:block;opacity:.75;font-weight:600;margin-top:4px}
#w2ride i{display:block;height:6px;border-radius:4px;background:rgba(255,255,255,.12);margin-top:10px;overflow:hidden}#w2ride i b{display:block;height:100%;background:linear-gradient(90deg,#4a9aff,#9ad0ff)}
`;
  document.head.appendChild(st);
}
// 화면 아래 안내 한 줄 (내비 · 버스 노선 · 졸음 경고) — 여러 모듈이 나눠 쓴다
LIFE2.line = (txt) => { let el = document.getElementById('w2line'); if (!el) { el = document.createElement('div'); el.id = 'w2line'; document.body.appendChild(el); } if (!txt) { if (el.style.display !== 'none') el.style.display = 'none'; return; } if (el._t !== txt) { el._t = txt; el.innerHTML = txt; } if (el.style.display !== 'block') el.style.display = 'block'; };
