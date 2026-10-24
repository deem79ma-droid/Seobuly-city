// @v 2026101804

// ================= 👮 경찰·교정 현실고증 =================
//  · 경찰은 범죄 등급에 맞는 장비를 쓴다: 경범죄=테이저 · 중범죄=마취총 · 강력범죄/★4 이상/무장한 용의자=권총
//  · 쏘기 전에 반드시 경고하고, 쓰러진 용의자에게 다가가 수갑을 채운다
//  · 경범죄(★1·가벼운 전과)는 구속이 아니라 범칙금 처분
//  · 범죄자는 이름표가 주황색, 수감되면 죄수복(주황) · 탈옥해도 죄수복 그대로 · 형기를 다 채워야 사복 반환
const PRISON_UNI = { top: 'long', topColor: '#ff7a1a', bottom: 'slacks', bottomColor: '#ff7a1a', hat: 'none', shoes: '#d8d8d8', glasses: 'none' };
const ORANGE = '#ff8a1a';
const INMATE = {
  on: false, _k: '',
  num() { return 1000 + (hashStr(String(ME.id || ME.name || 'x')) % 9000); },
  start() { if (this.on) return; this.on = true; this.apply(); },
  end() { if (!this.on) return; this.on = false; this.apply(); },
  apply() { try { WARDROBE.apply(); } catch (e) { } this._k = ''; this.tag(); },
  // 내 이름표: 범죄자·수감자·탈옥수는 주황색
  tag() {
    if (!ME.char || !G.started) return;
    const k = this.on ? (ME.jail ? 'jail' : 'fug') : JOBS.criminal() ? 'crim' : '';
    if (this._k === k) return; this._k = k;
    if (!k) { ME.char.setName(null); return; }
    ME.char.setName(k === 'jail' ? `🔒 수용번호 ${this.num()}` : k === 'fug' ? `🚨 탈옥수 ${ME.name}` : `🦹 ${ME.name} (전과)`, ORANGE);
  },
};
// 테이저·마취총에 맞은 상태
const STUN = {
  hit(kind) {
    if (ADMIN.on || ME.jail || ME.dead || G.t < (ME._stunCd || 0)) return;
    ME._stunCd = G.t + 6; if (ME.vehicle) exitVehicle(true); ME.vx = ME.vz = 0; CAM.shake = 0.6;
    if (kind === 'taser') {
      ME.stunT = 3.5; ME.knockT = Math.max(ME.knockT, 3.5); sfx('punchH');
      try { CINE.flash(0.7, 250); } catch (e) { }
      toast('⚡ 테이저건 명중! 근육이 굳어 쓰러졌다 (약 3초)', 2800);
    } else {
      ME.drowsyT = 3; sfx('punch'); toast('💉 마취탄 명중! 다리에 힘이 풀린다… 3초 뒤 의식을 잃는다', 2800);
    }
  },
  tick(dt) {
    if (ME.drowsyT > 0) { ME.drowsyT -= dt; if (ME.drowsyT <= 0) { ME.drowsyT = 0; ME.stunT = 7; ME.knockT = 7; toast('😴 마취가 퍼져 쓰러졌다 (약 7초)', 2500); } }
    if (ME.stunT > 0) { ME.stunT -= dt; ME.knockT = Math.max(ME.knockT, 0.7); if (ME.stunT <= 0) ME.stunT = 0; }
  },
};
const POLRX = {
  armed(t) { if (t.kind === 'me') { const w = WEAPONS[ME.weapon]; return !!(w && !w.melee && ME.weapon !== 'fist'); } const rp = G.players.get(t.id); const w = rp && WEAPONS[rp.w]; return !!(w && !w.melee && rp.w !== 'fist'); },
  // 이 경찰이 지금 쓸 장비: taser | tranq | gun
  mode(p) {
    const t = p.target; if (!t || t.kind === 'ped') return 'gun';
    const wanted = t.kind === 'me' ? ME.wanted : (G.players.get(t.id)?.wanted || 0), cls = t.kind === 'me' ? (ME.crimeC || 0) : 0;
    if (wanted >= 4 || cls >= 3 || this.armed(t)) return 'gun';
    return wanted >= 3 || cls >= 2 ? 'tranq' : 'taser';
  },
  stunned(p) { const t = p.target; if (!t) return false; return t.kind === 'me' ? ME.stunT > 0 || ME.drowsyT > 0 : ((G.players.get(t.id)?.stunUntil || 0) > G.t); },
  shootNL(p, mode, tp, d) {
    // 1) 경고 먼저 (같은 경찰은 20초에 한 번만 경고하고, 경고 뒤 1.6초는 쏘지 않는다)
    if (!p._warn || G.t - p._warn > 20) {
      p._warn = G.t; p.fireT = 1.6; p.aiming = true;
      if (p.char) p.char.say(mode === 'taser' ? '경찰이다! 멈춰! 안 멈추면 테이저건을 쏜다!' : '움직이지 마! 저항하면 마취총을 쏜다!', 3.2);
      return;
    }
    p.fireT = mode === 'taser' ? 4 : 6; p.act = 'shoot'; p.actT = 0;
    _v1.set(p.x, p.y + 1.45, p.z); _v2.set(tp.x - p.x, (tp.y + 1.2) - (p.y + 1.45), tp.z - p.z); const L = _v2.length() || 1; _v2.divideScalar(L);
    const hitW = rayColliders(_v1.x, _v1.y, _v1.z, _v2.x, _v2.y, _v2.z, L);
    const acc = mode === 'taser' ? clamp(0.85 - d * 0.05, 0.3, 0.85) : clamp(0.7 - d * 0.02, 0.3, 0.7);
    const hit = !hitW.c && Math.random() < acc * (tp.veh ? 0.5 : 1);
    const end = hit ? { x: tp.x, y: tp.y + 1.2, z: tp.z } : { x: tp.x + rnd(-1.5, 1.5), y: tp.y + rnd(0.3, 2), z: tp.z + rnd(-1.5, 1.5) };
    const mz = { x: p.x + Math.sin(p.yaw) * 0.5, y: p.y + 1.45, z: p.z + Math.cos(p.yaw) * 0.5 };
    showShot(mz, end, 'punch', hit ? 'dust' : 'dust');
    NET.send({ t: 'shot', n: 1, a: [mz.x, mz.y, mz.z], b: [end.x, end.y, end.z], w: 'pistol', i: 'dust' });
    if (!hit) { if (p.char) p.char.say(mode === 'taser' ? '빗나갔다! 다시 쏜다!' : '마취탄이 빗나갔다!', 2); return; }
    if (p.char) p.char.say(mode === 'taser' ? '명중! 수갑 채워!' : '마취 성공! 접근해서 확보한다!', 3);
    if (p.target.kind === 'me') STUN.hit(mode);
    else { const rp = G.players.get(p.target.id); if (rp) rp.stunUntil = G.t + (mode === 'taser' ? 4 : 10); notifyPlayer(p.target.id, { t: 'stun', k: mode }); }
  },
};
