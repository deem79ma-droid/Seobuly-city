// @v 2026102403
// ================= 폭발물 정리: 수류탄 · 시한폭탄 · C4(원격) · 지뢰 =================
// · 화약류 취급 면허(폰 > 자격증, 필기시험 · 전과 없음)가 있어야 총포사에서 산다. 폭발물 범죄로 처벌되면 면허 취소 · 체포되면 전부 압수
// · 설치 후 작동까지 기다리는 시간(지뢰 3초 · C4 1.5초), 지뢰는 근처 감지 / 시한폭탄은 8초 타이머 / C4는 C 설치 · Y 기폭(150m 안)
// · 병원·경찰서 주변과 처음 나타나는 광장(이벤트광장)은 설치 금지 구역, 한 사람당 동시에 지뢰 4 · C4 3 · 시한폭탄 2개
// · 폭발 피해: 거리에 따라 줄고(가까울수록 훨씬 셈), 건물에 가려지면 1/4. 차도 같은 규칙. 판정은 방장(서버 방이면 서버가 개수·빈도·위치 검사)
// · 나가면 그 사람이 설치한 지뢰·C4·시한폭탄은 모두 사라진다
const BLAST = {
  CAP: { mine: 4, c4: 3, tb: 2 }, INV_CAP: { grenade: 10, tbomb: 3, mine: 6, c4: 4 }, KEY: { g: 'grenade', tb: 'tbomb', mine: 'mine', c4: 'c4' },
  NAME: { g: '수류탄', tb: '시한폭탄', mine: '지뢰', c4: 'C4 폭약' }, ARM: { mine: 3, c4: 1.5 }, DET_RANGE: 150,
  _safe: null,
  safeList() {
    if (this._safe) return this._safe; const L = [{ x: 0, z: 52, r: 40, n: '이벤트광장(처음 나타나는 곳)' }];
    try { for (const f of FACILITIES) if (f.type === 'hospital' || f.type === 'police') L.push({ x: f.x, z: f.z, r: 45, n: f.type === 'hospital' ? '병원' : '경찰서' }); } catch (e) { }
    return (this._safe = L);
  },
  safeAt(x, z) { for (const s of this.safeList()) if (Math.hypot(x - s.x, z - s.z) < s.r) return s.n; return null; },
  lic() { return typeof WORK !== 'undefined' && WORK.cert && !!WORK.cert.blast; },
  // 폭발 지점 → 대상 사이가 건물로 막혔나 (보이는 것만 그리기에 쓰는 건물 상자 재사용)
  blocked(x, y, z, tx, ty, tz) { try { if (typeof VIS === 'undefined') return false; VIS.build(); return VIS.seg(x, y, z, tx, ty, tz); } catch (e) { return false; } },
  // 피해 배율: 거리에 따라 (1 - d/R)^1.5 · 가려지면 1/4
  k(x, y, z, tx, ty, tz, R) { const d = Math.hypot(tx - x, (ty - y) * 0.6, tz - z); if (d >= R) return 0; let k = Math.pow(1 - d / R, 1.5); if (d > 1.5 && this.blocked(x, y + 0.6, z, tx, ty + 1, tz)) k *= 0.25; return k; },
  mine(by, k) { return GRENADE.list.filter(g => g.by === by && g.k === k).length; },
};
Object.assign(INV_NAME, { tbomb: '⏲️ 시한폭탄', mine: '🧨 지뢰', c4: '🧱 C4 폭약' });
CRIMES.explosive = { name: '불법 폭발물 설치', s: 120, f: 40000, c: 2 };
CERTS.blast = { n: '화약류 취급 면허', fee: 200000, job: null, clean: true, use: '총포사에서 수류탄·시한폭탄·지뢰·C4 구매 가능 (전과가 생기면 취소)', Q: [
  ['폭발물은 어디에 보관해야 할까?', ['잠금장치가 있는 전용 보관함', '차 트렁크', '집 거실'], 0],
  ['사람이 많은 곳에서 폭발물을 쓰면?', ['불법이고 처벌받는다', '조심하면 괜찮다', '밤에는 괜찮다'], 0],
  ['불발된 폭발물을 발견하면?', ['가까이 가지 않고 경찰에 신고한다', '직접 들어서 옮긴다', '발로 차 본다'], 0],
  ['지뢰를 설치하면 안 되는 곳은?', ['병원·경찰서·사람이 다니는 곳', '아무 데나 괜찮다', '도로 위만 괜찮다'], 0],
  ['폭발 반경 밖으로 피할 때 가장 안전한 것은?', ['단단한 건물 뒤로 숨는다', '폭발물을 바라보고 선다', '차 안에 그냥 있는다'], 0],
  ['면허가 취소되는 경우는?', ['폭발물로 범죄를 저질렀을 때', '시험을 한 번 떨어졌을 때', '비 오는 날'], 0],
] };
// 자격증 창: 직업과 상관없는 면허도 보이게 · 전과가 있으면 화약류 면허는 응시 불가
{
  const o = WORK.certOpen; WORK.certOpen = function () {
    const om = UI.openMenu; UI.openMenu = function (t, d, items) { UI.openMenu = om; if (Array.isArray(items)) for (const it of items) { if (/^화약류 취급 면허/.test(it.t)) { const has = WORK.cert.blast; it.d = has ? CERTS.blast.use : `필기 5문제 중 4개 이상 · ${CERTS.blast.use}`; if (!has && JOBS.criminal()) { it.dis = true; it.disMsg = '전과가 있으면 응시할 수 없다'; } } } return om.apply(this, arguments); };
    try { return o.apply(this, arguments); } catch (e) { UI.openMenu = om; throw e; }
  };
}
// 폭발물 범죄로 처벌되면 면허 취소
{ const c = JOBS.crime; JOBS.crime = function (kind) { const r = c.apply(this, arguments); if ((kind === 'bomb' || kind === 'explosive') && WORK.cert && WORK.cert.blast && !ADMIN.on) { delete WORK.cert.blast; toast('📛 폭발물 범죄로 화약류 취급 면허가 취소됐다', 4500); } return r; }; }
// 체포·수감: 폭발물 전부 압수
{ const p = LAW.penalize; LAW.penalize = function (s) { const r = p.apply(this, arguments); const lost = []; for (const [k, n] of [['tbomb', '시한폭탄'], ['mine', '지뢰'], ['c4', 'C4']]) if ((ME.inv[k] | 0) > 0) { lost.push(`${n} ${ME.inv[k] | 0}개`); ME.inv[k] = 0; } for (const g of GRENADE.list.slice()) if (g.by === ME.id && g.k !== 'g') GRENADE.remove(g, true); if (lost.length) toast('🚔 폭발물 압수: ' + lost.join(' · '), 4000); return r; }; }
// 총포사: 면허 없으면 폭발물은 못 산다 · C4 추가 · 들고 다닐 수 있는 개수 제한
{
  const o = UI.openGun; UI.openGun = function () {
    const om = UI.openMenu; UI.openMenu = function (t, d, items) {
      UI.openMenu = om; const lic = BLAST.lic(), inv = ME.inv, C = BLAST.INV_CAP;
      if (Array.isArray(items)) {
        const fix = (re, key, extra, add) => { const it = items.find(x => re.test(x.t)); if (!it) return; it.d += extra;
          if (!lic) { it.dis = true; it.disMsg = '화약류 취급 면허가 필요하다 (폰 > 일 > 자격증)'; it.d = '🔒 면허 필요 · ' + it.d; }
          else if ((inv[key] | 0) + add > C[key]) { it.dis = true; it.disMsg = `최대 ${C[key]}개까지 가지고 다닐 수 있다`; } };
        fix(/^수류탄/, 'grenade', ` · 최대 ${C.grenade}개`, 3); fix(/^시한폭탄/, 'tbomb', ` · 최대 ${C.tbomb}개`, 1); fix(/^지뢰/, 'mine', ` · 최대 ${C.mine}개`, 1 + 1);
        const c4 = { ic: '', t: 'C4 폭약 1개', p: 25000, d: `C 키(폰: 💣) 설치 · 차에 붙일 수 있다 · Y 키로 150m 안에서 원격 기폭 · 보유 ${inv.c4 | 0}개`, stay: true, fn: () => { inv.c4 = Math.min(C.c4, (inv.c4 | 0) + 1); UI.updateInv && UI.updateInv(); UI.openGun(); return true; } };
        if (!lic) { c4.dis = true; c4.disMsg = '화약류 취급 면허가 필요하다 (폰 > 일 > 자격증)'; c4.d = '🔒 면허 필요 · ' + c4.d; } else if ((inv.c4 | 0) >= C.c4) { c4.dis = true; c4.disMsg = `최대 ${C.c4}개까지`; }
        const i = items.findIndex(x => /^지뢰/.test(x.t)); items.splice(i >= 0 ? i + 1 : items.length, 0, c4);
        if (!lic) d = (d || '') + ' · 폭발물은 화약류 취급 면허가 있어야 산다';
      }
      return om.call(this, t, d, items);
    };
    try { return o.apply(this, arguments); } finally { UI.openMenu = om; }
  };
}

