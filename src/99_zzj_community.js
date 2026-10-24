// ---- 커뮤니티 창: 게임 안 게시판 (서버에 저장 · 접속이 끊겨도 남음) ----
// 글자는 전부 textContent로만 넣는다 (서버에서 온 글을 HTML로 해석하지 않음 → 스크립트 끼워넣기 불가)
const CB = {
  CATS: [['', '전체'], ['free', '자유'], ['qna', '질문'], ['brag', '자랑'], ['idea', '건의']],
  cat: '', sort: 'new', pg: 0, view: 'list', pid: 0, el: null, busy: false, _ld: 0,
  ERR: { slow: '너무 빨리 쓰고 있다 — 잠시 뒤에 다시', link: '링크(주소)는 올릴 수 없다', dup: '같은 내용을 이미 올렸다', title: '제목을 2자 이상 써 줘', body: '내용을 2자 이상 써 줘', nick: '닉네임은 2~12자 한글·영문·숫자만', namelock: '가입된 닉네임이다 — 그 계정으로 로그인해야 쓸 수 있다', none: '지워졌거나 숨겨진 글이다', self: '내 글에는 좋아요를 누를 수 없다', full: '댓글이 너무 많다', auth: '관리자 확인 실패', time: '기기 시간이 맞지 않는다', big: '글이 너무 길다', bad: '잘못된 요청', net: '서버에 연결할 수 없다' },
  srv() { return typeof NET !== 'undefined' && NET.server ? NET.server() : ''; },
  phoneItem() { return { ic: '', t: '커뮤니티', p: 0, d: this.srv() ? '자유·질문·자랑·건의 게시판' : '서버 연결이 있어야 쓸 수 있다', fn: () => setTimeout(() => this.open(), 30) }; },
  isOpen() { return !!(this.el && this.el.classList.contains('on')); },
  nick() { return (typeof ACCT !== 'undefined' && ACCT.on && ACCT.nick) || (ME && ME.name) || ''; },
  async api(q, body) {
    const s = this.srv(); if (!s) return { err: 'net' };
    try {
      const r = body ? await fetch(s + '/cb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) : await fetch(s + '/cb?' + new URLSearchParams(q).toString());
      const j = await r.json().catch(() => ({ err: 'bad' })); if (r.status === 429) j.err = 'slow'; return j;
    } catch (e) { return { err: 'net' }; }
  },
  errText(e) { return this.ERR[e] || '잠시 뒤에 다시 해 줘'; },
  async adminSig(act, pid, cid) {
    if (typeof ADMIN === 'undefined' || !ADMIN.on || !ADMIN.sk) return null; const ts = Date.now();
    try { return { ts, sig: await ACRYPTO.sign(ADMIN.sk, `cb-admin|${act}|${pid | 0}|${cid | 0}|${ts}`) }; } catch (e) { return null; }
  },
  build() {
    if (this.el) return;
    const st = document.createElement('style'); st.textContent = `
#cbWin{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.45);padding:max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left))}
#cbWin.on{display:flex}
#cbBox{width:min(660px,100%);height:min(760px,100%);display:flex;flex-direction:column;background:var(--panel,rgba(12,14,22,.92));backdrop-filter:blur(10px);border:1px solid var(--line,rgba(255,255,255,.12));border-radius:16px;box-shadow:0 10px 40px rgba(0,0,0,.45);color:var(--txt,#eef1f8);overflow:hidden;font-size:14px}
#cbHead{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line)}
#cbHead b{font-size:17px;flex:1}
#cbWin button{font:inherit;color:inherit;cursor:pointer;border:1px solid var(--line);background:rgba(255,255,255,.06);border-radius:10px;min-height:40px;padding:0 12px}
#cbWin button.on,#cbWin button.pri{background:var(--acc,#ffcc33);color:#1a1405;border-color:transparent;font-weight:800}
#cbWin .x{width:44px;min-width:44px;height:44px;font-size:18px;padding:0}
#cbBar{display:flex;gap:6px;padding:8px 12px;overflow-x:auto;border-bottom:1px solid var(--line);flex-shrink:0}
#cbBar button{white-space:nowrap}
#cbBar .sp{flex:1}
#cbBody{flex:1;overflow:auto;padding:8px 12px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}
.cbItem{display:block;width:100%;text-align:left;padding:10px 12px!important;margin:0 0 6px;border-radius:12px!important;min-height:56px}
.cbItem .tt{font-weight:700;display:flex;gap:6px;align-items:center;overflow:hidden}
.cbItem .tt span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cbItem .pv{color:var(--dim,#9aa3b8);font-size:12.5px;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cbMeta{color:var(--dim);font-size:12px;margin-top:4px}
.cbTag{font-size:11px;padding:1px 7px;border-radius:999px;background:rgba(79,210,255,.16);color:var(--acc2,#4fd2ff);flex-shrink:0;font-weight:700}
.cbHid{opacity:.5}
.cbPost{white-space:pre-wrap;word-break:break-word;line-height:1.6;padding:10px 0 12px;border-bottom:1px solid var(--line)}
.cbCmt{padding:8px 0;border-bottom:1px solid rgba(255,255,255,.06);white-space:pre-wrap;word-break:break-word}
.cbRow{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
#cbWin input,#cbWin textarea,#cbWin select{font:inherit;color:inherit;background:rgba(0,0,0,.35);border:1px solid var(--line);border-radius:10px;padding:9px 10px;width:100%;box-sizing:border-box;min-height:44px}
#cbWin textarea{resize:vertical;min-height:120px}
.cbCnt{color:var(--dim);font-size:12px;text-align:right}
.cbMsg{color:var(--dim);text-align:center;padding:24px 6px}
.cbErr{color:#ff8a8a;font-size:13px;min-height:18px;margin:4px 0}
@media (max-width:520px){#cbWin{padding:max(6px,env(safe-area-inset-top)) 6px max(6px,env(safe-area-inset-bottom))}#cbBox{height:100%;border-radius:14px}#cbBar{flex-wrap:wrap}#cbBar .sp{flex-basis:100%;height:0}}`;
    document.head.appendChild(st);
    const w = document.createElement('div'); w.id = 'cbWin'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', '커뮤니티');
    w.innerHTML = '<div id="cbBox"><div id="cbHead"><button class="x" id="cbBack" aria-label="뒤로">‹</button><b id="cbTitle">커뮤니티</b><button class="pri" id="cbWrite">글쓰기</button><button class="x" id="cbX" aria-label="닫기">✕</button></div><div id="cbBar"></div><div id="cbBody"></div></div>';
    document.body.appendChild(w); this.el = w;
    w.addEventListener('pointerdown', e => { if (e.target === w) this.close(); });
    for (const t of ['touchstart', 'touchmove', 'touchend', 'wheel', 'mousedown', 'contextmenu']) w.addEventListener(t, e => e.stopPropagation(), { passive: true });
    $('#cbX').onclick = () => this.close(); $('#cbBack').onclick = () => this.back(); $('#cbWrite').onclick = () => this.write();
  },
  open() {
    if (!this.srv()) { toast('커뮤니티는 서버에 연결돼 있어야 쓸 수 있다'); return; }
    this.build(); if (UI.menuOpen) UI.closeMenu(); this.el.classList.add('on'); document.body.classList.add('cbOn');
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { }
    try { history.pushState({ cb: 1 }, ''); this._hs = 1; } catch (e) { }
    this.view = 'list'; this.pg = 0; this.list();
  },
  close(fromPop) {
    if (!this.isOpen()) return; this.el.classList.remove('on'); document.body.classList.remove('cbOn');
    if (!fromPop && this._hs) { this._hs = 0; try { history.back(); } catch (e) { } } this._hs = 0;
  },
  back() { if (this.view === 'list') this.close(); else if (this.view === 'write' && this.pid) this.post(this.pid); else this.list(); },
  bar(items) { const b = $('#cbBar'); b.textContent = ''; for (const it of items) { if (it === '|') { const s = document.createElement('div'); s.className = 'sp'; b.appendChild(s); continue; } const x = document.createElement('button'); x.textContent = it[0]; if (it[2]) x.classList.add('on'); x.onclick = it[1]; b.appendChild(x); } b.style.display = items.length ? '' : 'none'; },
  ago(t) { const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? '방금' : s < 3600 ? Math.floor(s / 60) + '분 전' : s < 86400 ? Math.floor(s / 3600) + '시간 전' : s < 86400 * 30 ? Math.floor(s / 86400) + '일 전' : new Date(t).toLocaleDateString('ko-KR'); },
  catName(c) { return (this.CATS.find(x => x[0] === c) || [0, '자유'])[1]; },
  div(cls, txt) { const d = document.createElement('div'); if (cls) d.className = cls; if (txt !== undefined) d.textContent = txt; return d; },
  msg(t) { const b = $('#cbBody'); b.textContent = ''; b.appendChild(this.div('cbMsg', t)); },
  meta(o) { return `${o.nick}${o.ver ? ' (계정)' : ''} · ${this.ago(o.t)}`; },
  async list() {
    this.view = 'list'; this.pid = 0; $('#cbTitle').textContent = '커뮤니티'; $('#cbWrite').style.display = ''; $('#cbBack').style.display = 'none';
    this.bar([...this.CATS.map(([k, n]) => [n, () => { this.cat = k; this.pg = 0; this.list(); }, this.cat === k]), '|', ['최신', () => { this.sort = 'new'; this.pg = 0; this.list(); }, this.sort === 'new'], ['인기', () => { this.sort = 'top'; this.pg = 0; this.list(); }, this.sort === 'top']]);
    this.msg('불러오는 중…'); const ld = ++this._ld;
    const q = { sort: this.sort, pg: this.pg }; if (this.cat) q.cat = this.cat;
    const a = await this.adminSig('list', 0, 0); if (a) Object.assign(q, { adm: 1, ts: a.ts, sig: a.sig });
    const j = await this.api(q); if (ld !== this._ld || this.view !== 'list') return;
    if (j.err) return this.msg(this.errText(j.err));
    const b = $('#cbBody'); b.textContent = '';
    if (!j.posts.length) { b.appendChild(this.div('cbMsg', this.pg ? '더 없다' : '아직 글이 없다 — 첫 글을 써 보자')); }
    for (const p of j.posts) {
      const it = document.createElement('button'); it.className = 'cbItem' + (p.hid ? ' cbHid' : '');
      const tt = this.div('tt'); const tg = document.createElement('span'); tg.className = 'cbTag'; tg.textContent = this.catName(p.cat); const ti = document.createElement('span'); ti.textContent = (p.hid ? '[숨김] ' : '') + p.title; tt.append(tg, ti);
      it.append(tt, this.div('pv', p.body), this.div('cbMeta', `${this.meta(p)} · 좋아요 ${p.likes} · 댓글 ${p.cc}`));
      it.onclick = () => this.post(p.id); b.appendChild(it);
    }
    const pages = Math.ceil((j.n || 0) / 20);
    if (pages > 1) { const r = this.div('cbRow'); r.style.justifyContent = 'center'; const mk = (t, f, dis) => { const x = document.createElement('button'); x.textContent = t; x.disabled = dis; x.onclick = f; r.appendChild(x); }; mk('이전', () => { this.pg--; this.list(); }, this.pg <= 0); r.appendChild(this.div('cbMeta', `${this.pg + 1} / ${pages}`)); mk('다음', () => { this.pg++; this.list(); }, this.pg >= pages - 1); b.appendChild(r); }
  },
  async post(id) {
    this.view = 'post'; this.pid = id; $('#cbWrite').style.display = 'none'; $('#cbBack').style.display = ''; this.bar([]);
    this.msg('불러오는 중…'); const ld = ++this._ld;
    const q = { id }; const a = await this.adminSig('list', 0, 0); if (a) Object.assign(q, { adm: 1, ts: a.ts, sig: a.sig });
    const j = await this.api(q); if (ld !== this._ld || this.view !== 'post') return;
    if (j.err) return this.msg(this.errText(j.err));
    const p = j.post, b = $('#cbBody'); b.textContent = ''; $('#cbTitle').textContent = this.catName(p.cat);
    const h = this.div('', ''); h.style.cssText = 'font-size:17px;font-weight:800;margin-top:6px;word-break:break-word'; h.textContent = (p.hid ? '[숨김] ' : '') + p.title;
    b.append(h, this.div('cbMeta', this.meta(p)), this.div('cbPost', p.body));
    const r = this.div('cbRow');
    const btn = (t, f, cls) => { const x = document.createElement('button'); x.textContent = t; if (cls) x.className = cls; x.onclick = f; r.appendChild(x); return x; };
    btn(`좋아요 ${p.likes}`, async () => { const k = await this.api(null, { op: 'like', pid: id }); if (k.err) toast(this.errText(k.err)); else this.post(id); }, j.liked ? 'on' : '');
    if (!p.mine) btn('신고', async () => { const k = await this.api(null, { op: 'report', pid: id }); toast(k.err ? this.errText(k.err) : k.already ? '이미 신고했다' : '신고했다 — 여러 명이 신고하면 자동으로 숨겨진다'); });
    if (typeof ADMIN !== 'undefined' && ADMIN.on) { btn(p.hid ? '보이기' : '숨기기', () => this.admin(p.hid ? 'show' : 'hide', id, 0)); btn('삭제', () => this.admin('del', id, 0)); }
    b.appendChild(r);
    b.appendChild(this.div('cbMeta', `댓글 ${j.cmts.length}`));
    for (const c of j.cmts) {
      const d = this.div('cbCmt' + (c.hid ? ' cbHid' : '')); d.appendChild(this.div('cbMeta', this.meta(c))); d.appendChild(this.div('', (c.hid ? '[숨김] ' : '') + c.body));
      const cr = this.div('cbRow'); cr.style.margin = '4px 0 0';
      const sb = (t, f) => { const x = document.createElement('button'); x.textContent = t; x.style.minHeight = '34px'; x.style.fontSize = '12px'; x.onclick = f; cr.appendChild(x); };
      if (!c.mine) sb('신고', async () => { const k = await this.api(null, { op: 'report', pid: id, cid: c.id }); toast(k.err ? this.errText(k.err) : '신고했다'); });
      if (typeof ADMIN !== 'undefined' && ADMIN.on) { sb(c.hid ? '보이기' : '숨기기', () => this.admin(c.hid ? 'show' : 'hide', id, c.id)); sb('삭제', () => this.admin('del', id, c.id)); }
      if (cr.children.length) d.appendChild(cr); b.appendChild(d);
    }
    // 댓글 쓰기
    const f = this.div(''); f.style.margin = '10px 0 4px';
    const ta = document.createElement('textarea'); ta.maxLength = 200; ta.placeholder = '댓글 (200자까지)'; ta.style.minHeight = '64px';
    const cnt = this.div('cbCnt', '0 / 200'), er = this.div('cbErr'); ta.oninput = () => { cnt.textContent = `${[...ta.value].length} / 200`; };
    const go = document.createElement('button'); go.className = 'pri'; go.textContent = '댓글 달기'; go.style.width = '100%';
    go.onclick = async () => { if (this.busy) return; const v = ta.value.trim(); if (!v) { er.textContent = '내용을 써 줘'; return; } this.busy = true; go.disabled = true; const k = await this.api(null, { op: 'cmt', pid: id, nick: this.nick(), tok: (typeof ACCT !== 'undefined' && ACCT.on && ACCT.tok) || '', body: v }); this.busy = false; go.disabled = false; if (k.err) er.textContent = this.errText(k.err); else this.post(id); };
    f.append(ta, cnt, er, go); b.appendChild(f);
  },
  async admin(act, pid, cid) {
    const a = await this.adminSig(act, pid, cid); if (!a) { toast('관리자 모드에서만 할 수 있다'); return; }
    const k = await this.api(null, Object.assign({ op: 'admin', act, pid, cid }, a)); if (k.err) { toast(this.errText(k.err)); return; }
    toast(act === 'del' ? '삭제했다' : act === 'hide' ? '숨겼다' : '다시 보이게 했다'); if (act === 'del' && !cid) this.list(); else this.post(pid);
  },
  write() {
    this.view = 'write'; this.pid = 0; $('#cbTitle').textContent = '글쓰기'; $('#cbWrite').style.display = 'none'; $('#cbBack').style.display = ''; this.bar([]);
    const b = $('#cbBody'); b.textContent = '';
    const sel = document.createElement('select'); for (const [k, n] of this.CATS.slice(1)) { const o = document.createElement('option'); o.value = k; o.textContent = n; sel.appendChild(o); } sel.value = this.cat || 'free';
    const ti = document.createElement('input'); ti.maxLength = 40; ti.placeholder = '제목 (2~40자)';
    const ta = document.createElement('textarea'); ta.maxLength = 500; ta.placeholder = '내용 (500자까지) · 링크는 올릴 수 없다';
    const cnt = this.div('cbCnt', '0 / 500'), er = this.div('cbErr'); ta.oninput = () => { cnt.textContent = `${[...ta.value].length} / 500`; };
    const who = this.div('cbMeta', `글쓴이: ${this.nick() || '이름 없음'}${typeof ACCT !== 'undefined' && ACCT.on ? ' (계정)' : ''} · 욕설은 가려지고, 신고가 쌓이면 숨겨진다`);
    const go = document.createElement('button'); go.className = 'pri'; go.textContent = '올리기'; go.style.width = '100%';
    go.onclick = async () => {
      if (this.busy) return; const t = ti.value.trim(), v = ta.value.trim();
      if ([...t].length < 2) { er.textContent = this.errText('title'); return; } if ([...v].length < 2) { er.textContent = this.errText('body'); return; }
      this.busy = true; go.disabled = true;
      const k = await this.api(null, { op: 'post', cat: sel.value, title: t, body: v, nick: this.nick(), tok: (typeof ACCT !== 'undefined' && ACCT.on && ACCT.tok) || '' });
      this.busy = false; go.disabled = false; if (k.err) { er.textContent = this.errText(k.err); return; }
      toast('글을 올렸다'); this.cat = ''; this.sort = 'new'; this.post(k.id);
    };
    const gap = () => { const d = this.div(''); d.style.height = '8px'; return d; };
    b.append(sel, gap(), ti, gap(), ta, cnt, er, who, gap(), go);
    setTimeout(() => { try { ti.focus(); } catch (e) { } }, 50);
  },
};
{
  // 게임 키·마우스 막기: 커뮤니티 창이 열려 있으면 다른 창이 열린 것처럼 취급
  const _w = winOpen; winOpen = function () { return _w() || CB.isOpen(); };
  addEventListener('popstate', () => { if (CB.isOpen()) CB.close(true); });
  addEventListener('keydown', e => { if (!CB.isOpen()) return; if (e.key === 'Escape') { e.preventDefault(); CB.back(); } e.stopImmediatePropagation(); }, true); // 창이 열려 있으면 게임 키는 전부 무시 (Esc = 뒤로)
  addEventListener('keyup', e => { if (CB.isOpen()) e.stopImmediatePropagation(); }, true);
  const st = document.createElement('style'); st.textContent = 'body.cbOn #topStack,body.cbOn #midTop,body.cbOn #touch{visibility:hidden}'; document.head.appendChild(st);
}
if (typeof window !== 'undefined' && window.__SBC) window.__SBC.CB = CB;
