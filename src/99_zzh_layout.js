// ---------- 화면 배치 정리 (겹침 · 가림 방지) ----------
// 1~4차에서 따로 붙은 위쪽 안내(길안내 한 줄 · 경찰 출동 · 방 공지 · 방송 · 알림 · 소리 자막 · 안내 카드)를
// 위쪽 가운데 한 줄(쌓기)로 모은다. 폰은 기존 #midTop, PC는 #topStack.
// 구역: 왼쪽 위 = 위치·지도·게이지 / 오른쪽 위 = 돈·별·버튼 / 위쪽 가운데 = 안내 쌓기 / 가운데 = 비움(상호작용 버튼만) / 아래 = 조작
const LAYOUT = {
  ids: ['navWp', 'w2line', 'w4eta', 'w3notice', 'questHud', 'jobHud', 'w3tick', 'toasts', 'w4cap', 'w4card'],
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
#topStack>#navWp,#midTop>#navWp{order:1}#topStack>#w2line,#midTop>#w2line{order:2}#topStack>#w4eta,#midTop>#w4eta{order:3}#topStack>#w3notice,#midTop>#w3notice{order:4}
#midTop>#questHud,#midTop>#jobHud{order:5}#topStack>#w3tick,#midTop>#w3tick{order:6}#topStack>#toasts,#midTop>#toasts{order:7;width:100%;align-items:center}
#topStack>#w4cap,#midTop>#w4cap{order:8}#topStack>#w4card,#midTop>#w4card{order:9;pointer-events:auto;width:min(320px,100%)!important}
#topStack>#w3tick:not(.on),#midTop>#w3tick:not(.on),#topStack>#w4card:not(.on),#midTop>#w4card:not(.on){display:none!important}
#topStack>#w2line,#midTop>#w2line,#topStack>#w4eta,#midTop>#w4eta,#topStack>#w3tick,#midTop>#w3tick{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#topStack #toasts .toast:nth-last-child(n+4){display:none}
#midTop>#w4cap div:nth-last-child(n+3){display:none}
body.bigOn #topStack{opacity:.2}
body.cine #topStack{opacity:0;transition:opacity .4s}
#midTop{z-index:6}
/* 폰 가로 · 낮은 화면: 덜 중요한 줄 접기 */
@media (max-height:440px){
 body.touch #midTop{max-height:calc(100vh - 230px);overflow:hidden}
 body.touch #midTop>#w3tick{display:none!important}
 body.touch #midTop #toasts .toast:nth-last-child(n+3){display:none}
 body.touch #midTop>#w4cap div:nth-last-child(n+2){display:none}
 body.touch #midTop>#w4card{font-size:11px;padding:7px 10px}
}
/* 폰 세로: 왼쪽 열(위치·지도·게이지) 옆 오른쪽 열에 안내를 쌓는다. 운전 버튼(내리기·경적) 아래부터 */
@media (orientation:portrait){
 body.touch #midTop{top:calc(max(8px,env(safe-area-inset-top)) + 152px)!important;left:auto!important;right:max(8px,env(safe-area-inset-right))!important;transform:none!important;width:calc(100vw - 148px)!important;max-height:34vh;overflow:hidden;align-items:flex-end}
 body.touch #midTop>#toasts{align-items:flex-end}
 body.touch #midTop #toasts .toast:nth-last-child(n+3){display:none}
 body.touch #midTop>#w3tick{display:none!important}
 body.touch #bigMsg{white-space:normal;width:92vw;font-size:clamp(20px,7vw,34px)!important;line-height:1.15}
 body.touch #w3stat{width:120px}
 body.touch #topL{max-width:calc(100vw - 130px)}
 /* 운전: 좌우 버튼 · 브레이크 · 엑셀이 겹치지 않게 (브레이크는 엑셀 위) · 속도계는 버튼 위로 */
 #driveUI .dl{left:max(10px,env(safe-area-inset-left));bottom:calc(22px + env(safe-area-inset-bottom));width:76px;height:76px}
 #driveUI .dr{left:calc(max(10px,env(safe-area-inset-left)) + 86px);bottom:calc(22px + env(safe-area-inset-bottom));width:76px;height:76px}
 #driveUI .da{right:max(10px,env(safe-area-inset-right));bottom:calc(22px + env(safe-area-inset-bottom));height:124px;width:80px}
 #driveUI .db{right:max(10px,env(safe-area-inset-right));bottom:calc(156px + env(safe-area-inset-bottom));width:80px;height:64px}
 body.touch #speedo{bottom:calc(112px + env(safe-area-inset-bottom))!important}
}
@media (orientation:portrait) and (max-width:340px){
 body.touch #money{font-size:17px}
 body.touch #regionName{font-size:14px}
 body.touch #midTop{width:calc(100vw - 132px)!important}
}
`; document.head.appendChild(st);
  setInterval(() => { try { LAYOUT.tick(); } catch (e) { } }, 400);
  // 알림 한 줄 대기열: 같은 글이 이미 떠 있으면 새로 쌓지 않는다
  const _tq = toast; toast = function (msg) { try { const box = document.getElementById('toasts'); const m = String(msg == null ? '' : msg); if (box) for (const t of box.children) if (t.textContent === m && t.style.opacity !== '0') return; } catch (e) { } return _tq.apply(this, arguments); };
}
if (window.__SBC) Object.assign(window.__SBC, { LAYOUT });
