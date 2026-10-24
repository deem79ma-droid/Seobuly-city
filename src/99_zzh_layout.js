// ---------- 화면 배치 정리 (겹침 · 가림 방지) ----------
// 1~4차에서 따로 붙은 위쪽 안내(길안내 한 줄 · 경찰 출동 · 방 공지 · 방송 · 알림 · 소리 자막 · 안내 카드)를
// 위쪽 가운데 한 줄(쌓기)로 모은다. 폰은 기존 #midTop, PC는 #topStack.
// 구역: 왼쪽 위 = 위치·지도·게이지 / 오른쪽 위 = 돈·별·버튼 / 위쪽 가운데 = 안내 쌓기 / 가운데 = 비움(상호작용 버튼만) / 아래 = 조작
const LAYOUT = {
  ids: ['jailHud', 'navWp', 'w2line', 'w4eta', 'w3notice', 'questHud', 'jobHud', 'w3tick', 'toasts', 'w4cap', 'w4card'],
  stack() {
    if (IS_TOUCH) return document.getElementById('midTop');
    let s = document.getElementById('topStack'); if (!s) { s = document.createElement('div'); s.id = 'topStack'; document.body.appendChild(s); } return s;
  },
  tick() {
    if (!G.started) return; const S = this.stack(); if (!S) return;
    for (const id of this.ids) { if (!IS_TOUCH && (id === 'questHud' || id === 'jobHud')) continue; const el = document.getElementById(id); if (el && el.parentNode !== S) S.appendChild(el); }
    document.body.classList.toggle('lyPortrait', innerHeight > innerWidth);
  },
};
{
  const st = document.createElement('style'); st.textContent = `
#topStack{position:fixed;left:50%;transform:translateX(-50%);top:calc(max(8px,env(safe-area-inset-top)) + 40px);width:min(560px,56vw);display:flex;flex-direction:column;align-items:center;gap:5px;pointer-events:none;z-index:12}
#topStack>*,#midTop>*{position:static!important;transform:none!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;margin:0!important;max-width:100%!important;box-sizing:border-box}
#topStack>#jailHud,#midTop>#jailHud{order:0;font-size:13px!important;padding:6px 12px!important}
#topStack>#navWp,#midTop>#navWp{order:1}#topStack>#w2line,#midTop>#w2line{order:2}#topStack>#w4eta,#midTop>#w4eta{order:3}#topStack>#w3notice,#midTop>#w3notice{order:4}
#midTop>#questHud,#midTop>#jobHud{order:5}#topStack>#w3tick,#midTop>#w3tick{order:6}#topStack>#toasts,#midTop>#toasts{order:7;width:100%;align-items:center}
#topStack>#w4cap,#midTop>#w4cap{order:8}#topStack>#w4card,#midTop>#w4card{order:9;pointer-events:auto;width:min(320px,100%)!important}
#topStack>#w3tick:not(.on),#midTop>#w3tick:not(.on),#topStack>#w4card:not(.on),#midTop>#w4card:not(.on){display:none!important}
#topStack>#w2line,#midTop>#w2line,#topStack>#w4eta,#midTop>#w4eta,#topStack>#w3tick,#midTop>#w3tick{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#topStack #toasts .toast:nth-last-child(n+4){display:none}
#midTop>#w4cap div:nth-last-child(n+3){display:none}
body.bigOn #topStack{opacity:.2}
body.cine #topStack{opacity:0;transition:opacity .4s}
/* 폰 홈: 낮은 화면에서 앱 칸이 눌려서 아이콘·글자가 겹치던 문제 → 칸 높이는 내용만큼, 넘치면 스크롤 */
#menuBox[data-phone]:not([data-phone=""]) .items{grid-auto-rows:max-content}
#menuBox[data-phone]:not([data-phone=""]) .item .ic{flex-shrink:0}
/* 손가락으로 누르기 쉬운 크기 (닫기 44px) */
body.touch #menu .xbtn{width:44px;height:44px;font-size:18px}
body.touch .phdock .phx,body.touch .phdock button{min-width:44px;min-height:44px}
body.touch #w4card button{min-height:40px;padding:6px 18px}
body.touch #touch #weapon{min-height:40px}
body.touch #driveUI .dout{height:44px}
body.touch #driveUI .dhorn{top:calc(max(8px,env(safe-area-inset-top)) + 106px);height:42px}
body.touch.w4lefty #tRun{right:auto!important;left:276px!important}
@media (orientation:portrait){body.touch.w4lefty #tRun{right:auto!important;left:24px!important}}
#midTop{z-index:6}
/* 폰 가로 · 낮은 화면: 덜 중요한 줄 접기 */
@media (max-height:440px){
 body.touch #midTop{max-height:calc(100vh - 230px);overflow:hidden}
 body.touch #midTop>#w3tick{display:none!important}
 body.touch #midTop #toasts .toast:nth-last-child(n+3){display:none}
 body.touch #midTop>#w4cap div:nth-last-child(n+2){display:none}
 body.touch #midTop>#w4card{font-size:11px;line-height:1.4;padding:6px 10px}
 body.touch #joy::after{bottom:14px;width:96px;height:96px}
 /* 상호작용 안내: 달리기·조준 버튼과 겹치지 않게 아래 가운데(무기 표시 위)로, 길면 두 줄 */
 body.touch #touch #prompt{top:auto!important;bottom:calc(54px + env(safe-area-inset-bottom))!important;max-width:max(200px,calc(100vw - 520px));white-space:normal;line-height:1.25;font-size:13px}
 body.touch #midTop>#w4card button{margin-top:3px;min-height:38px;padding:4px 18px}
 /* 안내 카드가 떠 있는 동안은 알림·자막을 접고 카드가 잘리지 않게 */
 body.touch #midTop:has(>#w4card.on){max-height:calc(100vh - 215px)}
 body.touch #midTop>#w4card.on{max-height:calc(100vh - 225px);overflow:auto}
 body.touch #midTop:has(>#w4card.on)>#questHud,body.touch #midTop:has(>#w4card.on)>#jobHud,body.touch #midTop:has(>#w4card.on)>#w4eta,body.touch #midTop:has(>#w4card.on)>#w2line{display:none!important}
 body.touch #midTop:has(>#w4card.on)>#toasts,body.touch #midTop:has(>#w4card.on)>#w4cap{display:none!important}
}
/* 폰 세로: 왼쪽 열(위치·지도·게이지) 옆 오른쪽 열에 안내를 쌓는다. 운전 버튼(내리기·경적) 아래부터 */
@media (orientation:portrait){
 body.touch #midTop{top:calc(max(8px,env(safe-area-inset-top)) + 160px)!important;left:auto!important;right:max(8px,env(safe-area-inset-right))!important;transform:none!important;width:calc(100vw - 148px)!important;max-height:min(34vh,calc(100vh - 430px));overflow:hidden;align-items:flex-end}
 body.touch #touch #weapon{left:max(12px,env(safe-area-inset-left))!important;right:auto!important;transform:none!important;bottom:calc(42vh + 10px)!important}
 body.touch #midTop>#toasts{align-items:flex-end}
 body.touch #midTop #toasts .toast:nth-last-child(n+3){display:none}
 body.touch #midTop>#w3tick{display:none!important}
 body.touch #bigMsg{white-space:normal;width:92vw;font-size:clamp(20px,7vw,34px)!important;line-height:1.15}
 body.touch #w3stat{width:120px}
 body.touch #topL{max-width:calc(100vw - 130px)}
 /* 걷기 버튼: 조이스틱 자리(왼쪽 아래)와 겹치지 않게 오른쪽으로 모은다 */
 body.touch:not(.w4lefty) #tFire{right:max(12px,env(safe-area-inset-right))!important;bottom:calc(112px + env(safe-area-inset-bottom))!important}
 body.touch.w4lefty #tFire{left:max(12px,env(safe-area-inset-left))!important;right:auto!important;bottom:calc(112px + env(safe-area-inset-bottom))!important}
 body.touch:not(.w4lefty) #tJump{right:max(16px,env(safe-area-inset-right))!important;bottom:calc(36px + env(safe-area-inset-bottom))!important}
 body.touch.w4lefty #tJump{left:max(16px,env(safe-area-inset-left))!important;right:auto!important;bottom:calc(36px + env(safe-area-inset-bottom))!important}
 body.touch:not(.w4lefty) #tAim{right:104px!important;bottom:calc(128px + env(safe-area-inset-bottom))!important}
 body.touch.w4lefty #tAim{left:104px!important;right:auto!important;bottom:calc(128px + env(safe-area-inset-bottom))!important}
 body.touch:not(.w4lefty) #tUse{right:92px!important;bottom:calc(40px + env(safe-area-inset-bottom))!important}
 body.touch.w4lefty #tUse{left:92px!important;right:auto!important;bottom:calc(40px + env(safe-area-inset-bottom))!important}
 body.touch:not(.w4lefty) #tCar{right:104px!important;bottom:calc(204px + env(safe-area-inset-bottom))!important}
 body.touch.w4lefty #tCar{left:104px!important;right:auto!important;bottom:calc(204px + env(safe-area-inset-bottom))!important}
 /* 운전: 좌우 버튼 · 브레이크 · 엑셀이 겹치지 않게 (브레이크는 엑셀 위) · 속도계는 버튼 위로 */
 #driveUI .dl{left:max(10px,env(safe-area-inset-left));bottom:calc(22px + env(safe-area-inset-bottom));width:76px;height:76px}
 #driveUI .dr{left:calc(max(10px,env(safe-area-inset-left)) + 86px);bottom:calc(22px + env(safe-area-inset-bottom));width:76px;height:76px}
 #driveUI .da{right:max(10px,env(safe-area-inset-right));bottom:calc(22px + env(safe-area-inset-bottom));height:124px;width:80px}
 #driveUI .db{right:max(10px,env(safe-area-inset-right));bottom:calc(156px + env(safe-area-inset-bottom));width:80px;height:64px}
 body.touch #speedo{bottom:calc(112px + env(safe-area-inset-bottom))!important}
}
@media (orientation:portrait) and (max-width:480px){
 body.touch #touch #prompt{left:max(8px,env(safe-area-inset-left))!important;transform:none!important;max-width:calc(100vw - 160px);white-space:normal;line-height:1.25;font-size:12.5px}
}
@media (orientation:portrait) and (max-width:340px){
 body.touch #money{font-size:17px}
 body.touch #regionName{font-size:14px}
 body.touch #midTop{width:calc(100vw - 146px)!important}
 body.touch #topL{max-width:108px}
 body.touch #roomInfo{display:none}
 body.touch.driving #topR{right:calc(max(10px,env(safe-area-inset-right)) + 90px)}
}
`; document.head.appendChild(st);
  setInterval(() => { try { LAYOUT.tick(); } catch (e) { } }, 400);
  // 알림 한 줄 대기열: 같은 글이 이미 떠 있으면 새로 쌓지 않는다
  const _tq = toast; toast = function (msg) { try { const box = document.getElementById('toasts'); const m = String(msg == null ? '' : msg); if (box) for (const t of box.children) if (t.textContent === m && t.style.opacity !== '0') return; } catch (e) { } return _tq.apply(this, arguments); };
}

