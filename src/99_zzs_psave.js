// @v 2026102404
// ================= 서버 방 손님 진행 저장 =================
// 서버(공개방·비공개 서버방)에서는 로그인 안 한 손님의 진행도 서버(손님 저장소)에 저장한다. 방장은 남의 데이터를 저장하지 않는다.
//  · 기기마다 손님 id + 비밀값 (이 기기에만 있음) → 서버가 비밀값이 맞을 때만 그 저장을 준다
//  · 바뀌면 1.5초 안에 서버로, 창을 닫거나 끊기면 서버가 들고 있던 최신 것을 저장
//  · 돈이 비정상적으로 빨리 늘면 서버가 잘라낸다 (계정과 같은 한도) · 처음 한 번만 이 기기 저장을 올릴 수 있다 (재산 100만 원까지)
//  · P2P 방·혼자 하기는 예전처럼 이 기기에 저장
const PSAVE = {
  _t: 0, _timer: 0, _pv: null, _last: '', _warn: false, imported: false, impErr: null,
  hex(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(x => x.toString(16).padStart(2, '0')).join(''); },
  cred() {
    try { let g = localStorage.getItem('sbc3d_gid'), k = localStorage.getItem('sbc3d_gsk'); if (!/^[0-9a-f]{24}$/.test(g || '') || !/^[0-9a-f]{32}$/.test(k || '')) { g = this.hex(12); k = this.hex(16); localStorage.setItem('sbc3d_gid', g); localStorage.setItem('sbc3d_gsk', k); } return '&gid=' + g + '&gk=' + k; } catch (e) { return ''; }
  },
  local() { try { return JSON.parse(localStorage.getItem('sbc3d_save') || 'null'); } catch (e) { return null; } },
  push(o) {
    if (!NET.wsMode || !NET.pOn || NET.pBusy) return; this._pv = o;
    const wait = 1500 - (Date.now() - this._t); /* 서버가 4.5초마다 묶어서 저장 · 나머지는 나갈 때 */ if (wait > 0) { if (!this._timer) this._timer = setTimeout(() => { this._timer = 0; this.flush(false); }, wait); return; }
    this.flush(false);
  },
  flush(end) {
    if (!NET.wsMode || !NET.pOn || NET.pBusy || !this._pv) return; const s = JSON.stringify(this._pv); if (s === this._last && !end) return;
    this._t = Date.now(); this._last = s; NET.wsSend({ sys: 'psave', v: this._pv, end: end ? 1 : 0 });
  },
  onSaved(d) {
    this.lastOk = d.ok ? Date.now() : this.lastOk; this.lastErr = d.err;
    if (d.cutM > 0 || d.cutC > 0) { ME.money = Math.max(0, ME.money - (d.cutM | 0)); if (typeof CARD !== 'undefined') CARD.bal = Math.max(0, CARD.bal - (d.cutC | 0)); toast(`서버 검사: 너무 빨리 늘어난 돈 ${fmtMoney((d.cutM | 0) + (d.cutC | 0))}은 저장되지 않았다`, 5000); }
    if (d.err === 'busy' && !this._warn) { this._warn = true; toast('같은 기기의 다른 창에서 플레이 중이라 이 창은 서버에 저장되지 않는다', 6000); }
  },
  // 마지막 위치: 물·건물 안·지도 밖이면 기본 위치
  restorePos(p) {
    try {
      const x = +p.x, z = +p.z; if (!isFinite(x + z) || Math.abs(x) > 3500 || Math.abs(z) > 3500) return;
      if (terrainH(x, z) < LAND - 1 || poolAt(x, z)) return; const r = resolveCircle(x, z, 0.4, groundHeight(x, z), 1.7); if (r.hit) return;
      ME.x = x; ME.z = z; ME.y = groundHeight(x, z); if (isFinite(+p.yaw)) { ME.yaw = +p.yaw; CAM.yaw = +p.yaw; }
    } catch (e) { }
  },
  started() {
    if (!NET.wsMode || !NET.pOn) return;
    if (this.imported) toast('이 기기의 진행을 서버로 옮겼다 (처음 한 번 · 재산은 100만 원까지)', 5000);
    else if (this.impErr === 'slow') toast('오늘은 이 기기에서 서버로 옮기기를 너무 많이 해서 새로 시작한다', 5000);
    else if (NET.pBusy) toast('같은 기기의 다른 창에서 이 손님으로 플레이 중 — 이 창은 저장되지 않는다', 6000);
  },
};
// 창을 닫을 때: 마지막 저장을 바로 보낸다 (못 보내도 서버가 들고 있던 최신 것을 저장) · 방장이면 방 상태도 바로 저장
addEventListener('pagehide', () => { try { if (!G.started || !NET.wsMode) return; saveGame(); PSAVE.flush(true); if (G.isHost) { NET._saveT = 0; NET.wsSaveTick(0); } } catch (e) { } });
// 방장이 바뀌면 새 방장이 곧 방 상태를 저장한다
{ const o = NET.wsSetHost; NET.wsSetHost = function (id) { const r = o.apply(this, arguments); if (id === ME.id) this._saveT = Math.min(this._saveT || 30, 3); return r; }; }
{ let shown = false; setInterval(() => { if (!shown && G.started) { shown = true; PSAVE.started(); } }, 1500); }
// 서버 방 손님은 15초마다 저장 (돈·물건이 바뀌는 행동마다 saveGame이 불리지 않는 것도 남게)
setInterval(() => { try { if (G.started && NET.wsMode && NET.pOn && !ACCT.on) saveGame(); } catch (e) { } }, 15000);
if (window.__SBC) Object.assign(window.__SBC, { PSAVE, saveGame, loadSave: () => loadSave() });
