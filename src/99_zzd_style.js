// ================= 4차 N. 꾸미기 (151~162) =================
// 151 미용실(머리 모양·색) · 152 모자·안경 잠깐 벗기 · 153 향수 · 154 코디 3벌 저장 · 155 계절 옷 · 156 모자 염색
// 157 폰 케이스 · 158 폰 배경화면 · 159 이름표 칭호 · 160 프로필 한 줄 소개 · 161 차 번호판 · 162 반려동물 이름·목걸이
const PCASE = [['', '기본'], ['#d84a5a', '레드'], ['#4a8ad8', '블루'], ['#3aa070', '그린'], ['#e0b030', '골드'], ['#e8e8ee', '화이트'], ['#8a5ad0', '퍼플']];
const PWALL = [['', '기본 (밤하늘)'], ['linear-gradient(160deg,#2a4a6a,#0e1a2a 60%,#1a3a3a)', '바다'], ['linear-gradient(160deg,#5a2a3a,#1a1020 60%,#3a1a2a)', '노을'], ['linear-gradient(160deg,#2a4a2a,#0e1a12 60%,#2a3a1a)', '숲'], ['linear-gradient(160deg,#4a4a52,#18181e 60%,#2a2a32)', '무채색'], ['linear-gradient(160deg,#3a2a5a,#120e22 60%,#2a1a4a)', '보라 밤']];
const BIO = ['', '낚시 좋아함', '운전 연습 중', '돈 모으는 중', '맛집 탐방러', '산책이 취미', '친구 구해요', '일 열심히 함', '사진 찍는 사람', '조용히 노는 중', '서불리 토박이', '처음 왔어요', '야경 좋아함'];
const HAT_DYE = [['#1c1c22', '블랙'], ['#f2f2f2', '화이트'], ['#d03a3a', '레드'], ['#3a6ad0', '블루'], ['#3aa060', '그린'], ['#e0b030', '머스타드'], ['#e06aa0', '핑크'], ['#6a4a2a', '브라운']];
const COLLAR = [['', '없음'], ['#d03a3a', '빨간 목걸이'], ['#3a6ad0', '파란 목걸이'], ['#e0b030', '금색 목걸이'], ['#3aa060', '초록 목걸이']];
// 155 계절 옷 (그 계절에만 옷가게에 나온다 · 산 옷은 계속 입을 수 있다)
const SEASON_CLOTH = [
  { id: 'z_spring_shirt', slot: 'top', name: '봄 한정 벚꽃 셔츠', set: { top: 'shirt', topColor: '#f4c0d0' }, price: 32000, season: 'spring' },
  { id: 'z_spring_jacket', slot: 'top', name: '봄 한정 라이트 재킷', set: { top: 'jacket', topColor: '#c8e0a8' }, price: 64000, season: 'spring' },
  { id: 'z_summer_tank', slot: 'top', name: '여름 한정 바다 나시', set: { top: 'tank', topColor: '#5ac8e8' }, price: 9000, season: 'summer' },
  { id: 'z_summer_shorts', slot: 'bottom', name: '여름 한정 하와이 반바지', set: { bottom: 'shorts', bottomColor: '#e88a3a' }, price: 15000, season: 'summer' },
  { id: 'z_autumn_coat', slot: 'top', name: '가을 한정 트렌치코트', set: { top: 'coat', topColor: '#b08a5a' }, price: 109000, season: 'autumn' },
  { id: 'z_autumn_knit', slot: 'top', name: '가을 한정 단풍 니트', set: { top: 'sweater', topColor: '#c8602a' }, price: 36000, season: 'autumn' },
  { id: 'z_winter_padding', slot: 'top', name: '겨울 한정 롱패딩', set: { top: 'coat', topColor: '#22242c' }, price: 129000, season: 'winter' },
  { id: 'z_winter_beanie', slot: 'hat', name: '겨울 한정 털 비니', set: { hat: 'beanie', hatColor: '#e8e4dc' }, price: 18000, season: 'winter' },
];
for (const c of SEASON_CLOTH) { CLOTH.push(c); CLOTH_BY.set(c.id, c); }
const STYLE = LIFE2.reg({
  key: 'style', sets: [null, null, null], noHat: false, hatDye: '', perfT: 0, pcase: 0, pwall: 0, bio: 0, showTit: true, plate: '', petName: '', collar: 0, _t: 0,
  load(v) {
    v = v || {}; const N = LIFE2.num;
    this.sets = [0, 1, 2].map(i => { const s = Array.isArray(v.sets) ? v.sets[i] : null; if (!s || typeof s !== 'object') return null; const o = {}; for (const [k] of CLOTH_SLOTS) if (typeof s[k] === 'string' && CLOTH_BY.has(s[k])) o[k] = s[k]; return o; });
    this.noHat = !!v.noHat; this.hatDye = HAT_DYE.some(h => h[0] === v.hatDye) ? v.hatDye : ''; this.perfT = N(v.perfT, 0, 1200);
    this.pcase = N(v.pcase, 0, PCASE.length - 1) | 0; this.pwall = N(v.pwall, 0, PWALL.length - 1) | 0; this.bio = N(v.bio, 0, BIO.length - 1) | 0; this.showTit = v.showTit !== false;
    this.plate = this.plateOk(v.plate) ? v.plate : ''; this.petName = typeof v.petName === 'string' ? cleanText(v.petName, 8).replace(/[&"'`\\]/g, '') : ''; this.collar = N(v.collar, 0, COLLAR.length - 1) | 0;
    this.phoneCss();
  },
  save() { return { sets: this.sets, noHat: this.noHat, hatDye: this.hatDye, perfT: Math.round(this.perfT), pcase: this.pcase, pwall: this.pwall, bio: this.bio, showTit: this.showTit, plate: this.plate, petName: this.petName, collar: this.collar }; },
  // ---------- 151 미용실 ----------
  salon() {
    const o = WARDROBE.base || ME.outfit; const hn = (OPT.hair.find(h => h[0] === o.hair) || [0, '기본'])[1];
    const cuts = OPT.hair.filter(h => h[0] !== o.hair).map(([k, n]) => ({ ic: '', t: `커트 · ${n}`, p: 15000, d: '머리 모양 바꾸기 (로비 꾸미기와 같은 머리)', fn: () => this.setHair({ hair: k }, `${n}(으)로 잘랐다`) }));
    const dyes = OPT.hairColor.filter(c => c !== o.hairColor).map((c, i) => ({ ic: '', t: `염색 · 색 ${i + 1}`, p: 25000, d: `<span style="display:inline-block;width:14px;height:14px;border-radius:4px;vertical-align:middle;background:${c}"></span> 머리색 바꾸기`, fn: () => this.setHair({ hairColor: c }, '염색을 했다') }));
    UI.openMenu('미용실 시술', `지금 머리: <b>${hn}</b> · 커트 ₩15,000 · 염색 ₩25,000 · 죽어도 머리는 그대로`, cuts.concat(dyes));
  },
  setHair(ch, msg) { if (ADMIN.on) { toast('관리자 모드에서는 외형을 바꾸지 않는다'); return; } if (!WARDROBE.base) WARDROBE.base = Object.assign({}, ME.outfit); Object.assign(WARDROBE.base, ch); WARDROBE.apply(); sfx('ui'); toast(msg); LIFE2.ev('style'); saveGame(); },
  // ---------- 152 모자·안경 잠깐 벗기 · 156 모자 염색 ----------
  outfitHook(o) {
    if (this.hatDye && o.hat && o.hat !== 'none' && o.hat !== 'police') o.hatColor = this.hatDye;
    if (this.noHat) { if (o.hat !== 'police') o.hat = 'none'; o.glasses = 'none'; }
    if (typeof LAW4 !== 'undefined' && LAW4.disg) { o.hat = o.hat && o.hat !== 'none' ? o.hat : 'cap'; o.hatColor = '#1c1c22'; o.glasses = 'sunglasses'; }
    return o;
  },
  toggleHat() { this.noHat = !this.noHat; WARDROBE.apply(); toast(this.noHat ? '모자·안경을 벗었다 (옷장에는 그대로)' : '모자·안경을 다시 썼다'); saveGame(); },
  // ---------- 153 향수 ----------
  perfume() { if (this.perfT > 0) { toast('이미 향수를 뿌렸다'); return true; } this.perfT = 600; toast('향수를 뿌렸다 — 10분 동안 기분이 좋아지고 주변 사람들이 알아본다', 3500); LIFE2.ev('perfume'); saveGame(); },
  perfTick(s) {
    if (this.perfT <= 0) return; this.perfT = Math.max(0, this.perfT - s); if (typeof HEALTH !== 'undefined' && LIFE2.playing()) HEALTH.stress = Math.max(0, HEALTH.stress - 0.04 * s);
    if (Math.random() < 0.08 * s) { for (const p of PEDS) { if (!p.char || p.state === 'dead' || p.state === 'parked' || p.kind === 'police') continue; if (Math.hypot(p.x - ME.x, p.z - ME.z) < 4) { p.char.say(pick(['좋은 향기가 나네요', '무슨 향수예요?', '향 좋다…', '오, 향기 좋네요']), 2.5); break; } } }
    if (this.perfT <= 0) toast('향수 향이 다 날아갔다');
  },
  // ---------- 154 코디 저장 ----------
  setSave(i) { this.sets[i] = Object.assign({}, WARDROBE.worn); toast(`코디 ${i + 1}에 지금 옷을 저장했다`); saveGame(); },
  setWear(i) {
    const s = this.sets[i]; if (!s) return; if (INMATE.on || (JOBS.uniform && JOBS.uniform())) { toast('지금은 옷을 바꿀 수 없다 (제복·죄수복)'); }
    let miss = 0; WARDROBE.worn = {}; for (const [k, id] of Object.entries(s)) { if (WARDROBE.own.includes(id)) WARDROBE.worn[k] = id; else miss++; }
    WARDROBE.apply(); sfx('ui'); toast(`코디 ${i + 1}로 갈아입었다${miss ? ` · 없는 옷 ${miss}벌은 빠졌다` : ''}`); saveGame();
  },
  setDesc(i) { const s = this.sets[i]; if (!s) return '비어 있음'; const L = Object.values(s).map(id => CLOTH_BY.get(id)).filter(Boolean).map(c => c.name); return L.length ? L.join(' · ') : '기본 옷'; },
  // ---------- 157 · 158 폰 꾸미기 ----------
  phoneCss() {
    let el = document.getElementById('w4phone'); if (!el) { el = document.createElement('style'); el.id = 'w4phone'; document.head.appendChild(el); }
    const c = PCASE[this.pcase] && PCASE[this.pcase][0], w = PWALL[this.pwall] && PWALL[this.pwall][0], S = '#menu #menuBox[data-phone]:not([data-phone=""])';
    el.textContent = (c ? `${S}{border-color:${c}!important;box-shadow:0 0 0 2px ${c}55,0 30px 80px rgba(0,0,0,.6)!important}` : '') + (w ? `${S}{background:${w}!important}` : '');
  },
  // ---------- 159 칭호 · 160 소개 · 161 번호판 · 162 반려동물 (이름표 꼬리표로 동기화) ----------
  titleText() { if (!this.showTit || typeof SYS === 'undefined') return ''; return SYS.title() || ''; },
  plateOk(s) { return typeof s === 'string' && /^\d{2,3}[가-힣]\d{4}$/.test(s); },
  plateGen() { const H = '가나다라마거너더러머버서어저고노도로모보소오조구누두루무부수우주하허호'; const r = n => String(Math.floor(Math.random() * Math.pow(10, n))).padStart(n, '0'); return r(2 + (Math.random() < 0.5 ? 1 : 0)).replace(/^0/, '1') + H[Math.floor(Math.random() * H.length)] + r(4); },
  plateMenu() {
    if (!this._pc || this._pcT < G.t) { this._pc = [0, 1, 2, 3].map(() => this.plateGen()); this._pcT = G.t + 60; }
    UI.openMenu('차 번호판 등록', `지금: <b>${this.plate || '기본 번호판'}</b> · 내 차 전부에 붙는다 · 다른 사람 화면에도 보인다`, this._pc.map(p => ({ ic: '', t: p, p: 30000, d: '이 번호로 등록 (등록비)', fn: () => { this.plate = p; this._pc = null; this.applyPlates(true); HOUSE._hkT = 0; toast(`번호판 ${p} 등록`); saveGame(); } })).concat(this.plate ? [{ ic: '', t: '기본 번호판으로', p: 0, fn: () => { this.plate = ''; this.applyPlates(true); HOUSE._hkT = 0; saveGame(); } }] : []));
  },
  _ptex: new Map(),
  plateMat(txt) {
    if (this._ptex.has(txt)) return this._ptex.get(txt);
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#f4f4f0'; x.fillRect(0, 0, 256, 64); x.strokeStyle = '#222'; x.lineWidth = 4; x.strokeRect(3, 3, 250, 58);
    x.fillStyle = '#111'; x.font = "900 36px 'Noto Sans KR',sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 128, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }); if (this._ptex.size > 30) this._ptex.clear(); this._ptex.set(txt, m); return m;
  },
  plateOn(v, txt) {
    if (!v || !v.mesh || v.kind !== 'car') return; if (v._plateTxt === txt) return; v._plateTxt = txt;
    v.mesh.traverse(m => { if (!m.isMesh || !m.material) return; if (m._plate0 === undefined) { if (m.material.map && m.material.map === plateTex) m._plate0 = m.material; else return; } m.material = txt ? this.plateMat(txt) : m._plate0; });
  },
  plateOf(id) { if (id === ME.id) return this.plate; const rp = G.players.get(id); return rp && rp._w4 ? rp._w4.pl : ''; },
  applyPlates(force) { for (const v of vehicles.values()) { if (!v.owner) continue; if (force) v._plateTxt = undefined; const t = this.plateOf(v.owner); if (t || v._plateTxt) this.plateOn(v, t || ''); } },
  petOf(owner) { if (owner === ME.id) return ME.petId !== undefined && ME.petId !== null ? ANIMALS.find(a => a.id === ME.petId && a.owner === ME.id) || ANIMALS.find(a => a.owner === ME.id) : ANIMALS.find(a => a.owner === ME.id); return ANIMALS.find(a => a.owner === owner); },
  petDeco(a, name, col) {
    if (!a || !a.obj || !a.obj.root) return; const R = a.obj.root; const key = name + '|' + col; if (R._w4k === key) return; R._w4k = key;
    if (R._w4n) { disposeSprite(R._w4n); R._w4n = null; } if (R._w4c) { R.remove(R._w4c); R._w4c.geometry.dispose(); R._w4c = null; }
    const h = (a.S && (a.S.leg || 0.3) + (a.S.body ? a.S.body[1] : 0.2)) || 0.6;
    if (name) { R._w4n = textSprite(name, '#ffe9a8', 'rgba(0,0,0,.45)', 30); R._w4n.position.y = h + 0.7; R.add(R._w4n); }
    if (col) { const g = new THREE.TorusGeometry(0.11, 0.025, 6, 16); R._w4c = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 })); R._w4c.rotation.x = Math.PI / 2; R._w4c.position.set(0, h + 0.05, (a.S && a.S.body ? a.S.body[2] || 0.2 : 0.2) * 0.9); R.add(R._w4c); }
  },
  petTick() {
    if (typeof ANIMALS === 'undefined') return; const me = this.petOf(ME.id); if (me) this.petDeco(me, this.petName, COLLAR[this.collar] ? COLLAR[this.collar][0] : '');
    for (const rp of G.players.values()) { if (!rp._w4) continue; const a = this.petOf(rp.id); if (a) this.petDeco(a, rp._w4.pn, rp._w4.pc); }
  },
  petMenu() {
    const a = this.petOf(ME.id); if (!a) { toast('반려동물이 없다 (동물병원·농장 근처 동물에게 입양)'); return; }
    const names = ['초코', '보리', '콩이', '두부', '하루', '모카', '별이', '구름', '호두', '감자'];
    UI.openMenu('반려동물 꾸미기', `이름: <b>${this.petName || '없음'}</b> · 목걸이: <b>${COLLAR[this.collar][1]}</b> · 다른 사람 화면에도 이름이 보인다`, names.map(n => ({ ic: '', t: `이름 · ${n}`, p: 0, fn: () => { this.petName = n; HOUSE._hkT = 0; toast(`이제 이름은 ${n}`); saveGame(); } })).concat(COLLAR.slice(1).map(([c, n], i) => ({ ic: '', t: n, p: 3000, d: '펫 용품', fn: () => { this.collar = i + 1; HOUSE._hkT = 0; saveGame(); toast(`${n}을(를) 채웠다`); } }))).concat([{ ic: '', t: '목걸이 빼기', p: 0, fn: () => { this.collar = 0; HOUSE._hkT = 0; saveGame(); } }]));
  },
  // 꼬리표 확장: 칭호 · 소개 · 번호판 · 반려동물 이름 · 목걸이 색
  tagExtra() { const pc = COLLAR[this.collar] ? COLLAR[this.collar][0] : ''; return [this.titleText(), String(this.bio | 0), this.plate, this.petName, pc].join('~'); },
  onTagExtra(rp, parts) {
    const tt = parts[0] || '', bi = clamp(parts[1] | 0, 0, BIO.length - 1), pl = this.plateOk(parts[2]) ? parts[2] : '', pn = cleanText(parts[3] || '', 8).replace(/[&"'`\\]/g, ''), pc = COLLAR.some(c => c[0] && c[0] === parts[4]) ? parts[4] : '';
    const okT = typeof SYS_TITLES !== 'undefined' && SYS_TITLES.some(t => t[1] === tt) ? tt : '';
    const prevPl = rp._w4 && rp._w4.pl; rp._w4 = { tt: okT, bio: BIO[bi], pl, pn, pc }; if (prevPl !== pl) for (const v of vehicles.values()) if (v.owner === rp.id) { v._plateTxt = undefined; this.plateOn(v, pl); }
  },
  // ---------- 폰 앱 ----------
  open() {
    const it = [];
    it.push({ ic: '', t: this.noHat ? '모자·안경 다시 쓰기' : '모자·안경 잠깐 벗기', p: '', d: '옷장에서 빼지 않고 잠깐만 벗는다', fn: () => { this.toggleHat(); setTimeout(() => this.open(), 30); } });
    for (let i = 0; i < 3; i++) it.push({ ic: '', t: `코디 ${i + 1}`, p: '', d: this.setDesc(i), dis: !this.sets[i], disMsg: '아래에서 먼저 저장하자', fn: () => this.setWear(i) });
    for (let i = 0; i < 3; i++) it.push({ ic: '', t: `코디 ${i + 1}에 지금 옷 저장`, p: '', d: '입고 있는 산 옷 조합을 기억', fn: () => { this.setSave(i); setTimeout(() => this.open(), 30); } });
    it.push({ ic: '', t: `폰 케이스 · ${PCASE[this.pcase][1]}`, p: '', d: '누를 때마다 바뀐다', fn: () => { this.pcase = (this.pcase + 1) % PCASE.length; this.phoneCss(); saveGame(); setTimeout(() => this.open(), 30); } });
    it.push({ ic: '', t: `배경화면 · ${PWALL[this.pwall][1]}`, p: '', d: '폰 홈 배경', fn: () => { this.pwall = (this.pwall + 1) % PWALL.length; this.phoneCss(); saveGame(); setTimeout(() => this.open(), 30); } });
    const tt = typeof SYS !== 'undefined' ? SYS.title() : '';
    it.push({ ic: '', t: `이름표 칭호 ${this.showTit ? '보이기' : '숨기기'}`, p: '', d: tt ? `「${tt}」 · 칭호는 생활 시스템 > 칭호에서 고른다` : '아직 고른 칭호가 없다', fn: () => { this.showTit = !this.showTit; HOUSE._hkT = 0; saveGame(); setTimeout(() => this.open(), 30); } });
    it.push({ ic: '', t: `한 줄 소개 · ${BIO[this.bio] || '없음'}`, p: '', d: '사람 메뉴와 이름표 아래에 보인다 (정해진 문구만)', fn: () => { this.bio = (this.bio + 1) % BIO.length; HOUSE._hkT = 0; saveGame(); setTimeout(() => this.open(), 30); } });
    it.push({ ic: '', t: `차 번호판 · ${this.plate || '기본'}`, p: '', d: '자동차 정비소에서 등록 (₩30,000)', fn: () => { let f = null, bd = 1e9; for (const b of BUILDINGS) if (b && b.genre === 'garage' && b.door) { const d = Math.hypot(b.door.x - ME.x, b.door.z - ME.z); if (d < bd) { bd = d; f = b; } } if (f) NAV.mark(f.door.x, f.door.z, '자동차 정비소'); } });
    it.push({ ic: '', t: '반려동물 이름·목걸이', p: '', d: this.petName ? `${this.petName}` : '이름 짓기', fn: () => setTimeout(() => this.petMenu(), 30) });
    UI.openMenu('꾸미기', `머리는 <b>미용실</b>, 옷은 <b>옷가게</b> · 향수 ${this.perfT > 0 ? `<b>${Math.ceil(this.perfT / 60)}분 남음</b>` : '없음 (편의점·백화점)'}`, it);
  },
  phone() { return { ic: '', t: '꾸미기 (코디·폰·이름표)', p: 0, d: `코디 ${this.sets.filter(Boolean).length}/3 · ${BIO[this.bio] || '소개 없음'}`, fn: () => setTimeout(() => this.open(), 30) }; },
  tick(dt) {
    this._t += dt; if (this._t < 1) return; const s = this._t; this._t = 0;
    this.perfTick(s); this.petTick(); if ((this._pt = (this._pt | 0) + 1) % 3 === 0) this.applyPlates(false);
    // 다른 사람 이름표 아래 줄: 칭호 · 소개
    for (const rp of G.players.values()) { const w = rp._w4; const k = w ? (w.tt || '') + '|' + (w.bio || '') : ''; if (rp._w4k === k || !rp.char || !rp.char.root) continue; rp._w4k = k; if (rp._w4s) { disposeSprite(rp._w4s); rp._w4s = null; } const txt = w ? [w.tt ? `「${w.tt}」` : '', w.bio || ''].filter(Boolean).join(' ') : ''; if (txt) { rp._w4s = textSprite(txt, '#ffe9a8', 'rgba(0,0,0,.4)', 28); rp._w4s.position.y = 2.68; rp.char.root.add(rp._w4s); } }
  },
});
{
  const _of = WARDROBE.outfit; WARDROBE.outfit = function () { return STYLE.outfitHook(_of.apply(this, arguments)); };
  // 계절 옷: 그 계절이 아니면 옷가게 목록에서 뺀다 (이미 산 옷은 '내 옷장'에 그대로)
  const _rd = WARDROBE.render; WARDROBE.render = function () { const out = SEASON_CLOTH.filter(c => c.season !== SEASON && !this.own.includes(c.id)); const keep = CLOTH.slice(); for (const c of out) { const i = CLOTH.indexOf(c); if (i >= 0) CLOTH.splice(i, 1); } try { return _rd.apply(this, arguments); } finally { CLOTH.length = 0; CLOTH.push(...keep); } };
  const _bu = WARDROBE.buy; WARDROBE.buy = function (it) { if (it && it.season && it.season !== SEASON && !this.own.includes(it.id)) { toast('지금은 팔지 않는 계절 옷이다'); return; } return _bu.apply(this, arguments); };
  // 이름표 꼬리표에 덧붙이기
  const _tg = SOCIAL.tag; SOCIAL.tag = function () { return _tg.apply(this, arguments) + '~' + STYLE.tagExtra(); };
  const _ot = SOCIAL.onTag; SOCIAL.onTag = function (rp, s) { if (typeof s !== 'string' || s.length > 160) return; const P = s.split('~'); try { STYLE.onTagExtra(rp, P.slice(2, 7)); } catch (e) { } return _ot.call(this, rp, P.slice(0, 2).join('~')); };
  LIFE2.menu(/미용실/, (items, title) => /시술/.test(title) ? items : items.concat([{ ic: '', t: '머리 하기 (커트·염색)', p: '', d: '머리 모양 ₩15,000 · 염색 ₩25,000', fn: () => setTimeout(() => STYLE.salon(), 30) }]));
  const dyeItems = () => STYLE.hatDye ? [{ ic: '', t: '모자 염색 지우기', p: 0, fn: () => { STYLE.hatDye = ''; WARDROBE.apply(); saveGame(); } }] : [];
  LIFE2.menu(/세탁소/, items => items.concat(HAT_DYE.map(([c, n]) => ({ ic: '', t: `모자 염색 · ${n}`, p: 6000, d: '쓰고 있는 모자 색을 바꾼다', dis: !(ME.outfit && ME.outfit.hat && ME.outfit.hat !== 'none'), disMsg: '모자를 쓰고 오자', fn: () => { STYLE.hatDye = c; WARDROBE.apply(); toast(`모자를 ${n}으로 염색했다`); saveGame(); } })), dyeItems()));
  LIFE2.menu(/^편의점$|백화점/, items => items.concat([{ ic: '', t: '향수', p: 8000, d: '10분 동안 스트레스가 천천히 줄고 지나가는 사람이 알아본다', fn: b => STYLE.perfume() }]));
  LIFE2.menu(/자동차 정비소/, items => items.concat([{ ic: '', t: '번호판 등록', p: '', d: `지금 ${STYLE.plate || '기본 번호판'} · ₩30,000`, fn: () => setTimeout(() => STYLE.plateMenu(), 30) }]));
  // 사람 메뉴: 한 줄 소개 · 칭호
  LIFE2.menu(/./, (items, title) => { const rp = SOCIAL._rp; if (!rp || !rp._w4 || !title.includes(rp.name || '\u0000')) return items; const w = rp._w4; if (!w.tt && !w.bio) return items; return [{ ic: '', t: `${w.tt ? '「' + w.tt + '」 ' : ''}${w.bio || ''}`, p: '', d: '이 사람의 칭호 · 한 줄 소개', dis: true, disMsg: '소개 글' }].concat(items); });
}
