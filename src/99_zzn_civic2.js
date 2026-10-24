// @v 2026102501
// ================= 법정 판결 컷신 · 병원 침대 회복 · 공중 체포 불가 · 군부대 전투기 초계 =================
// ---------- 공중 판정 (체포 불가) ----------
// 하늘에 떠 있음 = 헬기·전투기가 떠 있거나, 발이 땅에서 떨어져 있거나, 높은 곳(지면보다 6m 이상 — 지붕 위 등)
function aglAt(x, y, z) { const g = groundHeight(x, z, y); return Number.isFinite(g) ? y - g : 0; }
function inAirMe() {
  if (typeof INTERIOR !== 'undefined' && INTERIOR.cur) return false; if (ME.jail || ME.dead) return false;
  const v = ME.vehicle; if (v) return v.kind === 'heli' && aglAt(v.x, v.y, v.z) > 1.5;
  const h = aglAt(ME.x, ME.y, ME.z); return h > 6 || (h > 1.6 && !ME.grounded);
}
function inAirRp(rp) {
  if (!rp || (rp.bi ?? -1) >= 0 || rp.jail || rp.dead) return false;
  const x = rp.tx ?? rp.x, y = rp.ty ?? rp.y, z = rp.tz ?? rp.z;
  if (rp.veh) { const v = vehicles.get(rp.veh); if (v && v.kind === 'heli') return aglAt(v.x, v.y, v.z) > 1.5 || aglAt(x, y, z) > 1.5; if (v) return false; }
  return aglAt(x, y, z) > 1.8;
}
// 방장: 플레이어 경찰의 체포 요청을 중계하기 전에, 대상이 공중에 있으면 버린다
function arrestHostOk(m) { if (!m || typeof m.to !== 'string' || m.to === ME.id) return true; return !inAirRp(G.players.get(m.to)); }

