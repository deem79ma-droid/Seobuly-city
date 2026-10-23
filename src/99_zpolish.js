// @v 2026102301
// ================= 화면 다듬기 (싼티 제거) · 모바일 배치 정리 · 활동 시간 =================
// 1) 패널·토스트·메뉴·버튼을 같은 스타일로 맞추고, 메뉴 열고 닫을 때 부드럽게
// 2) 모바일(가로): 버튼·정보창이 서로 겹치지 않게 자리 정리
//    왼쪽 위 = 지역 정보 + 미니맵 · 가운데 위 = 나침반 · 튜토리얼 · 알림 · 오른쪽 위 = 돈 + 폰/⋯
//    왼쪽 아래 = 조이스틱(넓은 영역) / 운전 핸들 · 가운데 아래 = 무기 / 속도계 · 오른쪽 아래 = 행동 버튼
// 3) 상호작용 안내(노란 알약)를 손가락으로 눌러도 된다 · 무기 표시를 눌러 무기 바꾸기
// 4) G.lastInput: 마지막으로 조작한 시각 (자리 비움 판정 → 청구서·질병 시간 멈춤)
(() => {
  const st = document.createElement('style'); st.id = 'polishCss';
  st.textContent = `
:root{--panel:linear-gradient(180deg,rgba(26,30,46,.82),rgba(11,13,22,.82));--line:rgba(255,255,255,.11)}
.panel{border-radius:14px;box-shadow:0 6px 22px rgba(0,0,0,.30),inset 0 1px 0 rgba(255,255,255,.06)}
#hud,#menu,#bigmap,#share,#touch,#driveUI{font-family:'Noto Sans KR',system-ui,sans-serif;word-break:keep-all}
#regionName,#wName,#menu h2{letter-spacing:.2px}
.toast{font-size:13.5px;font-weight:600;line-height:1.45;padding:7px 14px;border-radius:12px;border-left:3px solid var(--acc);max-width:min(560px,86vw);animation:ptin .22s cubic-bezier(.2,.9,.3,1.1)}
@keyframes ptin{from{opacity:0;transform:translateY(-6px) scale(.98)}to{opacity:1;transform:none}}
#menu:not(.hidden){animation:pfade .16s ease-out}#menu:not(.hidden) .box{animation:ppop .2s cubic-bezier(.2,.9,.3,1.15)}
@keyframes pfade{from{opacity:0}to{opacity:1}}@keyframes ppop{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}
#bigmap:not(.hidden){animation:pfade .18s ease-out}
#menu .box{border-radius:18px;box-shadow:0 24px 70px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.06)}
#menu .desc{line-height:1.55}
.item{transition:transform .08s,border-color .15s,background .15s;background:linear-gradient(180deg,#181d31,#131726)}
.item:active{transform:scale(.97)}.item:hover{background:linear-gradient(180deg,#1c2238,#151a2c)}
.item .t{line-height:1.3}.item .d{line-height:1.4}
.item.confirm{border-color:#ffd34a!important;background:linear-gradient(180deg,#3a3013,#241d0c)!important}.item.confirm .p{color:#ffd34a!important}
.item.shake{animation:pshk .3s}@keyframes pshk{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
#prompt{border-radius:999px;padding:7px 16px 7px 7px;font-size:14.5px;display:flex;align-items:center;gap:2px;transition:opacity .15s}
#prompt kbd{display:inline-flex;align-items:center;justify-content:center;min-width:28px;height:26px;padding:0 8px;border-radius:999px;font-weight:900;font-size:13px;box-shadow:0 2px 0 #b8901a}
#money{border-radius:12px}
#cardBal,#inv{border-radius:10px}
#bigMsg{transition:opacity .4s,transform .4s}
body.ccardOn #bigMsg{opacity:0!important}
#cine .ccard{max-width:92vw}
.cine-big{text-shadow:0 3px 18px rgba(0,0,0,.65),0 0 2px rgba(0,0,0,.5)!important}
#cine .ccard.cine-big{padding:10px 34px 12px;background:radial-gradient(ellipse at center,rgba(8,12,20,.5),rgba(8,12,20,0) 72%)}
body.touch #cine .ccard{top:40%}
body.touch .cine-big{font-size:clamp(24px,5vw,40px)}
body.touch .cine-big small{font-size:13px}
body.ccardOn #questHud,body.ccardOn #jobHud,body.ccardOn .dtip{opacity:.12;transition:opacity .25s}
#questHud,#jobHud{transition:opacity .25s}
.cine-big{font-family:'Black Han Sans','Noto Sans KR',sans-serif;font-weight:400;letter-spacing:.5px}
.cine-big small{font-family:'Noto Sans KR',sans-serif;font-size:15px;font-weight:700;max-width:min(640px,86vw);margin:8px auto 0;white-space:normal;line-height:1.45}
#menuBox[data-phone]:not([data-phone=""]) .item .ic{box-shadow:0 4px 10px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.25);transition:transform .1s}
#menuBox[data-phone]:not([data-phone=""]) .item .ic.svg svg{width:56%;height:56%;fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 1px 1px rgba(0,0,0,.3))}
.tb{background:rgba(14,18,30,.5);border:2px solid rgba(255,255,255,.22);box-shadow:0 4px 14px rgba(0,0,0,.25);font-weight:800;transition:transform .06s,background .12s}
.tb:active,.tb.on{transform:scale(.94)}
.tb.big{background:radial-gradient(circle at 50% 35%,rgba(255,110,110,.55),rgba(200,40,50,.45));border-color:rgba(255,200,200,.45)}
.tb small{font-weight:700;font-size:10px;color:#e8ecf6}
#joyBase{border:2px solid rgba(255,255,255,.28);background:radial-gradient(circle,rgba(255,255,255,.04),rgba(255,255,255,.10));width:116px;height:116px}
#joyKnob{background:radial-gradient(circle at 40% 35%,rgba(255,255,255,.6),rgba(220,226,240,.35));box-shadow:0 4px 12px rgba(0,0,0,.35);width:52px;height:52px}
#driveUI button{background:rgba(14,18,30,.5);border:2px solid rgba(255,255,255,.3);box-shadow:0 4px 14px rgba(0,0,0,.25)}
#driveUI button:active{transform:scale(.95)}
/* ---------- 모바일 배치 ---------- */
#midTop{position:absolute;left:50%;transform:translateX(-50%);top:calc(max(8px,env(safe-area-inset-top)) + 38px);transition:opacity .25s;width:min(460px,48vw);display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none}
#midTop #navWp{position:static;transform:none;order:-1}
body.bigOn #midTop{opacity:.15}
body.touch #bigMsg{font-size:clamp(24px,5vw,40px)}
#midTop #toasts{position:static;transform:none;width:100%;gap:4px}
#midTop .toast{font-size:12px;padding:5px 11px;max-width:100%}
#midTop #toasts .toast:nth-last-child(n+4){display:none}
#midTop #questHud,#midTop #jobHud{text-align:center!important;max-width:100%!important;font-size:11px!important;padding:4px 10px!important;border-radius:10px;background:linear-gradient(180deg,rgba(30,26,8,.78),rgba(14,12,6,.78))}
#midTop #questHud div div{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden}
body.touch #topL{padding:6px 10px;min-width:0;max-width:min(220px,34vw)}
body.touch #myName,body.touch #regionSub{display:none}
body.touch #regionName{font-size:16px}body.touch #zoneName,body.touch #clock{font-size:11px}
body.touch #bars{bottom:auto!important;top:96px}
body.touch #mini{width:96px!important;height:96px!important;border-width:2px}
body.touch .hbar{width:96px!important;height:7px}
body.touch #topR{right:calc(max(10px,env(safe-area-inset-right)) + 104px);top:max(8px,env(safe-area-inset-top));gap:4px}
body.touch #money{font-size:20px;padding:3px 10px}
body.touch #cardBal,body.touch #inv{display:none}
body.touch #stars{font-size:17px}
body.touch #tPhone{left:auto!important;right:calc(max(10px,env(safe-area-inset-right)) + 50px)!important;top:max(8px,env(safe-area-inset-top))!important;width:46px;height:46px;font-size:14px}
body.touch #tMore{left:auto!important;right:max(10px,env(safe-area-inset-right))!important;top:max(8px,env(safe-area-inset-top))!important;width:44px;height:44px}
body.touch #tRun{left:auto!important;right:276px!important;bottom:120px!important}
body.touch #joy{left:0;bottom:0;width:42vw;height:58vh}
body.touch #joy::after{content:'';position:absolute;left:max(22px,env(safe-area-inset-left));bottom:28px;width:104px;height:104px;border-radius:50%;border:2px dashed rgba(255,255,255,.16);pointer-events:none}
body.touch #joy:has(#joyBase[style*="block"])::after{display:none}
body.touch #touch #prompt{position:absolute;left:50%;top:60%;bottom:auto;transform:translateX(-50%);pointer-events:auto;z-index:2;font-size:14px}
body.touch #touch #weapon{position:absolute;left:50%;right:auto;top:auto;bottom:max(8px,env(safe-area-inset-bottom));transform:translateX(-50%);padding:4px 14px;min-width:0;text-align:center;pointer-events:auto;border-radius:999px;display:flex;gap:8px;align-items:center}
body.touch #touch #weapon #wName{font-size:14px}body.touch #touch #weapon #wAmmo{font-size:12px}
body.touch #speedo{left:50%!important;right:auto!important;bottom:max(6px,env(safe-area-inset-bottom))!important;transform:translateX(-50%);text-align:center!important;font-size:30px;line-height:1}
body.touch #speedo small{font-size:10.5px;max-width:44vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:2px auto 0}
body.touch #chat{left:calc(max(12px,env(safe-area-inset-left)) + 112px)!important;top:46%!important;bottom:auto;width:min(280px,30vw)}
#driveUI .dph{right:calc(max(10px,env(safe-area-inset-right)) + 50px);top:max(8px,env(safe-area-inset-top));width:46px;height:46px;border-radius:50%}
#driveUI .dmap{right:max(10px,env(safe-area-inset-right));top:max(8px,env(safe-area-inset-top));width:44px;height:44px;border-radius:50%}
#driveUI .dout{right:max(10px,env(safe-area-inset-right));top:calc(max(8px,env(safe-area-inset-top)) + 56px);width:76px;height:40px}
#driveUI .dhorn{right:max(10px,env(safe-area-inset-right));top:calc(max(8px,env(safe-area-inset-top)) + 102px);width:76px;height:36px}
#driveUI .da{height:132px}
#driveUI .dl,#driveUI .dr{width:80px;height:80px;border-radius:50%;font-size:24px}#driveUI .dr{left:108px}
body.touch.driving #topR{right:calc(max(10px,env(safe-area-inset-right)) + 104px)}
@media (orientation:portrait){
 #midTop{top:calc(max(8px,env(safe-area-inset-top)) + 124px);left:auto;right:12px;transform:none;width:calc(100vw - 168px)}
 body.touch #touch #weapon{left:auto;right:12px;transform:none;bottom:292px}
 body.touch #navCmp{display:none}
 body.touch #topR{top:calc(max(8px,env(safe-area-inset-top)) + 54px);right:max(10px,env(safe-area-inset-right))}
 body.touch #bars{top:110px}
 body.touch #joy{width:56vw;height:42vh}
 body.touch #tRun{right:24px!important;bottom:206px!important}
 body.touch #chat{left:12px!important;top:auto!important;bottom:46vh!important}
}
@media (max-height:380px){body.touch #bars{top:86px}body.touch #mini{width:84px!important;height:84px!important}body.touch .hbar{width:84px!important}#midTop{top:calc(max(8px,env(safe-area-inset-top)) + 36px)}}
`;
  document.head.appendChild(st);
  // 마지막 조작 시각 (자리 비움 판정)
  G.lastInput = performance.now();
  const mark = () => { G.lastInput = performance.now(); };
  for (const ev of ['keydown', 'pointerdown', 'touchstart', 'wheel']) addEventListener(ev, mark, { passive: true, capture: true });
  addEventListener('mousemove', e => { if (e.movementX || e.movementY) mark(); }, { passive: true });
  // 모바일: 자리 정리 (게임이 시작되고 UI가 만들어진 뒤 한 번)
  let laid = false;
  const layout = () => {
    if (laid || !G.started || !IS_TOUCH) return; const hud = $('#hud'), T = $('#touch'); if (!hud || !T || !UI.touchBtns) return; laid = true;
    const mt = document.createElement('div'); mt.id = 'midTop'; hud.appendChild(mt); const ts = $('#toasts'); if (ts) mt.appendChild(ts);
    const pr = $('#prompt'); if (pr) { T.appendChild(pr); pr.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); AU.init(); sfx('ui'); doInteract(); }, { passive: false }); }
    const w = $('#weapon'); if (w) T.appendChild(w); // 무기 표시: 눌러서 다음 무기 (조작 영역 아래에 깔려 눌리지 않던 문제)
  };
  setInterval(() => {
    if (!G.started) return; layout();
    if (laid) { const mt = $('#midTop'); const nw = $('#navWp'); if (nw && mt && nw.parentNode !== mt) mt.insertBefore(nw, mt.firstChild); for (const id of ['#questHud', '#jobHud']) { const el = $(id); if (el && mt && el.parentNode !== mt) mt.insertBefore(el, mt.firstChild); } const tl = $('#topL'), b = $('#bars'); if (tl && b && innerWidth > innerHeight) { const t = Math.round(tl.getBoundingClientRect().bottom + 6) + 'px'; if (b.style.top !== t) b.style.top = t; } else if (b && b.style.top) b.style.top = ''; }
  }, 500);
})();
// 큰 안내 글자(지역 이름 등)가 떠 있는 동안 모바일 위쪽 안내를 잠깐 흐리게 (글자끼리 겹쳐 보이지 않게)
if (typeof announce === 'function') { const _ann = announce; let _bigT = 0; announce = function (a, b) { _ann(a, b); if (IS_TOUCH) { document.body.classList.add('bigOn'); clearTimeout(_bigT); _bigT = setTimeout(() => document.body.classList.remove('bigOn'), 3400); } }; }
// 디버그(로컬 ?debug=1)에서만: 자동 시험용으로 몇 가지를 더 꺼내 둔다
if (window.__SBC) Object.assign(window.__SBC, { INMATE, LIFE, CSN, JOBS, POLRX, STUN });
