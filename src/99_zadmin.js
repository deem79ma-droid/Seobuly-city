// @v 2026101901
// ================= 소리 보강 + 관리자 기능 추가 =================
// 이 파일 하나만 src 폴더에 추가하면 된다 (다른 파일은 안 건드림).
// [소리] 폰 스피커는 낮은 소리(200Hz 아래)를 거의 못 낸다 → 폭발·나무 쓰러짐이 안 들렸다.
//   · 폭발/나무/도끼질에 잘 들리는 중·고음 층을 덧입힘
//   · 동물이 맞으면 종류별 울음(합성음), 죽을 때는 길게
//   · 차가 맞거나 부딪히면 쇳소리
//   · 미사일 발사 로켓음 + 날아올 때 휘파람 소리
// [관리자] 검은 정장 켜고 끄기 · 머리 위 '👑 관리자' 표시 · 수류탄/시한폭탄/지뢰 무한
//   · 빠르고 높은 비행 (폰: ▲▼ 버튼, 조이스틱 끝까지 = 초고속) · 플레이어 골라서 추방/밴 (방장 포함)

// ---------- 소리 ----------
const SFX2 = {
  // 동물 → 울음 모양
  CRY: { dog: 'yelp', wolf: 'yelp', fox: 'yelp', cat: 'meow', cow: 'moo', moose: 'moo', camel: 'moo', hippo: 'moo', rhino: 'moo', giraffe: 'moo', pig: 'squeal', boar: 'squeal', horse: 'neigh', zebra: 'neigh', deer: 'neigh', sheep: 'bleat', goat: 'bleat', lion: 'growl', tiger: 'growl', bear: 'growl', polarbear: 'growl', panda: 'growl', elephant: 'trumpet', rabbit: 'squeak', squirrel: 'squeak', raccoon: 'squeak', badger: 'squeak', otter: 'squeak', crab: 'squeak', turtle: 'squeak' },
  RANGE: { explode: 600, tree: 90, chop: 60, metal: 70, missile: 450, whistle: 320, cry: 70 },
  extra(type, x, z, vol) {
    const c = AU.ctx; if (!c) return; const t = c.currentTime;
    const key = type.startsWith('cry') ? 'cry' : type; if (!(key in this.RANGE)) return;
    const s = AU.spatial(x, z, this.RANGE[key]); const v = s.v * vol; if (v < 0.01) return; const p = s.p, R = Math.random;
    const N = (d, dur, f, q, g, ty) => AU.noiseHit(t + d, dur, f, q, g * v, p, ty), T = (d, dur, f, f2, g, ty) => AU.tone(t + d, dur, f, f2, g * v, p, ty);
    switch (key) {
      case 'explode': // 폰에서도 들리는 '쾅' + 파편 튀는 소리
        N(0, 0.9, 1300, 0.6, 0.9, 'bandpass'); N(0, 0.25, 3600, 0.5, 0.5, 'highpass'); T(0, 0.55, 230, 70, 0.55, 'square');
        for (let i = 0; i < 7; i++) N(0.08 + i * (0.06 + R() * 0.08), 0.05, 2200 + R() * 2400, 2, 0.28, 'bandpass'); break;
      case 'tree': // 우지끈(갈라짐) → 삐걱 → 쿵
        for (let i = 0; i < 6; i++) N(i * (0.04 + R() * 0.03), 0.04, 2800 + R() * 1500, 1.5, 0.6, 'bandpass');
        T(0.15, 0.6, 330, 170, 0.22, 'sawtooth'); N(0.85, 0.5, 900, 0.7, 0.95, 'lowpass'); T(0.85, 0.3, 190, 70, 0.5, 'triangle'); N(0.85, 0.12, 2400, 1, 0.35, 'bandpass'); break;
      case 'chop': T(0, 0.07, 860, 420, 0.45, 'triangle'); N(0, 0.06, 2300, 2, 0.4, 'bandpass'); break;
      case 'metal': // 쾅! 하는 쇳소리
        T(0, 0.12, 300, 120, 0.4, 'square'); N(0, 0.12, 2800, 1.5, 0.6, 'bandpass'); T(0, 0.28, 1250 + R() * 120, 1180, 0.22, 'square'); T(0, 0.38, 1730 + R() * 150, 1650, 0.16, 'triangle'); break;
      case 'missile': // 점화 → 로켓 분사
        N(0, 0.12, 4200, 0.5, 0.7, 'highpass'); N(0, 1.5, 1100, 0.6, 1.0, 'bandpass'); T(0, 0.9, 170, 720, 0.33, 'sawtooth'); break;
      case 'whistle': T(0, 1.4, 2300, 620, 0.26, 'sine'); T(0, 1.4, 2330, 640, 0.12, 'triangle'); break;
      case 'cry': this.cry(type.slice(4), T, N, R); break;
    }
  },
  cry(sh, T, N, R) {
    const dead = sh.endsWith('!'); if (dead) sh = sh.slice(0, -1); const L = dead ? 2.2 : 1, k = 0.9 + R() * 0.2;
    switch (sh) {
      case 'yelp': T(0, 0.12 * L, 1100 * k, 600 * k, 0.5, 'sawtooth'); T(0.16 * L, 0.18 * L, 1000 * k, 420 * k, 0.45, 'sawtooth'); break;
      case 'meow': T(0, 0.22 * L, 620 * k, 920 * k, 0.32, 'sawtooth'); T(0.22 * L, 0.3 * L, 920 * k, 480 * k, 0.32, 'sawtooth'); break;
      case 'moo': T(0, 0.7 * L, 270 * k, 185 * k, 0.45, 'sawtooth'); T(0, 0.7 * L, 540 * k, 370 * k, 0.2, 'square'); break;
      case 'squeal': for (let i = 0; i < 5 * L; i++) T(i * 0.06, 0.06, (i % 2 ? 1400 : 950) * k, (i % 2 ? 1100 : 800) * k, 0.3, 'square'); break;
      case 'neigh': for (let i = 0; i < 8 * L; i++) T(i * 0.06, 0.07, (i % 2 ? 860 : 720) * k * (1 - i * 0.025), (i % 2 ? 760 : 640) * k * (1 - i * 0.025), 0.32, 'sawtooth'); break;
      case 'bleat': for (let i = 0; i < 6 * L; i++) T(i * 0.07, 0.08, (i % 2 ? 530 : 450) * k, (i % 2 ? 500 : 430) * k, 0.3, 'sawtooth'); break;
      case 'growl': N(0, 0.7 * L, 520, 3, 0.6, 'bandpass'); T(0, 0.7 * L, 200 * k, 120 * k, 0.5, 'sawtooth'); T(0, 0.7 * L, 400 * k, 240 * k, 0.25, 'square'); break;
      case 'trumpet': T(0, 0.6 * L, 600 * k, 860 * k, 0.35, 'square'); T(0, 0.6 * L, 900 * k, 1260 * k, 0.15, 'sawtooth'); break;
      case 'squeak': T(0, 0.08, 1800 * k, 2400 * k, 0.3, 'square'); T(0.1, 0.08 * L, 1700 * k, (dead ? 900 : 2300) * k, 0.25, 'square'); break;
      default: T(0, 0.15 * L, 880 * k, 440 * k, 0.3, 'square'); T(0.18, 0.15 * L, 660 * k, 330 * k, 0.3, 'square'); // 로봇 삐빅
    }
  },
};
{
  const _sfx0 = sfx;
  sfx = function (type, x, z, vol = 1) { _sfx0(type, x, z, vol); try { SFX2.extra(String(type), x, z, vol); } catch (e) { } };
}
// 동물이 맞으면 울음 (같은 동물은 0.35초에 한 번) · 죽으면 길게
{
  const _dd0 = dealDamage;
  dealDamage = function (tg, amt, from, opts) {
    const a = tg && tg.kind === 'animal' ? ANIMALS[tg.id] : null, alive = a && a.state !== 'dead';
    const r = _dd0.apply(this, arguments);
    try {
      if (alive && amt > 0 && (G.t > (a._cryT || 0) || a.state === 'dead')) {
        a._cryT = G.t + 0.35; const sh = SFX2.CRY[a.kind] || 'robot';
        sfx('cry_' + sh + (a.state === 'dead' ? '!' : ''), a.x, a.z, a.state === 'dead' ? 1 : 0.85);
      }
    } catch (e) { }
    return r;
  };
}
// 차가 맞거나 부딪히면 쇳소리 (같은 차는 0.12초에 한 번)
{
  const _vd0 = Vehicle.prototype.damage;
  Vehicle.prototype.damage = function (amt, by) {
    const was = this.dead; const r = _vd0.apply(this, arguments);
    try { if (!was && amt >= 4 && this.kind !== 'horse' && G.t > (this._mT || 0)) { this._mT = G.t + 0.12; sfx('metal', this.x, this.z, clamp(0.35 + amt / 120, 0.35, 1)); } } catch (e) { }
    return r;
  };
}
// 미사일: 발사(모든 사람에게 들림) + 가까이 날아오면 휘파람
{
  const _ms0 = MISSILE.spawn, _mt0 = MISSILE.tick;
  MISSILE.spawn = function (o) { const had = this.list.some(m => m.id === o.id); const r = _ms0.apply(this, arguments); if (!had && o) sfx('missile', o.x, o.z, 1); return r; };
  MISSILE.tick = function (dt) {
    const r = _mt0.apply(this, arguments);
    for (const g of this.list) { if (g._wh || g.age < 0.3) continue; if (Math.hypot(g.x - AU.listener.x, g.z - AU.listener.z) < 260) { g._wh = 1; sfx('whistle', g.x, g.z, 1); } }
    return r;
  };
}