// ---------- 법정 판결 컷신 ----------
const COURT2 = {
  O: { x: 5400, y: 60, z: -3000 }, set: null, figs: [], on: false, _rx: new Map(),
  build() {
    if (this.set) { this.set.visible = true; return; }
    const O = this.O, mb = new MB(), gl = new MB(); const B = (x, y, z, w, h, d, c) => mb.box(O.x + x, O.y + y, O.z + z, w, h, d, C(c));
    B(0, -0.2, 0, 16, 0.2, 22, 0x6a4a30); for (let i = -7; i <= 7; i += 1.4) B(i, 0, 0, 0.04, 0.005, 22, 0x58402a); // 마루
    B(0, 0, -11, 16, 6.4, 0.3, 0xd9cfbe); B(0, 0, 11, 16, 6.4, 0.3, 0xd9cfbe); B(-8, 0, 0, 0.3, 6.4, 22, 0xe2d8c6); B(8, 0, 0, 0.3, 6.4, 22, 0xe2d8c6); B(0, 6.4, 0, 16, 0.3, 22, 0xf0ece4); // 벽·천장
    for (const s of [-1, 1]) for (let z = -9; z <= 9; z += 3) { B(s * 7.75, 0, z, 0.25, 6.4, 0.5, 0x7a5a3a); } // 벽 기둥(목재)
    B(0, 0, -10.75, 16, 1.2, 0.2, 0x5a3a24); B(-8 + 0.1, 0, 0, 0.2, 1.2, 22, 0x5a3a24); B(8 - 0.1, 0, 0, 0.2, 1.2, 22, 0x5a3a24); // 징두리 목재
    B(0, 0, -8.2, 9, 0.8, 4, 0x4a2e1c); // 재판관 단상
    B(0, 0.8, -7, 6.4, 1.5, 0.9, 0x5a3820); B(0, 2.3, -7, 6.8, 0.12, 1.1, 0x3a2414); // 법대
    B(0, 0.8, -6.52, 6.4, 1.5, 0.04, 0x6a4428); for (const x of [-2.2, 0, 2.2]) B(x, 1.0, -6.5, 1.6, 1.1, 0.03, 0x7a5232); // 법대 장식 판
    B(0, 0.8, -9.4, 1.2, 2.6, 0.9, 0x2a1a12); // 재판관 의자 등받이
    B(0, 0, 0.6, 1.8, 1.05, 0.7, 0x5a3820); B(0, 1.05, 0.6, 1.9, 0.08, 0.8, 0x3a2414); // 피고인석
    for (const s of [-1, 1]) { B(s * 4.4, 0, -3, 3.2, 0.78, 1.2, 0x5a3820); B(s * 4.4, 0.78, -3, 3.3, 0.06, 1.3, 0x3a2414); for (const dx of [-0.8, 0.8]) B(s * 4.4 + dx, 0, -2, 0.55, 0.9, 0.55, 0x2a2a30); } // 검사·변호인석
    for (let r = 0; r < 4; r++) for (const s of [-1, 1]) { const z = 4 + r * 1.7; B(s * 3.6, 0, z, 5.6, 0.45, 0.5, 0x5a3820); B(s * 3.6, 0.45, z + 0.25, 5.6, 0.6, 0.08, 0x4a2e1c); } // 방청석
    B(0, 0, 2.6, 12, 0.9, 0.12, 0x4a2e1c); // 방청석 난간
    for (const s of [-1, 1]) { B(s * 5.6, 0, -9.6, 0.06, 3.2, 0.06, 0xc8a050); } // 깃대
    B(-5.6, 2.2, -9.6, 1.2, 0.8, 0.03, 0xf4f4f4); B(5.6, 2.2, -9.6, 1.2, 0.8, 0.03, 0x2a5aa8);
    for (let z = -8; z <= 8; z += 4) for (const x of [-4, 4]) gl.box(O.x + x, O.y + 6.25, O.z + z, 1.6, 0.12, 1.6, C(0xfff2d6)); // 천장 조명
    const g = new THREE.Group(); g.add(new THREE.Mesh(mb.geo(), MAT.plain), new THREE.Mesh(gl.geo(), MAT.glow));
    // 법원 휘장 (정의의 저울)
    const em = canvasTex(256, 256, (x) => { x.clearRect(0, 0, 256, 256); x.fillStyle = '#c9a24a'; x.beginPath(); x.arc(128, 128, 120, 0, Math.PI * 2); x.fill(); x.fillStyle = '#1e2a4a'; x.beginPath(); x.arc(128, 128, 104, 0, Math.PI * 2); x.fill(); x.strokeStyle = '#e8c870'; x.lineWidth = 6; x.beginPath(); x.moveTo(128, 50); x.lineTo(128, 190); x.moveTo(70, 85); x.lineTo(186, 85); x.stroke(); for (const cx of [70, 186]) { x.beginPath(); x.moveTo(cx, 85); x.lineTo(cx - 24, 140); x.moveTo(cx, 85); x.lineTo(cx + 24, 140); x.stroke(); x.beginPath(); x.arc(cx, 140, 26, 0, Math.PI); x.stroke(); } x.fillStyle = '#e8c870'; x.fillRect(98, 188, 60, 10); x.font = '900 22px "Noto Sans KR",sans-serif'; x.textAlign = 'center'; x.fillText('서불리 지방법원', 128, 228); }, { repeat: false });
    const ep = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ map: em, transparent: true })); ep.position.set(O.x, O.y + 4.4, O.z - 10.8); g.add(ep);
    this.gavel = new THREE.Group(); const gm = new THREE.MeshStandardMaterial({ color: 0x4a2a14, roughness: 0.5 }); const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.26, 10), gm); hd.rotation.z = Math.PI / 2; const hn = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), gm); hn.position.z = 0.17; hn.rotation.x = Math.PI / 2; this.gavel.add(hd, hn); this.gavel.position.set(O.x + 0.6, O.y + 2.45, O.z - 7.1); g.add(this.gavel);
    scene.add(g); this.set = g;
  },
  fig(outfit, x, z, yaw) { const c = new Character(outfit, { shadow: false }); c.setWeapon && c.setWeapon(null); c.root.position.set(this.O.x + x, this.O.y, this.O.z + z); c.root.rotation.y = yaw; scene.add(c.root); this.figs.push(c); return c; },
  clear() {
    for (const c of this.figs) { scene.remove(c.root); try { Character.all.delete(c); } catch (e) { } } this.figs = [];
    if (this.set) this.set.visible = false; this.on = false;
    if (!INTERIOR.cur && INTERIOR.light) INTERIOR.light.intensity = 0;
  },
  // 판결 장면: 법정 전경 → 피고인 → 재판장(봉 두드림) → 판결문
  play(name, outfit, guilty, txt) {
    if (!G.started || !CINE.enabled() || CINE.on || this.on) return false;
    this.build(); this.on = true; const O = this.O, P = (x, y, z) => [O.x + x, O.y + y, O.z + z];
    let jo = null; try { jo = Object.assign(randomOutfit(mulberry32(7)), (JOB_BY.lawyer && JOB_BY.lawyer.u) || {}, { topColor: '#0d0d12', bottomColor: '#0d0d12' }); } catch (e) { jo = randomOutfit(mulberry32(7)); }
    this.judge = this.fig(jo, 0, -8.3, 0); this.judge.root.position.y = O.y + 1.35; // 높은 재판관석에 앉아 상체가 법대 위로 보인다
    this.def = this.fig(outfit || randomOutfit(), 0, 1.3, Math.PI);
    try { this.guard = this.fig(randomOutfit(mulberry32(3), 'police'), 1.7, 1.6, Math.PI * 0.9); } catch (e) { }
    if (!INTERIOR.cur && INTERIOR.light) { INTERIOR.light.position.set(O.x, O.y + 5.6, O.z - 2); INTERIOR.light.intensity = 42; INTERIOR.light.distance = 30; }
    this.bang = 0; const col = guilty ? '#ff5a4a' : '#7fd88a'; const nm = String(name || '').slice(0, 14);
    CINE.play({
      col, tint: 'radial-gradient(ellipse at center,transparent 45%,rgba(30,20,0,.5))', end: () => this.clear(), fallback: () => this.clear(),
      shots: [
        { d: 2.8, fov: 52, title: '서불리 지방법원', sub: `피고인 ${nm} — 판결 선고`, pos: k => P(0, 3.4 - k * 0.8, 10 - k * 5), look: () => P(0, 2.2, -7), at: { 0.2: () => sfx('door') } },
        { d: 2.2, fov: 40, title: '', cap: '피고인석에 선 ' + nm, tag: '피고인', pos: k => P(1.9 - k * 0.6, 1.75, 3.2 - k * 0.5), look: () => P(0, 1.45, 1.3) },
        { d: 2.3, fov: 36, title: '', cap: '"판결을 선고하겠습니다."', tag: '재판장', pos: k => P(1.4 - k * 0.5, 3.3, -4.2 - k * 0.6), look: () => P(0, 3.0, -8.3), at: { 1.3: () => { this.bang = 0.35; sfx('hit'); CAM.shake = 0.25; } } },
        { d: 3.0, fov: 46, title: guilty ? '유죄' : '무죄', sub: String(txt || '').slice(0, 60), flash: 0.9, roll: guilty ? 0.04 : 0, pos: k => P(5.2 - k * 0.8, 3.4, 4.2 - k * 0.6), look: () => P(-0.5, 1.8, -4), at: { 0.05: () => { this.bang = 0.35; sfx(guilty ? 'error' : 'levelup'); } } },
      ],
    });
    if (!CINE.on) { this.clear(); return false; }
    return true;
  },
  tick(dt) {
    if (!this.on) return;
    for (const c of this.figs) c.update(dt, { state: 'normal', speed: 0 });
    if (this.gavel) { this.bang = Math.max(0, (this.bang || 0) - dt); this.gavel.rotation.x = this.bang > 0 ? -Math.sin((0.35 - this.bang) / 0.35 * Math.PI) * 0.9 : 0; }
    if (!CINE.on) this.clear();
  },
  // 관련된 사람(변론을 맡은 변호사 · 법원/피고인 근처 사람)에게도 같은 장면
  share(guilty, txt) { try { NET.send({ t: 'crt2', g: guilty ? 1 : 0, s: String(txt || '').slice(0, 60), lw: COURT._lawyerId || '' }); } catch (e) { } },
  onNet(m, f) {
    const rp = G.players.get(f); if (!rp || !f) return; const now = G.t; if (now < (this._rx.get(f) || 0)) return; this._rx.set(f, now + 40);
    const a = anchorOf(ME), ra = anchorOf(rp); const near = Math.hypot(ra.x - a.x, ra.z - a.z) < 45 || (COURT.site && Math.hypot(COURT.site.x - a.x, COURT.site.z - a.z) < 45);
    const mine = m.lw === ME.id || (COURT._feeFrom && COURT._feeFrom.f === f);
    if (!near && !mine) return;
    const g = !!m.g, s = String(m.s || '').slice(0, 60); const nm = rp.name || '시민';
    if (CINE.safe() && this.play(nm, rp.char && rp.char.outfit, g, s)) return;
    toast(`법원 판결 — ${nm}: ${g ? '유죄' : '무죄'} (${s})`, 4500);
  },
};
if (typeof CINE_EV !== 'undefined') {
  const _ct0 = CINE_EV.court.bind(CINE_EV);
  CINE_EV.court = function (guilty, txt) { COURT2.share(guilty, txt); if (!COURT2.play(ME.name, ME.outfit || (ME.char && ME.char.outfit), guilty, txt)) _ct0(guilty, txt); };
}
// 플레이어 변호사 id 기억 (판결 장면을 같이 보도록)
if (typeof COURT !== 'undefined') { const _on0 = COURT.onNet.bind(COURT); COURT.onNet = function (m, f) { if (m && m.t === 'lawAns' && m.to === ME.id && m.ok) COURT._lawyerId = f; return _on0(m, f); }; const _dn0 = COURT.done.bind(COURT); COURT.done = function () { const r = _dn0(); setTimeout(() => { COURT._lawyerId = null; }, 500); return r; }; }

