// ---- 손: 주먹 쥐기 + 두 손으로 총 잡기 ----
// 맨손으로 싸울 때(주먹질·막기·주먹질 직후) 손가락을 말아 주먹을 쥐고, 권총을 뺀 총은 왼손이 총열 앞쪽 손잡이를 잡는다.
// 뼈 회전만 바꾸므로 새 메시·드로우콜이 늘지 않는다. 가까운 캐릭터(카메라 40m 안)만 계산.
const HANDS = {
  TWO: { smg: [0, -0.035, 0.1], shotgun: [0, -0.03, 0.13], rifle: [0, -0.035, 0.13], sniper: [0, -0.035, 0.14] },
  REAR: { smg: 0.16, shotgun: 0.2, rifle: 0.24, sniper: 0.22 }, // 총 원점에서 개머리판 끝까지
  TH: [[1.2, -0.4, -0.4], [0, 0, 0.5], [0, 0, 0.5]], // 엄지 마디별 [x, y, z] 굽힘
  NEAR2: 40 * 40,
  v: null,
  init() {
    if (this.v) return; const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
    this.v = { S: V(), E: V(), H: V(), T: V(), a: V(), b: V(), c: V(), pole: V(), left: V(), q: Q(), q2: Q(), q3: Q(), pq: Q() };
  },
  // 손가락 말기: 0 = 편 손, 1 = 꽉 쥔 주먹. 값이 바뀔 때만 뼈를 돌린다
  curl(ch, side, k) {
    const key = '_hc' + side; if (ch[key] !== undefined && Math.abs(ch[key] - k) < 0.02) return; ch[key] = k;
    const sc = ch._sc;
    if (sc && sc.bones) {
      const sg = side === 'L' ? 1 : -1, fs = sc.bones['fingers' + side], th = sc.bones['thumb' + side];
      if (fs) fs.forEach((f, i) => f.forEach((j, n) => { if (j) j.rotation.z = -sg * (0.2 + i * 0.05 + k * (n === 0 ? 1.45 : 1.6)) * (n === 0 ? 0.75 : 1); }));
      if (th) th.forEach((j, n) => { if (!j) return; if (j._r0 === undefined) j._r0 = [j.rotation.x, j.rotation.y, j.rotation.z]; const t = HANDS.TH[n]; j.rotation.x = j._r0[0] + k * t[0]; j.rotation.y = j._r0[1] + sg * k * t[1]; j.rotation.z = j._r0[2] - sg * k * t[2]; });
      return;
    }
    const hand = ch.P && ch.P['hand' + side]; if (!hand) return; // 예전 모델: 손가락 캡슐을 짧게 접어 주먹처럼
    if (!hand._fing) hand._fing = hand.children.filter(m => m.geometry === CG.finger);
    for (const m of hand._fing) { if (m._s0 === undefined) { m._s0 = m.scale.y; m._p0 = m.position.y; } m.scale.y = m._s0 * (1 - 0.55 * k); m.position.y = m._p0 + 0.02 * k; }
  },
  // 2관절 IK: 어깨(sh)·팔꿈치(el)·손목(hand)을 돌려 손목이 목표(T, 월드)에 닿게
  ik(P, T, side) {
    const v = this.v, sh = P['sh' + side], el = P['el' + side], hd = P['hand' + side]; if (!sh || !el || !hd) return;
    sh.updateWorldMatrix(true, true);
    sh.getWorldPosition(v.S); el.getWorldPosition(v.E); hd.getWorldPosition(v.H);
    const L1 = v.E.distanceTo(v.S), L2 = v.H.distanceTo(v.E); if (L1 < 1e-4 || L2 < 1e-4) return;
    const d = clamp(v.T.copy(T).sub(v.S).length(), Math.abs(L1 - L2) + 1e-3, (L1 + L2) * 0.999);
    // 1) 팔꿈치 굽힘: 어깨-손목 거리가 d가 되도록 (두 방향 중 맞는 쪽)
    const want = Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)); // 팔꿈치 안쪽 각
    const cur = v.a.copy(v.S).sub(v.E).angleTo(v.b.copy(v.H).sub(v.E));
    const x0 = el.rotation.x; let best = x0, bd = 1e9;
    for (const sgn of [1, -1]) { el.rotation.x = x0 + sgn * (want - cur); el.updateWorldMatrix(false, true); hd.getWorldPosition(v.H); const e = Math.abs(v.H.distanceTo(v.S) - d); if (e < bd) { bd = e; best = el.rotation.x; } }
    el.rotation.x = clamp(best, -2.6, 0.05); el.updateWorldMatrix(false, true); hd.getWorldPosition(v.H);
    // 2) 어깨: 손목 방향을 목표 방향으로
    v.a.copy(v.H).sub(v.S).normalize(); v.b.copy(T).sub(v.S).normalize();
    v.q.setFromUnitVectors(v.a, v.b);
    // 3) 팔꿈치가 아래·바깥을 향하게 축 둘레로 비틀기
    el.getWorldPosition(v.E); v.E.sub(v.S).applyQuaternion(v.q);
    const ax = v.b; const pe = v.E.addScaledVector(ax, -v.E.dot(ax));
    const pp = v.c.copy(v.pole).addScaledVector(ax, -v.pole.dot(ax));
    if (pe.lengthSq() > 1e-8 && pp.lengthSq() > 1e-8) {
      pe.normalize(); pp.normalize(); let ang = Math.acos(clamp(pe.dot(pp), -1, 1)); if (v.a.copy(pe).cross(pp).dot(ax) < 0) ang = -ang;
      v.q2.setFromAxisAngle(ax, ang); v.q.premultiply(v.q2);
    }
    sh.getWorldQuaternion(v.q3); v.q3.premultiply(v.q);
    sh.parent.getWorldQuaternion(v.pq); sh.quaternion.copy(v.pq.invert().multiply(v.q3));
    sh.updateWorldMatrix(false, true);
  },
  after(ch, s) {
    const P = ch.P; if (!P || !P.handR) return;
    const st = s.state || 'normal', w = ch.weapon || 'fist', act = s.action && s.actionT < 1 ? s.action : null;
    const alive = st !== 'dead' && st !== 'knocked' && st !== 'sleep' && !(ch.deadT > 0.05);
    // 가까운지 (내 캐릭터는 항상)
    let near = typeof ME !== 'undefined' && ME.char === ch;
    if (!near && typeof camera !== 'undefined' && camera && ch.root.visible) { ch.root.getWorldPosition(this.v.a); near = this.v.a.distanceToSquared(camera.position) < this.NEAR2; }
    if (!near) return;
    // 주먹: 맨손 막기·주먹질 중·주먹질 뒤 1.5초는 두 손 다, 걷기·서기는 살짝만
    if (act && PUNCH_MOVES[act]) ch._fistT = 1.5; else if (ch._fistT) ch._fistT = Math.max(0, ch._fistT - (s._dt || 0.016));
    let kL = 0.12, kR = 0.12;
    if (alive && w === 'fist' && (s.guard || ch._fistT > 0)) kL = kR = 1; // 싸우는 중: 두 손 꽉
    else if (alive && w === 'fist' && st === 'normal' && !(s.dance >= 0) && !s.work && !act) kL = kR = 0.6; // 맨손: 가볍게 쥔 주먹
    else if (w !== 'fist') { kR = 0.85; kL = this.TWO[w] && st === 'normal' && alive ? 0.7 : 0.12; } // 무기를 쥔 손
    if (w === 'axe' || w === 'bat') kL = st === 'normal' && (act === 'axe' || act === 'bat') ? 0.85 : kL;
    this.curl(ch, 'L', kL); this.curl(ch, 'R', kR);
    // 두 손 총: 오른손 총의 앞 손잡이로 왼손을
    const g = this.TWO[w], m = ch.weaponMeshes && ch.weaponMeshes[w];
    if (P.handL._q0 === undefined) P.handL._q0 = P.handL.quaternion.clone();
    if (ch._ikOn) { ch._ikOn = 0; P.handL.quaternion.copy(P.handL._q0); if (P.handR._q0) P.handR.quaternion.copy(P.handR._q0); }
    if (!g || !m || !m.visible || st !== 'normal' || !alive || s.dance >= 0 || s.work || (act && act !== 'shoot' && act !== 'hit')) return;
    const v = this.v, Vc = v.a.constructor;
    if (!v.f) { v.f = new Vc(); v.u = new Vc(0, 1, 0); v.dir = new Vc(); v.o = new Vc(); v.m3 = new THREE.Matrix4(); v.qm = new THREE.Quaternion(); v.qh = new THREE.Quaternion(); v.ql = new THREE.Quaternion(); v.SR = new Vc(); v.SL = new Vc(); }
    // 몸 기준 방향: 앞(f)·위(u)·왼쪽(left)
    ch.root.getWorldQuaternion(v.q); v.f.set(0, 0, 1).applyQuaternion(v.q); v.f.y = 0; v.f.normalize();
    v.left.crossVectors(v.u, v.f).normalize(); // 앞이 +z일 때 왼쪽 = +x
    P.shR.updateWorldMatrix(true, false); P.shR.getWorldPosition(v.SR); P.shL.getWorldPosition(v.SL);
    const sc = ch.root.scale.x || 1, rear = this.REAR[w] * sc;
    // 총 놓을 자리: 견착(조준) = 개머리판을 오른쪽 어깨 안쪽에, 총열은 조준 방향 / 평소 = 가슴 앞에 비스듬히 아래로
    const aim = s.aiming;
    if (aim) {
      const pt = clamp(s.aimPitch || 0, -1.2, 1.2);
      v.dir.copy(v.f).multiplyScalar(Math.cos(pt)).addScaledVector(v.u, Math.sin(pt)).normalize();
      v.o.copy(v.SR).addScaledVector(v.left, 0.15 * sc).addScaledVector(v.f, -0.02 * sc).addScaledVector(v.u, -0.05 * sc);
    } else {
      v.dir.copy(v.f).multiplyScalar(0.7).addScaledVector(v.u, -0.4).addScaledVector(v.left, 0.6).normalize();
      v.o.copy(v.SR).addScaledVector(v.u, -0.14 * sc).addScaledVector(v.f, 0.04 * sc).addScaledVector(v.left, 0.08 * sc);
    }
    if (act === 'shoot') v.o.addScaledVector(v.dir, -0.03 * Math.exp(-(s.actionT || 0) * 8) * sc); // 반동
    v.o.addScaledVector(v.dir, rear); // 총 메시 원점 = 개머리판 끝 + 총 뒤쪽 길이
    // 총 방향 → 회전 (총 +z = 총열, +y = 위)
    v.b.crossVectors(v.u, v.dir); if (v.b.lengthSq() < 1e-6) v.b.copy(v.left); v.b.normalize(); v.c.crossVectors(v.dir, v.b).normalize();
    v.m3.makeBasis(v.b, v.c, v.dir); v.qm.setFromRotationMatrix(v.m3);
    // 손 회전 = 총 회전 × (총의 손 안 회전)^-1, 손 위치 = 총 원점 - 손 회전 × 총의 손 안 위치
    v.qh.copy(v.qm).multiply(v.ql.copy(m.quaternion).invert());
    v.T.copy(m.position).multiplyScalar(sc).applyQuaternion(v.qh); v.T.negate().add(v.o);
    v.pole.copy(v.u).multiplyScalar(-1).addScaledVector(v.left, -0.6).normalize(); // 오른 팔꿈치: 아래·바깥
    if (HANDS.dbg) ch._dbg = { dT: v.T.distanceTo(v.SR), dO: v.o.distanceTo(v.SR), f: v.f.toArray(), left: v.left.toArray(), sl: v.SL.clone().sub(v.SR).toArray(), mp: m.position.toArray(), mq: m.quaternion.toArray(), sc };
    this.ik(P, v.T.clone(), 'R');
    const hr = P.handR; if (hr._q0 === undefined) hr._q0 = hr.quaternion.clone();
    hr.parent.getWorldQuaternion(v.pq); hr.quaternion.copy(v.pq.invert().multiply(v.qh)); hr.updateWorldMatrix(false, true);
    // 왼손: 앞 손잡이
    m.updateWorldMatrix(false, false); v.T.set(g[0], g[1], g[2]); m.localToWorld(v.T);
    v.pole.copy(v.u).multiplyScalar(-1).addScaledVector(v.left, 0.7).normalize();
    this.ik(P, v.T.clone(), 'L');
    // 손바닥이 총열을 받치게
    const hd = P.handL; m.getWorldQuaternion(v.q3); v.q.setFromAxisAngle(v.a.set(0, 0, 1), -Math.PI / 2); v.q3.multiply(v.q); v.q.setFromAxisAngle(v.a.set(0, 1, 0), Math.PI / 2); v.q3.multiply(v.q);
    hd.parent.getWorldQuaternion(v.pq); hd.quaternion.copy(v.pq.invert().multiply(v.q3)); hd.updateWorldMatrix(false, true); ch._ikOn = 1;
  },
};
{
  HANDS.init();
  const CP = Character.prototype, _u = CP.update;
  CP.update = function (dt, s) { _u.call(this, dt, s); try { if (s) { s._dt = dt; HANDS.after(this, s); } } catch (e) { if (!HANDS._warned) { HANDS._warned = 1; console.warn('hands', e); } } };
}
if (typeof window !== 'undefined' && window.__SBC) window.__SBC.HANDS = HANDS;
