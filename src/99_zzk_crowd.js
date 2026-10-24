// ---- 사람이 많을 때(13명+) 화면 부담 줄이기 ----
// 이름표는 45m 안의 사람만, 220m 넘게 떨어진 사람은 그리지 않는다(미니맵·지도에는 그대로 보임).
// 90m 넘는 사람의 몸 자세 계산은 2프레임에 한 번. 같은 파티·친구 표시와 상관없이 위치는 계속 받는다.
const CROWD = {
  on: false, f: 0, NAME2: 45 * 45, FAR2: 220 * 220, SLOW2: 90 * 90, v: null,
  after() {
    const n = G.players.size; this.on = n > 12; this.f++;
    if (!this.v) this.v = new THREE.Vector3();
    const cp = camera.position;
    for (const rp of G.players.values()) {
      const c = rp.char; if (!c || !c.root) continue;
      if (!this.on) { if (rp._crowdHid) { rp._crowdHid = 0; } if (c.nameTag && c._tagOff) { c.nameTag.visible = true; c._tagOff = 0; } continue; }
      if (!c.root.visible) continue;
      const d2 = (rp.x - cp.x) ** 2 + (rp.z - cp.z) ** 2;
      if (d2 > this.FAR2) { c.root.visible = false; rp._crowdHid = 1; continue; }
      rp._crowdHid = 0;
      if (c.nameTag) { const show = d2 < (n > 24 ? 900 : this.NAME2); if (c.nameTag.visible !== show) { c.nameTag.visible = show; c._tagOff = show ? 0 : 1; } }
    }
  },
};
{
  const _rr = renderRemotes;
  renderRemotes = function (dt) {
    if (CROWD.on) { // 먼 사람은 자세 계산을 한 프레임 건너뛰기 (위치는 계속 따라감)
      const cp = camera.position, odd = CROWD.f & 1;
      for (const rp of G.players.values()) { const far = ((rp.x - cp.x) ** 2 + (rp.z - cp.z) ** 2) > CROWD.SLOW2; if (rp.char && far && ((rp._ci = (rp._ci || 0) + 1) & 1) === odd) rp.char._skipU = 1; }
    }
    _rr(dt); CROWD.after();
  };
  const CP = Character.prototype, _u = CP.update;
  CP.update = function (dt, s) { if (this._skipU) { this._skipU = 0; this._accDt = (this._accDt || 0) + dt; return; } if (this._accDt) { dt += this._accDt; this._accDt = 0; } return _u.call(this, dt, s); };
}
if (typeof window !== 'undefined' && window.__SBC) window.__SBC.CROWD = CROWD;
