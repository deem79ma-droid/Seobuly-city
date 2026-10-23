// @v 2026101805

// ================= 🩺 생활 이슈: 건강 · 보험 · 청구서 · 음주운전 =================
// 하나의 사건이 다음 사건으로 이어진다:
//   비를 오래 맞음/술/과로 → 질병 → 방치하면 악화(감기→독감→폐렴) → 입원(쓰러짐) → 병원비 청구서
//   → 건강보험이 있으면 본인부담 30% → 청구서를 안 내면 연체 가산금 → 압류·빚(신용불량) → 평판 하락
//   술 → 숙취(능률 저하) / 술 마시고 운전하면 음주단속 → 범칙금 + 수배 → (경범죄 처분 · 죄수복 …)
const ILLS = {
  cold: { n: '감기', ic: '🤧', nxt: 'flu', after: 240, drain: 1.2, work: 0.85, rest: 40, cough: '콜록… 목이 따갑다' },
  flu: { n: '독감', ic: '🤒', nxt: 'pneu', after: 240, drain: 2.2, work: 0.6, rest: 90, cough: '으슬으슬… 열이 난다' },
  pneu: { n: '폐렴', ic: '🏥', nxt: null, after: 0, drain: 3.5, work: 0.3, rest: 0, cough: '숨쉬기가 힘들다…' },
  hang: { n: '숙취', ic: '🥴', nxt: null, after: 0, drain: 0.8, work: 0.8, rest: 30, cough: '머리가 깨질 것 같다', self: 100 },
  burn: { n: '과로', ic: '😵', nxt: null, after: 0, drain: 1.5, work: 0.6, rest: 60, cough: '온몸이 천근만근이다' },
};
const BILL_KIND = { ins: '건강보험료', hosp: '병원비', util: '공과금(전기·수도)' };
const LIFE = {
  d: null, _n: 0, _cough: 0,
  fresh() { return { ill: null, ins: 0, insWait: 0, bills: [], wet: 0, low: 0, insT: 360, utilT: 600, lateN: 0, id: 1, wasDrunk: 0, duiCd: 0 }; },
  INS_WAIT: 180, // 가입 후 3분(실제로 플레이한 시간)이 지나야 보험 적용 — 병원 가기 직전 가입 꼼수 방지
  insFee() { return JOBS.cur.clean ? 1500 : 3000; },
  load(sv) {
    const s = sv && sv.life, f = this.fresh(); this.d = f;
    if (s && typeof s === 'object') {
      f.ins = s.ins ? 1 : 0; f.insWait = clamp(+s.insWait || 0, 0, this.INS_WAIT); f.lateN = Math.max(0, +s.lateN | 0); f.insT = clamp(+s.insT || 360, 10, 360); f.utilT = clamp(+s.utilT || 600, 10, 600);
      if (s.ill && ILLS[s.ill.k]) f.ill = { k: s.ill.k, t: Math.max(0, +s.ill.t || 0), rest: 0, cureAt: s.ill.cureAt > 0 ? +s.ill.cureAt : 0 };
      if (Array.isArray(s.bills)) f.bills = s.bills.slice(0, 12).filter(b => b && BILL_KIND[b.k]).map(b => ({ id: f.id++, k: b.k, name: BILL_KIND[b.k], amt: clamp(Math.floor(+b.amt || 0), 0, 5e6), due: clamp(+b.due || 0, -1000, 1000), over: b.over ? 1 : 0, late: Math.max(0, +b.late || 0) }));
    }
  },
  save() { const d = this.d || this.fresh(); return { ill: d.ill ? { k: d.ill.k, t: Math.round(d.ill.t), cureAt: d.ill.cureAt || 0 } : null, ins: d.ins, insWait: Math.round(d.insWait || 0), lateN: d.lateN, insT: Math.round(d.insT), utilT: Math.round(d.utilT), bills: d.bills.map(b => ({ k: b.k, amt: b.amt, due: Math.round(b.due), over: b.over, late: Math.round(b.late) })) }; },
  say(m) { try { SYS.say(m); } catch (e) { } },
  // ----- 다른 시스템이 부르는 값 -----
  workMul() { const i = this.d && this.d.ill; return i ? ILLS[i.k].work : 1; },
  insActive() { const d = this.d; return !!(d && d.ins && !(d.insWait > 0)); },
  fee(base) { return Math.round(base * (this.insActive() ? 0.3 : 1) / 10) * 10; },
  // 지금 '실제로 플레이 중'인가: 메뉴·지도·컷신이 열려 있거나 90초 넘게 아무 조작이 없으면 청구서·병 시간이 멈춘다
  playing() { if (winOpen()) return false; const li = G.lastInput || 0; return !li || performance.now() - li < 90000; },
  join() {
    const d = this.d; if (!d || d.ins) return; const fee = this.insFee();
    if (!CARD.pay(fee)) { toast(`💸 첫 달 보험료 ${fmtMoney(fee)}가 없어 가입할 수 없다`, 3000); sfx('error'); return; }
    d.ins = 1; d.insT = 360; d.insWait = this.INS_WAIT; announce('🏥 건강보험 가입', `첫 보험료 ${fmtMoney(fee)} 납부 · ${Math.round(this.INS_WAIT / 60)}분 뒤부터 본인부담 30%`); sfx('levelup'); saveGame();
  },
  quit() { const d = this.d; if (!d || !d.ins) return; d.ins = 0; d.insWait = 0; toast('🏥 건강보험을 해지했다 — 낸 보험료는 돌려받지 못한다', 3000); saveGame(); },
  insLine() { const d = this.d; return !d || !d.ins ? '건강보험 없음' : d.insWait > 0 ? `🏥 보험 대기 ${Math.ceil(d.insWait)}초` : '🏥 건강보험 가입'; },
  // ----- 질병 -----
  start(k, why) {
    const d = this.d; if (!d || ADMIN.on || ME.dead || ME.jail) return;
    const order = ['hang', 'cold', 'burn', 'flu', 'pneu']; if (d.ill && order.indexOf(d.ill.k) >= order.indexOf(k)) return; // 더 약한 병으로 덮어쓰지 않는다
    const I = ILLS[k]; d.ill = { k, t: 0, rest: 0, cureAt: 0 };
    announce(`${I.ic} ${I.n}`, why || '몸 상태가 안 좋다'); sfx('error'); this.say(`${I.n}에 걸렸다${why ? ' (' + why + ')' : ''}`);
    toast(`${I.ic} ${I.n} — 스태미나가 빨리 닳고 일 능률이 ${Math.round((1 - I.work) * 100)}% 떨어진다. 병원 진료·약·충분한 잠으로 낫는다`, 5500);
  },
  cure(why) { const d = this.d; if (!d || !d.ill) return; const I = ILLS[d.ill.k]; d.ill = null; this.say(`${I.n}이(가) 나았다`); announce('💚 완쾌', `${I.n} — ${why}`); sfx('levelup'); },
  admit() { // 폐렴: 쓰러져 입원 → 병원비 청구서
    const d = this.d; if (ME.vehicle) exitVehicle(true); ME.vx = ME.vz = 0; ME.stunT = 8; ME.knockT = 8; ME.hp = 100; ME.stamina = 100;
    this.bill('hosp', this.fee(80000), 150); d.ill = null; this.say('폐렴으로 쓰러져 응급 입원했다');
    announce('🚑 응급 입원', `병원비 청구서가 나왔다${this.insActive() ? ' (건강보험 적용)' : d.ins ? ' (보험 대기기간이라 전액 부담)' : ' (보험이 없어서 전액 부담)'}`); sfx('error'); CAM.shake = 0.7;
  },
  // ----- 청구서 -----
  bill(k, amt, due) { const d = this.d; d.bills.push({ id: d.id++, k, name: BILL_KIND[k], amt: Math.round(amt), due, over: 0, late: 0 }); toast(`🧾 ${BILL_KIND[k]} ${fmtMoney(amt)} 청구서가 도착했다 (납부 기한 ${Math.ceil(due / 60)}분) — 폰 > 도시 생활 > 청구서`, 5000); sfx('ui'); this.say(`${BILL_KIND[k]} ${fmtMoney(amt)} 청구`); },
  pay(b) {
    const d = this.d; if (!CARD.pay(b.amt)) { toast('💸 돈이 모자라 납부하지 못했다', 2500); sfx('error'); return false; }
    d.bills = d.bills.filter(x => x !== b); sfx('cash'); toast(`🧾 ${b.name} ${fmtMoney(b.amt)} 납부 완료${b.over ? ' (연체 가산금 포함)' : ''}`); if (!b.over) try { REP.add(0.3, '성실 납부'); } catch (e) { } saveGame(); return true;
  },
  // ----- 매 프레임 (1초 단위로 모아서) -----
  tick(dt) {
    const d = this.d; if (!d || !G.started || ADMIN.on || ME.dead || ME.jail) return;
    this._n += dt; if (this._n < 1) return; const s = this._n; this._n = 0;
    const play = this.playing();
    if (!play && !ME.sleep) return; // 자리 비움·메뉴 보는 중: 병·청구서 시간 정지
    if (d.ins && d.insWait > 0) { d.insWait = Math.max(0, d.insWait - s); if (d.insWait === 0) toast('🏥 건강보험 대기기간이 끝났다 — 이제 진료·입원비 본인부담 30%', 3500); }
    if (ME.sleep) { if (d.ill) { const I = ILLS[d.ill.k]; d.ill.rest += s; if (I.rest && d.ill.rest >= I.rest) this.cure('푹 자고 일어났다'); } return; } // 자는 동안: 회복만 (청구서 기한은 그대로)
    const outdoor = !INTERIOR.cur && !ME.vehicle;
    // 1) 비를 오래 맞으면 감기 (폭우 재난 땐 더 잘 걸린다)
    if (outdoor && G.weather === 'rain' && G.rainAmt > 0.6) { d.wet += s; if (d.wet > 90 && !d.ill && Math.random() < (SYS.d && SYS.d.dis && SYS.d.dis.n.includes('폭우') ? 0.2 : 0.08)) { d.wet = 0; this.start('cold', '비를 오래 맞았다'); } }
    else d.wet = Math.max(0, d.wet - s * 2);
    // 2) 술이 깨면 숙취
    if (ME.drunk > 0.5) d.wasDrunk = 1; else if (d.wasDrunk && ME.drunk < 0.1) { d.wasDrunk = 0; this.start('hang', '어젯밤 과음'); }
    // 3) 스태미나 바닥이 오래 가면 과로로 쓰러진다
    if (ME.stamina < 4) { d.low += s; if (d.low > 45) { d.low = 0; this.start('burn', '쉬지 않고 무리했다'); ME.stunT = 4; ME.knockT = 4; ME.stamina = 25; toast('😵 과로로 쓰러졌다!', 2500); } } else d.low = Math.max(0, d.low - s);
    // 4) 증상 · 악화 · 회복
    if (d.ill) {
      const I = ILLS[d.ill.k]; d.ill.t += s; ME.stamina = Math.max(0, ME.stamina - I.drain * s * 0.5);
      if ((this._cough -= s) <= 0) { this._cough = rnd(18, 32); toast(`${I.ic} ${I.cough}`, 2200); try { ME.char.say(I.cough.slice(0, 8), 2.2); } catch (e) { } }
      if (I.rest && d.ill.rest >= I.rest) this.cure('푹 자고 일어났다');
      else if (d.ill.cureAt && d.ill.t >= d.ill.cureAt) this.cure('약이 들었다');
      else if (I.self && d.ill.t >= I.self) this.cure('시간이 지나 가라앉았다');
      else if (I.nxt && d.ill.t >= I.after) { const nk = I.nxt; this.say(`${I.n}을(를) 방치해서 ${ILLS[nk].n}(으)로 악화됐다`); d.ill = null; this.start(nk, '제때 치료하지 않아 악화'); }
      else if (d.ill && d.ill.k === 'pneu' && d.ill.t > 25) this.admit();
    }
    // 5) 청구서: 기한 → 연체(가산금 20%) → 압류
    for (const b of d.bills.slice()) {
      b.due -= s;
      if (b.due <= 0 && !b.over) { b.over = 1; b.amt = Math.round(b.amt * 1.2); d.lateN++; toast(`⚠️ ${b.name} 연체! 가산금 20%가 붙었다 (${fmtMoney(b.amt)}) — 계속 안 내면 압류된다`, 5000); sfx('error'); this.say(`${b.name} 연체`); try { REP.add(-1, '공과금 연체'); } catch (e) { } }
      if (b.over) { b.late += s; if (b.late > 180) { d.bills = d.bills.filter(x => x !== b); const before = Math.max(0, ME.money); CREDIT.fine(b.amt); announce('🏛️ 재산 압류', `${b.name} 체납 — 현금 ${fmtMoney(Math.min(before, b.amt))} 압류${b.amt > before ? ', 나머지는 빚으로 남았다' : ''}`); this.say(`${b.name} 체납으로 압류당했다`); try { REP.add(-4, '체납 압류'); } catch (e) { } } }
    }
    // 6) 정기 청구: 건강보험료(자동이체 시도) · 공과금(집이 있을 때)
    if (d.ins && (d.insT -= s) <= 0) {
      d.insT = 360; const amt = this.insFee(); // 직장가입은 보험료가 절반
      if (ME.money + CARD.bal >= amt) { CARD.pay(amt); toast(`🏥 건강보험료 ${fmtMoney(amt)} 자동이체${JOBS.cur.clean ? ' (직장가입)' : ' (지역가입)'}`, 3000); } else this.bill('ins', amt, 120);
    }
    if (HOUSE.keys().length && (d.utilT -= s) <= 0) { d.utilT = 600; this.bill('util', 3500 + 500 * HOUSE.keys().length, 180); }
    // 7) 음주운전 단속: 술 취해 운전하다 경찰 근처에서 걸리면 범칙금 + 수배
    if (ME.vehicle && ME.drunk > 0.4 && Math.abs(ME.vehicle.speed || 0) > 3 && G.t > d.duiCd && TRAFFIC_LAW.copsNear(ME.x, ME.z, 60)) {
      d.duiCd = G.t + 90; JOBS.crime('dui', true); TRAFFIC_LAW.fine(40000, '음주운전', true); this.say('음주운전 단속에 적발됐다');
    }
  },
  // ----- 메뉴 -----
  statusLine() { const d = this.d || this.fresh(), i = d.ill; return `${i ? ILLS[i.k].ic + ' ' + ILLS[i.k].n : '💚 건강함'} · ${this.insLine()} · 청구서 ${d.bills.length}건`; },
  // 병원 메뉴에 들어가는 항목 (진료비는 보험 적용)
  hospitalItems() {
    const d = this.d; if (!d) return []; const i = d.ill, L = [];
    if (i) {
      const I = ILLS[i.k]; const sev = ['hang', 'cold', 'burn', 'flu', 'pneu'].indexOf(i.k) + 1;
      L.push({ ic: '🩺', t: `${I.n} 진료·치료`, p: this.fee(4000 + sev * 3000), d: `${this.insActive() ? '건강보험 본인부담 30%' : d.ins ? `보험 대기기간 ${Math.ceil(d.insWait)}초 남음 — 전액 본인부담` : '보험 없음 — 전액 본인부담'} · 바로 낫는다`, fn: () => { this.cure('진료 후 치료'); ME.hp = 100; } });
      if (i.k !== 'pneu') L.push({ ic: '💊', t: '약 처방', p: this.fee(2500), d: '약을 먹고 30초 뒤에 낫는다 (먹는 동안 증상은 계속)', fn: () => { if (!d.ill) return; d.ill.cureAt = d.ill.t + 30; toast('💊 약을 먹었다 — 30초 뒤에 나아질 것이다', 3000); } });
    } else L.push({ ic: '🩺', t: '진료 (현재 질병 없음)', p: '', d: '아픈 곳이 없다', dis: true, disMsg: '진단 결과 건강하다' });
    L.push(d.ins ? { ic: '🏥', t: '건강보험 해지', p: '', d: '진료비가 전액 본인부담이 된다 · 낸 보험료는 환불 없음', fn: () => this.quit() }
      : { ic: '🏥', t: '건강보험 가입', p: '', d: `첫 보험료 ${fmtMoney(this.insFee())} 바로 납부 · ${Math.round(this.INS_WAIT / 60)}분(플레이 시간) 뒤부터 본인부담 30% · 이후 6분마다 자동이체 (직장가입은 절반)`, fn: () => this.join() });
    return L;
  },
  open() {
    const d = this.d; if (!d) return;
    const L = [{ ic: d.ill ? ILLS[d.ill.k].ic : '💚', t: d.ill ? `${ILLS[d.ill.k].n} 앓는 중` : '건강함', p: '', d: d.ill ? `증상: ${ILLS[d.ill.k].cough} · 일 능률 ${Math.round(ILLS[d.ill.k].work * 100)}% — 병원 진료·약·잠으로 낫는다 (방치하면 악화)` : '비를 오래 맞거나 과음·과로하면 병에 걸린다', dis: true, disMsg: this.statusLine() }];
    L.push(d.ins ? { ic: '🏥', t: '건강보험 해지', p: '', d: '진료비가 전액 본인부담이 된다 · 낸 보험료는 환불 없음', fn: () => { this.quit(); setTimeout(() => this.open(), 30); } }
      : { ic: '🏥', t: '건강보험 가입', p: '', d: `첫 보험료 ${fmtMoney(this.insFee())} 바로 납부 · ${Math.round(this.INS_WAIT / 60)}분(플레이 시간) 뒤부터 본인부담 30% · 이후 6분마다 자동이체`, fn: () => { this.join(); setTimeout(() => this.open(), 30); } });
    L.push({ ic: '🧾', t: '청구서', p: '', d: d.bills.length ? `${d.bills.length}건 · 기한 안에 내야 가산금이 안 붙는다` : '청구서 없음', fn: () => setTimeout(() => this.billMenu(), 30) });
    L.push({ ic: '⬅️', t: '돌아가기', p: '', fn: () => SYS.back() });
    UI.openMenu('🩺 건강 · 보험', this.statusLine(), L);
  },
  billMenu() {
    const d = this.d;
    const L = d.bills.map(b => ({ ic: b.over ? '⚠️' : '🧾', t: `${b.name} ${fmtMoney(b.amt)}`, p: '납부', free: true, d: b.over ? `연체 중 (${Math.max(0, Math.ceil(180 - b.late))}초 뒤 압류)` : `납부 기한 ${Math.max(0, Math.ceil(b.due))}초`, fn: () => { if (this.pay(b)) setTimeout(() => this.billMenu(), 30); else setTimeout(() => this.billMenu(), 30); } }));
    if (!L.length) L.push({ ic: '✅', t: '청구서가 없다', p: '', dis: true, disMsg: '밀린 청구서가 없다' });
    L.push({ ic: '⬅️', t: '돌아가기', p: '', fn: () => setTimeout(() => this.open(), 30) });
    UI.openMenu('🧾 청구서', '기한이 지나면 가산금 20%, 3분 더 지나면 압류 · 빚이 쌓이면 신용불량자가 된다<br><small style="opacity:.75">기한은 실제로 플레이하는 동안만 줄어든다 (메뉴를 보거나 자리를 비우면 멈춤)</small>', L);
  },
};
