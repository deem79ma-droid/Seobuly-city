// @v 2026101906
/* =====================================================================
   서불리 시티 3D 기본 캐릭터 (남/여) — 절차형 모델 v2.0
   - 외부 모델 파일 없이 코드로 생성 (저작권 걱정 X)
   - 단위: 미터 (남 약 1.76m / 여 약 1.65m), 발바닥 y=0, 정면 +Z
   사용법:
     const ch = SeobulyChar.create(THREE, { gender:'male' });
     scene.add(ch.root);
     // 매 프레임: ch.update(dt, speed)   speed: 0=대기, 1=걷기, 2=달리기
     ch.setOutfit({ top:true, bottom:'pants'|'skirt'|false, shoes:true })
     ch.bones.head / ch.bones.handR ... (무기 들리기 등에 사용)
   ===================================================================== */
(function (root) {
  'use strict';
  const PI = Math.PI, TAU = PI * 2;
  let LOD = 1; // build() 중 품질 배율 (low = 0.45)
  const HQ = 1.25; // 고품질 해상도 배율 (폰 성능 고려)

  /* ---------------- 수학 유틸 ---------------- */
  function eulerMat(r) { // three.js XYZ 순서와 동일 (row-major 3x3)
    const a = Math.cos(r[0]), b = Math.sin(r[0]), c = Math.cos(r[1]), d = Math.sin(r[1]), e = Math.cos(r[2]), f = Math.sin(r[2]);
    const ae = a * e, af = a * f, be = b * e, bf = b * f;
    return [c * e, -c * f, d,
      af + be * d, ae - bf * d, -b * c,
      bf - ae * d, be + af * d, a * c];
  }
  function xf(p, m, t, s) { // p를 s배 → m회전 → t이동
    const x = p[0] * s[0], y = p[1] * s[1], z = p[2] * s[2];
    return [m[0] * x + m[1] * y + m[2] * z + t[0], m[3] * x + m[4] * y + m[5] * z + t[1], m[6] * x + m[7] * y + m[8] * z + t[2]];
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function hash(x, y, z) { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }
  function vnoise(x, y, z) { // 부드러운 값 노이즈
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf_ = x - xi, yf = y - yi, zf = z - zi;
    const u = xf_ * xf_ * (3 - 2 * xf_), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    let r = 0;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++)
      r += hash(xi + i, yi + j, zi + k) * (i ? u : 1 - u) * (j ? v : 1 - v) * (k ? w : 1 - w);
    return r;
  }

  /* ---------------- 지오메트리 ---------------- */
  // Geo: {pos:[], idx:[]}
  function geo() { return { pos: [], idx: [], uv: [] }; }

  function orientOutward(g, center) { // 삼각형 방향 자동 보정 (바깥쪽을 향하게)
    let score = 0; const P = g.pos, I = g.idx;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
      const e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
      const n = cross(e1, e2);
      const m = [(P[a] + P[b] + P[c]) / 3 - center[0], (P[a + 1] + P[b + 1] + P[c + 1]) / 3 - center[1], (P[a + 2] + P[b + 2] + P[c + 2]) / 3 - center[2]];
      score += n[0] * m[0] + n[1] * m[1] + n[2] * m[2];
    }
    if (score < 0) flip(g);
    return g;
  }
  function flip(g) { const I = g.idx; for (let t = 0; t < I.length; t += 3) { const k = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = k; } return g; }

  const BUMPS = { // 몸통 단면의 근육/볼륨 위치 (각도, 폭)
    pec: [[PI / 2 - 0.62, 0.42], [PI / 2 + 0.62, 0.42]],
    breast: [[PI / 2 - 0.5, 0.36], [PI / 2 + 0.5, 0.36]],
    glute: [[-PI / 2 - 0.5, 0.5], [-PI / 2 + 0.5, 0.5]],
    scap: [[-PI / 2 - 0.78, 0.34], [-PI / 2 + 0.78, 0.34]],
    belly: [[PI / 2, 0.75]],
    spineGroove: [[-PI / 2, 0.12]],
  };
  const KEYF = ['y', 'rx', 'rz', 'x', 'z', 'f', 'b', 'n', 'pec', 'breast', 'glute', 'scap', 'belly', 'spineGroove'];

  function catmull(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }
  function fill(k) { const o = {}; for (const f of KEYF) o[f] = k[f] !== undefined ? k[f] : (f === 'n' ? 2 : 0); return o; }

  /* loft: 단면 링을 이어 붙여 유기적인 형태 생성
     keys: [{y, rx, rz, x, z, f(앞 깊이+), b(뒤 깊이+), n(단면 각짐), 근육 범프...}]
     opt: {segs, sub, start:'dome'|'flat'|'open', end:..., domeS, domeE, pad} */
  function loft(keys, opt) {
    opt = opt || {};
    const S = Math.max(LOD < 0.4 ? 6 : 8, Math.round((opt.segs || 28) * (LOD < 0.4 ? 0.3 : LOD < 1 ? 0.55 : HQ))), SUB = Math.max(1, Math.round((opt.sub || 4) * (LOD < 0.4 ? 0.25 : LOD < 1 ? 0.5 : HQ))), pad = opt.pad || 0, pinch = opt.pinch || null, ywarp = opt.ywarp || null;
    const K = keys.map(fill);
    let rings = [];
    for (let i = 0; i < K.length - 1; i++) {
      const k0 = K[Math.max(0, i - 1)], k1 = K[i], k2 = K[i + 1], k3 = K[Math.min(K.length - 1, i + 2)];
      for (let s = 0; s < SUB; s++) {
        const t = s / SUB, o = {};
        for (const f of KEYF) o[f] = catmull(k0[f], k1[f], k2[f], k3[f], t);
        rings.push(o);
      }
    }
    rings.push(Object.assign({}, K[K.length - 1]));
    const dir = Math.sign(rings[rings.length - 1].y - rings[0].y) || 1;
    function dome(ring, sgn, len) {
      const out = [];
      const ND = LOD < 0.4 ? 2 : 5;
      for (let i = 1; i <= ND; i++) {
        const a = (i / (ND + 1)) * (PI / 2) * 1.0, sc = Math.cos(a);
        const r = Object.assign({}, ring);
        r.y = ring.y + sgn * Math.sin(a) * len;
        r.rx *= sc; r.rz *= sc; r.f *= sc; r.b *= sc;
        for (const bk in BUMPS) r[bk] *= sc;
        out.push(r);
      }
      return out;
    }
    const startCap = opt.start || 'dome', endCap = opt.end || 'dome';
    let tipS = null, tipE = null;
    if (startCap === 'dome') {
      const r0 = rings[0], len = opt.domeS !== undefined ? opt.domeS : Math.min(r0.rx, r0.rz);
      rings = dome(r0, -dir, len).reverse().concat(rings);
      tipS = [r0.x, r0.y - dir * len, r0.z];
    } else if (startCap === 'flat') tipS = [rings[0].x, rings[0].y, rings[0].z];
    if (endCap === 'dome') {
      const r1 = rings[rings.length - 1], len = opt.domeE !== undefined ? opt.domeE : Math.min(r1.rx, r1.rz);
      rings = rings.concat(dome(r1, dir, len));
      tipE = [r1.x, r1.y + dir * len, r1.z];
    } else if (endCap === 'flat') { const r1 = rings[rings.length - 1]; tipE = [r1.x, r1.y, r1.z]; }

    const g = geo(), S1 = S + 1, uvN = !!opt.uvNorm;
    let vAcc = 0, prevR = null;
    for (let ri = 0; ri < rings.length; ri++) {
      const r = rings[ri], rt = ri / Math.max(rings.length - 1, 1);
      const ra = r.rx + pad, rb = r.rz + pad + (r.f + r.b) * 0.5, rAvg = (ra + rb) * 0.5;
      const per = PI * (3 * (ra + rb) - Math.sqrt(Math.max((3 * ra + rb) * (ra + 3 * rb), 0)));
      if (prevR) vAcc += Math.hypot(r.y - prevR.y, rAvg - prevR.rAvg, r.x - prevR.x, r.z - prevR.z);
      prevR = { y: r.y, rAvg, x: r.x, z: r.z };
      for (let j = 0; j < S1; j++) {
        const th = (j / S) * TAU, c = Math.cos(th), s = Math.sin(th);
        g.uv.push(uvN ? j / S : (j / S) * per, uvN ? rt : vAcc);
        const e = 2 / Math.max(r.n, 0.5);
        const cx = Math.sign(c) * Math.pow(Math.abs(c), e), sz = Math.sign(s) * Math.pow(Math.abs(s), e);
        const depth = (s > 0 ? r.rz + r.f : r.rz + r.b) + pad;
        let px = (r.rx + pad) * cx, pz = depth * sz;
        let add = 0;
        for (const bk in BUMPS) {
          const amp = r[bk]; if (!amp) continue;
          for (const [a0, w] of BUMPS[bk]) {
            let d = th - (a0 < 0 ? a0 + TAU : a0); d = Math.atan2(Math.sin(d), Math.cos(d));
            add += (bk === 'spineGroove' ? -amp : amp) * Math.exp(-(d * d) / (w * w));
          }
        }
        if (pinch) add += pinch(th, r);
        px += c * add; pz += s * add;
        g.pos.push(r.x + px, r.y + (ywarp ? ywarp(th, rt) : 0), r.z + pz);
      }
    }
    const R = rings.length;
    g.S = S1; g.nR = R;
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < S; j++) {
      const a = i * S1 + j, b = a + 1, c = (i + 1) * S1 + j, d = c + 1;
      g.idx.push(a, c, b, b, c, d);
    }
    if (tipS) { const ci = g.pos.length / 3; g.pos.push(...tipS); g.uv.push(0, uvN ? 0 : -0.005); for (let j = 0; j < S; j++) g.idx.push(ci, j, j + 1); }
    if (tipE) { const ci = g.pos.length / 3; g.pos.push(...tipE); g.uv.push(0, uvN ? 1 : vAcc + 0.005); const o = (R - 1) * S1; for (let j = 0; j < S; j++) g.idx.push(ci, o + j + 1, o + j); }
    // 방향 보정: 링 하나 기준
    if (!opt.noOrient) {
      // 중간 링 중심 기준으로 측면 삼각형만 검사
      let mid = Math.floor(R / 2), sc = 0;
      const rr = rings[mid];
      for (let j = 0; j < S; j++) {
        const t = (mid * S + j) * 6;
        const I = g.idx, P = g.pos;
        const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
        const n = cross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]);
        sc += n[0] * (P[a] - rr.x) + n[2] * (P[a + 2] - rr.z);
      }
      if (sc < 0) flip(g);
    }
    return g;
  }

  function ellipsoid(rx, ry, rz, segs, opt) { // 타원체
    opt = opt || {};
    const k = [];
    const N = LOD < 0.4 ? Math.max(4, Math.round((opt.rings || 10) * 0.5)) : opt.rings || 10;
    for (let i = 0; i <= N; i++) {
      const a = -PI / 2 + (i / N) * PI;
      const c = Math.max(Math.cos(a), 0.0001);
      k.push({ y: Math.sin(a) * ry, rx: rx * c, rz: rz * c, n: opt.n || 2 });
    }
    k[0].rx = k[0].rz = rx * 0.08; k[N].rx = k[N].rz = rx * 0.08;
    return loft(k, { segs: segs || 18, sub: 2, start: 'flat', end: 'flat' });
  }

  function sphereCap(r, ang, segs) { // +Z를 향한 구 조각 (홍채/동공)
    const k = [];
    const N = 6;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * ang;
      k.push({ y: Math.cos(a) * r, rx: Math.max(Math.sin(a) * r, r * 0.02), rz: Math.max(Math.sin(a) * r, r * 0.02) });
    }
    const g = loft(k, { segs: segs || 20, sub: 1, start: 'flat', end: 'open', noOrient: true, uvNorm: true });
    // y축 → z축
    for (let i = 0; i < g.pos.length; i += 3) { const y = g.pos[i + 1], z = g.pos[i + 2]; g.pos[i + 1] = -z; g.pos[i + 2] = y; }
    return orientOutward(g, [0, 0, 0]);
  }

  function hemiShell(r, segs) { // 위쪽 반구 껍질 (눈꺼풀)
    const k = [];
    const N = 7;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * (PI / 2);
      k.push({ y: Math.cos(a) * r, rx: Math.max(Math.sin(a) * r, r * 0.02), rz: Math.max(Math.sin(a) * r, r * 0.02) });
    }
    const g = loft(k, { segs: segs || 20, sub: 1, start: 'flat', end: 'open', noOrient: true });
    return orientOutward(g, [0, 0, 0]);
  }

  // 곡선을 따라가는 튜브 (눈썹, 입술, 속눈썹)
  function tube(pts, radH, radD, segs, up) {
    segs = Math.max(3, Math.round((segs || 8) * (LOD < 0.4 ? 0.4 : LOD < 1 ? 0.6 : segs >= 8 ? HQ : 1))); up = up || [0, 0, 1];
    const g = geo(), N = pts.length;
    let vA = 0;
    for (let i = 0; i < N; i++) {
      const p = pts[i], pa = pts[Math.max(0, i - 1)], pb = pts[Math.min(N - 1, i + 1)];
      const T = norm([pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]]);
      const B = norm(cross(T, up));
      const Nn = norm(cross(B, T));
      const rh = typeof radH === 'function' ? radH(i / (N - 1)) : radH;
      const rd = typeof radD === 'function' ? radD(i / (N - 1)) : radD;
      if (i) vA += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]);
      const per = TAU * (rh + rd) * 0.5;
      for (let j = 0; j <= segs; j++) {
        const a = (j / segs) * TAU, c = Math.cos(a), s = Math.sin(a);
        g.pos.push(p[0] + B[0] * c * rh + Nn[0] * s * rd, p[1] + B[1] * c * rh + Nn[1] * s * rd, p[2] + B[2] * c * rh + Nn[2] * s * rd);
        g.uv.push((j / segs) * per, vA);
      }
    }
    const SG = segs + 1;
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < segs; j++) {
      const a = i * SG + j, b = a + 1, c = (i + 1) * SG + j, d = c + 1;
      g.idx.push(a, c, b, b, c, d);
    }
    // 양 끝 막기
    const s0 = g.pos.length / 3; g.pos.push(...pts[0]); g.uv.push(0, 0);
    const s1 = g.pos.length / 3; g.pos.push(...pts[N - 1]); g.uv.push(0, vA);
    for (let j = 0; j < segs; j++) { g.idx.push(s0, j + 1, j); g.idx.push(s1, (N - 1) * SG + j, (N - 1) * SG + j + 1); }
    // 방향 보정 (중간 단면 기준)
    let sc = 0; const m = Math.floor(N / 2), P = g.pos, I = g.idx, pm = pts[m];
    for (let j = 0; j < segs; j++) {
      const t = (m * segs + j) * 6, a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const n = cross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]);
      sc += n[0] * (P[a] - pm[0]) + n[1] * (P[a + 1] - pm[1]) + n[2] * (P[a + 2] - pm[2]);
    }
    if (sc < 0) flip(g);
    return g;
  }

  // 헤어카드: 곡선을 따라가는 살짝 둥근 띠 (u: 0~1 가로, v: 길이 미터)
  function ribbon(pts, width, nrmAt) {
    const g = geo(), N = pts.length; let vA = 0;
    for (let i = 0; i < N; i++) {
      const p = pts[i], pa = pts[Math.max(0, i - 1)], pb = pts[Math.min(N - 1, i + 1)];
      if (i) vA += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]);
      const T = norm([pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]]), n0 = nrmAt(p, i / (N - 1));
      const side = norm(cross(T, n0)), n = norm(cross(side, T)), w = width(i / (N - 1));
      for (let k = 0; k < 3; k++) {
        const t = k - 1, bulge = (1 - t * t) * w * 0.22;
        g.pos.push(p[0] + side[0] * t * w * 0.5 + n[0] * bulge, p[1] + side[1] * t * w * 0.5 + n[1] * bulge, p[2] + side[2] * t * w * 0.5 + n[2] * bulge);
        g.uv.push(k / 2, vA);
      }
    }
    for (let i = 0; i < N - 1; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k, b = a + 1, c = a + 3, d = c + 1; g.idx.push(a, c, b, b, c, d); }
    return g;
  }
  function transformGeo(g, t, r, s) {
    t = t || [0, 0, 0]; r = r || [0, 0, 0]; s = typeof s === 'number' ? [s, s, s] : (s || [1, 1, 1]);
    const m = eulerMat(r), P = g.pos;
    for (let i = 0; i < P.length; i += 3) { const q = xf([P[i], P[i + 1], P[i + 2]], m, t, s); P[i] = q[0]; P[i + 1] = q[1]; P[i + 2] = q[2]; }
    if (s[0] * s[1] * s[2] < 0) flip(g);
    return g;
  }
  function mirrorGeo(g) { const o = { pos: g.pos.slice(), idx: g.idx.slice(), uv: (g.uv || []).slice() }; if (g.wt) o.wt = g.wt.slice(); if (g.S) { o.S = g.S; o.nR = g.nR; } for (let i = 0; i < o.pos.length; i += 3) o.pos[i] = -o.pos[i]; return flip(o); }
  function yToZ(g) { // 로프트 축(y)을 앞(z)으로 눕히기: y→z, z→-y
    const P = g.pos; for (let i = 0; i < P.length; i += 3) { const y = P[i + 1], z = P[i + 2]; P[i + 1] = -z; P[i + 2] = y; } return g;
  }

  /* ---------------- 노드(뼈) 트리 ---------------- */
  function node(name, p, r) { return { name, p: p || [0, 0, 0], r: r || [0, 0, 0], children: [], parts: {} }; }
  function add(parent, child) { parent.children.push(child); return child; }
  function put(nd, mat, g) {
    const b = nd.parts[mat] || (nd.parts[mat] = { pos: [], idx: [], uv: [] });
    const off = b.pos.length / 3, nv = g.pos.length / 3;
    for (let i = 0; i < g.pos.length; i++) b.pos.push(g.pos[i]);
    const guv = g.uv && g.uv.length === nv * 2 ? g.uv : null;
    for (let i = 0; i < nv * 2; i++) b.uv.push(guv ? guv[i] : 0);
    for (let i = 0; i < g.idx.length; i++) b.idx.push(g.idx[i] + off);
    if (g.wt) { b.wt = b.wt || []; for (let i = 0; i < g.wt.length; i++) b.wt.push(g.wt[i]); }
  }
  // 스키닝 파트: 두 뼈 사이를 부드럽게 휘어지는 한 덩어리 메쉬 (wFn(local pos) = 두 번째 뼈 가중치)
  function putSkin(nd, mat, g, boneA, boneB, wFn) {
    const nv = g.pos.length / 3, wB = new Float32Array(nv);
    for (let i = 0; i < nv; i++) wB[i] = clamp(wFn([g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]]), 0, 1);
    const b = { pos: g.pos.slice(), idx: g.idx.slice(), uv: g.uv && g.uv.length === nv * 2 ? g.uv.slice() : new Array(nv * 2).fill(0), wB, a: boneA, b: boneB, mat };
    (nd.skin = nd.skin || []).push(b);
  }
  function computeNormals(b) {
    const P = b.pos, I = b.idx, N = new Float32Array(P.length);
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, c = I[t + 1] * 3, d = I[t + 2] * 3;
      const n = cross([P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], [P[d] - P[a], P[d + 1] - P[a + 1], P[d + 2] - P[a + 2]]);
      for (const k of [a, c, d]) { N[k] += n[0]; N[k + 1] += n[1]; N[k + 2] += n[2]; }
    }
    // 같은 위치 정점(이음새 복제)의 노멀 합치기
    const map = new Map(), q = (v) => Math.round(v * 2e5);
    for (let i = 0; i < P.length; i += 3) {
      const key = q(P[i]) + ',' + q(P[i + 1]) + ',' + q(P[i + 2]);
      const e = map.get(key); if (e) e.push(i); else map.set(key, [i]);
    }
    for (const list of map.values()) if (list.length > 1) {
      let x = 0, y = 0, z = 0; for (const i of list) { x += N[i]; y += N[i + 1]; z += N[i + 2]; }
      for (const i of list) { N[i] = x; N[i + 1] = y; N[i + 2] = z; }
    }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
    b.nrm = N;
  }

  /* ---------------- 체형 프리셋 ---------------- */
  const BODY = {
    male: {
      scale: 1.0,
      hipY: 0.95, spineUp: 0.10, neckUp: 0.42, headUp: 0.09,
      shoulder: [0.163, 0.375, -0.012], hipJ: 0.092,
      thighLen: 0.43, shinLen: 0.405, upperArm: 0.29, foreArmLen: 0.25,
      pelvis: [
        { y: 0.83, rx: 0.075, rz: 0.06 },
        { y: 0.865, rx: 0.138, rz: 0.088, glute: 0.018 },
        { y: 0.915, rx: 0.158, rz: 0.098, glute: 0.03 },
        { y: 0.965, rx: 0.157, rz: 0.097, glute: 0.016 },
        { y: 1.02, rx: 0.148, rz: 0.097, belly: 0.004 },
        { y: 1.08, rx: 0.147, rz: 0.098, belly: 0.008 },
      ],
      torso: [
        { y: 1.02, rx: 0.148, rz: 0.097, belly: 0.004, n: 2.2 },
        { y: 1.08, rx: 0.147, rz: 0.098, belly: 0.008, n: 2.2, spineGroove: 0.004 },
        { y: 1.17, rx: 0.153, rz: 0.102, belly: 0.004, n: 2.3, spineGroove: 0.005 },
        { y: 1.25, rx: 0.163, rz: 0.106, pec: 0.01, scap: 0.006, n: 2.4, spineGroove: 0.005 },
        { y: 1.32, rx: 0.17, rz: 0.106, pec: 0.017, scap: 0.012, n: 2.5, spineGroove: 0.004 },
        { y: 1.38, rx: 0.172, rz: 0.099, pec: 0.012, scap: 0.012, n: 2.6 },
        { y: 1.415, rx: 0.183, rz: 0.088, n: 2.5, scap: 0.004 },
        { y: 1.445, rx: 0.158, rz: 0.072, n: 2.4 },
        { y: 1.47, rx: 0.085, rz: 0.062 },
        { y: 1.49, rx: 0.062, rz: 0.058 },
        { y: 1.51, rx: 0.059, rz: 0.057 },
      ],
      neck: { rx: 0.059, rz: 0.06 },
      thigh: [
        { y: 0.05, rx: 0.08, rz: 0.084 },
        { y: 0.0, rx: 0.086, rz: 0.088, f: 0.004 },
        { y: -0.1, rx: 0.081, rz: 0.083, f: 0.01 },
        { y: -0.22, rx: 0.069, rz: 0.071, f: 0.01 },
        { y: -0.34, rx: 0.056, rz: 0.058, f: 0.005 },
        { y: -0.43, rx: 0.05, rz: 0.051 },
      ],
      shin: [
        { y: 0.03, rx: 0.05, rz: 0.05 },
        { y: -0.05, rx: 0.049, rz: 0.048, b: 0.012 },
        { y: -0.12, rx: 0.048, rz: 0.047, b: 0.024 },
        { y: -0.22, rx: 0.04, rz: 0.04, b: 0.012 },
        { y: -0.33, rx: 0.03, rz: 0.031 },
        { y: -0.4, rx: 0.029, rz: 0.03 },
      ],
      upArm: [
        { y: 0.02, rx: 0.048, rz: 0.05 },
        { y: -0.05, rx: 0.044, rz: 0.044, f: 0.004 },
        { y: -0.12, rx: 0.041, rz: 0.04, f: 0.01, b: 0.006 },
        { y: -0.21, rx: 0.036, rz: 0.035, f: 0.004 },
        { y: -0.29, rx: 0.033, rz: 0.032 },
      ],
      foreArm: [
        { y: 0.02, rx: 0.033, rz: 0.033 },
        { y: -0.05, rx: 0.039, rz: 0.036 },
        { y: -0.13, rx: 0.031, rz: 0.03 },
        { y: -0.25, rx: 0.019, rz: 0.026 },
      ],
      delt: [0.05, 0.05, 0.056], handS: 1.0, footS: 1.0,
      head: { rx: 0.076, ry: 0.112, rz: 0.098, jaw: 0.2, jawW: 0.16, chin: 0.09, brow: 0.04, cheek: 0.032 },
      armSpread: 0.11, legIn: -0.025,
    },
    female: {
      scale: 0.935,
      hipY: 0.95, spineUp: 0.10, neckUp: 0.42, headUp: 0.09,
      shoulder: [0.143, 0.362, -0.012], hipJ: 0.095,
      thighLen: 0.43, shinLen: 0.405, upperArm: 0.28, foreArmLen: 0.24,
      pelvis: [
        { y: 0.83, rx: 0.08, rz: 0.062 },
        { y: 0.865, rx: 0.152, rz: 0.094, glute: 0.026 },
        { y: 0.915, rx: 0.176, rz: 0.104, glute: 0.04 },
        { y: 0.965, rx: 0.168, rz: 0.098, glute: 0.02 },
        { y: 1.02, rx: 0.145, rz: 0.092, belly: 0.004 },
        { y: 1.08, rx: 0.123, rz: 0.086, belly: 0.004 },
      ],
      torso: [
        { y: 1.02, rx: 0.145, rz: 0.092, belly: 0.004, n: 2.1 },
        { y: 1.08, rx: 0.123, rz: 0.086, belly: 0.004, n: 2.1, spineGroove: 0.004 },
        { y: 1.15, rx: 0.13, rz: 0.088, n: 2.2, spineGroove: 0.004 },
        { y: 1.23, rx: 0.142, rz: 0.092, breast: 0.006, scap: 0.004, n: 2.2, spineGroove: 0.004 },
        { y: 1.275, rx: 0.147, rz: 0.094, breast: 0.03, scap: 0.006, n: 2.3, spineGroove: 0.003 },
        { y: 1.32, rx: 0.148, rz: 0.094, breast: 0.033, scap: 0.008, n: 2.3 },
        { y: 1.36, rx: 0.148, rz: 0.09, breast: 0.012, scap: 0.007, n: 2.4 },
        { y: 1.40, rx: 0.16, rz: 0.08, n: 2.45, scap: 0.003 },
        { y: 1.435, rx: 0.139, rz: 0.066, n: 2.3 },
        { y: 1.46, rx: 0.075, rz: 0.055 },
        { y: 1.485, rx: 0.052, rz: 0.05 },
        { y: 1.51, rx: 0.05, rz: 0.049 },
      ],
      neck: { rx: 0.05, rz: 0.051 },
      thigh: [
        { y: 0.05, rx: 0.088, rz: 0.088 },
        { y: 0.0, rx: 0.094, rz: 0.092, f: 0.004 },
        { y: -0.1, rx: 0.087, rz: 0.086, f: 0.006 },
        { y: -0.22, rx: 0.072, rz: 0.072, f: 0.006 },
        { y: -0.34, rx: 0.056, rz: 0.057 },
        { y: -0.43, rx: 0.049, rz: 0.05 },
      ],
      shin: [
        { y: 0.03, rx: 0.048, rz: 0.049 },
        { y: -0.05, rx: 0.046, rz: 0.046, b: 0.01 },
        { y: -0.12, rx: 0.045, rz: 0.045, b: 0.019 },
        { y: -0.22, rx: 0.038, rz: 0.038, b: 0.01 },
        { y: -0.33, rx: 0.028, rz: 0.029 },
        { y: -0.4, rx: 0.027, rz: 0.028 },
      ],
      upArm: [
        { y: 0.02, rx: 0.042, rz: 0.044 },
        { y: -0.05, rx: 0.039, rz: 0.04 },
        { y: -0.12, rx: 0.036, rz: 0.036, f: 0.004, b: 0.005 },
        { y: -0.2, rx: 0.031, rz: 0.031 },
        { y: -0.28, rx: 0.028, rz: 0.028 },
      ],
      foreArm: [
        { y: 0.02, rx: 0.029, rz: 0.029 },
        { y: -0.05, rx: 0.033, rz: 0.031 },
        { y: -0.13, rx: 0.027, rz: 0.026 },
        { y: -0.24, rx: 0.016, rz: 0.023 },
      ],
      delt: [0.042, 0.042, 0.047], handS: 0.9, footS: 0.92,
      head: { rx: 0.077, ry: 0.104, rz: 0.095, jaw: 0.27, jawW: 0.05, chin: 0.05, brow: 0.014, cheek: 0.03 },
      armSpread: 0.13, legIn: -0.045,
    }
  };

  for (const [g, k] of [['male', 1.08], ['female', 1.04]]) for (const key of ['upArm', 'foreArm']) BODY[g][key] = BODY[g][key].map(q => Object.assign({}, q, { rx: q.rx * k, rz: q.rz * k }));


  /* ---------------- 체형 파라미터 → 실제 치수 ----------------
     body: { height, weight, muscle, chest, waist, hips, legs, arms, shoulders }  각 -1 ~ 1 (0 = 기본) */
  const BODY_KEYS = ['height', 'weight', 'muscle', 'chest', 'waist', 'hips', 'legs', 'arms', 'shoulders'];
  const BODY_PRESETS = {
    slim: { weight: -0.55, muscle: -0.2, waist: -0.3, legs: -0.3, arms: -0.3 },
    normal: {},
    athletic: { weight: 0.05, muscle: 0.85, waist: -0.2, shoulders: 0.45, arms: 0.35, legs: 0.25, chest: 0.3 },
    chubby: { weight: 0.85, muscle: -0.2, waist: 0.7, hips: 0.35, legs: 0.4, arms: 0.4 },
    glamour: { chest: 0.6, waist: -0.55, hips: 0.55, legs: 0.15 },
  };
  function deriveBody(gender, body) {
    const p = {}; for (const k of BODY_KEYS) p[k] = clamp(+(body && body[k]) || 0, -1, 1);
    const B = JSON.parse(JSON.stringify(BODY[gender]));
    const female = gender === 'female';
    const hF = 1 + 0.075 * p.height;                 // 키 ±7.5%
    const W = 1 + 0.17 * p.weight;                   // 전체 둘레
    const mu = p.muscle;
    const sc = (k, f) => { k.rx *= f; k.rz *= f; if (k.f) k.f *= f; if (k.b) k.b *= f; };
    // 세로 비율
    B.hF = hF; B.hipY *= hF; B.spineUp *= hF; B.neckUp *= hF; B.headUp *= 1 + (hF - 1) * 0.5;
    B.thighLen *= hF; B.shinLen *= hF; B.upperArm *= hF; B.foreArmLen *= hF;
    B.shoulder[1] *= hF;
    for (const arr of [B.pelvis, B.torso]) arr.forEach(k => k.y *= hF);
    for (const arr of [B.thigh, B.shin, B.upArm, B.foreArm]) arr.forEach(k => k.y *= hF);
    B.handS *= 1 + (hF - 1) * 0.6; B.footS *= 1 + (hF - 1) * 0.6;
    // 몸통
    const Y = (y) => y * hF;
    B.torso.forEach(k => {
      const y = k.y / hF;
      sc(k, W);
      const wz = Math.exp(-(((y - 1.1) / 0.09) ** 2));                 // 허리
      sc(k, 1 + 0.13 * p.waist * wz + 0.06 * Math.max(p.weight, 0) * wz);
      if (p.weight > 0) k.belly = (k.belly || 0) + 0.032 * p.weight * Math.exp(-(((y - 1.08) / 0.1) ** 2));
      const sh = smooth(1.3, 1.42, y) * (1 - smooth(1.45, 1.48, y));    // 어깨
      k.rx += (0.016 * p.shoulders + (female ? 0.004 : 0.01) * mu) * sh;
      if (!female) { k.pec = (k.pec || 0) * (1 + 0.7 * p.chest + 0.9 * Math.max(mu, -0.6)); }
      else { k.breast = (k.breast || 0) * clamp(1 + 0.6 * p.chest, 0.45, 1.65); k.pec = (k.pec || 0) + 0.004 * Math.max(mu, 0) * smooth(1.2, 1.3, y); }
      k.scap = (k.scap || 0) * (1 + 0.6 * Math.max(mu, -0.5));
      const hz = Math.exp(-(((y - 1.0) / 0.05) ** 2));
      sc(k, 1 + 0.08 * p.hips * hz);
    });
    B.pelvis.forEach(k => {
      const y = k.y / hF;
      sc(k, W * (1 + 0.1 * p.hips * smooth(0.82, 0.9, y)));
      k.glute = (k.glute || 0) * (1 + 0.45 * p.hips + 0.3 * Math.max(mu, 0) + 0.3 * Math.max(p.weight, 0));
      const wz = Math.exp(-(((y - 1.08) / 0.06) ** 2));
      sc(k, 1 + 0.13 * p.waist * wz);
      if (p.weight > 0) k.belly = (k.belly || 0) + 0.025 * p.weight * Math.exp(-(((y - 1.03) / 0.06) ** 2));
    });
    B.hipJ *= 1 + 0.07 * p.hips + 0.05 * p.weight;
    B.shoulder[0] += 0.014 * p.shoulders + (female ? 0.003 : 0.008) * mu;
    // 팔다리
    const L = W * (1 + 0.16 * p.legs);
    B.thigh.forEach(k => { sc(k, L * (1 + 0.04 * Math.max(mu, 0))); k.f = (k.f || 0) + 0.008 * Math.max(mu, 0); });
    B.shin.forEach(k => { sc(k, 1 + (L - 1) * 0.75); k.b = (k.b || 0) * (1 + 0.5 * Math.max(mu, -0.5)); });
    const A = (1 + 0.12 * p.weight) * (1 + 0.17 * p.arms);
    B.upArm.forEach(k => { sc(k, A); k.f = (k.f || 0) + 0.008 * Math.max(mu, 0) * (k.y < -0.05 && k.y > -0.2 ? 1 : 0.3); k.b = (k.b || 0) + 0.005 * Math.max(mu, 0); });
    B.foreArm.forEach(k => sc(k, 1 + (A - 1) * 0.8 + 0.05 * Math.max(mu, 0)));
    B.delt = B.delt.map(v => v * A * (1 + 0.14 * mu));
    B.neck.rx *= W * (1 + 0.08 * mu); B.neck.rz *= W * (1 + 0.08 * mu);
    B.params = p;
    // 대략적인 키/몸무게
    const H0 = (female ? 1.65 : 1.76) * hF;
    const bmi = (female ? 20.3 : 22.2) + 6.5 * p.weight + 2.2 * mu + 0.7 * p.chest * (female ? 1 : 0.4) + 0.8 * p.hips + 0.8 * p.legs + 0.5 * p.arms + 0.6 * p.waist;
    B.stats = { heightCm: Math.round(H0 * 100), weightKg: Math.round(bmi * H0 * H0) };
    return B;
  }


  /* ---------------- 절차 텍스처 (캔버스로 생성, 외부 이미지 없음) ----------------
     makeTextures(mkCanvas) → { 이름: canvas }   mkCanvas(w, h) 는 2D 캔버스를 돌려줘야 함
     texConfig(D) → 재질별 텍스처 설정 (repeat 은 UV(미터) 기준 1/타일크기) */
  function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function periodicNoise(W, H, cells, seed) { // 이어붙여도 끊김 없는 값 노이즈
    const r = rng(seed), cx = cells[0], cy = cells[1], lat = new Float32Array(cx * cy);
    for (let i = 0; i < lat.length; i++) lat[i] = r();
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const fx = (x / W) * cx, fy = (y / H) * cy, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const g = (a, b) => lat[((b % cy) + cy) % cy * cx + ((a % cx) + cx) % cx];
      out[y * W + x] = lerp(lerp(g(ix, iy), g(ix + 1, iy), sx), lerp(g(ix, iy + 1), g(ix + 1, iy + 1), sx), sy);
    }
    return out;
  }
  function fbm(W, H, base, oct, seed, aniso) {
    const out = new Float32Array(W * H); let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const c = base * (1 << o), n = periodicNoise(W, H, [Math.max(1, Math.round(c * (aniso || 1))), c], seed + o * 101);
      for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
      tot += amp; amp *= 0.5;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  }
  function heightToNormal(cv, h, W, H, strength) {
    const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
    const at = (x, y) => h[((y + H) % H) * W + ((x + W) % W)];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1), i = (y * W + x) * 4;
      d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0); return cv;
  }
  function grayToCanvas(cv, v, W, H, alpha) {
    const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
    for (let i = 0; i < W * H; i++) { const g = clamp(v[i], 0, 1) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = g; d[i * 4 + 3] = alpha ? clamp(alpha[i], 0, 1) * 255 : 255; }
    ctx.putImageData(img, 0, 0); return cv;
  }
  function makeTextures(mk) {
    const T = {}, N = 256;
    // 피부: 모공(작은 함몰) + 잔결
    {
      const r = rng(7), h = fbm(N, N, 8, 3, 11);
      for (let i = 0; i < h.length; i++) h[i] *= 0.35;
      for (let k = 0; k < 900; k++) {
        const cx = r() * N, cy = r() * N, rad = 0.8 + r() * 1.4, dep = 0.25 + r() * 0.35;
        for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
          const d2 = (x * x + y * y) / (rad * rad); if (d2 > 1) continue;
          const xi = ((Math.round(cx) + x) % N + N) % N, yi = ((Math.round(cy) + y) % N + N) % N;
          h[yi * N + xi] -= dep * (1 - d2);
        }
      }
      const fine = fbm(N, N, 64, 2, 21, 1);
      for (let i = 0; i < h.length; i++) h[i] += fine[i] * 0.12;
      T.skinN = heightToNormal(mk(N, N), h, N, N, 3.2);
    }
    // 데님 능직 (사선 골)
    {
      const h = new Float32Array(N * N), n = fbm(N, N, 16, 2, 31);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const t = ((x + y * 0.5) / N) * 24; h[y * N + x] = 0.5 + 0.5 * Math.sin(t * TAU) + n[y * N + x] * 0.6 + 0.15 * Math.sin((y / N) * 64 * TAU); }
      T.twillN = heightToNormal(mk(N, N), h, N, N, 2.2);
    }
    // 니트 (V자 코)
    {
      const h = new Float32Array(N * N), n = fbm(N, N, 16, 2, 41);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const cx = (x / N) * 16, fx = cx - Math.floor(cx), cy = (y / N) * 16, fy = cy - Math.floor(cy); const v = Math.abs(fx - 0.5) * 2; h[y * N + x] = Math.sin(clamp(fy + v * 0.5, 0, 1.5) * PI) * (1 - Math.pow(Math.abs(fx - 0.5) * 2, 4)) + n[y * N + x] * 0.3; }
      T.knitN = heightToNormal(mk(N, N), h, N, N, 2.6);
    }
    // 면/일반 원단 (평직)
    {
      const h = new Float32Array(N * N), n = fbm(N, N, 32, 2, 51);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = Math.sin((x / N) * 48 * TAU), b = Math.sin((y / N) * 48 * TAU); h[y * N + x] = (a * (b > 0 ? 1 : -1) + b * (a > 0 ? -1 : 1)) * 0.25 + n[y * N + x] * 0.5; }
      T.cottonN = heightToNormal(mk(N, N), h, N, N, 1.6);
    }
    // 울(정장) / 가죽
    T.woolN = heightToNormal(mk(N, N), fbm(N, N, 32, 3, 61, 0.5), N, N, 1.8);
    {
      const h = fbm(N, N, 6, 4, 71), c = fbm(N, N, 24, 2, 72);
      for (let i = 0; i < h.length; i++) h[i] = h[i] * 0.4 + Math.pow(Math.abs(c[i] - 0.5) * 2, 0.5) * 0.6;
      T.leatherN = heightToNormal(mk(N, N), h, N, N, 2.0);
    }
    // 머리카락 가닥 (x: 가닥 가로 배치, y: 길이 방향) – 색(밝기)+알파+노멀
    {
      const W = 256, H = 256, r = rng(91), col = new Float32Array(W * H), alp = new Float32Array(W * H), hh = new Float32Array(W * H);
      const len = fbm(W, H, 4, 2, 93, 0.2);
      for (let s = 0; s < 150; s++) {
        const x0 = r() * W, wdt = 0.7 + r() * 1.6, br = 0.55 + r() * 0.45, ph = r() * TAU, wav = 0.6 + r() * 1.2;
        for (let y = 0; y < H; y++) {
          const cx = x0 + Math.sin((y / H) * TAU * 2 + ph) * wav;
          for (let dx = -3; dx <= 3; dx++) {
            const x = Math.round(cx) + dx, d = Math.abs(x - cx) / wdt; if (d > 1) continue;
            const xi = ((x % W) + W) % W, i = y * W + xi, a = 1 - d * d;
            col[i] = Math.max(col[i], br * (0.75 + 0.25 * a)); alp[i] = Math.max(alp[i], a); hh[i] = Math.max(hh[i], Math.sqrt(a));
          }
        }
      }
      // 카드 가장자리로 갈수록 성기게
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, e = Math.min(x, W - 1 - x) / (W * 0.18); alp[i] *= clamp(e, 0, 1) * (0.85 + 0.3 * len[i]); col[i] = col[i] * 0.85 + 0.15 * len[i]; }
      T.hairC = grayToCanvas(mk(W, H), col, W, H, alp);
      T.hairShell = grayToCanvas(mk(W, H), col.map((v, i) => 0.55 + 0.45 * v), W, H, null);
      T.hairN = heightToNormal(mk(W, H), hh, W, H, 1.4);
    }
    // 홍채 (x: 각도, y: 중심→바깥)
    {
      const W = 256, H = 128, f = fbm(W, H, 3, 3, 101, 16), f2 = fbm(W, H, 4, 2, 103, 3), v = new Float32Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const rr = y / H, i = y * W + x;
        const fiber = Math.pow(f[i], 1.4), crypt = smooth(0.62, 0.5, f2[i]) * smooth(0.45, 0.6, rr) * smooth(0.85, 0.7, rr);
        let g = 0.55 + 0.55 * fiber - 0.35 * crypt;
        g += 0.25 * Math.exp(-(((rr - 0.5) / 0.06) ** 2));            // 동공 둘레 밝은 링(콜라렛)
        g *= 1 - 0.75 * smooth(0.82, 0.98, rr);                          // 바깥 어두운 링(림버스)
        g *= 1 - 0.5 * smooth(0.45, 0.38, rr);                           // 동공 쪽
        v[i] = g;
      }
      T.irisC = grayToCanvas(mk(W, H), v, W, H, null);
    }
    // 옷 무늬 (흰 바탕에 곱해지는 회색 맵)
    {
      const W = 128, mkP = (fn) => { const v = new Float32Array(W * W); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) v[y * W + x] = fn(x / W, y / W); return grayToCanvas(mk(W, W), v, W, W, null); };
      const aa = (d, w) => smooth(w + 0.02, w - 0.02, d);
      T.pat_stripe = mkP((x, y) => 1 - 0.5 * aa(Math.abs(((y * 2) % 1) - 0.5), 0.17));
      T.pat_check = mkP((x, y) => { const a = aa(Math.abs(((x * 2) % 1) - 0.5), 0.14), b = aa(Math.abs(((y * 2) % 1) - 0.5), 0.14), t1 = aa(Math.abs(((x * 8) % 1) - 0.5), 0.06) * 0.5, t2 = aa(Math.abs(((y * 8) % 1) - 0.5), 0.06) * 0.5; return 1 - 0.28 * a - 0.28 * b - 0.12 * Math.max(t1, t2); });
      T.pat_dot = mkP((x, y) => { const dx = ((x * 4) % 1) - 0.5, dy = ((y * 4 + ((Math.floor(x * 4) % 2) * 0.5)) % 1) - 0.5; return 1 - 0.6 * aa(Math.hypot(dx, dy), 0.16); });
      T.pat_herring = mkP((x, y) => { const col = Math.floor(x * 8), fx = x * 8 - col, d = ((y * 16 + (col % 2 ? fx : -fx) * 2) % 1 + 1) % 1; return 0.78 + 0.22 * Math.sin(d * TAU); });
      { const n1 = fbm(W, W, 3, 3, 201), n2 = fbm(W, W, 4, 3, 211), n3 = fbm(W, W, 5, 2, 223), v = new Float32Array(W * W);
        for (let i = 0; i < v.length; i++) v[i] = n3[i] > 0.6 ? 0.42 : n2[i] > 0.55 ? 0.62 : n1[i] > 0.5 ? 0.8 : 1;
        T.pat_camo = grayToCanvas(mk(W, W), v, W, W, null); }
    }
    return T;
  }
  const OUTERS_SET = new Set(['labcoat', 'suit', 'jacket', 'cardigan', 'denim', 'coat', 'padding']);
  const PAT_TILE = { stripe: 0.05, check: 0.12, dot: 0.06, herring: 0.05, camo: 0.35 };
  const FABRIC = { jeans: 'twill', bootcut: 'twill', cargo: 'twill', hotpants: 'twill', shorts: 'cotton', slacks: 'wool', wide: 'wool', sweater: 'knit', turtle: 'knit', vest: 'knit', mtm: 'knit', suit: 'wool', jacket: 'leather', police: 'cotton', labcoat: 'cotton' };
  function texConfig(D) {
    if (D.style === 'anime') return {};
    const of = D.outfit || {}, fab = (k) => (FABRIC[k] || 'cotton') + 'N';
    const tileOf = { twillN: 0.014, knitN: 0.02, cottonN: 0.008, woolN: 0.012, leatherN: 0.035 };
    const F = (k, ns) => ({ normal: k, repeat: [1 / tileOf[k], 1 / tileOf[k]], nScale: ns || 0.6 });
    const skin = { normal: 'skinN', repeat: [1 / 0.022, 1 / 0.022], nScale: 0.28 };
    const cfg = {
      skin, face: Object.assign({}, skin, { nScale: 0.22 }), lidRim: skin,
      hair: { map: 'hairShell', normal: 'hairN', repeat: [1 / 0.03, 1 / 0.12], nScale: 0.5 },
      hairHi: { map: 'hairShell', normal: 'hairN', repeat: [1 / 0.03, 1 / 0.12], nScale: 0.5 },
      hairDeep: { map: 'hairShell', repeat: [1 / 0.03, 1 / 0.12] },
      hairCard: { map: 'hairC', alpha: true, normal: 'hairN', repeat: [1, 1 / 0.22], nScale: 0.6 },
      iris: { map: 'irisC', repeat: [1, 1] },
      top: F(fab(of.top)), topTrim: F(fab(of.top)), top2: F('cottonN'), shirtW: F('cottonN', 0.4),
      outer: F({ jacket: 'leatherN', labcoat: 'cottonN', cardigan: 'knitN', denim: 'twillN', padding: 'cottonN' }[of.top] || 'woolN', 0.5), outerTrim: F(of.top === 'cardigan' ? 'knitN' : 'woolN', 0.5),
      bottom: F(fab(of.bottom)), bottomTrim: F(fab(of.bottom)),
      under: F('cottonN', 0.4), underBand: F('knitN', 0.4),
      shoe: F(of.shoes === 'dress' || of.shoes === 'boots' ? 'leatherN' : 'cottonN', 0.5),
      hat: F(of.hat === 'beanie' ? 'knitN' : 'cottonN', 0.6), hatTrim: F('knitN', 0.5),
    };
    const pat = (key, pt) => { if (!pt || pt === 'none' || !PAT_TILE[pt]) return; const c = Object.assign({}, cfg[key] || {}); c.map = 'pat_' + pt; c.mapRepeat = [1 / PAT_TILE[pt], 1 / PAT_TILE[pt]]; cfg[key] = c; };
    pat(OUTERS_SET.has(of.top) ? 'outer' : 'top', of.topPattern); pat('bottom', of.bottomPattern);
    return cfg;
  }

  const GARMENT_COLORS = {
    tee: { top: '#3d6fa8' }, longtee: { top: '#e9e4dc' }, polo: { top: '#1f6b52', topTrim: '#185642' }, shirt: { top: '#f1f3f6', topTrim: '#dde1e7' },
    blouse: { top: '#f6ecef', topTrim: '#ead8dd' }, hoodie: { top: '#8a8f99', topTrim: '#7b808a' }, sweater: { top: '#b98a5a', topTrim: '#a87b4e' },
    tank: { top: '#f2f2f2', topTrim: '#e0e0e0' }, crop: { top: '#e85d7a', topTrim: '#d14d69' }, dress: { top: '#5b4b8a', topTrim: '#4a3c74' },
    police: { top: '#2c3e63', topTrim: '#1d2b47' }, labcoat: { outer: '#f5f7f9', outerTrim: '#cfd7e0', shirtW: '#9fc3e6' },
    suit: { outer: '#262c3b', outerTrim: '#1d2230', shirtW: '#f4f5f7', tie: '#7a1f2b' }, jacket: { outer: '#2a2a2d', outerTrim: '#1f1f21', top2: '#dcdcdc' },
    mtm: { top: '#8b9bb4', topTrim: '#7d8ca4' }, turtle: { top: '#2b2b2f', topTrim: '#25252a' }, vest: { top: '#5c6b4e', topTrim: '#4e5c42', shirtW: '#f2f2ee' },
    cardigan: { outer: '#d9c6a8', outerTrim: '#cbb795', top2: '#f4f2ee', button: '#7a5b3f' }, denim: { outer: '#5d7fa8', outerTrim: '#4f6f96', top2: '#f2f2f2', button: '#b08a4a' },
    coat: { outer: '#b49a74', outerTrim: '#a68c66', top2: '#2b2b2f', button: '#3a2c20' }, padding: { outer: '#1f2329', outerTrim: '#181b20', top2: '#d6d6d6' },
  };
  const BOTTOM_COLORS = {
    jeans: { bottom: '#2f4669', bottomTrim: '#2a3f60' }, slacks: { bottom: '#2b2f38', bottomTrim: '#23262e' }, shorts: { bottom: '#c2ae86', bottomTrim: '#b09c75' },
    hotpants: { bottom: '#4b6b98', bottomTrim: '#3f5d86' }, joggers: { bottom: '#3a3d44', bottomTrim: '#e8e8e8' }, cargo: { bottom: '#5c6146', bottomTrim: '#4f543b' },
    leggings: { bottom: '#1d1d22', bottomTrim: '#1d1d22' }, sweatshorts: { bottom: '#7d8592', bottomTrim: '#f0f0f0' },
    skirt: { bottom: '#3b4f74', bottomTrim: '#33456a' }, mini: { bottom: '#232327', bottomTrim: '#1b1b1e' }, pleats: { bottom: '#3e4a6e', bottomTrim: '#343f60' },
    long: { bottom: '#c9b79c', bottomTrim: '#b8a68b' }, pencil: { bottom: '#2a2a30', bottomTrim: '#202025' },
    wide: { bottom: '#d7cfc0', bottomTrim: '#c9c0b0' }, bootcut: { bottom: '#3a5578', bottomTrim: '#33496a' }, bermuda: { bottom: '#7b7a5c', bottomTrim: '#6d6c50' }, midi: { bottom: '#6b4f5a', bottomTrim: '#5d434d' }, tennis: { bottom: '#f2f2f2', bottomTrim: '#e2e2e2' },
  };
  const SHOE_COLORS = { loafers: { shoe: '#3a2418', sole: '#1a120c', shoeTrim: '#2a1a10' }, chelsea: { shoe: '#2a2220', sole: '#151110' }, sneakers: { shoe: '#ededed', sole: '#ffffff' }, dress: { shoe: '#1b1716', sole: '#0f0d0c' }, boots: { shoe: '#5a3b25', sole: '#2a1c12' }, slides: { shoe: '#2d2d33', sole: '#e5e5e5' }, flats: { shoe: '#c7a99a', sole: '#8a6f62', shoeTrim: '#f1e6df' } };
  const HAT_COLORS = { beret: { hat: '#8a2f35', hatTrim: '#7a282d' }, cap: { hat: '#1f2a44', hatTrim: '#ffffff' }, beanie: { hat: '#c24b3a', hatTrim: '#a83f30' }, police: { hat: '#1d2b47', hatTrim: '#111111' }, bucket: { hat: '#d8cdb5', hatTrim: '#4a4030' } };
  // 의상 목록 (UI·외부용)
  const CATALOG = {
    top: [['tee', '반팔티'], ['longtee', '긴팔티'], ['mtm', '맨투맨'], ['polo', '카라티'], ['shirt', '셔츠'], ['blouse', '블라우스'], ['hoodie', '후드티'], ['sweater', '니트'], ['turtle', '터틀넥'], ['vest', '니트조끼+셔츠'], ['tank', '나시'], ['crop', '크롭티'], ['dress', '원피스'], ['cardigan', '가디건'], ['denim', '청자켓'], ['jacket', '라이더 재킷'], ['coat', '트렌치코트'], ['padding', '패딩'], ['suit', '정장'], ['police', '경찰복'], ['labcoat', '의사가운'], ['none', '없음']],
    bottom: [['jeans', '청바지'], ['bootcut', '부츠컷'], ['slacks', '슬랙스'], ['wide', '와이드팬츠'], ['cargo', '카고바지'], ['joggers', '조거팬츠'], ['shorts', '반바지'], ['bermuda', '버뮤다'], ['sweatshorts', '트레이닝 반바지'], ['hotpants', '숏팬츠'], ['leggings', '레깅스'], ['skirt', '치마'], ['mini', '미니스커트'], ['pleats', '플리츠'], ['tennis', '테니스스커트'], ['pencil', 'H라인'], ['midi', '미디스커트'], ['long', '롱스커트'], ['none', '없음']],
    shoes: [['sneakers', '운동화'], ['dress', '구두'], ['loafers', '로퍼'], ['boots', '워커'], ['chelsea', '첼시부츠'], ['flats', '플랫슈즈'], ['slides', '슬리퍼'], ['none', '맨발']],
    hat: [['none', '없음'], ['cap', '야구모자'], ['beanie', '비니'], ['bucket', '버킷햇'], ['beret', '베레모'], ['police', '경찰모']],
    pattern: [['none', '무지'], ['stripe', '스트라이프'], ['check', '체크'], ['dot', '도트'], ['herring', '헤링본'], ['camo', '카모']],
    glasses: [['none', '없음'], ['glasses', '안경'], ['sun', '선글라스']],
    hair: { male: [['mid', '내린 앞머리'], ['short', '짧은머리'], ['buzz', '반삭']], female: [['long', '긴머리'], ['bangs', '앞머리 긴머리'], ['bob', '단발'], ['ponytail', '포니테일']] },
    face: [['oval', '계란형'], ['vline', 'V라인'], ['round', '둥근형'], ['square', '각진형'], ['long', '긴형']],
  };

  /* ---------------- 코디 생성기 ---------------- */
  const CLOTH_PALETTE = ['#f4f3ef', '#1d1d21', '#3a3d44', '#8a8f99', '#d7cfc0', '#b49a74', '#6b4f3a', '#26314a', '#3d6fa8', '#8fb8e8', '#2f5d4a', '#7b7a5c', '#8a2f35', '#c24b3a', '#e8a0b0', '#f2c94c'];
  const NEUTRALS = [0, 1, 2, 3, 4, 5, 6, 7], ACCENTS = [8, 9, 10, 11, 12, 13, 14, 15];
  const THEMES = {
    casual: { name: '캐주얼', top: ['tee', 'longtee', 'mtm', 'hoodie', 'polo', 'denim', 'cardigan', 'shirt'], bottom: ['jeans', 'wide', 'cargo', 'shorts', 'bermuda', 'bootcut'], fbottom: ['skirt', 'midi', 'pleats', 'jeans', 'wide'], shoes: ['sneakers', 'loafers', 'slides'], hat: ['none', 'none', 'cap', 'bucket'], pat: ['none', 'none', 'stripe', 'check', 'dot'] },
    office: { name: '오피스', top: ['shirt', 'turtle', 'vest', 'suit', 'cardigan', 'coat'], ftop: ['blouse', 'shirt', 'turtle', 'cardigan', 'suit', 'coat'], bottom: ['slacks', 'wide'], fbottom: ['slacks', 'pencil', 'midi', 'skirt', 'wide'], shoes: ['dress', 'loafers', 'chelsea'], fshoes: ['flats', 'loafers', 'dress'], hat: ['none'], pat: ['none', 'none', 'stripe', 'herring'] },
    street: { name: '스트릿', top: ['hoodie', 'mtm', 'tee', 'jacket', 'padding', 'denim'], ftop: ['crop', 'hoodie', 'mtm', 'jacket', 'padding', 'tank'], bottom: ['cargo', 'joggers', 'jeans', 'bootcut', 'wide'], fbottom: ['cargo', 'mini', 'hotpants', 'jeans', 'joggers'], shoes: ['sneakers', 'boots', 'chelsea'], hat: ['cap', 'beanie', 'bucket', 'none'], pat: ['none', 'camo', 'check', 'none'] },
    sporty: { name: '스포티', top: ['tee', 'tank', 'hoodie', 'mtm'], ftop: ['tee', 'crop', 'tank', 'hoodie'], bottom: ['joggers', 'sweatshorts', 'shorts'], fbottom: ['leggings', 'tennis', 'sweatshorts', 'joggers'], shoes: ['sneakers', 'slides'], hat: ['cap', 'none'], pat: ['none', 'none', 'stripe'] },
    school: { name: '교복', top: ['vest', 'shirt', 'cardigan'], ftop: ['vest', 'blouse', 'cardigan'], bottom: ['slacks'], fbottom: ['pleats', 'tennis'], shoes: ['loafers', 'sneakers'], hat: ['none'], pat: ['none'], bpat: ['check', 'none'] },
    formal: { name: '포멀', top: ['suit', 'coat', 'turtle'], ftop: ['dress', 'suit', 'coat', 'blouse'], bottom: ['slacks'], fbottom: ['pencil', 'long', 'slacks', 'midi'], shoes: ['dress', 'chelsea'], fshoes: ['flats', 'dress'], hat: ['none', 'none', 'beret'], pat: ['none'] },
    winter: { name: '겨울', top: ['padding', 'coat', 'turtle', 'sweater', 'cardigan'], bottom: ['jeans', 'slacks', 'wide', 'cargo'], fbottom: ['jeans', 'long', 'wide', 'midi'], shoes: ['chelsea', 'boots', 'sneakers'], hat: ['beanie', 'none', 'beret'], pat: ['none', 'check', 'herring'] },
  };
  function randomOutfit(gender, theme, seed, age) {
    const r = rng(seed === undefined ? (Math.random() * 1e9) | 0 : seed), pick = (a) => a[Math.floor(r() * a.length)], F = gender === 'female';
    const keys = Object.keys(THEMES), th = THEMES[theme] || THEMES[pick(keys)];
    const okC = (x) => age !== 'child' || !CHILD_BLOCK.includes(x);
    const fl = (a) => { const b = a.filter(okC); return b.length ? b : ['tee']; };
    const top = pick(fl(F && th.ftop ? th.ftop : th.top).filter(x => age !== 'child' || !['suit', 'police', 'labcoat'].includes(x)).concat(age === 'child' ? ['tee'] : [])), bottom = top === 'dress' ? 'none' : pick(fl(F && th.fbottom ? th.fbottom : th.bottom).concat(age === 'child' ? [F ? 'skirt' : 'shorts'] : []));
    const outfit = { top, bottom, shoes: pick(F && th.fshoes ? th.fshoes : th.shoes), hat: pick(th.hat), glasses: r() < 0.15 ? 'glasses' : r() < 0.08 ? 'sun' : 'none', watch: r() < 0.35, necklace: F && r() < 0.35, earrings: F && r() < 0.45 };
    outfit.topPattern = pick(th.pat); outfit.bottomPattern = pick(th.bpat || ['none', 'none', 'none', 'check']);
    if (outfit.topPattern !== 'none' && outfit.bottomPattern !== 'none') outfit.bottomPattern = 'none'; // 무늬는 한 곳만
    const P = CLOTH_PALETTE, c1 = P[r() < 0.55 ? pick(NEUTRALS) : pick(ACCENTS)];
    let c2 = P[pick(NEUTRALS)]; if (c2 === c1) c2 = P[(NEUTRALS.indexOf(P.indexOf(c1)) + 3) % 8];
    const colors = { top: c1, topTrim: shade(c1, 0.86), bottom: c2, bottomTrim: shade(c2, 0.88) };
    if (OUTERS_SET.has(top)) { colors.outer = c1; colors.outerTrim = shade(c1, 0.86); colors.top2 = P[pick([0, 1, 3, 4])]; }
    colors.shoe = P[pick(outfit.shoes === 'sneakers' || outfit.shoes === 'slides' ? [0, 0, 1, 3, 7] : [1, 6, 5, 2])];
    if (outfit.hat !== 'none') colors.hat = P[pick([1, 7, 12, 4, 10])];
    return { outfit, colors, theme: Object.keys(THEMES).find(k => THEMES[k] === th) };
  }
  const SKIN_TONES = ['#f2d3c0', '#efcfba', '#e6bea0', '#d8a688', '#c99470', '#a8754f', '#7a5236'];
  const HAIR_COLORS = ['#141010', '#1d1612', '#2e211b', '#3e2a1f', '#5a3a26', '#7b5536', '#a57b52', '#c9a36a'];
  function randomPerson(seed, o) { // NPC 한 명 설정 (나이/성별/체형/얼굴/머리/옷 전부)
    o = o || {}; const r = rng(seed === undefined ? (Math.random() * 1e9) | 0 : seed), pick = (a) => a[Math.floor(r() * a.length)], sl = (k) => (r() - 0.5) * 2 * k;
    const gender = o.gender || (r() < 0.5 ? 'male' : 'female');
    const age = o.age || (r() < 0.15 ? 'child' : r() < 0.18 ? 'senior' : 'adult');
    const F = gender === 'female';
    const hairList = CATALOG.hair[gender].map(x => x[0]).filter(h => !(age === 'senior' && (h === 'long' || h === 'bangs')));
    const ro = randomOutfit(gender, o.theme || (age === 'senior' ? pick(['casual', 'formal', 'winter']) : age === 'child' ? pick(['casual', 'sporty', 'school']) : undefined), (seed || 0) + 7, age);
    const colors = Object.assign({}, ro.colors, { skin: pick(SKIN_TONES), hair: age === 'senior' ? pick(['#a9a6a2', '#bdb8b2', '#8b8580', '#d6d2cc']) : pick(HAIR_COLORS), iris: pick(['#2a1c14', '#3d2a1f', '#4a3222', '#5a3a26']) });
    return {
      gender, age, quality: o.quality || 'low', hair: pick(hairList),
      body: { height: sl(0.6), weight: age === 'child' ? sl(0.4) : sl(0.7), muscle: age === 'adult' ? sl(0.6) : 0, chest: F && age !== 'child' ? sl(0.6) : 0, waist: sl(0.4), hips: age === 'child' ? 0 : sl(0.5), legs: sl(0.4), arms: sl(0.4), shoulders: sl(0.4) },
      face: { shape: pick(['oval', 'oval', 'vline', 'round', 'square', 'long']), eyes: sl(0.5), nose: sl(0.5), lips: sl(0.5) },
      outfit: ro.outfit, colors,
    };
  }
  function countCombos() { // 고를 수 있는 코디 경우의 수
    const C = CATALOG, cl = CLOTH_PALETTE.length;
    return C.top.length * C.pattern.length * cl * C.bottom.length * C.pattern.length * cl * C.shoes.length * cl * C.hat.length * C.glasses.length * 8;
  }

  const CHILD_BLOCK = ['crop', 'tank', 'hotpants', 'mini', 'leggings', 'none'];
  const DEFAULT_COLORS = {
    male: { skin: '#d8a688', brow: '#15110f', browBase: '#9a7564', hair: '#1d1612', iris: '#4a3222', lip: '#ab7a6e', top: '#3d6fa8', bottom: '#2c3a52', shoe: '#e8e8e8', sole: '#f6f6f6', under: '#2f3846', underBand: '#d6dbe2', eyeshadow: '#8a5e52' },
    female: { skin: '#efcfba', hair: '#2e211b', iris: '#3d2a1f', lip: '#c97d7b', brow: '#5a4136', browBase: '#c9a592', top: '#e6dcd2', bottom: '#3b4f74', shoe: '#f2f2f2', sole: '#ffffff', under: '#ebcdd0', underBand: '#d7a9b0', eyeshadow: '#a26b62' },
  };

  /* ---------------- 머리(얼굴) 조형 ---------------- */
  // 단위구 방향 (u=좌우, v=위아래, w=앞뒤) → 머리 표면. 코·입술·눈두덩까지 하나의 피부면으로 조각.
  const FACE = {
    male: { noseW: 0.86, noseH: 0.19, tipV: -0.34, ml: -0.6, lipW: 0.29, ulT: 0.058, llT: 0.084, ulH: 0.023, llH: 0.036, crease: 0.02, lidFold: 0.012, blush: 0.12, stub: 0.16, eyeU: 0.378, eyeV: -0.01, er: 0.0142, tilt: 0.06, cheekFat: 0.004, smile: 0.022, apple: 0.012, aegyo: 0.014, temple: 0.08, socket: 0.08, socketW: 0.2, socket2: 0.055, muzzle: 0.016 },
    female: { noseW: 0.64, noseH: 0.15, tipV: -0.33, ml: -0.6, lipW: 0.31, ulT: 0.062, llT: 0.09, ulH: 0.03, llH: 0.042, crease: 0.016, lidFold: 0.01, blush: 0.6, stub: 0, eyeU: 0.372, eyeV: -0.01, er: 0.0152, tilt: 0.07, cheekFat: 0.016, smile: 0.028, apple: 0.022, aegyo: 0.02, temple: 0.1, socket: 0.08, socketW: 0.2, socket2: 0.06, muzzle: 0.012 },
  };
  const ANIME = {
    male: { noseW: 0.5, noseH: 0.035, tipV: -0.36, ml: -0.56, lipW: 0.17, ulT: 0.03, llT: 0.04, ulH: 0.004, llH: 0.008, crease: 0.014, lidFold: 0.0, blush: 0.3, stub: 0, eyeU: 0.42, eyeV: -0.09, er: 0.0192, tilt: 0.05, cheekFat: 0.018, smile: 0.012 },
    female: { noseW: 0.45, noseH: 0.03, tipV: -0.35, ml: -0.55, lipW: 0.15, ulT: 0.03, llT: 0.04, ulH: 0.005, llH: 0.01, crease: 0.013, lidFold: 0.0, blush: 0.75, stub: 0, eyeU: 0.42, eyeV: -0.1, er: 0.0212, tilt: 0.09, cheekFat: 0.024, smile: 0.014 },
  };
  // 얼굴형 프리셋 → 머리 형태 보정
  const FACE_SHAPES = {
    oval: {},
    vline: { jaw: 0.1, jawW: -0.05, chin: 0.015, rx: 0.98 },
    round: { jaw: -0.1, jawW: 0.03, chin: -0.02, rx: 1.04, ry: 0.97 },
    square: { jaw: -0.08, jawW: 0.12, chin: 0.0, rx: 1.02 },
    long: { ry: 1.06, rx: 0.97, chin: 0.01 },
  };
  function faceConfig(gender, style, face, age) {
    face = face || {};
    const anime = style === 'anime';
    const F = Object.assign({}, (anime ? ANIME : FACE)[gender]);
    if (age === 'child') Object.assign(F, { er: F.er * 1.1, noseH: F.noseH * 0.55, noseW: F.noseW * 0.82, tipV: -0.36, stub: 0, lipW: F.lipW * 0.82, ulH: F.ulH * 0.9, llH: F.llH * 1.0, cheekFat: 0.04, apple: 0.02, socket: 0.05, socket2: (F.socket2 || 0) * 0.6, blush: 0.75, muzzle: 0.01, temple: 0.04, ml: -0.62 });
    if (age === 'senior') Object.assign(F, { ulH: F.ulH * 0.55, llH: F.llH * 0.65, ulT: F.ulT * 0.8, llT: F.llT * 0.85, noseH: F.noseH * 1.08, noseW: F.noseW * 1.1, stub: gender === 'male' ? 0.14 : 0, cheekFat: F.cheekFat * 0.5, aegyo: 0, apple: 0, wrinkle: 1, smile: F.smile * 0.6 });
    F.age = age || 'adult';
    const e = clamp(+face.eyes || 0, -1, 1), n = clamp(+face.nose || 0, -1, 1), l = clamp(+face.lips || 0, -1, 1);
    F.er *= 1 + 0.13 * e;
    F.noseH *= 1 + 0.35 * n; F.noseW *= 1 + 0.15 * n;
    F.ulH *= 1 + 0.55 * l; F.llH *= 1 + 0.55 * l; F.lipW *= 1 + 0.1 * l;
    F.sk = F.er / 0.0124;
    F.anime = anime;
    const shape = FACE_SHAPES[face.shape] || {};
    return { F, shape };
  }
  function makeHeadFn(H, female, F) {
    const gs = (u, v, cu, cv, w) => Math.exp(-((u - cu) * (u - cu) + (v - cv) * (v - cv)) / (w * w));
    const g2 = (u, v, cu, cv, ru, rv) => Math.exp(-(((u - cu) / ru) ** 2) - (((v - cv) / rv) ** 2));
    const g1 = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
    const segD = (u, v, a, b) => { // 점과 선분 거리
      const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((u - a[0]) * dx + (v - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
      return Math.hypot(u - a[0] - dx * t, v - a[1] - dy * t);
    };
    const NV0 = 0.1, NVT = F.tipV, NVB = F.tipV - 0.085, ML = F.ml || -0.585;
    // 특징 계산 (변위 + 색 가중치)
    function feat(u, v, w) {
      const front = smooth(0.12, 0.62, w), au = Math.abs(u);
      let dz = 0, dr = 0;
      const W = { lip: 0, blush: 0, dark: 0, stub: 0, shadow: 0, eyesh: 0 };
      if (front <= 0) return { dz, dr, W };
      // --- 이마/눈썹뼈/눈두덩 ---
      dz += H.brow * (F.anime ? 0.2 : 0.8) * g2(au, v, 0.36, 0.2, 0.26, 0.11);
      dz += 0.03 * gs(u, v, 0, 0.22, 0.3);
      dz -= (F.socket || 0.072) * F.sk * g2(au, v, F.eyeU, F.eyeV, (F.socketW || 0.16) * F.sk, 0.13 * F.sk);
      if (F.socket2) { const q2 = ((au - F.eyeU - 0.012) / (0.215 * F.sk)) ** 2 + ((v - F.eyeV + 0.004) / (0.085 * F.sk)) ** 2; dz -= F.socket2 * F.sk * Math.exp(-Math.pow(q2, 1.6)); } // 눈꺼풀 틈 모양으로 파인 홈              // 눈 들어갈 자리
      dz += F.lidFold * g2(au, v, F.eyeU + 0.02, F.eyeV + 0.125, 0.15, 0.045); // 윗눈꺼풀 위 볼륨
      dz -= (F.anime ? 0 : 0.012) * g2(au, v, F.eyeU - 0.04, F.eyeV - 0.14, 0.13, 0.035);    // 눈 밑 고랑
      dz += (F.aegyo || 0.012) * g2(au, v, F.eyeU + 0.01, F.eyeV - 0.105 * F.sk, 0.15 * F.sk, 0.032);              // 애교살/눈 밑 살
      if (F.apple) dz += F.apple * g2(au, v, 0.43, -0.27, 0.15, 0.13);                    // 웃을 때 올라오는 앞광대
      W.shadow = (F.anime ? 0 : 0.75) * g2(au, v, F.eyeU, F.eyeV + 0.04, 0.2 * F.sk, 0.12 * F.sk);
      if (female) W.eyesh = g2(au, v, F.eyeU + 0.03, F.eyeV + 0.1 * F.sk, 0.17 * F.sk, 0.055 * F.sk);
      // --- 광대/볼 ---
      dr += H.cheek * g2(au, v, 0.6, -0.18, 0.2, 0.15);
      dz += F.cheekFat * g2(au, v, 0.42, -0.32, 0.18, 0.16);
      dz -= (female ? 0.012 : F.anime ? 0.02 : 0.032) * g2(au, v, 0.5, -0.55, 0.13, 0.12);
      W.blush = F.blush * g2(au, v, 0.48, -0.26, 0.17, 0.13);
      // --- 코 (콧대 → 코끝 → 콧볼) ---
      if (!F.anime) {
        const mm = 1 / (1000 * H.rz), uu = 1 / (1000 * H.rx);      // 1mm 를 dz / u 단위로
        const NW = F.noseW, P = F.noseH;                             // P: 코끝 높이 (dz 단위)
        const s = clamp((NV0 - v) / (NV0 - NVT), 0, 1);              // 0 미간 → 1 코끝
        const under = smooth(NVB + 0.005, NVT - 0.035, v);           // 코 밑면에서 급하게 떨어짐
        const top = smooth(NV0 + 0.09, NV0 - 0.01, v);
        // 콧대: 위가 평평하고 옆이 가파른 단면 (삼각 쐐기 X)
        const bw = (4.6 + 1.2 * s) * uu * NW;
        const bridgeH = (0.3 + 0.7 * Math.pow(s, 1.15)) * P * 0.86;
        const cs = Math.exp(-Math.pow(Math.abs(u) / bw, 3.2));
        const base = Math.exp(-((u / (bw * 2.0)) ** 2));             // 코 옆면 → 볼로 부드럽게
        dz += bridgeH * (0.8 * cs + 0.2 * base) * top * under;
        // 코끝(둥근 구) – 콧대보다 살짝 넓고 도톰
        const tipQ = ((u / (7.6 * uu * NW)) ** 2) + (((v - (NVT - 0.004)) / 0.062) ** 2);
        dz += P * 0.24 * Math.pow(Math.max(0, 1 - tipQ), 0.8) * smooth(NVB - 0.012, NVT - 0.055, v);   // 둥근 코끝(방울)
        dz -= P * 0.03 * g2(u, v, 0, NVT + 0.065, 5 * uu * NW, 0.04);                                   // 코끝 위 살짝 들어감 → 코끝이 동그랗게 떨어짐
        // 콧볼(양옆 날개) + 콧볼 주름
        const ax = 10.2 * uu * NW, ay = NVT - 0.04;
        const alQ = (((au - ax) / (5.4 * uu * NW)) ** 2) + (((v - ay) / 0.05) ** 2);
        dz += P * 0.32 * Math.exp(-alQ * 1.6) * smooth(NVB - 0.015, NVT - 0.075, v);
        const ring = g1(Math.sqrt(alQ), 1.15, 0.22);
        dz -= 1.0 * mm * ring * smooth(NVB - 0.03, NVT - 0.02, v) * smooth(ax * 0.5, ax * 1.2, au);
        // 콧구멍 + 코기둥
        const nsQ = (((au - 4.6 * uu * NW) / (3.2 * uu * NW)) ** 2) + (((v - (NVB + 0.016)) / 0.017) ** 2);
        dz -= 1.6 * mm * Math.exp(-nsQ * 2);
        W.dark += 0.6 * Math.exp(-nsQ * 1.6);
        W.shadow += 0.28 * ring * smooth(ax * 0.6, ax * 1.25, au) * smooth(NVB - 0.03, NVT - 0.02, v);
        W.blush += 0.12 * Math.exp(-tipQ);                            // 코끝 살짝 붉게
      } else {
        const s = clamp((NV0 - v) / (NV0 - NVT), 0, 1);
        const prof = F.noseH * (0.1 + 0.9 * Math.pow(s, 1.3));
        const wb = F.noseW * (0.06 + 0.04 * s * s);
        let h = prof * Math.exp(-((u / wb) ** 2) * 1.6);
        h *= smooth(NV0 + 0.07, NV0 - 0.02, v);
        h *= smooth(NVB - 0.01, NVT - 0.015, v);
        dz += h;
        dz += F.noseH * 0.28 * g2(u, v, 0, NVT + 0.005, 0.08 * F.noseW, 0.055) * smooth(NVB - 0.02, NVT - 0.02, v);
        const ala = g2(au, v, 0.115 * F.noseW, NVT - 0.055, 0.06 * F.noseW, 0.045);
        dz += F.noseH * (F.anime ? 0.1 : 0.28) * ala;
        // 콧볼 주름(코 옆 그늘)
        const ring = g1(Math.hypot((au - 0.115 * F.noseW) / (0.085 * F.noseW), (v - (NVT - 0.05)) / 0.065), 1.0, 0.18);
        dz -= (F.anime ? 0 : 0.007) * ring * smooth(NVT - 0.12, NVT - 0.03, v) * smooth(0.05, 0.1, au);
        W.dark += (F.anime ? 0.15 : 0.55) * g2(au, v, 0.055 * F.noseW, NVB + 0.012, 0.03 * F.noseW, 0.016); // 콧구멍
        W.shadow += (F.anime ? 0 : 0.4) * ring * smooth(0.06, 0.11, au);
      }
      // --- 인중 ---
      {
        const inP = smooth(NVB + 0.01, NVB - 0.03, v) * smooth(ML + 0.04, ML + 0.075, v);
        dz += 0.0035 * g1(au, 0.034, 0.02) * inP;
        dz -= 0.003 * g1(u, 0, 0.018) * inP;
        dz += 0.012 * g2(u, v, 0, NVB - 0.01, 0.07, 0.03); // 코 밑 연결
      }
      // --- 입술 ---
      {
        const LW = F.lipW, t = au / LW;
        const mlv = ML + F.smile * t * t;
        const wf = smooth(1.15, 0.6, t);
        const top = mlv + F.ulT * (1 - 0.5 * t * t) + 0.011 * g1(au, 0.055 * LW / 0.25, 0.03) - 0.009 * g1(u, 0, 0.022);
        const bot = mlv - F.llT * (1 - 0.55 * t * t);
        if (v >= mlv) {
          const q = (v - mlv) / Math.max(top - mlv, 0.01);
          const p = q < 1 ? Math.pow(Math.sin(q * PI), 1.35) * (0.6 + 0.4 * q) : 0;
          dz += F.ulH * wf * p;       // 윗입술 + 테두리
          W.lip = wf * smooth(top + 0.018, top - 0.012, v);
        } else {
          const q = (mlv - v) / Math.max(mlv - bot, 0.01);
          const p = q < 1 ? Math.pow(Math.sin(Math.pow(q, 0.85) * PI), 1.3) : 0;
          dz += F.llH * wf * p;
          W.lip = wf * smooth(bot - 0.02, bot + 0.012, v);
        }
        dz -= F.crease * smooth(1.25, 0.85, t) * g1(v, mlv, 0.011);              // 입술 사이
        dz -= 0.008 * g2(au, v, LW * 1.02, ML, 0.03, 0.03);                      // 입꼬리
        W.dark += 0.75 * smooth(1.08, 0.75, t) * g1(v, mlv, 0.008) + 0.35 * g2(au, v, LW, ML, 0.02, 0.02);
        dz += (F.anime ? 0.012 : F.muzzle || 0.03) * g2(u, v, 0, -0.6, 0.38, 0.22);                              // 입 주변 돌출(주둥이)
        dz -= (F.anime ? 0 : 0.018) * g1(v, -0.755, 0.035) * smooth(0.36, 0.14, au);             // 턱 위 주름
      }
      if (F.wrinkle) { // 노인 주름: 이마 가로줄, 눈가, 팔자, 턱살(심술보), 눈 밑 처짐
        const wk = F.wrinkle * 1.6;
        for (const yv of [0.42, 0.5, 0.58]) { const l = g1(v, yv + 0.01 * Math.sin(u * 6), 0.012) * smooth(0.55, 0.15, au); dz -= 0.0035 * wk * l; W.shadow += 0.35 * wk * l; }
        for (const a of [-0.08, 0, 0.08]) { const d2 = Math.hypot(au - (F.eyeU + 0.2), v - (F.eyeV + a)) ; const l = g1(d2, 0.0, 0.025) * smooth(F.eyeU + 0.12, F.eyeU + 0.18, au); dz -= 0.002 * wk * l; W.shadow += 0.3 * wk * l; }
        const dN = segD(au, v, [0.16 * F.noseW, NVT - 0.03], [F.lipW + 0.06, ML - 0.09]);
        dz -= 0.008 * wk * g1(dN, 0, 0.028); W.shadow += 0.45 * wk * g1(dN, 0, 0.022);
        const dM = segD(au, v, [F.lipW + 0.02, ML - 0.02], [F.lipW + 0.07, ML - 0.22]);
        dz -= 0.005 * wk * g1(dM, 0, 0.022); W.shadow += 0.3 * wk * g1(dM, 0, 0.018);
        dz += 0.01 * wk * g2(au, v, 0.55, -0.66, 0.12, 0.12);                                   // 볼살 처짐
        dz += 0.008 * wk * g2(au, v, F.eyeU, F.eyeV - 0.16, 0.13, 0.04); W.shadow += 0.25 * wk * g2(au, v, F.eyeU, F.eyeV - 0.2, 0.13, 0.03); // 눈 밑 지방
      }
      // --- 턱 ---
      dz += H.chin * g2(u, v, 0, -0.97, 0.24, 0.16);
      if (!female) dz -= 0.006 * g2(u, v, 0, -0.95, 0.025, 0.06); // 남: 턱 보조개 살짝
      // 수염 그늘 (남)
      if (F.stub) {
        const low = smooth(-0.42, -0.56, v) * smooth(0.95, 0.75, au);
        const must = smooth(NVB - 0.005, NVB - 0.03, v) * smooth(ML + 0.02, ML + 0.05, v) * smooth(F.lipW + 0.1, F.lipW, au);
        const cheekB = smooth(0.5, 0.68, au) * smooth(-0.22, -0.38, v) * smooth(0.95, 0.8, au);
        W.stub = F.stub * Math.max(low, must, cheekB) * (1 - W.lip);
      }
      dz *= front; dr *= front;
      for (const k in W) W[k] = clamp(W[k] * front, 0, 1);
      return { dz, dr, W };
    }
    function fn(u, v, w) {
      let x = u, y = v, z = w;
      x *= 1 + H.jawW * gs(Math.abs(u) * 0.6, v, 0.3, -0.55, 0.4);
      if (v < 0) {
        const t = -v;
        x *= (1 - H.jaw * Math.pow(t, 2.2)) * (1 + (H.chinW || 0) * smooth(0.72, 1.0, t));
        if (H.chinFlat) y *= 1 - H.chinFlat * Math.pow(t, 6);
        if (H.tuck) { // 턱선: 턱끝(앞 아래) → 귀 밑 턱각(옆 뒤)을 잇는 선 아래를 목 쪽으로 깎아냄
          const vJ = lerp(-0.6, -0.97, smooth(-0.25, 0.92, w));           // 턱선 높이
          const k = smooth(vJ + 0.1, vJ - 0.06, v) * smooth(0.97, 0.78, w);
          x *= 1 - H.tuck * 1.5 * k; z *= 1 - H.tuck * 1.9 * k; y *= 1 - H.tuck * 0.35 * k;
        }
        y *= (1.0 + 0.07 * t) * (H.lower || 1);
        if (w < 0.2) z = z * (1 - 0.55 * t * smooth(0.2, -0.6, w));
      } else x *= 1 - (F.temple || 0.06) * v * v;
      if (w < 0) z *= 1.06 + 0.06 * Math.max(v, 0);
      if (w > 0) {
        z *= 1 - 0.16 * Math.pow(w, 3) * (1 - 0.5 * Math.abs(v));
        x *= 1 - 0.05 * w * (1 - smooth(0.15, 0.45, v));
      }
      const f = feat(u, v, w);
      x += Math.sign(u) * f.dr; z += f.dz;
      return [x * H.rx, y * H.ry, z * H.rz];
    }
    fn.weights = (u, v, w) => feat(u, v, w).W;
    fn.F = F;
    return fn;
  }

  // 얼굴 쪽에 정점을 몰아준 고해상도 구 그리드 (+ 정점 색 가중치)
  function faceGrid(fn, segU, segV, center) {
    const g = geo(); g.wt = [];
    const rows = [];
    // 밀도 함수를 적분해 얼굴 영역(눈썹~턱, 정면)에 정점을 몰아줌
    const axis = (n, lo, hi, dens, closed) => {
      const M = 2000, cdf = [0];
      for (let k = 1; k <= M; k++) { const x = lo + (hi - lo) * (k - 0.5) / M; cdf.push(cdf[k - 1] + dens(x)); }
      const tot = cdf[M], out = [];
      let k = 0;
      for (let i = 0; i <= (closed ? n - 1 : n); i++) {
        const target = (tot * i) / n;
        while (k < M && cdf[k + 1] < target) k++;
        if (k >= M) { out.push(hi); continue; }
        const f = (target - cdf[k]) / Math.max(cdf[k + 1] - cdf[k], 1e-9);
        out.push(lo + (hi - lo) * (k + clamp(f, 0, 1)) / M);
      }
      return out;
    };
    const LAT = axis(segV, -PI / 2, PI / 2, (x) => 1 + 3.2 * smooth(-1.05, -0.85, x) * smooth(0.5, 0.3, x), false);
    const LON = axis(segU, -PI, PI, (x) => 1 + 3.0 * smooth(1.0, 0.75, Math.abs(x)), true); LON.push(LON[0] + TAU);
    for (let i = 0; i <= segV; i++) {
      const lat = LAT[i];
      const row = [];
      for (let j = 0; j <= segU; j++) {
        const lon = LON[j];
        const u = Math.cos(lat) * Math.sin(lon), v = Math.sin(lat), w = Math.cos(lat) * Math.cos(lon);
        const p = fn(u, v, w);
        const W = fn.weights(u, v, w);
        row.push(g.pos.length / 3);
        g.pos.push(p[0] + center[0], p[1] + center[1], p[2] + center[2]); g.uv.push(lon * 0.09, lat * 0.1);
        g.wt.push(W.lip, W.blush, W.dark, W.stub, W.shadow, W.eyesh);
      }
      rows.push(row);
    }
    for (let i = 0; i < segV; i++) for (let j = 0; j < segU; j++) {
      const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j], d = rows[i + 1][j + 1];
      g.idx.push(a, b, c, b, d, c);
    }
    return orientOutward(g, center);
  }

  // 얼굴 정점 색: 가중치 → sRGB
  function faceColor(colors) {
    const S = hex3(colors.skin), L0 = hex3(colors.lip);
    const L = [L0[0] * 0.72 + S[0] * 0.25, L0[1] * 0.72 + S[1] * 0.2, L0[2] * 0.72 + S[2] * 0.2]; // 입술을 피부톤에 살짝 섞어 자연스럽게 (진분홍 입술 방지)
    const BL = [S[0] * 0.98, S[1] * 0.74, S[2] * 0.72];
    const SH = [S[0] * 0.9, S[1] * 0.8, S[2] * 0.78];
    const ST = [S[0] * 0.74, S[1] * 0.72, S[2] * 0.76];
    const ES = hex3(colors.eyeshadow || '#9a6a5c');
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    return function (w) {
      let c = S;
      c = mix(c, SH, w[4] * 0.55);
      c = mix(c, ES, w[5] * 0.32);
      c = mix(c, BL, w[1] * 0.4);
      c = mix(c, ST, w[3] * 0.55);
      c = mix(c, L, w[0]);
      const k = 1 - 0.62 * w[2];
      return [c[0] * k, c[1] * k, c[2] * k];
    };
  }
  function hex3(h) { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }

  function sphereGrid(fn, segU, segV, keep, anyKeep) { // 단위구를 fn으로 변형한 메쉬, keep(u,v,w)로 부분 선택
    const g = geo(), vid = [];
    for (let i = 0; i <= segV; i++) {
      const lat = -PI / 2 + (i / segV) * PI, row = [];
      for (let j = 0; j <= segU; j++) {
        const lon = (j / segU) * TAU + PI;
        const u = Math.cos(lat) * Math.sin(lon), v = Math.sin(lat), w = Math.cos(lat) * Math.cos(lon);
        const p = fn(u, v, w);
        row.push({ i: g.pos.length / 3, u, v, w }); g.pos.push(p[0], p[1], p[2]); g.uv.push(lon * 0.09, lat * 0.1);
      }
      vid.push(row);
    }
    for (let i = 0; i < segV; i++) for (let j = 0; j < segU; j++) {
      const a = vid[i][j], b = vid[i][j + 1], c = vid[i + 1][j], d = vid[i + 1][j + 1];
      if (keep) {
        const k = (q) => keep(q.u, q.v, q.w);
        if (anyKeep ? !(k(a) || k(b) || k(c) || k(d)) : !(k(a) && k(b) && k(c) && k(d))) continue;
      }
      g.idx.push(a.i, b.i, c.i, b.i, d.i, c.i);
    }
    return g;
  }

  /* ---------------- 손 ---------------- */
  function buildHand(nd, B, mats) {
    const s = B.handS;
    const palm = loft([
      { y: 0.012, rx: 0.015 * s, rz: 0.024 * s },
      { y: -0.02, rx: 0.016 * s, rz: 0.033 * s, n: 2.3 },
      { y: -0.055, rx: 0.0145 * s, rz: 0.04 * s, n: 2.5 },
      { y: -0.082 * s, rx: 0.0118 * s, rz: 0.04 * s, n: 2.5 },
    ], { segs: 24, sub: 3, start: 'open', end: 'dome', domeE: 0.01 });
    put(nd, 'skin', palm);
    // 손등 중수골 + 손가락 뿌리 관절(너클)
    [[0.027, 0.0055], [0.009, 0.006], [-0.009, 0.0058], [-0.026, 0.005]].forEach(([z, r]) => {
      put(nd, 'skin', tube([[0.0105 * s, -0.012 * s, z * s * 0.7], [0.0115 * s, -0.05 * s, z * s * 0.9], [0.0098 * s, -0.08 * s, z * s]], (t) => r * s * (0.55 + 0.45 * t), (t) => 0.0022 * s * (0.6 + 0.6 * t), 8, [1, 0, 0]));
      put(nd, 'skin', transformGeo(ellipsoid(0.0045 * s, 0.006 * s, r * s * 1.1, 12), [0.0085 * s, -0.083 * s, z * s]));
    });
    // 손바닥 살 (새끼쪽 두덩)
    put(nd, 'skin', transformGeo(ellipsoid(0.008 * s, 0.03 * s, 0.012 * s, 14), [-0.007 * s, -0.045 * s, -0.026 * s]));
    // 엄지 두덩
    put(nd, 'skin', transformGeo(ellipsoid(0.014 * s, 0.026 * s, 0.016 * s, 14), [-0.006 * s, -0.035 * s, 0.03 * s], [0.3, 0, 0]));
    // 손가락: [z위치, 길이, 반지름, 휨]
    const F = [[0.027, 0.08, 0.0088, 0.2], [0.009, 0.088, 0.0092, 0.26], [-0.009, 0.083, 0.0088, 0.32], [-0.026, 0.066, 0.0076, 0.4]];
    const fingers = [];
    F.forEach((f, fi) => {
      let parent = nd, y = (-0.084 - (fi === 1 ? 0.004 : fi === 2 ? 0.002 : 0)) * s, z = f[0] * s;
      const segL = [0.45, 0.3, 0.25].map(k => k * f[1] * s), seg = [];
      for (let k = 0; k < 3; k++) {
        const jn = add(parent, node('finger' + fi + '_' + k, k === 0 ? [0, y, z] : [0, -segL[k - 1], 0], [0, 0, -f[3] * (k === 0 ? 0.6 : 1)]));
        const r0 = f[2] * s * (1 - k * 0.1), r1 = f[2] * s * (1 - (k + 1) * 0.1);
        const fk = [{ y: 0, rx: r0 * 0.92, rz: r0 }, { y: -segL[k] * 0.5, rx: (r0 + r1) * 0.43, rz: (r0 + r1) * 0.48, b: k === 2 ? 0 : 0.0006 * s }, { y: -segL[k], rx: r1 * 0.9, rz: r1 }];
        if (k === 2) fk[1] = Object.assign(fk[1], { f: 0, b: 0.0012 * s }); // 손끝 지문 쪽 볼륨
        put(jn, 'skin', loft(fk, { segs: 14, sub: 3, start: 'dome', end: 'dome', domeE: k === 2 ? r1 * 1.15 : undefined }));
        if (k < 2) put(jn, 'skinDark', transformGeo(tube([[r0 * 0.75, -segL[k] + 0.0005, -r1 * 0.6], [r0 * 0.95, -segL[k] + 0.0005, 0], [r0 * 0.75, -segL[k] + 0.0005, r1 * 0.6]], 0.00035, 0.00025, 4, [0, 1, 0]), [0, 0, 0])); // 마디 주름
        // 마디 주름 볼륨
        if (k > 0) put(jn, 'skin', transformGeo(ellipsoid(r0 * 0.98, r0 * 0.7, r0 * 1.02, 10), [0, 0, 0]));
        if (k === 2) { put(jn, 'nail', transformGeo(ellipsoid(0.0012 * s + r1 * 0.1, segL[k] * 0.36, r1 * 0.72, 14, { n: 2.6 }), [r1 * 0.83, -segL[k] * 0.62, 0])); put(jn, 'nailBed', transformGeo(ellipsoid(0.0008 * s + r1 * 0.09, segL[k] * 0.08, r1 * 0.45, 10), [r1 * 0.86, -segL[k] * 0.32, 0])); }
        seg.push(jn); parent = jn;
      }
      fingers.push(seg);
    });
    // 엄지
    let tp = nd;
    const tl = [0.034, 0.028, 0.025];
    const thumb = [];
    for (let k = 0; k < 3; k++) {
      const jn = add(tp, node('thumb_' + k, k === 0 ? [-0.004 * s, -0.022 * s, 0.03 * s] : [0, -tl[k - 1] * s, 0], k === 0 ? [-0.75, 0.35, -0.25] : [-0.1, 0, -0.18]));
      const r = (0.0105 - k * 0.0008) * s;
      put(jn, 'skin', loft([{ y: 0, rx: r, rz: r * 1.05 }, { y: -tl[k] * s, rx: r * 0.9, rz: r * 0.92 }], { segs: 12, sub: 2, start: 'dome', end: 'dome' }));
      if (k === 2) put(jn, 'nail', transformGeo(ellipsoid(0.003 * s, tl[k] * s * 0.33, r * 0.75, 10), [r * 0.78, -tl[k] * s * 0.62, 0]));
      thumb.push(jn); tp = jn;
    }
    return { fingers, thumb };
  }

  /* ---------------- 발 / 신발 ---------------- */
  function footKeys(s, pad) {
    pad = pad || 0;
    return [
      { y: -0.058 * s, rx: 0.027 * s, rz: 0.03 * s, z: 0.05 * s },
      { y: -0.035 * s, rx: 0.032 * s, rz: 0.04 * s, z: 0.042 * s },
      { y: 0.01 * s, rx: 0.035 * s, rz: 0.04 * s, z: 0.044 * s, b: 0.004 },
      { y: 0.07 * s, rx: 0.041 * s, rz: 0.028 * s, z: 0.056 * s },
      { y: 0.13 * s, rx: 0.045 * s, rz: 0.018 * s, z: 0.064 * s, n: 2.4 },
      { y: 0.165 * s, rx: 0.042 * s, rz: 0.014 * s, z: 0.066 * s, n: 2.4 },
    ];
  }
  function buildFoot(nd, B) {
    const s = B.footS;
    put(nd, 'skin', yToZ(loft(footKeys(s), { segs: 22, sub: 3, start: 'dome', end: 'dome', domeE: 0.012 })));
    // 발목 복사뼈
    { const se = B.shin[B.shin.length - 1]; // 발목: 정강이 끝과 같은 굵기로 이어지게
      put(nd, 'skin', loft([{ y: 0.03, rx: se.rx * 0.99, rz: se.rz * 0.99 }, { y: -0.01, rx: se.rx * 1.08, rz: se.rz * 1.12, b: 0.004 }, { y: -0.045 * s, rx: 0.031 * s, rz: 0.036 * s, z: 0.004, b: 0.006 }], { segs: 22, sub: 3, start: 'open', end: 'open' }));
      for (const sx of [1, -1]) put(nd, 'skin', transformGeo(ellipsoid(0.005, 0.009, 0.008, 10), [sx * se.rx * 0.9, -0.018, -0.004])); } // 복사뼈
    // 발가락
    const tz = [[0.03, 0.0105, 0.18], [0.012, 0.0085, 0.178], [-0.004, 0.008, 0.172], [-0.018, 0.0075, 0.165], [-0.031, 0.007, 0.155]];
    tz.forEach((t, i) => {
      const cx = t[0] * s * 1.05 - 0.002, cz = t[2] * s - 0.004, r = t[1] * s;
      put(nd, 'skin', yToZ(loft([{ y: cz - 0.03 * s, rx: r * 1.05, rz: r * 0.8, x: cx, z: 0.071 * s - 0.002 }, { y: cz - 0.006, rx: r * 0.98, rz: r * 0.78, x: cx, z: 0.071 * s }, { y: cz + r * 0.6, rx: r * 0.9, rz: r * 0.7, x: cx, z: 0.071 * s + 0.0005 }], { segs: 12, sub: 2, start: 'open', end: 'dome', domeE: r * 0.9 })));
      put(nd, 'nail', transformGeo(ellipsoid(r * 0.62, r * 0.12, r * 0.6, 12, { n: 2.4 }), [cx, -0.071 * s + r * 0.66, cz + r * 0.55]));
    });
    // 발등 힘줄 / 아치 / 뒤꿈치
    [-0.02, -0.005, 0.01, 0.024].forEach(xx => put(nd, 'skin', tube([[xx * 0.4, -0.04 * s, 0.02 * s], [xx * s, -0.056 * s, 0.1 * s], [xx * s * 1.05, -0.066 * s, 0.15 * s]], 0.0028 * s, 0.0016 * s, 8, [0, 1, 0])));
    put(nd, 'skin', transformGeo(ellipsoid(0.024 * s, 0.02 * s, 0.022 * s, 16), [0, -0.062 * s, -0.028 * s]));
  }
  function buildShoe(nd, B, type) {
    const s = B.footS;
    type = type || 'sneakers';
    if (type === 'slides') { // 슬리퍼: 밑창 + 발등 밴드
      const sole = footKeys(s).map(k => ({ y: k.y, rx: k.rx + 0.008, rz: 0.008, z: 0.08 * s, n: 3 }));
      sole[0].y -= 0.01; sole[sole.length - 1].y += 0.014;
      put(nd, 'sole', yToZ(loft(sole, { segs: 24, sub: 3, start: 'dome', end: 'dome', domeE: 0.014, domeS: 0.012 })));
      put(nd, 'shoe', yToZ(loft([{ y: 0.035 * s, rx: 0.05 * s, rz: 0.035 * s, z: 0.058 * s, b: 0.006 }, { y: 0.085 * s, rx: 0.052 * s, rz: 0.03 * s, z: 0.063 * s, b: 0.004 }], { segs: 24, sub: 2, start: 'open', end: 'open', pinch: (th) => Math.sin(th) > 0.2 ? -0.03 : 0 })));
      return;
    }
    const loafer = type === 'loafers', chelsea = type === 'chelsea';
    if (loafer) type = 'dress'; if (chelsea) type = 'boots';
    const dress = type === 'dress', boots = type === 'boots', flats = type === 'flats';
    const add2 = dress || flats ? 0.005 : 0.008, addZ = dress || flats ? 0.006 : 0.009;
    const up = footKeys(s).map(k => Object.assign({}, k, { rx: k.rx + add2, rz: k.rz + addZ }));
    up[0].y -= 0.008; up[up.length - 1].y += dress ? 0.022 : 0.012; up[up.length - 1].rz += dress ? 0 : 0.004; up[up.length - 2].rz += dress ? 0.001 : 0.004;
    if (dress) up[up.length - 1].rx -= 0.006;
    const mat = flats ? 'shoe' : 'shoe';
    put(nd, mat, yToZ(loft(up, { segs: 24, sub: 3, start: 'dome', end: 'dome', domeE: dress ? 0.03 : 0.02, domeS: 0.02, ywarp: flats ? (th, t) => 0 : null })));
    if (boots) put(nd, 'shoe', loft([{ y: -0.03, rx: 0.042 * s, rz: 0.048 * s, z: -0.004 }, { y: 0.06, rx: 0.044 * s, rz: 0.046 * s }, { y: 0.17, rx: 0.05 * s, rz: 0.052 * s }], { segs: 22, sub: 3, start: 'open', end: 'open' }));
    else if (!flats) put(nd, 'shoe', transformGeo(loft([{ y: -0.035, rx: 0.038 * s, rz: 0.042 * s, z: -0.005 }, { y: dress ? 0.0 : 0.02, rx: 0.035 * s, rz: 0.039 * s, z: -0.006 }], { segs: 20, sub: 2, start: 'open', end: 'open' })));
    if (boots) put(nd, 'sole', tube(ringPts2(0.05 * s, 0.052 * s, 0.17), 0.004, 0.003, 6, [0, 1, 0]));
    const sole = footKeys(s).map(k => ({ y: k.y, rx: k.rx + add2 + 0.0025, rz: dress || flats ? 0.005 : boots ? 0.012 : 0.0095, z: (dress || flats ? 0.077 : boots ? 0.082 : 0.079) * s, n: 2.8 }));
    sole[0].y -= 0.012; sole[sole.length - 1].y += dress ? 0.026 : 0.018;
    put(nd, 'sole', yToZ(loft(sole, { segs: 24, sub: 3, start: 'dome', end: 'dome', domeE: 0.016, domeS: 0.014 })));
    if (dress || boots) put(nd, 'sole', transformGeo(ellipsoid(0.026 * s, 0.012, 0.02 * s, 12, { n: 4 }), [0, -0.075 * s, -0.04 * s]));
    if (loafer) put(nd, 'shoeTrim', transformGeo(ellipsoid(0.024, 0.003, 0.008, 10, { n: 4 }), [0, -0.03, 0.1 * s]));
    if (type === 'sneakers' || (boots && !chelsea)) for (let i = 0; i < (boots ? 6 : 4); i++) {
      const zz = 0.03 + i * 0.022 - (boots ? 0.04 : 0), yy = -0.012 - i * 0.009 + (boots ? 0.05 : 0);
      put(nd, boots ? 'sole' : 'sole', tube([[-0.02, yy, zz], [0, yy + 0.003, zz + 0.002], [0.02, yy, zz]], 0.0022, 0.0018, 6, [0, 1, 0]));
    }
    if (flats) put(nd, 'shoeTrim', transformGeo(ellipsoid(0.012, 0.006, 0.006, 10), [0, -0.035, 0.13 * s]));
  }
  function ringPts2(rx, rz, y) { const o = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU; o.push([Math.cos(a) * rx, y, Math.sin(a) * rz]); } return o; }

  /* ---------------- 캐릭터 데이터 빌드 ---------------- */
  function build(opts) {
    opts = opts || {};
    const gender = opts.gender === 'female' ? 'female' : 'male';
    const female = gender === 'female';
    const age = opts.age === 'child' || opts.age === 'senior' ? opts.age : 'adult';
    const child = age === 'child', senior = age === 'senior';
    const bodyIn = Object.assign({}, opts.body || {});
    if (child) { bodyIn.chest = 0; bodyIn.hips = Math.min(+bodyIn.hips || 0, 0); bodyIn.muscle = Math.min(+bodyIn.muscle || 0, 0); bodyIn.waist = Math.max(+bodyIn.waist || 0, 0.3); }
    if (senior) { bodyIn.muscle = (+bodyIn.muscle || 0) - 0.3; bodyIn.weight = (+bodyIn.weight || 0) + 0.15; bodyIn.waist = (+bodyIn.waist || 0) + 0.35; bodyIn.height = (+bodyIn.height || 0) - 0.35; bodyIn.chest = (+bodyIn.chest || 0) - 0.35; bodyIn.hips = (+bodyIn.hips || 0) - 0.15; }
    const B = deriveBody(gender, bodyIn);
    if (child) { // 아이 체형: 가슴/엉덩이 볼륨 없음, 곧은 허리
      B.torso.forEach(k => { k.breast = 0; k.pec = 0; k.scap = (k.scap || 0) * 0.4; k.glute = (k.glute || 0) * 0.4; });
      B.pelvis.forEach(k => { k.glute = (k.glute || 0) * 0.45; if (female) { k.rx *= 0.93; } });
      B.hipJ *= female ? 0.95 : 1;
    }
    const AGE_S = child ? 0.75 : 1;                    // 아이: 전체 75% (약 130cm)
    B.stats.heightCm = Math.round(B.stats.heightCm * AGE_S); if (child) B.stats.weightKg = Math.round(B.stats.weightKg * 0.4);
    const Y = (y) => y * B.hF;
    const style = 'real', anime = false; // 모에화(애니) 스타일 제거 – 항상 실사
    const hairStyle = opts.hair || (senior ? (female ? 'bob' : 'short') : child && female ? 'ponytail' : female ? 'long' : 'mid');
    const FCfg = faceConfig(gender, style, opts.face, age);
    const Q = opts.quality === 'npc' ? 0.3 : opts.quality === 'low' ? 0.45 : 1; // 'low' = 멀티플레이 다른 플레이어용
    LOD = Q;
    const outfit = Object.assign({ top: female ? 'tee' : 'shirt', bottom: female ? 'jeans' : 'slacks', shoes: 'sneakers', hat: 'none', glasses: 'none' }, opts.outfit || {});
    if (outfit.top === true) outfit.top = 'tee'; if (outfit.top === false) outfit.top = 'none';
    if (outfit.bottom === 'pants') outfit.bottom = 'jeans'; if (outfit.bottom === false) outfit.bottom = 'none';
    if (outfit.shoes === true) outfit.shoes = 'sneakers'; if (outfit.shoes === false) outfit.shoes = 'none';
    if (!female && ['skirt', 'mini', 'pleats', 'long', 'pencil', 'midi', 'tennis'].includes(outfit.bottom) && opts.allowSkirt === false) outfit.bottom = 'slacks';
    if (child) {
      if (!outfit.top || outfit.top === 'none' || CHILD_BLOCK.includes(outfit.top)) outfit.top = 'tee';
      if (outfit.top !== 'dress' && (!outfit.bottom || outfit.bottom === 'none' || CHILD_BLOCK.includes(outfit.bottom))) outfit.bottom = female ? 'skirt' : 'shorts';
      if (outfit.top === 'dress') outfit.bottom = 'none';
      if (!outfit.shoes || outfit.shoes === 'none') outfit.shoes = 'sneakers';
      if (['suit', 'police', 'labcoat'].includes(outfit.top)) outfit.top = 'shirt';
    }

    const rootN = node('root', [0, 0, 0]);
    const scaleN = add(rootN, node('body', [0, 0, 0])); scaleN.s = B.scale * AGE_S;
    const hips = add(scaleN, node('hips', [0, B.hipY, 0]));
    const spine = add(hips, node('spine', [0, B.spineUp, 0]));
    const spineW = B.hipY + B.spineUp;
    const neckN = add(spine, node('neck', [0, B.neckUp, -0.012]));
    const neckW = spineW + B.neckUp;
    const head = add(neckN, node('head', [0, B.headUp, 0.012]));
    if (child) { head.s = 1.24; neckN.p[1] *= 0.86; }  // 아이: 몸에 비해 큰 머리, 짧은 목
    // 노인: 살짝 굽은 등, 앞으로 나온 목 — 바인드 자세엔 넣지 않고(옷·피부 어긋남 방지) 만든 뒤 뼈에 적용
    const STOOP = senior ? { spine: 0.1, neck: 0.14, head: -0.16 } : null;

    const toLocal = (keys, base) => keys.map(k => Object.assign({}, k, { y: k.y - base }));
    const legX = (y) => -0.034 * smooth(-0.14, 0.04, y); // 허벅지 윗부분은 골반 안쪽으로

    // 골반
    const spineW8 = (yLocalHips) => smooth(Y(0.98) - B.hipY, Y(1.14) - B.hipY, yLocalHips);
    {
      const kk = B.pelvis.filter(k => k.y < B.torso[0].y).concat(B.torso);
      putSkin(hips, 'skin', loft(toLocal(kk, B.hipY), { segs: 40, sub: 4, start: 'dome', end: 'open', domeS: 0.03 }), 'hips', 'spine', (q) => spineW8(q[1]));
    }
    // 쇄골
    for (const sg of [1, -1]) {
      const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([sg * lerp(0.02, B.shoulder[0] - 0.02, t), Y(1.432) - spineW - 0.008 * Math.sin(t * PI) + (female ? 0.0 : 0), lerp(0.06, 0.03, t) + 0.012 * Math.sin(t * PI) + (female ? -0.002 : 0)]); }
      put(spine, 'skin', tube(pts, (t) => 0.0055 + 0.0025 * Math.sin(t * PI), (t) => 0.0045 + 0.002 * Math.sin(t * PI), 10, [0, 1, 0]));
    }
    // 배꼽
    put(hips, 'inner', transformGeo(ellipsoid(0.005, 0.007, 0.003, 10), [0, Y(1.0) - B.hipY + 0.002, (female ? 0.086 : 0.099) + 0.006]));

    // 목
    const NK = B.neck;
    put(neckN, 'skin', loft([
      { y: -0.04, rx: NK.rx * 1.05, rz: NK.rz * 1.03 },
      { y: 0.02, rx: NK.rx, rz: NK.rz, f: female ? 0 : 0.004 },
      { y: 0.07, rx: NK.rx * 0.97, rz: NK.rz * 0.97 },
      { y: 0.12, rx: NK.rx * 0.95, rz: NK.rz * 0.9 },
    ], { segs: 24, sub: 3, start: 'open', end: 'open' }));
    // 목젖(남)
    if (!female && !anime) put(neckN, 'skin', transformGeo(ellipsoid(0.007, 0.012, 0.006, 10), [0, 0.02, NK.rz - 0.001]));
    // 흉쇄유돌근
    for (const sg of [1, -1]) put(neckN, 'skin', tube([[sg * 0.012, -0.02, NK.rz * 0.92], [sg * 0.03, 0.04, NK.rz * 0.55], [sg * 0.045, 0.1, -0.005]], female ? 0.008 : 0.0105, female ? 0.006 : 0.008, 8, [1, 0, 0]));

    /* ----- 머리 / 얼굴 ----- */
    const H = Object.assign({}, B.head);
    { const sh = FCfg.shape; if (sh.jaw) H.jaw += sh.jaw; if (sh.jawW) H.jawW += sh.jawW; if (sh.chin) H.chin += sh.chin; if (sh.rx) H.rx *= sh.rx; if (sh.ry) H.ry *= sh.ry; }
    H.lower = anime ? 0.84 : 0.93;
    if (!anime && !female) { H.lower = 1.05; H.chinW = 0.1; H.chinFlat = 0.05; H.jaw = 0.25; H.jawW = 0.05; H.tuck = 0.3; H.rx *= 0.94; H.cheek *= 0.55; H.brow *= 0.75; } // 미남형: 턱선을 조금 더 갸름하게
    if (!anime && female) { H.lower = 1.04; H.jaw = 0.33; H.chinW = 0.18; H.chinFlat = 0.06; H.chin = 0.08; H.tuck = 0.27; H.rx *= 0.935; H.cheek *= 0.55; } // 미녀형: 갸름한 V라인
    if (anime) { H.jaw += 0.08; H.chin = female ? 0.03 : 0.05; H.cheek *= 0.6; H.brow *= 0.4; head.s = 1.1; }
    if (child) { H.lower = 0.9; H.jaw = 0.3; H.jawW = 0.04; H.chin = 0.03; H.chinW = 0.3; H.tuck = 0.14; H.brow = 0.004; H.cheek = 0.045; H.ry *= 0.96; H.rx *= 1.03; }
    if (senior) { H.tuck = (H.tuck || 0) * 0.45; H.jaw -= 0.04; H.jawW += 0.04; H.brow *= 1.2; H.cheek *= 0.7; }
    const hc = [0, 0.065, 0.02]; // 머리 중심 (head 노드 기준)
    const hf = makeHeadFn(H, female, FCfg.F);
    const FF = hf.F;
    const HF = (u, v, w) => { const p = hf(u, v, w); return [p[0] + hc[0], p[1] + hc[1], p[2] + hc[2]]; };
    const onHead = (u, v, w) => { const d = norm([u, v, w]); return HF(d[0], d[1], d[2]); };
    const headN = (u, v, w) => { // 표면 법선 (수치 미분)
      const d = norm([u, v, w]), e = 0.004;
      const t1 = norm(cross(d, [0, 1, 0])), t2 = norm(cross(t1, d));
      const p = onHead(...d), a = onHead(d[0] + t1[0] * e, d[1] + t1[1] * e, d[2] + t1[2] * e), b = onHead(d[0] + t2[0] * e, d[1] + t2[1] * e, d[2] + t2[2] * e);
      let n = norm(cross([a[0] - p[0], a[1] - p[1], a[2] - p[2]], [b[0] - p[0], b[1] - p[1], b[2] - p[2]]));
      if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0) n = [-n[0], -n[1], -n[2]];
      return n;
    };
    const R01 = (k) => hash(k * 1.37, k * 0.71 + 3.1, k * 2.3 + 0.5);
    put(head, 'face', faceGrid(hf, Q < 0.4 ? 44 : Q < 1 ? 80 : 200, Q < 0.4 ? 36 : Q < 1 ? 64 : 172, hc));

    /* 눈: 안구(공막·홍채 3겹·동공·각막) + 아몬드형 눈꺼풀 + 속눈썹 */
    const eyes = [];
    const er = FF.er;
    // 왼쪽 눈 기준 눈꺼풀 가장자리 (t: -1 안쪽 → +1 바깥쪽, 반지름 단위)
    const LX = anime ? 1 : female ? 1.2 : 1.2; // 실사: 눈꺼풀 틈을 가로로 길게 (눈꼬리가 피부 속으로 들어감)
    const edgeU = (t) => { const tt = clamp(t - (anime ? -0.12 : 0.1), -1, 1); return (anime ? (female ? 0.56 : 0.48) : female ? 0.43 : 0.37) * Math.pow(Math.max(0, 1 - tt * tt), anime ? 0.7 : 0.55) + FF.tilt * t - 0.02; };
    const edgeD = (t) => { const tt = clamp(t - (anime ? 0 : 0.12), -1, 1); return -(anime ? 0.42 : female ? 0.27 : 0.21) * Math.pow(Math.max(0, 1 - tt * tt), 0.85) + FF.tilt * 0.75 * t - (anime ? 0.03 : 0.045) - (anime ? 0 : 0.06 * Math.max(0, -t) ** 2); };
    function lidShell(R, edge, up, crease) {
      const g = geo(), NX = 22, NT = 12, rows = [];
      for (let i = 0; i <= NX; i++) {
        const t = -1 + (2 * i) / NX, x0 = t * R * 0.985, x = x0 * LX, r = Math.sqrt(Math.max(R * R - x0 * x0, 1e-8));
        const th0 = Math.asin(clamp((edge(t) * R) / r, -0.98, 0.98));
        const row = [];
        for (let k = 0; k <= NT; k++) {
          const th = up ? th0 + (k / NT) * (PI * 0.62 - th0 * 0.4) : th0 - (k / NT) * (PI * 0.55 + th0 * 0.4);
          const lift = crease ? 0.0007 * Math.exp(-((((Math.abs(th - th0) - 0.32) / 0.07) ** 2))) * Math.max(0, 1 - t * t) : 0;
          const rr = 1 + lift / R;
          row.push(g.pos.length / 3); g.pos.push(x * rr, r * Math.sin(th) * rr, r * Math.cos(th) * rr); g.uv.push(x, th * R);
        }
        rows.push(row);
      }
      for (let i = 0; i < NX; i++) for (let k = 0; k < NT; k++) g.idx.push(rows[i][k], rows[i + 1][k], rows[i][k + 1], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]);
      return orientOutward(g, [0, 0, 0]);
    }
    function edgePts(R, edge, n, t0, t1) {
      const o = [];
      for (let i = 0; i <= n; i++) {
        const t = lerp(t0, t1, i / n), x0 = t * R * 0.985, x = x0 * LX, r = Math.sqrt(Math.max(R * R - x0 * x0, 1e-8));
        const y = clamp(edge(t) * R, -r * 0.98, r * 0.98);
        o.push([x, y, Math.sqrt(Math.max(r * r - y * y, 0))]);
      }
      return o;
    }
    function lashes(R, edge, up, count, len, thick, seed) {
      const g = geo();
      for (let i = 0; i < count; i++) {
        const t = lerp(-0.86, 0.96, (i + 0.5 * R01(seed + i)) / count);
        const p = edgePts(R, edge, 1, t, t)[0];
        const n = norm(p);
        const L = len * (0.55 + 0.75 * Math.pow((t + 1) / 2, 1.3)) * (0.85 + 0.3 * R01(seed + i * 7));
        const side = [0.6 * Math.sign(t) * Math.abs(t), 0, 0];
        const pts = [];
        for (let k = 0; k <= 3; k++) {
          const s = k / 3, uy = up ? 1 : -1;
          pts.push([p[0] + (n[0] * 0.75 + side[0]) * L * s, p[1] + uy * (0.15 * s + 0.85 * s * s) * L + n[1] * 0.4 * L * s, p[2] + n[2] * L * s * (1 - 0.35 * s)]);
        }
        const tb = tube(pts, (q) => thick * (1 - 0.75 * q), (q) => thick * (1 - 0.75 * q), 3, [1, 0, 0]);
        put({ parts: { x: g } }, 'x', tb);
      }
      return g;
    }
    for (const sg of [1, -1]) {
      const side = sg > 0 ? 'L' : 'R';
      const m = (gg) => sg > 0 ? gg : mirrorGeo(gg);
      const sp = onHead(sg * FF.eyeU, FF.eyeV, 0.92);
      const ec = [sp[0], sp[1], sp[2] - 0.0098 * FF.sk + (FF.socket2 || 0) * FF.sk * H.rz * 0.9];
      const eN = add(head, node('eye' + side, ec, [0, sg * -0.04, 0]));
      put(eN, 'eyeWhite', ellipsoid(er, er, er, 22));
      const IA = anime ? [0.84, 0.78, 0.42, 0.3] : [0.67, 0.6, 0.36, female ? 0.25 : 0.23];
      if (anime) put(eN, 'limbus', sphereCap(er * 1.004, IA[0], 28));
      put(eN, 'iris', sphereCap(er * 1.008, anime ? IA[1] : 0.5, 32));
      if (anime) put(eN, 'iris2', transformGeo(sphereCap(er * 1.011, IA[2], 24), [0, anime ? -er * 0.18 : 0, 0], [anime ? -0.18 : 0, 0, 0]));
      put(eN, 'pupil', sphereCap(er * 1.014, anime ? IA[3] : 0.17, 20));
      put(eN, 'cornea', sphereCap(er * 1.05, 0.72, 28));
      if (anime) {
        put(eN, 'shine', transformGeo(ellipsoid(er * 0.2, er * 0.2, er * 0.06, 10), [sg * -er * 0.28 + er * 0.1, er * 0.32, er * 1.03], [-0.3, 0, 0]));
        put(eN, 'shine', transformGeo(ellipsoid(er * 0.09, er * 0.09, er * 0.04, 8), [sg * er * 0.25, -er * 0.3, er * 1.04], [0.3, 0, 0]));
      } else put(eN, 'shine', transformGeo(ellipsoid(0.0007, 0.0007, 0.0004, 8), [sg * -0.0018 + 0.0008, 0.0016, er * 1.055]));
      // 눈꺼풀
      const R = er * 1.075;
      const lidU = add(head, node('lidU' + side, ec, [0, 0, 0]));
      put(lidU, 'skin', m(lidShell(R, edgeU, true, true)));
      put(lidU, anime ? 'lidRim' : 'lashLine', m(tube(edgePts(R + 0.0002, edgeU, 16, -0.98, 0.98), (t) => (female && !anime ? 0.00075 : 0.0006) * (0.6 + 0.6 * t), 0.0008, 6, [0, 1, 0])));
      if (!anime) put(lidU, 'skin', m(tube(edgePts(R + 0.0009, (t) => edgeU(t) + 0.33, 16, -0.75, 0.95), 0.0007, 0.0006, 5, [0, 1, 0]))); // 쌍꺼풀(속쌍) 라인
      if (anime) { // 애니: 굵은 아이라인 + 끝 속눈썹
        put(lidU, 'lash', m(tube(edgePts(R + 0.0006, edgeU, 18, -0.9, 1.0).map((q, i) => [q[0], q[1] + 0.0004, q[2]]), (t) => (female ? 0.0013 : 0.0009) * (0.5 + t), (t) => 0.0009 * (0.6 + 0.6 * t), 6, [0, 1, 0])));
        if (female) for (let k = 0; k < 3; k++) { const q = edgePts(R, edgeU, 1, 0.75 + k * 0.1, 0.75 + k * 0.1)[0]; put(lidU, 'lash', m(tube([[q[0], q[1], q[2]], [q[0] + 0.002 + k * 0.0008, q[1] + 0.0022 - k * 0.0004, q[2] - 0.001]], (t) => 0.0007 * (1 - 0.8 * t), (t) => 0.0005 * (1 - 0.8 * t), 4, [0, 0, 1]))); }
      } else put(lidU, 'lash', m(lashes(R + 0.0006, edgeU, true, Q < 1 ? (female ? 14 : 0) : (female ? 70 : 46), female ? 0.0046 : 0.0024, female ? 0.00017 : 0.00012, sg * 11)));
      const lidD = add(head, node('lidD' + side, ec, [0, 0, 0]));
      put(lidD, 'skin', m(lidShell(R * 0.995, edgeD, false, false)));
      put(lidD, 'lidRim', m(tube(edgePts(R * 0.995 + 0.0001, edgeD, 16, -0.98, 0.98), 0.0005, 0.0006, 6, [0, 1, 0])));
      if (!anime) put(lidD, 'lash', m(lashes(R * 0.995 + 0.0004, edgeD, false, Q < 1 ? 0 : (female ? 16 : 8), female ? 0.0022 : 0.0014, 0.00011, sg * 23)));
      // 눈물언덕(안쪽 눈구석)
      put(lidD, 'caruncle', m(transformGeo(ellipsoid(0.0022, 0.0024, 0.0028, 10), [-R * 0.93, -0.0006, R * 0.3])));
      eyes.push(eN);
    }
    /* 눈썹: 바탕 + 한 올씩 */
    for (const sg of [1, -1]) {
      const path = (t) => {
        const u = lerp(!anime ? (female ? 0.13 : 0.11) : 0.15, !anime ? 0.7 : 0.67, t);
        const v = !female && !anime ? 0.175 + 0.035 * t - 0.055 * t * t * t : female && !anime ? 0.2 + 0.022 * Math.sin(t * PI * 0.75) - 0.04 * t * t : 0.19 + (female ? 0.075 : 0.035) * Math.sin(t * PI * (female ? 0.78 : 0.85)) - (female ? 0.035 : 0.012) * t + (female ? 0.012 : -0.004);
        return [u, v];
      };
      const thick = child ? (t) => 0.022 * (1 - 0.6 * t) + 0.006 : female ? (t) => (anime ? 0.026 : 0.03) * (1 - 0.65 * t) + 0.007 : (t) => 0.042 * (1 - 0.45 * t) + 0.01;
      const base = [];
      for (let i = 0; i <= 14; i++) { const t = i / 14, q = path(t), p = onHead(sg * q[0], q[1], 0.92), n = headN(sg * q[0], q[1], 0.92); base.push([p[0] + n[0] * 0.0008, p[1] + n[1] * 0.0008, p[2] + n[2] * 0.0008]); }
      put(head, anime ? 'brow' : 'browBase', tube(base, (t) => thick(t) * H.ry * (anime ? 0.45 : 0.85), anime ? 0.0009 : 0.0005, 6, [0, 0, 1]));
      const N = Q < 1 || anime ? 0 : (female ? 70 : 110);
      for (let i = 0; i < N; i++) {
        const t = clamp((i + R01(sg * 100 + i)) / N, 0, 1), q = path(t), th = thick(t);
        const off = (R01(sg * 300 + i) - 0.5) * th;
        const ang = t < 0.18 ? lerp(female ? (anime ? 1.1 : 0.55) : anime ? 0.85 : 0.7, !anime ? 0.3 : 0.55, t / 0.18) : t < 0.7 ? 0.42 - 0.35 * (off / th) : lerp(0.1, -0.35, (t - 0.7) / 0.3);
        const L = (female ? 0.075 : 0.095) * (0.75 + 0.5 * R01(sg * 500 + i));
        const pts = [];
        for (let k = 0; k <= 3; k++) {
          const s = k / 3, a2 = ang - 0.25 * s * s;
          const uu = q[0] - 0.02 + Math.cos(a2) * L * s, vv = q[1] + off + Math.sin(a2) * L * s;
          const p = onHead(sg * uu, vv, 0.92), n = headN(sg * uu, vv, 0.92), lift = 0.001 + 0.0009 * s;
          pts.push([p[0] + n[0] * lift, p[1] + n[1] * lift, p[2] + n[2] * lift]);
        }
        const r0 = female ? 0.00034 : 0.00042;
        put(head, 'brow', tube(pts, (s) => r0 * (1 - 0.7 * s), (s) => r0 * 0.7 * (1 - 0.7 * s), 3, [0, 0, 1]));
      }
    }
    /* 귀: 귓바퀴 몸통 + 헬릭스 + 대이륜(Y) + 이주 + 귓불 + 귓구멍 */
    for (const sg of [1, -1]) {
      const p = onHead(sg * 1, 0.0, -0.12);
      const eN = add(head, node('ear', [p[0] - sg * 0.002, p[1] - 0.006, p[2]], [0, sg * -0.2, sg * 0.06])); eN.s = female ? 0.86 : 0.92;
      const m = (gg) => sg > 0 ? gg : mirrorGeo(gg);
      put(eN, 'skin', m(transformGeo(ellipsoid(0.0065, 0.029, 0.0185, 18), [0.006, 0.001, -0.001])));
      const helix = []; for (let i = 0; i <= 18; i++) { const a = -0.15 + (i / 18) * PI * 1.22; helix.push([0.0115, Math.sin(a) * 0.027 + 0.002, Math.cos(a) * -0.0165 - 0.001]); }
      put(eN, 'skin', m(tube(helix, (t) => 0.0032 + 0.0012 * Math.sin(t * PI), 0.0042, 8, [1, 0, 0])));
      put(eN, 'skin', m(tube([[0.0105, -0.012, -0.007], [0.0115, 0.0, -0.006], [0.011, 0.011, -0.004], [0.0105, 0.019, 0.002]], 0.0022, 0.0026, 6, [1, 0, 0])));
      put(eN, 'skin', m(tube([[0.011, 0.011, -0.004], [0.0105, 0.017, -0.009]], 0.0018, 0.0022, 6, [1, 0, 0])));
      put(eN, 'skinDark', m(transformGeo(ellipsoid(0.0032, 0.0115, 0.0075, 12), [0.0098, -0.003, 0.003])));
      put(eN, 'skin', m(transformGeo(ellipsoid(0.004, 0.0055, 0.0045, 10), [0.0095, -0.006, 0.0115]))); // 이주
      put(eN, 'skin', m(transformGeo(ellipsoid(0.0048, 0.009, 0.0075, 12), [0.0068, -0.024, 0.0])));   // 귓불
      put(eN, 'inner', m(transformGeo(ellipsoid(0.0018, 0.0028, 0.0024, 8), [0.0092, -0.006, 0.0068])));
    }

    /* ----- 머리카락: 두피 껍질 + 결(가닥) ----- */
    const hairN = add(head, node('hair', [0, 0, 0]));
    const gss = (x, c, w) => Math.exp(-((x - c) * (x - c)) / (w * w));
    const hairShell = (pad, thr, nAmp, earCut, segU, segV, sideK) => {
      const fn = (u, v, w) => {
        const p = hf(u, v, w), n = norm([p[0] / H.rx, p[1] / H.ry, p[2] / H.rz]);
        const d = Math.min(v - thr(u, w), earCut(u, v, w));
        const kf = (pad + nAmp * (vnoise(u * 8 + 3, v * 8, w * 8) - 0.5) + pad * 0.5 * Math.max(v - 0.3, 0)) * (sideK ? lerp(sideK, 1.35, smooth(0.15, 0.8, v)) : 1);
        const k = -0.006 + (kf + 0.006) * smooth(-0.05, 0.12, d);
        return [p[0] + n[0] * k + hc[0], p[1] + n[1] * k + hc[1], p[2] + n[2] * k + hc[2]];
      };
      const keep = (u, v, w) => Math.min(v - thr(u, w), earCut(u, v, w)) > -0.06;
      return orientOutward(sphereGrid(fn, segU || 80, segV || 64, keep, true), hc);
    };
    // 두피 위 한 점 (방향 d, 바깥으로 off)
    const scalp = (d, off) => { const q = norm(d), p = hf(q[0], q[1], q[2]), n = norm([p[0] / H.rx, p[1] / H.ry, p[2] / H.rz]); return [p[0] + n[0] * off + hc[0], p[1] + n[1] * off + hc[1], p[2] + n[2] * off + hc[2]]; };
    const dirOf = (lat, lon) => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
    const slerpDir = (a, b, t) => norm([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]);
    const outward = (p) => { const d = [p[0] - hc[0], p[1] - hc[1], p[2] - hc[2]]; if (p[1] < hc[1]) d[1] *= 0.15; return norm(d); };
    const strand = (mat, pts, radH, radD, segs, up, wMul) => {
      if (anime) { put(hairN, mat, tube(pts, radH, radD, segs, up)); return; }
      const rh = typeof radH === 'function' ? radH : () => radH;
      put(hairN, 'hairCard', ribbon(pts, (t) => rh(t) * 2 * (wMul || 1.7), (q) => outward(q)));
    };
    if (!female) {
      const thr = (u, w) => w > 0 ? 0.08 + 0.46 * Math.pow(Math.min(w, 1), 1.6) - 0.08 * gss(u, 0.18, 0.25) : -0.12 - 0.32 * Math.min(-w, 1);
      const ear = (u, v, w) => Math.max(0.8 - Math.abs(u), v - 0.2 + 0.25 * smooth(0.3, 0.55, w), -0.4 - w);
      const buzz = hairStyle === 'buzz';
      put(hairN, 'hair', hairShell(buzz ? 0.004 : anime ? 0.016 : hairStyle === 'mid' ? 0.016 : 0.011, thr, buzz ? 0.001 : 0.006, ear, Q < 1 ? 40 : 80, Q < 1 ? 32 : 64, !anime && !buzz ? 0.35 : 0));
      // 결: 정수리에서 앞·옆으로 흐르는 짧은 다발
      const crown = norm([0.05, 0.75, -0.55]);
      const N = buzz ? 0 : anime ? (Q < 1 ? 40 : 90) : Q < 0.4 ? 70 : Q < 1 ? 200 : 700;
      for (let i = 0; i < N; i++) {
        const lat = Math.asin(lerp(-0.05, 0.98, Math.sqrt(R01(i * 3 + 1))));
        const lon = (R01(i * 5 + 2) - 0.5) * TAU;
        let d0 = dirOf(lat, lon);
        if (d0[1] - thr(d0[0], d0[2]) < 0.1) continue;
        // 흐름 방향: 정수리에서 멀어지는 쪽, 앞쪽은 살짝 오른쪽으로 넘김
        const away = norm([d0[0] - crown[0] + (d0[2] > 0.3 ? 0.25 : 0), d0[1] - crown[1], d0[2] - crown[2]]);
        const L = (hairStyle === 'mid' ? 0.5 : anime ? 0.42 : 0.3) + 0.12 * R01(i * 7);
        const pts = [], front = smooth(0.2, 0.75, d0[2]) * smooth(0.3, 0.6, d0[1]);
        let ok = true;
        for (let k = 0; k <= 4; k++) {
          const s = k / 4, d = norm([d0[0] + away[0] * L * s, d0[1] + away[1] * L * s, d0[2] + away[2] * L * s]);
          if (k && d[1] - thr(d[0], d[2]) < (hairStyle === 'mid' && anime ? -0.35 : 0.02)) { ok = k > 2; break; }
          pts.push(scalp(d, (anime ? 0.008 : 0.0045) + (anime ? 0.003 : 0.0025) * R01(i * 11) + 0.0015 * Math.sin(s * PI) + front * 0.005 * s * s));
        }
        if (!ok || pts.length < 3) continue;
        const nrm = norm(d0);
        strand(R01(i * 13) > 0.85 ? 'hairHi' : 'hair', pts, (s) => (anime ? 0.014 : 0.0045) * (1 - (anime ? 0.9 : 0.5) * s) + 0.0008, (s) => (anime ? 0.003 : 0.0014) * (1 - 0.5 * s) + 0.0004, 4, nrm, 1.5);
      }
      if (!buzz && !anime && hairStyle === 'mid') { // 실사 앞머리: 결이 뭉친 가닥들이 이마로 살짝 내려옴
        const NF = Q < 1 ? 22 : 64;
        for (let i = 0; i < NF; i++) {
          const r1 = R01(i * 7 + 3), r2 = R01(i * 13 + 5), r3 = R01(i * 17 + 1);
          const u0 = lerp(-0.6, 0.6, (i + r1 * 0.8) / NF), side = Math.abs(u0);
          const v0 = lerp(0.98, 0.8, r2), v1 = lerp(0.2, 0.4, r3 * r3) + 0.22 * smooth(0.32, 0.62, side) + (i % 5 === 0 ? 0.08 : 0);   // 가운데는 눈썹 위까지, 옆은 짧게
          const sweep = 0.08 + 0.09 * r1 - 0.05 * R01(i * 3), pts = [];
          for (let k = 0; k <= 8; k++) {
            const t2 = k / 8, uu2 = u0 * (1 + 0.12 * t2) + sweep * t2 * t2 + 0.015 * Math.sin(t2 * 3 + i);
            const lift = 0.009 + 0.02 * Math.sin(Math.min(t2 * 1.6, 1) * PI * 0.5) * (1 - 0.7 * t2) + 0.005 * r2;   // 헤어라인에서 볼륨, 끝은 이마에 붙음
            pts.push(scalp([uu2, lerp(v0, v1, Math.pow(t2, 0.9)), lerp(0.55, 0.92, Math.min(1, t2 * 1.4))], lift));
          }
          const wid = 0.0062 + 0.003 * r3;
          strand(i % 4 ? 'hair' : 'hairHi', pts, (t2) => wid * Math.pow(1 - t2 * 0.92, 0.6) + 0.0006, 0.002, 5, [0, 0, 1], 2.2);
          if (Q >= 1 && i % 2 === 0) strand('hair', pts.slice(0, 7).map((q2, k) => [q2[0] + 0.004, q2[1] + 0.002, q2[2] + 0.0015]), (t2) => wid * 0.7 * Math.pow(1 - t2, 0.8) + 0.0003, 0.002, 5, [0, 0, 1], 2.0);
        }
      }
      if (!buzz && anime) { // 이마로 내려오는 앞머리 (애니)
        const NB = anime ? 9 : 14;
        for (let i = 0; i < NB; i++) {
          const u0 = lerp(-0.5, 0.5, i / (NB - 1)), pts = [];
          for (let k = 0; k <= 6; k++) { const s2 = k / 6; pts.push(scalp([u0 * (1 + 0.15 * s2) + 0.06 * s2, lerp(0.86, anime ? 0.33 : 0.45, s2), 0.8 - 0.1 * s2], 0.014 + 0.004 * Math.sin(s2 * PI))); }
          strand(i % 3 ? 'hair' : 'hairHi', pts, (s2) => (anime ? 0.015 : 0.009) * (1 - 0.9 * s2) + 0.0006, (s2) => 0.003 * (1 - 0.6 * s2) + 0.0005, 5, [0, 0, 1]);
        }
      }
      // 구레나룻
    } else {
      const RL = !anime && hairStyle === 'long'; // 실사 긴머리: 앞머리 없이 옆가르마 + 얼굴 감싸는 레이어
      const PART = 0.13;                           // 가르마 위치 (살짝 옆)
      const thr = RL ? (u, w) => w > 0 ? 0.1 + 0.43 * Math.pow(Math.min(w, 1), 1.3) + 0.04 * gss(u, 0.0, 0.25) - 0.1 * gss(Math.abs(u), 0.58, 0.16) : -0.4 - 0.5 * Math.min(-w, 1)
        : (u, w) => w > 0 ? 0.04 + 0.42 * Math.pow(Math.min(w, 1), 1.6) - 0.13 * gss(u, -0.2, 0.3) : -0.4 - 0.5 * Math.min(-w, 1);
      // 머리 표면 밖으로 밀어내기 (가닥이 볼·얼굴을 뚫지 않게)
      const keepOut = (q, lon, gap) => {
        const vv = (q[1] - hc[1]) / (H.ry * 1.02); if (vv < -1.05 || vv > 1) return q;
        const sp2 = onHead(Math.sin(lon) * Math.sqrt(Math.max(0, 1 - vv * vv)), clamp(vv, -0.999, 0.999), Math.cos(lon) * Math.sqrt(Math.max(0, 1 - vv * vv)));
        const rS = Math.hypot(sp2[0] - hc[0], sp2[2] - hc[2]) + gap, dx = q[0] - hc[0], dz = q[2] - hc[2], r = Math.hypot(dx, dz);
        if (r >= rS || r < 1e-5) return q; const k = rS / r; return [hc[0] + dx * k, q[1], hc[2] + dz * k];
      };
      const ear = (u, v, w) => Math.max(0.84 - Math.abs(u), v - 0.1, -0.3 - v, -0.25 - w);
      const pony = hairStyle === 'ponytail', bob = hairStyle === 'bob';
      put(hairN, 'hair', hairShell(pony ? 0.01 : 0.016, thr, 0.004, ear, Q < 1 ? 40 : 80, Q < 1 ? 32 : 64));
      const HW = anime ? 1.45 : 1;
      if (!pony && anime) {
      // 안쪽 볼륨 (어두운 속머리)
      put(hairN, 'hairDeep', loft([
        { y: hc[1] + 0.05, rx: 0.082, rz: 0.073, z: hc[2] - 0.012 },
        { y: hc[1] - 0.02, rx: 0.092, rz: 0.078, z: hc[2] - 0.022, f: -0.035 },
        { y: hc[1] - 0.09, rx: 0.096, rz: 0.058, z: hc[2] - 0.05, f: -0.03 },
        { y: hc[1] - 0.17, rx: 0.11, rz: 0.038, z: hc[2] - 0.083, f: -0.012 },
        { y: hc[1] - (bob ? 0.1 : 0.17), rx: 0.105, rz: 0.03, z: hc[2] - 0.085 },
      ], { segs: 40, sub: 4, start: 'open', end: 'dome', domeE: 0.02 }));
      }
      // 긴 머리 가닥: 가르마 → 두피 → 어깨 아래 (단발은 턱선, 포니테일은 뒤로 묶음)
      const N = pony ? 0 : anime ? (Q < 1 ? 44 : 80) : Q < 0.4 ? 55 : Q < 1 ? 100 : RL ? 320 : 260;
      for (let i = 0; i < N; i++) {
        const sgn = i % 2 ? 1 : -1;
        let lon = sgn * lerp(RL ? 1.18 : 1.02, PI, Math.pow((i >> 1) / (N / 2), RL ? 1.15 : 0.9)) + (R01(i * 3) - 0.5) * 0.08;
        const frontness = RL ? 1 - smooth(1.15, 1.9, Math.abs(lon)) : 0;
        const latR = Math.asin(RL ? lerp(0.975, 0.84, frontness) - 0.04 * R01(i * 5) : 0.97 - 0.05 * R01(i * 5));
        const root = RL ? dirOf(latR, PART + sgn * (0.025 + 0.02 * R01(i * 23))) : dirOf(latR, sgn * 0.12 + (lon - sgn * 0.12) * 0.15);
        const sideness = 1 - smooth(1.6, 2.4, Math.abs(lon));        // 옆머리(1) / 뒷머리(0)
        const latE = RL ? lerp(-0.25, 0.1, sideness) + 0.12 * frontness : lerp(-0.25, 0.08, sideness);
        const exitD = dirOf(latE, lon);
        const pts = [];
        const lay = 0.015 + 0.006 * R01(i * 9) + (Math.abs(Math.abs(lon) - PI / 2) < 0.45 ? 0.008 : 0);
        for (let k = 0; k <= 7; k++) { const s = k / 7; pts.push(scalp(slerpDir(root, exitD, s), lay + 0.002 * s)); }
        const E = pts[pts.length - 1];
        const out = [Math.sin(lon), 0, Math.cos(lon)];
        const len = (bob ? lerp(0.13, 0.11, sideness) : RL ? lerp(0.38, 0.34, sideness) - 0.04 * frontness : lerp(0.36, 0.3, sideness)) * (0.92 + 0.12 * R01(i * 17));
        for (let k = 1; k <= 8; k++) {
          const s = k / 8, y = E[1] - len * s;
          const sh = smooth(hc[1] - 0.12, hc[1] - 0.24, y);             // 어깨 높이 아래
          let x = E[0] + out[0] * 0.008 * s - Math.sign(E[0]) * 0.018 * sh * sideness;
          let z = E[2] + out[2] * 0.008 * s;
          if (sideness > 0.3) z += 0.075 * sh * sideness;                 // 옆머리는 어깨 앞으로 흘러내림
          else z -= 0.02 * sh;
          const wv = RL ? smooth(0.15, 0.5, s) : 0;
          let q = [x + (RL ? 0.013 * wv : 0.004) * Math.sin(s * (RL ? 9 : 5) + i * 0.6), y, z + (RL ? 0.011 * wv * Math.cos(s * 9 + i * 0.6) : 0)];
          if (RL) q = keepOut(q, lon, 0.009 + 0.004 * R01(i * 29));
          pts.push(q);
        }
        strand(R01(i * 19) > 0.65 ? 'hairHi' : 'hair', pts, (s) => HW * (0.0115 - 0.006 * s) * (s > 0.92 ? (1 - s) / 0.08 : 1) + 0.0012, (s) => 0.0032 * (1 - 0.5 * s) + 0.0008, 5, out, 2.0);
      }
      // 옆으로 넘긴 앞머리 가닥
      if (RL) { // 가르마에서 양옆으로 넘어가 얼굴을 감싸는 앞쪽 가닥 (커튼 레이어)
        const NC = Q < 1 ? 16 : 44;
        for (let i = 0; i < NC; i++) {
          const sgn = i % 3 === 0 ? 1 : -1, r1 = R01(i * 31), r2 = R01(i * 37);           // 가르마 반대쪽(-)이 숱이 많음
          const u0 = PART + sgn * 0.02, v0 = lerp(0.9, 0.8, r1);
          const lonE = sgn * lerp(1.2, 1.5, r2), pts = [];
          for (let k = 0; k <= 7; k++) { const t2 = k / 7; const d = slerpDir(norm([u0, v0, Math.sqrt(Math.max(0.01, 1 - u0 * u0 - v0 * v0))]), dirOf(lerp(0.3, 0.12, r1), lonE), Math.pow(t2, 0.85)); pts.push(scalp(d, 0.012 + 0.006 * Math.sin(t2 * PI) + 0.004 * r2)); }
          const E = pts[pts.length - 1], L2 = lerp(0.3, 0.42, r2);
          for (let k = 1; k <= 9; k++) {
            const t2 = k / 9, y = E[1] - L2 * t2, shd = smooth(hc[1] - 0.12, hc[1] - 0.24, y);
            let q = [E[0] + sgn * (0.004 * t2 + 0.006 * Math.sin(t2 * 2.5)), y, E[2] - 0.006 * t2 + 0.05 * shd + 0.004 * Math.sin(t2 * 4 + i)];
            pts.push(keepOut(q, lonE, 0.01));
          }
          strand(i % 4 ? 'hair' : 'hairHi', pts, (t2) => (0.0095 - 0.004 * t2) * (t2 > 0.93 ? (1 - t2) / 0.07 : 1) + 0.0012, 0.003, 5, [0, 0, 1], 2.0);
        }
        // 펌 앞머리: 가르마에서 이마로 내려와 광대 쪽으로 둥글게 말리는 커튼뱅 (C컬)
        const NBG = Q < 1 ? 12 : 34;
        for (let i = 0; i < NBG; i++) {
          const sgn = i % 2 ? 1 : -1, r1 = R01(i * 53 + 7), r2 = R01(i * 59 + 3), r3 = R01(i * 61 + 11);
          const uS = PART + sgn * lerp(0.01, 0.08, r1), vS = lerp(0.93, 0.85, r2);
          const pts = [];
          for (let k = 0; k <= 14; k++) {
            const t2 = k / 14;
            const u2 = uS + sgn * (0.03 + 0.42 * Math.pow(t2, 1.5) + 0.05 * r3);             // 가운데 → 옆으로 갈라짐
            const v2 = lerp(vS, lerp(0.0, 0.16, r2), Math.pow(t2, 0.85)) + 0.03 * Math.sin(t2 * PI);  // 눈썹~광대 높이까지
            const lift = 0.012 + 0.011 * Math.sin(Math.min(t2 * 1.4, 1) * PI) * (1 - 0.5 * t2) + 0.004 * r1;  // 뿌리 볼륨 + 컬로 뜸
            let q = scalp([u2, v2, Math.sqrt(Math.max(0.02, 1 - u2 * u2 - v2 * v2))], lift);
            if (t2 > 0.65) { const c = (t2 - 0.65) / 0.35; q = [q[0] + sgn * 0.008 * c * c, q[1] + 0.006 * c * c, q[2] + 0.009 * Math.sin(c * PI * 0.8)]; } // 끝이 바깥으로 말림
            pts.push(keepOut(q, Math.atan2(q[0] - hc[0], q[2] - hc[2]), 0.008));
          }
          strand(i % 3 ? 'hair' : 'hairHi', pts, (t2) => (0.0055 + 0.0025 * r3) * (1 - 0.55 * t2) + 0.0006, 0.003, 5, [0, 0, 1], 1.7);
        }
        // 잔머리 (얼굴 옆으로 몇 가닥)
        for (let i = 0; i < (Q < 1 ? 0 : 10); i++) {
          const sgn = i % 2 ? 1 : -1, lonE = sgn * lerp(1.05, 1.25, R01(i * 41)), st = scalp(dirOf(0.3, lonE), 0.016), pts = [st];
          for (let k = 1; k <= 8; k++) { const t2 = k / 8; pts.push(keepOut([st[0] + sgn * 0.012 * Math.sin(t2 * 3 + i), st[1] - 0.3 * t2, st[2] + 0.015 * Math.sin(t2 * 5 + i)], lonE, 0.012)); }
          put(hairN, 'hairCard', ribbon(pts, () => 0.0035, (q) => outward(q)));
        }
      }
      const NB = RL || (pony && !anime) ? 0 : anime ? (Q < 1 ? 12 : 30) : Q < 1 ? 20 : 48;
      for (let i = 0; i < NB; i++) {
        const t0 = i / (NB - 1);
        const root = [lerp(-0.32, 0.22, t0), 0.93, 0.36];
        const pts = [];
        for (let k = 0; k <= 7; k++) {
          const s = k / 7;
          const u = root[0] + lerp(0, 0.62 - 0.25 * t0, s) * (0.8 + 0.4 * s);
          const v = lerp(root[1], 0.38 + 0.18 * t0 + 0.03 * R01(i), Math.pow(s, 0.9));
          pts.push(scalp([u, v, 0.85 - 0.25 * s * s], 0.017 + 0.004 * Math.sin(s * PI) + 0.003 * R01(i * 4)));
        }
        strand(i % 3 ? 'hair' : 'hairHi', pts, (s) => HW * 0.0085 * (1 - 0.65 * s) + 0.001, (s) => 0.0026 * (1 - 0.5 * s) + 0.0006, 5, [0, 0, 1], 2.0);
      }
      if (pony) { // 뒤로 묶은 결 + 머리끈 + 꼬리
        const tie = scalp([0, 0.15, -1], 0.03);
        const NP = anime ? (Q < 1 ? 30 : 80) : Q < 1 ? 60 : 160;
        for (let i = 0; i < NP; i++) {
          const lat = Math.asin(lerp(-0.2, 0.95, R01(i * 3))), lon = (R01(i * 7) - 0.5) * TAU;
          const d0 = dirOf(lat, lon); if (d0[1] - thr(d0[0], d0[2]) < (anime ? 0.06 : 0.12)) continue;
          const pts = []; for (let k = 0; k <= 6; k++) { const s2 = k / 6; pts.push(scalp(slerpDir(d0, norm([0, 0.15, -1]), s2), (anime ? 0.011 : 0.006) + 0.003 * Math.sin(s2 * PI))); }
          strand(i % 4 ? 'hair' : 'hairHi', pts, (s2) => 0.006 * (1 - 0.4 * s2) + 0.001, 0.0016, 4, norm(d0), 1.6);
        }
        put(hairN, 'hairTie', transformGeo(loft([{ y: -0.008, rx: 0.016, rz: 0.016 }, { y: 0.008, rx: 0.016, rz: 0.016 }], { segs: 18, sub: 1, start: 'open', end: 'open' }), tie, [PI / 2 - 0.3, 0, 0]));
        for (let i = 0; i < (anime ? (Q < 1 ? 14 : 34) : Q < 1 ? 26 : 70); i++) {
          const a0 = R01(i * 5) * TAU, r0 = 0.009 * R01(i * 9), pts = [];
          for (let k = 0; k <= 8; k++) { const s2 = k / 8; pts.push([tie[0] + Math.cos(a0) * (r0 + 0.02 * Math.sin(s2 * PI * 0.8)), tie[1] - 0.005 - s2 * 0.26 + 0.02 * Math.sin(s2 * 2), tie[2] - 0.022 - 0.05 * Math.sin(s2 * 1.5) + Math.sin(a0) * r0]); }
          strand(i % 3 ? 'hair' : 'hairHi', pts, (s2) => HW * 0.007 * (1 - 0.7 * s2) + 0.0008, 0.002, 5, [0, 0, -1], 2.4);
        }
      }
    }
    if (anime && opts.ahoge !== false) { // 바보털
      const a = scalp([0.05, 0.98, 0.15], 0.012), pts = [];
      for (let k = 0; k <= 8; k++) { const s2 = k / 8; pts.push([a[0] + 0.01 * Math.sin(s2 * 3), a[1] + 0.035 * Math.sin(s2 * PI * 0.8), a[2] + 0.035 * s2]); }
      put(hairN, 'hair', tube(pts, (s2) => 0.004 * (1 - 0.85 * s2) + 0.0005, 0.0012, 5, [1, 0, 0]));
    }

    /* ----- 팔 ----- */
    const ELB = -0.12, elbowMap = (yEl) => ({ y: -B.upperArm + yEl * Math.cos(ELB), z: yEl * Math.sin(ELB) }); // 아래팔 좌표 → 위팔 좌표
    const kneeMap = (yKn) => ({ y: -B.thighLen + yKn, x: -yKn * Math.sin(-B.legIn * 0.6) });           // 정강이 좌표 → 허벅지 좌표 (왼쪽 기준)
    const bones = { root: rootN, body: scaleN, hips, spine, neck: neckN, head, eyes };
    for (const side of ['L', 'R']) {
      const sg = side === 'L' ? 1 : -1;
      const sh = add(spine, node('upperArm' + side, [sg * B.shoulder[0], B.shoulder[1], B.shoulder[2]], [0, 0, sg * B.armSpread]));
      const el = add(sh, node('foreArm' + side, [0, -B.upperArm, 0], [-0.12, 0, 0]));
      const wr = add(el, node('hand' + side, [0, -B.foreArmLen, 0], [0, 0, sg * 0.05]));
      bones['upperArm' + side] = sh; bones['foreArm' + side] = el; bones['hand' + side] = wr;
      const m = (g) => side === 'L' ? g : mirrorGeo(g);
      // 어깨 삼각근
      put(sh, 'skin', m(transformGeo(ellipsoid(B.delt[0] + 0.003, B.delt[1] * 1.3, B.delt[2] + 0.002, 24), [0.002, -0.064, 0], [0, 0, 0.06])));
      {
        const L = B.upperArm, ak = B.upArm.map(k => Object.assign({}, k, { y: k.y - 0.012 })).filter(k => k.y > -L + 0.005);
        ak.push({ y: -L, rx: lerp(B.upArm[4].rx, B.foreArm[1].rx, 0.45), rz: lerp(B.upArm[4].rz, B.foreArm[1].rz, 0.45), b: 0.004 });
        B.foreArm.slice(1).forEach(k => ak.push(Object.assign({}, k, elbowMap(k.y))));
        putSkin(sh, 'skin', m(loft(ak, { segs: 24, sub: 4, start: 'dome', end: 'open', domeS: 0.025 })), 'upperArm' + side, 'foreArm' + side, (q) => smooth(-L + 0.045, -L - 0.045, q[1]));
      }
      // 손 (왼쪽 기준으로 만들고 오른쪽은 반전)
      const hb = node('tmp', [0, 0, 0]);
      const hinfo = buildHand(hb, B);
      if (side === 'L') { wr.parts = hb.parts; wr.children = hb.children; bones.fingersL = hinfo.fingers; bones.thumbL = hinfo.thumb; }
      else {
        const mir = (n) => { const o = node(n.name, [-n.p[0], n.p[1], n.p[2]], [n.r[0], -n.r[1], -n.r[2]]); for (const k in n.parts) o.parts[k] = mirrorGeo(n.parts[k]); o.children = n.children.map(mir); return o; };
        const mh = mir(hb); wr.parts = mh.parts; wr.children = mh.children;
        const find = (n, nm) => { if (n.name === nm) return n; for (const c of n.children) { const r = find(c, nm); if (r) return r; } return null; };
        bones.fingersR = [0, 1, 2, 3].map(i => [0, 1, 2].map(k => find(wr, 'finger' + i + '_' + k)));
        bones.thumbR = [0, 1, 2].map(k => find(wr, 'thumb_' + k));
      }
    }

    /* ----- 다리 ----- */
    for (const side of ['L', 'R']) {
      const sg = side === 'L' ? 1 : -1;
      const th = add(hips, node('thigh' + side, [sg * B.hipJ, -0.045, 0], [0, 0, sg * B.legIn]));
      const kn = add(th, node('shin' + side, [0, -B.thighLen, 0], [0, 0, -sg * B.legIn * 0.6]));
      const an = add(kn, node('foot' + side, [0, -B.shinLen, 0], [0, 0, -sg * B.legIn * 0.4]));
      bones['thigh' + side] = th; bones['shin' + side] = kn; bones['foot' + side] = an;
      const m = (g) => side === 'L' ? g : mirrorGeo(g);
      {
        const lk = B.thigh.map((k, i) => Object.assign({}, k, { x: legX(k.y), rx: i === 0 ? k.rx * 0.62 : k.rx, rz: i === 0 ? k.rz * 0.68 : k.rz, y: i === 0 ? 0.035 : k.y }));
        B.shin.slice(1).forEach(k => { const mp = kneeMap(k.y); lk.push(Object.assign({}, k, { y: mp.y, x: (k.x || 0) + mp.x })); });
        putSkin(th, 'skin', m(loft(lk, { segs: 28, sub: 4, start: 'open', end: 'open' })), 'thigh' + side, 'shin' + side, (q) => smooth(-B.thighLen + 0.06, -B.thighLen - 0.06, q[1]));
      }
      put(kn, 'skin', m(transformGeo(ellipsoid(0.024, 0.028, 0.014, 14), [0, -0.004, B.shin[0].rz - 0.014]))); // 무릎뼈
      const fb = node('tmp'); buildFoot(fb, B);
      for (const k in fb.parts) put(an, 'skin', m(fb.parts[k]));
    }

    /* ----- 옷 (몸 치수에서 바로 재단) ----- */
    const cloth = {};
    const mk = (name, parent) => { const n = add(parent, node(name)); (cloth[name] = cloth[name] || []).push(n); return n; };
    const mir = (side, g) => side === 'L' ? g : mirrorGeo(g);
    const SIDES = ['L', 'R'];
    // 몸통 단면 키 (골반+몸통) – 월드 y로 보간
    const allK = B.pelvis.filter(k => k.y < Y(1.02)).concat(B.torso).sort((a, b) => a.y - b.y);
    const keyAt = (y) => {
      let i = 0; while (i < allK.length - 2 && allK[i + 1].y < y) i++;
      const a = fill(allK[i]), b = fill(allK[i + 1]), t = clamp((y - a.y) / (b.y - a.y), 0, 1), o = {};
      for (const f of KEYF) o[f] = lerp(a[f], b[f], t);
      o.y = y; return o;
    };
    const bumpAt = (k, th) => { let add = 0; for (const bk in BUMPS) { const amp = k[bk]; if (!amp) continue; for (const [a0, w] of BUMPS[bk]) { let d = th - (a0 < 0 ? a0 + TAU : a0); d = Math.atan2(Math.sin(d), Math.cos(d)); add += (bk === 'spineGroove' ? -amp : amp) * Math.exp(-(d * d) / (w * w)); } } return add; };
    const frontZ = (k, pad) => k.z + k.rz + k.f + pad + bumpAt(k, PI / 2);   // 정면 표면 z
    const surfAt = (k, th, pad) => { // loft 단면 공식과 같은 표면 점
      const c = Math.cos(th), s2 = Math.sin(th), e = 2 / Math.max(k.n || 2, 0.5);
      const cx = Math.sign(c) * Math.pow(Math.abs(c), e), sz = Math.sign(s2) * Math.pow(Math.abs(s2), e);
      const depth = (s2 > 0 ? k.rz + k.f : k.rz + k.b) + pad, add = bumpAt(k, th);
      return [(k.rx + pad) * cx + c * add + (k.x || 0), depth * sz + s2 * add + (k.z || 0)];
    };
    const backZ = (k, pad) => k.z - k.rz - k.b - pad - bumpAt(k, -PI / 2);
    const lastRing = (g, lift) => { const S = g.S, o = [], base = (g.nR - 1) * S; for (let j = 0; j <= S; j++) { const vi = (base + (j % S)) * 3; o.push([g.pos[vi], g.pos[vi + 1] + (lift || 0), g.pos[vi + 2]]); } return o; };
    const firstRing = (g, lift) => { const S = g.S, o = []; for (let j = 0; j <= S; j++) { const vi = (j % S) * 3; o.push([g.pos[vi], g.pos[vi + 1] + (lift || 0), g.pos[vi + 2]]); } return o; };
    const ringPts = (k, y, pad, n, xo) => { const o = []; n = n || 40; for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, s = Math.sin(a), c = Math.cos(a); const d = (s > 0 ? k.rz + (k.f || 0) : k.rz + (k.b || 0)) + pad; o.push([(xo || 0) + (k.x || 0) + c * (k.rx + pad), y, (k.z || 0) + s * d]); } return o; };
    const button = (nd, mat, p, r) => put(nd, mat, transformGeo(ellipsoid(r || 0.0055, r || 0.0055, 0.0018, 10), p));
    const sY = (y) => Y(y) - spineW, hY = (y) => Y(y) - B.hipY;
    const pocket = (nd, mat, cx, y0, y1, w, pad) => { // 몸통 앞면에 붙은 주머니 테두리
      const zAt = (x, y) => { const k = keyAt(y), rx = k.rx + pad, q = clamp(x / rx, -0.98, 0.98); return frontZ(k, pad) * Math.sqrt(1 - q * q) + 0.0016; };
      const pts = [], N = 10;
      const corners = [[cx - w, Y(y1)], [cx + w, Y(y1)], [cx + w * 0.92, Y(y0)], [cx - w * 0.92, Y(y0)], [cx - w, Y(y1)]];
      for (let c = 0; c < 4; c++) for (let i = 0; i < N; i++) { const t2 = i / N, x = lerp(corners[c][0], corners[c + 1][0], t2), y = lerp(corners[c][1], corners[c + 1][1], t2); pts.push([x, y - spineW, zAt(x, y)]); }
      pts.push(pts[0]);
      put(nd, mat, tube(pts, 0.0016, 0.0016, 4, [0, 0, 1]));
    };
    const dipFn = (spec) => (th, t) => { // 목선 모양
      const e2 = (x) => Math.exp(-x * x), d = (a0) => Math.atan2(Math.sin(th - a0), Math.cos(th - a0));
      let dip = 0;
      if (spec.v) dip += spec.v * e2(d(PI / 2) / (spec.vw || 0.32));
      if (spec.side) dip += spec.side * (e2(d(0) / 0.5) + e2(d(PI) / 0.5));
      if (spec.back) dip += spec.back * e2(d(-PI / 2) / 0.6);
      return -dip * Math.pow(t, spec.pow || 6);
    };

    /* 몸통 껍질 */
    function torsoShell(nd, mat, o) {
      const pad = o.pad, hem = Y(o.hem), loose = o.loose || 0;
      const ks = [];
      const h0 = keyAt(hem);
      ks.push(Object.assign({}, h0, { y: hem - spineW, rx: h0.rx + loose + 0.004, rz: h0.rz + loose * 0.9 + 0.004, glute: h0.glute * 0.8, spineGroove: 0, belly: Math.max(h0.belly, h0.breast * 0.75) }));
      for (const k0 of allK) {
        if (k0.y <= hem + 0.025 || k0.y > Y(o.topY || 1.455)) continue;
        const k = fill(k0), ld = loose * smooth(hem + 0.22, hem + 0.02, k.y);
        ks.push(Object.assign({}, k, { y: k.y - spineW, rx: k.rx + ld, rz: k.rz + ld * 0.9, belly: Math.max(k.belly, k.breast * 0.75), spineGroove: 0, pec: k.pec * 0.7, scap: k.scap * 0.8, breast: k.breast * 1.18, glute: k.glute * 0.8 }));
      }
      if (o.neck !== 'none') ks.push({ y: Y(1.472) - spineW, rx: B.neck.rx + 0.024 + (o.neckOpen || 0), rz: B.neck.rz + 0.018 + (o.neckOpen || 0) * 0.8 });
      const g = loft(ks, { segs: o.segs || 44, sub: 4, start: 'open', end: 'open', pad, ywarp: o.dip ? dipFn(o.dip) : null, pinch: o.pinch || null });
      putSkin(nd, mat, g, 'hips', 'spine', (q) => spineW8(q[1] + B.spineUp));
      if (o.neckTrim) put(nd, o.neckTrim, tube(lastRing(g, 0.001), 0.0038, 0.0034, 6, [0, 1, 0]));
      if (o.hemTrim) put(nd, o.hemTrim, tube(firstRing(g), o.hemR || 0.0035, 0.0035, 6, [0, 1, 0]));
      return { g, ks };
    }
    /* 소매 */
    function sleeves(mat, o) {
      const ua = B.upArm, fa = B.foreArm, pad = o.pad, ls = o.loose || 0;
      for (const side of SIDES) {
        const sh = bones['upperArm' + side], el = bones['foreArm' + side];
        const D0 = B.delt[0] + 0.004, D2 = B.delt[2] + 0.003;
        const nd = mk(o.group || 'top', sh);
        const sk = [
          { y: 0.022, rx: D0 * 0.9, rz: D2 * 0.9, x: -0.005 },
          { y: -0.022, rx: D0 * 0.95 + ls * 0.5, rz: D2 * 0.95 + ls * 0.5, x: 0.003 },
          { y: -0.06, rx: D0 + ls, rz: D2 + ls, x: 0.004 },
          { y: -0.095, rx: ua[1].rx + 0.005 + ls, rz: ua[1].rz + 0.006 + ls },
          { y: -0.12, rx: ua[2].rx + 0.005 + ls, rz: ua[2].rz + 0.006 + ls, f: ua[2].f, b: ua[2].b },
        ];
        if (o.len === 'short') sk.push({ y: -0.16, rx: ua[2].rx + 0.006 + ls * 1.2, rz: ua[2].rz + 0.008 + ls * 1.2 });
        const fk = [{ y: 0.035, rx: fa[0].rx + 0.004 + ls, rz: fa[0].rz + 0.004 + ls }, { y: -0.05, rx: fa[1].rx + 0.003 + ls, rz: fa[1].rz + 0.003 + ls }, { y: -0.13, rx: fa[2].rx + 0.003 + ls * 1.1, rz: fa[2].rz + 0.003 + ls * 1.1 }, { y: -B.foreArmLen + 0.025, rx: Math.max(fa[3].rx, fa[3].rz * 0.8) + 0.004 + ls * (o.bell ? 2 : 1), rz: fa[3].rz + 0.003 + ls * (o.bell ? 2 : 1) }];
        if (o.len !== 'short') {
          sk.push({ y: -B.upperArm * 0.75, rx: ua[3].rx + 0.004 + ls, rz: ua[3].rz + 0.005 + ls });
          sk.push({ y: -B.upperArm, rx: lerp(ua[4].rx, fa[1].rx, 0.45) + 0.006 + ls, rz: lerp(ua[4].rz, fa[1].rz, 0.45) + 0.007 + ls, b: 0.004 });
          fk.slice(1).forEach(k => sk.push(Object.assign({}, k, elbowMap(k.y))));
        }
        const g = loft(sk, { segs: 26, sub: 4, start: 'dome', end: 'open', pad, domeS: 0.022 });
        if (o.len === 'short') { put(nd, mat, mir(side, g)); put(nd, o.trim || mat, mir(side, tube(lastRing(g), 0.0035, 0.003, 6, [0, 1, 0]))); }
        else {
          putSkin(nd, mat, mir(side, g), 'upperArm' + side, 'foreArm' + side, (q) => smooth(-B.upperArm + 0.045, -B.upperArm - 0.045, q[1]));
          const fn = mk(o.group || 'top', el);
          const g2 = loft(fk, { segs: 24, sub: 4, start: 'open', end: 'open', pad });
          const cr = lastRing(g2);
          put(fn, o.cuff || mat, mir(side, o.rib ? loft([{ y: -B.foreArmLen + 0.025, rx: fk[3].rx, rz: fk[3].rz }, { y: -B.foreArmLen + 0.005, rx: fk[3].rx - 0.002, rz: fk[3].rz - 0.002 }], { segs: 24, sub: 2, start: 'open', end: 'open', pad: pad + 0.001, pinch: (th) => 0.0009 * Math.sin(th * 40) }) : tube(cr, 0.004, 0.003, 6, [0, 1, 0])));
        }
      }
    }
    /* 깃 (셔츠·폴로·제복·가운) */
    function collar(nd, mat, o) {
      const y0 = Y(1.472) - spineW, rx = B.neck.rx + 0.024 + (o.open || 0), rz = B.neck.rz + 0.018 + (o.open || 0);
      for (const sg of [1, -1]) {
        const pts = [];
        for (let i = 0; i <= 14; i++) { const t = i / 14, a = lerp(-PI / 2, PI / 2 - 0.22, t), r = 1 + 0.25 * t; pts.push([sg * Math.cos(a) * rx * r, y0 + 0.012 - 0.03 * t * t, Math.sin(a) * rz * r + (t > 0.7 ? 0.006 * (t - 0.7) : 0)]); }
        put(nd, mat, tube(pts, (t) => 0.012 + 0.012 * t, 0.0022, 6, [0, 1, 0.2]));
      }
    }
    /* 단추 줄 */
    function placket(nd, mat, btnMat, y0, y1, n, pad, shift) {
      const pts = [];
      for (let i = 0; i <= 12; i++) { const y = lerp(Y(y0), Y(y1), i / 12), k = keyAt(y); pts.push([shift || 0, y - spineW, frontZ(k, pad) + 0.0012]); }
      put(nd, mat, tube(pts, 0.0011, 0.0011, 4, [1, 0, 0]));
      for (let i = 0; i < n; i++) { const y = lerp(Y(y0), Y(y1), (i + 0.5) / n), k = keyAt(y); button(nd, btnMat, [(shift || 0) + 0.008, y - spineW, frontZ(k, pad) + 0.002], 0.0048); }
    }
    /* 하의 */
    function pants(o) {
      const pad = o.pad, ls = o.loose || 0, waist = Y(o.waist || (female ? 1.0 : 1.01));
      const pk = B.pelvis.filter(k => k.y < waist - 0.01).map(k => Object.assign({}, k, { y: k.y - B.hipY, belly: 0, rx: k.rx + ls * 0.5, rz: k.rz + ls * 0.5 }));
      const wk = keyAt(waist); pk.push(Object.assign({}, wk, { y: waist - B.hipY, belly: wk.belly * 0.5, breast: 0, pec: 0 }));
      const p = mk('bottom', hips);
      const g = loft(pk, { segs: 40, sub: 4, start: 'dome', end: 'open', domeS: 0.03, pad });
      put(p, o.mat || 'bottom', g);
      const top = pk[pk.length - 1];
      if (o.belt) {
        put(p, 'belt', tube(lastRing(g, -0.012).map(q => [q[0] * 1.012, q[1], q[2] * 1.012]), 0.0025, 0.012, 6, [0, 1, 0]));
        put(p, 'buckle', transformGeo(ellipsoid(0.016, 0.013, 0.003, 10, { n: 4 }), [0, top.y - 0.012, frontZ(fill(top), pad) + 0.004]));
      } else if (o.drawstring) {
        put(p, o.trimMat || 'bottomTrim', tube(lastRing(g, -0.014), 0.003, 0.014, 6, [0, 1, 0]));
        for (const sg of [1, -1]) put(p, 'stitch', tube([[sg * 0.012, top.y - 0.01, frontZ(fill(top), pad) + 0.004], [sg * 0.016, top.y - 0.07, frontZ(fill(top), pad) + 0.006]], 0.0018, 0.0018, 4, [1, 0, 0]));
      } else put(p, o.trimMat || 'bottomTrim', tube(lastRing(g, -0.006), 0.0025, 0.006, 6, [0, 1, 0]));
      if (o.fly) put(p, 'stitch', tube([[0.004, top.y - 0.03, frontZ(fill(top), pad) + 0.002], [0.006, hY(0.93), frontZ(keyAt(Y(0.93)), pad) - 0.004], [0.0, hY(0.885), frontZ(keyAt(Y(0.885)), pad) - 0.012]], 0.0011, 0.0011, 4, [1, 0, 0]));
      for (const side of SIDES) {
        const sg = side === 'L' ? 1 : -1;
        const lt = mk('bottom', bones['thigh' + side]);
        const tk = B.thigh.filter(k => k.y < 0.03).map((k, i) => Object.assign({}, k, { f: (k.f || 0) * 0.5, x: legX(k.y), rx: k.rx + ls * (i === 0 ? 0.4 : 1), rz: k.rz + ls * (i === 0 ? 0.4 : 1) }));
        const len = o.len || 'long';
        if (len === 'short' || len === 'hot') {
          const ey = len === 'hot' ? -0.06 : -B.thighLen * 0.62;
          const kk = tk.filter(k => k.y > ey); const last = B.thigh.find(k => k.y <= ey) || B.thigh[3];
          kk.push({ y: ey, rx: last.rx + ls + 0.004, rz: last.rz + ls + 0.004 });
          const g2 = loft(kk, { segs: 30, sub: 4, start: 'open', end: 'open', pad });
          put(lt, o.mat || 'bottom', mir(side, g2));
          put(lt, o.trimMat || 'bottom', mir(side, tube(lastRing(g2), 0.004, 0.003, 6, [0, 1, 0])));
          if (o.sideStripe) put(lt, 'bottomTrim', mir(side, tube([[kk[1].rx + pad + ls + 0.001, 0.02, 0], [kk[kk.length - 1].rx + pad + 0.001, ey, 0]], 0.004, 0.001, 4, [0, 0, 1])));
          continue;
        }
        const lsN = mk('bottom', bones['shin' + side]);
        const endY = -B.shinLen + (o.ankle || 0.035);
        const sk = [{ y: 0.04, rx: B.shin[0].rx + 0.004 + ls, rz: B.shin[0].rz + 0.006 + ls }].concat(B.shin.slice(1).map(k => Object.assign({}, k, { b: (k.b || 0) * 0.9, rx: Math.max(k.rx, 0.04) + ls * (o.taper ? 0.6 : 1), rz: Math.max(k.rz, 0.042) + ls * (o.taper ? 0.6 : 1) })));
        sk[sk.length - 1] = Object.assign({}, sk[sk.length - 1], { y: endY, rx: sk[sk.length - 1].rx + (o.flare || 0), rz: sk[sk.length - 1].rz + (o.flare || 0) });
        if (o.taper) { sk[sk.length - 1].rx = B.shin[5].rx + 0.006; sk[sk.length - 1].rz = B.shin[5].rz + 0.006; }
        const g3 = loft(sk, { segs: 26, sub: 4, start: 'open', end: 'open', pad: pad + 0.002 });
        { // 허벅지~발목 한 덩어리 (무릎 이음선 없음)
          const pk2 = tk.filter(k => k.y > -B.thighLen + 0.01).map(k => Object.assign({}, k));
          pk2.push({ y: -B.thighLen, rx: lerp(B.thigh[5].rx, B.shin[1].rx, 0.4) + ls + 0.003, rz: lerp(B.thigh[5].rz, B.shin[1].rz, 0.4) + ls + 0.004, f: 0.004 });
          sk.slice(1).forEach(k => { const mp = kneeMap(k.y); pk2.push(Object.assign({}, k, { y: mp.y, x: (k.x || 0) + mp.x, rx: k.rx + 0.002, rz: k.rz + 0.002 })); });
          putSkin(lt, o.mat || 'bottom', mir(side, loft(pk2, { segs: 28, sub: 4, start: 'open', end: 'open', pad })), 'thigh' + side, 'shin' + side, (q) => smooth(-B.thighLen + 0.06, -B.thighLen - 0.06, q[1]));
        }
        const cr = lastRing(g3);
        if (o.rib) put(lsN, o.trimMat || 'bottomTrim', mir(side, loft([{ y: endY + 0.03, rx: sk[sk.length - 1].rx, rz: sk[sk.length - 1].rz }, { y: endY, rx: sk[sk.length - 1].rx - 0.002, rz: sk[sk.length - 1].rz - 0.002 }], { segs: 24, sub: 2, start: 'open', end: 'open', pad: pad + 0.003, pinch: (th) => 0.001 * Math.sin(th * 36) })));
        else put(lsN, o.trimMat || 'bottom', mir(side, tube(cr, 0.0045, 0.003, 6, [0, 1, 0])));
        if (o.stitch) put(lt, 'stitch', mir(side, tube([[B.thigh[1].rx + pad + 0.001, 0.02, 0], [B.thigh[3].rx + pad, -0.22, 0], [B.thigh[5].rx + pad + 0.001, -B.thighLen, 0]], 0.0011, 0.0011, 4, [0, 0, 1])));
        if (o.crease) { put(lt, 'stitch2', mir(side, tube([[0, -0.02, B.thigh[1].rz + B.thigh[1].f + pad + 0.0008], [0, -0.22, B.thigh[3].rz + (B.thigh[3].f || 0) + pad + 0.0008], [0, -B.thighLen, B.thigh[5].rz + pad + 0.001]], 0.0008, 0.0008, 4, [1, 0, 0]))); put(lsN, 'stitch2', mir(side, tube([[0, 0.0, B.shin[0].rz + pad + 0.003], [0, endY, sk[sk.length - 1].rz + pad + 0.003]], 0.0008, 0.0008, 4, [1, 0, 0]))); }
        if (o.cargo) put(lt, o.mat || 'bottom', mir(side, transformGeo(ellipsoid(0.008, 0.05, 0.045, 12, { n: 4 }), [B.thigh[3].rx + pad + ls + 0.002, -0.22, 0.005])));
        if (o.sideStripe) put(lt, 'bottomTrim', mir(side, tube([[B.thigh[1].rx + pad + ls + 0.001, 0.02, 0], [B.thigh[3].rx + pad + ls + 0.001, -0.22, 0], [B.thigh[5].rx + pad + ls + 0.002, -B.thighLen, 0]], 0.004, 0.001, 4, [0, 0, 1])));
      }
    }
    function skirt(o) {
      const p = mk('bottom', hips), waist = Y(o.waist || 1.0), hem = Y(o.hem), fl = o.flare;
      const w0 = keyAt(waist), P3 = keyAt(Y(0.95)), P2 = keyAt(Y(0.9));
      const ks = [{ y: waist - B.hipY, rx: w0.rx + 0.015, rz: w0.rz + 0.015 + w0.belly * 0.5 }, { y: Y(0.95) - B.hipY, rx: P3.rx + 0.022, rz: P3.rz + 0.022, glute: P3.glute + 0.01 }];
      if (hem < Y(0.89)) ks.push({ y: Y(0.88) - B.hipY, rx: P2.rx + 0.03 + fl * 0.2, rz: P2.rz + 0.035 + fl * 0.2, glute: P2.glute + 0.01 });
      const span = Y(0.88) - hem;
      if (span > 0.12) ks.push({ y: lerp(Y(0.88), hem, 0.55) - B.hipY, rx: P2.rx + 0.05 + fl * 0.6, rz: P2.rz + 0.05 + fl * 0.6 });
      ks.push({ y: hem - B.hipY, rx: P2.rx + 0.06 + fl, rz: P2.rz + 0.06 + fl });
      const g = loft(ks, { segs: 48, sub: 4, start: 'open', end: 'open', pinch: o.pleats ? (th, r) => (r.y < Y(0.93) - B.hipY ? o.pleats * Math.abs(Math.sin(th * 12)) * smooth(Y(0.93) - B.hipY, hem - B.hipY, r.y) : 0) : (th, r) => r.y < -0.1 ? 0.005 * Math.sin(th * 14) * smooth(-0.1, hem - B.hipY, r.y) : 0 });
      put(p, o.mat || 'bottom', g);
      put(p, o.trimMat || 'bottomTrim', tube(firstRing(g, -0.006), 0.0025, 0.007, 6, [0, 1, 0]));
      return p;
    }
    /* 코트/재킷 아랫자락 (골반에 붙음) */
    function coatSkirt(mat, hemY, pad, frontOpen) {
      const p = mk('top', hips), P3 = keyAt(Y(0.96)), P2 = keyAt(Y(0.9)), hem = Y(hemY);
      const ks = [{ y: Y(0.97) - B.hipY, rx: P3.rx + pad + 0.012, rz: P3.rz + pad + 0.014, glute: P3.glute }, { y: Y(0.9) - B.hipY, rx: P2.rx + pad + 0.026, rz: P2.rz + pad + 0.03, glute: P2.glute + 0.01 }];
      if (hem < Y(0.8)) ks.push({ y: lerp(Y(0.9), hem, 0.5) - B.hipY, rx: P2.rx + pad + 0.05, rz: P2.rz + pad + 0.05 });
      ks.push({ y: hem - B.hipY, rx: P2.rx + pad + 0.07, rz: P2.rz + pad + 0.07 });
      const g = loft(ks, { segs: 44, sub: 4, start: 'open', end: 'open' });
      put(p, mat, g);
      put(p, mat, tube(firstRing(g, 0), 0.004, 0.004, 6, [0, 1, 0]));
      if (frontOpen) put(p, 'topTrim', tube([[0.002, ks[0].y, frontZ(fill(ks[0]), 0) + 0.001], [0.004, hem - B.hipY, ks[ks.length - 1].rz + 0.001]], 0.0015, 0.0015, 4, [1, 0, 0]));
      return p;
    }

    // ===== 속옷 (항상 착용) =====
    {
      const uw = mk('under', hips);
      const topY = Y(female ? 0.952 : 0.985);
      const ks = B.pelvis.filter(k => k.y < topY).map(k => Object.assign({}, k, { y: k.y - B.hipY }));
      const topK = Object.assign({}, keyAt(topY), { y: topY - B.hipY });
      topK.glute *= 0.6; topK.breast = 0; topK.pec = 0;
      ks.push(topK);
      const tightUnder = !!({ jeans: 1, slacks: 1, shorts: 1, hotpants: 1, joggers: 1, cargo: 1, leggings: 1, sweatshorts: 1 })[outfit.top === 'dress' ? 'none' : outfit.bottom];
      const upad = female || tightUnder ? 0.0038 : 0.0075;
      const ug = loft(ks, { segs: 40, sub: 4, start: 'dome', end: 'open', domeS: 0.03, pad: upad });
      put(uw, 'under', ug);
      // 허리 밴드
      put(uw, 'underBand', loft([Object.assign({}, topK, { y: topK.y - (female ? 0.012 : 0.034) }), Object.assign({}, topK, { y: topK.y + 0.001 })], { segs: 40, sub: 2, start: 'open', end: 'open', pad: upad + (female ? 0.001 : 0.0045) }));
      put(uw, 'underBand', tube(lastRing(ug, 0.001), 0.0016, 0.0016, 5, [0, 1, 0]));
      for (const side of SIDES) {
        const lg = mk('under', bones['thigh' + side]);
        if (female) { // 삼각팬티: 짧은 다리 트임
          const endY = -0.005;
          const tk = B.thigh.filter(k => k.y < 0.03 && k.y > endY).map((k, i) => Object.assign({}, k, { x: legX(k.y), rx: k.rx, rz: k.rz }));
          const last = B.thigh.find(k => k.y <= endY) || B.thigh[2];
          tk.push(Object.assign({}, last, { y: endY, x: legX(endY), rx: lerp(tk[tk.length - 1].rx, last.rx, 0.3), rz: lerp(tk[tk.length - 1].rz, last.rz, 0.3) }));
          const g = loft(tk, { segs: 30, sub: 4, start: 'open', end: 'open', pad: 0.0042 });
          put(lg, 'under', mir(side, g));
          put(lg, 'underBand', mir(side, tube(lastRing(g), 0.0016, 0.0013, 5, [0, 1, 0])));
        } else if (tightUnder) { // 바지 속: 트렁크가 바지 밖으로 비치지 않게 몸에 붙임
          const tk = B.thigh.filter(k => k.y < 0.03 && k.y > -0.12).map((k, i) => Object.assign({}, k, { x: legX(k.y), rx: k.rx, rz: k.rz }));
          tk.push(Object.assign({}, B.thigh[2], { y: -0.12 }));
          put(lg, 'under', mir(side, loft(tk, { segs: 30, sub: 4, start: 'open', end: 'open', pad: 0.004 })));
        } else { // 트렁크: 헐렁한 반바지형
          const endY = -0.15;
          const tk = B.thigh.filter(k => k.y > endY).map((k, i) => Object.assign({}, k, { x: legX(k.y), rx: (i === 0 ? k.rx * 0.9 : k.rx) + 0.01 * (1 - i * 0.1), rz: (i === 0 ? k.rz * 0.92 : k.rz) + 0.01 }));
          const last = B.thigh.find(k => k.y <= endY) || B.thigh[3];
          tk.push({ y: endY, rx: last.rx + 0.016, rz: last.rz + 0.016 });
          const g = loft(tk, { segs: 30, sub: 4, start: 'open', end: 'open', pad: 0.006, pinch: (th, r) => r.y < -0.06 ? 0.0025 * Math.sin(th * 5 + r.y * 40) : 0 });
          put(lg, 'under', mir(side, g));
          put(lg, 'under', mir(side, tube(lastRing(g), 0.003, 0.0025, 6, [0, 1, 0])));
        }
      }
      if (!female) { // 트렁크 앞 여밈 + 단추
        const z1 = frontZ(keyAt(Y(0.95)), upad), z2 = frontZ(keyAt(Y(0.9)), upad);
        put(uw, 'underBand', tube([[0.0, hY(0.958), z1 + 0.0015], [0.002, hY(0.92), (z1 + z2) / 2 + 0.0015], [0.0, hY(0.885), z2 - 0.004]], 0.0011, 0.0011, 4, [1, 0, 0]));
        button(uw, 'underBand', [0.0, hY(0.945), z1 + 0.0025], 0.003);
      }
      if (female && !child) { // 브래지어
        const ub = mk('under', spine);
        const bk = B.torso.filter(k => k.y >= Y(1.2) && k.y <= Y(1.35)).map(k => Object.assign({}, k, { y: k.y - spineW, spineGroove: 0 }));
        bk.unshift(Object.assign({}, bk[0], { y: Y(1.205) - spineW, breast: 0 }));
        bk.push(Object.assign({}, B.torso.find(k => k.y >= Y(1.36)), { y: Y(1.345) - spineW }));
        const cup = loft(bk, { segs: 56, sub: 4, start: 'open', end: 'open', pad: 0.003, ywarp: dipFn({ v: 0.042, vw: 0.22, back: 0.048, side: 0.0, pow: 2 }) });
        put(ub, 'under', cup);
        const b0 = B.torso.find(k => k.y >= Y(1.2));
        put(ub, 'underBand', loft([Object.assign({}, b0, { y: Y(1.205) - spineW }), Object.assign({}, b0, { y: Y(1.222) - spineW })], { segs: 48, sub: 2, start: 'open', end: 'open', pad: 0.0045 }));
        put(ub, 'underBand', tube(lastRing(cup, 0.0005), 0.0014, 0.0014, 5, [0, 1, 0]));
        const ts = loft(toLocal(B.torso, spineW), { segs: 48, sub: 4, start: 'open', end: 'open', pad: 0.0045 });
        const surfPt = (g, x, y, front) => { let best = null, bd = 1e9; const P = g.pos; for (let i = 0; i < P.length; i += 3) { if (front ? P[i + 2] < 0 : P[i + 2] > 0) continue; const d = (P[i] - x) ** 2 + (P[i + 1] - y) ** 2; if (d < bd) { bd = d; best = [P[i], P[i + 1], P[i + 2]]; } } return best; };
        for (const sg of [1, -1]) {
          const sx = B.shoulder[0] * 0.6;
          const pts = [
            surfPt(ts, sg * 0.072, sY(1.315), true), surfPt(ts, sg * (sx - 0.01), sY(1.39), true), surfPt(ts, sg * sx, sY(1.43), true),
            (() => { let best = null; for (let i = 0; i < ts.pos.length; i += 3) { if (Math.abs(ts.pos[i] - sg * sx) < 0.006 && Math.abs(ts.pos[i + 2]) < 0.025 && (!best || ts.pos[i + 1] > best[1])) best = [ts.pos[i], ts.pos[i + 1] + 0.002, ts.pos[i + 2]]; } return best; })(),
            surfPt(ts, sg * sx, sY(1.42), false), surfPt(ts, sg * (sx - 0.009), sY(1.33), false), surfPt(ts, sg * 0.078, sY(1.262), false),
          ].filter(Boolean);
          put(ub, 'underBand', tube(pts, 0.0028, 0.0011, 6, [0, 0.7, 0.7]));
        }
      }
    }

    // ===== 상의 =====
    const OUTERS = {
      labcoat: { inner: 'shirtW', innerCollar: true, hem: 0.5, vBot: 1.3, buttons: 4, pockets: true },
      suit: { inner: 'shirtW', innerCollar: true, hem: 0.83, vBot: 1.2, buttons: 2 },
      jacket: { inner: 'top2', hem: 0.88, vBot: 1.3, buttons: 0, pockets: true, zip: true },
      cardigan: { inner: 'top2', hem: 0.92, vBot: 1.18, buttons: 5, knit: true, rib: true, pad: 0.014, loose: 0.026 },
      denim: { inner: 'top2', hem: 0.92, vBot: 1.32, buttons: 4, pockets: true, collarOuter: true, pad: 0.016 },
      coat: { inner: 'top2', hem: 0.42, vBot: 1.25, buttons: 4, pockets: true, belt: true, collarOuter: true, pad: 0.018, loose: 0.026 },
      padding: { inner: 'top2', hem: 0.86, vBot: 1.42, buttons: 0, quilt: true, zip: true, pockets: true, pad: 0.024, loose: 0.045, sleeveLoose: 0.022, rib: true },
    };
    const TOP = outfit.top;
    const isDress = TOP === 'dress';
    if (TOP && TOP !== 'none') {
      const t = mk('top', spine);
      const P = { tee: 0.009, longtee: 0.009, polo: 0.009, shirt: 0.0085, hoodie: 0.015, sweater: 0.013, tank: 0.0088, crop: 0.009, suit: 0.016, police: 0.009, labcoat: 0.016, dress: 0.009, jacket: 0.017, blouse: 0.009, mtm: 0.012, turtle: 0.011 }[TOP] || 0.016;
      if (TOP === 'tee' || TOP === 'longtee' || TOP === 'crop') {
        torsoShell(t, 'top', { pad: P, hem: TOP === 'crop' ? 1.17 : 0.9, loose: TOP === 'crop' ? 0 : 0.032, neckTrim: 'topTrim', hemTrim: 'top' });
        sleeves('top', { pad: P - 0.0005, len: TOP === 'longtee' ? 'long' : 'short', trim: 'topTrim' });
      } else if (TOP === 'polo') {
        torsoShell(t, 'top', { pad: P, hem: 0.9, loose: 0.033, hemTrim: 'top' });
        sleeves('top', { pad: P - 0.0005, len: 'short', trim: 'topTrim' });
        collar(t, 'topTrim', {}); placket(t, 'topTrim', 'button', 1.455, 1.36, 3, P);
      } else if (TOP === 'shirt' || TOP === 'blouse') {
        torsoShell(t, 'top', { pad: P, hem: TOP === 'blouse' ? 0.93 : 0.88, loose: TOP === 'blouse' ? 0.018 : 0.03, hemTrim: 'top', dip: TOP === 'blouse' ? { v: 0.06, vw: 0.25 } : null });
        sleeves('top', { pad: P - 0.0005, len: 'long', cuff: 'top', bell: TOP === 'blouse' });
        if (TOP === 'shirt') { collar(t, 'top', {}); placket(t, 'topTrim', 'button', 1.45, 0.9, 7, P); put(t, 'topTrim', transformGeo(ellipsoid(0.026, 0.03, 0.0015, 10, { n: 5 }), [-0.072, sY(1.32), frontZ(keyAt(Y(1.32)), P) - 0.001])); }
        else { placket(t, 'topTrim', 'button', 1.36, 1.0, 5, P); for (const sg of [1, -1]) put(t, 'topTrim', tube([[sg * 0.005, sY(1.38), frontZ(keyAt(Y(1.38)), P) + 0.004], [sg * 0.03, sY(1.33), frontZ(keyAt(Y(1.33)), P) + 0.012], [sg * 0.02, sY(1.3), frontZ(keyAt(Y(1.3)), P) + 0.008]], 0.004, 0.003, 6, [0, 0, 1])); }
      } else if (TOP === 'hoodie') {
        const sh = torsoShell(t, 'top', { pad: P, hem: 0.88, loose: 0.038, neckOpen: 0.006, pinch: (th, r) => r.y < Y(0.92) - spineW ? 0.001 * Math.sin(th * 44) : 0 });
        sleeves('top', { pad: P - 0.001, len: 'long', loose: 0.006, rib: true, cuff: 'topTrim' });
        // 후드 (목 뒤로 늘어진 모자)
        const ny = Y(1.475) - spineW, nr = B.neck.rx + 0.04, nz = B.neck.rz + 0.034;
        const cowl = []; for (let i = 0; i <= 24; i++) { const a = lerp(-PI * 1.15, PI * 0.15, i / 24); cowl.push([Math.cos(a) * nr, ny + 0.012 * Math.sin(a) * -1, Math.sin(a) * nz]); }
        put(t, 'top', tube(cowl, 0.018, 0.013, 8, [0, 1, 0]));
        put(t, 'top', transformGeo(ellipsoid(0.085, 0.1, 0.03, 20), [0, ny - 0.07, backZ(keyAt(Y(1.38)), P) - 0.018], [0.25, 0, 0]));
        put(t, 'topTrim', transformGeo(ellipsoid(0.07, 0.085, 0.012, 18), [0, ny - 0.064, backZ(keyAt(Y(1.38)), P) - 0.006], [0.25, 0, 0]));
        // 캥거루 주머니 + 끈
        pocket(t, 'topTrim', 0, 0.99, 1.08, 0.085, P);
        for (const sg of [1, -1]) { const z = frontZ(keyAt(Y(1.44)), P); put(t, 'topTrim', tube([[sg * 0.03, ny - 0.012, z + 0.006], [sg * 0.034, ny - 0.07, z + 0.006], [sg * 0.032, ny - 0.13, frontZ(keyAt(Y(1.33)), P) + 0.006]], 0.0022, 0.0022, 5, [1, 0, 0])); }
        put(t, 'topTrim', tube(firstRing(sh.g, 0.008), 0.004, 0.012, 6, [0, 1, 0]));
      } else if (TOP === 'sweater') {
        const sh = torsoShell(t, 'top', { pad: P, hem: 0.9, loose: 0.022, neckTrim: 'topTrim', pinch: (th, r) => 0.0006 * Math.sin(th * 70) });
        sleeves('top', { pad: P - 0.001, len: 'long', loose: 0.004, rib: true, cuff: 'topTrim' });
        put(t, 'topTrim', loft([{ y: sh.ks[0].y, rx: sh.ks[0].rx, rz: sh.ks[0].rz }, { y: sh.ks[0].y + 0.035, rx: sh.ks[0].rx - 0.002, rz: sh.ks[0].rz - 0.002 }], { segs: 44, sub: 2, start: 'open', end: 'open', pad: P + 0.002, pinch: (th) => 0.0012 * Math.sin(th * 70) }));
      } else if (TOP === 'mtm' || TOP === 'turtle') { // 맨투맨 / 터틀넥
        const sh = torsoShell(t, 'top', { pad: P + 0.002, hem: 0.89, loose: TOP === 'mtm' ? 0.034 : 0.018, neckTrim: TOP === 'mtm' ? 'topTrim' : null, pinch: TOP === 'turtle' ? (th) => 0.0006 * Math.sin(th * 70) : null });
        sleeves('top', { pad: P, len: 'long', loose: TOP === 'mtm' ? 0.008 : 0.003, rib: true, cuff: 'topTrim' });
        put(t, 'topTrim', loft([{ y: sh.ks[0].y, rx: sh.ks[0].rx, rz: sh.ks[0].rz }, { y: sh.ks[0].y + 0.04, rx: sh.ks[0].rx - 0.004, rz: sh.ks[0].rz - 0.004 }], { segs: 44, sub: 2, start: 'open', end: 'open', pad: P + 0.004, pinch: (th) => 0.0012 * Math.sin(th * 70) }));
        if (TOP === 'turtle') { // 접힌 목 (목 노드에 붙여서 같이 움직임)
          const tn = mk('top', neckN), NK2 = B.neck;
          put(tn, 'topTrim', loft([{ y: -0.045, rx: NK2.rx + 0.016, rz: NK2.rz + 0.014 }, { y: 0.02, rx: NK2.rx * 1.02 + 0.011, rz: NK2.rz * 1.02 + 0.01 }, { y: 0.075, rx: NK2.rx + 0.016, rz: NK2.rz + 0.014 }], { segs: 36, sub: 3, start: 'open', end: 'open', pinch: (th) => 0.0012 * Math.sin(th * 60) }));
          put(tn, 'topTrim', tube(ringPts({ rx: NK2.rx + 0.017, rz: NK2.rz + 0.015 }, 0.075, 0, 36), 0.004, 0.003, 6, [0, 1, 0]));
        }
      } else if (TOP === 'vest') { // 셔츠 + 니트 조끼
        torsoShell(t, 'shirtW', { pad: 0.0085, hem: 0.9, loose: 0.026 });
        sleeves('shirtW', { pad: 0.008, len: 'long', cuff: 'shirtW' });
        collar(t, 'shirtW', {});
        torsoShell(t, 'top', { pad: 0.015, hem: 0.93, loose: 0.028, dip: { side: 0.07, v: 0.2, vw: 0.32, pow: 3, back: 0.03 }, neckTrim: 'topTrim', pinch: (th) => 0.0007 * Math.sin(th * 70) });
      } else if (TOP === 'tank') {
        torsoShell(t, 'top', { pad: P, hem: 0.9, loose: 0.024, dip: { side: 0.095, v: 0.05, back: 0.04, pow: 4 }, neckTrim: 'topTrim', hemTrim: 'top' });
      } else if (TOP === 'dress') {
        torsoShell(t, 'top', { pad: P, hem: 1.02, loose: 0, dip: { v: 0.05, vw: 0.3 }, neckTrim: 'topTrim' });
        sleeves('top', { pad: P - 0.0005, len: 'short', trim: 'topTrim' });
        skirt({ waist: 1.04, hem: 0.62, flare: 0.05, mat: 'top', trimMat: 'topTrim' });
        put(t, 'topTrim', tube(ringPts(keyAt(Y(1.06)), Y(1.06) - spineW, P + 0.002, 44), 0.0025, 0.007, 6, [0, 1, 0]));
      } else if (TOP === 'police') {
        torsoShell(t, 'top', { pad: P, hem: 0.88, loose: 0.033, hemTrim: 'top' });
        sleeves('top', { pad: P - 0.0005, len: 'short', trim: 'topTrim' });
        collar(t, 'top', {}); placket(t, 'topTrim', 'button', 1.45, 0.9, 7, P);
        const bz = frontZ(keyAt(Y(1.33)), P);
        put(t, 'badge', transformGeo(ellipsoid(0.017, 0.02, 0.003, 12, { n: 3 }), [0.07, sY(1.34), bz + 0.003]));
        put(t, 'topTrim', transformGeo(ellipsoid(0.028, 0.008, 0.002, 10, { n: 4 }), [-0.07, sY(1.355), bz + 0.0025]));
        for (const sg of [1, -1]) { put(t, 'topTrim', transformGeo(ellipsoid(0.012, 0.004, 0.05, 10, { n: 4 }), [sg * (B.shoulder[0] - 0.05), sY(1.445) + 0.006, 0], [0, 0, sg * -0.35])); }
        for (const side of SIDES) { const sl = mk('top', bones['upperArm' + side]); put(sl, 'badge', mir(side, transformGeo(ellipsoid(0.003, 0.022, 0.018, 10), [B.upArm[1].rx + P + 0.003, -0.07, 0]))); }
      } else if (OUTERS[TOP]) {
        const OC = OUTERS[TOP];
        // 안에 입는 셔츠
        const inner = OC.inner;
        torsoShell(t, inner, { pad: 0.0085, hem: 0.95, loose: 0.01 });
        if (OC.innerCollar) { collar(t, inner, {}); }
        else put(t, inner, tube(ringPts({ rx: B.neck.rx + 0.024, rz: B.neck.rz + 0.018 }, Y(1.472) - spineW, 0.001, 32), 0.0035, 0.0035, 6, [0, 1, 0]));
        if (TOP === 'suit' && !female) { // 넥타이
          const z0 = frontZ(keyAt(Y(1.44)), 0.0085), pts = [];
          for (let i = 0; i <= 10; i++) { const y = lerp(Y(1.455), Y(1.12), i / 10); pts.push([0, y - spineW, frontZ(keyAt(y), 0.0085) + 0.004]); }
          put(t, 'tie', tube(pts, (q) => 0.009 + 0.026 * smooth(0, 0.85, q) * (q > 0.93 ? (1 - q) / 0.07 : 1), 0.0028, 6, [0, 0, 1]));
          put(t, 'tie', transformGeo(ellipsoid(0.011, 0.011, 0.007, 10), [0, Y(1.452) - spineW, z0 + 0.008]));
        }
        // 겉옷
        const op = OC.pad || P, vBot = Y(OC.vBot), vTop = Y(1.47);
        const vW = (y) => (female ? 0.4 : 0.62) * smooth(vBot - spineW, vTop - spineW, y) + 0.04;   // V 반폭(라디안)
        const vPinch = (th, r) => { const d = Math.abs(Math.atan2(Math.sin(th - PI / 2), Math.cos(th - PI / 2))), w = vW(r.y) * smooth(vBot - spineW - 0.03, vBot - spineW + 0.01, r.y); return w > 0.005 ? -0.045 * smooth(w + 0.012, w - 0.012, d) : 0; };
        const quilt = OC.quilt ? (th, r) => -0.004 * Math.pow(Math.abs(Math.sin((r.y + spineW) * 42)), 6) : null;
        const pinchAll = (th, r) => (female ? 0 : vPinch(th, r)) + (quilt ? quilt(th, r) : 0) + (OC.knit ? 0.0007 * Math.sin(th * 70) : 0);
        const sh = torsoShell(t, 'outer', { pad: op, hem: 0.9, loose: OC.loose || 0.02, neckOpen: 0.008, pinch: pinchAll, segs: 72 });
        const shK = (yW) => { const ks = sh.ks, yl = yW - spineW; let i = 0; while (i < ks.length - 2 && ks[i + 1].y < yl) i++; const a = fill(ks[i]), b = fill(ks[i + 1]), t2 = clamp((yl - a.y) / (b.y - a.y), 0, 1), o = {}; for (const f of KEYF) o[f] = lerp(a[f], b[f], t2); return o; };
        if (female) { // 여성: 앞판을 파지 않고 겉면 위에 안쪽 셔츠 V 패널을 얹음
          const g = geo(), NY = 14, NX = 10;
          for (let i = 0; i <= NY; i++) { const y = lerp(vTop - 0.004, vBot, i / NY), k = shK(Math.min(y, Y(1.45))), w = vW(y - spineW) * (1 - 0.9 * (i / NY) ** 3);
            for (let j = 0; j <= NX; j++) { const th = PI / 2 + lerp(-w, w, j / NX), q = surfAt(k, th, op + 0.0065); g.pos.push(q[0], y - spineW, q[1]); g.uv.push(th * 0.1, y); } }
          for (let i = 0; i < NY; i++) for (let j = 0; j < NX; j++) { const a = i * (NX + 1) + j; g.idx.push(a, a + 1, a + NX + 1, a + 1, a + NX + 2, a + NX + 1); }
          put(t, inner, orientOutward(g, [0, sY(1.3), 0]));
        }
        sleeves('outer', { pad: op - 0.002, len: 'long', loose: OC.sleeveLoose || 0.006, group: 'top', rib: OC.rib, cuff: OC.rib ? 'outerTrim' : undefined });
        if (OC.hem < 0.89) coatSkirt('outer', OC.hem, op + (OC.loose || 0.02) - 0.02, true);
        if (OC.belt) { const bk = keyAt(Y(1.0)); put(t, 'outerTrim', tube(ringPts(bk, Y(1.0) - spineW, op + 0.02, 48), 0.0025, 0.012, 6, [0, 1, 0])); put(t, 'buckle', transformGeo(ellipsoid(0.014, 0.012, 0.003, 10, { n: 4 }), [0.03, Y(1.0) - spineW, frontZ(bk, op + 0.02) + 0.003])); }
        if (OC.collarOuter) collar(t, 'outerTrim', { open: 0.01 });
        // 라펠
        for (const sg of [1, -1]) {
          const pts = [];
          for (let i = 0; i <= 12; i++) {
            const q = i / 12, y = lerp(vTop - 0.008, vBot - 0.01, q), k = shK(Math.min(y, Y(1.45))), w = vW(y - spineW);
            const th = PI / 2 - sg * w * (female ? 1 - 0.9 * (q ** 3) : 1), sp = surfAt(k, th, op + 0.008);
            pts.push([sp[0], y - spineW, sp[1] + 0.002]);
          }
          put(t, 'outerTrim', tube(pts, (q) => 0.007 + 0.017 * Math.sin(q * PI * 0.85), 0.0026, 6, [0, 0, 1]));
        }
        for (let i = 0; i < OC.buttons; i++) { const y = Y((TOP === 'suit' ? 1.15 : 1.2) - i * 0.1); button(t, 'button', [0.006, y - spineW, frontZ(keyAt(y), op) + 0.002], 0.0055); }
        if (OC.pockets) for (const sg of [1, -1]) pocket(t, 'outerTrim', sg * 0.085, 0.96, 1.03, 0.04, op + 0.02 + (OC.loose || 0.02) - 0.02);
        if (TOP === 'labcoat') { const z = frontZ(keyAt(Y(1.32)), op); put(t, 'outerTrim', transformGeo(ellipsoid(0.03, 0.03, 0.002, 10, { n: 4 }), [-0.075, sY(1.31), z + 0.001])); put(t, 'badge', transformGeo(ellipsoid(0.02, 0.008, 0.002, 8, { n: 4 }), [0.075, sY(1.34), z + 0.002])); }
        if (OC.zip) placket(t, 'buckle', 'buckle', 1.42, 0.92, 0, op + (OC.loose || 0.02) - 0.015, 0.0);
      }
    }

    // ===== 하의 =====
    const BOT = isDress ? 'none' : outfit.bottom;
    const BOTS = {
      jeans: { pad: 0.011, belt: true, fly: true, stitch: true },
      slacks: { pad: 0.012, belt: true, fly: true, crease: true, loose: 0.004 },
      shorts: { pad: 0.011, len: 'short', belt: false, fly: true, loose: 0.01 },
      hotpants: { pad: 0.009, len: 'hot', fly: true, stitch: true },
      joggers: { pad: 0.012, drawstring: true, loose: 0.01, taper: true, rib: true, sideStripe: true },
      cargo: { pad: 0.012, belt: true, fly: true, loose: 0.012, cargo: true, stitch: true },
      leggings: { pad: 0.0045, ankle: 0.03, trimMat: 'bottom' },
      sweatshorts: { pad: 0.012, len: 'short', drawstring: true, loose: 0.012, sideStripe: true },
      wide: { pad: 0.012, belt: true, fly: true, loose: 0.03, flare: 0.03, crease: true },
      bootcut: { pad: 0.011, belt: true, fly: true, stitch: true, flare: 0.016 },
      bermuda: { pad: 0.012, len: 'short', belt: true, fly: true, loose: 0.018, cargo: true },
    };
    if (BOTS[BOT]) pants(BOTS[BOT]);
    else if (BOT === 'skirt') skirt({ hem: 0.62, flare: 0.04 });
    else if (BOT === 'mini') skirt({ hem: 0.8, flare: 0.02 });
    else if (BOT === 'pleats') skirt({ hem: 0.78, flare: 0.035, pleats: 0.007 });
    else if (BOT === 'long') skirt({ hem: 0.3, flare: 0.09 });
    else if (BOT === 'pencil') skirt({ hem: 0.62, flare: -0.025 });
    else if (BOT === 'midi') skirt({ hem: 0.45, flare: 0.06, pleats: 0.005 });
    else if (BOT === 'tennis') skirt({ hem: 0.82, flare: 0.05, pleats: 0.009 });

    // ===== 신발 =====
    const SHOE = outfit.shoes === true ? 'sneakers' : outfit.shoes;
    if (SHOE && SHOE !== 'none') for (const side of SIDES) {
      const sN = mk('shoes', bones['foot' + side]); const tmp = node('t');
      buildShoe(tmp, B, SHOE);
      for (const k in tmp.parts) put(sN, k, mir(side, tmp.parts[k]));
    }

    // ===== 모자 / 안경 / 액세서리 =====
    const hatK = outfit.hat;
    if (hatK && hatK !== 'none') {
      const hn = mk('hat', head);
      const hr = (u, v, w, off) => scalp(norm([u, v, w]), off);
      const capRing = (v0, off) => { const o = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU + PI; o.push(hr(Math.sin(a), v0 - 0.08 * smooth(0.2, -0.6, Math.cos(a)), Math.cos(a), off)); } return o; };
      const dome = (vMin, off, mat) => { // 두피 따라가는 모자 몸통
        const fn = (u, v, w) => { const p = hf(u, v, w), n = norm([p[0] / H.rx, p[1] / H.ry, p[2] / H.rz]); const k = off * (1 + 0.15 * Math.max(v, 0)); return [p[0] + n[0] * k + hc[0], p[1] + n[1] * k + hc[1], p[2] + n[2] * k + hc[2]]; };
        put(hn, mat, orientOutward(sphereGrid(fn, 40, 30, (u, v, w) => v > vMin + (w < 0 ? -0.08 * -w : 0), false), hc));
      };
      const hpad = (female && hairStyle !== 'ponytail' ? 0.033 : hairStyle === 'mid' ? 0.024 : 0.018) + (anime ? 0.01 : 0);
      if (hatK === 'cap') {
        dome(0.3, hpad + 0.004, 'hat');
        put(hn, 'hatTrim', tube(capRing(0.32, hpad + 0.005), 0.005, 0.003, 6, [0, 1, 0]));
        const f = hr(0, 0.34, 1, hpad + 0.004); // 챙
        put(hn, 'hat', transformGeo(loft([{ y: 0, rx: 0.075, rz: 0.004, n: 2 }, { y: 0.075, rx: 0.068, rz: 0.003, n: 2 }], { segs: 24, sub: 3, start: 'flat', end: 'dome', domeE: 0.02 }), [f[0], f[1] - 0.006, f[2] - 0.012], [PI / 2 - 0.22, 0, 0]));
        const tp = hr(0, 1, 0, hpad + 0.01); put(hn, 'hatTrim', transformGeo(ellipsoid(0.007, 0.004, 0.007, 8), tp));
      } else if (hatK === 'beanie') {
        dome(0.18, hpad + 0.007, 'hat');
        put(hn, 'hatTrim', tube(capRing(0.2, hpad + 0.012), 0.007, 0.016, 8, [0, 1, 0]));
      } else if (hatK === 'police') {
        dome(0.38, hpad + 0.005, 'hat');
        const band = capRing(0.4, hpad + 0.008); put(hn, 'hatTrim', tube(band, 0.004, 0.012, 6, [0, 1, 0]));
        const tp = hr(0, 1, 0, hpad); put(hn, 'hat', transformGeo(loft([{ y: 0, rx: 0.1, rz: 0.11 }, { y: 0.012, rx: 0.105, rz: 0.115 }], { segs: 32, sub: 2, start: 'flat', end: 'flat' }), [tp[0], tp[1] - 0.02, tp[2] + 0.008], [-0.12, 0, 0]));
        const f = hr(0, 0.42, 1, hpad + 0.006); put(hn, 'visor', transformGeo(loft([{ y: 0, rx: 0.07, rz: 0.003 }, { y: 0.05, rx: 0.06, rz: 0.002 }], { segs: 20, sub: 2, start: 'flat', end: 'dome', domeE: 0.015 }), [f[0], f[1] - 0.004, f[2] - 0.01], [PI / 2 + 0.25, 0, 0]));
        put(hn, 'badge', transformGeo(ellipsoid(0.01, 0.012, 0.003, 10), [f[0], f[1] + 0.025, f[2] + 0.004]));
      } else if (hatK === 'beret') {
        dome(0.42, hpad + 0.006, 'hat');
        const tp = hr(0.15, 1, -0.1, hpad); put(hn, 'hat', transformGeo(ellipsoid(H.rx + 0.03, 0.022, H.rz + 0.025, 30), [tp[0] + 0.012, tp[1] - 0.012, tp[2] - 0.005], [0.15, 0, -0.18]));
        put(hn, 'hatTrim', tube(capRing(0.44, hpad + 0.007), 0.003, 0.004, 6, [0, 1, 0]));
      } else if (hatK === 'bucket') {
        dome(0.4, hpad + 0.006, 'hat');
        const by = hc[1] + 0.42 * H.ry;
        put(hn, 'hat', loft([{ y: by, rx: H.rx * 0.93 + hpad + 0.008, rz: H.rz * 0.93 + hpad + 0.008, z: hc[2] - 0.006 }, { y: by - 0.03, rx: H.rx + hpad + 0.045, rz: H.rz + hpad + 0.047, z: hc[2] - 0.006 }], { segs: 40, sub: 2, start: 'open', end: 'open' }));
        put(hn, 'hatTrim', tube(ringPts({ rx: H.rx * 0.93 + hpad + 0.008, rz: H.rz * 0.93 + hpad + 0.008, z: hc[2] - 0.006 }, by + 0.005, 0.001, 40), 0.003, 0.006, 6, [0, 1, 0]));
      }
    }
    if (outfit.glasses && outfit.glasses !== 'none') {
      const gn = mk('glasses', head), sun = outfit.glasses === 'sun';
      const er2 = FF.er, rw = er2 * (sun ? 2.1 : 1.85), rh = er2 * (sun ? 1.6 : 1.35);
      // 렌즈 평면: 렌즈 뒤 얼굴(눈썹뼈·광대·속눈썹)에서 가장 튀어나온 곳보다 앞에 둔다
      const c0 = onHead(FF.eyeU, FF.eyeV, 0.92);
      let zMax = -1;
      for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) {
        const q = onHead(lerp(-0.1, FF.eyeU + 0.6, i / 24), lerp(FF.eyeV - 0.4, FF.eyeV + 0.4, j / 24), 0.9);
        const dx = (Math.abs(q[0]) - c0[0]) / (rw + 0.004), dy = (q[1] - c0[1]) / (rh + 0.004);
        if (dx * dx + dy * dy <= 1 && q[2] > zMax) zMax = q[2];
      }
      const ez = Math.max(zMax + 0.006, c0[2] + 0.016) + (anime ? 0.004 : 0);
      // 코받침(브릿지): 콧대보다 앞
      let zNose = -1; for (let j = 0; j <= 8; j++) zNose = Math.max(zNose, onHead(0, lerp(FF.eyeV - 0.06, FF.eyeV + 0.1, j / 8), 1)[2]);
      const bz = Math.max(ez + 0.002, zNose + 0.005);
      for (const sg of [1, -1]) {
        const c = onHead(sg * FF.eyeU, FF.eyeV, 0.92), pts = [];
        for (let i = 0; i <= 28; i++) { const a = (i / 28) * TAU; pts.push([c[0] + Math.cos(a) * rw, c[1] + Math.sin(a) * rh, ez]); }
        put(gn, 'frame', tube(pts, 0.0012, 0.0016, 5, [0, 0, 1]));
        put(gn, sun ? 'lensSun' : 'lens', transformGeo(ellipsoid(rw, rh, 0.0006, 20), [c[0], c[1], ez]));
        // 다리: 렌즈 바깥 → 관자놀이 피부 위로 떠서 → 귀 위까지 (머리 표면 따라감)
        const ear = onHead(sg * 1, 0.02, -0.1), arm = [[c[0] + sg * rw, c[1], ez]];
        for (let k = 1; k <= 8; k++) {
          const ang = lerp(Math.atan2(Math.abs(c[0]) + rw, ez - hc[2]), Math.atan2(1, -0.1), k / 8), yv = lerp(c[1] + 0.003, ear[1] + 0.01, k / 8);
          const d = [sg * Math.sin(ang), (yv - hc[1]) / (H.ry || 0.115), Math.cos(ang)], q = onHead(d[0], d[1], d[2]), nn = headN(d[0], d[1], d[2]);
          const off = 0.006 + (k < 3 ? 0.004 : 0);
          arm.push([q[0] + nn[0] * off, yv, q[2] + nn[2] * off]);
        }
        for (let k = 1; k < arm.length; k++) if (Math.abs(arm[k][0]) < Math.abs(arm[k - 1][0])) arm[k][0] = arm[k - 1][0]; // 안쪽으로 파고들지 않게
        put(gn, 'frame', tube(arm, 0.0012, 0.0016, 5, [0, 1, 0]));
      }
      { const cL = onHead(-FF.eyeU, FF.eyeV, 0.92), yb = onHead(0, FF.eyeV, 1)[1];
        put(gn, 'frame', tube([[cL[0] + rw * 0.97, cL[1] + rh * 0.2, ez], [0, yb + 0.006, bz], [-cL[0] - rw * 0.97, cL[1] + rh * 0.2, ez]], 0.0012, 0.0012, 5, [0, 0, 1])); }
      gn.sun = sun;
    }
    if (outfit.watch) { const wn = mk('acc', bones.foreArmL), y = -B.foreArmLen + 0.03, k = B.foreArm[3]; put(wn, 'metal', loft([{ y: y + 0.008, rx: k.rx + 0.004, rz: Math.max(k.rz, 0.02) + 0.004 }, { y: y - 0.008, rx: k.rx + 0.004, rz: Math.max(k.rz, 0.02) + 0.004 }], { segs: 24, sub: 1, start: 'open', end: 'open' })); put(wn, 'lens', transformGeo(ellipsoid(0.004, 0.013, 0.012, 14), [k.rx + 0.007, y, 0])); }
    if (outfit.necklace) {
      const nn = mk('acc', spine), pts = [];
      for (let i = 0; i <= 36; i++) { const a = lerp(-0.35, PI + 0.35, i / 36), sn = Math.max(Math.sin(a), 0); const y = Y(1.468) - spineW - 0.07 * sn * sn; const k = keyAt(Math.min(y + spineW, Y(1.455))); pts.push([Math.cos(a) * (B.neck.rx + 0.012 + 0.03 * sn), y, sn > 0.6 ? frontZ(k, 0.002) + 0.001 : Math.sin(a) * (B.neck.rz + 0.014 + 0.03 * sn)]); }
      put(nn, 'metal', tube(pts, 0.0009, 0.0009, 4, [0, 1, 0]));
      const lo = pts[18]; put(nn, 'gem', transformGeo(ellipsoid(0.006, 0.008, 0.003, 10), [lo[0], lo[1] - 0.009, lo[2] + 0.003]));
    }
    if (outfit.earrings) { const en = mk('acc', head); for (const sg of [1, -1]) { const p = onHead(sg * 1, -0.24, -0.06); put(en, 'metal', transformGeo(ellipsoid(0.003, 0.003, 0.003, 8), [p[0] + sg * 0.008, p[1] - 0.004, p[2] + 0.004])); put(en, 'gem', transformGeo(ellipsoid(0.0028, 0.005, 0.0028, 8), [p[0] + sg * 0.008, p[1] - 0.013, p[2] + 0.004])); } }


    // 노멀 계산
    (function walk(n) { for (const k in n.parts) computeNormals(n.parts[k]); (n.skin || []).forEach(computeNormals); n.children.forEach(walk); })(rootN);

    const colors = Object.assign({}, DEFAULT_COLORS[gender], child ? { brow: '#4a3a32', browBase: '#d9bfae' } : {}, senior ? { hair: female ? '#b9b3ad' : '#a9a6a2', brow: '#8e8883', browBase: '#c4b8ae', lip: female ? '#b87a76' : '#a87a70' } : {}, child ? { lip: '#d6898a', skin: female ? '#f2d3c0' : '#e9c1a5' } : {}, GARMENT_COLORS[outfit.top] || {}, !female && outfit.top === 'shirt' ? { top: '#26314a', topTrim: '#1e2740', button: '#2f2f33' } : {}, BOTTOM_COLORS[outfit.bottom] || {}, SHOE_COLORS[outfit.shoes] || {}, HAT_COLORS[outfit.hat] || {}, opts.colors || {});
    return { gender, style, age, stoop: STOOP, root: rootN, bones, cloth, outfit, colors, height: B.stats.heightCm / 100, stats: B.stats, params: B.params };
  }

  /* ---------------- 재질 정의 ---------------- */
  function matDefs(c) {
    return {
      skin: { color: c.skin, rough: 0.62, metal: 0 },
      face: { color: '#ffffff', rough: 0.6, metal: 0, vertexColors: true },
      lidRim: { color: shade(c.skin, 0.86), rough: 0.5, metal: 0 },
      lashLine: { color: '#2a1d19', rough: 0.6, metal: 0 },
      nailBed: { color: mixHex(c.skin, '#ffffff', 0.45), rough: 0.35, metal: 0 },
      caruncle: { color: '#d99a98', rough: 0.3, metal: 0 },
      limbus: { color: shade(c.iris, 0.45), rough: 0.25, metal: 0 },
      iris2: { color: shade(c.iris, 1.45), rough: 0.25, metal: 0 },
      cornea: { color: '#ffffff', rough: 0.04, metal: 0, opacity: 0.12 },
      browBase: { color: c.browBase || mixHex(c.hair, c.skin, 0.55), rough: 0.9, metal: 0 },
      hairHi: { color: shade(c.hair, 1.35), rough: 0.5, metal: 0.05 },
      hairDeep: { color: shade(c.hair, 0.8), rough: 0.7, metal: 0 },
      underBand: { color: c.underBand, rough: 0.6, metal: 0 },
      skinDark: { color: shade(c.skin, 0.72), rough: 0.7, metal: 0 },
      nail: { color: mixHex(shade(c.skin, 1.06), '#f2c9c4', 0.35), rough: 0.18, metal: 0 },
      inner: { color: '#3a1f1c', rough: 0.8, metal: 0 },
      eyeWhite: { color: '#efebe6', rough: 0.25, metal: 0 },
      iris: { color: c.iris, rough: 0.2, metal: 0 },
      pupil: { color: '#0b0908', rough: 0.15, metal: 0 },
      shine: { color: '#ffffff', rough: 0.1, metal: 0, emissive: '#ffffff' },
      lash: { color: '#141010', rough: 0.8, metal: 0 },
      brow: { color: c.brow || shade(c.hair, 1.05), rough: 0.85, metal: 0 },
      lip: { color: c.lip, rough: 0.45, metal: 0 },
      hair: { color: c.hair, rough: 0.55, metal: 0.05 },
      under: { color: c.under, rough: 0.8, metal: 0 },
      top: { color: c.top, rough: 0.9, metal: 0 },
      top2: { color: c.top2 || '#dcdcdc', rough: 0.85, metal: 0 },
      outer: { color: c.outer || '#262c3b', rough: 0.75, metal: 0 },
      outerTrim: { color: c.outerTrim || shade(c.outer || '#262c3b', 0.85), rough: 0.75, metal: 0 },
      shirtW: { color: c.shirtW || '#f4f5f7', rough: 0.85, metal: 0 },
      tie: { color: c.tie || '#7a1f2b', rough: 0.5, metal: 0 },
      button: { color: c.button || '#e8e4dc', rough: 0.4, metal: 0 },
      badge: { color: '#d8b24a', rough: 0.3, metal: 0.8 },
      bottomTrim: { color: c.bottomTrim || shade(c.bottom, 0.88), rough: 0.85, metal: 0 },
      stitch2: { color: shade(c.bottom, 0.75), rough: 0.85, metal: 0 },
      shoeTrim: { color: c.shoeTrim || '#ffffff', rough: 0.5, metal: 0 },
      hat: { color: c.hat || '#1f2a44', rough: 0.85, metal: 0 },
      hatTrim: { color: c.hatTrim || '#ffffff', rough: 0.8, metal: 0 },
      frame: { color: c.frame || '#1c1c1f', rough: 0.35, metal: 0.4 },
      lens: { color: '#dfe8ef', rough: 0.03, metal: 0.1, opacity: 0.18 },
      lensSun: { color: '#14171c', rough: 0.05, metal: 0.3, opacity: 0.88 },
      visor: { color: '#101012', rough: 0.15, metal: 0.2 },
      metal: { color: '#c9c6c0', rough: 0.25, metal: 0.9 },
      gem: { color: c.gem || '#7fd3e8', rough: 0.05, metal: 0.3 },
      hairTie: { color: c.hairTie || '#d24a6a', rough: 0.6, metal: 0 },
      hairCard: { color: c.hair, rough: 0.55, metal: 0.0 },
      topTrim: { color: shade(c.top, 0.85), rough: 0.9, metal: 0 },
      bottom: { color: c.bottom, rough: 0.85, metal: 0 },
      stitch: { color: '#c79a52', rough: 0.8, metal: 0 },
      belt: { color: '#3b2618', rough: 0.55, metal: 0 },
      buckle: { color: '#b8b8b8', rough: 0.3, metal: 0.8 },
      shoe: { color: c.shoe, rough: 0.6, metal: 0 },
      sole: { color: c.sole, rough: 0.7, metal: 0 },
    };
  }
  function mixHex(a, b, t) { const A = hex3(a), Bc = hex3(b); return '#' + [0, 1, 2].map(i => Math.round(255 * (A[i] + (Bc[i] - A[i]) * t)).toString(16).padStart(2, '0')).join(''); }
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16); const r = Math.min(255, Math.round(((n >> 16) & 255) * k)), g = Math.min(255, Math.round(((n >> 8) & 255) * k)), b = Math.min(255, Math.round((n & 255) * k));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  const DOUBLE = ['hairCard', 'top', 'top2', 'outer', 'shirtW', 'bottom', 'hair', 'hairHi', 'hairDeep', 'under', 'hat'];
  const OUTLINE = ['skin', 'face', 'hair', 'hairHi', 'top', 'top2', 'outer', 'shirtW', 'bottom', 'shoe', 'under', 'hat'];
  /* ---------------- three.js 연결 + 애니메이션 ----------------
     ch.setOutfit({top, bottom, shoes, hat, glasses, watch, necklace, earrings})
     ch.setBody({height, weight, muscle, chest, waist, hips, legs, arms, shoulders})   // -1 ~ 1
     ch.setFace({shape, eyes, nose, lips}) / ch.setStyle('real'|'anime') / ch.setHair('long'…)
     ch.setColor('top', '#ff0000') / ch.update(dt, speed) / ch.info → {heightCm, weightKg} */
  const TOON_SKIN = ['skin', 'face', 'lidRim', 'skinDark', 'nail', 'caruncle'];
  const SKIN_MATS = ['skin', 'face', 'lidRim'];
  const FABRIC_MATS = ['top', 'topTrim', 'top2', 'outer', 'outerTrim', 'shirtW', 'bottom', 'bottomTrim', 'under', 'underBand', 'hat', 'hatTrim'];
  let TEX_CACHE = null;
  function threeTextures(THREE) { // 캔버스 텍스처 1번만 생성해서 공유
    if (TEX_CACHE && TEX_CACHE.THREE === THREE) return TEX_CACHE.tex;
    if (typeof document === 'undefined' || !THREE.CanvasTexture) return null;
    try {
      const cv = makeTextures((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; });
      const tex = {};
      for (const k in cv) { const t = new THREE.CanvasTexture(cv[k]); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (/C$|Shell$|^pat_/.test(k)) { if (THREE.SRGBColorSpace !== undefined && 'colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace; else if (THREE.sRGBEncoding !== undefined) t.encoding = THREE.sRGBEncoding; } tex[k] = t; }
      TEX_CACHE = { THREE, tex }; return tex;
    } catch (e) { return null; }
  }
  const LITE_MAT = new Map();       // NPC 공용 재질 (THREE별 1개)
  const BUILD_CACHE = new Map();   // 같은 옷/체형 조합은 다시 계산하지 않음 (NPC 대량 생성용)
  function create(THREE, opts) {
    opts = JSON.parse(JSON.stringify(opts || {}));
    const userColors = Object.assign({}, opts.colors || {});
    const root = new THREE.Group(); root.name = 'SeobulyChar';
    const bones = {}, mats = {}, base = {};
    let D = null, bodyG = null, lids = [], faceGeoms = [], outlines = [], skinMeshes = [];
    const CM = THREE.ColorManagement;
    const linear = () => !!(CM && (CM.enabled !== undefined ? CM.enabled : CM.legacyMode === false));
    let grad = null;
    function gradMap() {
      if (grad) return grad;
      try {
        grad = new THREE.DataTexture(new Uint8Array([110, 110, 110, 255, 185, 185, 185, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
        grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.generateMipmaps = false; grad.needsUpdate = true;
      } catch (e) { grad = null; }
      return grad;
    }
    function makeMats() {
      for (const k in mats) { mats[k].dispose && mats[k].dispose(); delete mats[k]; }
      const defs = matDefs(D.colors), anime = D.style === 'anime';
      const rich = !anime && opts.quality !== 'low';
      const TX = !anime ? threeTextures(THREE) : null, TC = TX ? texConfig(D) : {};
      const useTex = (k, o) => {
        const c = TC[k]; if (!c) return o;
        if (!rich && !(c.map || '').startsWith('pat_')) return o; // 저폴리: 옷 무늬만
        const rep = (t) => { const tt = t.clone(); tt.needsUpdate = true; tt.repeat.set(c.repeat[0], c.repeat[1]); return tt; };
        if (c.map && TX[c.map]) { o.map = rep(TX[c.map]); if (c.mapRepeat) o.map.repeat.set(c.mapRepeat[0], c.mapRepeat[1]); }
        if (rich && c.normal && TX[c.normal]) { o.normalMap = rep(TX[c.normal]); o.normalScale = new THREE.Vector2(c.nScale || 1, c.nScale || 1); }
        if (c.alpha) { o.alphaTest = 0.42; o.transparent = false; }
        return o;
      };
      for (const k in defs) {
        const d = defs[k], side = DOUBLE.includes(k) ? THREE.DoubleSide : THREE.FrontSide;
        const common = { color: d.color, vertexColors: !!d.vertexColors, transparent: d.opacity !== undefined, opacity: d.opacity !== undefined ? d.opacity : 1, depthWrite: d.opacity === undefined, side };
        if (anime && !TOON_SKIN.includes(k) && d.opacity === undefined && !d.emissive && THREE.MeshToonMaterial) { mats[k] = new THREE.MeshToonMaterial(Object.assign(common, { gradientMap: gradMap() })); continue; }
        const P = rich && THREE.MeshPhysicalMaterial;
        if (P && SKIN_MATS.includes(k)) { // 피부: 부드러운 산란 느낌(sheen) + 모공 노멀
          mats[k] = new THREE.MeshPhysicalMaterial(useTex(k, Object.assign(common, { roughness: 0.5, metalness: 0, sheen: 0.35, sheenRoughness: 0.55, sheenColor: new THREE.Color('#ff9a7a'), clearcoat: 0.04, clearcoatRoughness: 0.6 })));
          continue;
        }
        if (P && k === 'cornea') { mats[k] = new THREE.MeshPhysicalMaterial(Object.assign(common, { roughness: 0.02, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, opacity: 0.18 })); continue; }
        if (P && FABRIC_MATS.includes(k)) { // 옷감: 결 노멀 + 섬유 광택(sheen)
          mats[k] = new THREE.MeshPhysicalMaterial(useTex(k, Object.assign(common, { roughness: Math.min(d.rough + 0.05, 1), metalness: 0, sheen: 0.5, sheenRoughness: 0.8, sheenColor: new THREE.Color(shade(d.color, 1.35)) })));
          continue;
        }
        const m = new THREE.MeshStandardMaterial(useTex(k, Object.assign(common, { roughness: anime && TOON_SKIN.includes(k) ? 0.95 : d.rough, metalness: d.metal, emissive: d.emissive || (anime && TOON_SKIN.includes(k) ? d.color : '#000000'), emissiveIntensity: d.emissive ? 0.6 : anime && TOON_SKIN.includes(k) ? 0.28 : 0 })));
        if (anime && k === 'face') m.emissive.set(D.colors.skin);
        mats[k] = m;
      }
    }
    function outlineMat() { return new THREE.MeshBasicMaterial({ color: '#2a1c1c', side: THREE.BackSide }); }
    function geomFrom(pos, nrm, uv, idx, inflate) {
      const geom = new THREE.BufferGeometry(), P = new Float32Array(pos);
      if (inflate) for (let i = 0; i < P.length; i++) P[i] += nrm[i] * inflate;
      geom.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      geom.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from(nrm), 3));
      if (uv && uv.length === pos.length / 3 * 2) geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geom.setIndex(Array.from(idx));
      return geom;
    }

    function paintFace() {
      const fc = faceColor(D.colors), lin = linear();
      for (const { geom, wt } of faceGeoms) {
        const n = wt.length / 6, arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { const c = fc(wt.slice(i * 6, i * 6 + 6)); for (let j = 0; j < 3; j++) arr[i * 3 + j] = lin ? Math.pow(c[j], 2.2) : c[j]; }
        geom.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
      }
    }
    function disposeBody() {
      if (!bodyG) return;
      bodyG.traverse(o => { if (o.geometry && o.isSkinnedMesh) o.geometry.dispose(); });
      outlines.forEach(m => m.dispose()); outlines = [];
      skinMeshes.forEach(m => { m.geometry.dispose(); root.remove(m); }); skinMeshes = [];
      root.remove(bodyG); bodyG = null;
    }
    // 합치기: lite=true → NPC 초경량(정점 색, 공용 재질 1개, 그리기 1번)
    //         lite=false → 멀티용 저폴리(재질별로 묶어 그리기 수 = 재질 수, 텍스처 유지)
    function buildLite(tex) {
      const lite = !tex, lin = linear(), defs = matDefs(D.colors), TC = texConfig(D), fc = faceColor(D.colors);
      const hex = (h) => { h = String(h || '#888').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(v => lin ? Math.pow(v, 2.2) : v); };
      const SKIP = new Set(lite ? ['cornea', 'lens', 'nail', 'nailBed', 'lash'] : []); const shod = D.outfit && D.outfit.shoes && D.outfit.shoes !== 'none';
      const hc = hex(D.colors.hair || defs.hair.color).map(x => x * 0.8); // 머리 가닥은 투명 텍스처 없이 머리색 띠로
      if (lite) for (const k in TC) if (TC[k] && TC[k].alpha && k !== 'hairCard') SKIP.add(k);
      const list = [], byName = {};
      function conv(n) {
        const g = new THREE.Bone(); g.name = n.name; g.position.set(n.p[0], n.p[1], n.p[2]); g.rotation.set(n.r[0], n.r[1], n.r[2]); if (n.s) g.scale.setScalar(n.s);
        n.three = g; g.userData.bi = list.length; list.push(g); if (!(n.name in byName)) byName[n.name] = g;
        for (const c of n.children) g.add(conv(c));
        return g;
      }
      bodyG = conv(D.root); root.add(bodyG); root.updateMatrixWorld(true);
      const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
      const BK = {}; const bucket = (k) => BK[k] || (BK[k] = { P: [], N: [], C: [], U: [], SI: [], SW: [], I: [], nv: 0 });
      const v = new THREE.Vector3(), gam = (x) => lin ? Math.pow(x, 2.2) : x, WHITE = [1, 1, 1];
      function push(key, g, b, col, wt, ia, ib, wB, sink) {
        const K = bucket(lite ? 'all' : key);
        const M = new THREE.Matrix4().multiplyMatrices(invRoot, g.matrixWorld), NM = new THREE.Matrix3().getNormalMatrix(M), nv = b.pos.length / 3, hasUV = b.uv && b.uv.length === nv * 2;
        for (let i = 0; i < nv; i++) {
          v.set(b.pos[i * 3] + b.nrm[i * 3] * sink, b.pos[i * 3 + 1] + b.nrm[i * 3 + 1] * sink, b.pos[i * 3 + 2] + b.nrm[i * 3 + 2] * sink).applyMatrix4(M); K.P.push(v.x, v.y, v.z);
          v.set(b.nrm[i * 3], b.nrm[i * 3 + 1], b.nrm[i * 3 + 2]).applyMatrix3(NM).normalize(); K.N.push(v.x, v.y, v.z);
          if (wt) { const c = fc(wt.slice(i * 6, i * 6 + 6)); K.C.push(gam(c[0]), gam(c[1]), gam(c[2])); } else K.C.push(col[0], col[1], col[2]);
          if (hasUV) K.U.push(b.uv[i * 2], b.uv[i * 2 + 1]); else K.U.push(0, 0);
          const w = wB ? wB[i] : 0; K.SI.push(ia, ib, 0, 0); K.SW.push(1 - w, w, 0, 0);
        }
        for (let i = 0; i < b.idx.length; i++) K.I.push(b.idx[i] + K.nv);
        K.nv += nv;
      }
      (function walk(n) {
        const g = n.three;
        for (const k in n.parts) { const b = n.parts[k]; if (!b.idx.length || SKIP.has(k) || (lite && shod && k === 'skin' && /^foot[LR]$/.test(n.name))) continue; push(k, g, b, !lite ? WHITE : k === 'hairCard' ? hc : hex((defs[k] || defs.skin).color), b.wt, g.userData.bi, g.userData.bi, null, 0); }
        for (const b of n.skin || []) { if (SKIP.has(b.mat)) continue; const ga = byName[b.a], gb = byName[b.b]; if (!ga || !gb) continue; push(b.mat, g, b, !lite ? WHITE : hex((defs[b.mat] || defs.skin).color), null, ga.userData.bi, gb.userData.bi, b.wB, lite && b.mat === 'skin' ? -0.004 : 0); }
        n.children.forEach(walk);
      })(D.root);
      // 버킷을 하나의 지오메트리로 (재질별 group)
      const keys = Object.keys(BK), A = { P: [], N: [], C: [], U: [], SI: [], SW: [], I: [] }, groups = [], matList = [];
      let base = 0;
      for (const k of keys) {
        const K = BK[k], start = A.I.length;
        for (const f of ['P', 'N', 'C', 'U', 'SI', 'SW']) { const src = K[f], dst = A[f]; for (let i = 0; i < src.length; i++) dst.push(src[i]); }
        for (let i = 0; i < K.I.length; i++) A.I.push(K.I[i] + base);
        base += K.nv; groups.push([start, K.I.length, matList.length]); matList.push(k);
      }
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(A.P, 3));
      geom.setAttribute('normal', new THREE.Float32BufferAttribute(A.N, 3));
      geom.setAttribute('color', new THREE.Float32BufferAttribute(A.C, 3));
      if (!lite) geom.setAttribute('uv', new THREE.Float32BufferAttribute(A.U, 2));
      geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(A.SI, 4));
      geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(A.SW, 4));
      geom.setIndex(A.I);
      let mat;
      if (lite) {
        mat = LITE_MAT.get(THREE);
        if (!mat) { mat = new (THREE.MeshLambertMaterial || THREE.MeshStandardMaterial)({ vertexColors: true, side: THREE.DoubleSide }); mat.dispose = () => {}; LITE_MAT.set(THREE, mat); }
      } else {
        if (geom.addGroup) for (const [st, cnt, mi] of groups) geom.addGroup(st, cnt, mi);
        // 투명 재질은 맨 뒤에 그리도록 순서는 three가 정함; 재질 배열은 버킷 순서
        mat = matList.map(k => mats[k] || mats.skin);
      }
      const sm = new THREE.SkinnedMesh(geom, mat); sm.name = lite ? 'npcBody' : 'body'; sm.castShadow = true; sm.receiveShadow = !lite;
      root.add(sm); sm.updateMatrixWorld(true); sm.bind(new THREE.Skeleton(list)); skinMeshes.push(sm);
    }
    function rebuild() {
      const key = JSON.stringify([opts.gender, opts.age, opts.style, opts.quality, opts.hair, opts.body, opts.face, opts.outfit]);
      let Dc = BUILD_CACHE.get(key);
      if (!Dc) { Dc = build(Object.assign({}, opts, { colors: {} })); BUILD_CACHE.set(key, Dc); if (BUILD_CACHE.size > 48) BUILD_CACHE.delete(BUILD_CACHE.keys().next().value); }
      D = Object.assign({}, Dc, { colors: Object.assign({}, Dc.colors, userColors) });
      const LITE = opts.quality === 'npc', MERGE = opts.quality === 'low' && opts.merge !== false;
      disposeBody(); faceGeoms = []; if (!LITE) makeMats(); else for (const k in mats) delete mats[k];
      if (LITE || MERGE) buildLite(MERGE); else {
      const anime = D.style === 'anime';
      const oMat = anime ? outlineMat() : null;
      if (anime) outlines.push(oMat);
      const skinQ = [], JOINT = new Set();
      (function scan(n) { (n.skin || []).forEach(b => { JOINT.add(b.a); JOINT.add(b.b); }); n.children.forEach(scan); })(D.root);
      function conv(n) {
        const g = JOINT.has(n.name) && THREE.Bone ? new THREE.Bone() : new THREE.Group(); g.name = n.name;
        g.position.set(n.p[0], n.p[1], n.p[2]); g.rotation.set(n.r[0], n.r[1], n.r[2]);
        if (n.s) g.scale.setScalar(n.s);
        for (const k in n.parts) {
          const b = n.parts[k]; if (!b.idx.length) continue;
          const geom = b.wt ? geomFrom(b.pos, b.nrm, b.uv, b.idx) : (b.__g && b.__g.T === THREE ? b.__g.geom : (b.__g = { T: THREE, geom: geomFrom(b.pos, b.nrm, b.uv, b.idx) }).geom);
          if (b.wt) faceGeoms.push({ geom, wt: b.wt });
          const mesh = new THREE.Mesh(geom, mats[k] || mats.skin); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = n.name + ':' + k;
          g.add(mesh);
          if (anime && OUTLINE.includes(k)) { const ol = new THREE.Mesh(geomFrom(b.pos, b.nrm, null, b.idx, k === 'face' ? 0.0011 : 0.0017), oMat); ol.name = mesh.name + ':outline'; g.add(ol); }
        }
        (n.skin || []).forEach(b => skinQ.push({ g, b }));
        n.three = g;
        for (const c of n.children) g.add(conv(c));
        return g;
      }
      bodyG = conv(D.root); root.add(bodyG);
      // 스키닝: 관절에서 부드럽게 휘는 몸/옷 (뼈대 = 위에서 만든 Bone)
      if (skinQ.length) {
        root.updateMatrixWorld(true);
        const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
        const findNode = (nm) => { let hit = null; bodyG.traverse(o => { if (!hit && o.name === nm && JOINT.has(nm)) hit = o; }); return hit; };
        const jointNames = Array.from(JOINT), jointObjs = jointNames.map(findNode);
        const skeleton = new THREE.Skeleton(jointObjs);
        for (const { g, b } of skinQ) {
          const M = new THREE.Matrix4().multiplyMatrices(invRoot, g.matrixWorld), NM = new THREE.Matrix3().getNormalMatrix(M);
          const nv = b.pos.length / 3, P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), SI = new Uint16Array(nv * 4), SW = new Float32Array(nv * 4);
          const v = new THREE.Vector3(), ia = jointNames.indexOf(b.a), ib = jointNames.indexOf(b.b);
          for (let i = 0; i < nv; i++) {
            v.set(b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]).applyMatrix4(M); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
            v.set(b.nrm[i * 3], b.nrm[i * 3 + 1], b.nrm[i * 3 + 2]).applyMatrix3(NM).normalize(); N[i * 3] = v.x; N[i * 3 + 1] = v.y; N[i * 3 + 2] = v.z;
            SI[i * 4] = ia; SI[i * 4 + 1] = ib; SW[i * 4] = 1 - b.wB[i]; SW[i * 4 + 1] = b.wB[i];
          }
          const mk2 = (inflate, mat) => {
            const geom = geomFrom(P, N, b.uv, b.idx, inflate);
            geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
            geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
            const sm = new THREE.SkinnedMesh(geom, mat); sm.name = g.name + ':' + b.mat + ':skinned'; sm.frustumCulled = false; sm.castShadow = sm.receiveShadow = !inflate;
            root.add(sm); sm.updateMatrixWorld(true); sm.bind(skeleton); skinMeshes.push(sm);
            g.userData.skinned = (g.userData.skinned || []).concat(sm); // 옷 그룹 숨기면 같이 숨김
            return sm;
          };
          mk2(0, mats[b.mat] || mats.skin);
          if (anime && OUTLINE.includes(b.mat)) mk2(0.0017, oMat);
        }
      }
      }
      paintFace();
      for (const k in bones) delete bones[k];
      const T = (n) => n && n.three;
      for (const k in D.bones) { const v = D.bones[k]; bones[k] = Array.isArray(v) ? v.map(x => Array.isArray(x) ? x.map(T) : T(x)) : T(v); }
      lids = []; bodyG.traverse(o => { if (/^lid[UD][LR]$/.test(o.name)) { lids.push(o); o.userData.base = o.rotation.x; } });
      for (const k in base) delete base[k];
      for (const k in bones) if (bones[k] && bones[k].isObject3D) base[k] = { r: bones[k].rotation.clone(), p: bones[k].position.clone() };
      if (D.stoop) for (const k in D.stoop) if (base[k]) { base[k].r.x += D.stoop[k]; bones[k].rotation.x = base[k].r.x; }
      api.info = Object.assign({ gender: D.gender, style: D.style, age: D.age }, D.stats);
      api.height = D.stats.heightCm / 100; api.gender = D.gender;
      update(0, sp);
      return api;
    }
    const merge = (key, o) => { opts[key] = Object.assign({}, opts[key] || {}, o || {}); return rebuild(); };
    function setOutfit(o) {
      const prev = Object.assign({}, opts.outfit || {});
      for (const slot of ['top', 'bottom', 'shoes', 'hat']) if (o && o[slot] !== undefined && o[slot] !== prev[slot]) { // 새 옷이면 기본 색으로
        const tbl = { top: GARMENT_COLORS, bottom: BOTTOM_COLORS, shoes: SHOE_COLORS, hat: HAT_COLORS }[slot][o[slot]] || {};
        for (const c in tbl) delete userColors[c];
      }
      return merge('outfit', o);
    }
    function setColor(part, hex) {
      userColors[part] = hex; D.colors[part] = hex;
      if (opts.quality === 'npc') { rebuild(); return; }
      if (opts.quality === 'low' && opts.merge !== false && (part === 'skin' || part === 'lip' || part === 'eyeshadow')) { rebuild(); return; } // 합친 얼굴 색은 다시 만들기
      const nd = matDefs(D.colors);
      const grp = { skin: ['skin', 'skinDark', 'nail', 'lidRim', 'browBase'], hair: ['hair', 'hairHi', 'hairDeep', 'hairCard', 'brow', 'browBase'], iris: ['iris', 'limbus', 'iris2'], top: ['top', 'topTrim'], bottom: ['bottom', 'bottomTrim', 'stitch2'], outer: ['outer', 'outerTrim'], shoe: ['shoe'], hat: ['hat'] }[part] || [part];
      if (part === 'top') { delete userColors.topTrim; D.colors.topTrim = shade(hex, 0.86); nd.topTrim.color = D.colors.topTrim; }
      if (part === 'bottom') { delete userColors.bottomTrim; D.colors.bottomTrim = shade(hex, 0.88); nd.bottomTrim.color = D.colors.bottomTrim; }
      if (part === 'outer') { D.colors.outerTrim = shade(hex, 0.86); nd.outerTrim.color = D.colors.outerTrim; }
      grp.forEach(k => { if (mats[k] && nd[k]) { mats[k].color.set(nd[k].color); if (D.style === 'anime' && TOON_SKIN.includes(k) && mats[k].emissive) mats[k].emissive.set(nd[k].color); } });
      if (part === 'skin' || part === 'lip' || part === 'eyeshadow') { paintFace(); if (D.style === 'anime' && mats.face) mats.face.emissive.set(hex); }
    }
    // 손가락 자연스럽게 굽히기
    function curl(amount, side) {
      for (const s of side ? [side] : ['L', 'R']) {
        const sg = s === 'L' ? 1 : -1;
        (bones['fingers' + s] || []).forEach((f, i) => f.forEach((j, k) => { if (j) j.rotation.z = -sg * (0.2 + i * 0.05 + amount * 1.3) * (k === 0 ? 0.7 : 1); }));
      }
    }
    let ph = 0, t = 0, blinkT = 2 + Math.random() * 3, blink = 0, sp = 0;
    function update(dt, speed) {
      if (!base.hips) return;
      dt = Math.min(dt === undefined ? 0.016 : dt, 0.05); t += dt;
      const target = speed || 0; sp += (target - sp) * Math.min(1, dt * 6);
      const run = clamp(sp - 1, 0, 1), walk = clamp(sp, 0, 1);
      const freq = lerp(1.7, 2.6, run);
      ph += dt * freq * TAU * (walk > 0.01 ? 1 : 0) * lerp(0.7, 1, walk);
      const s = Math.sin(ph), c = Math.cos(ph);
      const A = lerp(0.45, 0.8, run) * walk;
      const R = (k) => base[k].r;
      bones.thighL.rotation.x = R('thighL').x - s * A;
      bones.thighR.rotation.x = R('thighR').x + s * A;
      bones.shinL.rotation.x = R('shinL').x + walk * (0.15 + lerp(0.55, 1.1, run) * Math.max(0, Math.sin(ph + 1.9)));
      bones.shinR.rotation.x = R('shinR').x + walk * (0.15 + lerp(0.55, 1.1, run) * Math.max(0, Math.sin(ph + 1.9 + PI)));
      bones.footL.rotation.x = R('footL').x + walk * 0.25 * Math.sin(ph - 0.6);
      bones.footR.rotation.x = R('footR').x + walk * 0.25 * Math.sin(ph - 0.6 + PI);
      const breath = Math.sin(t * 1.6);
      bones.hips.position.y = base.hips.p.y + walk * lerp(0.012, 0.03, run) * Math.abs(c) - walk * 0.015 + breath * 0.001 * (1 - walk);
      bones.hips.rotation.y = R('hips').y + s * 0.09 * walk;
      bones.hips.rotation.z = R('hips').z + c * 0.03 * walk;
      bones.spine.rotation.y = R('spine').y - s * 0.12 * walk;
      bones.spine.rotation.x = R('spine').x + run * 0.2 + breath * 0.012 * (1 - walk);
      bones.spine.rotation.z = R('spine').z - c * 0.02 * walk + (1 - walk) * Math.sin(t * 0.5) * 0.01;
      bones.neck.rotation.x = R('neck').x - run * 0.12;
      bones.head.rotation.y = R('head').y + (1 - walk) * Math.sin(t * 0.37) * 0.12;
      bones.head.rotation.x = R('head').x + (1 - walk) * Math.sin(t * 0.23) * 0.04;
      const AA = lerp(0.35, 0.8, run) * walk;
      bones.upperArmL.rotation.x = R('upperArmL').x + s * AA + (1 - walk) * breath * 0.015;
      bones.upperArmR.rotation.x = R('upperArmR').x - s * AA - (1 - walk) * breath * 0.015;
      bones.foreArmL.rotation.x = R('foreArmL').x - walk * (0.2 + run * 1.0) - Math.max(0, s) * 0.3 * walk;
      bones.foreArmR.rotation.x = R('foreArmR').x - walk * (0.2 + run * 1.0) - Math.max(0, -s) * 0.3 * walk;
      curl(0.15 + run * 0.6);
      blinkT -= dt; if (blinkT < 0) { blink = 0.16; blinkT = 2.5 + Math.random() * 4; }
      if (blink > 0) blink -= dt;
      const bk = blink > 0 ? Math.sin((1 - blink / 0.16) * PI) : 0;
      lids.forEach(l => { const up = /U/.test(l.name); l.rotation.x = l.userData.base + (up ? 0.74 : -0.1) * bk; });
    }
    function blinkOnly(dt) {
      blinkT -= dt; if (blinkT < 0) { blink_ = 0.16; blinkT = 2.5 + Math.random() * 4; }
      if (blink_ > 0) blink_ -= dt;
      const bk = blink_ > 0 ? Math.sin((1 - blink_ / 0.16) * PI) : 0;
      lids.forEach(l => { const up = /U/.test(l.name); l.rotation.x = l.userData.base + (up ? 0.74 : -0.1) * bk; });
    }
    let blink_ = 0;
    const api = {
      root, bones, materials: mats, update, blink: blinkOnly, setColor, curl, rebuild,
      setAge: (a) => { opts.age = a; opts.hair = undefined; return rebuild(); },
      randomize: (theme, seed) => { const ro = randomOutfit(opts.gender === 'female' ? 'female' : 'male', theme, seed, opts.age); opts.outfit = ro.outfit; for (const k in userColors) delete userColors[k]; Object.assign(userColors, ro.colors); rebuild(); return ro; },
      setOutfit, setBody: (o) => merge('body', o), setFace: (o) => merge('face', o),
      setStyle: (st) => { opts.style = st; return rebuild(); }, setHair: (h) => { opts.hair = h; return rebuild(); },
      setGender: (g) => { opts.gender = g; opts.hair = undefined; return rebuild(); }, setQuality: (q) => { opts.quality = q; return rebuild(); },
      getOptions: () => JSON.parse(JSON.stringify(Object.assign({}, opts, { colors: userColors }))),
    };
    rebuild();
    return api;
  }

  // 서불리 시티용 단축 함수
  function createNPC(THREE, seed, o) { const p = randomPerson(seed, o); const ch = create(THREE, p); ch.person = p; return ch; }
  const API = { createNPC, build, create, matDefs, faceColor, makeTextures, texConfig, randomOutfit, randomPerson, countCombos, THEMES, CLOTH_PALETTE, BODY, BODY_KEYS, BODY_PRESETS, CATALOG, FACE_SHAPES, DEFAULT_COLORS, DOUBLE, OUTLINE, version: '10.0' };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.SeobulyChar = API;
})(typeof window !== 'undefined' ? window : globalThis);