// 메뉴 설명 줄(d)은 글자로만 넣기 때문에 1~4차의 게이지·굵은 글씨·줄바꿈이 '<span class=...>' 그대로 보이던 문제.
// 정해진 모양(게이지 · 색 견본 · 굵게 · 줄바꿈)만 골라서 안전하게 다시 그린다. 나머지는 그대로 글자.
const SAFE_D = {
  re: /<span class="w1bar"><i style="width:(\d{1,3})%;background:([#a-zA-Z0-9(),.% ]{1,80})"><\/i><\/span>|<span style="display:inline-block;width:14px;height:14px;border-radius:4px;vertical-align:middle;background:(#[0-9a-fA-F]{3,8})"><\/span>|<b>([^<>]{0,80})<\/b>|<br\s*\/?>/g,
  fix(el) {
    const s = el.textContent; if (!s || s.indexOf('<') < 0) return; const f = document.createDocumentFragment(); let last = 0, m; this.re.lastIndex = 0;
    while ((m = this.re.exec(s))) {
      if (m.index > last) f.appendChild(document.createTextNode(s.slice(last, m.index)));
      if (m[1] !== undefined) { const sp = document.createElement('span'); sp.className = 'w1bar'; const i = document.createElement('i'); i.style.width = Math.min(100, +m[1]) + '%'; i.style.background = m[2]; sp.appendChild(i); f.appendChild(sp); }
      else if (m[3] !== undefined) { const sp = document.createElement('span'); sp.style.cssText = 'display:inline-block;width:14px;height:14px;border-radius:4px;vertical-align:middle'; sp.style.background = m[3]; f.appendChild(sp); }
      else if (m[4] !== undefined) { const b = document.createElement('b'); b.textContent = m[4]; f.appendChild(b); }
      else f.appendChild(document.createElement('br'));
      last = this.re.lastIndex;
    }
    if (!last) return; if (last < s.length) f.appendChild(document.createTextNode(s.slice(last))); el.textContent = ''; el.appendChild(f);
  },
  all() { for (const el of document.querySelectorAll('#menuBox .item .d')) this.fix(el); },
};
{ const _om = UI.openMenu; UI.openMenu = function () { const r = _om.apply(this, arguments); try { SAFE_D.all(); } catch (e) { } return r; }; }
// ---------- 지도 열기 · 조이스틱 자리 ----------
// 1) 미니맵을 누르면(또는 미니맵 아래 '지도' 단추) 큰 지도가 열린다. 큰 지도 캔버스는 화면 모양(세로·가로)에 맞춰 크기를 다시 잡는다
// 2) 조이스틱 터치 영역은 왼쪽 위 정보(위치·미니맵·게이지) 아래에서 시작한다 — 가로 화면에서는 게이지를 미니맵 오른쪽으로 옮겨 자리를 확보
const MAPUI = {
  fit() {
    const cv = document.getElementById('bigmapC'); if (!cv) return; const port = innerHeight > innerWidth;
    const cw = Math.round(innerWidth * (port ? 0.96 : 0.8)), ch = Math.round(innerHeight * (port ? 0.72 : 0.92));
    const k = Math.max(1.25, Math.min(devicePixelRatio || 1, 2) * 0.8), W = Math.min(2400, Math.round(cw * k)), H = Math.min(2400, Math.round(ch * k));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
  },
  init() {
    if (this._ok) return; const mini = document.getElementById('mini'); if (!mini) return; this._ok = true;
    const open = e => { if (e) { e.preventDefault(); e.stopPropagation(); } if (!G.started || UI.mapOpen) return; try { sfx('ui'); } catch (_) { } UI.openMap(); };
    mini.style.pointerEvents = 'auto'; mini.style.cursor = 'pointer'; mini.title = '큰 지도 열기 (M)'; mini.addEventListener('click', open);
    const b = document.createElement('button'); b.id = 'mapBtn'; b.type = 'button'; b.textContent = '지도'; b.setAttribute('aria-label', '큰 지도 열기'); b.addEventListener('click', open);
    mini.insertAdjacentElement('afterend', b);
    const o = UI.openMap; UI.openMap = function () { try { MAPUI.fit(); } catch (_) { } return o.apply(this, arguments); };
    addEventListener('resize', () => { if (UI.mapOpen) { MAPUI.fit(); try { UI.drawBigMap(); } catch (_) { } } });
    // 닫기: 단추 · 바깥 어두운 곳 누르기 · Esc
    const box = document.getElementById('bigmap'); box.addEventListener('click', e => { if (e.target === box) UI.closeMap(); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && UI.mapOpen) { e.stopPropagation(); UI.closeMap(); } }, true);
  },
  joy() {
    if (!IS_TOUCH || !G.started) return; const joy = document.getElementById('joy'); if (!joy) return;
    let bot = 0; const W = innerWidth; for (const id of ['topL', 'bars', 'needBars', 'w3stat', 'mapBtn']) { const e = document.getElementById(id); if (!e || !e.offsetParent) continue; const r = e.getBoundingClientRect(); if (r.width && r.left < W * 0.5) bot = Math.max(bot, r.bottom); }
    const top = Math.round(bot + 12); if (joy._top !== top) { joy._top = top; joy.style.top = top + 'px'; joy.style.height = 'auto'; joy.style.bottom = '0px'; }
  },
};
{
  const st = document.createElement('style'); st.textContent = `
#mapBtn{pointer-events:auto;align-self:stretch;margin:-2px 0 2px;padding:3px 0;border:0;border-radius:9px;background:rgba(10,16,28,.72);color:#e8ecf6;font:800 12px 'Noto Sans KR',sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.35)}
#mapBtn::before{content:'';display:inline-block;width:10px;height:10px;margin-right:5px;vertical-align:-1px;border:2px solid #9fd0ff;border-radius:2px}
body.touch #mapBtn{min-height:30px;font-size:12px}
#bars{pointer-events:auto}
#bigmapC{width:auto;height:auto}
#bigmap .x{right:max(16px,env(safe-area-inset-right));top:max(12px,env(safe-area-inset-top))}
/* 가로 화면(폰): 미니맵은 왼쪽, 게이지·지도 단추는 미니맵 오른쪽 → 왼쪽 열이 짧아져 조이스틱 자리가 생긴다 */
@media (orientation:landscape){
 body.touch #bars{display:grid!important;grid-template-columns:auto auto;column-gap:8px;row-gap:5px;align-items:center;align-content:start}
 body.touch #bars>#mini{grid-column:1;grid-row:1 / span 8}
 body.touch #bars>*:not(#mini){grid-column:2}
 body.touch #bars>#mapBtn{margin:0;width:84px}
}
body.touch #joy{left:env(safe-area-inset-left,0px)}
`; document.head.appendChild(st);
  setInterval(() => { try { MAPUI.init(); MAPUI.joy(); } catch (e) { } }, 400);
}
if (window.__SBC) Object.assign(window.__SBC, { LAYOUT, SAFE_D, MAPUI });
