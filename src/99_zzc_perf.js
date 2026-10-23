// 웨이브4 (a) 저사양 성능: 렌더 직전에만 먼 차량/작은 장식을 숨기고 렌더 후 원래대로 복구 (게임 로직의 visible 상태는 건드리지 않음)
const PERF = {
  on: true, _list: [], _scanT: -99, _hid: [], _last: { calls: 0 },
  // [차량 전체 숨김, 차량 작은 부품 숨김, 작은 장식 숨김, 문 표시 링] 거리 (품질별)
  D: [[95, 40, 120, 70], [150, 70, 200, 110], [260, 120, 400, 180], [400, 180, 600, 260]],
  AD: [[55, 130, 8], [90, 200, 14], [170, 260, 40], [170, 260, 80]],
  small(o) { const g = o.geometry; if (!g) return 99; if (!g.boundingSphere) g.computeBoundingSphere(); const s = o.getWorldScale ? o.getWorldScale(PERF._v || (PERF._v = new THREE.Vector3())) : null; return g.boundingSphere.radius * (s ? Math.max(s.x, s.y, s.z) : 1); },
  scan() {
    // 정적인 작은 장식 메시(인스턴스/캐릭터/차량 제외) 목록 갱신
    const skip = new Set(); for (const v of vehicles.values()) if (v.mesh) skip.add(v.mesh);
    for (const p of (typeof PEDS !== 'undefined' ? PEDS : [])) if (p.char && p.char.root) skip.add(p.char.root);
    if (typeof ME !== 'undefined' && ME.char) skip.add(ME.char.root);
    if (G.players) for (const rp of G.players.values()) if (rp.char && rp.char.root) skip.add(rp.char.root);
    const L = []; const ring = new Set(typeof DOOR_RINGS !== 'undefined' ? DOOR_RINGS : []);
    for (const c of scene.children) {
      if (skip.has(c) || c.isLight || c.isCamera || c.isSprite) continue;
      if (ring.has(c)) { L.push({ o: c, x: c.position.x, z: c.position.z, k: 3 }); continue; }
      if (c.isMesh && !c.isInstancedMesh && !c.isSkinnedMesh) { const r = PERF.small(c); if (r < 3) L.push({ o: c, x: c.position.x, z: c.position.z, k: 2 }); }
      else if (c.isGroup || (c.type === 'Object3D')) {
        // 작은 그룹(벤치, 표지판 등)은 통째로
        let rmax = 0, n = 0; c.traverse(m => { if (m.isMesh) { n++; if (m.isInstancedMesh) rmax = 99; else rmax = Math.max(rmax, PERF.small(m) + m.position.length()); } });
        if (n && rmax < 4) L.push({ o: c, x: c.position.x, z: c.position.z, k: 2 });
      }
    }
    PERF._list = L;
  },
  vparts(v) {
    if (v._lodSmall) return v._lodSmall; const a = [];
    v.mesh.traverse(m => { if (m !== v.mesh && m.isMesh && PERF.small(m) < 0.55) a.push(m); }); return (v._lodSmall = a);
  },
  before(cam) {
    PERF._hid.length = 0; if (!PERF.on || typeof G === 'undefined' || !G.started) return;
    const D = PERF.D[G.quality] || PERF.D[0]; const cx = cam.position.x, cz = cam.position.z, H = PERF._hid;
    const hide = o => { if (o.visible) { o.visible = false; H.push(o); } };
    const t = performance.now(); if (t - PERF._scanT > 4000) { PERF._scanT = t; try { PERF.scan(); } catch (e) { PERF._list = []; } }
    const f2 = D[0] * D[0], m2 = D[1] * D[1];
    for (const v of vehicles.values()) {
      if (!v.mesh || !v.mesh.visible || v.driver === ME.id || v === ME.vehicle) continue;
      const dx = v.mesh.position.x - cx, dz = v.mesh.position.z - cz, d2 = dx * dx + dz * dz;
      if (d2 > f2 && !(v.kind === 'heli' && v.y > 20)) { hide(v.mesh); if (v.npcDriver && v.npcDriver.root) hide(v.npcDriver.root); }
      else if (d2 > m2) { for (const p of PERF.vparts(v)) hide(p); }
    }
    // 동물: 저사양에서는 가까운 작은 동물만 몇 마리 그린다 (부위가 많아 드로우콜이 크다)
    if (typeof ANIMALS !== 'undefined') {
      const AD = PERF.AD[G.quality] || PERF.AD[0], near = [];
      for (const a of ANIMALS) { if (!a.obj || !a.obj.root.visible) continue; const dx = a.x - cx, dz = a.z - cz, d = Math.sqrt(dx * dx + dz * dz);
        if (d > (a._big ? AD[1] : AD[0])) hide(a.obj.root); else if (!a._big && a.state !== 'follow') near.push([d, a]); }
      if (near.length > AD[2]) { near.sort((p, q) => p[0] - q[0]); for (let i = AD[2]; i < near.length; i++) hide(near[i][1].obj.root); }
    }
    const s2 = D[2] * D[2], r2 = D[3] * D[3];
    for (const e of PERF._list) { const dx = e.x - cx, dz = e.z - cz, d2 = dx * dx + dz * dz; if (d2 > (e.k === 3 ? r2 : s2)) hide(e.o); }
  },
  after() { const H = PERF._hid; for (let i = 0; i < H.length; i++) H[i].visible = true; H.length = 0; },
  init() {
    if (typeof renderer === 'undefined' || !renderer || renderer === PERF._r) return; PERF._r = renderer;
    const R = renderer, orig = R.render.bind(R);
    R.render = function (sc, cam) {
      if (sc !== scene || !cam || !cam.isPerspectiveCamera) return orig(sc, cam);
      try { PERF.before(cam); } catch (e) { PERF.after(); }
      try { orig(sc, cam); } finally { PERF.after(); PERF._last.calls = R.info.render.calls; }
      if (typeof REC !== 'undefined' && REC._snapNow) { REC._snapNow = false; try { SOCIAL.addPhoto(); } catch (e) { } } // 렌더 직후에 찍어야 화면이 비지 않는다
    };
  },
};
PERF.init(); setInterval(PERF.init, 1000);
if (window.__SBC) Object.assign(window.__SBC, { PERF, DOOR_RINGS });