// ================= 서불리 시티 연결: 기존 Character 를 새 실사 캐릭터로 교체 =================
// - 게임의 뼈대 이름(P.hips, P.shL, P.knL …)을 새 캐릭터 뼈에 그대로 연결 → 걷기/펀치/춤/운전/무기 들기 등 기존 애니메이션 전부 그대로 동작
// - 내 캐릭터·로비 미리보기 = 고품질, NPC·다른 플레이어 = 저폴리(멀티용)
// - 문제가 생기면 SC_ON = false 로 바꾸면 예전 캐릭터로 돌아감
const SC_ON = true;
const SC_SENIOR_NPC = 0.15;   // 길거리 NPC 중 노인 비율
const SC_CHILD_NPC = 0;       // 길거리 NPC 중 어린이 비율 (전투가 있는 게임이라 기본 0. 어린이는 외형 꾸미기의 '나이'로 선택)
const SC = SeobulyChar;
// --- 외형 메뉴에 새 옷/나이/무늬 추가 (로비·옷가게 메뉴에 자동으로 나타남) ---
OPT.top.push(['mtm', '맨투맨'], ['turtle', '터틀넥'], ['polo', '카라티'], ['blouse', '블라우스'], ['crop', '크롭티'], ['cardigan', '가디건'], ['denim', '청자켓'], ['padding', '패딩'], ['knitvest', '니트조끼+셔츠']);
OPT.bottom.push(['bootcut', '부츠컷'], ['joggers', '조거팬츠'], ['bermuda', '버뮤다'], ['sweatshorts', '트레이닝 반바지'], ['hotpants', '숏팬츠'], ['mini', '미니스커트'], ['pleats', '플리츠'], ['tennis', '테니스스커트'], ['pencil', 'H라인'], ['midi', '미디스커트']);
OPT.hat.push(['bucket', '버킷햇'], ['beret', '베레모']);
const SC_AGE = [['adult', '성인'], ['child', '어린이'], ['senior', '노인']];
const SC_PAT = SC.CATALOG.pattern;
const SC_SHOE = [['sneakers', '운동화'], ['dress', '구두'], ['loafers', '로퍼'], ['boots', '워커'], ['chelsea', '첼시부츠'], ['flats', '플랫슈즈'], ['slides', '슬리퍼']];
const SC_CHILD_BLOCK = ['crop', 'tank', 'hotpants', 'mini', 'leggings'];
{ // 외형 메뉴 끝에 나이 · 무늬 · 신발 모양 추가
  const _bc = buildCustomizer;
  buildCustomizer = function (el, o, onChange) {
    _bc(el, o, onChange);
    if (!SC_ON) return;
    for (const [k, label, opts] of [['age', '나이', SC_AGE], ['topPattern', '상의 무늬', SC_PAT], ['bottomPattern', '하의 무늬', SC_PAT], ['shoeType', '신발 모양', SC_SHOE]]) {
      const f = document.createElement('div'); f.className = 'f'; f.innerHTML = `<label>${label}</label>`;
      const inp = document.createElement('select'); for (const [v, n] of opts) { const op = document.createElement('option'); op.value = v; op.textContent = n; inp.appendChild(op); }
      inp.value = o[k] || opts[0][0]; inp.oninput = inp.onchange = () => { o[k] = inp.value; onChange(o); };
      f.appendChild(inp); el.appendChild(f);
    }
  };
}
// --- 길거리 NPC 옷을 스타일 코디로 다양하게 (같은 시드 → 모든 플레이어 화면에서 같은 옷) ---
{
  const _ro = randomOutfit;
  randomOutfit = function (r = Math.random, kind = 'civ') {
    const o = _ro(r, kind);
    if (!SC_ON || kind !== 'civ') return o;
    const q = r(), seed = Math.floor(r() * 1e9);
    o.age = q < SC_CHILD_NPC ? 'child' : q < SC_CHILD_NPC + SC_SENIOR_NPC ? 'senior' : 'adult';
    if (o.age === 'senior') { o.hairColor = ['#a9a6a2', '#bdb8b2', '#8b8580', '#d6d2cc'][seed % 4]; if (o.body === 'f' && ['long', 'wavy', 'twin'].includes(o.hair)) o.hair = 'bob'; }
    if (r() < 0.75) { // 75%는 코디 생성기 옷
      const ro = SC.randomOutfit(o.body === 'f' ? 'female' : 'male', undefined, seed, o.age);
      o.top = ro.outfit.top === 'tee' ? 'tshirt' : ro.outfit.top === 'longtee' ? 'long' : ro.outfit.top === 'labcoat' ? 'doctor' : ro.outfit.top === 'vest' ? 'knitvest' : ro.outfit.top;
      o.bottom = ro.outfit.bottom === 'long' ? 'longskirt' : ro.outfit.bottom === 'none' ? 'jeans' : ro.outfit.bottom;
      o.topPattern = ro.outfit.topPattern; o.bottomPattern = ro.outfit.bottomPattern; o.shoeType = ro.outfit.shoes;
      o.topColor = ro.colors.outer || ro.colors.top; o.bottomColor = ro.colors.bottom; o.shoes = ro.colors.shoe || o.shoes;
      if (ro.outfit.hat !== 'none') { o.hat = ro.outfit.hat; o.hatColor = ro.colors.hat || o.hatColor; }
    }
    return o;
  };
}
// --- 게임 외형(o) → 새 캐릭터 설정 ---
function scOptions(o, hq) {
  const f = o.body === 'f', g = f ? 'female' : 'male', age = o.age === 'child' || o.age === 'senior' ? o.age : 'adult';
  const bd = bodyOf(o), bmi = bd.w / (bd.h / 100) ** 2, q4 = (v) => Math.round(v * 4) / 4;
  const pre = { slim: SC.BODY_PRESETS.slim, muscle: SC.BODY_PRESETS.athletic, chubby: { muscle: -0.2, waist: 0.4, hips: 0.2 } }[bd.b] || {};
  const body = Object.assign({}, pre); body.weight = q4(clamp((pre.weight || 0) + (bmi - (f ? 20.5 : 22)) / 6.5, -1, 1));
  const TOP = { tshirt: 'tee', stripe: 'tee', long: 'longtee', doctor: 'labcoat', vest: 'vest', knitvest: 'vest' }, BOT = { longskirt: 'long' }, HAT = { fedora: 'beret', helmet: 'cap', bandana: 'beanie' };
  const HAIR_M = { short: 'short', side: 'mid', buzz: 'buzz', undercut: 'short', slick: 'short', spiky: 'mid', curly: 'mid', afro: 'mid', mohawk: 'buzz', bald: 'buzz', long: 'mid', wavy: 'mid', bob: 'mid', ponytail: 'short', twin: 'short', bun: 'short' };
  const HAIR_F = { long: 'long', wavy: 'long', ponytail: 'ponytail', twin: 'ponytail', bun: 'ponytail', bob: 'bob', curly: 'bob', short: 'bob', side: 'bangs', undercut: 'bob', slick: 'ponytail', spiky: 'bob', afro: 'bob', buzz: 'bob', mohawk: 'bob', bald: 'bob' };
  let top = TOP[o.top] || o.top || 'tee', bottom = BOT[o.bottom] || o.bottom || 'jeans';
  if (top === 'dress' && !f) top = 'tee';
  if (age === 'child') { if (SC_CHILD_BLOCK.includes(top)) top = 'tee'; if (SC_CHILD_BLOCK.includes(bottom)) bottom = f ? 'skirt' : 'shorts'; }
  const outer = ['labcoat', 'suit', 'jacket', 'cardigan', 'denim', 'coat', 'padding'].includes(top);
  const colors = { skin: o.skin, hair: o.hairColor, iris: o.eyeColor, bottom: o.bottomColor, shoe: o.shoes, hat: o.hatColor };
  if (outer) colors.outer = o.topColor; else colors.top = o.topColor;
  if (top === 'labcoat') colors.outer = '#f5f7f9';
  for (const k in colors) if (!colors[k]) delete colors[k];
  const acc = o.acc || 'none';
  return {
    gender: g, age, quality: hq || 'npc', hair: (f ? HAIR_F : HAIR_M)[o.hair] || undefined, body,
    face: { shape: o.face || 'oval', eyes: { big: 0.5, narrow: -0.4, round: 0.3, sharp: 0.1 }[o.eyes] || 0, nose: { small: -0.5, big: 0.5, sharp: 0.3 }[o.nose] || 0, lips: 0 },
    outfit: { top, bottom, shoes: o.shoeType || (o.top === 'suit' ? 'dress' : 'sneakers'), hat: HAT[o.hat] || o.hat || 'none', glasses: o.glasses === 'sunglasses' ? 'sun' : o.glasses || 'none', watch: acc === 'watch', necklace: acc === 'necklace', earrings: acc === 'earrings', topPattern: o.top === 'stripe' ? 'stripe' : o.topPattern || 'none', bottomPattern: o.bottomPattern || 'none' },
    colors,
  };
}
{
  const CP = Character.prototype, _set = CP.setOutfit, _upd = CP.update, _app = CP.applyBody, _wpn = CP.setWeapon;
  const scFree = (own) => { for (const m of own || []) { // GPU 메모리 해제 (NPC 옷 바뀔 때 쌓이지 않게) — 우리 캐릭터 메시만, 무기는 건드리지 않음
    if (m.isSkinnedMesh && m.geometry && m.geometry.dispose) m.geometry.dispose();
    const mt = m.material; if (mt && mt.dispose) { if (mt.map && mt.map.dispose) mt.map.dispose(); if (mt.normalMap && mt.normalMap.dispose) mt.normalMap.dispose(); mt.dispose(); }
  } };
  // 거리별 품질: 가까운 캐릭터 몇 명만 '멀티용 저폴리'(재질별로 묶음), 나머지는 초경량
  const SC_MAX_LOW = (typeof IS_TOUCH !== 'undefined' && IS_TOUCH) ? 5 : 8, SC_NEAR_NPC = 12, SC_NEAR_PLAYER = 35, SC_FAR = 1.5; // 멀어지면 (가까움 거리 × 1.5) 넘어서 내려감
  const SC_LOWSET = new Map(); // 캐릭터 → 마지막 업데이트 시각 (사라진 캐릭터는 2초 뒤 자리 반납)
  const SC_GAP = (typeof IS_TOUCH !== 'undefined' && IS_TOUCH) ? 160 : 60; // 캐릭터를 연달아 만들면 끊기므로 사이를 띄운다 (폰은 더 길게)
  let SC_LAST = -1e9; const scNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  CP._scOff = function () { // 예전 모델로 되돌리기
    if (!this._sc) return;
    this.body.remove(this._sc.root); scFree(this._scOwn);
    this._sc = null; this.P = this._origP; if (this._origP.hips.parent !== this.body) this.body.add(this._origP.hips);
    for (const k in this.weaponMeshes) { const m = this.weaponMeshes[k]; m.parent && m.parent.remove(m); } this.weaponMeshes = {}; const w = this.weapon; this.weapon = null; _wpn.call(this, w);
  };
  CP.dispose = function () { // 캐릭터를 완전히 버릴 때(다른 플레이어가 나감 등) 이 캐릭터 전용 GPU 메모리 해제
    this._scPend = null; SC_LOWSET.delete(this);
    if (this._sc) { this.body.remove(this._sc.root); scFree(this._scOwn); this._sc = null; this._scOwn = []; }
  };
  CP.setOutfit = function (o) {
    if (!this._origP) this._origP = this.P;
    if (!SC_ON || !o || o.mask) { this._scPend = null; this._scOff(); return _set.call(this, o); }
    if (!this._scQ && scNow() - SC_LAST < SC_GAP) { // 방금 다른 캐릭터를 만들었으면 잠깐 예전 모델 → 다음 프레임에 교체 (끊김 방지)
      this._scPend = Object.assign({}, o); if (!this._sc) return _set.call(this, o); this.outfit = Object.assign({}, o); return;
    }
    this._scPend = null; SC_LAST = scNow();
    try {
      this.outfit = Object.assign({}, o);
      if (this.meshes) for (const m of this.meshes) m.parent && m.parent.remove(m);
      if (this._origP.hips.parent) this._origP.hips.parent.remove(this._origP.hips);
      if (this._sc) { this.body.remove(this._sc.root); scFree(this._scOwn); }
      const ch = this._sc = SC.create(THREE, scOptions(o, this._scQ || this._scLod || 'npc'));
      this.body.add(ch.root); SC_LAST = scNow();
      this._scOwn = []; ch.root.traverse(m => { if (m.isMesh) this._scOwn.push(m); });
      const b = ch.bones;
      this.P = { hips: b.hips, spine: b.spine, neck: b.neck, head: b.head, shL: b.upperArmL, elL: b.foreArmL, handL: b.handL, shR: b.upperArmR, elR: b.foreArmR, handR: b.handR, hipL: b.thighL, knL: b.shinL, anL: b.footL, hipR: b.thighR, knR: b.shinR, anR: b.footR };
      this._scHipOff = b.hips.position.y - 0.95;
      this._scAge = ch.info.age;
      this._eyes = []; this._brows = []; this._mouth = []; this._lids = [];
      this.meshes = []; ch.root.traverse(m => { if (m.isMesh) this.meshes.push(m); });
      for (const k in this.weaponMeshes) { const m = this.weaponMeshes[k]; m.parent && m.parent.remove(m); } this.weaponMeshes = {}; const w = this.weapon; this.weapon = null; _wpn.call(this, w);
      this.setShadow(this.shadow !== false); this.applyBody();
    } catch (e) { console.warn('새 캐릭터 실패 → 예전 캐릭터 사용', e); this._scOff(); return _set.call(this, o); }
  };
  CP.applyBody = function () {
    if (!this._sc) return _app.call(this);
    const h = this._scAge === 'child' ? this._sc.height * 100 : bodyOf(this.outfit).h * (this._scAge === 'senior' ? 0.97 : 1);
    this.root.scale.setScalar(h / (this._sc.height * 100));
  };
  CP.update = function (dt, s) {
    _upd.call(this, dt, s);
    if (this._scPend && scNow() - SC_LAST >= SC_GAP) { this.setOutfit(this._scPend); return; }
    if (!this._sc) return;
    if (!this._scChecked) { // 로비 미리보기 = 고품질, 내 캐릭터 = 중간, 나머지(NPC·다른 플레이어) = 초경량 1덩어리
      this._scChecked = true;
      const me = typeof ME !== 'undefined' && ME.char === this, par = this.root.parent, preview = par && par.isScene && typeof scene !== 'undefined' && par !== scene;
      const q = preview ? 'high' : me ? 'low' : null;
      if (q && this._scQ !== q) { this._scQ = q; SC_LAST = -1e9; this.setOutfit(this.outfit); return; }
    }
    if (!this._scQ && (this._scLodT = (this._scLodT || 0) - dt) <= 0) { // 0.5초마다 거리 확인
      this._scLodT = 0.4 + Math.random() * 0.2;
      const now = scNow(); for (const [k, t] of SC_LOWSET) if (now - t > 2000) SC_LOWSET.delete(k);
      if (this._scPl === undefined) { this._scPl = false; try { if (typeof G !== 'undefined' && G.players) for (const rp of G.players.values()) if (rp.char === this) this._scPl = true; } catch (e) {} }
      let d = Infinity;
      if (typeof camera !== 'undefined' && camera && this.root.visible) { const v = this._scV || (this._scV = new THREE.Vector3()); this.root.getWorldPosition(v); d = v.distanceTo(camera.position); }
      const near = this._scPl ? SC_NEAR_PLAYER : SC_NEAR_NPC;
      let sw = 0;
      // 차 안의 운전자(작게 보임)·빠르게 운전하며 스쳐 가는 행인은 고급 모델로 바꾸지 않는다 (바꿀 때마다 수십 ms 걸려 끊김)
      const _drv = !this._scPl && this.root.parent && typeof scene !== 'undefined' && this.root.parent !== scene, _fast = typeof ME !== 'undefined' && ME.vehicle && Math.abs(ME.vehicle.speed || 0) > 6;
      if (this._scLod !== 'low' && d < near && SC_LOWSET.size < SC_MAX_LOW && !_drv && !_fast) { this._scLod = 'low'; SC_LOWSET.set(this, now); sw = 1; }
      else if (this._scLod === 'low' && d > near * SC_FAR) { this._scLod = 'npc'; SC_LOWSET.delete(this); sw = 1; }
      if (sw) { // 바꿔 끼울 때 지금 자세 그대로 옮겨서 한 프레임 튀는 것 방지
        const old = this.P, keep = {}; for (const k in old) keep[k] = [old[k].rotation.x, old[k].rotation.y, old[k].rotation.z, old[k].position.y];
        this.setOutfit(this.outfit);
        if (this.P !== old) for (const k in keep) if (this.P[k]) { const b = this.P[k], q = keep[k]; b.rotation.set(q[0], q[1], q[2]); if (k === 'hips') b.position.y = q[3]; }
      }
    }
    if (this._scLod === 'low') SC_LOWSET.set(this, scNow());
    const P = this.P; P.hips.position.y += this._scHipOff;
    if (this._scAge === 'senior') { P.spine.rotation.x += 0.1; P.neck.rotation.x = 0.14; P.head.rotation.x -= 0.16; }
    // 걷기 자세 바로잡기: 원래 코드는 같은 쪽 팔·다리가 같이 나가고, 뒤로 가는 다리의 무릎이 굽어서 뒷걸음처럼 보였다
    const st = s.state || 'normal', act = s.action && s.actionT < 1, spd = s.speed || 0;
    if (st === 'normal' && spd > 0.15 && s.grounded !== false && !act && !s.work) {
      let t = P.knL.rotation.x; P.knL.rotation.x = P.knR.rotation.x; P.knR.rotation.x = t;   // 앞으로 나가는 다리 무릎이 굽게
      const freeArms = !s.aiming && !s.guard && (!this.weapon || this.weapon === 'fist');
      if (freeArms) { t = P.shL.rotation.x; P.shL.rotation.x = P.shR.rotation.x; P.shR.rotation.x = t; } // 팔은 반대쪽 다리와 같이
    }
    // 발 땅에 붙이기: 더 낮은 발바닥이 정확히 땅(y=0)에 오도록 몸 높이 보정 (서 있기·걷기·뛰기·춤·작업)
    if ((st === 'normal' || st === 'dance') && s.grounded !== false && Math.abs(this.body.rotation.x) < 0.3 && !(act && s.action === 'pet')) {
      const v = this._scV || (this._scV = new THREE.Vector3()), bs = this._sc.bones.body.scale.x * (this._sc.bones.body.parent ? this._sc.bones.body.parent.scale.x : 1);
      let lo = Infinity;
      for (const ft of [this._sc.bones.footL, this._sc.bones.footR]) { ft.updateWorldMatrix(true, false); ft.getWorldPosition(v); this.root.worldToLocal(v); if (v.y < lo) lo = v.y; }
      const sole = 0.078 * bs; // 발목 → 신발 바닥
      if (isFinite(lo)) { const d = sole - lo; this._scLift = (this._scLift || 0) + (d - (this._scLift || 0)) * 0.5; P.hips.position.y += d / bs; }
    }
    if (this.detail !== false) this._sc.blink(dt);
  };
}
