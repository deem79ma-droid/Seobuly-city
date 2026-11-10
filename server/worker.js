// ================= 서불리 시티 게임 서버 (Cloudflare Workers + Durable Objects) =================
// 방 하나 = Durable Object 하나. 모든 플레이어가 WebSocket으로 이 방에 접속하고, 서버가 메시지를 중계한다.
// 월드 시뮬레이션(NPC·차량)은 지금처럼 '방장' 플레이어 브라우저가 맡고, 서버는
//   - 방장 정하기 (방장이 나가면 가장 오래 있던 사람에게 자동으로 넘김)
//   - 메시지 중계 (방장 ↔ 게스트, 전체 방송)
//   - 방 상태 저장 (방장이 보내는 저장 데이터 → 아무도 없어도 남아 있음)
//   - 로비용 공개방 인원 집계 · 계정 · 랭킹
// 를 맡는다. 접속이 없으면 잠들고(과금 없음), 누가 들어오면 깨어난다.
//
// ---- 보안 ----
//   · 허용된 사이트(게임 주소 · 내 컴퓨터 테스트)에서 온 요청만 받는다 (Origin 검사)
//   · IP마다 요청 횟수 제한: 계정 API 분당 40회 · 가입 시간당 5회 · 방 접속 분당 20회
//   · 접속 id마다 비밀값(sk)을 묶어서, 남의 id로 접속해 그 사람을 쫓아내지 못하게 한다
//   · 게스트는 방장에게만 메시지를 보낼 수 있다 (다른 사람에게 직접 보내는 조작 차단)
//   · 소켓마다 초당 메시지 수 · 크기 제한 (도배·과부하 차단)
//   · 비밀번호 확인·토큰 비교는 시간차가 없는 비교 · 8번 틀리면 10분 잠금
//   · 계정 저장: 돈이 비정상적으로 빨리 늘면 잘라낸다 (콘솔 조작 방지 · 시간당 한도)
const MAX_PLAYERS = 40; // 부하 시험(로컬 workerd): 40명 한곳에 몰려도 지연 p95 약 20ms · 50명부터 방장 중계량·몰림 시 지연이 급히 늘어남
const EV_CAP = { meteor: 15600, vanHelp: 3900, vanBag: 10400, thief: 7800, parcel: 4550, bounty: 15000, tag: 2000 }; // 돌발 사건 보상 상한 (클라이언트 99_zzl_events.js와 같게)
const PUB_RE = /^PUB\d{2}$/; // 로비에 보이는 공개방 (클라이언트 PUBLIC_ROOMS = PUB01~PUB20)
const ORIGINS = ['https://absolute-thing.pages.dev', 'https://seobuly-city.pages.dev']; // 새 주소 + 전환용 옛 주소. EXTRA_ORIGINS로도 추가된다
const PREVIEW_RE = /^https:\/\/[0-9a-f]{8}\.(absolute-thing|seobuly-city)\.pages\.dev$/; // Pages 배포별 미리보기 주소
const okOrigin = (o, env) => !o || ORIGINS.includes(o) || PREVIEW_RE.test(o) || String(env.EXTRA_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean).includes(o) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
const BASE_H = { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'", 'X-Frame-Options': 'DENY' };
const corsH = o => Object.assign({}, BASE_H, o ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600', 'Vary': 'Origin' } : {});
const json = (o, s = 200, origin) => new Response(JSON.stringify(o), { status: s, headers: corsH(origin) });
// ---- 계정 ----
// 닉네임 = 계정 이름 (서버 전체에서 하나뿐). 비밀번호는 브라우저에서 PBKDF2로 한 번 갈아서(k) 보내고,
// 서버는 그 값에 소금을 쳐서 SHA-256으로 한 번 더 갈아 저장한다 → 서버에도 비밀번호 원문은 없다.
const NICK_RE = /^[0-9A-Za-z가-힣_]{2,12}$/;
const acctKey = n => { if (typeof n !== 'string') return null; n = n.normalize('NFC').trim(); return NICK_RE.test(n) ? n.toLowerCase() : null; };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const rndHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const safeEq = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }; // 시간차 공격 방지
const TOK_DAYS = 60;
// ---- 2단계 인증 (TOTP: 구글 OTP · 마이크로소프트 Authenticator 등) · 복구 코드 ----
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32enc = u => { let bits = 0, v = 0, o = ''; for (const x of u) { v = (v << 8) | x; bits += 8; while (bits >= 5) { o += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) o += B32[(v << (5 - bits)) & 31]; return o; };
const b32dec = s => { s = String(s).toUpperCase().replace(/[^A-Z2-7]/g, ''); let bits = 0, v = 0; const o = []; for (const c of s) { v = (v << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } } return new Uint8Array(o); };
async function totpAt(secret, ctr) {
  const key = await crypto.subtle.importKey('raw', b32dec(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const msg = new Uint8Array(8); let c = ctr; for (let i = 7; i >= 0; i--) { msg[i] = c & 255; c = Math.floor(c / 256); }
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg)); const o = h[19] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, '0');
}
async function totpOk(secret, code, last) { // 앞뒤 30초까지 허용 · 같은 코드 두 번 사용 금지
  code = String(code || '').replace(/\D/g, ''); if (!secret || code.length !== 6) return 0; const c0 = Math.floor(Date.now() / 30000);
  for (const d of [0, -1, 1]) { const c = c0 + d; if (c <= (last || 0)) continue; if (safeEq(await totpAt(secret, c), code)) return c; } return 0;
}
const rcMake = () => Array.from({ length: 8 }, () => { const h = rndHex(5).toUpperCase(); return h.slice(0, 5) + '-' + h.slice(5); });
const rcNorm = s => String(s || '').toUpperCase().replace(/[^0-9A-F]/g, '');
// ---- 접속 기록 (관리자만 볼 수 있다) ----
async function logEv(env, o) { try { await env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName('__log__')).fetch(new Request('https://log/logadd', { method: 'POST', body: JSON.stringify(o) })); } catch (e) { } }
const devOf = ua => { ua = String(ua || ''); return /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '?'; };
const reqInfo = async req => ({ ip: (await sha('logip:' + (req.headers.get('CF-Connecting-IP') || 'local'))).slice(0, 8), cc: String(req.headers.get('CF-IPCountry') || '').slice(0, 2), dv: devOf(req.headers.get('User-Agent')) });
// 저장 데이터 검사: 객체 · 100KB 이하 · 돈은 0~1000억 정수 · 카드 잔액은 0~100만(한도)
const CARD_LIMIT = 1000000;
function cleanSave(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  let s; try { s = JSON.stringify(d); } catch (e) { return null; } if (s.length > 100000) return null;
  d = JSON.parse(s); d.money = Math.max(0, Math.min(1e11, Math.floor(+d.money || 0))); d.card = Math.max(0, Math.min(CARD_LIMIT, Math.floor(+d.card || 0)));
  const B = d.w1 && typeof d.w1 === 'object' && d.w1.bank && typeof d.w1.bank === 'object' ? d.w1.bank : null;
  if (B) { // 예금 3건 · 합계 500만 원 · 대출 원금 100만 원까지
    if (!Array.isArray(B.dep)) B.dep = []; B.dep = B.dep.slice(0, 3).filter(x => x && typeof x === 'object'); let room = 5e6; for (const x of B.dep) { x.amt = Math.max(0, Math.min(room, Math.floor(+x.amt || 0))); room -= x.amt; }
    if (B.loan && typeof B.loan === 'object') { B.loan.p = Math.max(0, Math.min(1e6, Math.floor(+B.loan.p || 0))); B.loan.i = Math.max(0, Math.min(2e5, Math.floor(+B.loan.i || 0))); } else B.loan = null;
  }
  return d;
}
// 재산 = 현금 + 카드 + 정기예금 - 대출 남은 돈 - 빚 (예금으로 옮겨 속도 제한을 피하지 못하게)
const depSum = d => { const b = d && d.w1 && d.w1.bank; if (!b || !Array.isArray(b.dep)) return 0; let s = 0; for (const x of b.dep.slice(0, 3)) s += Math.max(0, Math.floor(+(x && x.amt) || 0)); return s; };
const loanOwed = d => { const l = d && d.w1 && d.w1.bank && d.w1.bank.loan; return l && typeof l === 'object' ? Math.max(0, Math.floor(+l.p || 0)) + Math.max(0, Math.floor(+l.i || 0)) : 0; };
const wealth = d => (d ? (d.money | 0) + (d.card | 0) + depSum(d) - loanOwed(d) - Math.max(0, Math.min(1e9, Math.floor(+d.debt || 0))) : 0);
// 저장 검사 (계정·서버 손님 저장 공통): 업적 수는 한 번에 5개까지만 늘고, 재산이 늘어나는 속도를 제한한다
// (한 번에 최대 800만 원 · 초당 2만 원씩 다시 찬다 = 시간당 최대 약 7,200만 원) → 넘치면 현금 → 카드 → 예금 순서로 잘라낸다
async function guardSave(S, data, now) {
  const prev = await S.get('data');
  { const pa = prev && Array.isArray(prev.ach) ? prev.ach.length : 0; let A = Array.isArray(data.ach) ? [...new Set(data.ach.filter(x => typeof x === 'string' && /^[a-z0-9_]{1,24}$/i.test(x)))] : []; if (A.length > 120) A = A.slice(0, 120); if (prev && A.length > pa + 5) A = A.slice(0, pa + 5); data.ach = A; }
  const eb = (await S.get('eb')) || { b: 8e6, t: now }; let cutM = 0, cutC = 0, sus = false;
  eb.b = Math.min(8e6, eb.b + Math.max(0, now - eb.t) / 1000 * 20000); eb.t = now;
  if (prev && wealth(data) > wealth(prev)) { // 현금 + 카드 + 예금 합계로 본다 (카드·예금으로 옮겨 우회하지 못하게)
    const inc = wealth(data) - wealth(prev);
    if (inc > eb.b) { let cut = Math.ceil(inc - eb.b); cutM = Math.min(cut, data.money); data.money -= cutM; cut -= cutM; cutC = Math.min(cut, data.card); data.card -= cutC; cut -= cutC; const B = data.w1 && data.w1.bank; if (cut > 0 && B && Array.isArray(B.dep)) for (const x of B.dep) { const t = Math.min(cut, x.amt); x.amt -= t; cut -= t; } eb.b = 0; sus = true; } else eb.b -= inc;
  }
  await S.put('eb', eb);
  return { cutM, cutC, sus };
}
// 처음 서버에 올리는 손님 저장(이 기기에 있던 진행): 재산 합계 100만 원까지 · 물건·탄약 개수 상한 · 다른 세계의 집·땅 소유는 가져오지 않는다
const IMPORT_CAP = 1000000;
function cleanImport(d) {
  d = cleanSave(d); if (!d) return null;
  let over = wealth(d) - IMPORT_CAP;
  if (over > 0) { const m = Math.min(over, d.money); d.money -= m; over -= m; const c = Math.min(over, d.card); d.card -= c; over -= c; const B = d.w1 && d.w1.bank; if (over > 0 && B && Array.isArray(B.dep)) for (const x of B.dep) { const t = Math.min(over, x.amt); x.amt -= t; over -= t; } }
  const capObj = (o, max, n = 60) => { if (!o || typeof o !== 'object' || Array.isArray(o)) return {}; const r = {}; let i = 0; for (const k of Object.keys(o)) { if (i++ >= n || !/^[A-Za-z0-9_]{1,20}$/.test(k)) continue; const v = Math.floor(+o[k] || 0); if (v > 0) r[k] = Math.min(max, v); } return r; };
  const INV = { grenade: 10, tbomb: 3, mine: 6, c4: 4 };
  d.inv = capObj(d.inv, 99); for (const k in INV) if (d.inv[k] > INV[k]) d.inv[k] = INV[k];
  d.ammo = capObj(d.ammo, 999); d.mag = capObj(d.mag, 200); d.weapons = capObj(d.weapons, 1, 40);
  if (Array.isArray(d.garage)) d.garage = d.garage.slice(0, 12); else d.garage = [];
  d.homePlot = null; d.keys = []; delete d.pos; // 다른 세계의 집·위치는 이 서버 세계와 맞지 않는다
  d.debt = Math.max(0, Math.min(1e9, Math.floor(+d.debt || 0)));
  return d;
}
const profStub = (env, pf) => env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(pf));
const profCall = async (env, pf, o) => { try { return await (await profStub(env, pf).fetch(new Request('https://gst/gst', { method: 'POST', body: JSON.stringify(o) }))).json(); } catch (e) { return { err: 'net' }; } };
const GID_RE = /^[0-9a-f]{24}$/, GK_RE = /^[0-9a-f]{32}$/;
const acctStub = (env, key) => env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName('acct:' + key));
const acctCall = (env, key, o) => acctStub(env, key).fetch(new Request('https://acct/acct', { method: 'POST', body: JSON.stringify(o) }));
// IP별 요청 횟수 제한 (IP마다 작은 Durable Object 하나가 최근 요청 시각을 센다)
async function limited(env, req, k, max, winSec) {
  const ip = req.headers.get('CF-Connecting-IP') || 'local';
  try { const r = await env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName('ip:' + ip)).fetch(new Request(`https://ip/hit?k=${k}&max=${max}&win=${winSec}`)); return r.status === 429; } catch (e) { return false; }
}
const wsRefuse = (sys, code) => { const p = new WebSocketPair(); p[1].accept(); p[1].send(JSON.stringify({ sys })); p[1].close(code, sys); return new Response(null, { status: 101, webSocket: p[0] }); };

