// @v 2026101410

// ================= LAW (체포/감옥/출소카드) + ADMIN 특권 =================
const BANS = new Set(); try { for (const b of JSON.parse(localStorage.getItem('sbc3d_bans') || '[]')) BANS.add(b); } catch (e) { }
function saveBans() { try { localStorage.setItem('sbc3d_bans', JSON.stringify([...BANS])); } catch (e) { } }
const ADMIN_SUIT = { top: 'suit', topColor: '#15151a', bottom: 'slacks', bottomColor: '#15151a', shoes: '#0c0c0c', glasses: 'sunglasses', hat: 'none', beard: 'none' };
const COP_ADMIN = ['관리자 님입니까? 즉시 풀어드리겠습니다!', '관리자 님이셨군요! 바로 풀어드리겠습니다!', '충성! 관리자 님, 즉시 풀어드리겠습니다!'];
const DOC_ADMIN = ['관리자 님입니까? 즉시 치료해드리겠습니다!', '관리자 님! 바로 치료해드리겠습니다!'];

Object.assign(ADMIN, {
  prev: null, bonus: 0,
  async preAuth() { try { const el = $('#admIn'); const pw = el && el.value; if (el) el.value = ''; if (!pw) return; const r = await this.tryPw(pw); if (r.sk) { this.sk = r.sk; this.pre = true; } else { const t = r.locked ? this.lockText() : `❌ 비밀번호가 틀렸어요 (남은 시도 ${r.left}회)`; this.lobbyMsg('err', t); toastLater(t); this.lockUI(); } } catch (e) { } },
  autoLogin() { if (this.pre && this.sk && !this.on) this.enter(); },
  enter() {
    this.on = true; CINE_EV.admin(); this.prev = { outfit: Object.assign({}, ME.outfit), money: ME.money };
    if (ME.char) { ME.outfit = Object.assign({}, ME.outfit, ADMIN_SUIT); ME.char.setOutfit(ME.outfit); NET.send({ t: 'outfit', o: ME.outfit }); }
    for (const w of WEAPON_ORDER) ME.weapons[w] = 1; ME.money = 999999999999; UI.updateWeapon && UI.updateWeapon();
    this.announce(); this.beginProgress();
  },
  // ---- 진입 진행 표시: 진입 중(스피너) → 완료 + 관리자 배지 ----
  status(kind, text, sub) {
    let el = $('#admStatus'); if (!el) { el = document.createElement('div'); el.id = 'admStatus'; document.body.appendChild(el); }
    clearTimeout(this._stT); el.className = kind; el.innerHTML = (kind === 'busy' ? '<span class="spin"></span>' : '') + '<div><b></b>' + (sub ? '<small></small>' : '') + '</div>';
    el.querySelector('b').textContent = text; if (sub) el.querySelector('small').textContent = sub; el.style.display = 'flex';
    if (kind !== 'busy') this._stT = setTimeout(() => { el.style.display = 'none'; if (window.closeShare) {} }, kind === 'ok' ? 4200 : 3500);
  },
  hideStatus() { const el = $('#admStatus'); if (el) el.style.display = 'none'; if (window.closeShare) {} clearTimeout(this._stT); },
  lobbyMsg(kind, text) { const el = $('#admMsg'); if (!el) return; el.className = kind || ''; el.innerHTML = (kind === 'busy' ? '<span class="spin"></span>' : '') + '<span></span>'; el.querySelector('span:last-child').textContent = text || ''; },
  beginProgress() {
    this.pending = true; this.ready = false; clearTimeout(this._pT);
    const needHost = G.online && !G.isHost;
    this.status('busy', '관리자 모드 진입 중…', needHost ? '서명 인증 · 방장 권한 넘겨받는 중' : '관리자 권한 적용 중');
    if (!needHost) this._pT = setTimeout(() => this.finish(true), 700);
    else this._pT = setTimeout(() => this.finish(false), 20000);
  },
  finish(hostOk) {
    if (!this.on || !this.pending) return; this.pending = false; this.ready = true; clearTimeout(this._pT);
    this.status('ok', '👑 관리자 모드 완료', hostOk ? (G.online ? '이 방의 방장 · 체력 무한 · 무한 돈·탄약 · 체포 면제' : '체력 무한 · 무한 돈·탄약 · 체포 면제') : '방장 권한은 아직 못 받았어요 (관리자 기능은 사용 가능)');
    sfx('levelup'); UI.updateHud && G.started && UI.updateHud();
  },
  onHostGranted() { if (!this.on || !this.sk) return; G.adminId = ME.id; if (this.pending) this.finish(true); }, // 비번으로 로그인한 본인만
  announce() {
    if (!G.online) return;
    if (G.isHost) { G.adminId = ME.id; NET.send({ t: 'admin', aid: ME.id }); }
    else if (NET.helloSent) NET.send({ t: 'admClaim' }); // 방장이 nonce를 보내면 서명으로 증명 → 자동으로 방장 권한 이전
  },
  exit() {
    this.on = false; this.sk = null; this.pre = false; ME.god = false; ME.fly = false; ME.speedMul = 1;
    if (this.prev) { ME.outfit = this.prev.outfit; if (ME.char) { ME.char.setOutfit(ME.outfit); NET.send({ t: 'outfit', o: ME.outfit }); } ME.money = Math.min(ME.money, Math.max(this.prev.money, 50000)); }
    if (G.adminId === ME.id) { G.adminId = null; NET.send({ t: 'admin', aid: null }); }
    this.pending = false; this.ready = false; clearTimeout(this._pT); this.hideStatus(); toast('🔒 관리자 모드 OFF');
  },
  // ----- 방장 쪽: 관리자 증명 요청/검증 -----
  // 방장 쪽 시도 제한: 피어별로 서명 인증 실패를 세고 5회면 1시간 거부 (localStorage에도 저장)
  peerFails() { if (!this._pf) { try { this._pf = JSON.parse(localStorage.getItem('sbc3d_adm_peerfail') || '{}') || {}; } catch (e) { this._pf = {}; } } const now = Date.now(); for (const k in this._pf) if (this._pf[k].until && now >= this._pf[k].until) delete this._pf[k]; return this._pf; },
  savePeerFails() { try { localStorage.setItem('sbc3d_adm_peerfail', JSON.stringify(this._pf || {})); } catch (e) { } },
  peerBlocked(pid) { const f = pid && this.peerFails()[pid]; return !!(f && f.until && Date.now() < f.until); },
  challenge(conn, banned) {
    if (!G.isHost || !this.enabled() || !conn || conn.chal) return;
    if (this.peerBlocked(conn.pid)) { if (banned) NET.kick(conn, true); return; }
    conn.chal = randHex(32); conn.chalBan = !!banned; clearTimeout(conn.chalT);
    conn.chalT = setTimeout(() => { if (conn.chal) { conn.chal = null; if (conn.chalBan) NET.kick(conn, true); } }, 15000);
    try { conn.send({ t: 'admChal', n: conn.chal, h: ME.id, r: G.room, f: ME.id }); } catch (e) { }
  },
  async onProof(m, conn) {
    if (!G.isHost || !conn || !conn.chal || !conn.pid) return; const n = conn.chal; conn.chal = null; clearTimeout(conn.chalT);
    if (this.peerBlocked(conn.pid)) { try { conn.send({ t: 'chat', m: '🔒 관리자 인증 시도 초과 — 1시간 동안 거부됩니다', sys: 1 }); } catch (e) { } if (conn.chalBan) NET.kick(conn, true); return; }
    const ok = await ACRYPTO.verify(ADMIN_PUB, m.s, `sbc3d-admin-v2|${G.room}|${ME.id}|${conn.pid}|${n}`);
    if (!ok) {
      const pf = this.peerFails(), f = pf[conn.pid] || (pf[conn.pid] = { n: 0, until: 0 }); f.n++; if (f.n >= 5) f.until = Date.now() + 3600e3; this.savePeerFails();
      try { conn.send({ t: 'chat', m: f.until ? '🔒 관리자 인증 5회 실패 — 1시간 동안 거부됩니다' : `⚠ 관리자 인증 실패 (남은 시도 ${5 - f.n}회)`, sys: 1 }); } catch (e) { }
      if (conn.chalBan) NET.kick(conn, true); return;
    }
    if (this.peerFails()[conn.pid]) { delete this._pf[conn.pid]; this.savePeerFails(); }
    conn.admin = true;
    if (this.on && G.adminId === ME.id) { try { conn.send({ t: 'chat', m: '👑 이 방은 이미 관리자가 방장입니다', sys: 1 }); } catch (e) { } return; }
    // 여기까지 왔다 = 상대(conn.pid)가 관리자 개인키로 이 방·이 순간의 nonce에 서명했다(검증 완료) → 그 사람에게만 방장 이전.
    // (예전 임시 수정은 '방장 쪽'이 관리자인지 검사해서, 진짜 관리자가 들어와도 이전이 안 됐음)
    NET.transferHostTo(conn);
  },
  // ----- 관리자 쪽: nonce에 서명만 돌려준다 (비번/개인키는 전송하지 않음) -----
  async prove(m, conn) {
    if (!this.on || !this.sk || conn !== NET.hostConn) return;
    const sig = await ACRYPTO.sign(this.sk, `sbc3d-admin-v2|${m.r}|${m.h}|${ME.id}|${m.n}`);
    try { conn.send({ t: 'admProof', s: sig, f: ME.id }); } catch (e) { }
  },
  // 관리자 표시는 '지금 방장'이 보낸 것만 믿는다. 나를 관리자로 지정하는 메시지는 내가 실제로 로그인한 경우에만 받아들인다.
  onAdminMsg(m, conn) {
    if (G.isHost || (conn && conn !== NET.hostConn)) return;
    const aid = m.aid || null;
    if (aid === ME.id) { if (this.on && this.sk) this.onHostGranted(); else G.adminId = null; return; }
    const was = G.adminId; G.adminId = aid; if (aid && aid !== was) announce('👑 관리자 입장', '방장 권한이 관리자에게 이전되었습니다');
    for (const rp of G.players.values()) refreshRemoteName(rp);
  },
  hostPower() { return G.adminId ? (G.adminId === ME.id && this.on) : G.isHost; },
  kickOthers(ban) {
    let n = 0;
    for (const c of NET.conns.slice()) {
      if (c.admin || (c.pid && c.pid === G.adminId)) continue; if (G.adminId && G.adminId !== ME.id && !c.pid) continue;
      NET.kick(c, ban); n++;
    }
    toast(n ? (ban ? '⛔ 밴했다' : '👢 추방했다') : '대상이 없다');
  },
  freeOther() { const ps = [...G.players.values()].filter(o => o.jail); if (!ps.length) { toast(G.players.size ? '수감 중인 플레이어가 없다' : '다른 플레이어가 없다'); return; } for (const o of ps) NET.send({ t: 'free', to: o.id }); toast('🔓 ' + ps.map(o => o.name).join(', ') + ' 무료 석방'); },
  adminTick(dt) {
    ME.money = 999999999999;
    this._u = (this._u || 0) - dt; const refresh = this._u <= 0; if (refresh) this._u = 0.6;
    for (const w of WEAPON_ORDER) { ME.weapons[w] = 1; const W = WEAPONS[w]; if (!W.melee) { ME.ammo[w] = 999; if (ME.reloadT <= 0 || w !== ME.weapon) ME.mag[w] = W.mag; } }
    if (refresh && UI.updateWeapon) UI.updateWeapon();
    if (ME.wanted) { ME.wanted = 0; ME.wantedCool = 0; UI.updateStars(); }
    for (const p of PEDS) {
      if (p.state === 'dead' || p.state === 'parked') continue; const d = Math.hypot(p.x - ME.x, p.z - ME.z);
      if (p.kind === 'police' && d < 60) {
        if (p.state === 'fight' && p.target && p.target.kind === 'me') { p.state = 'idle'; p.target = null; p.timer = 4; }
        if (d < 14 && G.t > (p._as || 0)) { p._as = G.t + 12; if (p.char) p.char.say(pick(COP_ADMIN), 4); }
      }
      if (p.kind === 'medic' && d < 14 && ME.hp < 100 && G.t > (p._as || 0)) { p._as = G.t + 8; ME.hp = 100; if (p.char) p.char.say(pick(DOC_ADMIN), 4); toast('🧑‍⚕️ 치료 완료'); }
    }
    if (ME.dead) {} 
  },
});

