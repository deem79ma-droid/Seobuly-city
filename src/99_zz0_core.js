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
