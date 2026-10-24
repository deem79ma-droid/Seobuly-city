// @v 2026102405
// ================= 지하철 1호선: 걸어 다니는 지하 역 · 실제로 달리는 열차 =================
// 길의 지하철 입구 계단으로 내려가면 대합실 → 개찰구(교통카드 찍기) → 계단·에스컬레이터 → 승강장(스크린도어) → 열차.
// 열차(4량)는 모두 같은 게임 시각(G.time)으로 움직인다 → 같은 열차에 탄 사람끼리 보인다. 문이 열렸을 때 걸어서 타고 내린다.
// 지하 공간은 맵 밖 먼 곳(O)에 있고, 지하에 있을 때만 그린다 (땅 위에 있으면 지하 전체를 숨긴다).
// 선로에 들어가면 위험하고(열차에 치이면 크게 다침) 무단 침입으로 처벌, 개찰구를 뛰어넘으면 무임승차.
const METRO = {
  O: { x: 6000, y: 60, z: -5000 }, ST: [0, 320, 640], X0: -230, X1: 870, LINE: '1호선', COL: '#0052A4', COLh: 0x0052a4,
  H: 90, OFF_B: 45, DW: 24, A: 1.1, V: 17, CARS: 4, CL: 18.6, DOORS: [-6.2, 0, 6.2], ZC: 5.5, GATES: [-3, -1, 1, 3],
  under: false, built: false, reg: 'conc', st: 0, train: null, paid: false, trains: [], slots: [], _cool: 0, _said: {}, _trT: 0, _prev: null,
  names() { const L = (typeof MOVE !== 'undefined' && MOVE.subs) || []; return [0, 1, 2].map(i => (L[i] && L[i].n) || ['서불리역', '광장역', '지올르역'][i]); },
  clock() { return (G.time || 0) * 60; },
  // ---------- 시간표 ----------
  run(L) { const A = this.A, vp = Math.min(this.V, Math.sqrt(A * L)), ta = vp / A, da = vp * vp / (2 * A), tc = Math.max(0, (L - 2 * da) / vp); return { L, vp, ta, da, tc, T: 2 * ta + tc }; },
  runD(r, t) { const A = this.A; if (t <= 0) return [0, 0]; if (t < r.ta) return [0.5 * A * t * t, A * t]; if (t < r.ta + r.tc) return [r.da + r.vp * (t - r.ta), r.vp]; if (t < r.T) { const u = r.T - t; return [r.L - 0.5 * A * u * u, A * u]; } return [r.L, 0]; },
  plan(dir) {
    const S = dir > 0 ? this.ST : this.ST.slice().reverse(), a = dir > 0 ? this.X0 : this.X1, b = dir > 0 ? this.X1 : this.X0, P = [];
    let t = 0, x = a; const pts = [...S, b];
    for (let i = 0; i < pts.length; i++) { const L = Math.abs(pts[i] - x), r = this.run(L); P.push({ k: 'r', t0: t, d: r.T, x0: x, x1: pts[i], r }); t += r.T; x = pts[i]; if (i < S.length) { P.push({ k: 'w', t0: t, d: this.DW, x, si: this.ST.indexOf(x) }); t += this.DW; } }
    return { P, T: t };
  },
  stateAt(dir, tau) {
    const pl = dir > 0 ? this.pA : this.pB; let s = pl.P[pl.P.length - 1]; for (const q of pl.P) if (tau >= q.t0 && tau < q.t0 + q.d) { s = q; break; }
    if (s.k === 'w') { const u = tau - s.t0, D = this.DW; const door = u < 2 ? 0 : u < 3.2 ? (u - 2) / 1.2 : u < D - 5 ? 1 : u < D - 3.8 ? 1 - (u - (D - 5)) / 1.2 : 0; return { x: s.x, v: 0, dock: s.si, door, left: s.t0 + s.d - tau, u }; }
    const [d, v] = this.runD(s.r, tau - s.t0), sg = Math.sign(s.x1 - s.x0) || dir; const nx = pl.P[pl.P.indexOf(s) + 1]; return { x: s.x0 + sg * d, v, dock: -1, door: 0, left: s.t0 + s.d - tau, next: this.ST.indexOf(s.x1), arr: s.t0 + s.d - tau, nextW: nx };
  },
  // 지금 달리는 열차들 (선로 A: 서→동 / 선로 B: 동→서)
  active() {
    const out = [], c = this.clock(), DAY = 1440;
    for (const dir of [1, -1]) { const pl = dir > 0 ? this.pA : this.pB, off = dir > 0 ? 0 : this.OFF_B; for (let j = 0; j < DAY / this.H; j++) { const tau = ((c - j * this.H - off) % DAY + DAY) % DAY; if (tau < pl.T) out.push(Object.assign({ id: (dir > 0 ? 'A' : 'B') + j, dir, tau, z: dir > 0 ? this.ZC : -this.ZC }, this.stateAt(dir, tau))); } }
    return out;
  },
  // 다음 열차 (승강장 안내판)
  eta(si, dir) {
    const c = this.clock(), DAY = 1440, pl = dir > 0 ? this.pA : this.pB, off = dir > 0 ? 0 : this.OFF_B; const w = pl.P.find(q => q.k === 'w' && q.si === si); if (!w) return [];
    const L = []; for (let j = 0; j < DAY / this.H; j++) { let d = ((j * this.H + off + w.t0 - c) % DAY + DAY) % DAY; if (d > DAY - this.DW) d -= DAY; L.push(d); } return L.filter(d => d > -this.DW).sort((a, b) => a - b).slice(0, 2);
  },
  // ---------- 모양 ----------
  shade(mb, glow) { const n = mb.n, c = mb.c; for (let i = 0; i < c.length; i += 3) { const ny = n[i + 1], k = glow ? 1 : 0.6 + 0.32 * Math.max(0, ny) + 0.1 * Math.abs(n[i]) - 0.12 * Math.max(0, -ny); c[i] *= k; c[i + 1] *= k; c[i + 2] *= k; } return mb; },
  mat() { if (!this._m) { this._m = new THREE.MeshBasicMaterial({ fog: false, vertexColors: true }); this._mg = new THREE.MeshBasicMaterial({ fog: false, vertexColors: true, toneMapped: false }); this._glass = new THREE.MeshBasicMaterial({ fog: false, color: 0x9fd4e8, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }); } return this._m; },
  sign(w, h, px, draw) { const cw = Math.round(px * w / h), c = document.createElement('canvas'); c.width = cw; c.height = px; const x = c.getContext('2d'); draw(x, cw, px); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ fog: false, map: t, toneMapped: false })); m.userData.draw = draw; m.userData.cv = c; return m; },
  redraw(m, draw) { const c = m.userData.cv, x = c.getContext('2d'); (draw || m.userData.draw)(x, c.width, c.height); m.material.map.needsUpdate = true; },
  build() {
    if (this.built) return; this.built = true; this.mat(); const O = this.O, g = new THREE.Group(); g.visible = false; this.g = g; scene.add(g);
    this.pA = this.plan(1); this.pB = this.plan(-1);
    const mb = new MB(), gl = new MB(), N = this.names(), lc = C(this.COLh);
    const B = (x, y, z, w, h, d, c, m = mb) => m.box(O.x + x, O.y + y, O.z + z, w, h, d, typeof c === 'number' ? C(c) : c);
    // 선로 전체: 침목 · 레일 · 터널 벽 · 천장 · 터널 불빛 · 케이블
    for (const zc of [this.ZC, -this.ZC]) {
      const L = this.X1 - this.X0, cx = (this.X0 + this.X1) / 2;
      B(cx, -1.4, zc, L, 0.3, 4.0, 0x3a3836); for (let x = this.X0; x < this.X1; x += 0.75) B(x, -1.1, zc, 0.24, 0.12, 2.5, 0x4a4038);
      for (const s of [-1, 1]) { B(cx, -0.98, zc + s * 0.72, L, 0.14, 0.08, 0x8e9298); B(cx, -0.86, zc + s * 0.72, L, 0.02, 0.06, 0xc8ccd2); }
      const sg = Math.sign(zc); B(cx, -1.4, sg * 8.75, L, 6.2, 0.5, 0x5a5c60); B(cx, 0.6, sg * 8.45, L, 0.12, 0.1, 0x202226); B(cx, 0.8, sg * 8.45, L, 0.08, 0.08, 0x2a2a2e);
      for (let x = this.X0; x < this.X1; x += 16) { if (this.ST.some(s => Math.abs(x - s) < 50)) continue; B(x, 2.6, sg * 8.4, 0.6, 0.18, 0.1, 0xffe2a8, gl); }
    }
    // 역 사이 터널: 가운데 벽 · 낮은 천장
    const segs = [[this.X0, this.ST[0] - 46], [this.ST[0] + 46, this.ST[1] - 46], [this.ST[1] + 46, this.ST[2] - 46], [this.ST[2] + 46, this.X1]];
    for (const [a, b] of segs) { const L = b - a, cx = (a + b) / 2; B(cx, -1.4, 0, L, 6.0, 7.0, 0x55575b); B(cx, 4.6, 0, L, 0.4, 18, 0x46484c); }
    for (const zc of [this.ZC, -this.ZC]) for (const x of [this.X0, this.X1]) B(x, -1.4, zc, 0.6, 6.2, 7.0, 0x3a3c40);
    for (let i = 0; i < 3; i++) this.buildStation(i, B, mb, gl, N, lc);
    this.shade(mb); this.shade(gl, true);
    const m1 = new THREE.Mesh(mb.geo(), this._m), m2 = new THREE.Mesh(gl.geo(), this._mg); m1.matrixAutoUpdate = m2.matrixAutoUpdate = false; g.add(m1, m2);
    this.buildTrains(); this.buildCrowd();
  },
  buildStation(i, B, mb, gl, N, lc) {
    const X = this.ST[i], O = this.O, g = this.g, name = N[i], prev = N[i - 1], next = N[i + 1];
    // 승강장 (섬식): 화강석 바닥 · 점자블록 · 안전선 · 끝 경고
    B(X, -1.1, 0, 90, 1.1, 7.0, 0xb8b4ac); for (let x = -44; x < 45; x += 2) B(X + x + 0.5, 0, 0, 1.0, 0.004, 7.0, 0xc4c0b8);
    for (const s of [-1, 1]) { B(X, 0.006, s * 3.05, 90, 0.01, 0.35, 0xe8c020); B(X, 0.008, s * 2.75, 90, 0.01, 0.06, 0xffffff); for (const e of [-1, 1]) B(X + e * 43, 0.01, s * 2.0, 4, 0.01, 2.6, 0xd04020); }
    // 스크린도어: 기둥 · 위 안내판 · 유리
    const glassMB = new MB();
    for (const s of [-1, 1]) {
      const z = s * 3.5; B(X, 2.2, z, 82, 0.5, 0.18, 0x30343c); B(X, 2.32, z + s * -0.1, 82, 0.08, 0.02, lc);
      const gaps = []; for (let c = 0; c < this.CARS; c++) for (const d of this.DOORS) gaps.push((c - 1.5) * this.CL + d);
      let x0 = -41; for (const gx of gaps.concat([41 + 0.65])) { const a = x0, b = gx - 0.7; if (b - a > 0.2) { glassMB.box(O.x + X + (a + b) / 2, O.y + 0.05, O.z + z, b - a, 2.1, 0.03, C(0xffffff)); B(X + a + 0.04, 0, z, 0.08, 2.2, 0.16, 0x9aa0a8); B(X + b - 0.04, 0, z, 0.08, 2.2, 0.16, 0x9aa0a8); } x0 = gx + 0.7; }
      for (const gx of gaps) { B(X + gx, 2.05, z - s * 0.12, 0.5, 0.14, 0.02, 0x101418); }
    }
    const gm = new THREE.Mesh(glassMB.geo(), this._glass); gm.renderOrder = 2; g.add(gm);
    // 기둥 · 벤치 · 천장 · 조명 · 벽 광고판
    for (let x = -36; x <= 36; x += 12) { if (x >= 6 && x <= 22) continue; B(X + x, 0, 0, 0.8, 4.2, 0.8, 0xdcd8d0); B(X + x, 0, 0, 0.84, 0.12, 0.84, 0x6a6e74); B(X + x, 1.6, 0.41, 0.6, 0.35, 0.01, lc); B(X + x, 1.6, -0.41, 0.6, 0.35, 0.01, lc);
      for (const s of [-1, 1]) { B(X + x + 4, 0, s * 1.1, 2.0, 0.42, 0.45, 0x8a6a4a); B(X + x + 4, 0.42, s * 1.1, 2.0, 0.05, 0.47, 0xa88a62); for (const e of [-0.9, 0.9]) B(X + x + 4 + e, 0, s * 1.1, 0.08, 0.42, 0.4, 0x50545a); } }
    B(X, 4.2, 0, 92, 0.3, 17.5, 0xe8eaec); for (const z of [-2.2, 2.2, -6.2, 6.2]) B(X, 4.12, z, 88, 0.08, 0.35, Math.abs(z) > 3 ? 0xfff0d8 : 0xffffff, gl);
    for (const s of [-1, 1]) { const z = s * 8.45; B(X, -0.9, z, 92, 5.1, 0.12, 0xd8dee4); B(X, 3.1, z - s * 0.01, 92, 0.25, 0.04, lc);
      for (let x = -40; x <= 40; x += 10) { const col = [0xd04a3a, 0x3a8ad0, 0x2aa060, 0xe0a020, 0x8a4ad0][(x / 10 + 4 + i + (s > 0 ? 2 : 0)) % 5 | 0]; B(X + x, 0.7, z - s * 0.08, 6.0, 2.0, 0.04, 0x202428); B(X + x, 0.78, z - s * 0.1, 5.8, 1.84, 0.02, col, gl); } }
    for (const e of [-1, 1]) { B(X + e * 45.6, -1.1, 0, 0.5, 5.6, 7.0, 0xcfd2d6); }
    // 계단 · 에스컬레이터 (승강장 → 대합실)
    for (let k = 0; k < 24; k++) { const dx = 8 + k * 0.5, h = (k + 1) * 0.25; B(X + dx + 0.25, h - 0.25, -0.3, 0.5, 0.25, 2.6, k % 2 ? 0xbab6ae : 0xc8c4bc); B(X + dx + 0.25, h - 0.02, -0.3, 0.5, 0.02, 2.6, 0xe0c030); }
    for (let k = 0; k < 24; k++) { const dx = 8 + k * 0.5, h = (k + 1) * 0.25; B(X + dx + 0.25, h - 0.25, 2.1, 0.5, 0.25, 1.4, 0x5a5e66); B(X + dx + 0.25, h - 0.03, 2.1, 0.5, 0.03, 1.4, 0x8a8e96); }
    B(X + 14, -0.05, 1.3, 13, 0.05, 0.12, 0x202226); for (const z of [-1.65, 1.35, 2.85]) for (let k = 0; k < 12; k++) B(X + 8.5 + k, k * 0.5, z, 1.02, 1.0, 0.1, z > 2 || z < -1 ? 0x30343a : 0x8a8e96);
    for (const z of [-1.7, 3.05]) for (let k = 0; k < 12; k++) B(X + 8.5 + k, 0, z, 1.0, k * 0.5 + 0.02, 0.1, 0xcfd2d6);
    B(X + 6.7, 2.45, 0.7, 0.12, 0.7, 4.6, 0x1a1e24); for (const z of [-1.4, 2.8]) B(X + 6.7, 3.15, z, 0.05, 1.05, 0.05, 0x6a6e74); // 계단 앞 매단 안내판
    // 대합실 (y=6): 바닥 · 천장 · 벽 · 조명 · 개찰구 · 발매기 · 역무실 · 출구
    B(X - 4, 5.5, 0, 68, 0.5, 18, 0xbcb8b0); for (let x = -37; x < 30; x += 2) B(X + x + 0.5, 6.0, 0, 1.0, 0.004, 18, 0xc8c4bc);
    B(X + 14, 5.48, 0.7, 12.4, 0.55, 4.8, 0x000000); // (계단 구멍 자리 — 아래 계단이 보이게 아래에서 덮지 않음)
    B(X - 4, 10, 0, 70, 0.3, 19, 0xeceeee); for (const z of [-5, 0, 5]) B(X - 4, 9.92, z, 64, 0.08, 0.4, 0xffffff, gl);
    for (const s of [-1, 1]) B(X - 4, 5.5, s * 9.2, 70, 4.8, 0.3, 0xd8d4cc); B(X + 30.3, 5.5, 0, 0.4, 4.8, 18.6, 0xd8d4cc);
    for (const z of [-1.65, 3.05]) { B(X + 14, 6.0, z, 12.4, 1.0, 0.05, 0x9fd4e8); B(X + 14, 7.0, z, 12.4, 0.06, 0.08, 0x9aa0a8); } B(X + 7.8, 6.0, 0.7, 0.05, 1.0, 4.8, 0x9fd4e8);
    // 개찰구: 통로 4개 · 칸막이 · 양옆 울타리
    for (const z of [-4.1, -2, 0, 2, 4.1]) { B(X - 6, 6, z, 1.6, 1.0, 0.36, 0x6a7078); B(X - 6, 7.0, z, 1.6, 0.05, 0.38, 0x2a2e34); B(X - 6.5, 7.02, z, 0.3, 0.04, 0.3, 0x30c060, gl); }
    for (const s of [-1, 1]) B(X - 6, 6, s * 6.65, 0.12, 1.1, 4.9, 0x9aa0a8);
    for (let k = 0; k < 3; k++) { B(X - 16, 6, -8.4 + k * 1.3, 0.9, 1.8, 0.9, 0x2a6ad0); B(X - 15.55, 6.9, -8.4 + k * 1.3, 0.02, 0.5, 0.6, 0x8ad0ff, gl); }
    B(X - 12, 6, 7.6, 4, 2.6, 2.6, 0xd8dce0); B(X - 12, 6.9, 6.28, 3.6, 1.2, 0.04, 0x9fd4e8); B(X - 12, 8.4, 6.3, 3.0, 0.4, 0.04, lc);
    B(X - 38, 5.5, 0, 0.3, 4.8, 18.6, 0xd8d4cc); B(X - 34, 6, 0, 0.3, 4.0, 1.2, 0xd8d4cc); for (let k = 0; k < 10; k++) B(X - 34 - k * 0.4, 6 + k * 0.25, -3.5, 0.4, 0.25, 4.6, k % 2 ? 0xbab6ae : 0xc8c4bc);
    B(X - 32, 9.0, -3.5, 3.6, 0.6, 0.1, 0xf2c200, gl);
    // 안내판 (글자): 역 이름판 · 노선도 · 다음 열차 · 출구 · 개찰구
    const col = this.COL, add = (m, x, y, z, ry = 0) => { m.position.set(O.x + X + x, O.y + y, O.z + z); m.rotation.y = ry; g.add(m); return m; };
    const nameBoard = (x, y, w) => { const t = w / 2; x.fillStyle = '#f4f6f8'; x.fillRect(0, 0, w, y); x.fillStyle = col; x.fillRect(0, y * 0.72, w, y * 0.28); x.fillStyle = '#111'; x.font = `900 ${y * 0.42}px "Noto Sans KR",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, t, y * 0.34); x.fillStyle = '#fff'; x.font = `700 ${y * 0.17}px "Noto Sans KR",sans-serif`; x.textAlign = 'left'; x.fillText(prev ? '← ' + prev : '', w * 0.03, y * 0.86); x.textAlign = 'right'; x.fillText(next ? next + ' →' : '', w * 0.97, y * 0.86); x.textAlign = 'center'; x.fillText(this.LINE, t, y * 0.86); };
    for (const s of [-1, 1]) for (const x of [-30, 0, 30]) add(this.sign(3.2, 0.8, 128, nameBoard), x + 5, 2.6, s * 8.36, s > 0 ? Math.PI : 0);
    for (const x of [-24, 24]) for (const s of [-1, 1]) add(this.sign(1.8, 0.45, 96, nameBoard), x, 3.4, s * 0.43, s > 0 ? 0 : Math.PI);
    const lineMap = (x, h, w) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.font = `900 ${h * 0.11}px "Noto Sans KR",sans-serif`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('서불리 도시철도 노선도', w * 0.04, h * 0.14); x.fillStyle = col; x.fillRect(w * 0.1, h * 0.52, w * 0.8, h * 0.07); N.forEach((n, k) => { const px = w * (0.15 + k * 0.35); x.fillStyle = '#fff'; x.strokeStyle = col; x.lineWidth = h * 0.03; x.beginPath(); x.arc(px, h * 0.555, h * (k === i ? 0.09 : 0.06), 0, 7); x.fill(); x.stroke(); x.fillStyle = k === i ? '#d0201a' : '#111'; x.font = `${k === i ? 900 : 700} ${h * 0.1}px "Noto Sans KR",sans-serif`; x.textAlign = 'center'; x.fillText(n + (k === i ? ' (현재)' : ''), px, h * 0.78); }); x.fillStyle = col; x.fillRect(w * 0.04, h * 0.3, h * 0.12, h * 0.12); x.fillStyle = '#333'; x.font = `700 ${h * 0.08}px "Noto Sans KR",sans-serif`; x.textAlign = 'left'; x.fillText(this.LINE + ' · 교통카드 ₩1,250 / 1회권 ₩1,450 · 5분 안 환승 무료', w * 0.04 + h * 0.16, h * 0.36); };
    add(this.sign(5, 1.6, 256, lineMap), -20, 7.2, -9.03); add(this.sign(3.2, 1.0, 200, lineMap), 0, 1.2, 0.43); add(this.sign(3.2, 1.0, 200, lineMap), 0, 1.2, -0.43, Math.PI);
    const exitSign = (x, h, w) => { x.fillStyle = '#f2c200'; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.font = `900 ${h * 0.5}px "Noto Sans KR",sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText('나가는 곳  1  ' + name.replace(/역$/, '') + ' 거리', h * 0.3, h * 0.55); };
    add(this.sign(3.6, 0.6, 96, exitSign), -26, 9.0, -0.0, Math.PI / 2); add(this.sign(3.6, 0.6, 96, exitSign), -2, 9.0, 0, Math.PI / 2);
    const gateSign = (x, h, w) => { x.fillStyle = '#10141a'; x.fillRect(0, 0, w, h); x.fillStyle = '#7fe0a0'; x.font = `900 ${h * 0.42}px "Noto Sans KR",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('타는 곳 →  교통카드를 찍어 주세요', w / 2, h * 0.5); };
    add(this.sign(5.6, 0.5, 80, gateSign), -6.6, 8.6, 0, -Math.PI / 2);
    const upSign = (x, h, w) => { x.fillStyle = '#10141a'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = `900 ${h * 0.45}px "Noto Sans KR",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('↑ 대합실 · 나가는 곳', w / 2, h * 0.52); };
    add(this.sign(4.4, 0.6, 96, upSign), 6.63, 2.5, 0.7, -Math.PI / 2);
    // 다음 열차 안내 (1초마다 다시 그림)
    this.boards = this.boards || []; for (const s of [-1, 1]) for (const x of [-18, 30]) { const dir = s > 0 ? 1 : -1; const b = add(this.sign(2.6, 0.62, 120, () => { }), x, 3.55, s * 2.7, s > 0 ? 0 : Math.PI); b.userData.si = i; b.userData.dir = dir; this.boards.push(b); }
    const cb = add(this.sign(3.4, 0.8, 140, () => { }), -6.0, 8.9, -4.2, -Math.PI / 2); cb.userData.si = i; cb.userData.dir = 0; this.boards.push(cb);
  },
  drawBoard(b) {
    const N = this.names(), si = b.userData.si, dir = b.userData.dir;
    this.redraw(b, (x, w, h) => {
      x.fillStyle = '#05070a'; x.fillRect(0, 0, w, h); x.font = `900 ${h * 0.3}px "Noto Sans KR",sans-serif`; x.textBaseline = 'middle';
      const rows = dir ? [[dir]] : [[1], [-1]]; rows.forEach(([d], r) => {
        const L = this.eta(si, d), dest = d > 0 ? N[2] : N[0], y0 = rows.length > 1 ? h * (0.28 + r * 0.46) : h * 0.3;
        if ((d > 0 && si === 2) || (d < 0 && si === 0)) { x.fillStyle = '#ff9a2a'; x.textAlign = 'left'; x.fillText(`종착역 · ${d > 0 ? N[1] : N[1]} 방면은 건너편`, w * 0.04, y0); return; }
        const tx = s => s <= 0 ? '도착' : s < 30 ? '곧 도착' : `${Math.floor(s / 60)}분 ${Math.floor(s % 60)}초`;
        x.fillStyle = '#ff9a2a'; x.textAlign = 'left'; x.fillText(`${dest}행`, w * 0.04, y0); x.textAlign = 'right'; x.fillStyle = L[0] !== undefined && L[0] < 30 ? '#ff4a3a' : '#ffd06a'; x.fillText(L[0] !== undefined ? tx(L[0]) : '-', w * 0.96, y0);
        if (dir) { x.fillStyle = '#9aa'; x.font = `700 ${h * 0.22}px "Noto Sans KR",sans-serif`; x.textAlign = 'left'; x.fillText(`다음 열차 ${L[1] !== undefined ? tx(L[1]) : '-'} · ${this.LINE}`, w * 0.04, h * 0.75); }
      });
    });
  },
  // ---------- 열차: 4량 · 겉(은색 + 노선 색 띠) · 속(긴 의자 · 손잡이 · 봉 · 광고 · 노선 안내 LED) ----------
  carGeo() {
    const mb = new MB(), gl = new MB(), lc = C(this.COLh), L = this.CL - 0.6, W = 3.1, H = 2.6;
    const B = (x, y, z, w, h, d, c, m = mb) => m.box(x, y, z, w, h, d, typeof c === 'number' ? C(c) : c);
    B(0, -0.95, 0, L, 0.95, W, 0x9ea4aa); B(0, -1.05, 0, L - 4, 0.15, W - 0.6, 0x202226); for (const x of [-6.5, 6.5]) for (const s of [-1, 1]) B(x, -1.05, s * 0.72, 2.4, 0.4, 0.3, 0x1a1a1c);
    B(0, 0, 0, L, 0.02, W - 0.2, 0x7a7e84); // 바닥
    const doors = this.DOORS;
    for (const s of [-1, 1]) {
      const z = s * W / 2; let x0 = -L / 2; const spans = []; for (const d of doors.concat([L / 2 + 0.65])) { spans.push([x0, d - 0.65]); x0 = d + 0.65; }
      for (const [a, b] of spans) { const w = b - a, cx = (a + b) / 2; if (w <= 0.05) continue; B(cx, 0, z, w, 0.85, 0.08, 0xc8ced4); B(cx, 1.95, z, w, 0.65, 0.08, 0xc8ced4); B(cx, 0.55, z + s * 0.045, w, 0.18, 0.01, lc); B(cx, 2.35, z + s * 0.045, w, 0.08, 0.01, lc);
        const nW = Math.max(1, Math.round(w / 1.9)); for (let k = 0; k <= nW; k++) B(a + k * w / nW, 0.85, z, 0.14, 1.1, 0.09, 0xb8bec4); B(cx, 0.85, z, w, 1.1, 0.02, 0x1a2a34); }
      for (const d of doors) { B(d, 2.05, z, 1.4, 0.55, 0.09, 0xc8ced4); B(d - 0.7, 0, z, 0.08, 2.05, 0.1, 0x8a9096); B(d + 0.7, 0, z, 0.08, 2.05, 0.1, 0x8a9096); B(d, 2.2, z - s * 0.06, 0.9, 0.16, 0.01, 0x0a0c10); B(d, 2.22, z - s * 0.065, 0.8, 0.1, 0.005, 0xff9a2a, gl); }
    }
    B(0, H, 0, L, 0.16, W, 0xd8dde2); B(0, H + 0.16, 0, L - 1, 0.18, W - 1, 0xb8bec4); B(0, H - 0.04, 0, L - 0.4, 0.04, W - 0.25, 0xeef0f2);
    for (const x of [-7, -3.4, 3.4, 7]) B(x, H - 0.08, 0, 2.2, 0.04, 0.34, 0xffffff, gl);
    for (const e of [-1, 1]) { const x = e * L / 2; B(x, 0, -0.95, 0.1, H, 1.2, 0xc8ced4); B(x, 0, 0.95, 0.1, H, 1.2, 0xc8ced4); B(x, 2.05, 0, 0.1, 0.55, 0.7, 0xc8ced4); B(x + e * 0.3, -0.2, 0, 0.6, 2.4, 1.2, 0x2a2c30); }
    // 의자 (문 사이 7인석 · 끝 3인 노약자석)
    const seatSpans = [[-L / 2 + 0.3, doors[0] - 0.85], [doors[0] + 0.85, doors[1] - 0.85], [doors[1] + 0.85, doors[2] - 0.85], [doors[2] + 0.85, L / 2 - 0.3]];
    seatSpans.forEach(([a, b], k) => { const w = b - a, cx = (a + b) / 2; for (const s of [-1, 1]) { const z = s * (W / 2 - 0.36); const pri = k === 0 || k === 3; B(cx, 0, z, w, 0.38, 0.5, 0x50545a); B(cx, 0.38, z, w - 0.04, 0.1, 0.5, pri ? 0xd05a7a : 0x2a5ac0); B(cx, 0.48, s * (W / 2 - 0.12), w - 0.04, 0.5, 0.08, pri ? 0xc04a6a : 0x244ea8); for (let q = 1; q < 3; q++) B(a + q * w / 3, 0.38, z, 0.04, 0.12, 0.5, 0x8a8e96);
      B(cx, 1.85, s * 0.95, w, 0.035, 0.035, 0xc8ccd2); for (let x = a + 0.3; x < b; x += 0.55) { B(x, 1.6, s * 0.95, 0.02, 0.24, 0.02, 0xdddddd); B(x, 1.54, s * 0.95, 0.12, 0.08, 0.025, 0xf0f0f0); }
      B(cx, 2.08, s * (W / 2 - 0.1), w - 0.2, 0.36, 0.02, [0xd04a3a, 0x3a8ad0, 0x2aa060, 0xe0a020][(k + (s > 0 ? 1 : 0)) % 4], gl); B(cx, 0.86, s * (W / 2 - 0.06), w, 0.03, 0.06, 0xc8ccd2); } });
    for (const d of doors) for (const s of [-1, 1]) B(d + s * 0.82, 0, 0, 0.045, H, 0.045, 0xd8dce0);
    for (const d of doors) B(d, 0, 0, 0.05, H, 0.05, 0xd8dce0);
    this.shade(mb); this.shade(gl, true); return [mb.geo(), gl.geo()];
  },
  noseGeo() { const mb = new MB(), gl = new MB(); const B = (x, y, z, w, h, d, c, m = mb) => m.box(x, y, z, w, h, d, C(c)); B(0, -0.95, 0, 0.6, 3.7, 3.1, 0xc8ced4); B(0.31, 0.9, 0, 0.02, 1.0, 2.4, 0x101820); B(0.31, -0.2, 0, 0.03, 0.3, 3.1, this.COLh); for (const s of [-1, 1]) B(0.32, -0.55, s * 1.1, 0.02, 0.22, 0.4, 0xfff6d0, gl); B(0.32, 2.05, 0, 0.02, 0.3, 1.6, 0x0a0c10); this.shade(mb); this.shade(gl, true); return [mb.geo(), gl.geo()]; },
  buildTrains() {
    const [cg, cgl] = this.carGeo(), [ng, ngl] = this.noseGeo(), S = 8, mk = (geo, m, n) => { const im = new THREE.InstancedMesh(geo, m, n); im.frustumCulled = false; im.count = 0; this.g.add(im); return im; };
    this.imCar = mk(cg, this._m, S * this.CARS); this.imCarG = mk(cgl, this._mg, S * this.CARS); this.imNose = mk(ng, this._m, S * 2); this.imNoseG = mk(ngl, this._mg, S * 2);
    const dg = new THREE.BoxGeometry(0.66, 2.02, 0.05); dg.translate(0, 1.01, 0); this.imDoor = mk(dg, new THREE.MeshBasicMaterial({ fog: false, color: 0xb8bec4 }), S * this.CARS * this.DOORS.length * 4);
    const pg = new THREE.BoxGeometry(0.68, 2.08, 0.03); pg.translate(0, 1.04, 0); this.imPsd = mk(pg, new THREE.MeshBasicMaterial({ fog: false, color: 0xa8d8ea, transparent: true, opacity: 0.35, depthWrite: false }), 3 * 2 * this.CARS * this.DOORS.length * 2); this.imPsd.renderOrder = 3;
    const fg = new THREE.BoxGeometry(0.5, 0.06, 0.04); this.imFlap = mk(fg, new THREE.MeshBasicMaterial({ fog: false, color: 0xd04040 }), 3 * 4 * 2);
  },
  buildCrowd() {
    const mb = new MB(); const B = (x, y, z, w, h, d, c) => mb.box(x, y, z, w, h, d, C(c)); B(-0.1, 0, 0, 0.16, 0.85, 0.2, 0x30343a); B(0.1, 0, 0, 0.16, 0.85, 0.2, 0x30343a); B(0, 0.85, 0, 0.46, 0.62, 0.26, 0xffffff); B(0, 1.47, 0, 0.22, 0.24, 0.22, 0xe8c0a0); B(0, 1.68, 0, 0.24, 0.08, 0.24, 0x1a1410); this.shade(mb);
    this.imPpl = new THREE.InstancedMesh(mb.geo(), new THREE.MeshBasicMaterial({ fog: false, vertexColors: true }), 260); this.imPpl.frustumCulled = false; this.imPpl.count = 0; this.g.add(this.imPpl);
    const cols = [0x3a4a6a, 0x6a3a3a, 0x2a2a2e, 0x8a8a90, 0x4a6a4a, 0xa08060, 0x203050, 0x7a5a8a]; for (let i = 0; i < 260; i++) this.imPpl.setColorAt(i, C(cols[i % cols.length]));
  },
  rush() { const h = G.time || 0; return (h >= 7 && h < 9.5) || (h >= 17.5 && h < 20) ? 2 : h >= 23 || h < 5.5 ? 0 : 1; },
  // ---------- 매 프레임: 열차·문·사람 위치 ----------
  _m4: null, _q: null,
  updTrains(dt) {
    const T = this.active(), O = this.O; const m4 = this._m4 || (this._m4 = new THREE.Matrix4()), q = this._q || (this._q = new THREE.Quaternion()), e = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    const prev = this.trains; for (const t of T) { const o = prev.find(x => x.id === t.id); t.dx = o ? t.x - o.x : 0; if (Math.abs(t.dx) > 40) t.dx = 0; } this.trains = T;
    let ci = 0, ni = 0, di = 0, pi = 0; const cam = camera.position, rush = this.rush();
    for (const t of T) {
      const yaw = t.dir > 0 ? 0 : Math.PI; q.setFromEuler(e.set(0, yaw, 0));
      const far = Math.abs(O.x + t.x - cam.x) > 260; if (far) continue;
      for (let c = 0; c < this.CARS; c++) { const cx = t.x + t.dir * (c - 1.5) * this.CL; p.set(O.x + cx, O.y, O.z + t.z); m4.compose(p, q, sc); this.imCar.setMatrixAt(ci, m4); this.imCarG.setMatrixAt(ci, m4); ci++;
        for (const d of this.DOORS) for (const s of [-1, 1]) { const plat = (t.z > 0 ? -1 : 1) === s; const op = plat ? t.door : 0; for (const lr of [-1, 1]) { p.set(O.x + cx + t.dir * d + lr * (0.33 + op * 0.62), O.y, O.z + t.z + s * 1.5); m4.compose(p, q, sc); this.imDoor.setMatrixAt(di++, m4); } }
        // 객차 안 승객 (출퇴근 시간엔 많이)
        const n = [1, 3, 7][rush]; for (let k = 0; k < n && pi < 250; k++) { const h = Math.abs(Math.sin((t.id.charCodeAt(0) * 31 + t.id.length * 7 + c * 13 + k * 17) * 12.9898)) ; const sx = -8 + ((h * 997) % 16), sz = (k % 2 ? 1 : -1) * (k < 4 ? 1.19 : 0.35); p.set(O.x + cx + sx, O.y + (k < 4 ? -0.3 : 0), O.z + t.z + sz); m4.compose(p, q, sc); this.imPpl.setMatrixAt(pi++, m4); }
      }
      for (const end of [-1, 1]) { const nx = t.x + end * t.dir * (1.5 * this.CL + this.CL / 2 - 0.3); const qq = new THREE.Quaternion().setFromEuler(e.set(0, end * t.dir > 0 ? 0 : Math.PI, 0)); p.set(O.x + nx, O.y, O.z + t.z); m4.compose(p, qq, sc); this.imNose.setMatrixAt(ni, m4); this.imNoseG.setMatrixAt(ni, m4); ni++; }
    }
    this.imCar.count = this.imCarG.count = ci; this.imNose.count = this.imNoseG.count = ni; this.imDoor.count = di;
    for (const im of [this.imCar, this.imCarG, this.imNose, this.imNoseG, this.imDoor]) im.instanceMatrix.needsUpdate = true;
    // 스크린도어 (열차가 서서 문을 열면 같이 열린다)
    q.identity(); for (let si = 0; si < 3; si++) { const X = this.ST[si]; if (Math.abs(O.x + X - cam.x) > 120) continue; for (const s of [-1, 1]) { const dir = s > 0 ? 1 : -1, t = T.find(x => x.dock === si && x.dir === dir), op = t ? t.door : 0;
      for (let c = 0; c < this.CARS; c++) for (const d of this.DOORS) { const gx = X + (c - 1.5) * this.CL + d; for (const lr of [-1, 1]) { p.set(O.x + gx + lr * (0.34 + op * 0.64), O.y, O.z + s * 3.5); m4.compose(p, q, sc); this.imPsd.setMatrixAt(pi < 0 ? 0 : this._psdI = (this._psdI || 0), m4); this._psdI++; } } }
      // 승강장 기다리는 사람
      const n = [2, 5, 11][rush]; for (const s of [-1, 1]) for (let k = 0; k < n && pi < 250; k++) { const h = Math.abs(Math.sin((si * 7 + k * 13 + (s > 0 ? 3 : 0)) * 78.233)); const x = X - 36 + ((h * 7919) % 70); if (x - X > 6 && x - X < 22) continue; p.set(O.x + x, O.y, O.z + s * (2.2 + (k % 3) * 0.35)); q.setFromEuler(e.set(0, s > 0 ? 0 : Math.PI, 0)); m4.compose(p, q, sc); this.imPpl.setMatrixAt(pi++, m4); } q.identity(); }
    this.imPsd.count = this._psdI || 0; this._psdI = 0; this.imPsd.instanceMatrix.needsUpdate = true;
    this.imPpl.count = pi; this.imPpl.instanceMatrix.needsUpdate = true;
    // 개찰구 날개 (찍으면 3초 열림)
    let fi = 0; for (let si = 0; si < 3; si++) { const X = this.ST[si]; for (const gz of this.GATES) for (const lr of [-1, 1]) { const open = si === this.st && this.paidT > G.t && this.under; p.set(O.x + X - 6, O.y + 6.75, O.z + gz + lr * (open ? 0.62 : 0.3)); q.setFromEuler(e.set(0, open ? Math.PI / 2 : 0, 0)); m4.compose(p, q, sc); this.imFlap.setMatrixAt(fi++, m4); } }
    this.imFlap.count = fi; this.imFlap.instanceMatrix.needsUpdate = true;
  },
  // ---------- 지하 공간 안에서 갈 수 있는 곳 ----------
  si(lx) { for (let i = 0; i < 3; i++) if (Math.abs(lx - this.ST[i]) < 47) return i; return -1; },
  stairH(dx) { return clamp((dx - 8) / 12, 0, 1) * 6; },
  floorL() { const r = this.reg; if (r === 'conc') return 6; if (r === 'stair') return this.stairH(ME.x - this.O.x - this.ST[this.st]); if (r === 'track') return -0.86; return 0; },
  trainFor(lx, lz) { for (const t of this.trains) { if (Math.sign(lz) !== Math.sign(t.z)) continue; const half = this.CARS * this.CL / 2 - 0.35; if (Math.abs(lx - t.x) <= half && Math.abs(lz - t.z) <= 1.32) return t; } return null; },
  doorGap(t, lx) { if (!t || t.dock < 0 || t.door < 0.85) return false; for (let c = 0; c < this.CARS; c++) for (const d of this.DOORS) if (Math.abs(lx - (t.x + t.dir * ((c - 1.5) * this.CL + d))) < 0.55) return true; return false; },
  step() {
    const O = this.O, P = this._prev; if (!P) { this._prev = { x: ME.x, z: ME.z, y: ME.y }; return; }
    // 열차가 움직이면 안에 있는 사람도 같이 간다
    if (this.reg === 'train' && this.train) { const t = this.trains.find(x => x.id === this.train); if (t) { ME.x += t.dx; P.x += t.dx; } else { this.reg = 'track'; this.train = null; } }
    const lx = ME.x - O.x, lz = ME.z - O.z, ly = ME.y - O.y, plx = P.x - O.x, plz = P.z - O.z; let ok = true, nr = this.reg; const i = this.si(lx), X = i >= 0 ? this.ST[i] : 0, dx = lx - X, pdx = plx - X;
    const inPlat = i >= 0 && Math.abs(dx) <= 45 && Math.abs(lz) <= 3.45, inStair = i >= 0 && dx >= 8 && dx <= 20 && lz >= -1.6 && lz <= 3.0, inConc = i >= 0 && dx >= -37.6 && dx <= 30 && Math.abs(lz) <= 8.9, inTrack = Math.abs(lz) > 3.6 && Math.abs(lz) < 7.4 && lx > this.X0 && lx < this.X1;
    if (this.reg === 'train') { const t = this.trains.find(x => x.id === this.train); const tt = this.trainFor(lx, lz); if (tt && tt === t) nr = 'train'; else if (t && this.doorGap(t, lx) && Math.abs(lz) > 3.0 && Math.abs(lz) < 4.3) { nr = Math.abs(lz) <= 3.45 ? 'plat' : 'train'; } else ok = false; if (nr === 'plat') { this.train = null; this.st = i; } }
    else if (this.reg === 'plat') {
      if (inPlat && !(inStair && dx > 9.2)) { nr = inStair ? 'stair' : 'plat'; }
      else if (Math.abs(lz) > 3.45 && i >= 0 && Math.abs(dx) <= 45) { const t = this.trains.find(x => x.dock === i && Math.sign(x.z) === Math.sign(lz)); if (t && this.doorGap(t, lx)) { nr = 'train'; this.train = t.id; this.trainDir = t.dir; } else if (Math.abs(dx) >= 41) nr = 'track'; else ok = false; }
      else ok = false;
    }
    else if (this.reg === 'stair') { if (inStair) nr = 'stair'; else if (dx < 8 && inPlat) nr = 'plat'; else if (dx > 20 && inConc) nr = 'conc'; else ok = false; }
    else if (this.reg === 'conc') {
      if (inStair && ly < 5.2) ok = false; else if (inStair) { if (dx > 19.3 || pdx > 19.3) nr = 'stair'; else ok = false; }
      else if (dx < -33.5 && Math.abs(lz + 3.5) < 2.3) { this.exitUp(i); return; }
      else if (!inConc || (dx < -33.6 && Math.abs(lz + 3.5) >= 2.3)) ok = false;
      else if ((pdx < -6) !== (dx < -6)) { // 개찰구 선을 넘는다
        const lane = this.GATES.some(gz => Math.abs(lz - gz) < 0.5) && Math.abs(lz) < 4;
        if (!lane) ok = false; else if (dx >= -6) { if (this.paidT > G.t) { this.paidT = 0; this.paid = true; } else if (ME.y - (O.y + 6) > 0.45) { this.paid = true; this.evade(); } else { ok = false; if (G.t > (this._gtT || 0)) { this._gtT = G.t + 2; toast('교통카드를 찍어 주세요 — 개찰구 앞에서 E', 2200); sfx('error'); } } }
        else { this.paid = false; if (G.t > (this._goT || 0)) { this._goT = G.t + 3; sfx('ui'); } }
      }
      if (ok && nr === 'conc') this.st = i >= 0 ? i : this.st;
    }
    else if (this.reg === 'track') { if (inTrack) nr = 'track'; else if (i >= 0 && Math.abs(dx) >= 41 && Math.abs(dx) <= 45 && Math.abs(lz) <= 3.45) nr = 'plat'; else ok = false; }
    if (!ok) { ME.x = P.x; ME.z = P.z; ME.vx = ME.vz = 0; }
    else { if (nr !== this.reg) { if (nr === 'track') this.onTrack(); if (nr === 'plat' && this.reg === 'track') { ME.y = O.y + 0.02; ME.vy = 0; } if (nr === 'conc' || nr === 'plat') this.st = i; this.reg = nr; } }
    if (this.reg === 'plat' || this.reg === 'train') { if (ME.y < O.y - 0.05) { ME.y = O.y + 0.02; ME.vy = 0; } }
    // 에스컬레이터 (오른쪽 칸은 올라간다)
    if (this.reg === 'stair' && lz > 1.35) { ME.x += dt_(0.75); }
    P.x = ME.x; P.z = ME.z; P.y = ME.y;
  },
  // 선로: 위험 · 무단 침입 · 열차에 치임
  onTrack() { if (G.t > (this._tkT || 0)) { this._tkT = G.t + 20; toast('위험! 선로는 들어가면 안 된다 — 열차에 치이면 크게 다친다', 3500); sfx('error'); if (!ADMIN.on) { JOBS.crime('track'); addWanted(1); } } },
  hitCheck() {
    if (this.reg !== 'track' || ME.dead) return; const lx = ME.x - this.O.x, lz = ME.z - this.O.z;
    for (const t of this.trains) { if (Math.sign(lz) !== Math.sign(t.z) || Math.abs(lz - t.z) > 1.8) continue; const half = this.CARS * this.CL / 2 + 0.4; if (Math.abs(lx - t.x) < half && t.v > 0.5) { ME.takeDamage(320, 'train', 'train'); ME.knock(t.dir * 14, Math.sign(lz) * 4); CAM.shake = 1; sfx('hit'); toast('열차에 치였다!', 3000); ME.x += t.dir * 2; break; } }
  },
  evade() { toast('개찰구를 뛰어넘었다 — 무임승차', 2600); if (!ADMIN.on && Math.random() < 0.6) { JOBS.crime('fare'); addWanted(1); toast('역무원이 봤다! 무임승차로 신고됐다 (부가운임 ₩43,500)', 3500); } },
  // 개찰구 찍기
  tap() {
    const f = MOVE.fare(1450); if (f > 0 && !CARD.pay(f)) { toast('잔액이 모자라다 (현금+카드)', 2500); sfx('error'); return; }
    if (MOVE.tcard) MOVE.xfer = f === 0 ? -999 : LIFE2.pt; this.paidT = G.t + 4; sfx('ui'); toast(f ? `삑 — ${fmtMoney(f)} (${MOVE.tcard ? '교통카드' : '1회권'})` : '삑 — 환승입니다', 1800); try { LIFE2.ev('transit'); } catch (e) { }
  },
  // ---------- 들어가기 · 나가기 ----------
  enter(si) {
    if (this.under || ME.vehicle || ME.dead || ME.jail || INTERIOR.cur || G.t < this._cool) return; this.build(); this._cool = G.t + 1.5;
    const O = this.O, X = this.ST[si]; this.under = true; this.g.visible = true; this.st = si; this.reg = 'conc'; this.paid = false; this.train = null;
    ME.x = O.x + X - 32; ME.z = O.z - 3.5; ME.y = O.y + 6.02; ME.vx = ME.vz = ME.vy = 0; ME.fallTop = null; ME.yaw = Math.PI / 2; CAM.yaw = ME.yaw; CAM.pitch = 0.12; this._prev = null;
    if (MOVE.ride) MOVE.ride = null; this._bT = 0; sfx('door'); toast(`${this.names()[si]} 대합실 — 개찰구에서 교통카드를 찍고(E) 타는 곳으로`, 3500);
    NET.send({ t: 'chat', m: `${ME.name}님이 ${this.names()[si]}으로 내려갔다`, sys: 1, quiet: 1 });
  },
  exitUp(si) {
    const s = MOVE.subs[si] || MOVE.subs[0]; this.leave(); if (!s) return;
    ME.x = s.x + 0.4; ME.z = s.z + 3.4; const r = resolveCircle(ME.x, ME.z, 0.35, groundHeight(ME.x, ME.z), 1.8); ME.x = r.x; ME.z = r.z; ME.y = groundHeight(ME.x, ME.z) + 0.05; ME.vx = ME.vz = ME.vy = 0; ME.fallTop = null; ME.yaw = 0; CAM.yaw = 0;
    sfx('door'); toast(`${s.n} 1번 출구로 나왔다`, 2500); this._cool = G.t + 2;
  },
  leave() { this.under = false; if (this.g) this.g.visible = false; this.reg = 'conc'; this.train = null; this._prev = null; if (INTERIOR.light && !INTERIOR.cur) INTERIOR.light.intensity = 0; },
  // 빨리 가기: 다음 역 승강장으로 건너뛴다 (열차는 모두 같은 시간표라 내 열차만 빨라질 수는 없다)
  skip() {
    const t = this.trains.find(x => x.id === this.train); if (!t || t.next < 0 || t.next === undefined) return; const si = t.next, X = this.ST[si];
    this.reg = 'plat'; this.train = null; this.st = si; ME.x = this.O.x + X - 12; ME.z = this.O.z + (t.z > 0 ? 2.4 : -2.4); ME.y = this.O.y + 0.02; this._prev = null; sfx('door'); toast(`${this.names()[si]}에 내렸다 (빨리 가기)`, 2500);
  },
  // ---------- 안내 방송 ----------
  say(t, voice) { toast(t, 3600); if (!voice) return; try { if (AU.ctx) { const c = AU.ctx.currentTime; AU.tone(c, 0.45, 784, 0, 0.09, 0); AU.tone(c + 0.42, 0.6, 622, 0, 0.09, 0); } if (window.speechSynthesis && AU.master && AU.master.gain.value > 0.05) { const u = new SpeechSynthesisUtterance(t); u.lang = 'ko-KR'; u.rate = 1.05; u.volume = 0.7; speechSynthesis.cancel(); speechSynthesis.speak(u); } } catch (e) { } },
  announce() {
    const N = this.names(), lz = ME.z - this.O.z;
    if (this.reg === 'train') { const t = this.trains.find(x => x.id === this.train); if (!t) return;
      if (t.dock < 0 && t.next >= 0 && t.arr < 14 && t.arr > 2) { const k = t.id + ':a' + t.next + ':' + Math.floor(this.clock() / 60); if (!this._said[k]) { this._said[k] = 1; const side = (t.dir > 0) === (t.z > 0) ? '왼쪽' : '오른쪽'; this.say(`이번 역은 ${N[t.next]}입니다. 내리실 문은 ${t.z > 0 ? '왼쪽' : '오른쪽'}입니다.`, true); } }
      if (t.dock >= 0 && t.left < 6.5 && t.left > 5.5) { const k = t.id + ':c' + t.dock; if (!this._said[k]) { this._said[k] = 1; this.say('출입문 닫습니다.', true); } }
      if (t.dock >= 0 && t.u > 2 && t.u < 3) { const k = t.id + ':o' + t.dock + Math.floor(this.clock() / 60); if (!this._said[k]) { this._said[k] = 1; sfx('door'); } } }
    if (this.reg === 'plat') { for (const t of this.trains) { if (Math.sign(t.z) !== Math.sign(lz) && Math.abs(lz) > 1) continue; if (t.dock < 0 && t.next === this.st && t.arr < 12 && t.arr > 1) { const k = t.id + ':p' + this.st + Math.floor(this.clock() / 60); if (!this._said[k]) { this._said[k] = 1; this.say(`${t.dir > 0 ? N[2] : N[0]}행 열차가 들어오고 있습니다. 안전선 밖으로 한 걸음 물러서 주시기 바랍니다.`, true); } } if (t.dock === this.st && t.u > 2 && t.u < 3 && Math.abs(lz - t.z) < 8) { const k = t.id + ':po' + Math.floor(this.clock() / 60); if (!this._said[k]) { this._said[k] = 1; sfx('door'); } } } }
    if (Object.keys(this._said).length > 200) this._said = {};
  },
  hud() {
    const el = document.getElementById('busBan'); if (!el) return; const N = this.names(); let t = '';
    if (this.reg === 'train') { const tr = this.trains.find(x => x.id === this.train); if (tr) t = tr.dock >= 0 ? `<b>${this.LINE}</b> ${escHtml(tr.dir > 0 ? N[2] : N[0])}행 · ${escHtml(N[tr.dock])} 정차 · 문 ${tr.door > 0.5 ? '열림 (걸어서 내리기)' : '닫힘'} · ${Math.ceil(tr.left)}초 뒤 출발` : `<b>${this.LINE}</b> 다음 역 ${escHtml(N[tr.next] || '종점')} · ${Math.ceil(tr.arr || 0)}초 · ${Math.round(tr.v * 3.6)}km/h · E: 빨리 가기`; }
    else if (this.reg === 'plat') { const s = this.st, side = ME.z - this.O.z > 0 ? 1 : -1, L = this.eta(s, side); t = `<b>${this.LINE} ${escHtml(N[s])}</b> ${escHtml(side > 0 ? N[2] : N[0])}행 다음 열차 ${L[0] === undefined ? '-' : L[0] <= 0 ? '도착' : Math.floor(L[0] / 60) + '분 ' + Math.floor(L[0] % 60) + '초'}`; }
    else if (this.reg === 'track') t = '<b>위험</b> 선로 안 — 승강장 끝 계단으로 빨리 올라가자';
    else t = `<b>${this.LINE} ${escHtml(N[this.st])}</b> ${this.paid ? '타는 곳: 계단·에스컬레이터 아래' : '개찰구에서 교통카드 찍기 (E) · 나가는 곳은 반대쪽'}`;
    if (el._t !== t) { el._t = t; el.innerHTML = `<i style="background:${this.COL};box-shadow:0 0 10px ${this.COL}"></i>${t}`; } el.classList.add('on');
  },
  tick(dt) {
    _dt = dt;
    if (!this.under) { this.entryCheck(); return; }
    if (ME.dead || ME.jail || ME.vehicle || INTERIOR.cur) { if (ME.jail || INTERIOR.cur || ME.vehicle) this.leave(); return; }
    this.updTrains(dt); this.step(); this.hitCheck(); this.announce();
    if (ENV.rain) ENV.rain.visible = false;
    if (INTERIOR.light && !INTERIOR.cur) { INTERIOR.light.position.set(ME.x, ME.y + 3, ME.z); INTERIOR.light.intensity = 26; INTERIOR.light.distance = 22; }
    const now = performance.now(); if (now - (this._bT || 0) > 1000) { this._bT = now; for (const b of this.boards || []) if (b.userData.si === this.st) this.drawBoard(b); this.hud(); }
  },
  entryCheck() {
    if (!MOVE.subs || ME.vehicle || ME.dead || INTERIOR.cur || G.t < this._cool) return;
    MOVE.subs.forEach((s, i) => { if (i > 2) return; const x = s.x + 3.4; if (Math.abs(ME.x - x) < 1.2 && ME.z > s.z - 2.0 && ME.z < s.z + 0.6 && Math.abs(ME.y - groundHeight(s.x, s.z)) < 2) this.enter(i); });
  },
  interact(cand) {
    if (!this.under || ME.dead) return; const O = this.O, lx = ME.x - O.x, lz = ME.z - O.z, X = this.ST[this.st], dx = lx - X;
    if (this.reg === 'conc' && dx < -6 && dx > -9 && Math.abs(lz) < 4.5) cand(0.2, { label: `교통카드 찍기 (${MOVE.fare(1450) ? fmtMoney(MOVE.fare(1450)) : '환승 무료'})`, key: 'E', fn: () => this.tap() });
    if (this.reg === 'conc' && dx < -14 && dx > -18 && lz < -6.5) cand(0.3, { label: '승차권 발매기 — 교통카드 정보', key: 'E', fn: () => UI.openMenu('승차권 발매기', `${this.LINE} · 교통카드 ₩1,250 · 1회권 ₩1,450 (현금·카드) · 5분 안 버스↔지하철 환승 무료<br>교통카드는 편의점에서 산다 · 지금: ${MOVE.tcard ? '교통카드 있음' : '교통카드 없음 (1회권 요금)'}`, [{ ic: '', t: '확인', p: '', fn: () => { } }]) });
    if (this.reg === 'train') { const t = this.trains.find(x => x.id === this.train); if (t && t.dock < 0 && t.next >= 0) cand(0.4, { label: `빨리 가기 — ${this.names()[t.next]}에서 내리기`, key: 'E', fn: () => this.skip() }); }
  },
};
let _dt = 0.016; function dt_(v) { return v * _dt; }
CRIMES.fare = { name: '무임승차', s: 20, f: 43500, c: 1 };
CRIMES.track = { name: '선로 무단 침입', s: 40, f: 100000, c: 1 };
// 지하 바닥 · 위치 (지도·NPC·경찰에게는 그 역 출구에 있는 것으로)
{
  const _fa = floorAt; floorAt = function (x, z, y) { if (METRO.under && Math.abs(x - METRO.O.x - 320) < 600 && Math.abs(z - METRO.O.z) < 12) return METRO.O.y + METRO.floorL(); return _fa(x, z, y); };
  const _an = anchorOf; anchorOf = function (o) { if (o === ME && METRO.under) { const L = MOVE.subs || []; let s = L[METRO.st]; if (METRO.reg === 'train' || METRO.reg === 'track') { const lx = ME.x - METRO.O.x; s = L[Math.max(0, Math.min(2, Math.round(lx / 320)))] || s; } if (s) return { x: s.x, y: groundHeight(s.x, s.z), z: s.z }; } return _an(o); };
  // 카메라가 천장·벽 밖으로 나가지 않게
  const _rc = rayColliders; rayColliders = function (ox, oy, oz, dx, dy, dz, max) { const r = _rc(ox, oy, oz, dx, dy, dz, max); if (!METRO.under) return r; let best = r.c ? r.t : Infinity; const ceil = METRO.reg === 'train' ? METRO.O.y + 2.5 : METRO.reg === 'conc' ? METRO.O.y + 9.8 : METRO.reg === 'stair' ? METRO.O.y + 9.8 : METRO.O.y + 4.0; if (dy > 1e-4) { const t = (ceil - oy) / dy; if (t > 0 && t < best) best = t; } const lz = oz - METRO.O.z; const wz = METRO.reg === 'train' ? [Math.sign(lz) * METRO.ZC - 1.4, Math.sign(lz) * METRO.ZC + 1.4] : METRO.reg === 'conc' ? [-9, 9] : [-8.3, 8.3]; for (const w of wz) if (Math.abs(dz) > 1e-4) { const t = (METRO.O.z + w - oz) / dz; if (t > 0 && t < best) best = t; } return best < Infinity && best < max ? { c: r.c || { type: 'metro' }, t: best } : r; };
  // 버스 안내 띠는 지하에서 지하철 안내로
  const _bh = BUS2.hud.bind(BUS2); BUS2.hud = function () { if (METRO.under) return; return _bh(); };
  // 지하철역 입구 E: 내려가기 (예전 '화면 넘김 이동'은 대합실 발매기 옆에서 계속 쓸 수 있게 남김)
  const _sm = MOVE.subMenu.bind(MOVE); MOVE.subMenu = function (st) { const i = (MOVE.subs || []).indexOf(st); if (i >= 0 && i < 3) { METRO.enter(i); return; } return _sm(st); };
}
LIFE2.reg({ key: 'metro', tick(dt) { METRO.tick(dt); }, interact(cand) { METRO.interact(cand); } });
if (window.__SBC) Object.assign(window.__SBC, { METRO });