export default {
  async fetch(req, env) {
    const url = new URL(req.url); const origin = req.headers.get('Origin') || '';
    if (!okOrigin(origin, env)) return json({ error: 'origin' }, 403); // 다른 사이트에서 몰래 부르는 요청 차단
    const O = origin || null;
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsH(O) });
    if (url.pathname === '/ws') {
      const room = (url.searchParams.get('room') || '').toUpperCase(); const id = url.searchParams.get('id') || '';
      if (!/^[A-Z0-9]{3,10}$/.test(room)) return json({ error: 'bad room' }, 400, O);
      if (!/^[A-Za-z0-9_-]{2,40}$/.test(id)) return json({ error: 'bad id' }, 400, O);
      if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'expected websocket' }, 426, O);
      if (await limited(env, req, 'ws', 20, 60)) return wsRefuse('slow', 4029); // 접속 폭주 차단
      // 계정이 있는 닉네임은 로그인한 본인만 쓸 수 있다
      // (g) 멀티플레이는 로그인한 계정만: 닉네임의 계정 + 유효한 로그인 토큰이 없으면 방에 못 들어온다
      const key = acctKey(url.searchParams.get('n') || ''); const tok = url.searchParams.get('tok') || '';
      if (!key || !tok) return wsRefuse('needacct', 4001);
      { let j = {}; try { j = await (await acctCall(env, key, { op: 'check', tok })).json(); } catch (e) { j = { err: 'net' }; } if (j.err === 'noacct' || j.err === 'tok') return wsRefuse('needacct', 4001); if (!j.ok) return wsRefuse('slow', 4029); }
      // 서버 방의 손님(로그인 안 함) 진행 저장: 기기마다 손님 id + 비밀값 → 손님 저장소(DO) 하나. 방장은 남의 데이터를 저장하지 않는다
      const H = new Headers(req.headers); H.delete('X-Prof'); H.delete('X-IPH'); H.delete('X-Adm');
      { const ast = url.searchParams.get('ast') || ''; if (/^[0-9a-f]{48}$/.test(ast)) { let j = {}; try { j = await (await env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName('__admin__')).fetch(new Request('https://adm/adm', { method: 'POST', body: JSON.stringify({ op: 'chk', ast, nick: (url.searchParams.get('n') || '').normalize('NFC').trim() }) }))).json(); } catch (e) { } if (j.ok) H.set('X-Adm', '1'); } } // 관리자 세션이 맞을 때만 이 접속을 관리자로 표시 // 밖에서 붙여 온 값은 버린다
      const gid = url.searchParams.get('gid') || '', gk = url.searchParams.get('gk') || '';
      void gid; void gk; // (g) 손님 서버 저장은 끔: 손님은 멀티에 못 들어오고, 진행 상황도 저장하지 않는다
      H.set('X-IPH', (await sha('imp:' + (req.headers.get('CF-Connecting-IP') || 'local'))).slice(0, 24));
      { const ri = await reqInfo(req); const lp = logEv(env, Object.assign({ ev: 'join', nick: (url.searchParams.get('n') || '').normalize('NFC').trim().slice(0, 12), room }, ri)); await lp; }
      return env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName('room:' + room)).fetch(new Request(req.url, { method: req.method, headers: H }));
    }
    // (g2) 관리자 로그인: 서버만 확인한다 (클라이언트에는 공개키도 비번 해시도 없다)
    if (url.pathname === '/adm' && req.method === 'POST') {
      const txt = await req.text(); if (txt.length > 4000) return json({ err: 'big' }, 413, O);
      let b; try { b = JSON.parse(txt); } catch (e) { return json({ err: 'bad' }, 400, O); } if (!b || typeof b.op !== 'string') return json({ err: 'bad' }, 400, O);
      if (await limited(env, req, 'adm', b.op === 'vfy' ? 40 : 15, 600)) return json({ err: 'slow' }, 429, O);
      const ipH = (await sha('admip:' + (req.headers.get('CF-Connecting-IP') || 'local'))).slice(0, 24);
      if (b.op === 'login') { const key = acctKey(b.nick); if (!key) return json({ err: 'acct' }, 200, O); let j = {}; try { j = await (await acctCall(env, key, { op: 'check', tok: String(b.tok || '') })).json(); } catch (e) { } if (!j.ok) return json({ err: 'acct' }, 200, O); b.nick = b.nick.normalize('NFC').trim(); }
      if (b.op === 'log') { // 관리자 세션이 맞아야 접속 기록을 준다
        const c = await (await env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName('__admin__')).fetch(new Request('https://adm/adm', { method: 'POST', body: JSON.stringify({ op: 'chk', ast: String(b.ast || ''), nick: String(b.nick || '').normalize('NFC').trim() }) }))).json().catch(() => ({}));
        if (!c.ok) return json({ err: 'ses' }, 200, O);
        const r = await env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName('__log__')).fetch(new Request('https://log/logget', { method: 'POST', body: JSON.stringify({ days: Math.max(1, Math.min(30, b.days | 0 || 3)), q: String(b.q || '').slice(0, 12) }) }));
        return new Response(await r.text(), { status: 200, headers: corsH(O) });
      }
      if (b.op === 'udel') { // 관리자: 다른 계정 삭제 (관리자 세션 필요)
        const c = await (await env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName('__admin__')).fetch(new Request('https://adm/adm', { method: 'POST', body: JSON.stringify({ op: 'chk', ast: String(b.ast || ''), nick: String(b.nick || '').normalize('NFC').trim() }) }))).json().catch(() => ({}));
        if (!c.ok) return json({ err: 'ses' }, 200, O);
        const tk = acctKey(String(b.target || '')); if (!tk) return json({ err: 'noacct' }, 200, O);
        const j = await (await acctCall(env, tk, { op: 'adminDel', nick: String(b.target).normalize('NFC').trim() })).json().catch(() => ({}));
        if (j.ok) { try { await env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName('__rank__')).fetch(new Request('https://rank/rankdel', { method: 'POST', body: JSON.stringify({ k: tk }) })); } catch (e) { } await logEv(env, Object.assign({ ev: 'admin-del', nick: String(b.target).slice(0, 12), room: String(b.nick || '').slice(0, 10) }, await reqInfo(req))); }
        return json(j.ok ? { ok: 1 } : { err: j.err || 'fail' }, 200, O);
      }
      b.ip = ipH; const r = await env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName('__admin__')).fetch(new Request('https://adm/adm', { method: 'POST', body: JSON.stringify(b) }));
      return new Response(await r.text(), { status: r.status, headers: corsH(O) });
    }
    if (url.pathname === '/acct' && req.method === 'POST') {
      if (Number(req.headers.get('content-length') || 0) > 120000) return json({ err: 'big' }, 413, O);
      const txt = await req.text(); if (txt.length > 120000) return json({ err: 'big' }, 413, O);
      let b; try { b = JSON.parse(txt); } catch (e) { return json({ err: 'bad' }, 400, O); }
      if (!b || typeof b !== 'object' || typeof b.op !== 'string') return json({ err: 'bad' }, 400, O);
      if (await limited(env, req, 'acct', 40, 60)) return json({ err: 'slow' }, 429, O);
      if (b.op === 'reg' && await limited(env, req, 'reg', 5, 3600)) return json({ err: 'slow' }, 429, O); // 가입은 IP당 시간에 5번
      if (b.op === 'adminDel') return json({ err: 'op' }, 403, O); // 관리자 삭제는 /adm 으로만
      if ((b.op === 'reset' || b.op === 'del') && await limited(env, req, 'acsec', 6, 3600)) return json({ err: 'slow' }, 429, O); // 복구·삭제는 IP당 시간에 6번
      const key = acctKey(b.nick); if (!key) return json({ err: 'nick' }, 200, O);
      b.nick = b.nick.normalize('NFC').trim(); const r = await acctCall(env, key, b);
      const rt = await r.text();
      if (['reg', 'login', 'reset', 'del', 'logout', 'totpOn', 'totpOff', 'revokeAll', 'pw'].includes(b.op)) {
        let j = {}; try { j = JSON.parse(rt); } catch (e) { }
        const ev = b.op === 'login' ? (j.ok ? 'login' : j.err === 'otp' ? 'login-2fa' : j.err === 'locked' ? 'login-locked' : 'login-fail') : (j.ok ? b.op : b.op + '-fail');
        if (!(b.op === 'login' && j.err === 'noacct')) await logEv(env, Object.assign({ ev, nick: b.nick }, await reqInfo(req)));
        if (b.op === 'del' && j.ok) { try { await env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName('__rank__')).fetch(new Request('https://rank/rankdel', { method: 'POST', body: JSON.stringify({ k: key }) })); } catch (e) { } }
      }
      return new Response(rt, { status: r.status, headers: corsH(O) });
    }
    if (url.pathname === '/rank' && req.method === 'GET') { const r = await env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName('__rank__')).fetch(new Request('https://rank/rank')); return new Response(await r.text(), { status: r.status, headers: corsH(O) }); }
    if (url.pathname === '/rooms' && req.method === 'GET') { const r = await env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName('__lobby__')).fetch(new Request('https://lobby/rooms')); return new Response(await r.text(), { status: r.status, headers: corsH(O) }); }
    if (url.pathname === '/cb' && (req.method === 'GET' || req.method === 'POST')) return communityFront(req, env, url, O);
    return json({ ok: true, name: '서불리 시티 서버' }, 200, O);
  },
};