// ---------- 병원: 치료실 침대에 누워 회복 ----------
// 죽어서 이송되거나 원무과에서 치료를 받으면, 개인 치료실 침대에 누워 회복 시간을 보낸 뒤 일어나 병원 정문으로 나온다.
// (치료실은 내 화면에만 만드는 작은 방 · 지도·NPC에는 병원 정문에 있는 것으로 보인다)
const WARD2 = {
  O: { x: 5400, y: 60, z: -3900 }, cur: null, set: null, cols: [],
  hide() { return !!this.cur; },
  build() {
    if (this.set) { this.set.visible = true; } else {
      const O = this.O, mb = new MB(), gl = new MB(); const B = (x, y, z, w, h, d, c) => mb.box(O.x + x, O.y + y, O.z + z, w, h, d, C(c));
      B(0, -0.15, 0, 12, 0.15, 10, 0xdfe6ea); for (let x = -5.5; x <= 5.5; x += 1) B(x, 0, 0, 0.02, 0.004, 10, 0xc8d0d6); // 타일 바닥
      B(0, 0, -5, 12, 3.2, 0.2, 0xe4f0ee); B(0, 0, 5, 12, 3.2, 0.2, 0xe4f0ee); B(-6, 0, 0, 0.2, 3.2, 10, 0xeaf3f2); B(6, 0, 0, 0.2, 3.2, 10, 0xeaf3f2); B(0, 3.2, 0, 12, 0.15, 10, 0xf6f8fa);
      B(0, 0, -4.88, 12, 0.12, 0.05, 0x9ab0b8); B(0, 1.0, -4.88, 12, 0.06, 0.04, 0xb8c8cc); // 걸레받이 · 벽 손잡이
      // 침대 (머리 -z)
      B(0, 0, 0, 1.2, 0.5, 2.2, 0xb8c2ca); B(0, 0.5, 0, 1.1, 0.16, 2.1, 0xf6f8fa); B(0, 0.62, 0.3, 1.14, 0.08, 1.4, 0x6aa8d8); B(0, 0.62, -0.78, 0.8, 0.12, 0.4, 0xffffff);
      B(0, 0.5, -1.12, 1.2, 0.7, 0.06, 0x8a96a0); B(0, 0.5, 1.12, 1.2, 0.35, 0.06, 0x8a96a0); for (const s of [-1, 1]) B(s * 0.62, 0.66, -0.2, 0.04, 0.22, 1.2, 0xc8d0d6); // 머리판 · 발판 · 난간
      for (const s of [-1, 1]) for (const z of [-1, 1]) B(s * 0.5, 0, z, 0.1, 0.12, 0.1, 0x333333);
      // 수액 걸이 · 환자 감시 모니터 · 수납장 · 보호자 의자 · 커튼 레일
      B(0.95, 0, -0.9, 0.05, 2.0, 0.05, 0xc8ccd2); B(0.95, 1.95, -0.9, 0.4, 0.03, 0.03, 0xc8ccd2); B(1.1, 1.6, -0.9, 0.16, 0.3, 0.06, 0xdcecf8);
      B(1.4, 0, -1.7, 0.6, 1.1, 0.5, 0xe8ecef); B(1.4, 1.1, -1.7, 0.08, 0.4, 0.08, 0x8a8e96); B(1.4, 1.5, -1.68, 0.6, 0.42, 0.12, 0x2a2e36);
      B(2.6, 0, -4.4, 1.4, 1.0, 0.8, 0xd8dcd8); B(-1.6, 0, 1.4, 0.5, 0.45, 0.5, 0x3a8ad8); B(-1.6, 0.45, 1.62, 0.5, 0.5, 0.06, 0x3a8ad8);
      B(0, 2.6, 2.0, 3.4, 0.04, 0.04, 0xb8bcc2); B(0, 1.1, 2.0, 3.2, 1.5, 0.02, 0xbfe0f0); // 발 쪽 커튼
      B(-4.2, 1.2, -4.85, 0.9, 0.3, 0.02, 0xe52a3a); B(-4.2, 0.9, -4.85, 0.3, 0.9, 0.02, 0xe52a3a); // 적십자
      gl.box(O.x + 5.85, O.y + 0.9, O.z - 1, 0.04, 1.4, 3.2, C(0xd8ecff)); // 창 (햇빛)
      gl.box(O.x + 1.4, O.y + 1.55, O.z - 1.61, 0.5, 0.32, 0.01, C(0x2ad86a)); // 모니터 화면
      for (const z of [-2.5, 2.5]) gl.box(O.x, O.y + 3.13, O.z + z, 2.4, 0.04, 0.5, C(0xf4fbff));
      const g = new THREE.Group(); g.add(new THREE.Mesh(mb.geo(), MAT.plain), new THREE.Mesh(gl.geo(), MAT.glow)); scene.add(g); this.set = g;
    }
    const O = this.O; for (const [x0, z0, x1, z1] of [[-6.2, -5.2, 6.2, -4.9], [-6.2, 4.9, 6.2, 5.2], [-6.2, -5.2, -5.9, 5.2], [5.9, -5.2, 6.2, 5.2]]) this.cols.push(addCollider(O.x + x0, O.z + z0, O.x + x1, O.z + z1, O.y + 3.3, 'bld', null, O.y - 1));
    if (INTERIOR.light && !INTERIOR.cur) { INTERIOR.light.position.set(O.x, O.y + 2.9, O.z); INTERIOR.light.intensity = 30; INTERIOR.light.distance = 18; }
  },
  clearRoom() { for (const c of this.cols) if (c) removeCollider(c); this.cols = []; if (this.set) this.set.visible = false; if (!INTERIOR.cur && INTERIOR.light) INTERIOR.light.intensity = 0; },
  nearestHosp(x, z) { let best = null, bd = 1e9; for (const f of FACILITIES) if (f.type === 'hospital') { const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; best = f; } } return best; },
  start(fac, sec) {
    if (!fac || this.cur || ME.vehicle) return false;
    if (INTERIOR.cur) { try { INTERIOR.dispose(); } catch (e) { } }
    this.build(); const O = this.O;
    this.cur = { ph: 'lie', t: 0, sec: sec || 0, back: { x: fac.x, z: fac.z } };
    ME.x = O.x - 1.3; ME.z = O.z; ME.y = O.y + 0.02; ME.vx = ME.vz = ME.vy = 0; ME.fallTop = null; CAM.yaw = Math.PI / 2 - 0.5; CAM.pitch = 0.45;
    return true;
  },
  lie(c, k) { if (!c || !c.root) return; const O = this.O; c.root.visible = true; c.root.position.set(O.x - (1 - k) * 0.8, O.y + 0.7 * k, O.z + 0.85 * k); c.root.rotation.set(-Math.PI / 2 * k, Math.PI / 2 * (1 - k), 0); },
  finish() {
    const W = this.cur; this.cur = null; this.clearRoom(); if (ME.char) { ME.char.root.rotation.x = 0; ME.char.root.rotation.z = 0; }
    if (!W || ME.dead || ME.jail) return; const b = W.back; ME.x = b.x; ME.z = b.z; const r = resolveCircle(ME.x, ME.z, 0.35, ME.y, 1.8); ME.x = r.x; ME.z = r.z; ME.y = groundHeight(ME.x, ME.z) + 0.05; ME.vx = ME.vz = ME.vy = 0; ME.fallTop = null; sfx('door');
    toast('침대에서 일어나 병원을 나왔다', 2600);
  },
  tick(dt) {
    const W = this.cur; if (!W) return;
    if (ME.dead || ME.jail || ME.vehicle) { this.cur = null; this.clearRoom(); return; }
    const O = this.O; W.t += dt; if (ENV.rain) ENV.rain.visible = false;
    ME.x = O.x - 1.3; ME.z = O.z; ME.y = O.y + 0.02; ME.vx = ME.vz = ME.vy = 0; INP.mx = INP.mz = 0;
    if (W.ph === 'lie') {
      this.lie(ME.char, Math.min(1, W.t / 0.6));
      if ((W.sec && W.t >= W.sec) || (!W.sec && !ME.recov)) { W.ph = 'up'; W.t = 0; }
    } else { this.lie(ME.char, 1 - Math.min(1, W.t / 1.0)); if (W.t >= 1.0) { this.finish(); return; } }
    // 치료실 천장(3.2m) 아래 고정 카메라: 침대 발치 대각선에서 누운 모습을 본다
    if (!(typeof CINE !== 'undefined' && CINE.on)) { const sw = Math.sin(W.t * 0.25) * 0.4; camera.position.set(O.x - 3.4 + sw, O.y + 2.35, O.z + 3.3); camera.lookAt(O.x - 0.2, O.y + 0.7, O.z - 0.2); }
  },
};
{
  const _fa1 = floorAt; floorAt = function (x, z, y) { const g = _fa1(x, z, y); if (WARD2.cur && Math.abs(x - WARD2.O.x) < 7 && Math.abs(z - WARD2.O.z) < 6) return Math.max(g, WARD2.O.y); return g; };
  const _an1 = anchorOf; anchorOf = function (o) { if (o === ME && WARD2.cur) { const b = WARD2.cur.back; return { x: b.x, y: groundHeight(b.x, b.z), z: b.z }; } return _an1(o); };
}
if (typeof ME !== 'undefined') {
  const _rs0 = ME.respawn.bind(ME);
  ME.respawn = function () { _rs0(); try { WARD2.start(WARD2.nearestHosp(ME.x, ME.z), 0); } catch (e) { console.warn('ward', e); } };
}
// 원무과에서 치료를 받으면 치료실 침대에 6초 누웠다가 일어난다 (돈을 냈거나 체력이 올랐을 때만)
LIFE2.menu(/병원$/, items => items.map(it => (/치료|진료|수액/.test(it.t || '') && typeof it.fn === 'function') ? Object.assign({}, it, { fn: function () { const hp0 = ME.hp, m0 = ME.money + (CARD.bal || 0); const r = it.fn.apply(this, arguments); setTimeout(() => { try { if ((ME.hp > hp0 || ME.money + (CARD.bal || 0) < m0) && !WARD2.cur && !ME.recov && !ME.vehicle) { const a = anchorOf(ME); if (WARD2.start(WARD2.nearestHosp(a.x, a.z), 6)) toast('치료실 침대에서 잠깐 쉬는 중…', 2500); } } catch (e) { } }, 400); return r; } }) : it));