// ---------- 모양 ----------
const BLASTM = {
  g: null,
  init() {
    if (this.g) return; const S = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h), Cy = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n), B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
    const M = (c, r = 0.6, m = 0.2, e) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: e || 0x000000 });
    this.g = { body: S(0.075, 12, 10), lever: B(0.02, 0.1, 0.03), ring: new THREE.TorusGeometry(0.025, 0.006, 6, 12), cap: Cy(0.03, 0.03, 0.04, 10),
      disc: Cy(0.26, 0.3, 0.07, 18), plate: Cy(0.12, 0.12, 0.03, 14), stick: Cy(0.035, 0.035, 0.26, 10), clock: B(0.12, 0.05, 0.08), brick: B(0.24, 0.07, 0.15), wire: Cy(0.006, 0.006, 0.2, 5), led: S(0.018, 6, 4) };
    this.m = { olive: M(0x4a5a32, 0.55, 0.2), metal: M(0x8a8c90, 0.35, 0.8), mine: M(0x3e4232, 0.8, 0.25), plate: M(0x2a2c24, 0.7, 0.3), dyn: M(0xb8432a, 0.7, 0.05), tape: M(0x1d1d1f, 0.6, 0.1), clock: M(0x111111, 0.4, 0.2), c4: M(0xcfc6a4, 0.85, 0.02), red: M(0xc02020, 0.5), blue: M(0x2040c0, 0.5), yel: M(0xd0b020, 0.5) };
  },
  make(k) {
    this.init(); const G = this.g, Mt = this.m, root = new THREE.Group(); const add = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; root.add(o); return o; };
    let led = null;
    if (k === 'g') { add(G.body, Mt.olive).scale.set(1, 1.2, 1); add(G.cap, Mt.metal, 0, 0.1, 0); add(G.lever, Mt.metal, 0.04, 0.07, 0, 0, 0, -0.35); add(G.ring, Mt.metal, -0.04, 0.12, 0, 0, Math.PI / 2, 0); }
    else if (k === 'mine') { add(G.disc, Mt.mine, 0, 0.03, 0); add(G.plate, Mt.plate, 0, 0.08, 0); led = add(G.led, new THREE.MeshBasicMaterial({ color: 0x553300 }), 0.17, 0.08, 0); }
    else if (k === 'tb') { for (let i = -1; i <= 1; i++) add(G.stick, Mt.dyn, i * 0.072, 0.04, 0, 0, 0, Math.PI / 2); add(B_(0.24, 0.015, 0.09), Mt.tape, 0, 0.04, 0.0); add(G.clock, Mt.clock, 0, 0.1, 0); add(G.wire, Mt.red, 0.05, 0.08, 0.04, 0.6, 0, 1.2); add(G.wire, Mt.blue, -0.05, 0.08, 0.04, 0.6, 0, -1.2); led = add(G.led, new THREE.MeshBasicMaterial({ color: 0x330000 }), 0.04, 0.13, 0.03); }
    else { add(G.brick, Mt.c4, 0, 0.035, 0); add(B_(0.25, 0.02, 0.03), Mt.tape, 0, 0.045, 0.04); add(B_(0.25, 0.02, 0.03), Mt.tape, 0, 0.045, -0.04); add(B_(0.07, 0.035, 0.05), Mt.clock, 0.05, 0.085, 0); add(G.wire, Mt.red, -0.03, 0.08, 0.02, 0, 0, 1.3); add(G.wire, Mt.yel, -0.03, 0.08, -0.02, 0, 0, 1.4); led = add(G.led, new THREE.MeshBasicMaterial({ color: 0x002200 }), 0.07, 0.11, 0); }
    root.userData.led = led; return root;
  },
};
const _B_cache = new Map(); function B_(x, y, z) { const k = x + '|' + y + '|' + z; let g = _B_cache.get(k); if (!g) _B_cache.set(k, g = new THREE.BoxGeometry(x, y, z)); return g; }