// ================= 커뮤니티 게시판 (DO 하나 '__community__' · SQLite) =================
//  · 글/댓글은 글자로만 다룬다 (게임 화면도 textContent로만 그림 → 스크립트 끼워넣기 불가)
//  · IP마다 글 10분에 3개 · 댓글 분당 6개 · 좋아요/신고 분당 20번, 같은 내용 반복 금지, 링크 금지, 욕설은 가림
//  · 계정이 있는 닉네임은 로그인 토큰이 맞아야 쓸 수 있다 (남 사칭 차단)
//  · 숨기기/지우기는 관리자 서명(Ed25519, ADMIN_PUB)이 맞아야 한다. 신고 5명이면 자동으로 숨김
const CB_CATS = ['free', 'qna', 'brag', 'idea', 'tip', 'pol', 'job']; // tip=제보(경찰 수사함) · pol=정치 · job=구인 (S-Net)
const CB_BAD = ['씨발', '시발', '씨바', '시바ㄹ', 'ㅅㅂ', 'ㅆㅂ', '병신', 'ㅂㅅ', '븅신', '좆', '존나', '졸라', 'ㅈㄴ', '개새', '개색', '지랄', 'ㅈㄹ', '미친놈', '미친년', '닥쳐', '꺼져', '엠창', '느금', '니애미', '니미', '애미', '애비', '창녀', '걸레', 'fuck', 'shit', 'bitch'];
const cbClean = (v, max) => {
  if (typeof v !== 'string') return '';
  v = v.normalize('NFC').replace(/[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/(.)\1{9,}/gu, '$1$1$1$1$1').trim();
  return [...v].slice(0, max).join('');
};
const cbMask = v => { let o = v; for (const w of CB_BAD) { const re = new RegExp(w.split('').map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s.·_\\-0-9]*'), 'gi'); o = o.replace(re, m => '○'.repeat(Math.min(4, [...m].length))); } return o; };
const cbLink = v => /(https?:\/\/|www\.|\.(com|net|kr|io|gg|xyz|ly|me)\b|discord\.gg|open\.kakao|t\.me\/)/i.test(v);
async function cbVerify(env, msg, sig) {
  const pub = String(env.ADMIN_PUB || ''); if (!/^[0-9a-f]{64}$/.test(pub) || !/^[0-9a-f]{128}$/.test(String(sig || ''))) return false;
  const un = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
  for (const alg of [{ name: 'Ed25519' }, { name: 'NODE-ED25519', namedCurve: 'NODE-ED25519' }]) {
    try { const k = await crypto.subtle.importKey('raw', un(pub), alg, false, ['verify']); return await crypto.subtle.verify(alg, k, un(sig), new TextEncoder().encode(msg)); } catch (e) { }
  }
  return false;
}
async function communityFront(req, env, url, O) {
  const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName('__community__'));
  const ip = req.headers.get('CF-Connecting-IP') || 'local';
  const who = (await sha('cb:' + ip)).slice(0, 24); // IP 원문은 저장하지 않는다
  if (req.method === 'GET') {
    if (await limited(env, req, 'cbr', 90, 60)) return json({ err: 'slow' }, 429, O);
    const sp = new URLSearchParams(url.searchParams);
    if (sp.get('adm') === '1') { const ts = +sp.get('ts') || 0; if (Math.abs(Date.now() - ts) > 300000 || !(await cbVerify(env, `cb-admin|list|0|0|${ts}`, sp.get('sig')))) sp.delete('adm'); } // 숨긴 글 보기는 관리자 서명이 있을 때만
    sp.delete('sig'); sp.delete('ts');
    const r = await stub.fetch(new Request('https://cb/cb/get?' + sp.toString(), { headers: { 'x-who': who } }));
    return new Response(await r.text(), { status: r.status, headers: corsH(O) });
  }
  if (Number(req.headers.get('content-length') || 0) > 8000) return json({ err: 'big' }, 413, O);
  const txt = await req.text(); if (txt.length > 8000) return json({ err: 'big' }, 413, O);
  let b; try { b = JSON.parse(txt); } catch (e) { return json({ err: 'bad' }, 400, O); }
  if (!b || typeof b !== 'object' || typeof b.op !== 'string') return json({ err: 'bad' }, 400, O);
  const lim = { post: ['cbp', 3, 600], cmt: ['cbc', 6, 60], like: ['cbl', 20, 60], report: ['cbl', 20, 60], admin: ['cba', 60, 60] }[b.op];
  if (!lim) return json({ err: 'bad' }, 400, O);
  if (await limited(env, req, lim[0], lim[1], lim[2])) return json({ err: 'slow' }, 429, O);
  if (b.op === 'post' || b.op === 'cmt') {
    const nick = typeof b.nick === 'string' ? b.nick.normalize('NFC').trim() : '';
    if (!NICK_RE.test(nick)) return json({ err: 'nick' }, 200, O);
    const key = acctKey(nick); // 계정 닉네임이면 본인 확인
    let j = {}; try { j = await (await acctCall(env, key, { op: 'check', tok: typeof b.tok === 'string' ? b.tok : '' })).json(); } catch (e) { }
    if (j.err === 'tok') return json({ err: 'namelock' }, 200, O);
    b.nick = nick; b.ver = j.ok ? 1 : 0;
  }
  if (b.op === 'admin') {
    const ts = +b.ts || 0; if (Math.abs(Date.now() - ts) > 300000) return json({ err: 'time' }, 200, O);
    const msg = `cb-admin|${b.act}|${b.pid | 0}|${b.cid | 0}|${ts}`;
    if (!(await cbVerify(env, msg, b.sig))) return json({ err: 'auth' }, 403, O);
    b.okAdmin = 1;
  }
  delete b.tok; delete b.sig;
  const r = await stub.fetch(new Request('https://cb/cb/do', { method: 'POST', body: JSON.stringify(b), headers: { 'x-who': who } }));
  return new Response(await r.text(), { status: r.status, headers: corsH(O) });
}

export class GameRoom {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.host = null; this.room = null; this.rl = new Map(); this.hits = {}; this.xl = new Map(); this.tk = new Map();
    ctx.blockConcurrencyWhile(async () => { this.host = (await ctx.storage.get('host')) || null; this.room = (await ctx.storage.get('room')) || null; });
  }
  // 지금 접속 중인 플레이어: id → WebSocket (잠들었다 깨어나도 attachment로 복구)
  peers(except) {
    const m = new Map();
    for (const ws of this.ctx.getWebSockets()) { if (ws === except) continue; let a = null; try { a = ws.deserializeAttachment(); } catch (e) { } if (a && a.id) m.set(a.id, ws); }
    return m;
  }
  send(ws, o) { try { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch (e) { } }
  cbInit() {
    if (this._cb) return; this._cb = 1; const q = this.ctx.storage.sql;
    q.exec(`CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY AUTOINCREMENT, cat TEXT, nick TEXT, ver INTEGER, title TEXT, body TEXT, t INTEGER, likes INTEGER DEFAULT 0, cc INTEGER DEFAULT 0, hid INTEGER DEFAULT 0, rep INTEGER DEFAULT 0, who TEXT)`);
    q.exec(`CREATE TABLE IF NOT EXISTS cmts (id INTEGER PRIMARY KEY AUTOINCREMENT, pid INTEGER, nick TEXT, ver INTEGER, body TEXT, t INTEGER, hid INTEGER DEFAULT 0, rep INTEGER DEFAULT 0, who TEXT)`);
    q.exec(`CREATE TABLE IF NOT EXISTS acts (k TEXT PRIMARY KEY, t INTEGER)`); // 좋아요·신고 한 번만
    q.exec(`CREATE INDEX IF NOT EXISTS cm_pid ON cmts(pid)`);
  }
  async cb(url, req) {
    this.cbInit(); const q = this.ctx.storage.sql, who = req.headers.get('x-who') || 'x', now = Date.now();
    const rows = (sql, ...a) => q.exec(sql, ...a).toArray();
    const pubP = p => ({ id: p.id, cat: p.cat, nick: p.nick, ver: p.ver, title: p.title, body: p.body, t: p.t, likes: p.likes, cc: p.cc, hid: p.hid, mine: p.who === who ? 1 : 0 });
    if (url.pathname === '/cb/get') {
      const sp = url.searchParams, adm = sp.get('adm') === '1';
      if (sp.get('id')) {
        const id = +sp.get('id') | 0; const p = rows('SELECT * FROM posts WHERE id = ?', id)[0];
        if (!p || (p.hid && !adm)) return json({ err: 'none' });
        const c = rows('SELECT * FROM cmts WHERE pid = ? ORDER BY id ASC LIMIT 200', id).filter(c => adm || !c.hid).map(c => ({ id: c.id, nick: c.nick, ver: c.ver, body: c.body, t: c.t, hid: c.hid, mine: c.who === who ? 1 : 0 }));
        const liked = rows('SELECT k FROM acts WHERE k = ?', `l:${id}:${who}`).length > 0;
        return json({ post: pubP(p), cmts: c, liked });
      }
      const cat = CB_CATS.includes(sp.get('cat')) ? sp.get('cat') : null, sort = sp.get('sort') === 'top' ? 'top' : 'new', pg = Math.max(0, Math.min(50, +sp.get('pg') | 0));
      const where = (adm ? '1=1' : 'hid = 0') + (cat ? ' AND cat = ?' : '');
      const order = sort === 'top' ? 'likes DESC, cc DESC, id DESC' : 'id DESC';
      const args = cat ? [cat] : [];
      const L = rows(`SELECT * FROM posts WHERE ${where} ${sort === 'top' ? 'AND t > ' + (now - 30 * 864e5) : ''} ORDER BY ${order} LIMIT 20 OFFSET ${pg * 20}`, ...args);
      const n = rows(`SELECT COUNT(*) AS n FROM posts WHERE ${where}`, ...args)[0].n;
      return json({ posts: L.map(p => Object.assign(pubP(p), { body: [...p.body].slice(0, 80).join('') })), n, pg });
    }
    let b = {}; try { b = await req.json(); } catch (e) { }
    if (b.op === 'post') {
      const cat = CB_CATS.includes(b.cat) ? b.cat : 'free', title = cbClean(b.title, 40), body = cbClean(b.body, 500);
      if ([...title].length < 2) return json({ err: 'title' }); if ([...body].length < 2) return json({ err: 'body' });
      if (cbLink(title) || cbLink(body)) return json({ err: 'link' });
      const dup = rows('SELECT id FROM posts WHERE who = ? AND (body = ? OR title = ?) AND t > ?', who, body, title, now - 3600e3); if (dup.length) return json({ err: 'dup' });
      q.exec('INSERT INTO posts (cat, nick, ver, title, body, t, who) VALUES (?, ?, ?, ?, ?, ?, ?)', cat, b.nick, b.ver ? 1 : 0, cbMask(title), cbMask(body), now, who);
      const id = rows('SELECT last_insert_rowid() AS id')[0].id;
      const cnt = rows('SELECT COUNT(*) AS n FROM posts')[0].n; // 너무 많으면 오래된 것부터 정리 (3000개 유지)
      if (cnt > 3000) { const old = rows('SELECT id FROM posts ORDER BY id ASC LIMIT ?', cnt - 3000).map(r => r.id); for (const o of old) { q.exec('DELETE FROM cmts WHERE pid = ?', o); q.exec('DELETE FROM posts WHERE id = ?', o); } }
      return json({ ok: 1, id });
    }
    if (b.op === 'cmt') {
      const pid = +b.pid | 0, body = cbClean(b.body, 200); const p = rows('SELECT id, hid FROM posts WHERE id = ?', pid)[0];
      if (!p || p.hid) return json({ err: 'none' }); if ([...body].length < 1) return json({ err: 'body' }); if (cbLink(body)) return json({ err: 'link' });
      if (rows('SELECT COUNT(*) AS n FROM cmts WHERE pid = ?', pid)[0].n >= 200) return json({ err: 'full' });
      if (rows('SELECT id FROM cmts WHERE who = ? AND body = ? AND t > ?', who, body, now - 600e3).length) return json({ err: 'dup' });
      q.exec('INSERT INTO cmts (pid, nick, ver, body, t, who) VALUES (?, ?, ?, ?, ?, ?)', pid, b.nick, b.ver ? 1 : 0, cbMask(body), now, who);
      q.exec('UPDATE posts SET cc = cc + 1 WHERE id = ?', pid);
      return json({ ok: 1 });
    }
    if (b.op === 'like') {
      const pid = +b.pid | 0, k = `l:${pid}:${who}`; const p = rows('SELECT id, who FROM posts WHERE id = ? AND hid = 0', pid)[0]; if (!p) return json({ err: 'none' });
      if (p.who === who) return json({ err: 'self' });
      if (rows('SELECT k FROM acts WHERE k = ?', k).length) { q.exec('DELETE FROM acts WHERE k = ?', k); q.exec('UPDATE posts SET likes = MAX(0, likes - 1) WHERE id = ?', pid); return json({ ok: 1, liked: false }); }
      q.exec('INSERT INTO acts (k, t) VALUES (?, ?)', k, now); q.exec('UPDATE posts SET likes = likes + 1 WHERE id = ?', pid);
      return json({ ok: 1, liked: true });
    }
    if (b.op === 'report') {
      const pid = +b.pid | 0, cid = +b.cid | 0, tb = cid ? 'cmts' : 'posts', id = cid || pid, k = `r:${tb}:${id}:${who}`;
      if (!rows(`SELECT id FROM ${tb} WHERE id = ?`, id).length) return json({ err: 'none' });
      if (rows('SELECT k FROM acts WHERE k = ?', k).length) return json({ ok: 1, already: 1 });
      q.exec('INSERT INTO acts (k, t) VALUES (?, ?)', k, now); q.exec(`UPDATE ${tb} SET rep = rep + 1, hid = CASE WHEN rep + 1 >= 5 THEN 1 ELSE hid END WHERE id = ?`, id);
      return json({ ok: 1 });
    }
    if (b.op === 'admin' && b.okAdmin) {
      const pid = +b.pid | 0, cid = +b.cid | 0, tb = cid ? 'cmts' : 'posts', id = cid || pid;
      if (b.act === 'hide' || b.act === 'show') q.exec(`UPDATE ${tb} SET hid = ?, rep = 0 WHERE id = ?`, b.act === 'hide' ? 1 : 0, id);
      else if (b.act === 'del') { if (cid) { const c = rows('SELECT pid FROM cmts WHERE id = ?', cid)[0]; q.exec('DELETE FROM cmts WHERE id = ?', cid); if (c) q.exec('UPDATE posts SET cc = MAX(0, cc - 1) WHERE id = ?', c.pid); } else { q.exec('DELETE FROM cmts WHERE pid = ?', pid); q.exec('DELETE FROM posts WHERE id = ?', pid); } }
      else return json({ err: 'bad' });
      return json({ ok: 1 });
    }
    return json({ err: 'bad' }, 400);
  }
  async fetch(req) {
    const url = new URL(req.url);
    // ---- 커뮤니티 게시판 ----
    if (url.pathname.startsWith('/cb/')) return this.cb(url, req);
    // ---- IP 요청 횟수 세기 (이 DO가 IP 하나를 맡는다 · 메모리에만 보관) ----
    if (url.pathname === '/hit') {
      const k = url.searchParams.get('k') || 'x', max = +url.searchParams.get('max') || 30, win = (+url.searchParams.get('win') || 60) * 1000, now = Date.now();
      const a = (this.hits[k] || []).filter(t => now - t < win); this.hits[k] = a;
      if (a.length >= max) return json({ ok: 0 }, 429); a.push(now); return json({ ok: 1 });
    }
    // ---- 로비(공개방 인원표) 전용 ----
    if (url.pathname === '/set') { const c = (await this.ctx.storage.get('counts')) || {}; const r = url.searchParams.get('room'); const n = +url.searchParams.get('n') || 0; if (r) { if (n > 0) c[r] = n; else delete c[r]; await this.ctx.storage.put('counts', c); } return json({ ok: true }); }
    if (url.pathname === '/rooms') { const c = (await this.ctx.storage.get('counts')) || {}; const o = {}; for (const k in c) if (PUB_RE.test(k)) o[k] = c[k]; return json(o); } // 공개방 인원만 (비공개방 코드는 절대 내보내지 않는다)
    // ---- 랭킹 (DO 하나: 계정이 저장될 때마다 돈·업적 수를 올린다) ----
    if (url.pathname === '/rankset') {
      let b = {}; try { b = await req.json(); } catch (e) { }
      if (b && b.k) {
        const B = (await this.ctx.storage.get('board')) || {};
        B[b.k] = { n: String(b.n || '').replace(/[<>&"'`]/g, '').slice(0, 12), m: Math.max(0, Math.min(1e11, Math.floor(+b.m || 0))), a: Math.max(0, Math.min(500, Math.floor(+b.a || 0))), t: Date.now() };
        const ks = Object.keys(B); if (ks.length > 500) ks.sort((x, y) => B[x].m - B[y].m).slice(0, ks.length - 500).forEach(k => delete B[k]);
        await this.ctx.storage.put('board', B);
      }
      return json({ ok: 1 });
    }
    if (url.pathname === '/rankdel') { let b = {}; try { b = await req.json(); } catch (e) { } const B = (await this.ctx.storage.get('board')) || {}; if (b && b.k && B[b.k]) { delete B[b.k]; await this.ctx.storage.put('board', B); } return json({ ok: 1 }); }
    // ---- 접속 기록 (DO 하나): 하루 단위로 2,000줄까지 · 30일 보관 ----
    if (url.pathname === '/logadd') {
      let b = {}; try { b = await req.json(); } catch (e) { } const now = Date.now(); const day = new Date(now + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
      const k = 'd:' + day; const L = (await this.ctx.storage.get(k)) || []; if (L.length < 2000) { L.push([now, String(b.ev || '').slice(0, 16), String(b.nick || '').slice(0, 12), String(b.room || '').slice(0, 10), String(b.ip || '').slice(0, 8), String(b.cc || '').slice(0, 2), String(b.dv || '').slice(0, 8)]); await this.ctx.storage.put(k, L); }
      const D = (await this.ctx.storage.get('days')) || []; if (!D.includes(day)) { D.push(day); D.sort(); while (D.length > 30) { await this.ctx.storage.delete('d:' + D.shift()); } await this.ctx.storage.put('days', D); }
      return json({ ok: 1 });
    }
    if (url.pathname === '/logget') {
      let b = {}; try { b = await req.json(); } catch (e) { } const D = ((await this.ctx.storage.get('days')) || []).slice(-(b.days || 3)); const q = String(b.q || '').toLowerCase(); let out = [];
      for (const d of D) { const L = (await this.ctx.storage.get('d:' + d)) || []; out = out.concat(q ? L.filter(e => String(e[2]).toLowerCase().includes(q)) : L); }
      out.sort((x, y) => y[0] - x[0]); const nicks = new Set(out.filter(e => e[1] === 'join' || e[1] === 'login').map(e => e[2]));
      return json({ ok: 1, n: out.length, users: nicks.size, L: out.slice(0, 1500) });
    }
    if (url.pathname === '/rank') {
      const L = Object.values((await this.ctx.storage.get('board')) || {});
      const top = f => L.slice().sort((x, y) => y[f] - x[f] || y.t - x.t).slice(0, 30).map(e => [e.n, e[f]]);
      return json({ money: top('m'), ach: top('a'), n: L.length });
    }
    // ---- 계정 (Durable Object 하나 = 계정 하나) ----
    if (url.pathname === '/acct') { let b = {}; try { b = await req.json(); } catch (e) { } return this.acct(b || {}); }
    if (url.pathname === '/adm') { let b = {}; try { b = await req.json(); } catch (e) { } return this.adm(b || {}); }
    if (url.pathname === '/gst') { let b = {}; try { b = await req.json(); } catch (e) { } return this.gst(b || {}); }
    // ---- 게임 방 접속 ----
    const id = (url.searchParams.get('id') || '').slice(0, 40); const room = (url.searchParams.get('room') || '').toUpperCase(); const sk = (url.searchParams.get('sk') || '').slice(0, 64);
    if (!id) return json({ error: 'no id' }, 400);
    if (room && room !== this.room) { this.room = room; await this.ctx.storage.put('room', room); }
    const pair = new WebSocketPair(); const client = pair[0], server = pair[1];
    this.ctx.acceptWebSocket(server);
    const peers = this.peers(server);
    const old = peers.get(id);
    if (old) { // 같은 id가 이미 있다: 같은 비밀값(sk)일 때만 재접속으로 보고 예전 연결을 정리, 아니면 새 연결을 거절 (남을 쫓아내는 사칭 방지)
      let oa = null; try { oa = old.deserializeAttachment(); } catch (e) { }
      if (oa && oa.sk && !safeEq(oa.sk, sk)) { this.send(server, { sys: 'iddup' }); try { server.close(4009, 'iddup'); } catch (e) { } return new Response(null, { status: 101, webSocket: client }); }
      try { old.serializeAttachment(null); old.close(4000, 'replaced'); } catch (e) { } peers.delete(id);
    }
    if (peers.size >= MAX_PLAYERS) { this.send(server, { sys: 'full' }); try { server.close(4001, 'full'); } catch (e) { } return new Response(null, { status: 101, webSocket: client }); }
    const pf = /^gst:[0-9a-f]{24}$/.test(req.headers.get('X-Prof') || '') ? req.headers.get('X-Prof') : null, ps = (await sha('ps:' + sk)).slice(0, 16);
    const adm = req.headers.get('X-Adm') === '1' ? 1 : 0;
    server.serializeAttachment({ id, t: Date.now(), sk, pf, ps, ih: String(req.headers.get('X-IPH') || '').slice(0, 24), adm, admOn: adm, n: String(url.searchParams.get('n') || '').normalize('NFC').trim().slice(0, 16) });
    if (!this.host || !peers.has(this.host)) { this.host = id; await this.ctx.storage.put('host', id); }
    const save = (await this.ctx.storage.get('save')) || null;
    let P = null; if (pf) { const r = await profCall(this.env, pf, { op: 'gload', sid: ps }); if (r.ok) P = r; }
    this.send(server, { sys: 'init', you: id, host: this.host, peers: [...peers.keys()], save, pon: P ? 1 : 0, pdata: P ? P.data : null, pbusy: P ? P.busy : 0, pimp: P ? P.canImp : 0 });
    if (this.host !== id) { const h = peers.get(this.host); if (h) this.send(h, { sys: 'join', id }); }
    this.report(peers.size + 1);
    return new Response(null, { status: 101, webSocket: client });
  }
  async acct(b) {
    const S = this.ctx.storage, now = Date.now(), a = await S.get('acct'), op = b.op;
    const goodK = k => typeof k === 'string' && /^[0-9a-f]{64}$/.test(k);
    const newTok = async () => { const t = rndHex(24); const L = ((await S.get('toks')) || []).filter(x => now - x.ts < TOK_DAYS * 864e5).slice(-4); L.push({ t, ts: now }); await S.put('toks', L); return t; };
    if (op === 'exists') return json({ exists: !!a });
    if (op === 'reg') {
      if (a) return json({ err: 'taken' }); if (!goodK(b.k)) return json({ err: 'bad' });
      const salt = rndHex(16); await S.put('acct', { nick: b.nick, salt, h: await sha(salt + b.k), ct: now });
      const data = cleanSave(b.data); if (data) { data.money = Math.min(data.money, 5e6); await S.put('data', data); } // 가입할 때 옮겨오는 손님 저장은 최대 500만 원까지
      return json({ ok: 1, tok: await newTok(), nick: b.nick, data: data || null });
    }
    if (!a) return json({ err: 'noacct' });
    if (op === 'adminDel') { await S.deleteAll(); return json({ ok: 1 }); } // 바깥 /acct 에서는 막혀 있고, 관리자 세션을 확인한 /adm udel 에서만 온다
    if (op === 'login' || op === 'pw') {
      const f = (await S.get('fails')) || { n: 0, until: 0, lv: 0 };
      if (f.until > now) return json({ err: 'locked', wait: Math.ceil((f.until - now) / 60000) });
      const fail = async () => { f.n++; let left = 6 - f.n; if (f.n >= 6) { f.n = 0; f.lv = Math.min(8, (f.lv || 0) + 1); f.until = now + Math.min(1440, 10 * 2 ** (f.lv - 1)) * 60000; left = 0; } await S.put('fails', f); return left; }; // 6번 틀리면 잠금: 10분 → 20분 → 40분 … 최대 하루
      if (!goodK(b.k) || !safeEq(await sha(a.salt + b.k), a.h)) { const left = await fail(); return json(left ? { err: 'pw', left } : { err: 'locked', wait: Math.ceil((f.until - now) / 60000) }); }
      if (a.totp) { // 2단계 인증: 인증 앱 6자리 코드 또는 복구 코드
        if (!b.otp && !b.rc) return json({ err: 'otp' });
        let ok = false;
        if (b.otp) { const c = await totpOk(a.totp, b.otp, a.tLast); if (c) { a.tLast = c; await S.put('acct', a); ok = true; } }
        else { const RC = (await S.get('rc')) || []; const hh = await sha('rc:' + rcNorm(b.rc)); const i = RC.indexOf(hh); if (i >= 0) { RC.splice(i, 1); await S.put('rc', RC); ok = true; } }
        if (!ok) { const left = await fail(); return json(left ? { err: 'otpbad', left } : { err: 'locked', wait: Math.ceil((f.until - now) / 60000) }); }
      }
      await S.put('fails', { n: 0, until: 0, lv: Math.max(0, (f.lv || 0) - 1) });
      if (op === 'pw') { if (!goodK(b.nk)) return json({ err: 'bad' }); const salt = rndHex(16); a.salt = salt; a.h = await sha(salt + b.nk); await S.put('acct', a); await S.put('toks', []); return json({ ok: 1, tok: await newTok() }); } // 비번 바꾸면 다른 기기는 전부 로그아웃
      const live = await S.get('live');
      return json({ ok: 1, tok: await newTok(), nick: a.nick, data: (await S.get('data')) || null, busy: !!(live && now - live.t < 45000) });
    }
    // 비밀번호 잊음 → 복구 코드로 새 비밀번호 (모든 기기 로그아웃)
    if (op === 'reset') {
      const f = (await S.get('fails')) || { n: 0, until: 0, lv: 0 }; if (f.until > now) return json({ err: 'locked', wait: Math.ceil((f.until - now) / 60000) });
      const RC = (await S.get('rc')) || []; const hh = await sha('rc:' + rcNorm(b.rc)); const i = RC.indexOf(hh);
      if (i < 0 || !goodK(b.nk)) { f.n++; if (f.n >= 6) { f.n = 0; f.lv = Math.min(8, (f.lv || 0) + 1); f.until = now + Math.min(1440, 10 * 2 ** (f.lv - 1)) * 60000; } await S.put('fails', f); return json({ err: 'rc' }); }
      RC.splice(i, 1); await S.put('rc', RC); const salt = rndHex(16); a.salt = salt; a.h = await sha(salt + b.nk); await S.put('acct', a); await S.put('toks', []); await S.put('fails', { n: 0, until: 0, lv: 0 });
      return json({ ok: 1, tok: await newTok(), nick: a.nick, data: (await S.get('data')) || null, rcLeft: RC.length });
    }
    // (g) P2P 참가표: 로그인한 사람이 받은 10분짜리 표를 방장이 서버에 물어 확인한다 (토큰은 방장에게 보이지 않는다)
    if (op === 'tixok') { const L = (await S.get('tix')) || []; return json(typeof b.tix === 'string' && /^[0-9a-f]{32}$/.test(b.tix) && L.some(x => safeEq(x.t, b.tix) && now < x.exp) ? { ok: 1 } : { err: 'tix' }); }
    const toks = (await S.get('toks')) || [];
    if (typeof b.tok !== 'string' || !toks.some(x => safeEq(x.t, b.tok) && now - x.ts < TOK_DAYS * 864e5)) return json({ err: 'tok' });
    if (op === 'check') return json({ ok: 1 });
    if (op === 'tix') { const t = rndHex(16); const L = ((await S.get('tix')) || []).filter(x => now < x.exp).slice(-3); L.push({ t, exp: now + 10 * 60000 }); await S.put('tix', L); return json({ ok: 1, tix: t }); }
    if (op === 'load') { const live = await S.get('live'); return json({ ok: 1, nick: a.nick, data: (await S.get('data')) || null, busy: !!(live && live.sid !== b.sid && now - live.t < 45000) }); }
    if (op === 'save') {
      const live = await S.get('live'); const sid = String(b.sid || '').slice(0, 20);
      if (live && live.sid !== sid && now - live.t < 45000) return json({ err: 'busy' }); // 다른 기기에서 플레이 중 → 덮어쓰기 금지 (돈 복사 방지)
      if (live && live.sid === sid && live.t && now - live.t < 4000 && !b.end) return json({ err: 'slow' }); // 저장은 4초에 한 번까지
      const data = cleanSave(b.data); if (!data) return json({ err: 'bad' });
      // 랭킹 업적 수 서버 검사: 업적 이름 모양 · 최대 개수 · 한 번 저장에 5개까지만 늘어난다 (업적 수 조작 방지)
      const g = await guardSave(S, data, now); if (g.sus) { a.sus = (a.sus || 0) + 1; await S.put('acct', a); }
      await S.put('data', data); await S.put('live', { sid, t: b.end ? 0 : now });
      const R = this.env.GAME_ROOMS.get(this.env.GAME_ROOMS.idFromName('__rank__')); // 랭킹 갱신 (응답은 기다리지 않는다)
      this.ctx.waitUntil(R.fetch(new Request('https://rank/rankset', { method: 'POST', body: JSON.stringify({ k: acctKey(a.nick), n: a.nick, m: Math.max(0, wealth(data)), a: Array.isArray(data.ach) ? data.ach.length : 0 }) })).catch(() => { }));
      return json({ ok: 1, money: data.money, card: data.card });
    }
    if (op === 'logout') { await S.put('toks', toks.filter(x => !safeEq(x.t, b.tok))); return json({ ok: 1 }); }
    // ---- 계정 보안 (로그인 토큰 필요) ----
    const pwOk = async () => goodK(b.k) && safeEq(await sha(a.salt + b.k), a.h);
    const twoOk = async () => { if (!a.totp) return true; if (b.otp) { const c = await totpOk(a.totp, b.otp, a.tLast); if (c) { a.tLast = c; await S.put('acct', a); return true; } return false; } if (b.rc) { const RC = (await S.get('rc')) || []; const hh = await sha('rc:' + rcNorm(b.rc)); const i = RC.indexOf(hh); if (i >= 0) { RC.splice(i, 1); await S.put('rc', RC); return true; } } return false; };
    if (op === 'info') { const RC = (await S.get('rc')) || []; return json({ ok: 1, totp: a.totp ? 1 : 0, rcLeft: RC.length, ct: a.ct || 0, sess: toks.filter(x => now - x.ts < TOK_DAYS * 864e5).length }); }
    if (op === 'totpNew') { if (a.totp) return json({ err: 'already' }); const sec = b32enc(crypto.getRandomValues(new Uint8Array(20))); a.tPend = sec; await S.put('acct', a); return json({ ok: 1, secret: sec, uri: `otpauth://totp/AbsoluteThing:${encodeURIComponent(a.nick)}?secret=${sec}&issuer=AbsoluteThing&digits=6&period=30` }); }
    if (op === 'totpOn') { if (!a.tPend) return json({ err: 'nopend' }); const c = await totpOk(a.tPend, b.otp, 0); if (!c) return json({ err: 'otpbad' }); a.totp = a.tPend; a.tLast = c; delete a.tPend; await S.put('acct', a); const R = rcMake(); await S.put('rc', await Promise.all(R.map(x => sha('rc:' + rcNorm(x))))); return json({ ok: 1, rc: R }); }
    if (op === 'totpOff') { if (!(await pwOk())) return json({ err: 'pw' }); if (!(await twoOk())) return json({ err: 'otpbad' }); delete a.totp; delete a.tLast; await S.put('acct', a); return json({ ok: 1 }); }
    if (op === 'rcNew') { if (!(await pwOk())) return json({ err: 'pw' }); if (!(await twoOk())) return json({ err: 'otpbad' }); const R = rcMake(); await S.put('rc', await Promise.all(R.map(x => sha('rc:' + rcNorm(x))))); return json({ ok: 1, rc: R }); }
    if (op === 'revokeAll') { await S.put('toks', toks.filter(x => safeEq(x.t, b.tok))); return json({ ok: 1 }); }
    if (op === 'del') { // 계정 삭제: 비밀번호 + (2단계 인증 켜져 있으면) 코드 + 닉네임 다시 입력
      if (String(b.confirm || '') !== a.nick) return json({ err: 'confirm' }); if (!(await pwOk())) return json({ err: 'pw' }); if (!(await twoOk())) return json({ err: 'otpbad' });
      await S.deleteAll(); return json({ ok: 1 });
    }
    return json({ err: 'op' });
  }
  // ---- (g2) 관리자: 일회용 문제(nonce) → 관리자 비번으로 만든 키의 서명을 서버가 ADMIN_PUB로 확인 → 관리자 세션(12시간) ----
  // 틀리면: 같은 IP 5번 → 1시간 잠금 · 전체 20번/시간 → 15분 전체 잠금
  async adm(b) {
    const S = this.ctx.storage, now = Date.now(), op = b.op, ip = String(b.ip || 'x').slice(0, 24);
    if (op === 'chk') { const L = (await S.get('ses')) || []; return json(L.some(x => safeEq(x.t, String(b.ast || '')) && x.nick === b.nick && now < x.exp) ? { ok: 1 } : { err: 'ses' }); }
    if (op === 'vfy') { const m = String(b.msg || ''); if (!/^sbc3d-admin-v2\|/.test(m) || m.length > 300) return json({ err: 'bad' }); return json((await cbVerify(this.env, m, b.sig)) ? { ok: 1 } : { err: 'sig' }); }
    const F = (await S.get('fails')) || {}, Gl = (await S.get('gfail')) || { n: 0, t: now, until: 0 }; const f = F[ip] || { n: 0, until: 0 };
    const locked = () => f.until > now ? Math.ceil((f.until - now) / 60000) : Gl.until > now ? Math.ceil((Gl.until - now) / 60000) : 0;
    if (op === 'chal') { if (locked()) return json({ err: 'locked', wait: locked() }); const n = rndHex(16); const C = ((await S.get('chal')) || []).filter(x => now < x.exp).slice(-30); C.push({ n, exp: now + 120000 }); await S.put('chal', C); return json({ ok: 1, n }); }
    if (op === 'login') {
      if (locked()) return json({ err: 'locked', wait: locked() });
      const C = (await S.get('chal')) || []; const i = C.findIndex(x => safeEq(x.n, String(b.n || '')) && now < x.exp); if (i < 0) return json({ err: 'chal' }); C.splice(i, 1); await S.put('chal', C);
      const ok = typeof b.nick === 'string' && await cbVerify(this.env, `sbc3d-adm-login|${b.nick}|${b.n}`, b.sig);
      if (!ok) {
        f.n++; if (f.n >= 5) { f.n = 0; f.until = now + 3600e3; } F[ip] = f; for (const k in F) if (!F[k].n && F[k].until < now) delete F[k]; await S.put('fails', F);
        if (now - Gl.t > 3600e3) { Gl.n = 0; Gl.t = now; } Gl.n++; if (Gl.n >= 20) { Gl.n = 0; Gl.t = now; Gl.until = now + 900e3; } await S.put('gfail', Gl);
        return json(f.until > now ? { err: 'locked', wait: 60 } : { err: 'pw', left: 5 - f.n });
      }
      delete F[ip]; await S.put('fails', F);
      const t = rndHex(24); const L = ((await S.get('ses')) || []).filter(x => now < x.exp).slice(-9); L.push({ t, nick: b.nick, exp: now + 12 * 3600e3 }); await S.put('ses', L);
      return json({ ok: 1, ast: t });
    }
    return json({ err: 'op' });
  }
  // ---- 서버 방 손님 진행 저장 ----
  pq(a) { if (!this.pend) this.pend = new Map(); let q = this.pend.get(a.id); if (!q || q.pf !== a.pf) { q = { v: null, t: 0, pf: a.pf }; this.pend.set(a.id, q); } return q; }
  async pflush(ws, a, end) {
    const q = this.pq(a); const now = Date.now();
    if (!q.v) { if (end) await profCall(this.env, a.pf, { op: 'gend', sid: a.ps }); return; }
    if (!end && now - q.t < 4500) return; // 4.5초에 한 번까지 (남은 것은 다음 메시지·나갈 때)
    const v = q.v; q.v = null; q.t = now;
    const r = await profCall(this.env, a.pf, { op: 'gsave', sid: a.ps, data: v, end: end ? 1 : 0 });
    if (r.err === 'net' && !q.v) q.v = v; // 실패하면 다시 보낼 수 있게 남긴다
    if (ws) this.send(ws, { sys: 'psaved', ok: r.ok ? 1 : 0, err: r.err || null, cutM: r.cutM || 0, cutC: r.cutC || 0 });
  }
  async pimport(ws, a, v) {
    let r = { err: 'bad' };
    if (v && typeof v === 'object' && !Array.isArray(v) && JSON.stringify(v).length <= 100000) {
      const lim = await this.env.GAME_ROOMS.get(this.env.GAME_ROOMS.idFromName('iph:' + (a.ih || 'x'))).fetch(new Request('https://ip/hit?k=imp&max=3&win=86400')).then(x => x.status === 429).catch(() => false);
      r = lim ? { err: 'slow' } : await profCall(this.env, a.pf, { op: 'gimport', sid: a.ps, data: v }); // 기기(IP)당 하루 3번까지
    }
    this.send(ws, { sys: 'pimported', ok: r.ok ? 1 : 0, err: r.err || null, data: r.data || null });
  }
  // 방 상태(땅·건물·시간·경제) 모양 검사
  cleanWorld(v) {
    let s; try { s = JSON.stringify(v); } catch (e) { return null; } if (s.length > 100000) return null;
    v = JSON.parse(s); if (!Array.isArray(v.plots)) v.plots = []; v.plots = v.plots.slice(0, 1500).filter(p => p && typeof p === 'object' && !Array.isArray(p));
    v.time = Number.isFinite(+v.time) ? +v.time : 0; if (v.econ && (typeof v.econ !== 'object' || Array.isArray(v.econ))) v.econ = null; v.at = Date.now();
    return v;
  }
  // 손님 저장소 (DO 하나 = 손님 하나): gauth 비밀값 확인(처음이면 등록) · gload · gsave(재산 증가 속도 검사) · gimport(한 번만, 상한) · gend
  async gst(b) {
    const S = this.ctx.storage, now = Date.now(), op = b.op, sid = String(b.sid || '').slice(0, 20);
    if (op === 'gauth') { if (!GK_RE.test(String(b.gk || ''))) return json({ err: 'bad' }); const h = await S.get('gk'); const mine = await sha('gk:' + b.gk); if (!h) { await S.put('gk', mine); await S.put('ct', now); return json({ ok: 1, new: 1 }); } return json(safeEq(h, mine) ? { ok: 1 } : { err: 'gk' }); }
    if (!(await S.get('gk'))) return json({ err: 'noacct' });
    const live = await S.get('live'), busy = !!(live && live.sid !== sid && now - live.t < 45000);
    if (op === 'gload') { const data = (await S.get('data')) || null; return json({ ok: 1, data, busy: busy ? 1 : 0, canImp: !data && !(await S.get('imp')) ? 1 : 0 }); }
    if (op === 'gend') { if (live && live.sid === sid) await S.put('live', { sid, t: 0 }); return json({ ok: 1 }); }
    if (op === 'gsave') {
      if (busy) return json({ err: 'busy' }); // 같은 손님이 다른 탭·기기에서 플레이 중 → 덮어쓰기 금지
      const data = cleanSave(b.data); if (!data) return json({ err: 'bad' });
      const g = await guardSave(S, data, now); if (g.sus) await S.put('sus', ((await S.get('sus')) || 0) + 1);
      await S.put('data', data); await S.put('live', { sid, t: b.end ? 0 : now });
      return json({ ok: 1, cutM: g.cutM, cutC: g.cutC });
    }
    if (op === 'gimport') {
      if (busy) return json({ err: 'busy' }); if ((await S.get('data')) || (await S.get('imp'))) return json({ err: 'have' });
      const data = cleanImport(b.data); if (!data) return json({ err: 'bad' });
      await S.put('data', data); await S.put('imp', now); await S.put('eb', { b: 8e6, t: now }); await S.put('live', { sid, t: now });
      return json({ ok: 1, data });
    }
    return json({ err: 'op' });
  }
  // 소켓마다 초당 메시지 수 제한: 방장은 모두의 메시지를 중계하니 넉넉하게, 게스트는 적게 · 심하게 넘치면 연결을 끊는다
  rate(ws, id) {
    const now = Date.now(); let r = this.rl.get(ws); if (!r || now - r.t > 1000) { r = { t: now, n: 0, over: r ? r.over : 0 }; this.rl.set(ws, r); }
    r.n++; const max = id === this.host ? 900 : 90;
    if (r.n > max) { if (r.n === max + 1) r.over++; if (r.over > 5) { try { ws.close(4008, 'flood'); } catch (e) { } } return false; }
    return true;
  }
  // 송금(xfer)·물건 선물(giveItem) 서버 검사
  //  - 송금 금액은 1천·5천·1만·5만 원만 · 보내는 사람마다 1분 6번 · 10분 합계 10만 원까지
  //  - 선물은 음식·음료 5종만 · 1분 6번 (우체국 택배 parcel도 같은 5종 · 한 번에 5개까지)
  //  - 방장이 '남이 보낸 것'으로 중계할 때는 그 사람이 실제로 보낸 기록(표)이 있어야 한다 (방장이 남인 척 찍어내기 방지)
  giftOk(from, isHost, m) {
    const now = Date.now(); const t = m.t; const relay = isHost && typeof m.f === 'string' && m.f !== from;
    if (t === 'xfer' && ![1000, 5000, 10000, 50000].includes(m.a)) return false;
    if ((t === 'giveItem' || t === 'parcel') && !['food', 'water', 'drink', 'ebar', 'edrink'].includes(m.k)) return false;
    if (t === 'parcel' && !(Number.isInteger(m.n) && m.n >= 1 && m.n <= 5)) return false; // 우체국 택배: 한 번에 5개까지
    if (typeof m.to !== 'string') return false;
    if (relay) { const key = m.f + '|' + t + '|' + m.to + '|' + (m.a || m.k) + (t === 'parcel' ? ':' + m.n : ''); const L = this.tk.get(key); while (L && L.length && now - L[0] > 30000) L.shift(); if (!L || !L.length) return false; L.shift(); if (!L.length) this.tk.delete(key); return true; }
    const sender = from; let L = this.xl.get(sender); if (!L) { if (this.xl.size > 400) this.xl.clear(); L = []; this.xl.set(sender, L); }
    while (L.length && now - L[0].t > 600000) L.shift();
    if (L.filter(x => x.k === t && now - x.t < 60000).length >= 6) return false;
    if (t === 'xfer' && L.reduce((s, x) => s + (x.k === 'xfer' || x.k === 'trade' ? x.a : 0), 0) + m.a > 100000) return false;
    L.push({ t: now, k: t, a: t === 'xfer' ? m.a : 0 });
    if (!isHost) { const key = from + '|' + t + '|' + m.to + '|' + (m.a || m.k) + (t === 'parcel' ? ':' + m.n : ''); let T = this.tk.get(key); if (!T) { if (this.tk.size > 400) this.tk.clear(); T = []; this.tk.set(key, T); } T.push(now); }
    return true;
  }
  // 거래(웨이브4) 서버 검사: 게스트의 보관 알림(trPut)은 송금과 같은 한도로 세고 표를 남긴다.
  // 방장이 보내는 교환(trGo)은 '주는 사람'의 보관 표가 있어야만 전달된다 (방장이 남의 것을 찍어내기 방지 · 방장 본인 몫은 송금 한도로 센다)
  trC(o) { if (!o || typeof o !== 'object') return null; const K = ['food', 'water', 'drink', 'ebar', 'edrink']; let tot = 0; const c = []; for (const k of K) { const n = (o.it && o.it[k]) | 0; if (n < 0 || n > 5) return null; tot += n; c.push(n); } if (o.it && Object.keys(o.it).some(k => !K.includes(k) && o.it[k])) return null; if (tot > 5 || ![0, 1000, 5000, 10000, 50000].includes(o.a | 0)) return null; return c.join('.') + ':' + (o.a | 0); }
  quota(sender, a) { const now = Date.now(); let L = this.xl.get(sender); if (!L) { if (this.xl.size > 400) this.xl.clear(); L = []; this.xl.set(sender, L); } while (L.length && now - L[0].t > 600000) L.shift(); if (L.filter(x => x.k === 'trade' && now - x.t < 60000).length >= 6) return false; if (a && L.reduce((s, x) => s + (x.k === 'xfer' || x.k === 'trade' ? x.a : 0), 0) + a > 100000) return false; L.push({ t: now, k: 'trade', a }); return true; }
  tradeOk(from, isHost, m) {
    const now = Date.now(); if (!this.tr) this.tr = new Map(); for (const [k, v] of this.tr) if (now - v.t > 3600000) this.tr.delete(k);
    if (m.t === 'trPut') { if (isHost) return true; if (typeof m.n !== 'string' || m.n.length > 12) return false; const c = this.trC(m.mine); if (c === null || this.trC(m.theirs) === null) return false; if (!this.quota(from, m.mine.a | 0)) return false; if (this.tr.size > 400) this.tr.clear(); this.tr.set(from + '|' + m.n, { c, t: now, to: null }); return true; }
    if (m.t === 'trGo') { if (!isHost) return false; const c = this.trC(m.o); if (c === null || typeof m.g !== 'string' || typeof m.to !== 'string') return false;
      if (m.g === from) { const k = 'h|' + m.gn; const v = this.tr.get(k); if (v) return v.to === m.to && v.c === c; if (!this.quota(from, m.o.a | 0)) return false; this.tr.set(k, { c, t: now, to: m.to }); return true; }
      const v = this.tr.get(m.g + '|' + m.gn); if (!v || v.c !== c) return false; if (v.to && v.to !== m.to) return false; v.to = m.to; return true; }
    return true;
  }
  // Absolute 돈 보내기 서버 검사 — 손님 요청(absGift)은 금액 상한 · 1분 6번 · 서버에 있는 마지막 저장의 잔액 안에서만, 표를 남긴다
  // 방장의 전달(absGiftOk)은 남의 돈이면 그 표가 있어야 하고(찍어내기 방지), 방장 자기 돈이면 빈도만 센다
  absOk(from, isHost, m, a) {
    const CAP = { tax: 3000, vote: 5e6, buy: 5e8 }, now = Date.now(); if (!this.ag) this.ag = new Map(); if (!this.at) this.at = new Map();
    if (!CAP[m.why] || !Number.isInteger(m.n) || m.n < 1 || m.n > CAP[m.why] || typeof m.to !== 'string' || m.to.length > 40) return false;
    const rl = (k) => { let L = this.ag.get(k); if (!L) { if (this.ag.size > 400) this.ag.clear(); L = []; this.ag.set(k, L); } while (L.length && now - L[0] > 60000) L.shift(); if (L.length >= 6) return false; L.push(now); return true; };
    if (m.t === 'absGift') {
      if (isHost) return false; if (!rl(from)) return false;
      const q = this.pend && this.pend.get(from); const v = q && q.v; if (v && typeof v === 'object' && m.n > Math.max(0, Math.floor(+v.money || 0)) + Math.max(0, Math.floor(+v.card || 0))) return false;
      const k = from + '|' + m.to + '|' + m.why; let T = this.at.get(k); if (!T) { if (this.at.size > 400) this.at.clear(); T = []; this.at.set(k, T); } T.push({ n: m.n, t: now }); return true;
    }
    if (!isHost || typeof m.g !== 'string') return false;
    if (m.g === from) return rl('h|' + from);
    const k = m.g + '|' + m.to + '|' + m.why, T = this.at.get(k); if (!T) return false; while (T.length && now - T[0].t > 60000) T.shift(); const i = T.findIndex(x => x.n === m.n); if (i < 0) return false; T.splice(i, 1); if (!T.length) this.at.delete(k); return true;
  }
  // 돌발 사건 보상(ev2 aw) 서버 검사: 방장만 보낼 수 있고, 종류별 상한 · 받는 사람마다 10분 8번 · 30분 합계 ₩60,000까지
  evOk(isHost, m) {
    if (!isHost) return false; if (m.a !== 'aw') return true;
    const a = m.amt; if (typeof m.to !== 'string' || !Number.isInteger(a) || a < 0) return false; if (a === 0) return typeof m.k === 'string' && m.k.length <= 10;
    const cap = EV_CAP[m.k]; if (!cap || a > cap) return false;
    const now = Date.now(); if (!this.evb) this.evb = new Map(); let L = this.evb.get(m.to); if (!L) { if (this.evb.size > 400) this.evb.clear(); L = []; this.evb.set(m.to, L); }
    while (L.length && now - L[0].t > 1800000) L.shift();
    if (L.filter(x => now - x.t < 600000).length >= 8 || L.reduce((s, x) => s + x.a, 0) + a > 60000) return false;
    L.push({ t: now, a }); return true;
  }
  // 폭발물 서버 검사: 보낸 사람마다 2초에 3번까지 · 종류 4가지만 · 마지막으로 알린 위치에서 60m 안에서만 (방장이 중계하는 남의 것은 방장 쪽에서 이미 검사)
  nadeOk(from, isHost, m) {
    const sid = isHost && typeof m.f === 'string' ? m.f : from; if (isHost && sid !== from) return true;
    const now = Date.now(); if (!this.nl) this.nl = new Map(); let L = this.nl.get(sid); if (!L) { if (this.nl.size > 400) this.nl.clear(); L = []; this.nl.set(sid, L); }
    while (L.length && now - L[0] > 2000) L.shift(); if (L.length >= 3) return false; L.push(now);
    if (m.t === 'c4det') return Array.isArray(m.ids) && m.ids.length <= 3;
    const o = m.o; if (!o || typeof o !== 'object' || !['g', 'tb', 'mine', 'c4'].includes(o.k) || !Number.isFinite(o.x) || !Number.isFinite(o.z)) return false;
    const q = this.pos && this.pos.get(sid); if (q && (Math.abs(q.x - o.x) > 60 || Math.abs(q.z - o.z) > 60)) return false;
    return true;
  }
  // 총 사거리 서버 검사: 총격 피해(dmg·k=gun)는 쏜 사람과 맞은 사람의 마지막 위치가 그 총 최대 사거리(+여유) 안이어야 · 총알 궤적(shot)은 쏜 사람 근처에서 시작해 최대 사거리 안에서 끝나야
  // (방장이 중계하는 남의 것은 방장 쪽에서 이미 검사 · 방장이 대신 보내는 NPC 총소리(n)는 그대로)
  gunOk(from, isHost, m) {
    const MAXR = { pistol: 60, smg: 90, shotgun: 30, rifle: 250, sniper: 700 }; const P = this.pos; const mx = (MAXR[m.w] || 700) * 1.12 + 25;
    const sid = isHost && typeof m.f === 'string' ? m.f : from; if (isHost && sid !== from) return true;
    if (m.t === 'dmg') { if (m.k !== 'gun' || !P) return true; const a = P.get(sid), b = P.get(m.to); if (a && b && Math.hypot(a.x - b.x, a.z - b.z) > mx) return false; return true; }
    if (m.t === 'shot') { const A = m.a, B = m.b; if (!Array.isArray(A) || !Array.isArray(B)) return false; if (Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) > (m.n ? 809 : mx)) return false; if (m.n) return true; const q = P && P.get(sid); if (q && Number.isFinite(A[0]) && Math.hypot(q.x - A[0], q.z - A[2]) > 60) return false; return true; }
    return true;
  }
  admOk(id) { const w = this.peers().get(id); if (!w) return false; let a = null; try { a = w.deserializeAttachment(); } catch (e) { } return !!(a && a.adm && a.admOn); }
  async webSocketMessage(ws, msg) {
    let a = null; try { a = ws.deserializeAttachment(); } catch (e) { } if (!a || !a.id) return; const from = a.id; const isHost = from === this.host;
    if (typeof msg !== 'string' || msg.length > (isHost ? 400000 : msg.startsWith('{"sys":"p') ? 110000 : 64000)) return; // 내 진행 저장(psave·pimport)은 100KB까지
    if (!this.rate(ws, from)) return;
    let d; try { d = JSON.parse(msg); } catch (e) { return; }
    if (!d || typeof d !== 'object') return;
    if (a.pf && !d.sys) { const q = this.pend && this.pend.get(a.id); if (q && q.v && Date.now() - q.t > 4500) this.ctx.waitUntil(this.pflush(ws, a, false)); } // 미뤄 둔 저장은 다음 메시지 때 보낸다
    if (d.sys) {
      if (d.sys === 'save' && isHost && d.v && typeof d.v === 'object' && !Array.isArray(d.v)) { const v = this.cleanWorld(d.v); if (v) await this.ctx.storage.put('save', v); } // 방 상태 저장 (방장만 · 모양 검사)
      else if (d.sys === 'psave' && a.pf && d.v && typeof d.v === 'object' && !Array.isArray(d.v)) { if (msg.length > 110000) return; this.pq(a).v = d.v; await this.pflush(ws, a, !!d.end); } // 내 진행 저장 → 서버(손님 저장소)
      else if (d.sys === 'pimport' && a.pf) await this.pimport(ws, a, d.v);
      else if (d.sys === 'admAuth' && typeof d.ast === 'string' && /^[0-9a-f]{48}$/.test(d.ast)) { let j = {}; try { j = await (await this.env.GAME_ROOMS.get(this.env.GAME_ROOMS.idFromName('__admin__')).fetch(new Request('https://adm/adm', { method: 'POST', body: JSON.stringify({ op: 'chk', ast: d.ast, nick: a.n }) }))).json(); } catch (e) { } if (j.ok) { a.adm = 1; a.admOn = 1; ws.serializeAttachment(a); } this.send(ws, { sys: 'admAuth', ok: j.ok ? 1 : 0 }); }
      else if (d.sys === 'admOn') { if (a.adm) { a.admOn = d.on ? 1 : 0; ws.serializeAttachment(a); } }
      else if (d.sys === 'sethost' && isHost && !this.admOk(d.id)) { /* (g2) 관리자 세션이 켜진 사람에게만 방장을 넘긴다 */ }
      else if (d.sys === 'sethost' && isHost) { const peers = this.peers(); if (peers.has(d.id)) { this.host = d.id; await this.ctx.storage.put('host', d.id); for (const w of peers.values()) this.send(w, { sys: 'host', id: d.id }); } } // 관리자에게 방장 넘기기
      return;
    }
    if (!d.m || typeof d.m !== 'object' || Array.isArray(d.m)) return; // 메시지 모양 검사
    if (!isHost && d.to !== 'host') return; // 게스트는 방장에게만 보낸다 (방장이 확인하고 중계)
    if ((d.m.t === 'xfer' || d.m.t === 'giveItem' || d.m.t === 'parcel') && !this.giftOk(from, isHost, d.m)) return; // 송금·선물: 서버에서도 한도 검사
    if ((d.m.t === 'trPut' || d.m.t === 'trGo') && !this.tradeOk(from, isHost, d.m)) return;
    if (d.m.t === 'ev2' && !this.evOk(isHost, d.m)) return;
    if ((d.m.t === 'absGift' || d.m.t === 'absGiftOk') && !this.absOk(from, isHost, d.m, a)) return; // Absolute 돈 보내기: 금액·빈도·잔액 검사 + 방장 중계는 표가 있어야
    if ((d.m.t === 'nade' || d.m.t === 'c4det') && !this.nadeOk(from, isHost, d.m)) return; // 폭발물: 빈도 · 종류 · 던진 사람 위치 검사
    if ((d.m.t === 'dmg' || d.m.t === 'shot') && !this.gunOk(from, isHost, d.m)) return; // 총 사거리: 서버에서도 검사
    if (d.m.t === 'admin' && d.m.aid && !this.admOk(d.m.aid)) return; // (g2) 관리자 표시는 서버가 확인한 관리자(모드 ON)에게만
    if (d.m.t === 'adf' && !isHost) return; // 군부대 방공: 방장만 // 돌발 사건: 방장만 · 보상 상한·받는 사람별 한도 // 거래: 보관 표 검사
    // 방장이 묶어 보낸 위치(pb, 7명 이상 방): 안의 위치마다 서버 위치 기억을 갱신하고, 받는 사람마다 먼 사람 것은 덜 자주 넣는다 (p 와 같은 규칙)
    if (d.m.t === 'pb') { if (!isHost || !Array.isArray(d.m.a) || d.to !== '*') return; this.pbSend(from, d.m); return; }
    const peers = this.peers(); const out = JSON.stringify({ from, m: d.m });
    // 위치(p) 메시지: 보낸 사람 위치를 기억하고, 멀리 있는 사람에게는 덜 자주 보낸다 (120m+ 절반 · 300m+ 5번에 1번)
    // → 인원이 많아도 각자 받는 양이 '가까운 사람 수'에 비례해서 늘어난다 (차를 운전 중인 위치는 줄이지 않는다)
    const isP = d.m.t === 'p' && Number.isFinite(d.m.x) && Number.isFinite(d.m.z);
    if (isP) { const sid = typeof d.m.f === 'string' && isHost ? d.m.f : from; if (!this.pos) this.pos = new Map(); if (this.pos.size > MAX_PLAYERS * 3) this.pos.clear(); const q = this.pos.get(sid) || { x: 0, z: 0, n: 0 }; q.x = d.m.x; q.z = d.m.z; q.n++; this.pos.set(sid, q); d._sid = sid; d._n = q.n; }
    if (d.to === '*') {
      const thin = isP && !d.m.vs && peers.size > 6, P = this.pos;
      for (const [id, w] of peers) {
        if (id === from || id === d.ex) continue;
        if (thin) { const r = P.get(id); if (r) { const dx = Math.abs(r.x - d.m.x), dz = Math.abs(r.z - d.m.z), far = dx > 300 || dz > 300, mid = dx > 120 || dz > 120; if ((far && d._n % 5) || (mid && d._n % 2)) continue; } }
        this.send(w, out);
      }
    }
    else if (d.to === 'host') { const h = peers.get(this.host); if (h && this.host !== from) this.send(h, out); }
    else if (typeof d.to === 'string') { const w = peers.get(d.to); if (w) this.send(w, out); }
  }
  pbSend(from, m) {
    if (!this.pos) this.pos = new Map(); if (this.pos.size > MAX_PLAYERS * 3) this.pos.clear(); const P = this.pos, L = [];
    for (const e of m.a.slice(0, 64)) { if (!e || typeof e !== 'object' || e.t !== 'p' || typeof e.f !== 'string' || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue; const q = P.get(e.f) || { x: 0, z: 0, n: 0 }; q.x = e.x; q.z = e.z; q.n++; P.set(e.f, q); L.push({ e, s: JSON.stringify(e), n: q.n, v: !!e.vs }); }
    if (!L.length) return; const peers = this.peers(), thin = peers.size > 6, head = '{"from":' + JSON.stringify(from) + ',"m":{"t":"pb","f":' + JSON.stringify(m.f || from) + ',"a":[';
    for (const [id, w] of peers) {
      if (id === from) continue; const r = thin ? P.get(id) : null; const parts = [];
      for (const it of L) { if (it.e.f === id) continue; if (r && !it.v) { const dx = Math.abs(r.x - it.e.x), dz = Math.abs(r.z - it.e.z), far = dx > 300 || dz > 300, mid = dx > 120 || dz > 120; if ((far && it.n % 5) || (mid && it.n % 2)) continue; } parts.push(it.s); }
      if (parts.length) this.send(w, head + parts.join(',') + ']}}');
    }
  }
  async webSocketClose(ws) { this.rl.delete(ws); await this.left(ws); }
  async webSocketError(ws) { this.rl.delete(ws); await this.left(ws); }
  async left(ws) {
    let a = null; try { a = ws.deserializeAttachment(); } catch (e) { } if (!a || !a.id) return;
    try { ws.serializeAttachment(null); } catch (e) { }
    if (a.pf) await this.pflush(null, a, true); // 나갈 때 마지막 저장 (끊겨도 서버가 들고 있던 최신 것을 저장)
    const peers = this.peers(ws); peers.delete(a.id);
    if (a.id === this.host) { // 방장이 나감 → 가장 오래 있던 사람이 새 방장
      let best = null; for (const [id, w] of peers) { let t = 0; try { t = w.deserializeAttachment().t; } catch (e) { } if (!best || t < best.t) best = { id, t }; }
      this.host = best ? best.id : null; await this.ctx.storage.put('host', this.host);
      if (best) for (const w of peers.values()) this.send(w, { sys: 'host', id: this.host, left: a.id });
    } else { const h = peers.get(this.host); if (h) this.send(h, { sys: 'leave', id: a.id }); for (const [id, w] of peers) if (id !== this.host) this.send(w, { sys: 'gone', id: a.id }); }
    this.report(peers.size);
  }
  report(n) {
    if (!this.room || !PUB_RE.test(this.room)) return; // 비공개방은 로비 인원표에 올리지 않는다 (/rooms로 방 코드가 새어 나가 아무나 들어오던 문제)
    const lob = this.env.GAME_ROOMS.get(this.env.GAME_ROOMS.idFromName('__lobby__'));
    this.ctx.waitUntil(lob.fetch(new Request('https://lobby/set?room=' + encodeURIComponent(this.room) + '&n=' + n)).catch(() => { }));
  }
}