// ---------- 군부대 전투기 초계 · 방공 ----------
const ADF = {
  on: false, t: 0, dur: 100, next: 0, jets: [], H: null, warn: null, _bT: 0,
  zone(x, z) { return x > ARMY.x0 - 150 && x < ARMY.x1 + 150 && z > ARMY.z0 - 150 && z < ARMY.z1 + 150; },
  exemptMe() { return JOBS.id === 'soldier' || (typeof ADMIN !== 'undefined' && ADMIN.on); },
  // 하늘에서 부대 상공을 나는지 (지면 10m 위 또는 떠 있는 헬기·전투기)
  flyingAt(x, y, z, heli) { const h = aglAt(x, y, z); return heli ? h > 4 : h > 10; },
  meFlying() { if (ME.dead || ME.jail || INTERIOR.cur) return false; const v = ME.vehicle, o = v || ME; return this.zone(o.x, o.z) && this.flyingAt(o.x, o.y, o.z, v && v.kind === 'heli'); },
  // 전투기 경로: 활주로 이륙 → 부대 위 선회 → 이탈
  path(k, t, out) {
    const jx = ARMY.x0 + 14, jz = ARMY.gz - 28 + k * 10, gy = groundHeight(jx, jz); const cx = (ARMY.x0 + ARMY.x1) / 2, cz = (ARMY.z0 + ARMY.z1) / 2, R = 300 + k * 40, alt = gy + 150 + k * 18;
    const tk = (tt) => { const s = 3 * tt * tt; return { x: jx + s, y: gy + 0.2 + Math.max(0, tt - 5) ** 2 * 2.2, z: jz }; };
    const ring = (tt) => { const a = Math.PI + (tt - 10) * (78 / R) + k * 0.6; return { x: cx + Math.cos(a) * R, y: alt + Math.sin(tt * 0.3 + k) * 6, z: cz + Math.sin(a) * R * 0.8 }; };
    let p; const T = this.dur;
    if (t < 9) p = tk(t);
    else if (t < 16) { const a = tk(9), b = ring(16), e = (t - 9) / 7, ee = e * e * (3 - 2 * e); const v = { x: a.x + 54 * (t - 9), y: a.y + 12 * (t - 9), z: a.z }; p = { x: lerp(v.x, b.x, ee), y: lerp(v.y, b.y, ee), z: lerp(v.z, b.z, ee) }; }
    else if (t < T - 8) p = ring(t);
    else { const b = ring(T - 8), dd = t - (T - 8); p = { x: b.x + dd * 70, y: b.y + dd * 25, z: b.z - dd * 20 * (k ? -1 : 1) }; }
    out.x = p.x; out.y = p.y; out.z = p.z; return out;
  },
  mesh() {
    if (this.jets.length) return; for (let k = 0; k < 2; k++) { const dummy = {}; let m = null; try { m = buildJetMesh(VMODELS.jet, '#5d6875', dummy); } catch (e) { return; } m.traverse(o => { if (o.isMesh) o.castShadow = false; }); if (dummy.afterMat) dummy.afterMat.opacity = 0.85; m.visible = false; scene.add(m); this.jets.push({ m, p: { x: 0, y: 0, z: 0 }, q: { x: 0, y: 0, z: 0 } }); }
  },
  viewTick(dt) {
    if (!this.on && !this.jets.some(j => j.m.visible)) return; this.mesh();
    this.jets.forEach((J, k) => {
      const show = this.on && this.t < this.dur; J.m.visible = show; if (!show) return;
      this.path(k, this.t, J.p); this.path(k, this.t + 0.15, J.q); const dx = J.q.x - J.p.x, dy = J.q.y - J.p.y, dz = J.q.z - J.p.z, L = Math.hypot(dx, dz) || 1;
      J.m.position.set(J.p.x, J.p.y, J.p.z); J.m.rotation.order = 'YXZ'; const yaw = Math.atan2(dx, dz); const turn = angDiff(J.yaw ?? yaw, yaw) / Math.max(dt, 0.001); J.yaw = yaw; J.roll = damp(J.roll || 0, clamp(-turn * 0.6, -0.9, 0.9), 3, dt);
      J.m.rotation.set(-Math.atan2(dy, L), yaw, J.roll);
    });
    // 가까이 지나가면 굉음 + 흔들림
    if (this.on) { const J = this.jets[0]; if (J && J.m.visible) { const d = Math.hypot(J.p.x - camera.position.x, J.p.y - camera.position.y, J.p.z - camera.position.z); if (d < 140 && G.t > (this._rT || 0)) { this._rT = G.t + 3; CAM.shake = Math.max(CAM.shake || 0, 0.25); sfx('explode', J.p.x, J.p.z, 0.25); } } }
  },
  // ---- 방장 ----
  hostTick(dt) {
    if (!G.isHost) return; if (!this.H) { this.H = { tr: new Map(), sT: 0, dT: 0 }; this.next = rnd(240, 480); }
    const H = this.H;
    if (!this.on) { this.next -= dt; if (this.next <= 0) this.hostStart(); return; }
    if ((H.sT -= dt) <= 0) { H.sT = 5; this.send({ t: 'adf', a: 'st', on: 1, el: +this.t.toFixed(1), dur: this.dur }); }
    if (this.t >= this.dur) { this.on = false; this.next = rnd(420, 900); H.tr.clear(); this.send({ t: 'adf', a: 'st', on: 0 }); return; }
    if ((H.dT -= dt) > 0) return; H.dT = 0.5;
    const L = [{ id: ME.id, me: true }]; for (const [id, rp] of G.players) L.push({ id, rp });
    for (const q of L) {
      let fly = false, pos = null;
      if (q.me) { fly = !this.exemptMe() && this.meFlying(); const o = ME.vehicle || ME; pos = { x: o.x, y: o.y, z: o.z }; }
      else { const rp = q.rp; if (rp.dead || rp.jail || (rp.bi ?? -1) >= 0 || rp.jb === 'soldier') fly = false; else { const v = rp.veh ? vehicles.get(rp.veh) : null; const o = v || { x: rp.tx ?? rp.x, y: rp.ty ?? rp.y, z: rp.tz ?? rp.z }; pos = { x: o.x, y: o.y, z: o.z }; fly = this.zone(o.x, o.z) && this.flyingAt(o.x, o.y, o.z, v && v.kind === 'heli'); } }
      let T = H.tr.get(q.id);
      if (!fly) { if (T && G.t - T.seen > 3) { H.tr.delete(q.id); this.to(q.id, { a: 'clr' }); } continue; }
      if (!T) { T = { t0: G.t, seen: G.t, fT: 0 }; H.tr.set(q.id, T); this.to(q.id, { a: 'warn', s: 10 }); continue; }
      T.seen = G.t;
      if (G.t - T.t0 >= 10 && G.t >= T.fT) { T.fT = G.t + 1.3; const j = this.jets.length ? (Math.random() < 0.5 ? 0 : 1) : 0; this.send({ t: 'adf', a: 'fire', to: q.id, x: +pos.x.toFixed(1), y: +pos.y.toFixed(1), z: +pos.z.toFixed(1), j }); this.onFire({ to: q.id, x: pos.x, y: pos.y, z: pos.z, j }); }
    }
  },
  hostStart() { this.on = true; this.t = 0; this.H.tr.clear(); this.H.sT = 0; this.send({ t: 'adf', a: 'st', on: 1, el: 0, dur: this.dur }); this.announceStart(); },
  send(m) { try { NET.send(m); } catch (e) { } },
  to(id, m) { m.t = 'adf'; m.to = id; if (id === ME.id) this.onMsg(m); else this.send(m); },
  // ---- 모두 ----
  onNet(m, f) { if (G.isHost) return; this.onMsg(m); },
  onMsg(m) {
    const a = m.a;
    if (a === 'st') { const was = this.on; this.on = !!m.on; if (this.on) { this.dur = clamp(+m.dur || 100, 30, 200); const el = clamp(+m.el || 0, 0, this.dur); if (!was || Math.abs(el - this.t) > 2) this.t = el; if (!was) this.announceStart(); } else { this.warn = null; } }
    else if (a === 'warn' && (!m.to || m.to === ME.id)) { this.warn = { end: G.t + clamp(+m.s || 10, 3, 15) }; announce('경고: 군 관제 공역 침범', '10초 안에 부대 상공을 벗어나라 — 적기로 식별되면 격추된다'); sfx('siren'); }
    else if (a === 'clr' && (!m.to || m.to === ME.id)) { if (this.warn) toast('공역을 벗어났다 — 추적 해제', 2500); this.warn = null; }
    else if (a === 'fire') this.onFire(m);
  },
  onFire(m) {
    const x = +m.x, y = +m.y, z = +m.z; if (!Number.isFinite(x + y + z)) return; const J = this.jets[m.j | 0]; const from = J && J.m.visible ? { x: J.p.x, y: J.p.y, z: J.p.z } : { x: (ARMY.x0 + ARMY.x1) / 2, y: groundHeight(ARMY.x0 + 20, ARMY.gz) + 2, z: ARMY.gz };
    try { showShot(from, { x: x + rnd(-1.5, 1.5), y: y + 1, z: z + rnd(-1.5, 1.5) }, 'smg', null); } catch (e) { }
    if (m.to !== ME.id) return;
    if (!this.on || this.exemptMe() || !this.meFlying()) return; // 내 쪽에서도 다시 확인 (공역 밖이면 맞지 않는다)
    this.warn = this.warn || { end: G.t }; const v = ME.vehicle; if (v && v.damage) v.damage(v.M.jet ? 70 : 45, 'army'); ME.takeDamage(v ? 6 : 16, 'army', 'rifle');
    if (G.t > (this._hitT || 0)) { this._hitT = G.t + 3; toast('대공 사격을 받고 있다! 당장 부대 상공을 벗어나라', 2500); } CAM.shake = Math.max(CAM.shake || 0, 0.3);
  },
  announceStart() { const a = anchorOf(ME); const d = Math.hypot(a.x - (ARMY.x0 + ARMY.x1) / 2, a.z - (ARMY.z0 + ARMY.z1) / 2); if (d < 900) { toast('군부대에서 전투기 편대가 출격했다 — 초계 중 부대 상공 비행 금지', 4500); if (d < 400) sfx('siren', ARMY.x0 + 30, ARMY.gz); } },
  hud() {
    let el = document.getElementById('adfBan'); if (!el) { el = document.createElement('div'); el.id = 'adfBan'; document.body.appendChild(el); }
    let t = ''; const meIn = this.on && !this.exemptMe() && this.meFlying();
    if (this.warn && meIn) { const left = Math.ceil(this.warn.end - G.t); t = left > 0 ? `<b>경고</b> 군 관제 공역 침범 · ${left}초 안에 벗어나라` : '<b>격추 사격 중</b> · 부대 상공을 벗어나라'; }
    else if (this.on && Math.hypot((ME.vehicle || ME).x - (ARMY.x0 + ARMY.x1) / 2, (ME.vehicle || ME).z - (ARMY.z0 + ARMY.z1) / 2) < 700 && (ME.vehicle && ME.vehicle.kind === 'heli' || aglAt(ME.x, ME.y, ME.z) > 6)) t = `<b>전투기 초계 중</b> · 부대 상공 비행 금지 · ${Math.max(0, Math.ceil(this.dur - this.t))}초`;
    if (!t) { if (el.classList.contains('on')) el.classList.remove('on'); return; }
    if (el._t !== t) { el._t = t; el.innerHTML = `<i></i>${t}`; } if (!el.classList.contains('on')) el.classList.add('on');
  },
  tick(dt) { if (this.on) this.t += dt; this.hostTick(dt); this.viewTick(dt); if ((this._bT -= dt) <= 0) { this._bT = 0.25; this.hud(); } if (!this.on) this.warn = null; },
};

