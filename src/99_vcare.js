// @v 2026101810

// ================= ⛽ 연료 · 🔧 엔진 · 정비 · 🐎 말 · 💥 전투기 추락 =================
//  · 차·오토바이·헬기는 연료가 있어야 움직인다 (주유소에서 주유 · 휴대 주유통). 연료가 떨어지면 시동이 꺼지고, 헬기는 그대로 추락한다
//  · 엔진은 달릴수록 마모된다 → 마모되면 느려지고 덜덜거리다가 멈춘다 → 정비소에서 엔진 교체
//  · 부서진 차는 정비소에서 수리하거나 정비키트(휴대)로 고친다 (폭발해서 잔해가 된 차는 키트 2개)
//  · 말은 체험장(기존 말)에서 2분만 탈 수 있고, 사서 길러야(먹이) 계속 탈 수 있다
//  · 전투기(군인·관리자 전용)는 미사일이 무한이고, 추락하면 반경 180m(동 하나) 안 생명체가 10000 피해, 건물은 파손됐다가 60초 뒤 복구된다
const FUEL_RATE = { car: 30, bike: 20, heli: 60 }; // 1%당 가격
const HORSE_PRICE = 150000;
const VC = {
  fuelType(v) { return !!v && !!v.M && !v.M.jet && (v.kind === 'car' || v.kind === 'bike' || v.kind === 'heli') && !v.taxiCab; },
  mine(v) { return ADMIN.on || v.owner === ME.id || CARKEY.has(v); },
  init(v) { if (v.fuel === undefined) v.fuel = v.owner === ME.id ? 100 : 25 + (hashStr('fu' + v.id) % 56); if (v.eng === undefined) v.eng = v.owner === ME.id ? 100 : 55 + (hashStr('en' + v.id) % 46); },
  garageOf(v) { return (ME.garage || []).find(g => g.id === v.id); },
  restore(v, g) { if (!v || !g) return; if (g.fuel !== undefined) v.fuel = g.fuel; if (g.eng !== undefined) v.eng = g.eng; if (g.hp !== undefined && !v.dead) v.hp = Math.max(1, Math.min(v.M.hp, g.hp)); if (g.feed !== undefined) v.feed = g.feed; },
  save(v) { const g = this.garageOf(v); if (!g) return; g.fuel = +(v.fuel ?? 100).toFixed(1); g.eng = +(v.eng ?? 100).toFixed(1); g.hp = Math.round(v.hp); if (v.feed !== undefined) g.feed = +v.feed.toFixed(1); },
  // ---- 운전 입력 필터: 연료·엔진 상태에 따라 가속이 막힌다 (Vehicle.drive 맨 앞에서 호출) ----
  filter(v, inp, dt) {
    if (v.driver !== ME.id || v.ctrl !== 'local' || v.ai || ADMIN.on) return inp;
    if (v.kind === 'horse') {
      if (v.owner !== ME.id) return inp; if (v.feed === undefined) v.feed = 70;
      v.feed = Math.max(0, v.feed - dt / 6); // 달리는 동안 빨리 배고파진다
      if (v.feed <= 0) { if (G.t > (this._hT || 0)) { this._hT = G.t + 10; toast('🐎 말이 배가 고파 더 못 간다 — 건초를 먹이자', 2800); } return Object.assign({}, inp, { throttle: 0, brake: 1 }); }
      if (v.feed < 25) { if (G.t > (this._hT || 0)) { this._hT = G.t + 20; toast('🐎 말이 지쳐 느려졌다 — 먹이를 주자', 2400); } return Object.assign({}, inp, { throttle: inp.throttle * 0.55 }); }
      return inp;
    }
    if (!this.fuelType(v)) return inp; this.init(v);
    const M = v.M, sf = clamp(Math.abs(v.speed) / (M.max || 30), 0, 1);
    const base = v.kind === 'heli' ? 0.16 : v.kind === 'bike' ? 0.06 : 0.09;
    if (v.fuel > 0) v.fuel = Math.max(0, v.fuel - base * (v.kind === 'heli' ? ((v.rpm || 0) > 0.5 ? 1 : 0.3) : 0.2 + 0.8 * sf) * dt);
    if (v.eng > 0) v.eng = Math.max(0, v.eng - (v.kind === 'heli' ? 0.03 : 0.045) * (0.15 + 0.85 * sf) * dt);
    if (v.fuel < 15 && G.t > (this._lowT || 0)) { this._lowT = G.t + (v.fuel < 5 ? 8 : 25); toast(v.fuel <= 0 ? '⛽ 연료가 떨어졌다!' + (v.kind === 'heli' ? ' 헬기가 추락한다!' : ' 시동이 꺼졌다') : `⛽ 연료 부족 ${Math.round(v.fuel)}% — 주유소로 가자`, 2800); sfx('error'); }
    if (v.eng <= 2 && !v._engDead) { v._engDead = true; toast('🔧 엔진이 완전히 고장났다 — 정비소에서 엔진 교체', 3200); }
    if (v.eng > 2) v._engDead = false;
    v.noFuel = v.fuel <= 0 || v.eng <= 2;
    if (v.noFuel) return Object.assign({}, inp, { throttle: 0, up: false, brake: 0 });
    if (v.kind !== 'heli') {
      const f = v.eng >= 60 ? 1 : v.eng >= 30 ? 0.85 : 0.65; let o = inp;
      if (v.speed > M.max * f) o = Object.assign({}, o, { throttle: Math.min(o.throttle, 0) });
      if (v.eng < 30) { if ((v._stall || 0) <= 0 && Math.random() < dt * 0.12) { v._stall = 1.4; toast('🔧 엔진이 덜덜거린다…', 1500); } if (v._stall > 0) { v._stall -= dt; o = Object.assign({}, o, { throttle: 0 }); } }
      return o;
    }
    return inp;
  },
  onCrash(v, imp) { if (v === ME.vehicle && this.fuelType(v) && !ADMIN.on) { this.init(v); v.eng = Math.max(0, v.eng - imp * 0.6); } },
  // ---- 내가 탈 수 있는 가까운 탈것 ----
  nearMine(r) { // 가까운 '내' 탈것 (옆에 남의 차가 있어도 내 차를 고른다)
    let best = null, bd = r; for (const v of vehicles.values()) { if (!v.mesh.visible || v.kind === 'horse' || !this.fuelType(v) || !this.mine(v)) continue; for (const [cx, cz] of v.circles()) { const d = Math.hypot(cx - ME.x, cz - ME.z) - v.radius; if (d < bd) { bd = d; best = v; } } } return best; },
  stationNear() { for (const b of BUILDINGS) { if (b.genre !== 'gas' && b.genre !== 'garage') continue; if (Math.hypot(b.x - ME.x, b.z - ME.z) < 24) return b; } return null; },
  interact(cand) {
    if (ME.vehicle || ME.dead || ME.jail) return;
    const nv = this.nearMine(4.5), kit = ME.inv.repairkit | 0, jc = ME.inv.jerry | 0;
    if (nv) this.init(nv);
    if (nv && kit > 0 && (nv.dead || nv.hp < nv.M.hp - 1)) cand(0.7, { label: `🔧 정비키트로 수리 (${nv.M.name} ${Math.round(nv.hp / nv.M.hp * 100)}% · 키트 ${kit}${nv.dead ? ' · 잔해는 2개' : ''})`, key: 'E', fn: () => this.useKit(nv) });
    if (nv && jc > 0 && nv.fuel < 85) cand(0.75, { label: `🛢️ 주유통으로 주유 (${nv.M.name} ${Math.round(nv.fuel)}%)`, key: 'E', fn: () => this.useJerry(nv) });
    const st = this.stationNear();
    if (st) cand(0.6, { label: st.genre === 'gas' ? `⛽ 주유소${nv ? ` — ${nv.M.name} 주유` : ''}` : `🔧 정비소${nv ? ` — ${nv.M.name} 정비` : ''}`, key: 'E', fn: () => st.genre === 'gas' ? this.fuelMenu(nv) : this.garageMenu(nv) });
  },
  revive(v, frac) { v.dead = false; v.burnT = 0; v.deadT = 0; v.hp = Math.max(1, v.M.hp * frac); if (v.bodyMat) { v.bodyMat.color.set(v.color); v.bodyMat.metalness = 0.65; v.bodyMat.roughness = 0.28; v.bodyMat.clearcoat = 1; } },
  useKit(v) {
    const wreck = v.dead; if (wreck && (ME.inv.repairkit | 0) < 2) { toast('💥 폭발한 잔해는 정비키트 2개가 필요하다'); return; }
    JOBS.channel(wreck ? 8 : 4, '🔧 수리 중…', () => {
      ME.inv.repairkit = Math.max(0, (ME.inv.repairkit | 0) - (wreck ? 2 : 1)); UI.updateInv();
      if (wreck) this.revive(v, 0.35); else { v.hp = Math.min(v.M.hp, v.hp + v.M.hp * 0.5); v.burnT = 0; }
      if (v.fuel !== undefined && wreck) v.eng = Math.min(v.eng, 40);
      sfx('levelup'); toast(`🔧 ${v.M.name} 수리 완료 (${Math.round(v.hp / v.M.hp * 100)}%)`); this.save(v);
    });
  },
  useJerry(v) { JOBS.channel(3, '🛢️ 주유 중…', () => { ME.inv.jerry = Math.max(0, (ME.inv.jerry | 0) - 1); UI.updateInv(); v.fuel = Math.min(100, (v.fuel || 0) + 40); sfx('cash'); toast(`🛢️ 연료 ${Math.round(v.fuel)}%`); this.save(v); }); },
  fuelMenu(nv) {
    const items = [];
    if (nv) { this.init(nv); const rate = FUEL_RATE[nv.kind] || 30, need = Math.max(0, Math.ceil(100 - nv.fuel));
      const add = (pct, t) => { const n = Math.min(pct, need); return { ic: '⛽', t, p: n * rate, d: n <= 0 ? '이미 가득' : `+${n}% (${Math.round(nv.fuel)}% → ${Math.round(nv.fuel + n)}%)`, dis: n <= 0, disMsg: '이미 가득 찼다', fn: () => { nv.fuel = Math.min(100, nv.fuel + n); sfx('cash'); toast(`⛽ 주유 완료 — 연료 ${Math.round(nv.fuel)}%`); this.save(nv); } }; };
      items.push(add(100, '가득 채우기'), add(25, '+25% 주유'), add(10, '+10% 주유'));
    } else items.push({ ic: '🚗', t: '주유할 내 차가 없다', p: '', d: '차·오토바이·헬기를 가까이 세우고 다시 오세요', dis: true, disMsg: '내 탈것을 주유기 옆에 세워 주세요', fn: () => { } });
    items.push({ ic: '🛢️', t: '휴대 주유통', p: 5000, d: `+40% · 어디서든 주유 (보유 ${ME.inv.jerry | 0})`, stay: true, fn: () => { ME.inv.jerry = (ME.inv.jerry | 0) + 1; UI.updateInv(); return true; } });
    UI.openMenu('⛽ 주유소', nv ? `${nv.M.name} · 연료 ${Math.round(nv.fuel)}% · ${nv.kind === 'heli' ? '헬기는 연료가 비싸다' : '1%당 ₩' + (FUEL_RATE[nv.kind] || 30)}` : '', items);
  },
  garageMenu(nv) {
    const items = [];
    if (nv) { this.init(nv); const M = nv.M, hpf = nv.hp / M.hp;
      const ep = clamp(Math.round(M.price * 0.08 / 100) * 100, 8000, 60000), rp = Math.round(((1 - hpf) * M.price * 0.05 + 500) / 100) * 100;
      items.push({ ic: '🔩', t: '엔진 교체', p: ep, d: `현재 엔진 ${Math.round(nv.eng)}% → 100%`, dis: nv.eng > 95, disMsg: '엔진 상태가 좋다', fn: () => { nv.eng = 100; nv._engDead = false; sfx('levelup'); toast('🔩 새 엔진으로 교체했다'); this.save(nv); } });
      items.push({ ic: '🛠️', t: '차체 전체 수리', p: rp, d: nv.dead ? '폭발한 잔해 — 35%로 복구' : `차체 ${Math.round(hpf * 100)}% → 100%`, dis: !nv.dead && hpf > 0.97, disMsg: '차체가 멀쩡하다', fn: () => { if (nv.dead) this.revive(nv, 1); else { nv.hp = M.hp; nv.burnT = 0; } sfx('levelup'); toast('🛠️ 수리 완료'); this.save(nv); } });
    } else items.push({ ic: '🚗', t: '정비할 내 차가 없다', p: '', d: '정비소 앞에 차를 세우고 다시 오세요', dis: true, disMsg: '내 탈것을 가까이 세워 주세요', fn: () => { } });
    items.push({ ic: '🧰', t: '정비키트', p: 9000, d: `차체 +50% 즉시 수리 (보유 ${ME.inv.repairkit | 0}) · 길에서도 사용`, stay: true, fn: () => { ME.inv.repairkit = (ME.inv.repairkit | 0) + 1; UI.updateInv(); return true; } });
    items.push({ ic: '🛢️', t: '휴대 주유통', p: 5000, d: `+40% 연료 (보유 ${ME.inv.jerry | 0})`, stay: true, fn: () => { ME.inv.jerry = (ME.inv.jerry | 0) + 1; UI.updateInv(); return true; } });
    UI.openMenu('🔧 자동차 정비소', nv ? `${nv.M.name} · 차체 ${Math.round(nv.hp / nv.M.hp * 100)}% · 엔진 ${Math.round(nv.eng)}% · 연료 ${Math.round(nv.fuel)}%` : '엔진 교체 · 수리 · 정비키트', items);
  },
  // ---- 🐎 말 ----
  mount(v) { v._mounting = true; try { enterVehicle(v); } finally { v._mounting = false; } },
  horseEnter(v) {
    if (ADMIN.on) { this.mount(v); return; }
    if (v.owner === ME.id) { this.horseOwn(v); return; }
    if (v.owner) { toast('🐎 다른 사람의 말이다'); return; }
    const left = Math.ceil((this._trialCool || 0) - G.t);
    UI.openMenu('🐎 승마 체험장', `체험은 2분만 탈 수 있다 · 내 말로 사서 길러야 계속 탄다<br><small style="opacity:.75">말 가격 ${fmtMoney(HORSE_PRICE)} · 건초를 먹여야 달린다 (보유 건초 ${ME.inv.hay | 0})</small>`, [
      { ic: '🐎', t: '체험 승마 (2분 · 무료)', p: 0, d: left > 0 ? `다음 체험까지 ${left}초` : '시간이 다 되면 말이 멈춘다', dis: left > 0, disMsg: `다음 체험까지 ${left}초`, fn: () => { this._trialEnd = G.t + 120; this._trialV = v.id; this.mount(v); toast('🐎 체험 승마 시작 — 2분 뒤 자동으로 내린다', 3500); } },
      { ic: '💰', t: '이 말 사기', p: HORSE_PRICE, d: '내 말 · 차고에 보관 · 먹이를 줘야 한다', fn: () => this.buyHorse(v) },
      { ic: '🌾', t: '건초 사기', p: 400, d: `+1 (보유 ${ME.inv.hay | 0})`, stay: true, fn: () => { ME.inv.hay = (ME.inv.hay | 0) + 1; UI.updateInv(); return true; } }]);
  },
  buyHorse(v) {
    const g = { model: 'horse', color: '#000', id: ME.id + '_h' + Date.now().toString(36), feed: 80 }; ME.garage.push(g);
    const x = v.x + 2, z = v.z + 2, yaw = v.yaw; const h = new Vehicle(g.id, 'horse', '#000', x, z, yaw, { owner: ME.id, seed: Math.random() }); h.dyn = true; h.ctrl = 'local'; h.mesh.visible = true; h.feed = 80;
    NET.send({ t: 'vspawn', id: g.id, model: 'horse', color: '#000', x, z, yaw, owner: ME.id }); announce('🐎 내 말', '차고에 등록됐다 — 먹이(건초)를 주면서 길러요'); sfx('levelup'); saveGame();
  },
  horseOwn(v) {
    if (v.feed === undefined) v.feed = 70;
    UI.openMenu('🐎 내 말', `배부름 ${Math.round(v.feed)}% · 건초 ${ME.inv.hay | 0}개`, [
      { ic: '🐎', t: '타기', p: 0, fn: () => this.mount(v) },
      { ic: '🌾', t: '건초 먹이기 (+35%)', p: 0, d: `보유 ${ME.inv.hay | 0}`, dis: !(ME.inv.hay | 0), disMsg: '건초가 없다 — 승마 체험장에서 산다', fn: () => { ME.inv.hay--; v.feed = Math.min(100, v.feed + 35); UI.updateInv(); toast(`🌾 냠냠 — 배부름 ${Math.round(v.feed)}%`); this.save(v); } }]);
  },
  tick(dt) {
    const v = ME.vehicle;
    if (v && v.kind === 'horse' && this._trialV === v.id && G.t > this._trialEnd) { this._trialV = null; this._trialCool = G.t + 240; exitVehicle(true); announce('🐎 체험 종료', '더 타려면 말을 사서 길러야 해요'); }
    if (v && v.owner === ME.id && ((this._sv = (this._sv || 0) - dt) <= 0)) { this._sv = 4; this.save(v); }
    // 주인 없는 말(내 말)은 가만히 있어도 천천히 배고파진다
    for (const h of vehicles.values()) if (h.kind === 'horse' && h.owner === ME.id && h !== v) { if (h.feed === undefined) h.feed = 70; h.feed = Math.max(0, h.feed - dt / 40); }
  },
};
// ================= 💥 전투기 추락 · 건물 파손 =================
const DEMO = {
  R: 180, ruins: [],
  jetCrash(v) {
    if (v._blasted) return; v._blasted = true;
    const o = { x: v.x, y: v.y, z: v.z, by: v.driver || 'jet', jid: v.id };
    this.blast(o); NET.send({ t: 'blast', o });
  },
  onNet(m, f) {
    const o = m && m.o; if (!o || !isFinite(o.x) || !isFinite(o.z) || !isFinite(o.y)) return;
    const j = vehicles.get(o.jid); if (!j || !j.M.jet || Math.hypot(j.x - o.x, j.z - o.z) > 120) return; // 전투기가 실제로 있던 자리만
    if (j._blasted) return; j._blasted = true; this.blast({ x: +o.x, y: +o.y, z: +o.z, by: String(o.by || ''), jid: o.jid });
  },
  blast(o) {
    const R = this.R; FX.explosion(o.x, o.y, o.z, 3); sfx('explode', o.x, o.z);
    for (let i = 1; i < 9; i++) setTimeout(() => FX.explosion(o.x + rnd(-25, 25), Math.max(groundHeight(o.x, o.z), o.y) + rnd(0, 14), o.z + rnd(-25, 25), 1.8), i * 260);
    const cd = Math.hypot(camera.position.x - o.x, camera.position.z - o.z); CAM.shake = Math.min(1.2, CAM.shake + clamp(1.4 - cd / 250, 0, 1.2));
    toast('💥 전투기가 추락했다!! 반경 180m가 초토화된다', 3500);
    // 나: 주변이면 10000 피해 (관리자는 무사)
    const a = anchorOf(ME); if (!ADMIN.on && !ME.dead && Math.hypot(a.x - o.x, a.z - o.z) < R) { if (ME.vehicle && ME.vehicle.id !== o.jid) exitVehicle(true); ME.takeDamage(10000, o.by, 'boom'); }
    let killed = 0;
    if (G.isHost || !G.online) {
      for (const p of PEDS) if (p.state !== 'dead' && p.state !== 'parked' && Math.hypot(p.x - o.x, p.z - o.z) < R) { pedDamage(p, 10000, o.by, { kind: 'boom' }); killed++; }
      for (const an of ANIMALS) if (an.state !== 'dead' && Math.hypot(an.x - o.x, an.z - o.z) < R) animalDamage(an, 10000, o.by, { kind: 'boom' });
    }
    for (const v of vehicles.values()) if (v.id !== o.jid && v.ctrl === 'local' && !v.dead && v.kind !== 'horse' && Math.hypot(v.x - o.x, v.z - o.z) < R) v.damage(v.M.hp * 3, o.by);
    if (o.by === ME.id && !ADMIN.on) { JOBS.crime('bomb'); addWanted(4); }
    for (const b of BUILDINGS) { if (b.army) continue; const d = Math.hypot(b.x - o.x, b.z - o.z); if (d < R) this.ruin(b, d / R); }
  },
  // 건물 파손: 검게 그을린 껍데기 + 불·연기 · 60초 뒤 복구 (그동안 출입 불가)
  ruin(b, k) {
    if (b.ruin > G.t) return; const y0 = b.y0 ?? LAND, h = Math.max(4, (b.top || y0 + 10) - y0);
    const g = new THREE.Group(); const dark = new THREE.MeshStandardMaterial({ color: 0x17120f, roughness: 1, metalness: 0 });
    const sh = new THREE.Mesh(new THREE.BoxGeometry(b.w * 1.04, h * 1.01, b.d * 1.04), dark); sh.position.set(b.x, y0 + h / 2, b.z); g.add(sh);
    const ember = new THREE.MeshBasicMaterial({ color: 0xff6a1a });
    for (let i = 0; i < 6; i++) { const e = new THREE.Mesh(new THREE.BoxGeometry(rnd(0.6, 2), rnd(0.4, 1.4), 0.15), ember); const s = Math.random() < 0.5 ? 1 : -1; e.position.set(b.x + rnd(-b.w / 2, b.w / 2), y0 + rnd(0.3, h * 0.9), b.z + s * (b.d / 2 * 1.04 + 0.05)); g.add(e); }
    for (let i = 0; i < 10; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(rnd(1, 4), rnd(0.6, 2.4), rnd(1, 4)), dark); c.position.set(b.x + rnd(-b.w / 2 - 6, b.w / 2 + 6), y0 + 0.5, b.z + rnd(-b.d / 2 - 6, b.d / 2 + 6)); c.rotation.y = Math.random() * 3; g.add(c); }
    scene.add(g); b.ruin = G.t + 60 + k * 4; this.ruins.push({ b, g, mat: dark, h, y0 });
    if (INTERIOR.cur && INTERIOR.cur.b === b) { try { INTERIOR.exit && INTERIOR.exit(); } catch (e) { } }
  },
  tick(dt) {
    let em = 0;
    for (let i = this.ruins.length - 1; i >= 0; i--) {
      const r = this.ruins[i], b = r.b;
      if (G.t >= b.ruin) { scene.remove(r.g); r.g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); r.mat.dispose(); this.ruins.splice(i, 1); b.ruin = 0; if (Math.hypot(b.x - ME.x, b.z - ME.z) < 260) { toast(`🏗️ ${b.name} 복구 완료`, 1800); FX.emoji && FX.emoji('🏗️', b.x, r.y0 + r.h + 2, b.z, 0.8); } continue; }
      if (em < 6 && Math.hypot(b.x - camera.position.x, b.z - camera.position.z) < 320) { if (Math.random() < dt * 5) { FX.fire(b.x + rnd(-b.w / 2, b.w / 2), r.y0 + rnd(0, r.h), b.z + rnd(-b.d / 2, b.d / 2), 1.6); em++; } if (Math.random() < dt * 4) { FX.smoke(b.x + rnd(-b.w / 3, b.w / 3), r.y0 + r.h + 1, b.z + rnd(-b.d / 3, b.d / 3), 0.5, 2.2); em++; } }
    }
  },
};
