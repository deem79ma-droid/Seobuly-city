// @v 2026101809

// ================= 🔑 차 열쇠: 맵의 모든 차에는 주인이 있다 =================
//  · 주인 없는 '공짜 차'는 없다. 길가에 세워진 차는 전부 어떤 시민의 차이고, 열쇠 없이는 탈 수 없다
//  · 운전 중인 차를 끌어내려 뺏을 수도 없다 (NPC 운전자·경찰차 포함)
//  · 열쇠는 이렇게 구한다: 내가 산 차(자동) · 남의 집 서랍을 뒤져서 · 시민을 소매치기해서
//  · 훔친 열쇠로 타면 절도 기록이 남는다 (관리자·경찰 직업은 예외)
//  · 말·공용 헬기/전투기는 예전처럼 누구나 탈 수 있다
const CARKEY = {
  ids: [],
  load(sv) { this.ids = Array.isArray(sv && sv.carKeys) ? sv.carKeys.filter(x => typeof x === 'string').slice(-30) : []; },
  list() { return this.ids; },
  has(v) { return this.ids.includes(v.id); },
  give(v) { if (!this.has(v)) { this.ids.push(v.id); if (this.ids.length > 30) this.ids.shift(); } },
  // 이 차는 누구나 탈 수 있는 공용인가
  isPublic(v) { return v.kind === 'horse'; },
  // 차 주인 이름 (지어낸 시민 이름 · 같은 차는 늘 같은 사람)
  ownerOf(v) {
    if (v.owner) { if (v.owner === ME.id) return '나'; const rp = G.players.get(v.owner); return rp ? rp.name : '다른 플레이어'; }
    const F = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오'], N = ['민수', '서연', '지훈', '하늘', '도윤', '수아', '현우', '지아', '준호', '유진', '태양', '나래'];
    const h = hashStr('own' + v.id) >>> 0; return F[h % F.length] + N[(h >>> 4) % N.length] + ' 씨';
  },
  // 탈 수 있는가 (false면 이유를 알려준다)
  canEnter(v) {
    if (ADMIN.on || this.isPublic(v) || v.owner === ME.id || this.has(v)) return true;
    if (JOBS.id === 'police' && v.model === 'police' && !v.ai) return true;
    if (v.M.jet && /^jet_pad/.test(v.id)) { if (JOBS.id === 'soldier') return true; toast('🪖 군 전용 전투기다 — 군인(군부대 근무)만 탈 수 있다', 3000); sfx('error'); return false; }
    if (v.ai) { toast('🚫 운전자가 타고 있는 차다 — 끌어내 뺏을 수 없다', 2600); sfx('horn', v.x, v.z); return false; }
    toast(`🔒 문이 잠겨 있다 — ${this.ownerOf(v)} 의 차 · 열쇠가 필요하다 (남의 집을 뒤지거나 시민 소매치기)`, 3600); sfx('error'); return false;
  },
  // 열쇠로 남의 차에 탈 때: 절도 기록 (소유주가 NPC면 목격자만 없으면 조용히)
  onUseStolen(v) {
    if (ADMIN.on || v.owner === ME.id || JOBS.id === 'police') return;
    toast(`🔑 훔친 열쇠로 ${this.ownerOf(v)} 의 차에 시동을 걸었다`, 2800); JOBS.crime('car', true);
  },
  // 이 지점 근처의 (아직 열쇠 없는) 주차된 차 → 그 사람의 차로 본다
  carNear(x, z, r) {
    let best = null, bd = r; for (const v of vehicles.values()) { if (!v.isParked || v.kind === 'horse' || v.locked || v.owner || this.has(v) || this.isPublic(v) || !v.mesh.visible) continue; const d = Math.hypot(v.x - x, v.z - z); if (d < bd) { bd = d; best = v; } } return best;
  },
  grant(v, how) {
    if (!v) return false; this.give(v); const nm = (VMODELS[v.model] && VMODELS[v.model].name) || '차';
    UI.waypoint = { x: v.x, z: v.z, label: `🔑 ${nm} (${this.ownerOf(v)})` };
    announce('🔑 차 열쇠 획득', `${how} ${this.ownerOf(v)}의 ${nm} 열쇠 — 지도에 위치를 표시했다`); sfx('levelup'); saveGame(); return true;
  },
  // 서랍·귀중품 뒤질 때 (집 가까이 세워진 차의 열쇠)
  fromHome(b) { if (Math.random() < 0.3) { const v = this.carNear(b.x, b.z, 80); if (v) return this.grant(v, '서랍에서'); } return false; },
  // 시민 소매치기
  pickpocket(p) {
    if (!p || p.state === 'dead' || p.state === 'fight' || p.state === 'flee') { toast('지금은 건드릴 수 없다'); return; }
    if (G.t < (p._pk || 0)) { toast('이미 털린 사람이다 — 경계하고 있다'); return; }
    p._pk = G.t + 600; const facing = Math.abs(angDiff(p.yaw, Math.atan2(ME.x - p.x, ME.z - p.z))) > 1.9; // 뒤에서 접근하면 유리
    const ok = Math.random() < (facing ? 0.5 : 0.28) * (SYS && SYS.d ? 1 : 1);
    if (ok) {
      const cash = Math.floor(rnd(30, 180) * ECON.crimeMul()); ME.money += cash; sfx('cash'); let msg = `🤏 슬쩍! ${fmtMoney(cash)}`;
      const v = Math.random() < 0.55 ? this.carNear(p.x, p.z, 60) : null;
      if (v) { this.grant(v, '지갑 속에서'); } else toast(msg + ' (열쇠는 없었다)', 2400);
      JOBS.crime('pickpocket', true);
    } else {
      sfx('error'); if (p.char) p.char.say('어, 어? 도둑이야!!', 2.5); NPCMEM.witness(p.x, p.z, ME.id, 3, p); pedAction(p, 'flee');
      toast('❌ 들켰다!', 2200); if (Math.random() < 0.6) addWanted(1); JOBS.crime('pickpocket', true);
    }
  },
};