// ---------- 관리자 ----------
const ADM2 = {
  NADES: ['grenade', 'tbomb', 'mine'],
  prevInv: null, suit: true, tag: null, pb: null,
};
{
  const _enter0 = ADMIN.enter, _exit0 = ADMIN.exit, _tick0 = ADMIN.adminTick, _panel0 = ADMIN.panel, _granted0 = ADMIN.onHostGranted;
  ADMIN.enter = function () {
    ADM2.prevInv = {}; for (const k of ADM2.NADES) ADM2.prevInv[k] = ME.inv[k] | 0; ADM2.suit = true;
    return _enter0.apply(this, arguments);
  };
  ADMIN.exit = function () {
    const r = _exit0.apply(this, arguments);
    if (ADM2.prevInv) { for (const k of ADM2.NADES) ME.inv[k] = ADM2.prevInv[k]; ADM2.prevInv = null; UI.updateInv && UI.updateInv(); }
    if (ME.char && ADM2.tag) { ME.char.setName(null); ADM2.tag = null; }
    ADM2.pb = null; return r;
  };
  ADMIN.adminTick = function (dt) {
    const r = _tick0.apply(this, arguments);
    // 폭탄 3종 무한
    let ch = false; for (const k of ADM2.NADES) if ((ME.inv[k] | 0) < 99) { ME.inv[k] = 99; ch = true; } if (ch && UI.updateInv) UI.updateInv();
    // 머리 위 관리자 표시
    const want = this.ready ? '👑 관리자' : null;
    if (ME.char && ADM2.tag !== want) { ADM2.tag = want; ME.char.setName(want, '#ff3b3b'); }
    // 방장 권한 받은 뒤 밴 실행
    if (ADM2.pb) { if (G.isHost) { const b = ADM2.pb; ADM2.pb = null; ADM2.doBan(b.id, b.name, b.ban); } else if (G.t > ADM2.pb.until) { ADM2.pb = null; toast('⚠ 방장 권한을 못 받아서 밴하지 못했다'); } }
    return r;
  };
  ADMIN.onHostGranted = function () { const r = _granted0.apply(this, arguments); if (ADM2.pb && G.isHost) { const b = ADM2.pb; ADM2.pb = null; ADM2.doBan(b.id, b.name, b.ban); } return r; };
  // 관리자 패널에 항목 추가
  ADMIN.panel = function () {
    const om = UI.openMenu;
    UI.openMenu = function (title, sub, items, o) {
      UI.openMenu = om;
      try {
        const fly = items.find(it => it.t === '비행'); if (fly) fly.d = 'PC: Space 상승 · C 하강 · Shift 초고속 / 폰: ▲▼ 버튼 · 조이스틱 끝까지 = 초고속';
        const at = Math.max(0, items.findIndex(it => it.t === '이동 속도') + 1);
        items.splice(at, 0,
          { ic: '🕴️', t: '검은 정장', p: ADM2.suit ? 'ON' : 'OFF', d: '관리자 전용 검은 정장 + 선글라스', stay: true, fn: () => { ADM2.setSuit(!ADM2.suit); return true; } },
          { ic: '💣', t: '수류탄·시한폭탄·지뢰 무한', p: '∞', d: 'PC: B 수류탄 · N 시한폭탄 · O 지뢰 / 폰: ⋯ 메뉴', stay: true, fn: () => { toast('💣 관리자는 폭탄 3종이 항상 무한'); return true; } },
        );
        const bi = items.findIndex(it => it.t === '상대 밴 (재입장 차단)');
        items.splice(bi < 0 ? items.length - 1 : bi + 1, 0,
          { ic: '🎯', t: '골라서 추방 / 밴 (방장 포함)', p: '', dis: !G.online, disMsg: '혼자 플레이 중', fn: () => { setTimeout(() => ADM2.banMenu(), 30); } });
      } catch (e) { console.warn(e); }
      return om.call(UI, title, sub, items, o);
    };
    try { return _panel0.apply(this, arguments); } finally { UI.openMenu = om; }
  };
  // 빠르고 높게 나는 비행
  ADMIN.flyStep = function (dt, dx, dz, mag) {
    const boost = !!(KEYS['shift'] || KEYS['ShiftLeft'] || INP.touchRun || (IS_TOUCH && INP.joyMag > 0.92));
    const sp = (boost ? 150 : 40) * ((ME.speedMul || 1) > 1 ? 1.5 : 1);
    ME.vx = damp(ME.vx, dx * sp * mag, 4, dt); ME.vz = damp(ME.vz, dz * sp * mag, 4, dt);
    const up = (KEYS[' '] || INP.heliUp || INP.brake ? 1 : 0) - (KEYS['c'] || KEYS['control'] || INP.heliDown ? 1 : 0); INP.jump = false;
    ME.vy = damp(ME.vy, up * (boost ? 90 : 35), 5, dt);
    ME.x += ME.vx * dt; ME.z += ME.vz * dt; ME.y = Math.min(ME.y + ME.vy * dt, 3000);
    const gy = groundHeight(ME.x, ME.z, ME.y + 0.5); if (ME.y < gy) { ME.y = gy; ME.vy = Math.max(0, ME.vy); }
    ME.grounded = false; ME.swim = false; ME.spd = Math.hypot(ME.vx, ME.vz);
    if (ME.spd > 0.3) ME.yaw = dampAng(ME.yaw, Math.atan2(ME.vx, ME.vz), 12, dt);
  };
}
Object.assign(ADM2, {
  setSuit(on) {
    if (!ADMIN.on) return; this.suit = on; const base = ADMIN.prev ? ADMIN.prev.outfit : ME.outfit;
    ME.outfit = Object.assign({}, on ? Object.assign({}, base, ADMIN_SUIT) : base, { mask: ME.outfit.mask });
    if (ME.char) ME.char.setOutfit(ME.outfit); NET.send({ t: 'outfit', o: ME.outfit }); sfx('ui'); toast(on ? '🕴️ 검은 정장 착용' : '평상복으로 갈아입었다');
  },
  banMenu() {
    const ps = [...G.players.values()];
    if (!ps.length) { toast('다른 플레이어가 없다'); return; }
    const items = [];
    for (const o of ps) {
      const host = G.hostId === o.id && !G.isHost, nm = (o.name || '???') + (host ? ' (방장)' : '');
      items.push({ ic: '⛔', t: nm + ' 밴', p: '', d: host ? '방장 권한을 먼저 가져온 뒤 밴한다' : '재입장 차단', fn: () => this.ban(o.id, o.name, true) });
      items.push({ ic: '👢', t: nm + ' 추방', p: '', fn: () => this.ban(o.id, o.name, false) });
    }
    UI.openMenu('🎯 골라서 추방 / 밴', '관리자는 방장도 밴할 수 있다', items);
  },
  ban(id, name, ban) {
    if (!ADMIN.on || !id) return;
    if (G.isHost) { this.doBan(id, name, ban); return; }
    // 방장이 아니면: 서명 인증으로 방장 권한부터 가져오고(옛 방장은 손님이 됨) → 그다음 밴
    this.pb = { id, name, ban, until: G.t + 30 }; NET.send({ t: 'admClaim' }); toast('👑 방장 권한 가져오는 중… 받는 즉시 ' + (ban ? '밴' : '추방') + '한다');
  },
  doBan(id, name, ban) {
    if (ban) { BANS.add(id); saveBans(); }
    const c = NET.conns.find(c => c.pid === id || c.helloId === id);
    if (c) { c.admin = false; NET.kick(c, ban); }
    toast((ban ? '⛔ 밴: ' : '👢 추방: ') + (name || id) + (c ? '' : ban ? ' (다시 들어오면 막힌다)' : ' (지금 연결 없음)'));
  },
});
// 폰: 비행 중에는 ▲상승 ▼하강 버튼 표시 (재장전 버튼은 숨김 — 관리자는 탄약 자동 충전)
{
  const _ut0 = UI.updateTouch;
  UI.updateTouch = function () {
    const r = _ut0.apply(this, arguments);
    try { const B = this.touchBtns; if (B && B.hUp && ME.fly && !ME.vehicle) { B.hUp.style.display = ''; B.hDn.style.display = ''; if (B.rel) B.rel.style.display = 'none'; } } catch (e) { }
    return r;
  };
}
// 저장할 때는 관리자 무한 폭탄 대신 원래 개수로
{
  const _sv0 = saveGame;
  saveGame = function () {
    if (!(ADMIN.on && ADM2.prevInv)) return _sv0.apply(this, arguments);
    const keep = {}; for (const k of ADM2.NADES) { keep[k] = ME.inv[k]; ME.inv[k] = ADM2.prevInv[k]; }
    try { return _sv0.apply(this, arguments); } finally { for (const k of ADM2.NADES) ME.inv[k] = keep[k]; }
  };
}
