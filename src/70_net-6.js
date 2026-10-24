// @v 2026101809

// ================= NETWORK (PeerJS P2P · 방장 권한형 · 원클릭 초대 · 자동 재접속 · 관리자 방장 이전) =================
// 한 방 최대 인원: 서버(Cloudflare) 방 40명 · 서버 없이 P2P(방장 브라우저가 모두에게 직접 전송)일 땐 20명
const MAX_P2P = 20; let MAX_PLAYERS = 40;
const ROOM_PREFIX = 'sbc3d-v1-';
const PUBLIC_ROOMS = ['PUB01','PUB02','PUB03','PUB04','PUB05','PUB06','PUB07','PUB08','PUB09','PUB10','PUB11','PUB12','PUB13','PUB14','PUB15','PUB16','PUB17','PUB18','PUB19','PUB20'];
const NET_ERR = {
  iddup: '같은 아이디로 이미 접속 중이에요 — 다른 탭을 닫고 다시 시도해 주세요', slow: '접속 시도가 너무 많아요 — 1분 뒤에 다시 해 주세요',
  namelock: '이 닉네임은 가입된 계정이에요 — 비밀번호로 로그인하거나 다른 닉네임을 써 주세요',
  'peer-unavailable': '방을 찾을 수 없어요 — 친구가 게임 화면을 켜 두었는지 확인해 주세요',
  'unavailable-id': '이미 사용 중인 방 코드예요', get full() { return `방이 가득 찼어요 (최대 ${NET && NET.wsMode ? MAX_PLAYERS : MAX_P2P}명)`; }, allfull: '공개방이 모두 가득 찼어요 — 잠시 후 다시 시도하거나 링크로 초대해 보세요',
  network: '매칭 서버에 연결할 수 없어요 (인터넷 연결 확인)', 'server-error': '매칭 서버 오류 — 잠시 후 다시 시도해 주세요', 'socket-error': '매칭 서버 연결 오류 — 다시 시도해 주세요', 'socket-closed': '매칭 서버 연결이 끊겼어요',
  'browser-incompatible': '이 브라우저는 P2P(WebRTC)를 지원하지 않아요 — 크롬/사파리 최신 버전을 써 주세요', webrtc: 'P2P 연결 실패 (방화벽/공유기 문제) — 같은 와이파이에 연결하거나 LTE로 바꿔서 다시 시도해 보세요',
  namedup: '이 방에 같은 닉네임이 있어요 — 닉네임을 바꾸고 다시 참가해 주세요', namebad: '"관리자"가 들어간 닉네임은 쓸 수 없어요',
  timeout: '연결 시간 초과 — 네트워크를 확인하고 다시 시도해 주세요', nopeer: 'PeerJS를 불러오지 못했어요 (네트워크 확인 후 새로고침)',
};
function netErr(code) { const e = new Error(NET_ERR[code] || ('네트워크 오류: ' + code)); e.code = code; return e; }
// ---- TURN 중계 서버: 와이파이가 다르거나 LTE/5G끼리도 연결되게 (직접 연결이 막히면 중계 서버를 거친다) ----
// Open Relay(metered.ca) 무료 TURN의 공개 정적 인증: username = "만료시각:이름", credential = base64(HMAC-SHA1(공개 시크릿, username))
const TURN = { ice: [], ready: null };
function prepTurn() {
  if (TURN.ready) return TURN.ready;
  TURN.ready = (async () => {
    try {
      const user = Math.floor(Date.now() / 1000 + 24 * 3600) + ':sbc3d';
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('openrelayprojectsecret'), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
      const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(user)));
      let bin = ''; for (const b of sig) bin += String.fromCharCode(b); const cred = btoa(bin);
      TURN.ice = [{ urls: ['turn:staticauth.openrelay.metered.ca:80', 'turn:staticauth.openrelay.metered.ca:80?transport=tcp', 'turn:staticauth.openrelay.metered.ca:443', 'turns:staticauth.openrelay.metered.ca:443?transport=tcp'], username: user, credential: cred }];
    } catch (e) { console.warn('TURN 준비 실패', e); TURN.ice = []; }
  })();
  return TURN.ready;
}
function peerOpts() {
  const o = { debug: 0, config: { iceServers: [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:staticauth.openrelay.metered.ca:80' },
  ...TURN.ice
] } };
  const h = DEV ? URLP.get('peerhost') : null; // 테스트/자체 서버용 (내 컴퓨터에서만) (기본은 PeerJS 공개 클라우드 서버, https)
  if (h) { o.host = h; o.port = +(URLP.get('peerport') || 443); o.path = URLP.get('peerpath') || '/'; o.secure = URLP.has('peersecure') ? URLP.get('peersecure') === '1' : o.port === 443; }
  return o;
}
prepTurn();
function inviteLink(room) { const u = new URL(location.href); u.hash = ''; for (const k of ['debug', 'quick']) u.searchParams.delete(k); u.searchParams.set('room', room); return u.toString(); }
function cleanUrl() { const u = new URL(location.href); u.hash = ''; for (const k of ['room', 'quick']) u.searchParams.delete(k); return u.toString(); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
// ---- 게임 서버 (Cloudflare): 빌드할 때 주소가 들어간다. 비어 있으면 예전처럼 P2P ----
const SERVER_URL = '__SERVER_URL__';
const NET = {
  ws: null, wsMode: false, wsHost: null, wsSave: null, wsRoom: null, wsUp: false, _saveT: 0,
  // 공개 사이트에선 주소창(?server=)으로 서버를 바꿀 수 없다
  server() { const s = (DEV && URLP.get('server')) || SERVER_URL; return s && !s.startsWith('__') ? s.replace(/\/+$/, '') : ''; },
  // 이 탭만 아는 비밀값: 서버가 같은 id의 재접속인지 확인하는 데 쓴다 (남이 내 id로 접속해 나를 쫓아내지 못하게)
  sk() { if (!this._sk) { try { this._sk = sessionStorage.getItem('sbc3d_sk'); } catch (e) { } if (!this._sk || !/^[0-9a-f]{32}$/.test(this._sk)) { const a = new Uint8Array(16); crypto.getRandomValues(a); this._sk = [...a].map(x => x.toString(16).padStart(2, '0')).join(''); try { sessionStorage.setItem('sbc3d_sk', this._sk); } catch (e) { } } } return this._sk; },
  // 보낸 사람마다 횟수 제한 (도배·조작 메시지 차단)
  _rl: new Map(),
  rate(key, max, win) { const now = performance.now() / 1000; let a = this._rl.get(key); if (!a) { if (this._rl.size > 500) this._rl.clear(); a = []; this._rl.set(key, a); } while (a.length && now - a[0] > win) a.shift(); if (a.length >= max) return false; a.push(now); return true; },
  wsSend(o) { const w = this.ws; if (w && w.readyState === 1) { try { w.send(JSON.stringify(o)); } catch (e) { } } },
  wsConn(peerId) { const self = this; return { pid: null, peerId, open: true, lastRx: performance.now(), send(m) { self.wsSend({ to: self.wsHost === peerId && !G.isHost ? 'host' : peerId, m }); }, close() { } }; },
  // 서버의 방에 접속 → { mode: 'host' | 'join' }
  wsConnect(room, ms = 9000) {
    const base = this.server(); if (!base || typeof WebSocket === 'undefined') return Promise.reject(netErr('network'));
    try { this.ws && this.ws.close(); } catch (e) { }
    return new Promise((res, rej) => {
      const url = base.replace(/^http/, 'ws') + '/ws?room=' + encodeURIComponent(room) + '&id=' + encodeURIComponent(ME.id) + '&sk=' + this.sk() + '&n=' + encodeURIComponent(ME.name) + (ACCT.on ? '&tok=' + encodeURIComponent(ACCT.tok) : (typeof PSAVE !== 'undefined' ? PSAVE.cred() : ''));
      let done = false; const ws = new WebSocket(url); this.ws = ws;
      const fail = code => { if (done) return; done = true; clearTimeout(to); try { ws.close(); } catch (e) { } rej(netErr(code)); };
      const to = setTimeout(() => fail('timeout'), ms);
      ws.onmessage = ev => {
        let d; try { d = JSON.parse(ev.data); } catch (e) { return; }
        if (d.sys === 'full') { fail('full'); return; }
        if (d.sys === 'namelock' || d.sys === 'iddup' || d.sys === 'slow') { fail(d.sys); return; }
        if (d.sys === 'init') {
          this.wsMode = true; this.wsUp = true; this.wsRoom = room; this.wsHost = d.host; this.wsSave = d.save || null; this.conns = []; this.hostConn = null;
          if (d.host !== ME.id) { this.hostConn = this.wsConn(d.host); this.conns.push(this.hostConn); }
          // 서버 방 손님 진행: 서버가 가진 저장을 쓴다. 서버에 아직 없으면 이 기기 저장을 한 번만 올린다 (서버가 상한·검사)
          this.pOn = !!d.pon; this.pBusy = !!d.pbusy; if (!done) this.pData = d.pdata || null;
          const fin = () => { if (!done) { done = true; clearTimeout(to); res({ mode: d.host === ME.id ? 'host' : 'join', room }); } };
          if (!done && this.pOn && !this.pData && d.pimp && !this.pBusy && typeof PSAVE !== 'undefined' && PSAVE.local()) { this._impFin = fin; this.wsSend({ sys: 'pimport', v: PSAVE.local() }); setTimeout(() => { if (this._impFin === fin) { this._impFin = null; fin(); } }, 7000); return; }
          if (!done) { fin(); }
          else this.wsResumed(d); // 끊겼다가 다시 접속
          return;
        }
        if (d.sys === 'pimported') { if (d.ok && d.data) { this.pData = d.data; PSAVE.imported = true; } else PSAVE.impErr = d.err || 'x'; const f = this._impFin; this._impFin = null; if (f) f(); return; }
        if (d.sys === 'psaved') { PSAVE.onSaved(d); return; }
        if (!done) return;
        this.wsSys(d);
      };
      ws.onerror = () => { if (!done) fail('network'); };
      ws.onclose = () => { if (!done) { fail('network'); return; } if (this.ws === ws) { this.wsUp = false; this.wsLost(); } };
    });
  },
  wsSys(d) {
    if (d.sys === 'join') { if (G.isHost && !this.conns.some(c => c.peerId === d.id)) this.conns.push(this.wsConn(d.id)); this.updateRoomInfo(); return; }
    if (d.sys === 'leave') { const c = this.conns.find(x => x.peerId === d.id); if (c) this.onClose(c); return; }
    if (d.sys === 'gone') { const rp = G.players.get(d.id); if (rp) { UI.chatLine(null, `${rp.name}님이 나갔습니다`); removeRemote(d.id); TAXI.removeOwnedBy(d.id); this.updateRoomInfo(); } return; }
    if (d.sys === 'host') { this.wsSetHost(d.id, d.left); return; }
    if (d.from === undefined) return;
    // 일반 게임 메시지
    let c = this.conns.find(x => x.peerId === d.from);
    if (!c) { if (!G.isHost) return; c = this.wsConn(d.from); this.conns.push(c); }
    if (!d.m || typeof d.m !== 'object') return;
    if (G.isHost) d.m.f = d.from; // 방장: 서버가 확인한 보낸 사람으로 덮어쓴다 (남인 척 보내기 차단)
    c.lastRx = performance.now(); this.onData(d.m, c);
  },
  // 서버가 정한 새 방장
  wsSetHost(id, left) {
    const prev = this.wsHost; this.wsHost = id; G.hostId = id;
    if (left && left !== ME.id) { const rp = G.players.get(left); if (rp) UI.chatLine(null, `${rp.name}님(방장)이 나갔습니다`); removeRemote(left); TAXI.removeOwnedBy(left); }
    if (id === ME.id) { this.conns = []; this.hostConn = null; if (!G.isHost) { this.becomeAuthority(); toast('👑 이제 내가 방장이다 (도시 시뮬레이션을 이어받음)', 3500); } }
    else { this.hostConn = this.wsConn(id); this.conns = [this.hostConn]; if (G.isHost) this.becomeGuest(); if (G.started) this.hello(); }
    if (prev !== id) G.adminId = G.adminId && G.players.has(G.adminId) || G.adminId === ME.id ? G.adminId : null;
    this.updateRoomInfo();
  },
  wsResumed(d) {
    for (const k of [...G.players.keys()]) { removeRemote(k); TAXI.removeOwnedBy(k); }
    if (d.host === ME.id) { if (!G.isHost) this.becomeAuthority(); } else { if (G.isHost) this.becomeGuest(); this.hello(); }
    toast('✅ 서버에 다시 접속했다'); this.updateRoomInfo();
  },
  wsLost() {
    if (this.kicked || !G.online) return; toast('⚠ 서버 연결이 끊겼다 — 다시 접속 중…', 3000); this.updateRoomInfo();
    let k = 0; const again = () => { if (this.kicked || this.wsUp || !G.online) return; this.wsConnect(this.wsRoom, 8000).catch(() => { if (++k < 30) setTimeout(again, Math.min(15000, 1500 + k * 1000)); else toast('❌ 서버에 다시 접속하지 못했다 — 새로고침해 줘', 6000); }); };
    setTimeout(again, 1200);
  },
  // 로비: 공개방 인원
  wsCounts() { return fetch(this.server() + '/rooms', { cache: 'no-store' }).then(r => r.json()).catch(() => null); },
  async wsPickPublic() { const c = await this.wsCounts() || {}; let best = null, bn = -1; for (const r of PUBLIC_ROOMS) { const n = +c[r] || 0; if (n < MAX_PLAYERS && n > bn) { best = r; bn = n; } } return best || PUBLIC_ROOMS[0]; },
  wsSaveTick(dt) { if (!this.wsMode || !G.isHost || !G.started) return; if ((this._saveT -= dt) > 0) return; this._saveT = 30; this.wsSend({ sys: 'save', v: { plots: PLOTS.filter(p => p.state !== 'empty').map(plotState), time: G.time, econ: Object.assign({}, ECON.E, { elec: null, imp: null }), at: Date.now() } }); },
  peer: null, peerRoom: null, // 방 코드를 내가 점유할 때(방장 대기)의 Peer
  gpeer: null,                // 다른 방에 참가할 때의 임시 Peer
  conns: [], hostConn: null, migrateUntil: 0, migrateAid: null, lastP: 0, lastW: 0, bc: null, recovering: false, kicked: false, helloSent: false,
  send(m) {
    if (!G.online) return; m.f = m.f || ME.id;
    if (this.wsMode && G.isHost) { if (m.to) { const c = this.conns.find(x => x.pid === m.to || x.peerId === m.to); if (c) this.wsSend({ to: c.peerId, m }); } else this.wsSend({ to: '*', m }); return; } // 서버가 모두에게 뿌려준다
    for (const c of this.conns) { if (m.to && G.isHost && c.pid && c.pid !== m.to) continue; try { c.send(m); } catch (e) { } }
  },
  relay(m, from) {
    if (!G.isHost) return;
    if (this.wsMode) { if (m.to) { const c = this.conns.find(x => x.pid === m.to || x.peerId === m.to); if (c && c !== from) this.wsSend({ to: c.peerId, m }); } else this.wsSend({ to: '*', ex: from && from.peerId, m }); return; }
    // 인원이 많을 때 방장 업로드 절약: 멀리(300m+) 있는 사람의 위치는 5번에 1번만 전달 (지도·미니맵용으로는 충분)
    const thin = m.t === 'p' && !m.vs && this.conns.length > 3; const k = thin && from ? (from._pc = (from._pc || 0) + 1) : 0;
    for (const c of this.conns) if (c !== from) {
      if (m.to && c.pid !== m.to) continue;
      if (thin && k % 5 && c.pid) { const rp = G.players.get(c.pid); if (rp) { const a = anchorOf(rp); if (Math.abs(a.x - m.x) > 300 || Math.abs(a.z - m.z) > 300) continue; } }
      try { c.send(m); } catch (e) { }
    }
  },
  code() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; },
  nameKey(n) { return String(n ?? '').replace(/\s+/g, '').toLowerCase(); },
  badName(n) { return /관리자|운영자|admin/i.test(this.nameKey(n)); },
  // 방장: 이 닉네임을 쓸 수 있는지 (방장 본인 + 접속 중인 사람과 겹치면 'dup'). 응답 없는 옛 연결(재접속 전 흔적)은 정리하고 허용
  nameProblem(n, except) {
    const k = this.nameKey(n); if (!k || this.badName(n)) return 'bad';
    if (k === this.nameKey(ME.name)) return 'dup';
    for (const c of this.conns.slice()) { if (c === except || !c.pname || this.nameKey(c.pname) !== k) continue; if (performance.now() - (c.lastRx || 0) > 4000) { this.onClose(c); continue; } return 'dup'; }
    return null;
  },
  ownsRoom() { if (this.wsMode) return this.wsHost === ME.id; if (this.bc) return this.localId === 'HOST'; return !!(this.peer && this.peer.open && !this.peer.destroyed); },
  // ---- 같은 브라우저 탭끼리 테스트 (?local=1) ----
  localTransport(room, host) {
    const bc = new BroadcastChannel('sbc3d-' + room); this.bc = bc; const self = this;
    const mk = (peerId) => ({ pid: null, peerId, open: true, lastRx: performance.now(), send(m) { bc.postMessage({ to: peerId, from: self.localId, m }); }, close() { } });
    this.localId = host ? 'HOST' : 'G' + Math.random().toString(36).slice(2, 7);
    bc.onmessage = (e) => {
      const d = e.data; if (d.to !== self.localId) return;
      let c = self.conns.find(x => x.peerId === d.from);
      if (!c) { if (!host) return; if (self.conns.length >= MAX_P2P - 1) { bc.postMessage({ to: d.from, from: self.localId, m: { t: 'full' } }); return; } c = mk(d.from); self.conns.push(c); }
      c.lastRx = performance.now(); self.onData(d.m, c);
    };
    if (!host) { const c = mk('HOST'); this.conns.push(c); this.hostConn = c; return Promise.resolve(c); }
    return Promise.resolve(null);
  },
  // ---- 방 코드 점유 (내가 방장으로 대기) ----
  listen(room) {
    if (URLP.get('local')) return this.localTransport(room, true).then(() => true);
    if (!window.Peer) return Promise.reject(netErr('nopeer'));
    if (this.ownsRoom() && this.peerRoom === room) return Promise.resolve(true);
    try { this.peer && this.peer.destroy(); } catch (e) { }
    return new Promise((res, rej) => {
      const peer = this.peer = new Peer(ROOM_PREFIX + room, peerOpts()); this.peerRoom = room; let done = false;
      const fail = code => { if (done) return; done = true; clearTimeout(to); try { peer.destroy(); } catch (e) { } if (this.peer === peer) this.peer = null; rej(netErr(code)); };
      const to = setTimeout(() => fail('timeout'), 22000);
      peer.on('open', () => { if (done) return; done = true; clearTimeout(to); res(true); });
      peer.on('error', e => { if (!done) fail(e.type); else console.warn('peer error', e.type); });
      peer.on('connection', conn => this.accept(conn));
      peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { if (!peer.destroyed && peer.disconnected) peer.reconnect(); } catch (e) { } }, 1500); });
    });
  },
  accept(conn) {
    // 로비의 공개방 목록이 인원만 물어보는 연결(probe): 플레이어로 받지 않고 인원만 알려준 뒤 닫는다
    if (conn.metadata && conn.metadata.probe) { conn.on('open', () => { try { conn.send({ t: 'cnt', n: this.conns.length + 1, max: MAX_P2P }); } catch (e) { } setTimeout(() => { try { conn.close(); } catch (e) { } }, 1500); }); return; }
    conn.on('open', () => {
      if (this.conns.length >= MAX_P2P - 1) { try { conn.send({ t: 'full' }); } catch (e) { } setTimeout(() => { try { conn.close(); } catch (e) { } }, 600); return; }
      if (conn.metadata && conn.metadata.n != null) { const np = this.nameProblem(conn.metadata.n, conn); if (np) { try { conn.send({ t: 'nameNo', r: np }); } catch (e) { } setTimeout(() => { try { conn.close(); } catch (e) { } }, 600); return; } }
      this.recovering = false; if (!G.isHost) this.becomeAuthority();
      conn.lastRx = performance.now(); this.conns.push(conn);
      conn.on('data', m => { conn.lastRx = performance.now(); this.onData(m, conn); });
      conn.on('close', () => this.onClose(conn)); conn.on('error', () => this.onClose(conn));
      try { conn.send({ t: 'acc' }); } catch (e) { }
      this.updateRoomInfo();
    });
  },
  // ---- 다른 사람 방에 참가 ----
  join(room, ms) {
    if (URLP.get('local')) return this.localTransport(room, false).then(() => true);
    if (!window.Peer) return Promise.reject(netErr('nopeer'));
    try { this.gpeer && this.gpeer.destroy(); } catch (e) { }
    return new Promise((res, rej) => {
      const peer = this.gpeer = new Peer(peerOpts()); let done = false;
      const fail = code => { if (done) return; done = true; clearTimeout(to); try { peer.destroy(); } catch (e) { } if (this.gpeer === peer) this.gpeer = null; rej(netErr(code)); };
      const to = setTimeout(() => fail('timeout'), ms || 15000);
      peer.on('open', () => {
        const conn = peer.connect(ROOM_PREFIX + room, { reliable: true, serialization: 'json', metadata: { n: ME.name } });
        conn.on('data', m => {
          conn.lastRx = performance.now();
          if (!done) { // 방장이 받아주면 'acc', 가득 차면 'full'
            if (m && m.t === 'full') fail('full');
            else if (m && m.t === 'nameNo') fail(m.r === 'bad' ? 'namebad' : 'namedup');
            else if (m && m.t === 'acc') { done = true; clearTimeout(to); this.conns.push(conn); this.hostConn = conn; res(true); }
            return;
          }
          this.onData(m, conn);
        });
        conn.on('close', () => { if (!done) fail('peer-unavailable'); else this.onClose(conn); });
        conn.on('error', () => { if (!done) fail('webrtc'); else this.onClose(conn); });
      });
      peer.on('error', e => { if (!done) fail(e.type); else if (e.type !== 'peer-unavailable') console.warn('peer error', e.type); });
      peer.on('disconnected', () => { if (!peer.destroyed && done) setTimeout(() => { try { if (!peer.destroyed && peer.disconnected) peer.reconnect(); } catch (e) { } }, 1500); });
    });
  },
  host(room) { return this.listen(room); },
  // ---- 공개방 하나에 들어가기: 방장이 있으면 참가, 없으면 내가 그 방의 방장이 된다 (동시에 만들면 늦은 쪽이 참가) ----
  async joinOrHost(r) {
    try { await this.join(r, 9000); return { mode: 'join', room: r }; }
    catch (e) { if (e.code !== 'peer-unavailable' && e.code !== 'timeout') throw e; } // 시간 초과도 '방장 없음'일 수 있다 → 방을 열어 본다 (이미 있으면 unavailable-id)
    try { await this.listen(r); return { mode: 'host', room: r }; }
    catch (e) { if (e.code !== 'unavailable-id') throw e; await sleep(900); await this.join(r, 12000); return { mode: 'join', room: r }; }
  },
  // ---- 로비: 공개방 인원 조회 (서버가 없으므로 각 방의 방장 Peer에 잠깐 연결해서 인원을 묻는다) ----
  ppeer: null,
  probeRooms(codes, onCount, ms = 8000) {
    if (this.server()) return this.wsCounts().then(c => { for (const r of codes) onCount(r, c ? (+c[r] || 0) : null); });
    if (!window.Peer || URLP.get('local')) { for (const c of codes) onCount(c, 0); return Promise.resolve(); }
    const ready = (this.ppeer && !this.ppeer.destroyed && this.ppeer.open) ? Promise.resolve(this.ppeer) : new Promise((res, rej) => {
      try { this.ppeer && this.ppeer.destroy(); } catch (e) { }
      const pp = this.ppeer = new Peer(peerOpts()); const to = setTimeout(() => rej(netErr('timeout')), 15000);
      pp.on('open', () => { clearTimeout(to); res(pp); }); pp.on('error', e => { if (!pp.open) { clearTimeout(to); rej(netErr(e.type)); } });
    });
    return ready.then(pp => new Promise(res => {
      const done = new Set(); let left = codes.length;
      const fin = (code, n) => { if (done.has(code)) return; done.add(code); onCount(code, n); if (--left <= 0) { pp.off('error', onErr); res(); } };
      const onErr = e => { if (e.type !== 'peer-unavailable') return; const id = (/(\S+)\s*$/.exec(e.message || '') || [])[1] || ''; if (id.startsWith(ROOM_PREFIX)) { const code = id.slice(ROOM_PREFIX.length); if (codes.includes(code)) fin(code, 0); } };
      pp.on('error', onErr);
      for (const code of codes) {
        let c; try { c = pp.connect(ROOM_PREFIX + code, { metadata: { probe: 1 }, serialization: 'json', reliable: true }); } catch (e) { fin(code, null); continue; }
        if (!c) { fin(code, null); continue; }
        c.on('data', m => { if (!m) return; if (m.t === 'cnt') fin(code, +m.n || 0); else if (m.t === 'full') fin(code, MAX_P2P); else if (m.t === 'acc') fin(code, 1); try { c.close(); } catch (e) { } });
        c.on('error', () => { });
      }
      setTimeout(() => { for (const code of codes) fin(code, null); }, ms);
    })).catch(() => { for (const c of codes) onCount(c, null); });
  },
  stopProbe() { try { this.ppeer && this.ppeer.destroy(); } catch (e) { } this.ppeer = null; },
  // ---- 빠른 참가: 공개방을 차례로 확인 → 사람이 기다리는 방이 있으면 참가, 없으면 내가 공개방을 연다 ----
  async quickMatch(say) {
    // 로비 목록에서 알아낸 인원으로 순서 정하기: 한 명이 기다리는 방 → 빈 방 → 확인 실패 → 가득 찬 방
    const C = (typeof PUBLIST !== 'undefined' && PUBLIST.counts) || {}; const sc = r => { const n = C[r]; return n === undefined ? 1 : n === null ? 0.5 : n >= MAX_PLAYERS ? -1 : n > 0 ? 2 : 1; };
    const order = PUBLIC_ROOMS.slice().sort((a, b) => sc(b) - sc(a));
    for (const r of order) {
      say && say(`⚡ 공개방 ${r} 확인 중…`);
      try { await this.join(r, 6000); return { mode: 'join', room: r }; }
      catch (e) { if (e.code === 'full' || e.code === 'timeout' || e.code === 'webrtc' || e.code === 'namedup') continue; if (e.code !== 'peer-unavailable') throw e; }
      try { await this.listen(r); return { mode: 'host', room: r }; }
      catch (e) { if (e.code === 'unavailable-id') { try { await this.join(r); return { mode: 'join', room: r }; } catch (e2) { continue; } } throw e; }
    }
    throw netErr('allfull');
  },
  kick(c, ban) {
    if (!c || c.admin || (c.pid && c.pid === G.adminId && G.adminId !== ME.id)) return false; // 관리자는 추방/밴 불가
    if (ban && c.pid) { BANS.add(c.pid); saveBans(); }
    try { c.send({ t: 'kicked', ban: !!ban }); } catch (e) { }
    setTimeout(() => { try { c.close && c.close(); } catch (e) { } this.onClose(c); }, 500); return true;
  },
  onClose(conn) {
    const i = this.conns.indexOf(conn); if (i < 0) return; this.conns.splice(i, 1);
    try { conn.close && conn.close(); } catch (e) { }
    const wasHostConn = conn === this.hostConn; if (wasHostConn) this.hostConn = null;
    const lostAll = !G.isHost || wasHostConn; // 게스트가 방장을 잃으면 전원 정리, 방장은 나간 사람만 정리
    const ids = lostAll ? [...G.players.keys()] : (conn.pid ? [conn.pid] : []);
    const nm = conn.pname || (conn.pid && G.players.get(conn.pid) && G.players.get(conn.pid).name) || '상대';
    for (const id of ids) { removeRemote(id); TAXI.removeOwnedBy(id); }
    if (!lostAll && conn.pid) this.send({ t: 'bye', f: conn.pid }); // 남은 게스트들 화면에서도 지운다
    if (G.adminId && (G.adminId !== ME.id || !ADMIN.on) && (lostAll || ids.includes(G.adminId))) G.adminId = null; // 나간 사람의 관리자 표시/권한은 남기지 않는다
    if (this.kicked) return;
    UI.chatLine(null, `${nm}님과 연결이 끊겼습니다`);
    if (!G.isHost) { this.becomeAuthority(); toast(this.migrateUntil > performance.now() ? '👑 방장 교체 중 — 새 방장에게 다시 접속…' : '⚠ 방장과 연결이 끊겼다 — 재접속 시도 중…', 4000); }
    else toast(`👋 ${nm} 퇴장`);
    if (G.online && !this.ownsRoom()) this.recover();
    this.updateRoomInfo();
  },
  // ---- 연결이 끊겼을 때: 같은 방에 다시 접속 → 안 되면 내가 그 방 코드를 이어받아 기다린다 ----
  async recover() {
    if (this.wsMode) return; // 서버 모드: 재접속은 wsLost가 맡는다
    if (this.recovering || this.kicked || !G.online || this.bc) return;
    this.recovering = true; const room = G.room; this.updateRoomInfo();
    for (let k = 0; k < 20 && this.recovering; k++) {
      if (this.conns.length || this.ownsRoom()) break;
      const mig = this.migrateUntil > performance.now(), migMe = mig && this.migrateAid === ME.id;
      if (!migMe) try { await this.join(room); if (!this.recovering && this.conns.length > 1) break; this.recovering = false; this.becomeGuest(); this.hello(); toast('✅ 방에 다시 접속했다'); UI.chatLine(null, '방에 다시 접속했습니다'); break; }
      catch (e) { if (e.code === 'full') { toast('방이 가득 찼다'); break; } if (e.code === 'namedup' || e.code === 'namebad') { toast('❌ ' + e.message, 5000); break; } }
      if (!this.recovering || this.conns.length) break;
      if (!mig || migMe) try { await this.listen(room); if (!migMe) toast(`🌐 방 ${room}을(를) 이어받았다 — 친구가 같은 링크로 다시 들어올 수 있다`, 5000); break; } catch (e) { }
      await sleep(mig ? 1200 : 2500 + k * 700 + Math.random() * 1500); // 여러 명이 동시에 방을 이어받으려 할 때 엇갈리게
    }
    this.recovering = false; this.updateRoomInfo();
  },
  // 내가 방장(월드 시뮬레이션 담당)이 된다
  becomeAuthority() {
    if (G.isHost) return; G.isHost = true; G.hostId = ME.id;
    for (const v of vehicles.values()) {
      if (v.taxiCab && v.taxiOwner !== ME.id) continue;
      if (v.driver && v.driver !== ME.id && G.players.has(v.driver)) continue;
      if (v.driver && v.driver !== ME.id) v.driver = null;
      if (v.ctrl === 'remote' && v.tx !== undefined && v !== ME.vehicle) { v.x = v.tx; v.y = v.ty; v.z = v.tz; v.yaw = v.tyaw; }
      v.ctrl = 'local'; if (v.isTraffic && v.ai) trafficAdopt(v);
    }
    for (const p of PEDS) { if (p.tx !== undefined) { p.x = p.tx; p.y = p.ty; p.z = p.tz; } if (p.state !== 'parked' && p.state !== 'dead' && p.state !== 'club') { p.target = null; p.state = 'walk'; snapToNearestEdge(p); } }
    for (const a of ANIMALS) if (a.tx2 !== undefined) { a.x = a.tx2; a.y = a.ty2; a.z = a.tz2; }
    this.updateRoomInfo();
  },
  // 다른 사람이 방장이 된다 (나는 게스트)
  becomeGuest() {
    G.isHost = false; if (G.adminId === ME.id) G.adminId = null; // 게스트가 되면 내 관리자 방장 표시는 내려놓고, 방장에게 다시 서명 인증 (hello adm)
    for (const v of vehicles.values()) { if (v.driver === ME.id || (v.taxiCab && v.taxiOwner === ME.id)) continue; v.ctrl = 'remote'; v.netT = 0; v.tx = v.x; v.ty = v.y; v.tz = v.z; v.tyaw = v.yaw; }
    for (const p of PEDS) { p.tx = p.x; p.ty = p.y; p.tz = p.z; p.tyaw = p.yaw; }
    for (const a of ANIMALS) { a.tx2 = a.x; a.ty2 = a.y; a.tz2 = a.z; a.tyaw = a.yaw; }
    this.updateRoomInfo();
  },
  // 방장(나) → 서명 검증된 관리자에게 방장 권한을 넘긴다 (승인 절차 없음)
  transferHostTo(conn) {
    if (!conn || !conn.admin || !conn.pid || conn.pid === ME.id) return; // 서명 검증을 통과한 연결에만
    const aid = conn.pid; G.adminId = aid;
    try { conn.send({ t: 'hostTo', f: ME.id, plots: PLOTS.map(plotState), time: G.time, wt: G.weather }); } catch (e) { }
    savePlots(); this.becomeGuest(); this.hostConn = conn; G.hostId = aid;
    const rp = G.players.get(aid);
    announce('👑 관리자 입장', (rp ? rp.name : '관리자') + '님이 방장이 되었습니다'); UI.chatLine(null, '👑 방장 권한이 관리자에게 넘어갔습니다');
    this.updateRoomInfo();
    if (this.wsMode) { this.wsSend({ sys: 'sethost', id: conn.peerId }); return; } // 서버 모드: 서버가 방장을 바꾸고 모두에게 알린다
    // 여러 명 방: 게스트들은 내(방 코드 Peer)에 붙어 있으므로, 방 코드를 내려놓고 모두 관리자가 연 방으로 다시 접속시킨다
    this.migrateUntil = performance.now() + 25000; this.migrateAid = aid;
    for (const c of this.conns) { if (c === conn) continue; try { c.send({ t: 'migrate', f: ME.id, aid }); } catch (e) { } }
    setTimeout(() => {
      if (this.bc) return; // 같은 브라우저 탭 테스트 모드는 그대로
      const cs = this.conns.slice(); this.conns = []; this.hostConn = null;
      for (const c of cs) { try { c.close(); } catch (e) { } }
      for (const id of [...G.players.keys()]) removeRemote(id);
      const p = this.peer; this.peer = null; this.peerRoom = null; try { p && p.destroy(); } catch (e) { }
      this.recover();
    }, 700);
  },
  hello() { this.helloSent = true; this.send({ t: 'hello', id: ME.id, n: ME.name, o: ME.outfit, adm: ADMIN.on ? 1 : 0 }); },
  heartbeat() {
    if (!G.online || this.wsMode) return; // 서버 모드: 연결 상태는 서버가 알려준다
    const now = performance.now();
    for (const c of this.conns.slice()) { try { c.send({ t: 'hb', f: ME.id }); } catch (e) { } if (now - (c.lastRx || now) > 30000) { toast('⚠ 상대 응답 없음 — 연결 정리'); this.onClose(c); } }
  },
  updateRoomInfo() {
    const el = $('#roomInfo'); if (!el || !G.started) return;
    if (!G.online) { el.textContent = '혼자 플레이'; return; }
    const n = G.players.size + 1; const pub = PUBLIC_ROOMS.includes(G.room); const pubName = pub ? ('공개방 ' + (PUBLIC_ROOMS.indexOf(G.room)+1)) : G.room;
    el.innerHTML = `${pub ? '⚡ ' + pubName : '🔒 비공개 방'} <b>${pub ? '' : G.room}</b> · ${n}/${this.wsMode ? MAX_PLAYERS : MAX_P2P}명 · ${G.isHost ? '👑 방장' : '게스트'}${this.recovering ? ' · 🔄 재접속 중…' : ''}${this.wsMode ? (this.wsUp ? ' · 🟢 서버' : ' · 🔴 서버 재접속 중…') : ''}`;
  },
  // ---- outgoing ticks ----
  tick(dt) {
    this.wsSaveTick(dt);
    if (!G.online || !this.conns.length) return;
    this.lastP -= dt; this.lastW -= dt;
    if (this.lastP <= 0) { this.lastP = G.players.size > 24 ? 1 / 7.5 : G.players.size > 7 ? 1 / 10 : 1 / 15; this.send(this.playerMsg()); } // 8명 이상이면 초당 10번, 25명 이상이면 7.5번
    if (G.isHost && this.lastW <= 0) { this.lastW = 1 / 10; this.send(this.worldMsg()); }
  },
  playerMsg() {
    const m = { t: 'p', n: ME.name, x: +ME.x.toFixed(2), y: +ME.y.toFixed(2), z: +ME.z.toFixed(2), yaw: +ME.yaw.toFixed(3), spd: +ME.spd.toFixed(2), gr: ME.grounded ? 1 : 0,
      st: ME.dead ? 'dead' : ME.sleep ? 'sleep' : ME.sitBench ? 'sit' : ME.swim ? 'swim' : ME.knockT > 0.6 ? 'knocked' : 'normal', aim: ME.aiming ? 1 : 0, ap: +(-CAM.pitch).toFixed(2), w: ME.weapon, dance: ME.dance, guard: ME.combatT > G.t ? 1 : 0,
      veh: ME.vehicle ? ME.vehicle.id : null, seat: ME.seat, dead: ME.dead ? 1 : 0, j: ME.jail ? 1 : 0, bi: myBi(), rc: POLICE.rcOut(), wanted: ME.wanted, jb: JOBS.id, cr: JOBS.criminal() ? 1 : 0, inm: INMATE.on ? 1 : 0, hp: Math.round(ME.hp), g: { gangA: ME.grudge.gangA || 0, gangB: ME.grudge.gangB || 0 }, gt: G.t };
    if (ME.vehicle && ME.seat === 'd') m.vs = ME.vehicle.state();
    if (TAXI.cab) { m.tc = TAXI.cab.state(); m.tcn = TAXI.partyNow(); m.tcb = ME.vehicle === TAXI.cab ? 1 : 0; } // 내가 부른 택시 (AI 운전) 위치 동기화
    if (G.t > (HOUSE._hkT || 0)) { HOUSE._hkT = G.t + 2; m.hk = HOUSE.keys(); m.hl = HOME.hl(); m.tg = SOCIAL.tag(); } // 내 집 열쇠 목록 (가끔)
    return m;
  },
  worldMsg() {
    const peds = []; const guestPos = [...G.players.values()];
    const nearG = (x, z) => guestPos.some(rp => { const a = anchorOf(rp); return Math.abs(a.x - x) < 260 && Math.abs(a.z - z) < 260; });
    for (const p of PEDS) { if (p.state === 'parked' || !nearG(p.x, p.z)) { peds.push([p.id, 0]); continue; } peds.push([p.id, 1, p.kind, p.seed, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.yaw.toFixed(2), +p.spd.toFixed(1), p.state, p.weapon, p.act || '', +p.actT.toFixed(2), p.dance, p.aiming ? 1 : 0]); }
    const vs = []; for (const v of vehicles.values()) { if (v.ctrl !== 'local' || v.driver === ME.id) continue; if (!nearG(v.x, v.z) && !v.isTraffic) continue; const moving = Math.abs(v.speed) > 0.05 || v.vy !== 0 || v.burnT > 0 || v._ls === undefined || Math.abs(v._ls - v.x - v.z) > 0.01; if (!moving && !v.isTraffic) continue; v._ls = v.x + v.z; const s = v.state(); s.push(v.ai ? 1 : 0, v.mesh.visible ? 1 : 0); vs.push(s); }
    const an = []; for (const a of ANIMALS) { if (!nearG(a.x, a.z)) continue; an.push([a.id, +a.x.toFixed(2), +a.y.toFixed(2), +a.z.toFixed(2), +a.yaw.toFixed(2), +a.spd.toFixed(1), a.state, a.owner || 0]); }
    return { t: 'w', peds, vs, an, time: +G.time.toFixed(3), ts: G.timeScale || 1, wt: G.weather, raid: G.raid ? [G.raid.x, G.raid.z] : 0 };
  },
  // ---- incoming ----
  queue: [],
  flush() { const q = this.queue; this.queue = []; for (const [m, c] of q) this.onData(m, c); },
  onData(m, conn) {
    if (m && (m.t === 'hb' || m.t === 'acc')) return;
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return; let f = m.f;
    if (G.isHost && conn && !this.wsMode && conn.pid && m.t !== 'hello') m.f = f = conn.pid; // P2P 방장: 연결로 확인된 보낸 사람
    // 다른 사람이 보낸 글자 정리 (이름·채팅·알림) — 태그·제어문자 제거
    if (m.n != null && typeof m.n !== 'number') m.n = cleanName(m.n); if (m.t === 'chat') m.m = cleanText(m.m, 80); if (m.t === 'ann') { m.a = cleanText(m.a, 60); m.b = cleanText(m.b, 100); } // 조작된 클라이언트의 초장문 이름/채팅 방지 (로비·채팅 입력 길이와 같게)
    if (G.isHost && conn && conn.pname && m.t === 'p') m.n = conn.pname; // 게임 중 닉네임 바꿔치기 방지
    if (f && f === ME.id && m.t !== 'hello' && m.t !== 'reid') return; // 내 id로 온 메시지(자기 메아리·id 충돌)는 무시 → 자기 자신 복제/자해 방지
    if (!G.started && m.t !== 'full') { if (m.t !== 'p' && m.t !== 'w') this.queue.push([m, conn]); return; }
    if (G.isHost && conn && !conn.pid && m.t === 'hello') conn.pid = m.id;
    if (G.isHost && m.t === 'copArrest' && !arrestHostOk(m)) return; // 공중에 있는 사람은 체포 불가 (방장 확인)
    if (G.isHost && (m.t === 'nade' || m.t === 'c4det') && typeof GRENADE.hostOk === 'function' && !GRENADE.hostOk(m, f)) return; // 개수·금지구역·거리 규칙 위반은 버린다
    if (G.isHost && !NO_RELAY.has(m.t)) this.relay(m, conn);
    if (G.isHost && conn && conn.pid && (m.t === 'hitAck' || (m.t === 'dmg' && m.to !== ME.id))) POLICE.hostSee(m, conn.pid); // 방장: 신고 수사용 사건 기록
    if (m.to && m.to !== ME.id) return;
    // 돈·수배·보상처럼 방장만 보낼 수 있는 메시지: 방장 연결에서 방장 이름으로 온 것만 받는다
    if (HOST_ONLY.has(m.t) && (G.isHost || conn !== this.hostConn || (f && f !== G.hostId))) return;
    switch (m.t) {
      case 'full': toast(`방이 가득 찼다 (최대 ${NET.wsMode ? MAX_PLAYERS : MAX_P2P}명)`); break;
      case 'hello': {
        if (!G.isHost || !conn) break;
        if (!m.id || m.id === ME.id || [...this.conns].some(c => c !== conn && c.pid === m.id)) { conn.pid = null; try { conn.send({ t: 'reid', f: ME.id }); } catch (e) { } break; } // 같은 브라우저 탭 등 id 충돌 → 새 id 요청
        if (conn.helloId && conn.helloId !== m.id) removeRemote(conn.helloId); conn.helloId = m.id; conn.pid = m.id; // 같은 연결이 id를 바꿔 다시 인사하면 예전 캐릭터 정리
        { const np = this.nameProblem(m.n, conn); if (np) { try { conn.send({ t: 'nameNo', r: np }); } catch (e) { } setTimeout(() => { try { conn.close(); } catch (e) { } this.onClose(conn); }, 600); break; } }
        conn.pname = m.n;
        const banned = BANS.has(m.id);
        if (banned && !m.adm) { this.kick(conn, true); break; } // 관리자라고 주장하면 서명 검증 후 판단
        const rp = getRemote(m.id); rp.name = m.n; setRemoteOutfit(rp, m.o); rp._nk = null; refreshRemoteName(rp);
        conn.send({ t: 'welcome', id: ME.id, n: ME.name, o: ME.outfit, time: G.time, wt: G.weather, plots: PLOTS.filter(p => p.state !== 'empty').map(plotState), trees: TREES.filter(t => t.cutAt && !t.alive).map(t => t.idx), dyn: [...vehicles.values()].filter(v => v.dyn).map(v => [v.id, v.model, v.color, v.x, v.z, v.yaw, v.owner]), picks: [...PICKUPS.values()].map(p => [p.id, p.x, p.z, p.amount, p.loot || 0]), seats: [...vehicles.values()].filter(v => v.driver && !v.taxiCab).map(v => [v.id, v.driver, v.passenger]) }); ECON.broadcast();
        for (const c of this.conns) { if (c === conn || !c.pid) continue; const o = G.players.get(c.pid); if (o) try { conn.send({ t: 'peer', f: ME.id, id: c.pid, n: o.name, o: o.char.outfit }); } catch (e) { } }
        this.relay({ t: 'peer', f: ME.id, id: m.id, n: m.n, o: m.o, join: 1 }, conn);
        if (m.adm && ADMIN.enabled()) ADMIN.challenge(conn, banned); // nonce 발급 → 관리자가 서명으로 증명하면 자동 방장 이전
        else if (ADMIN.on && ADMIN.sk && G.adminId === ME.id) conn.send({ t: 'admin', aid: ME.id });
        toast(`🎉 ${m.n} 입장!`); UI.chatLine(null, `${m.n}님이 들어왔습니다`); sfx('levelup'); SHARE.hide(); this.updateRoomInfo(); break;
      }
      case 'admClaim': if (G.isHost && conn && conn.pid) ADMIN.challenge(conn, false); break;
      case 'admChal': ADMIN.prove(m, conn); break;
      case 'admProof': ADMIN.onProof(m, conn); break;
      case 'hostTo': {
        if (G.isHost || !conn || conn !== this.hostConn || !ADMIN.on || !ADMIN.sk) break;
        conn.pid = m.f; this.hostConn = null; this.becomeAuthority(); G.adminId = ME.id; ADMIN.onHostGranted();
        this.migrateUntil = performance.now() + 25000; this.migrateAid = ME.id; // 이전 방장이 방 코드를 내려놓으면 내가 그 코드로 방을 연다
        for (const s of m.plots || []) applyPlotState(s); if (m.time !== undefined) G.time = m.time; if (m.wt) G.weather = m.wt;
        this.send({ t: 'admin', aid: ME.id }); announce('👑 방장 권한 획득', '관리자 인증 완료 — 이제 이 방의 방장입니다'); UI.chatLine(null, '👑 관리자 인증 완료: 방장 권한을 넘겨받았습니다');
        if (BANS.has(m.f)) setTimeout(() => this.kick(conn, true), 800);
        this.updateRoomInfo(); break;
      }
      case 'tc': TAXI.onNet(m, f); break;
      case 'blast': DEMO.onNet(m, f); break;
      case 'taxiRm': TAXI.onRemove(m, f); break;
      case 'taxiHail': if (G.isHost) TAXI.parkTraffic(vehicles.get(m.v)); break;
      case 'welcome': {
        const rp = getRemote(m.id); rp.name = m.n; setRemoteOutfit(rp, m.o); rp.baseCol = '#ffd34a'; rp._nk = null; refreshRemoteName(rp); G.hostId = m.id;
        G.time = m.time; G.weather = m.wt; for (const s of m.plots) applyPlotState(s);
        for (const i of m.trees) if (TREES[i] && TREES[i].alive) setTreeVisible(TREES[i], false);
        for (const d of m.dyn) if (!vehicles.has(d[0])) { const v = new Vehicle(d[0], d[1], d[2], d[3], d[4], d[5], { owner: d[6] }); v.dyn = true; }
        for (const p of m.picks) if (!PICKUPS.has(p[0])) spawnPickup(p[1], p[2], p[3], p[0], LOOT.clean(p[4]));
        for (const s of m.seats) { const v = vehicles.get(s[0]); if (v) { v.driver = s[1]; v.passenger = s[2]; } }
        toast(`✅ ${m.n}의 서불리 시티에 접속!`); UI.chatLine(null, `${m.n}님의 방에 접속했습니다`); this.updateRoomInfo(); break;
      }
      case 'reid': { if (G.isHost) break; const nid = newTabId(); toast('🔁 같은 기기의 다른 탭과 겹쳐서 새 플레이어 ID로 접속'); ME.id = nid; G.myId = nid; this.hello(); break; }
      case 'bye': { const rp = G.players.get(m.f); if (!rp) break; if (!G.isHost) UI.chatLine(null, `${rp.name}님이 나갔습니다`); removeRemote(m.f); TAXI.removeOwnedBy(m.f); this.updateRoomInfo(); break; }
      case 'peer': { // 방장이 알려주는 다른 게스트 정보 (이름·외형)
        if (G.isHost || conn !== this.hostConn || !m.id || m.id === ME.id) break;
        const rp = getRemote(m.id); rp.name = String(m.n ?? '???').slice(0, 12); if (m.o) setRemoteOutfit(rp, m.o); rp._nk = null; refreshRemoteName(rp);
        if (m.join) { toast(`🎉 ${rp.name} 입장!`); UI.chatLine(null, `${rp.name}님이 들어왔습니다`); }
        this.updateRoomInfo(); break;
      }
      case 'burgle': HOUSE.onNet(m, f); break;
      case 'econ': if (!G.isHost && conn === this.hostConn) ECON.apply(m.s); break;
      case 'pol': if (G.isHost) { const rp = G.players.get(f); ECON.hostReq(m.o, f, rp ? rp.name : '?'); } break;
      case 'ev': if (m.to === ME.id && COURT.pending) COURT.pending.ev = +m.v || 0; break;
      case 'pedSay': { const p = PEDS[m.id]; if (p && p.char && !G.isHost) p.char.say(String(m.s).slice(0, 60), 3.5); break; }
      case 'pedHelp': if (G.isHost) NPCMEM.help(f, PEDS[m.id]); break;
      case 'lawReq': case 'lawAns': case 'lawFee': if (m.to === ME.id) COURT.onNet(m, f); break;
      case 'copArrest': case 'arrestOk': case 'heal': case 'healOk': if (m.to === ME.id) JOBS.onNet(m, f); break;
      case 'nameNo': if (!G.isHost && conn === this.hostConn) { this.kicked = true; this.recovering = false; announce('❌ 닉네임 사용 불가', m.r === 'bad' ? '"관리자"가 들어간 닉네임은 쓸 수 없어요' : '이 방에 같은 닉네임이 있어요 — 바꿔서 다시 들어와 주세요'); setTimeout(() => location.replace(inviteLink(G.room)), 2200); } break;
      case 'migrate': if (!G.isHost && conn === this.hostConn) { this.migrateUntil = performance.now() + 25000; this.migrateAid = m.aid; } break;
      case 'p': {
        if (!f || f === ME.id) break; if (!Number.isFinite(m.x) || !Number.isFinite(m.y) || !Number.isFinite(m.z)) break; if (!Number.isFinite(m.yaw)) m.yaw = 0; // 깨진/조작된 좌표(NaN)로 캐릭터가 사라지거나 화면이 깨지는 것 방지
        const rp = getRemote(f); const nbi = m.bi ?? -1; const jump = rp.first || nbi !== (rp.bi ?? -1) || Math.hypot(m.x - rp.x, m.z - rp.z) > 40; if (jump) { rp.first = false; rp.x = rp.tx = m.x; rp.y = rp.ty = m.y; rp.z = rp.tz = m.z; } rp.bi = nbi; // 건물 출입·순간이동은 미끄러지지 않고 바로 이동
        if (rp.name !== m.n) rp.name = m.n;
        Object.assign(rp, { tx: m.x, ty: m.y, tz: m.z, tyaw: m.yaw, spd: m.spd, gr: m.gr, st: m.st, aim: m.aim, ap: m.ap, w: m.w, dance: m.dance, guard: m.guard, seat: m.seat, dead: !!m.dead, jail: !!m.j, wanted: m.wanted, jb: JOB_BY[m.jb] ? m.jb : 'none', cr: m.cr ? 1 : 0, inm: m.inm ? 1 : 0, hp: m.hp, grudge: m.g || {} });
        if (Array.isArray(m.hk)) rp.keys = m.hk.slice(0, 40).map(Number); if (m.hl && typeof m.hl === 'object') { const o = {}; for (const [k, v] of Object.entries(m.hl).slice(0, 40)) o[+k] = clamp(v | 0, 0, 2); rp.hl = o; } if (typeof m.tg === 'string') SOCIAL.onTag(rp, m.tg);
        refreshRemoteName(rp); if (G.isHost) POLICE.observe(conn && conn.pid ? conn.pid : f, m.wanted, m.rc);
        // grudge times are sender-relative -> convert
        if (m.g) rp.grudge = { gangA: m.g.gangA ? G.t + (m.g.gangA - m.gt) : 0, gangB: m.g.gangB ? G.t + (m.g.gangB - m.gt) : 0 };
        if (rp.veh !== m.veh) { const old = rp.veh && vehicles.get(rp.veh); if (old) { if (old.driver === f) { old.driver = null; old.ctrl = G.isHost ? 'local' : 'remote'; } seatClear(old, f); } rp.veh = m.veh; }
        if (m.tc) TAXI.onNet({ s: m.tc, n: m.tcn, b: m.tcb }, f);
        if (m.vs) { const v = vehicles.get(m.vs[0]); if (v) { if (v.driver !== f) { v.driver = f; } if (v.ai) { if (G.isHost) ejectNpcDriver(v); v.ai = null; if (v.npcDriver) v.npcDriver.root.visible = false; } v.ctrl = 'remote'; v.applyState(m.vs); v.mesh.visible = true; } }
        break;
      }
      case 'w': {
        if (G.isHost) break; G.time = m.time; G.timeScale = m.ts || 1; G.weather = m.wt;
        for (const d of m.peds) {
          const p = PEDS[d[0]]; if (!p) continue; if (!d[1]) { p.state = 'parked'; continue; }
          if (p.seed !== d[3] || p.kind !== d[2]) { p.kind = d[2]; p.seed = d[3]; p.outfit = randomOutfit(mulberry32(d[3]), d[2] === 'medic' ? 'doctor' : ['gangA', 'gangB', 'police', 'worker'].includes(d[2]) ? d[2] : 'civ'); if (p.char) p.char.setOutfit(p.outfit); p.x = d[4]; p.y = d[5]; p.z = d[6]; p.yaw = d[7]; }
          if (p.state === 'parked') { p.x = d[4]; p.y = d[5]; p.z = d[6]; p.yaw = d[7]; }
          p.tx = d[4]; p.ty = d[5]; p.tz = d[6]; p.tyaw = d[7]; p.spd = d[8]; p.state = d[9]; p.weapon = d[10]; if (d[11] && (d[11] !== p.act || d[12] < p.actT)) { p.act = d[11]; p.actT = d[12]; } p.dance = d[13]; p.aiming = !!d[14];
        }
        for (const s of m.vs) { const v = vehicles.get(s[0]); if (!v || v.driver === ME.id) continue; v.ctrl = 'remote'; v.applyState(s); const ai = s[11], vis = s[12]; if (v.isTraffic) { v.ai = ai ? (v.ai || {}) : null; if (v.npcDriver) v.npcDriver.root.visible = !!ai; v.mesh.visible = !!vis; } }
        for (const a of m.an) { const A = ANIMALS[a[0]]; if (!A) continue; if (A.tx2 === undefined || Math.hypot(A.x - a[1], A.z - a[3]) > 20) { A.x = a[1]; A.y = a[2]; A.z = a[3]; A.yaw = a[4]; } A.tx2 = a[1]; A.ty2 = a[2]; A.tz2 = a[3]; A.tyaw = a[4]; A.spd = a[5]; A.state = a[6]; A.owner = a[7] || null; }
        break;
      }
      case 'gift': { if (!f || !NET.rate('g' + f, 5, 60)) break; ME.money += 1000; sfx('cash'); const rp = G.players.get(f); toast(`${rp ? rp.name : '누군가'}님이 ₩1,000을 보냈다`); break; } // 플레이어끼리 송금 (금액 고정 · 분당 5번)
      case 'sms': if (m.to === ME.id) SMS.recv(m, f); break;
      case 'xfer': if (m.to === ME.id) XFER.recv(m, f); break; // 금액을 고르는 송금 (받는 쪽에서 금액·10분 한도 검사)
      case 'stolen': if (m.to === ME.id) LAW4.onStolen(m, f); break; // 도난 차량 신고 (받는 쪽에서 실제로 그 차를 몰고 있는지 확인)
      case 'giveItem': if (m.to === ME.id) GIVE.recv(m, f); break; // 물건 건네기
      case 'mOffer': if (m.to === ME.id) WORK.onMOffer(m, f); break;
      case 'mDone': if (m.to === ME.id) WORK.onMDone(m, f); break;
      case 'homeKey': if (m.to === ME.id) HOME.onKey(m, f); break;
      case 'amb': if (m.to === ME.id) HEALTH.onAmb(m, f); break;
      // 3차: 함께 놀기 · 놀거리 · 도시
      case 'emo': SOCIAL.onEmo(m, f); break;
      case 'pInv': if (m.to === ME.id) SOCIAL.onPInv(m, f); break;
      case 'pAcc': if (m.to === ME.id) SOCIAL.onPAcc(m, f); break;
      case 'pList': if (m.to === ME.id) SOCIAL.onPList(m, f); break;
      case 'pLeave': SOCIAL.onPLeave(m, f); break;
      case 'pq': if (m.to === ME.id) SOCIAL.onPq(m, f); break;
      case 'trOff': if (m.to === ME.id) SOCIAL.onTrOff(m, f); break;
      case 'trOk': if (m.to === ME.id) SOCIAL.onTrOk(m, f); break;
      case 'trPut': SOCIAL.onTrPut(m, f); break; // 거래 보관 알림 (방장만 처리)
      case 'trAsk': SOCIAL.onTrAsk(m, f); break;
      case 'trGo': case 'trBack': if (m.to === ME.id) SOCIAL.onTrRes(m, f); break; // 방장의 교환/되돌리기 결과
      case 'notice': SOCIAL.onNotice(m, f); break;
      case 'poll': SOCIAL.onPoll(m, f); break;
      case 'vote': if (G.isHost) SOCIAL.onVote(m, f); break;
      case 'pollR': SOCIAL.onPollR(m, f); break;
      case 'gcard': if (m.to === ME.id) SOCIAL.onGcard(m, f); break;
      case 'cpReq': if (m.to === ME.id) SOCIAL.onCpReq(m, f); break;
      case 'cpOk': if (m.to === ME.id) SOCIAL.onCpOk(m, f); break;
      case 'hparty': SOCIAL.onHparty(m, f); break;
      case 'gb': if (m.to === ME.id) SOCIAL.onGb(m, f); break;
      case 'cheer': if (m.to === ME.id) SOCIAL.onCheer(m, f); break;
      case 'omok': if (m.to === ME.id) FUN.onOmok(m, f); break;
      case 'race': FUN.onRace(m, f); break;
      case 'raceF': FUN.onRaceF(m, f); break;
      case 'fishC': FUN.onFishC(m, f); break;
      case 'fc': CITY.onFc(m, f); break;
      case 'ev2': case 'ev2q': EVT.onNet(m, f); break;
      case 'adf': ADF.onNet(m, f); break;
      case 'crt2': COURT2.onNet(m, f); break; // 돌발 사건 (상태·보상은 방장만 · 요청은 방장에게만)
      case 'parcel': if (m.to === ME.id) CITY.onParcel(m, f); break;
      case 'vcol': MOVE.onVcol(m, f); break;
      case 'locShare': if (m.to === ME.id) LOC.recv(m, f); break; // 위치 공유 // 💬 휴대폰 문자
      case 'chat': { if (!NET.rate((m.sys ? 's' : 'c') + (f || '?'), m.sys ? 10 : 6, 6)) break; if (m.sys) UI.chatLine(null, m.m); else { const rp = G.players.get(f); UI.chatLine(rp ? displayName(f, rp.name) : '?', m.m); if (rp) rp.char.say(m.m); } break; }
      case 'shot': { if (!Array.isArray(m.a) || !Array.isArray(m.b) || !Number.isFinite(m.a[0] + m.a[1] + m.a[2] + m.b[0] + m.b[1] + m.b[2])) break; const a = { x: m.a[0], y: m.a[1], z: m.a[2] }, b = { x: m.b[0], y: m.b[1], z: m.b[2] }; showShot(a, b, m.w, m.i); const rp = G.players.get(f); if (rp && !m.n && Math.hypot(a.x - rp.x, a.z - rp.z) < 3) { rp.act = 'shoot'; rp.actT = 0; } break; } // 방장이 대신 보내는 NPC 총소리에 방장 캐릭터가 총 쏘는 동작을 하던 문제 (총구가 그 사람 옆일 때만)
      case 'act': { const rp = G.players.get(f); if (rp) { rp.act = m.a; rp.actT = 0; if (PUNCH_MOVES[m.a] && sameSpace(rp)) sfx('whoosh', rp.x, rp.z, 0.7); } break; }
      case 'punchFx': { const rp = G.players.get(f); if (rp && !sameSpace(rp)) break; sfx(m.h ? 'punchH' : 'punch', m.x, m.z); FX.impact({ x: m.x, y: m.y, z: m.z }, 'dust'); FX.impact({ x: m.x, y: m.y, z: m.z }, 'spark'); FX.emoji(m.h ? '💥' : '✦', m.x, m.y + 0.15, m.z, m.h ? 0.45 : 0.3); if (Math.hypot(ME.x - m.x, ME.z - m.z) < 3) CAM.shake = Math.min(0.6, CAM.shake + (m.h ? 0.22 : 0.1)); break; }
      case 'dmg': { // 맞은 사람만 피해를 적용(권한자) → 공격자에게 결과 통보
        if (m.to !== ME.id || !f || f === ME.id || m.from === ME.id) break;
        if (!NET.rate('d' + f, 40, 1)) break; // 피해 메시지 횟수 상한
        const src = G.isHost && conn && conn.pid ? conn.pid : f; const from = G.isHost ? src : String(m.from || f); const w = W_SEV[m.w] || WILD_DEATH[m.w] ? m.w : ''; // 방장: 실제로 보낸 연결이 가해자
        const cap = f === G.hostId ? 999 : 200; const amount = m.k === 'gun' ? shotDamage(w, !!m.head) : m.k === 'melee' && w === 'fist' ? 3 : Math.max(0, Math.min(cap, +m.amt || 0)); const before = ME.hp; ME.takeDamage(amount, from, w); const d = Math.max(0, Math.round(before - Math.max(0, ME.hp)));
        if (G.isHost) POLICE.hostSelfHit(src, w, m.k, d);
        if (f !== 'n' && G.players.has(f)) this.send({ t: 'hitAck', to: f, a: from, d, hp: Math.max(0, Math.round(ME.hp)), dead: ME.dead ? 1 : 0, k: m.k });
        break;
      }
      case 'hitAck': { if (m.to !== ME.id || (m.a && m.a !== ME.id)) break; const rp = G.players.get(f); UI.hitMarker(); if (rp) { rp.act = 'hit'; rp.actT = 0; VOICE.pain(rp.char, rp.x, rp.z, !!m.dead); rp.hp = m.hp; if (m.d > 0) FX.emoji('💢', rp.x, rp.y + 2.1, rp.z); } ME.lastHit = { id: f, d: m.d, hp: m.hp, t: G.t }; if (m.dead && rp) toast(`💀 ${rp.name} 쓰러뜨렸다!`); break; }
      case 'pdmg': if (G.isHost) pedDamage(PEDS[m.id], m.amt, m.f, { kind: m.k }); break;
      case 'admg': if (G.isHost) animalDamage(ANIMALS[m.id], m.amt, m.f); break;
      case 'stun': case 'wanted': case 'robRes': case 'pedTip': case 'grudge': case 'kill': case 'meat': case 'petDead': case 'adopted': case 'bounty': if (m.to === ME.id) handlePersonal(m); break;
      case 'plotFail': if (m.to === ME.id) { ME.money += Math.max(0, Math.floor(+m.amt || 0)); toast('❌ ' + m.msg + ' (환불)'); } break;
      case 'income': if (m.to === ME.id) { const r = ECON.net(Math.max(0, +m.amt || 0) * ECON.rentMul(), 'rent'); ME.money += r.net; sfx('cash'); toast(`💰 임대 수익 ${fmtMoney(r.net)} 수령${r.tax ? ` (세금 -${fmtMoney(r.tax)})` : ''}`); } break;
      case 'nade': if (m.o && typeof m.o.x === 'number' && isFinite(m.o.x + m.o.y + m.o.z)) { const o = m.o; GRENADE.spawn({ id: String(o.id || '').slice(0, 40) || undefined, k: ['g', 'tb', 'mine', 'c4'].includes(o.k) ? o.k : 'g', sv: o.sv != null ? String(o.sv).slice(0, 40) : undefined, x: +o.x, y: +o.y, z: +o.z, vx: clamp(+o.vx || 0, -60, 60), vy: clamp(+o.vy || 0, -60, 60), vz: clamp(+o.vz || 0, -60, 60), by: f }); } break;
      case 'missile': if (m.o && isFinite(+m.o.x + +m.o.y + +m.o.z)) { const o = m.o; MISSILE.spawn({ id: String(o.id || '').slice(0, 40) || (f + '_m' + Math.random()), x: +o.x, y: +o.y, z: +o.z, vx: clamp(+o.vx || 0, -400, 400), vy: clamp(+o.vy || 0, -400, 400), vz: clamp(+o.vz || 0, -400, 400), tg: o.tg ? String(o.tg).slice(0, 40) : null, by: f }); } break;
      case 'c4det': if (Array.isArray(m.ids)) for (const id of m.ids.slice(0, 3)) { const g = GRENADE.list.find(q => q.id === String(id)); if (g && g.by === f && g.k === 'c4') GRENADE.remoteBoom(g.id); } break;
      case 'mineBoom': if (!G.isHost && f === G.hostId) GRENADE.remoteBoom(String(m.id)); break;
      case 'seat': {
        const v = vehicles.get(m.v); if (!v) break;
        if (m.s === 'd') { if (v.ai && G.isHost) ejectNpcDriver(v); v.ai = null; if (v.npcDriver) v.npcDriver.root.visible = false; v.driver = f; v.ctrl = 'remote'; v.mesh.visible = true; if (ME.vehicle === v && ME.seat === 'd') { exitVehicle(true); } }
        else if (m.s === 'p' || m.s === 'b1' || m.s === 'b2') { seatSet(v, m.s, f); }
        else { if (v.driver === f) { v.driver = null; v.ctrl = G.isHost ? 'local' : 'remote'; v.brake = true; } seatClear(v, f); }
        const rp = G.players.get(f); if (rp) { rp.veh = m.s ? m.v : null; rp.seat = m.s; }
        break;
      }
      case 'jack': { const v = vehicles.get(m.v); if (v && G.isHost && v.ai) ejectNpcDriver(v); break; }
      case 'vdmg': { const v = vehicles.get(m.id); if (v && v.ctrl === 'local') v.damage(m.amt, m.f); break; }
      case 'vboom': { const v = vehicles.get(m.id); if (v && !v.dead) v.explode(); break; }
      case 'vdel': { const v = vehicles.get(m.id); if (v && v.dyn && v.owner === f && (!v.driver || v.driver === f || v.driver === ME.id)) { if (ME.vehicle === v) exitVehicle(true); v.remove(); } break; } // 소환 차 회수 (주인만)
      case 'vspawn': { if (!VMODELS[m.model] || typeof m.id !== 'string') break; let v = vehicles.get(m.id); if (v && v.model !== m.model) { if (ME.vehicle === v) exitVehicle(true); v.remove(); v = null; } if (!v) { v = new Vehicle(m.id, m.model, m.color, m.x, m.z, m.yaw, { owner: m.owner }); v.dyn = true; } else { v.x = m.x; v.z = m.z; v.yaw = m.yaw; v.y = groundHeight(m.x, m.z); v.reset && (v.hp = v.M.hp, v.dead = false, v.burnT = 0); } v.ctrl = 'remote'; break; }
      case 'tree': { const t = TREES[m.i]; if (t && t.alive) fellTree(t, m.y); if (G.isHost && t) t.cutAt = G.t; break; }
      case 'treeGrow': { const t = TREES[m.i]; if (t && !t.alive) setTreeVisible(t, true); break; }
      case 'pick': { if (!G.isHost) break; const p = PICKUPS.get(m.id); if (!p) break; removePickup(m.id); this.send({ t: 'pickRm', id: m.id, by: f, a: p.amount, l: p.loot || undefined }); break; }
      case 'pickRm': { removePickup(m.id); if (m.by === ME.id) { const l = LOOT.clean(m.l); if (l) LOOT.apply(l); else { const a = Math.max(0, Math.floor(+m.a || 0)); ME.money += a; sfx('cash'); toast(`💵 +${fmtMoney(a)}`); } } break; }
      case 'dropLoot': { if (!G.isHost) break; const pl = G.players.get(f); const l = LOOT.clean(m.l); if (!pl || !l || G.t < (LOOT.lastBy[f] || 0)) break; LOOT.lastBy[f] = G.t + 8; spawnPickup(+m.x || pl.x, +m.z || pl.z, 0, null, l); break; }
      case 'pickAdd': if (!G.isHost && !PICKUPS.has(m.id)) spawnPickup(m.x, m.z, m.a, m.id, LOOT.clean(m.l)); break;
      case 'buyLand': case 'build': case 'collect': if (G.isHost) { const rp = G.players.get(f); hostPlotRequest(m, f, rp ? rp.name : '?'); } break;
      case 'plot': applyPlotState(m.p); break;
      case 'plots': for (const s of m.ps) applyPlotState(s); break;
      case 'ann': announce(m.a, m.b); break;
      case 'horn': { const rp = G.players.get(f); if (rp) sfx('horn', rp.x, rp.z); break; }
      case 'admin': ADMIN.onAdminMsg(m, conn); break;
      case 'report': if (G.isHost && conn && conn.pid) { if (POLICE.busy.has(conn.pid)) break; POLICE.busy.add(conn.pid); setTimeout(() => POLICE.busy.delete(conn.pid), 1500); POLICE.hostReport(m.a, conn.pid); } break;
      case 'verdict': if (!G.isHost && conn && conn === this.hostConn) POLICE.onVerdict(m); break;
      case 'free': if (m.to === ME.id && f && isAdminId(f)) LAW.release('🔓 관리자님이 무료로 석방해 주셨다'); break; // 인증된 관리자가 보낸 것만
      case 'adm': ADMIN.onNet(Object.assign({}, m, { f }), conn); break;
      case 'kicked': if (!G.isHost && !ADMIN.on && conn === this.hostConn) { this.kicked = true; this.recovering = false; announce(m.ban ? '⛔ 밴당했다' : '👢 추방당했다', '로비로 돌아갑니다'); setTimeout(() => location.replace(cleanUrl()), 1800); } break;
      case 'panic': if (G.isHost) panicAround(m.x, m.z, 35); break;
      case 'adopt': if (G.isHost) { const a = ANIMALS[m.a]; if (a && !a.owner) { a.owner = f; a.state = 'follow'; notifyPlayer(f, { t: 'adopted', a: a.id }); } } break;
      case 'pet': { const a = ANIMALS[m.a]; if (a) FX.emoji('💕', a.x, a.y + 1.2, a.z); break; }
      case 'outfit': { const rp = G.players.get(f); if (rp) setRemoteOutfit(rp, m.o); break; }
      case 'pedAct': if (G.isHost) { const p = PEDS[m.id]; if (p && p.state !== 'dead') { if (m.a === 'dance') { p.state = 'dance'; p.timer = 15; p.dance = m.d; } if (m.a === 'talk') { p.state = 'talk'; p.timer = 4; const rp = G.players.get(f); if (rp) p.yaw = Math.atan2(rp.x - p.x, rp.z - p.z); NPCMEM.talk(p, f); } if (m.a === 'rob') hostRob(p, f); if (m.a === 'flee') { const rp = G.players.get(f); p.state = 'flee'; p.timer = 10; p.fx = rp ? rp.x : p.x; p.fz = rp ? rp.z : p.z; p.dance = -1; } } } break;
    }
  },
};
// 방장만 보낼 수 있는 메시지 (돈·수배·사냥 보상·공지)
const HOST_ONLY = new Set(['trGo', 'trBack', 'income', 'plotFail', 'bounty', 'meat', 'kill', 'robRes', 'wanted', 'grudge', 'pedTip', 'petDead', 'adopted', 'ann']);
const NO_RELAY = new Set(['trPut', 'trAsk', 'pol', 'pedHelp', 'hello', 'peer', 'migrate', 'nameNo', 'pdmg', 'admg', 'buyLand', 'build', 'collect', 'pick', 'jack', 'adopt', 'panic', 'adm', 'admClaim', 'admChal', 'admProof', 'hostTo', 'taxiHail', 'pedAct', 'report', 'verdict']);
// tree regrowth (host)
function hostTrees(dt) {
  if ((G._treeT = (G._treeT || 0) - dt) > 0) return; G._treeT = 5;
  for (const t of TREES) if (!t.alive && t.cutAt && G.t - t.cutAt > 240) { if (nearestPlayerDist(t.x, t.z) < 25) continue; setTreeVisible(t, true); t.hp = 4; t.cutAt = 0; NET.send({ t: 'treeGrow', i: t.idx }); }
}

if (!NET.server()) MAX_PLAYERS = MAX_P2P; // 서버 주소가 없으면 P2P 인원 한도
