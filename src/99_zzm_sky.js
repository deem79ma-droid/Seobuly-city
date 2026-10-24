// @v 2026102501
// ================= 하늘: 해 · 달 · 아주 작은 별 (기존 낮밤 주기를 그대로 따른다) =================
// - 기존 별 3000개 → 아주 작은 별 9개로 교체 (밤에만, 비 오면 가려짐)
// - 낮: 해 원반 + 은은한 빛무리 / 밤: 크레이터가 보이는 달 + 달무리
// - 스프라이트 4개(해·해무리·달·달무리) + 점 9개 = 그리기 호출 최대 5번, 안 보이면 0번
const SKY2 = {
  ready: false, g: null,
  init() {
    if (this.ready || typeof ENV === 'undefined' || !ENV.stars) return; this.ready = true;
    ENV.stars.visible = false; if (ENV.moon) ENV.moon.visible = false; // 예전 별·달은 숨긴다
    const glow = (r, g, b, inner) => canvasTex(128, 128, (x) => { const G2 = x.createRadialGradient(64, 64, 0, 64, 64, 64); G2.addColorStop(0, `rgba(${r},${g},${b},1)`); G2.addColorStop(inner, `rgba(${r},${g},${b},.35)`); G2.addColorStop(1, `rgba(${r},${g},${b},0)`); x.clearRect(0, 0, 128, 128); x.fillStyle = G2; x.fillRect(0, 0, 128, 128); }, { repeat: false });
    const sunDisc = canvasTex(128, 128, (x) => { x.clearRect(0, 0, 128, 128); const G2 = x.createRadialGradient(64, 64, 0, 64, 64, 60); G2.addColorStop(0, '#fffef6'); G2.addColorStop(0.8, '#fff6d8'); G2.addColorStop(0.93, 'rgba(255,236,190,.85)'); G2.addColorStop(1, 'rgba(255,230,180,0)'); x.fillStyle = G2; x.beginPath(); x.arc(64, 64, 62, 0, Math.PI * 2); x.fill(); }, { repeat: false });
    const moonDisc = canvasTex(256, 256, (x) => {
      x.clearRect(0, 0, 256, 256); const r = mulberry32(77);
      x.save(); x.beginPath(); x.arc(128, 128, 118, 0, Math.PI * 2); x.clip();
      const G2 = x.createRadialGradient(105, 100, 10, 128, 128, 130); G2.addColorStop(0, '#fbfbf4'); G2.addColorStop(0.7, '#dcdcd2'); G2.addColorStop(1, '#a8aab0'); x.fillStyle = G2; x.fillRect(0, 0, 256, 256);
      // 바다(어두운 평원)
      for (const [mx, my, mr] of [[96, 92, 34], [150, 80, 26], [140, 140, 40], [90, 160, 22], [175, 170, 18]]) { const M2 = x.createRadialGradient(mx, my, 0, mx, my, mr); M2.addColorStop(0, 'rgba(120,124,132,.55)'); M2.addColorStop(1, 'rgba(120,124,132,0)'); x.fillStyle = M2; x.beginPath(); x.arc(mx, my, mr, 0, Math.PI * 2); x.fill(); }
      // 크레이터
      for (let i = 0; i < 40; i++) { const cx = 20 + r() * 216, cy = 20 + r() * 216, cr = 1.5 + r() * 6; x.fillStyle = 'rgba(90,92,100,.2)'; x.beginPath(); x.arc(cx, cy, cr, 0, Math.PI * 2); x.fill(); x.fillStyle = 'rgba(255,255,250,.22)'; x.beginPath(); x.arc(cx - cr * 0.25, cy - cr * 0.25, cr * 0.7, 0, Math.PI * 2); x.fill(); }
      x.restore();
    }, { repeat: false });
    const mk = (tex, size, blend) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: blend ? THREE.AdditiveBlending : THREE.NormalBlending })); s.scale.setScalar(size); s.renderOrder = -5; s.frustumCulled = false; scene.add(s); return s; };
    this.sunGlow = mk(glow(255, 220, 160, 0.25), 1500, true); this.sun = mk(sunDisc, 230, false);
    this.moonGlow = mk(glow(190, 210, 255, 0.22), 1100, true); this.moon = mk(moonDisc, 290, false);
    // 별 9개 — 정해진 하늘 자리 (모두 같은 하늘을 본다)
    const dirs = [[0.42, 0.78, 0.46], [-0.55, 0.7, 0.45], [0.1, 0.92, -0.38], [-0.3, 0.62, -0.72], [0.72, 0.55, -0.42], [-0.78, 0.5, -0.1], [0.25, 0.48, 0.84], [-0.1, 0.85, 0.5], [0.6, 0.72, 0.1]];
    const p = new Float32Array(dirs.length * 3); dirs.forEach((d, i) => { const L = Math.hypot(d[0], d[1], d[2]); p[i * 3] = d[0] / L * 8000; p[i * 3 + 1] = d[1] / L * 8000; p[i * 3 + 2] = d[2] / L * 8000; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false, toneMapped: false })); this.stars.frustumCulled = false; this.stars.renderOrder = -6; scene.add(this.stars);
  },
  tick() {
    if (!this.ready) { this.init(); if (!this.ready) return; }
    if (ENV.stars.visible) ENV.stars.visible = false; if (ENV.moon && ENV.moon.visible) ENV.moon.visible = false;
    const fx = ME.vehicle ? ME.vehicle : ME; const f = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
    const night = ENV.night || 0, day = 1 - night, rain = G.rainAmt || 0, D = ENV.sunDir; const inside = !!INTERIOR.cur || (typeof SUB2 !== 'undefined' && SUB2.on) || (typeof WARD2 !== 'undefined' && !!WARD2.cur);
    // 해: 해가 뜬 방향
    const sunUp = D.y > -0.05; const sa = inside || !sunUp ? 0 : clamp((D.y + 0.05) * 6, 0, 1) * (1 - rain * 0.9);
    this.sun.visible = this.sunGlow.visible = sa > 0.01;
    if (sa > 0.01) { this.sun.position.set(f.x + D.x * 5000, f.y + D.y * 5000, f.z + D.z * 5000); this.sunGlow.position.copy(this.sun.position); this.sun.material.opacity = sa; this.sunGlow.material.opacity = sa * (0.55 + 0.25 * (1 - clamp(D.y * 3, 0, 1))); const warm = clamp(D.y * 4, 0, 1); this.sun.material.color.setRGB(1, lerp(0.78, 1, warm), lerp(0.55, 1, warm)); this.sunGlow.material.color.setRGB(1, lerp(0.6, 0.9, warm), lerp(0.4, 0.75, warm)); }
    // 달: 해의 반대편 (밤에 뜬다)
    const mx = -D.x, my = Math.max(-0.2, -D.y * 0.9 + 0.12), mz = -D.z * 0.6 + 0.35; const ml = Math.hypot(mx, my, mz);
    const ma = inside ? 0 : clamp(night * 1.2, 0, 1) * clamp((my / ml + 0.02) * 8, 0, 1) * (1 - rain * 0.85);
    this.moon.visible = this.moonGlow.visible = ma > 0.01;
    if (ma > 0.01) { this.moon.position.set(f.x + mx / ml * 5000, f.y + my / ml * 5000, f.z + mz / ml * 5000); this.moonGlow.position.copy(this.moon.position); this.moon.material.opacity = ma; this.moonGlow.material.opacity = ma * 0.35; }
    // 별: 아주 작게, 밤에만, 살짝 반짝
    const st = inside ? 0 : clamp((night - 0.35) * 2, 0, 1) * (1 - rain); this.stars.visible = st > 0.01;
    if (st > 0.01) { this.stars.position.set(f.x, f.y, f.z); this.stars.material.opacity = st * (0.75 + Math.sin(G.t * 2.3) * 0.12); }
  },
};
LIFE2.reg({ key: 'sky2', tick() { try { SKY2.tick(); } catch (e) { if (!SKY2._e) { SKY2._e = 1; console.warn('sky2', e); } } } });
if (window.__SBC) Object.assign(window.__SBC, { SKY2 });