LIFE2.reg({ key: 'civic2', tick(dt) { for (const [n, M] of [['court', COURT2], ['ward', WARD2], ['adf', ADF]]) { try { M.tick(dt); } catch (e) { if (!M._e) { M._e = 1; console.warn(n, e); } } } } });
HOST_ONLY.add('adf'); NO_RELAY.add('adf');
{
  const st = document.createElement('style'); st.textContent = `
#adfBan{display:none;align-items:center;gap:8px;padding:6px 14px;border-radius:12px;background:linear-gradient(180deg,rgba(70,10,14,.9),rgba(40,6,10,.88));border:1px solid rgba(255,90,90,.5);color:#ffe2e2;font:700 13px 'Noto Sans KR',sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.35);pointer-events:none;white-space:nowrap;max-width:min(560px,92vw);overflow:hidden;text-overflow:ellipsis}
#adfBan.on{display:flex}#adfBan i{flex:0 0 9px;height:9px;border-radius:50%;background:#ff3a3a;box-shadow:0 0 10px #ff3a3a;animation:evPulse .8s infinite}#adfBan b{color:#fff;font-weight:900}
#topStack>#adfBan,#midTop>#adfBan{order:2}
body.touch #adfBan{font-size:11.5px;padding:5px 10px;white-space:normal;line-height:1.35}`;
  document.head.appendChild(st);
  if (typeof LAYOUT !== 'undefined' && !LAYOUT.ids.includes('adfBan')) LAYOUT.ids.splice(2, 0, 'adfBan');
}
if (window.__SBC) Object.assign(window.__SBC, { COURT2, WARD2, ADF, ARMY, CINE, CINE_EV, COURT, inAirMe, inAirRp, arrestHostOk, aglAt, LAW });