// ---------- 폭발 효과: 충격파 고리 · 그을음 · 화면 흔들림 ----------
const BLASTFX = {
  rings: [], marks: [], mi: 0,
  init() {
    if (this.rings.length) return;
    const rg = new THREE.RingGeometry(0.85, 1, 48); rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; m.frustumCulled = true; scene.add(m); this.rings.push({ m, t: 9 }); }
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const gr = x.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(10,8,6,.92)'); gr.addColorStop(0.55, 'rgba(25,20,16,.6)'); gr.addColorStop(1, 'rgba(30,25,20,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.4})`; const a = Math.random() * 6.28, r = 20 + Math.random() * 40; x.fillRect(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 3, 3); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.visible = false; m.renderOrder = 1; scene.add(m); this.marks.push({ m, t: 99 }); }
  },
  go(x, y, z, R) {
    this.init(); const r = this.rings.find(q => q.t > 0.6) || this.rings[0]; r.t = 0; r.R = R * 1.6; r.m.position.set(x, y + 0.25, z); r.m.visible = true;
    const fl = floorAt(x, z, y + 0.5); if (Math.abs(fl - y) < 2.5) { const k = this.marks[this.mi++ % this.marks.length]; k.t = 0; k.m.position.set(x, fl + 0.04, z); k.m.scale.setScalar(R * 0.75); k.m.rotation.y = Math.random() * 6.28; k.m.visible = true; }
    for (let i = 0; i < 14; i++) { const a = rnd(0, TAU), s = rnd(4, 12); FX.emit(false, x, y + 0.3, z, Math.cos(a) * s, rnd(4, 12), Math.sin(a) * s, rnd(0.8, 1.6), 0.12, 0.1, 0.18, 0.15, 0.12, 1, 18, 0.2); } // 흙·파편
    const cp = camera.position, d = Math.hypot(cp.x - x, cp.y - y, cp.z - z); if (d < R * 7) CAM.shake = Math.min(1.1, CAM.shake + (1 - d / (R * 7)) * (BLAST.blocked(x, y + 1, z, cp.x, cp.y, cp.z) ? 0.4 : 0.9));
  },
  tick(dt) {
    for (const r of this.rings) { if (r.t > 0.6) continue; r.t += dt; const k = r.t / 0.6; r.m.scale.setScalar(0.5 + r.R * k); r.m.material.opacity = 0.75 * (1 - k); if (r.t > 0.6) r.m.visible = false; }
    for (const m of this.marks) { if (m.t > 45) continue; m.t += dt; m.m.material.opacity = m.t < 0.3 ? m.t / 0.3 * 0.85 : m.t > 35 ? 0.85 * (45 - m.t) / 10 : 0.85; if (m.t > 45) m.m.visible = false; }
  },
};

// ---------- 넓은 범위 피해: 거리 감쇠 + 건물에 가려지면 덜 ----------
damageArea = function (x, y, z, r, dmg, by) {
  const K = (tx, ty, tz) => BLAST.k(x, y, z, tx, ty, tz, r);
  if (!G.isHost && by !== ME.id) { if (!ME.dead) { const k = K(ME.x, ME.y, ME.z); if (k > 0) { ME.takeDamage(dmg * k, 'boom'); ME.knock((ME.x - x) * k * 2, (ME.z - z) * k * 2); } } return; }
  const from = by || 'n';
  if (!ME.dead) { const k = K(ME.x, ME.y, ME.z); if (k > 0) { const d = Math.hypot(ME.x - x, ME.z - z) || 1; ME.takeDamage(dmg * k, from); if (!ME.vehicle) ME.knock((ME.x - x) / d * k * 9, (ME.z - z) / d * k * 9); } }
  if (G.isHost) {
    for (const p of PEDS) { if (p.state === 'dead' || p.state === 'parked') continue; const k = K(p.x, p.y, p.z); if (k > 0) pedDamage(p, dmg * k, from, { kind: 'gun' }); }
    for (const a of ANIMALS) { const k = K(a.x, a.y || 0, a.z); if (k > 0) animalDamage(a, dmg * k, from); }
    for (const [id, rp] of G.players) { if (id === ME.id || from === id || !sameSpace(rp)) continue; const k = K(rp.x, rp.y, rp.z); if (k > 0) sendDmg({ t: 'dmg', to: id, amt: Math.round(dmg * k), from, k: 'boom', w: 'boom' }); }
  }
  for (const v of vehicles.values()) { if (v.ctrl !== 'local') continue; const d = Math.hypot(v.x - x, v.z - z); if (d < 0.5 || d > r + 2) continue; const k = BLAST.k(x, y, z, v.x, v.y, v.z, r + 2); if (k > 0) v.damage(dmg * 6 * k, by); }
};

// ---------- 수류탄·폭탄 본체 바꾸기 ----------
Object.assign(GRENADE.KIND, { g: { t: 3, R: 8, D: 150 }, tb: { t: 8, R: 11, D: 240 }, mine: { t: 1e9, R: 6.5, D: 200 }, c4: { t: 1e9, R: 10, D: 260 } });
GRENADE.can = function (k) {
  if (!G.started || ME.dead || ME.jail || INTERIOR.cur || winOpen()) return false;
  if (ME.vehicle && ME.seat === 'd') { toast('🚗 운전 중에는 쓸 수 없다 — 동승자가 던져야 한다'); return false; }
  const key = BLAST.KEY[k]; if ((ME.inv[key] | 0) <= 0) { toast(`${BLAST.NAME[k]}이(가) 없다 — 총포사에서 산다 (화약류 취급 면허 필요)`); return false; }
  if (k !== 'g') { const a = anchorOf(ME), s = BLAST.safeAt(a.x, a.z); if (s && !ADMIN.on) { toast(`🚫 ${s} 주변은 폭발물 설치 금지 구역이다`); return false; } const cap = BLAST.CAP[k]; if (cap && BLAST.mine(ME.id, k) >= cap) { toast(`${BLAST.NAME[k]}은(는) 한 번에 ${cap}개까지 설치할 수 있다`); return false; } }
  return G.t >= this.cool;
};
GRENADE.throw = function (k = 'g') {
  if (!this.can(k)) return; const key = BLAST.KEY[k]; this.cool = G.t + 0.9; ME.inv[key]--; UI.updateInv && UI.updateInv();
  const { a, fx, fz, up } = this.origin(); const id = ME.id + '_' + (++this.seq);
  const o = { id, k, x: a.x + fx * 0.6, y: a.y + 1.7, z: a.z + fz * 0.6, vx: fx * 17 + (ME.vx || 0), vy: up * 11, vz: fz * 17 + (ME.vz || 0), by: ME.id };
  if (ME.vehicle) { const v = ME.vehicle; o.vx += Math.sin(v.yaw) * v.speed; o.vz += Math.cos(v.yaw) * v.speed; }
  this.spawn(o); NET.send({ t: 'nade', o }); ME.action = 'shoot'; ME.actionT = 0; sfx('whoosh'); BLAST.witness(k);
  toast(k === 'g' ? '💣 수류탄 — 3초 뒤 폭발' : '⏲️ 시한폭탄 — 8초 뒤 폭발 (닿은 차·땅에 붙는다)', 1800);
};
// 지뢰·C4는 발밑(앞)에 놓는다. C4는 3m 안의 차가 있으면 그 차에 붙인다
GRENADE.place = function (k) {
  if (ME.vehicle) { toast('차 안에서는 설치할 수 없다'); return; } if (!this.can(k)) return;
  const fx = Math.sin(ME.yaw), fz = Math.cos(ME.yaw); let x = ME.x + fx * 0.8, z = ME.z + fz * 0.8; const s = BLAST.safeAt(x, z); if (s && !ADMIN.on) { toast(`🚫 ${s} 주변은 설치 금지 구역이다`); return; }
  this.cool = G.t + 0.9; ME.inv[BLAST.KEY[k]]--; UI.updateInv && UI.updateInv();
  const o = { id: ME.id + '_' + (++this.seq), k, x, y: ME.y + 0.3, z, vx: 0, vy: 0, vz: 0, by: ME.id };
  this.spawn(o); const g = this.list[this.list.length - 1];
  if (k === 'c4') { for (const v of vehicles.values()) { if (v.dead) continue; const d = Math.hypot(v.x - ME.x, v.z - ME.z); if (d < 3.2) { g.x = v.x + (ME.x - v.x) * 0.45; g.z = v.z + (ME.z - v.z) * 0.45; g.y = v.y + 0.55; o.x = g.x; o.z = g.z; o.y = g.y; o.sv = v.id; this.stickTo(g, v); toast(`🧱 C4를 ${v.M.name || '차'}에 붙였다`, 1600); break; } } }
  NET.send({ t: 'nade', o }); ME.action = 'shoot'; ME.actionT = 0; sfx('build'); BLAST.witness(k);
  toast(k === 'mine' ? '🧨 지뢰 설치 — 3초 뒤 작동 (가까이 가면 터진다)' : '🧱 C4 설치 — Y 키(폰: 💣)로 기폭 · 150m 안에서', 2600);
};
GRENADE.plant = function () { this.place('mine'); };
// 원격 기폭: 내 C4 전부 (거리 안의 것만)
GRENADE.det = function () {
  if (!G.started || ME.dead) return; const a = anchorOf(ME); const L = this.list.filter(g => g.by === ME.id && g.k === 'c4');
  if (!L.length) { toast('설치한 C4가 없다'); return; }
  const ok = L.filter(g => g.age > BLAST.ARM.c4 && Math.hypot(g.x - a.x, g.z - a.z) <= BLAST.DET_RANGE); if (!ok.length) { toast(L.some(g => g.age <= BLAST.ARM.c4) ? 'C4가 아직 준비 중이다' : `C4가 너무 멀다 (${BLAST.DET_RANGE}m 안에서만 기폭)`); return; }
  sfx('ui'); const ids = ok.map(g => g.id); NET.send({ t: 'c4det', ids }); for (const id of ids) this.remoteBoom(id, true);
};
GRENADE.remove = function (g, quiet) { const i = this.list.indexOf(g); if (i < 0) return; scene.remove(g.m); this.list.splice(i, 1); if (!quiet) FX.smoke(g.x, g.y, g.z, 0.3, 0.5); };
GRENADE.remoteBoom = function (id, force) { const i = this.list.findIndex(g => g.id === id); if (i >= 0) { const g = this.list[i]; scene.remove(g.m); this.list.splice(i, 1); this.boom(g); } };
const _stick = GRENADE.stickTo; GRENADE.stickTo = function (g, v) { if (!v) return _stick.call(this, g); g.stick = { v, ox: g.x - v.x, oy: g.y - v.y, oz: g.z - v.z, yaw: v.yaw }; return true; };
GRENADE.spawn = function (o) {
  if (o.id && this.list.some(g => g.id === o.id)) return; const k = ['g', 'tb', 'mine', 'c4'].includes(o.k) ? o.k : 'g'; o.k = k; const K = this.KIND[k];
  if (this.list.length > 80) return; // 전체 상한 (과부하 방지)
  const m = BLASTM.make(k); m.position.set(o.x, o.y, o.z); scene.add(m); const g = Object.assign({ t: K.t, m, age: 0, stick: null }, o); this.list.push(g);
  if (o.sv != null) { let v = vehicles.get(o.sv); if (!v) for (const q of vehicles.values()) if (String(q.id) === String(o.sv)) { v = q; break; } if (v) this.stickTo(g, v); }
  if (k === 'tb') { const s = textSprite('8', '#ff4040', 'rgba(0,0,0,.6)', 40); s.scale.set(0.5, 0.25, 1); s.position.y = 0.45; m.add(s); g._lab = s; g._ls = -1; }
};
const _upd = GRENADE.update; { const mp = GRENADE.minePressed; GRENADE.minePressed = function (g) { return g.age > BLAST.ARM.mine && mp.call(this, g); }; }
GRENADE.update = function (dt) {
  _upd.call(this, dt); BLASTFX.tick(dt);
  for (const g of this.list) {
    if (g._lab) { const s = Math.max(0, Math.ceil(g.t)); if (s !== g._ls) { g._ls = s; const ns = textSprite(String(s), '#ff4040', 'rgba(0,0,0,.6)', 40); const om = g._lab.material.map; g._lab.material.map = ns.material.map; g._lab.material.needsUpdate = true; om && om.dispose(); ns.material.dispose(); } }
    const led = g.m.userData.led; if (!led || (g.k !== 'mine' && g.k !== 'c4')) continue; const armed = g.age > BLAST.ARM[g.k];
    const on = Math.sin(G.t * (armed ? 0.7 : 5) * 6.28) > 0.4; led.material.color.setHex(on ? (armed ? (g.k === 'c4' ? 0x20ff40 : 0xff2020) : 0xffaa00) : 0x110800);
    if (armed && !g._armed) { g._armed = true; if (g.by === ME.id) { sfx('ui', g.x, g.z, 0.5); toast(`${g.k === 'mine' ? '🧨 지뢰' : '🧱 C4'} 작동 시작`, 1200); } }
  }
};
// 폭발: 불꽃·소리·충격파·그을음·흔들림 + 거리·가림 피해
GRENADE.boom = function (g) {
  const K = this.KIND[g.k] || this.KIND.g, R = K.R, DMG = K.D;
  FX.explosion(g.x, g.y, g.z, g.k === 'g' ? 0.9 : g.k === 'c4' ? 1.4 : 1.2); sfx('explode', g.x, g.z); try { BLASTFX.go(g.x, g.y, g.z, R); } catch (e) { }
  if (g.by === ME.id && PEDS.some(q => q.state !== 'dead' && q.state !== 'parked' && q.kind !== 'gangA' && q.kind !== 'gangB' && Math.hypot(q.x - g.x, q.z - g.z) < R + 15)) JOBS.crime('bomb', true);
  if (G.isHost || !G.online) { damageArea(g.x, g.y, g.z, R, DMG, g.by); return; }
  if (g.by === ME.id && !ME.dead) { const k = BLAST.k(g.x, g.y, g.z, ME.x, ME.y, ME.z, R); if (k > 0) { const dm = Math.hypot(ME.x - g.x, ME.z - g.z) || 1; ME.takeDamage(DMG * k, 'boom', 'boom'); ME.knock((ME.x - g.x) / dm * k * 9, (ME.z - g.z) / dm * k * 9); } }
  for (const v of vehicles.values()) { if (v.ctrl !== 'local') continue; const k = BLAST.k(g.x, g.y, g.z, v.x, v.y, v.z, R + 2); if (k > 0 && Math.hypot(v.x - g.x, v.z - g.z) > 0.5) v.damage(DMG * 6 * k, g.by); }
};
// 설치·사용을 누가 봤나 → 도시에서는 불법 (경찰이 60m 안 · 시민이 25m 안에서 보면 범죄 기록 + 수배)
BLAST.witness = function (k) {
  if (ADMIN.on || k === 'g' && !G.online) { } const a = anchorOf(ME); let seen = false, cop = false;
  for (const p of PEDS) { if (p.state === 'dead' || p.state === 'parked') continue; const d = Math.hypot(p.x - a.x, p.z - a.z); if (p.kind === 'police' && d < 60) { cop = seen = true; break; } if (d < 25 && p.kind !== 'gangA' && p.kind !== 'gangB') seen = true; }
  if (k !== 'g' && seen) { JOBS.crime('explosive'); addWanted(cop ? 2 : 1); toast(cop ? '🚨 경찰이 폭발물 설치를 봤다!' : '👀 누군가 폭발물 설치를 봤다 — 신고됐다', 3000); }
  else if (k === 'g' && cop) addWanted(1);
};
// 방장(서버 방은 서버도): 남이 보낸 설치·기폭이 규칙에 맞나
GRENADE.hostOk = function (m, f) {
  if (m.t === 'nade') { const o = m.o; if (!o || !['g', 'tb', 'mine', 'c4'].includes(o.k)) return false; const rp = G.players.get(f); if (rp && Math.hypot((+o.x || 0) - rp.x, (+o.z || 0) - rp.z) > 40) return false;
    if (o.k !== 'g') { if (BLAST.safeAt(+o.x, +o.z)) return false; const cap = BLAST.CAP[o.k]; if (cap && BLAST.mine(f, o.k) >= cap) return false; } return true; }
  if (m.t === 'c4det') { if (!Array.isArray(m.ids) || m.ids.length > 3) return false; const rp = G.players.get(f); for (const id of m.ids) { const g = this.list.find(q => q.id === id); if (!g || g.by !== f || g.k !== 'c4') return false; if (rp && Math.hypot(g.x - rp.x, g.z - rp.z) > BLAST.DET_RANGE + 20) return false; } return true; }
  return true;
};
// 나간 사람이 설치한 것은 치운다
{ const r = removeRemote; removeRemote = function (id) { for (const g of GRENADE.list.slice()) if (g.by === id && g.k !== 'g') GRENADE.remove(g, true); return r.apply(this, arguments); }; }

// ---------- 조작: PC 키 C 설치 · Y 기폭 / 폰 💣 단추 ----------
addEventListener('keydown', e => {
  if (!G.started || e.repeat || winOpen() || (typeof PHOTO !== 'undefined' && PHOTO.on)) return; const t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA') return;
  const k = (e.key || '').toLowerCase(); if (k === 'c' && !ME.vehicle) GRENADE.place('c4'); else if (k === 'y') GRENADE.det();
});
const BOMBUI = {
  init() {
    if (this.b || !IS_TOUCH) return; const T = document.getElementById('touch'); if (!T) return;
    const b = this.b = document.createElement('button'); b.id = 'tBomb'; b.type = 'button'; b.textContent = '폭탄'; b.setAttribute('aria-label', '폭발물'); T.appendChild(b);
    const p = this.p = document.createElement('div'); p.id = 'tBombP'; p.className = 'hidden'; T.appendChild(p);
    b.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); this.toggle(); }, { passive: false }); b.addEventListener('click', e => { e.preventDefault(); this.toggle(); });
  },
  opts() { const i = ME.inv, mine = GRENADE.list.some(g => g.by === ME.id && g.k === 'c4'); return [['g', `수류탄 ${i.grenade | 0}`, (i.grenade | 0) > 0, () => GRENADE.throw('g')], ['tb', `시한폭탄 ${i.tbomb | 0}`, (i.tbomb | 0) > 0, () => GRENADE.throw('tb')], ['mine', `지뢰 ${i.mine | 0}`, (i.mine | 0) > 0 && !ME.vehicle, () => GRENADE.place('mine')], ['c4', `C4 ${i.c4 | 0}`, (i.c4 | 0) > 0 && !ME.vehicle, () => GRENADE.place('c4')], ['det', '기폭', mine, () => GRENADE.det()]]; },
  toggle() {
    const p = this.p; if (!p.classList.contains('hidden')) { p.classList.add('hidden'); return; } p.textContent = '';
    for (const [k, t, on, fn] of this.opts()) { if (!on) continue; const x = document.createElement('button'); x.type = 'button'; x.textContent = t; if (k === 'det') x.className = 'det'; x.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); p.classList.add('hidden'); fn(); }, { passive: false }); x.addEventListener('click', e => { e.preventDefault(); p.classList.add('hidden'); fn(); }); p.appendChild(x); }
    if (p.children.length) p.classList.remove('hidden');
  },
  tick() {
    this.init(); if (!this.b) return; const i = ME.inv, has = (i.grenade | 0) + (i.tbomb | 0) + (i.mine | 0) + (i.c4 | 0) > 0 || GRENADE.list.some(g => g.by === ME.id && g.k === 'c4');
    this.b.style.display = has && G.started ? '' : 'none'; if (!has) this.p.classList.add('hidden');
    // 오른쪽 동작 단추들 맨 위에 둔다 (왼쪽 조이스틱 영역과 겹치지 않게)
    if (has) { let top = 1e9, right = 0; for (const id of ['tRun', 'tAim', 'tFire', 'tJump', 'tUse', 'tCar']) { const e = document.getElementById(id); if (!e) continue; const r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).display === 'none') continue; if (r.top < top) top = r.top; if (r.right > right) right = r.right; }
      if (top < 1e9) { const x = Math.round(right - 44), y = Math.max(70, Math.round(top - 54)); this.b.style.left = x + 'px'; this.b.style.top = y + 'px'; this.p.style.left = ''; this.p.style.right = Math.round(innerWidth - x + 8) + 'px'; this.p.style.top = y + 'px'; this.p.style.justifyContent = 'flex-end'; } }
  },
};
{
  const st = document.createElement('style'); st.textContent = `
#tBomb{position:fixed;width:44px;height:44px;border-radius:50%;border:2px solid rgba(255,255,255,.35);background:rgba(120,30,20,.85);color:#fff;font:800 12px 'Noto Sans KR',sans-serif;pointer-events:auto;z-index:8;box-shadow:0 3px 10px rgba(0,0,0,.4)}
#tBombP{position:fixed;display:flex;gap:6px;pointer-events:auto;z-index:9;flex-wrap:wrap;max-width:calc(100vw - 16px)}
#tBombP.hidden{display:none}
#tBombP button{min-height:44px;padding:0 12px;border-radius:12px;border:1px solid rgba(255,255,255,.3);background:rgba(16,20,30,.9);color:#fff;font:800 13px 'Noto Sans KR',sans-serif}
#tBombP button.det{background:#b0261c;border-color:#ff8a7a}`;
  document.head.appendChild(st);
  setInterval(() => { try { BOMBUI.tick(); } catch (e) { } }, 400);
}
if (window.__SBC) Object.assign(window.__SBC, { BLAST, BLASTFX, BOMBUI, GRENADE, WORK, CERTS, damageArea: (...a) => damageArea(...a) });