const LAW = {
  arrestT: 0, hud: null, built: false, esc: null,
  build() {
    this.built = true;
    const h = document.createElement('div'); h.id = 'jailHud'; h.className = 'panel'; h.style.cssText = 'position:fixed;top:92px;left:50%;transform:translateX(-50%);padding:10px 18px;border-radius:12px;font-size:15px;z-index:20;display:none;text-align:center;pointer-events:none'; document.body.appendChild(h); this.hud = h;
  },
  nearestPrison(x, z) { let best = null, bd = 1e9; for (const pr of PRISONS) { const d = Math.hypot(pr.gx - x, pr.z0 - z); if (d < bd) { bd = d; best = pr; } } return best; },
  nearestPolice() { let best = null, bd = 1e9; for (const f of FACILITIES) if (f.type === 'police') { const d = Math.hypot(f.x - ME.x, f.z - ME.z); if (d < bd) { bd = d; best = f; } } return best; },
  cellOf(j) { const pr = j && PRISONS[j.pr]; return pr ? pr.cells[j.cell] : null; },
  putInCell(c) { ME.x = c.x; ME.z = c.z; ME.y = groundHeight(c.x, c.z) + 0.05; ME.vx = ME.vz = ME.vy = 0; ME.fallTop = null; ME.yaw = Math.PI; },
  arrest() {
    if (ADMIN.on || ME.jail) { if (ADMIN.on) { ME.wanted = 0; UI.updateStars(); } return; } // 관리자는 체포 면제
    const a = anchorOf(ME); const pr = this.nearestPrison(a.x, a.z);
    INTERIOR.dispose(); INTERIOR.clearRoof(); if (ME.vehicle) exitVehicle(true); if (TAXI.cab) TAXI.dispose(true);
    const stars = ME.wanted; const wr = ME.warrant; const s = LAW._courtS ?? Math.max(60, stars * 60, wr ? wr.s : 0, Math.ceil(JOBS.record));
    if (LAW._courtS === undefined && COURT.intercept(s)) return; // 먼저 법원에서 재판 // 범죄 기록(형량)이 있으면 그만큼 복역 // 신고 수사로 정해진 형량이 있으면 그 형량
    ME.wanted = 0; ME.wantedCool = 0; UI.updateStars(); ME.dance = -1; ME.sitBench = null; ME.weapon !== 'fist' && selectWeapon('fist');
    if (!pr) { toast('🚔 체포됐지만 근처에 교도소가 없어 훈방됐다'); return; }
    const ci = hashStr(ME.id + ':' + pr.id) % pr.cells.length;
    ME.jail = { t: s, total: s, pr: pr.id, cell: ci, escT: 0, escCool: 0, fails: 0 };
    this.putInCell(pr.cells[ci]); INMATE.start(); /* 수감 = 죄수복 */ setTimeout(() => CINE_EV.jail(pr, s), 120); this.penalize(s);
    announce('🚔 체포!', `${pr.name} ${ci + 1}번 감방 · 형량 ${s}초${wr ? ' (신고 사건 · ' + wr.v + ')' : ''}`); NET.send({ t: 'chat', m: `🚔 ${ME.name} 체포 → ${pr.name} 수감 (형량 ${s}초)`, sys: 1 }); sfx('error');
  },
  // 수감될 때: 총기·수류탄 압수 + 벌금 (형량에 비례 · 들고 있는 현금의 10~50%)
  penalize(s) {
    const lost = [];
    for (const w of WEAPON_ORDER) if (ME.weapons[w] && !WEAPONS[w].melee) { delete ME.weapons[w]; ME.ammo[w] = 0; ME.mag[w] = 0; lost.push(WEAPONS[w].name); }
    if ((ME.inv.grenade | 0) > 0) { lost.push(`수류탄 ${ME.inv.grenade | 0}개`); ME.inv.grenade = 0; }
    if (ME.weapon !== 'fist' && !ME.weapons[ME.weapon]) selectWeapon('fist');
    const fine = Math.floor(Math.max(0, ME.money) * clamp(0.1 + s / 1200, 0.1, 0.5)); if (fine > 0) ME.money -= fine;
    if (UI.buildHotbar) UI.buildHotbar(); if (UI.updateWeapon) UI.updateWeapon(); if (UI.updateInv) UI.updateInv();
    const parts = []; if (lost.length) parts.push('압수: ' + lost.join(', ')); if (fine > 0) parts.push('벌금 ' + fmtMoney(fine));
    if (parts.length) { const t = '🚔 ' + parts.join(' · '); setTimeout(() => toast(t, 5000), 1500); UI.chatLine(null, t); }
    saveGame();
  },
  // 저장: 수배·남은 형기·재판 중 구형·체포 영장 → 새로고침/재접속해도 그대로
  save() {
    const w = ME.warrant, j = ME.jail ? Math.ceil(ME.jail.t) : (COURT.pending ? COURT.pending.s : 0);
    return { w: ME.wanted | 0, j: Math.max(0, j | 0), inm: INMATE.on ? 1 : 0, wr: w && w.until > G.t ? { s: w.s | 0, left: Math.ceil(w.until - G.t), v: w.v || '' } : null };
  },
  restore(o) {
    if (!o || typeof o !== 'object' || ADMIN.on) return;
    const j = clamp(+o.j || 0, 0, 3600), w = clamp(+o.w | 0, 0, 5);
    if (o.wr && +o.wr.left > 0) ME.warrant = { s: clamp(+o.wr.s || 0, 0, 900), until: G.t + Math.min(900, +o.wr.left), v: cleanText(o.wr.v, 20) };
    if (j > 0) {
      const pr = this.nearestPrison(ME.x, ME.z);
      if (pr) { if (!this.built) this.build(); const ci = hashStr(ME.id + ':' + pr.id) % pr.cells.length; ME.jail = { t: j, total: j, pr: pr.id, cell: ci, escT: 0, escCool: 0, fails: 0 }; this.putInCell(pr.cells[ci]); INMATE.start(); ME.wanted = 0; UI.updateStars(); announce('🔒 남은 형기', `${pr.name} · ${j}초 — 나갔다 들어와도 형기는 그대로다`); return; }
    }
    if (o.inm && JOBS.criminal()) INMATE.start(); // 탈옥수는 새로고침해도 죄수복 그대로
    if (w > 0) { ME.wanted = w; ME.wantedCool = 0; UI.updateStars(true); setTimeout(() => toast(`🚨 수배 ★${w} 그대로 — 다시 접속해도 경찰은 잊지 않는다`, 4500), 1200); }
  },
  release(msg) {
    if (!ME.jail) return; const pr = PRISONS[ME.jail.pr]; ME.jail = null; INMATE.end(); // 정식 출소(형기 만료·출소카드) = 사복 반환
    JOBS._spotCool = G.t + 90; // 출소 직후 90초는 교도소 앞 경찰이 바로 다시 수배하지 않는다
    const r = pr ? pr.release : { x: 30, z: 30 }; ME.x = r.x + rnd(-1.2, 1.2); ME.z = r.z; ME.y = groundHeight(ME.x, ME.z) + 0.1; ME.vx = ME.vz = ME.vy = 0; ME.fallTop = null; ME.wanted = 0; UI.updateStars(); ME.yaw = Math.PI; CAM.yaw = Math.PI;
    const rr = resolveCircle(ME.x, ME.z, 0.35, ME.y, 1.8); ME.x = rr.x; ME.z = rr.z; G.godT = G.t + 3; toast(msg || '🔓 출소했다'); announce('🔓 출소', pr ? pr.name + ' 정문' : ''); setTimeout(() => CINE_EV.release(pr), 150); sfx('levelup');
    NET.send({ t: 'chat', m: `🔓 ${ME.name} 출소`, sys: 1 });
  },
  // 감방 문 앞에서 E: 탈옥 시도 (3초, 약 25% 성공) — 성공하면 내 화면에서만 감방 문·정문이 열리고 수배 ★3
  interact() {
    const j = ME.jail; const c = this.cellOf(j); const card = ME.inv.card | 0;
    if (card > 0) return { label: `🪪 출소카드 사용 (보유 ${card}장)`, key: 'E', fn: () => { ME.inv.card--; this.release(JOBS.record > 0 ? `🪪 출소카드로 출소 — 남은 형량 ${Math.ceil(JOBS.record)}초는 기록에 남는다 · 90초 뒤부터는 경찰이 알아보면 다시 잡힌다` : '🪪 출소카드로 즉시 출소했다'); } };
    if (c && Math.hypot(ME.x - c.dx, ME.z - (c.dz + 0.6)) < 1.7) {
      if (j.escT) return { label: '⛓️ 자물쇠 따는 중…', key: 'E', fn: () => { } };
      if (G.t < j.escCool) return { label: `⛓️ 탈옥 시도 (교도관 경계 중 ${Math.ceil(j.escCool - G.t)}초)`, key: 'E', fn: () => toast('🚨 교도관이 지켜보고 있다') };
      const pen = 30 * ((j.fails | 0) + 1); return { label: `⛓️ 탈옥 시도 (성공 25% · 성공하면 수배 ★3 · 실패하면 형량 +${pen}초)`, key: 'E', fn: () => { j.escT = G.t + 3; toast('⛓️ 자물쇠를 따는 중… (3초간 문 앞에 있어야 한다)', 2500); sfx('ui'); } };
    }
    return null;
  },
  escapeResolve() {
    const j = ME.jail; const pr = PRISONS[j.pr]; const c = this.cellOf(j); j.escT = 0;
    if (Math.random() < 0.25 || ME.forceEscape) {
      ME.jail = null; removeCollider(c.doorCol); removeCollider(pr.gateCol); pr.gateMesh.visible = false;
      this.esc = { pr, c, until: G.t + 75 };
      addWanted(3); JOBS.crime('escape'); announce('🚨 탈옥 성공!', '정문이 열렸다 — 수배 ★3, 경찰이 쫓아온다!'); CINE_EV.escape(); NET.send({ t: 'chat', m: `🚨 ${ME.name} 탈옥! (${pr.name})`, sys: 1 }); sfx('error');
    } else { j.fails = (j.fails | 0) + 1; const pen = 30 * j.fails, cool = [0, 60, 120, 240][Math.min(3, j.fails)]; j.t += pen; j.escCool = G.t + cool; toast(`❌ 탈옥 실패 — 교도관에게 들켰다! 형량 +${pen}초 · ${cool}초 동안 감시 강화`, 3200); sfx('error'); CAM.shake = 0.3; } // 실패할수록 형량·감시가 늘어난다
  },
  restoreDoors() {
    const E = this.esc; if (!E) return; this.esc = null;
    const re = (col) => { const n = addCollider(col.x0, col.z0, col.x1, col.z1, col.y1, col.type, col.ref, col.y0); return n; };
    E.c.doorCol = re(E.c.doorCol); E.pr.gateCol = re(E.pr.gateCol); E.pr.gateMesh.visible = true;
  },
  tick(dt) {
    if (!G.started || !ME.char) return; if (!this.built) this.build();
    if (ME.trial) { COURT.tick(); return; }
    for (const rp of G.players.values()) refreshRemoteName(rp);
    if (ADMIN.on) ADMIN.adminTick(dt);
    if (this.esc) { const E = this.esc, pr = E.pr; const inside = ME.x > pr.x0 && ME.x < pr.x1 && ME.z > pr.z0 && ME.z < pr.z1; if ((G.t > E.until && !inside) || G.t > E.until + 60 || ME.jail) this.restoreDoors(); }
    if (ME.jail) {
      const j = ME.jail; ME.hp = Math.max(ME.hp, 100); ME.dead = false; if (ADMIN.on) { this.release('👑 관리자는 수감되지 않는다'); return; }
      const c = this.cellOf(j); if (!c) { this.release(); return; }
      // 감방 밖으로 나가면(벽 끼임·순간이동 등) 감방으로 되돌린다
      if (ME.x < c.x0 - 0.6 || ME.x > c.x1 + 0.6 || ME.z < c.z0 - 0.7 || ME.z > c.z1 + 0.6 || Math.abs(ME.y - groundHeight(c.x, c.z)) > 3) this.putInCell(c);
      if (j.escT) { if (Math.hypot(ME.x - c.dx, ME.z - (c.dz + 0.6)) > 2) { j.escT = 0; toast('⛓️ 탈옥 시도 중단'); } else if (G.t >= j.escT) { this.escapeResolve(); if (!ME.jail) { this.hud.style.display = 'none'; return; } } }
      j.t -= dt; const t = Math.max(0, Math.ceil(j.t)); const card = ME.inv.card | 0; const pr = PRISONS[j.pr];
      this.hud.style.display = ''; this.hud.innerHTML = `🔒 ${pr.name} ${j.cell + 1}번 감방 · 남은 형량 <b style="color:#ffd34a">${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</b><br><small style="opacity:.8">${j.escT ? `⛓️ 자물쇠 따는 중… ${Math.max(0, j.escT - G.t).toFixed(1)}초` : card > 0 ? `🪪 출소카드 ${card}장 보유 — E 로 사용` : '감방 문 앞에서 E: 탈옥 시도 · 출소카드는 경찰서에서 구입'}</small>`;
      if (j.t <= 0) { JOBS.record = 0; this.release('🔓 형기를 마치고 정문으로 출소했다 — 범죄자 신분 해제'); }
      return;
    }
    this.hud.style.display = 'none';
    if (ME.wanted > 0 && !ME.dead && !ADMIN.on && !INTERIOR.cur) {
      const slow = !ME.vehicle || Math.abs(ME.vehicle.speed) < 4; let near = false;
      if (slow && !inAirMe()) for (const p of PEDS) { if (p.kind !== 'police' || p.state === 'dead' || p.state === 'parked') continue; if (Math.abs(p.x - ME.x) < 2.3 && Math.abs(p.z - ME.z) < 2.3 && Math.abs(p.y - ME.y) < 2) { near = true; break; } }
      if (near) { this.arrestT += dt; if (this._w !== 1) { this._w = 1; toast('🚔 경찰에게 붙잡혔다! 뿌리쳐라!'); } if (this.arrestT > 1.8) this.arrest(); } else { this.arrestT = Math.max(0, this.arrestT - dt * 2); this._w = 0; }
    } else this.arrestT = 0;
  },
};
// ---- 이름표 / 배지: 방장이 서명으로 검증한 관리자(G.adminId)에게만 '👑관리자' 배지 ----
function adminGod() { return !!(ADMIN.on && ADMIN.ready); } // 인증된 관리자만 체력 무한
function isAdminId(id) { return !!id && (id === ME.id ? ADMIN.on && ADMIN.ready : G.adminId === id && id !== ME.id); }
function displayName(id, name) { return (isAdminId(id) ? '[관리자] ' : '') + (id === ME.id && typeof CREDIT !== 'undefined' && CREDIT.blocked() ? '[빚쟁이] ' : '') + (name || ''); }
// 관리자 마스크는 방장이 인증한 관리자에게만 보인다 (조작된 외형으로 관리자 흉내 방지)
function safeOutfit(o, adm) { if (!o || adm || !o.mask || o.mask === 'none') return o; return Object.assign({}, o, { mask: 'none' }); }
function setRemoteOutfit(rp, o) { if (!o) return; rp.rawOutfit = o; rp._madm = G.adminId === rp.id; rp.char.setOutfit(safeOutfit(o, rp._madm)); }
function refreshRemoteName(rp) {
  const adm = G.adminId === rp.id; if (rp.rawOutfit && rp._madm !== adm) setRemoteOutfit(rp, rp.rawOutfit);
  const bty = !!(ECON.E.bounty && ECON.E.bounty[rp.id]); const key = rp.name + '|' + !!rp.jail + '|' + adm + '|' + (rp.jb || '') + '|' + (rp.cr || 0) + '|' + bty; if (rp._nk === key) return; rp._nk = key;
  const ji = jobIcon(rp.jb); rp.char.setName((adm ? '[관리자] ' : '') + (ji ? ji + ' ' : '') + (rp.name || '') + (rp.cr && !rp.jail ? ' 🦹범죄자' : '') + (rp.jail ? ' 🔒수감 중' : '') + (bty ? ' [현상금]' : ''), adm ? '#ff3b3b' : rp.jail ? '#ff9a6a' : rp.cr ? '#ff6a3a' : (rp.baseCol || '#9fe0ff'));
}
if (ADMIN.enabled()) {
  // Admin field is hidden by default; revealed only after 7 consecutive clicks on the ? button
  let clickCount = 0, lastClick = 0;
  const helpBtn = document.getElementById('secretHelp');
  if (helpBtn) {
    helpBtn.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      const now = Date.now();
      if (now - lastClick > 1200) clickCount = 0; // reset if not consecutive (1.2s window)
      clickCount++;
      lastClick = now;
      if (clickCount >= 7) {
        const f = $('#admField'); if (f) f.style.display = '';
        helpBtn.style.color = '#ffcc33';
        clickCount = 0;
      }
    });
  }
  const f = $('#admField'); // keep hidden until secret
  // 로비: 확인 버튼(또는 Enter)으로 게임에 들어가기 전에 비밀번호를 미리 확인 (비번은 이 브라우저 밖으로 안 나감)
  const inp = $('#admIn'), btn = $('#admBtn');
  const check = async () => {
    if (ADMIN.lockLeft() > 0) { inp.value = ''; ADMIN.lockUI(); return; }
    const pw = inp.value; if (!pw) { ADMIN.lobbyMsg('err', '비밀번호를 입력하세요'); return; } if (ADMIN.busy) return;
    ADMIN.busy = true; btn.disabled = true; ADMIN.lobbyMsg('busy', '비밀번호 확인 중…');
    const r = await ADMIN.tryPw(pw), sk = r.sk; ADMIN.busy = false; btn.disabled = false; inp.value = '';
    if (r.locked) { ADMIN.sk = null; ADMIN.pre = false; try { sfx('error'); } catch (e) { } ADMIN.lockUI(); }
    else if (sk) { ADMIN.sk = sk; ADMIN.pre = true; inp.placeholder = '✓ 확인됨'; ADMIN.lobbyMsg('ok', '✅ 비밀번호 확인 완료 — 게임에 들어가면 관리자 모드가 켜져요'); }
    else { ADMIN.sk = null; ADMIN.pre = false; ADMIN.lobbyMsg('err', `❌ 비밀번호가 틀렸어요 (남은 시도 ${r.left}회)`); try { sfx('error'); } catch (e) { } }
  };
  ADMIN.lockUI(); // 새로고침해도 잠금 유지
  if (btn) btn.addEventListener('click', e => { e.preventDefault(); check(); });
  if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); check(); } });
}
