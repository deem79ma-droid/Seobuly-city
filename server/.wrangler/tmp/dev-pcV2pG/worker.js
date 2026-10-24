var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker.js
var MAX_PLAYERS = 20;
var PUB_RE = /^PUB\d{2}$/;
var ORIGINS = ["https://seobuly-city.pages.dev"];
var PREVIEW_RE = /^https:\/\/[0-9a-f]{8}\.seobuly-city\.pages\.dev$/;
var okOrigin = /* @__PURE__ */ __name((o, env) => !o || ORIGINS.includes(o) || PREVIEW_RE.test(o) || String(env.EXTRA_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean).includes(o) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o), "okOrigin");
var BASE_H = { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'", "X-Frame-Options": "DENY" };
var corsH = /* @__PURE__ */ __name((o) => Object.assign({}, BASE_H, o ? { "Access-Control-Allow-Origin": o, "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600", "Vary": "Origin" } : {}), "corsH");
var json = /* @__PURE__ */ __name((o, s = 200, origin) => new Response(JSON.stringify(o), { status: s, headers: corsH(origin) }), "json");
var NICK_RE = /^[0-9A-Za-z가-힣_]{2,12}$/;
var acctKey = /* @__PURE__ */ __name((n) => {
  if (typeof n !== "string") return null;
  n = n.normalize("NFC").trim();
  return NICK_RE.test(n) ? n.toLowerCase() : null;
}, "acctKey");
var hex = /* @__PURE__ */ __name((b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""), "hex");
var rndHex = /* @__PURE__ */ __name((n) => hex(crypto.getRandomValues(new Uint8Array(n))), "rndHex");
var sha = /* @__PURE__ */ __name(async (s) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), "sha");
var safeEq = /* @__PURE__ */ __name((a, b) => {
  a = String(a);
  b = String(b);
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}, "safeEq");
var TOK_DAYS = 60;
var CARD_LIMIT = 1e6;
function cleanSave(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  let s;
  try {
    s = JSON.stringify(d);
  } catch (e) {
    return null;
  }
  if (s.length > 1e5) return null;
  d = JSON.parse(s);
  d.money = Math.max(0, Math.min(1e11, Math.floor(+d.money || 0)));
  d.card = Math.max(0, Math.min(CARD_LIMIT, Math.floor(+d.card || 0)));
  const B = d.w1 && typeof d.w1 === "object" && d.w1.bank && typeof d.w1.bank === "object" ? d.w1.bank : null;
  if (B) {
    if (!Array.isArray(B.dep)) B.dep = [];
    B.dep = B.dep.slice(0, 3).filter((x) => x && typeof x === "object");
    let room = 5e6;
    for (const x of B.dep) {
      x.amt = Math.max(0, Math.min(room, Math.floor(+x.amt || 0)));
      room -= x.amt;
    }
    if (B.loan && typeof B.loan === "object") {
      B.loan.p = Math.max(0, Math.min(1e6, Math.floor(+B.loan.p || 0)));
      B.loan.i = Math.max(0, Math.min(2e5, Math.floor(+B.loan.i || 0)));
    } else B.loan = null;
  }
  return d;
}
__name(cleanSave, "cleanSave");
var depSum = /* @__PURE__ */ __name((d) => {
  const b = d && d.w1 && d.w1.bank;
  if (!b || !Array.isArray(b.dep)) return 0;
  let s = 0;
  for (const x of b.dep.slice(0, 3)) s += Math.max(0, Math.floor(+(x && x.amt) || 0));
  return s;
}, "depSum");
var loanOwed = /* @__PURE__ */ __name((d) => {
  const l = d && d.w1 && d.w1.bank && d.w1.bank.loan;
  return l && typeof l === "object" ? Math.max(0, Math.floor(+l.p || 0)) + Math.max(0, Math.floor(+l.i || 0)) : 0;
}, "loanOwed");
var wealth = /* @__PURE__ */ __name((d) => d ? (d.money | 0) + (d.card | 0) + depSum(d) - loanOwed(d) - Math.max(0, Math.min(1e9, Math.floor(+d.debt || 0))) : 0, "wealth");
var acctStub = /* @__PURE__ */ __name((env, key) => env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName("acct:" + key)), "acctStub");
var acctCall = /* @__PURE__ */ __name((env, key, o) => acctStub(env, key).fetch(new Request("https://acct/acct", { method: "POST", body: JSON.stringify(o) })), "acctCall");
async function limited(env, req, k, max, winSec) {
  const ip = req.headers.get("CF-Connecting-IP") || "local";
  try {
    const r = await env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName("ip:" + ip)).fetch(new Request(`https://ip/hit?k=${k}&max=${max}&win=${winSec}`));
    return r.status === 429;
  } catch (e) {
    return false;
  }
}
__name(limited, "limited");
var wsRefuse = /* @__PURE__ */ __name((sys, code) => {
  const p = new WebSocketPair();
  p[1].accept();
  p[1].send(JSON.stringify({ sys }));
  p[1].close(code, sys);
  return new Response(null, { status: 101, webSocket: p[0] });
}, "wsRefuse");
var worker_default = {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get("Origin") || "";
    if (!okOrigin(origin, env)) return json({ error: "origin" }, 403);
    const O = origin || null;
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsH(O) });
    if (url.pathname === "/ws") {
      const room = (url.searchParams.get("room") || "").toUpperCase();
      const id = url.searchParams.get("id") || "";
      if (!/^[A-Z0-9]{3,10}$/.test(room)) return json({ error: "bad room" }, 400, O);
      if (!/^[A-Za-z0-9_-]{2,40}$/.test(id)) return json({ error: "bad id" }, 400, O);
      if (req.headers.get("Upgrade") !== "websocket") return json({ error: "expected websocket" }, 426, O);
      if (await limited(env, req, "ws", 20, 60)) return wsRefuse("slow", 4029);
      const key = acctKey(url.searchParams.get("n") || "");
      if (key) {
        let j = {};
        try {
          j = await (await acctCall(env, key, { op: "check", tok: url.searchParams.get("tok") || "" })).json();
        } catch (e) {
        }
        if (j.err === "tok") return wsRefuse("namelock", 4003);
      }
      return env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName("room:" + room)).fetch(req);
    }
    if (url.pathname === "/acct" && req.method === "POST") {
      if (Number(req.headers.get("content-length") || 0) > 12e4) return json({ err: "big" }, 413, O);
      const txt = await req.text();
      if (txt.length > 12e4) return json({ err: "big" }, 413, O);
      let b;
      try {
        b = JSON.parse(txt);
      } catch (e) {
        return json({ err: "bad" }, 400, O);
      }
      if (!b || typeof b !== "object" || typeof b.op !== "string") return json({ err: "bad" }, 400, O);
      if (await limited(env, req, "acct", 40, 60)) return json({ err: "slow" }, 429, O);
      if (b.op === "reg" && await limited(env, req, "reg", 5, 3600)) return json({ err: "slow" }, 429, O);
      const key = acctKey(b.nick);
      if (!key) return json({ err: "nick" }, 200, O);
      b.nick = b.nick.normalize("NFC").trim();
      const r = await acctCall(env, key, b);
      return new Response(await r.text(), { status: r.status, headers: corsH(O) });
    }
    if (url.pathname === "/rank" && req.method === "GET") {
      const r = await env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName("__rank__")).fetch(new Request("https://rank/rank"));
      return new Response(await r.text(), { status: r.status, headers: corsH(O) });
    }
    if (url.pathname === "/rooms" && req.method === "GET") {
      const r = await env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName("__lobby__")).fetch(new Request("https://lobby/rooms"));
      return new Response(await r.text(), { status: r.status, headers: corsH(O) });
    }
    if (url.pathname === "/cb" && (req.method === "GET" || req.method === "POST")) return communityFront(req, env, url, O);
    return json({ ok: true, name: "\uC11C\uBD88\uB9AC \uC2DC\uD2F0 \uC11C\uBC84" }, 200, O);
  }
};
var CB_CATS = ["free", "qna", "brag", "idea"];
var CB_BAD = ["\uC528\uBC1C", "\uC2DC\uBC1C", "\uC528\uBC14", "\uC2DC\uBC14\u3139", "\u3145\u3142", "\u3146\u3142", "\uBCD1\uC2E0", "\u3142\u3145", "\uBE05\uC2E0", "\uC886", "\uC874\uB098", "\uC878\uB77C", "\u3148\u3134", "\uAC1C\uC0C8", "\uAC1C\uC0C9", "\uC9C0\uB784", "\u3148\u3139", "\uBBF8\uCE5C\uB188", "\uBBF8\uCE5C\uB144", "\uB2E5\uCCD0", "\uAEBC\uC838", "\uC5E0\uCC3D", "\uB290\uAE08", "\uB2C8\uC560\uBBF8", "\uB2C8\uBBF8", "\uC560\uBBF8", "\uC560\uBE44", "\uCC3D\uB140", "\uAC78\uB808", "fuck", "shit", "bitch"];
var cbClean = /* @__PURE__ */ __name((v, max) => {
  if (typeof v !== "string") return "";
  v = v.normalize("NFC").replace(/[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/(.)\1{9,}/gu, "$1$1$1$1$1").trim();
  return [...v].slice(0, max).join("");
}, "cbClean");
var cbMask = /* @__PURE__ */ __name((v) => {
  let o = v;
  for (const w of CB_BAD) {
    const re = new RegExp(w.split("").map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s.\xB7_\\-0-9]*"), "gi");
    o = o.replace(re, (m) => "\u25CB".repeat(Math.min(4, [...m].length)));
  }
  return o;
}, "cbMask");
var cbLink = /* @__PURE__ */ __name((v) => /(https?:\/\/|www\.|\.(com|net|kr|io|gg|xyz|ly|me)\b|discord\.gg|open\.kakao|t\.me\/)/i.test(v), "cbLink");
async function cbVerify(env, msg, sig) {
  const pub = String(env.ADMIN_PUB || "");
  if (!/^[0-9a-f]{64}$/.test(pub) || !/^[0-9a-f]{128}$/.test(String(sig || ""))) return false;
  const un = /* @__PURE__ */ __name((h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16))), "un");
  for (const alg of [{ name: "Ed25519" }, { name: "NODE-ED25519", namedCurve: "NODE-ED25519" }]) {
    try {
      const k = await crypto.subtle.importKey("raw", un(pub), alg, false, ["verify"]);
      return await crypto.subtle.verify(alg, k, un(sig), new TextEncoder().encode(msg));
    } catch (e) {
    }
  }
  return false;
}
__name(cbVerify, "cbVerify");
async function communityFront(req, env, url, O) {
  const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName("__community__"));
  const ip = req.headers.get("CF-Connecting-IP") || "local";
  const who = (await sha("cb:" + ip)).slice(0, 24);
  if (req.method === "GET") {
    if (await limited(env, req, "cbr", 90, 60)) return json({ err: "slow" }, 429, O);
    const sp = new URLSearchParams(url.searchParams);
    if (sp.get("adm") === "1") {
      const ts = +sp.get("ts") || 0;
      if (Math.abs(Date.now() - ts) > 3e5 || !await cbVerify(env, `cb-admin|list|0|0|${ts}`, sp.get("sig"))) sp.delete("adm");
    }
    sp.delete("sig");
    sp.delete("ts");
    const r2 = await stub.fetch(new Request("https://cb/cb/get?" + sp.toString(), { headers: { "x-who": who } }));
    return new Response(await r2.text(), { status: r2.status, headers: corsH(O) });
  }
  if (Number(req.headers.get("content-length") || 0) > 8e3) return json({ err: "big" }, 413, O);
  const txt = await req.text();
  if (txt.length > 8e3) return json({ err: "big" }, 413, O);
  let b;
  try {
    b = JSON.parse(txt);
  } catch (e) {
    return json({ err: "bad" }, 400, O);
  }
  if (!b || typeof b !== "object" || typeof b.op !== "string") return json({ err: "bad" }, 400, O);
  const lim = { post: ["cbp", 3, 600], cmt: ["cbc", 6, 60], like: ["cbl", 20, 60], report: ["cbl", 20, 60], admin: ["cba", 60, 60] }[b.op];
  if (!lim) return json({ err: "bad" }, 400, O);
  if (await limited(env, req, lim[0], lim[1], lim[2])) return json({ err: "slow" }, 429, O);
  if (b.op === "post" || b.op === "cmt") {
    const nick = typeof b.nick === "string" ? b.nick.normalize("NFC").trim() : "";
    if (!NICK_RE.test(nick)) return json({ err: "nick" }, 200, O);
    const key = acctKey(nick);
    let j = {};
    try {
      j = await (await acctCall(env, key, { op: "check", tok: typeof b.tok === "string" ? b.tok : "" })).json();
    } catch (e) {
    }
    if (j.err === "tok") return json({ err: "namelock" }, 200, O);
    b.nick = nick;
    b.ver = j.ok ? 1 : 0;
  }
  if (b.op === "admin") {
    const ts = +b.ts || 0;
    if (Math.abs(Date.now() - ts) > 3e5) return json({ err: "time" }, 200, O);
    const msg = `cb-admin|${b.act}|${b.pid | 0}|${b.cid | 0}|${ts}`;
    if (!await cbVerify(env, msg, b.sig)) return json({ err: "auth" }, 403, O);
    b.okAdmin = 1;
  }
  delete b.tok;
  delete b.sig;
  const r = await stub.fetch(new Request("https://cb/cb/do", { method: "POST", body: JSON.stringify(b), headers: { "x-who": who } }));
  return new Response(await r.text(), { status: r.status, headers: corsH(O) });
}
__name(communityFront, "communityFront");
var GameRoom = class {
  static {
    __name(this, "GameRoom");
  }
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.host = null;
    this.room = null;
    this.rl = /* @__PURE__ */ new Map();
    this.hits = {};
    this.xl = /* @__PURE__ */ new Map();
    this.tk = /* @__PURE__ */ new Map();
    ctx.blockConcurrencyWhile(async () => {
      this.host = await ctx.storage.get("host") || null;
      this.room = await ctx.storage.get("room") || null;
    });
  }
  // 지금 접속 중인 플레이어: id → WebSocket (잠들었다 깨어나도 attachment로 복구)
  peers(except) {
    const m = /* @__PURE__ */ new Map();
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      let a = null;
      try {
        a = ws.deserializeAttachment();
      } catch (e) {
      }
      if (a && a.id) m.set(a.id, ws);
    }
    return m;
  }
  send(ws, o) {
    try {
      ws.send(typeof o === "string" ? o : JSON.stringify(o));
    } catch (e) {
    }
  }
  cbInit() {
    if (this._cb) return;
    this._cb = 1;
    const q = this.ctx.storage.sql;
    q.exec(`CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY AUTOINCREMENT, cat TEXT, nick TEXT, ver INTEGER, title TEXT, body TEXT, t INTEGER, likes INTEGER DEFAULT 0, cc INTEGER DEFAULT 0, hid INTEGER DEFAULT 0, rep INTEGER DEFAULT 0, who TEXT)`);
    q.exec(`CREATE TABLE IF NOT EXISTS cmts (id INTEGER PRIMARY KEY AUTOINCREMENT, pid INTEGER, nick TEXT, ver INTEGER, body TEXT, t INTEGER, hid INTEGER DEFAULT 0, rep INTEGER DEFAULT 0, who TEXT)`);
    q.exec(`CREATE TABLE IF NOT EXISTS acts (k TEXT PRIMARY KEY, t INTEGER)`);
    q.exec(`CREATE INDEX IF NOT EXISTS cm_pid ON cmts(pid)`);
  }
  async cb(url, req) {
    this.cbInit();
    const q = this.ctx.storage.sql, who = req.headers.get("x-who") || "x", now = Date.now();
    const rows = /* @__PURE__ */ __name((sql, ...a) => q.exec(sql, ...a).toArray(), "rows");
    const pubP = /* @__PURE__ */ __name((p) => ({ id: p.id, cat: p.cat, nick: p.nick, ver: p.ver, title: p.title, body: p.body, t: p.t, likes: p.likes, cc: p.cc, hid: p.hid, mine: p.who === who ? 1 : 0 }), "pubP");
    if (url.pathname === "/cb/get") {
      const sp = url.searchParams, adm = sp.get("adm") === "1";
      if (sp.get("id")) {
        const id = +sp.get("id") | 0;
        const p = rows("SELECT * FROM posts WHERE id = ?", id)[0];
        if (!p || p.hid && !adm) return json({ err: "none" });
        const c = rows("SELECT * FROM cmts WHERE pid = ? ORDER BY id ASC LIMIT 200", id).filter((c2) => adm || !c2.hid).map((c2) => ({ id: c2.id, nick: c2.nick, ver: c2.ver, body: c2.body, t: c2.t, hid: c2.hid, mine: c2.who === who ? 1 : 0 }));
        const liked = rows("SELECT k FROM acts WHERE k = ?", `l:${id}:${who}`).length > 0;
        return json({ post: pubP(p), cmts: c, liked });
      }
      const cat = CB_CATS.includes(sp.get("cat")) ? sp.get("cat") : null, sort = sp.get("sort") === "top" ? "top" : "new", pg = Math.max(0, Math.min(50, +sp.get("pg") | 0));
      const where = (adm ? "1=1" : "hid = 0") + (cat ? " AND cat = ?" : "");
      const order = sort === "top" ? "likes DESC, cc DESC, id DESC" : "id DESC";
      const args = cat ? [cat] : [];
      const L = rows(`SELECT * FROM posts WHERE ${where} ${sort === "top" ? "AND t > " + (now - 30 * 864e5) : ""} ORDER BY ${order} LIMIT 20 OFFSET ${pg * 20}`, ...args);
      const n = rows(`SELECT COUNT(*) AS n FROM posts WHERE ${where}`, ...args)[0].n;
      return json({ posts: L.map((p) => Object.assign(pubP(p), { body: [...p.body].slice(0, 80).join("") })), n, pg });
    }
    let b = {};
    try {
      b = await req.json();
    } catch (e) {
    }
    if (b.op === "post") {
      const cat = CB_CATS.includes(b.cat) ? b.cat : "free", title = cbClean(b.title, 40), body = cbClean(b.body, 500);
      if ([...title].length < 2) return json({ err: "title" });
      if ([...body].length < 2) return json({ err: "body" });
      if (cbLink(title) || cbLink(body)) return json({ err: "link" });
      const dup = rows("SELECT id FROM posts WHERE who = ? AND (body = ? OR title = ?) AND t > ?", who, body, title, now - 36e5);
      if (dup.length) return json({ err: "dup" });
      q.exec("INSERT INTO posts (cat, nick, ver, title, body, t, who) VALUES (?, ?, ?, ?, ?, ?, ?)", cat, b.nick, b.ver ? 1 : 0, cbMask(title), cbMask(body), now, who);
      const id = rows("SELECT last_insert_rowid() AS id")[0].id;
      const cnt = rows("SELECT COUNT(*) AS n FROM posts")[0].n;
      if (cnt > 3e3) {
        const old = rows("SELECT id FROM posts ORDER BY id ASC LIMIT ?", cnt - 3e3).map((r) => r.id);
        for (const o of old) {
          q.exec("DELETE FROM cmts WHERE pid = ?", o);
          q.exec("DELETE FROM posts WHERE id = ?", o);
        }
      }
      return json({ ok: 1, id });
    }
    if (b.op === "cmt") {
      const pid = +b.pid | 0, body = cbClean(b.body, 200);
      const p = rows("SELECT id, hid FROM posts WHERE id = ?", pid)[0];
      if (!p || p.hid) return json({ err: "none" });
      if ([...body].length < 1) return json({ err: "body" });
      if (cbLink(body)) return json({ err: "link" });
      if (rows("SELECT COUNT(*) AS n FROM cmts WHERE pid = ?", pid)[0].n >= 200) return json({ err: "full" });
      if (rows("SELECT id FROM cmts WHERE who = ? AND body = ? AND t > ?", who, body, now - 6e5).length) return json({ err: "dup" });
      q.exec("INSERT INTO cmts (pid, nick, ver, body, t, who) VALUES (?, ?, ?, ?, ?, ?)", pid, b.nick, b.ver ? 1 : 0, cbMask(body), now, who);
      q.exec("UPDATE posts SET cc = cc + 1 WHERE id = ?", pid);
      return json({ ok: 1 });
    }
    if (b.op === "like") {
      const pid = +b.pid | 0, k = `l:${pid}:${who}`;
      const p = rows("SELECT id, who FROM posts WHERE id = ? AND hid = 0", pid)[0];
      if (!p) return json({ err: "none" });
      if (p.who === who) return json({ err: "self" });
      if (rows("SELECT k FROM acts WHERE k = ?", k).length) {
        q.exec("DELETE FROM acts WHERE k = ?", k);
        q.exec("UPDATE posts SET likes = MAX(0, likes - 1) WHERE id = ?", pid);
        return json({ ok: 1, liked: false });
      }
      q.exec("INSERT INTO acts (k, t) VALUES (?, ?)", k, now);
      q.exec("UPDATE posts SET likes = likes + 1 WHERE id = ?", pid);
      return json({ ok: 1, liked: true });
    }
    if (b.op === "report") {
      const pid = +b.pid | 0, cid = +b.cid | 0, tb = cid ? "cmts" : "posts", id = cid || pid, k = `r:${tb}:${id}:${who}`;
      if (!rows(`SELECT id FROM ${tb} WHERE id = ?`, id).length) return json({ err: "none" });
      if (rows("SELECT k FROM acts WHERE k = ?", k).length) return json({ ok: 1, already: 1 });
      q.exec("INSERT INTO acts (k, t) VALUES (?, ?)", k, now);
      q.exec(`UPDATE ${tb} SET rep = rep + 1, hid = CASE WHEN rep + 1 >= 5 THEN 1 ELSE hid END WHERE id = ?`, id);
      return json({ ok: 1 });
    }
    if (b.op === "admin" && b.okAdmin) {
      const pid = +b.pid | 0, cid = +b.cid | 0, tb = cid ? "cmts" : "posts", id = cid || pid;
      if (b.act === "hide" || b.act === "show") q.exec(`UPDATE ${tb} SET hid = ?, rep = 0 WHERE id = ?`, b.act === "hide" ? 1 : 0, id);
      else if (b.act === "del") {
        if (cid) {
          const c = rows("SELECT pid FROM cmts WHERE id = ?", cid)[0];
          q.exec("DELETE FROM cmts WHERE id = ?", cid);
          if (c) q.exec("UPDATE posts SET cc = MAX(0, cc - 1) WHERE id = ?", c.pid);
        } else {
          q.exec("DELETE FROM cmts WHERE pid = ?", pid);
          q.exec("DELETE FROM posts WHERE id = ?", pid);
        }
      } else return json({ err: "bad" });
      return json({ ok: 1 });
    }
    return json({ err: "bad" }, 400);
  }
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/cb/")) return this.cb(url, req);
    if (url.pathname === "/hit") {
      const k = url.searchParams.get("k") || "x", max = +url.searchParams.get("max") || 30, win = (+url.searchParams.get("win") || 60) * 1e3, now = Date.now();
      const a = (this.hits[k] || []).filter((t) => now - t < win);
      this.hits[k] = a;
      if (a.length >= max) return json({ ok: 0 }, 429);
      a.push(now);
      return json({ ok: 1 });
    }
    if (url.pathname === "/set") {
      const c = await this.ctx.storage.get("counts") || {};
      const r = url.searchParams.get("room");
      const n = +url.searchParams.get("n") || 0;
      if (r) {
        if (n > 0) c[r] = n;
        else delete c[r];
        await this.ctx.storage.put("counts", c);
      }
      return json({ ok: true });
    }
    if (url.pathname === "/rooms") {
      const c = await this.ctx.storage.get("counts") || {};
      const o = {};
      for (const k in c) if (PUB_RE.test(k)) o[k] = c[k];
      return json(o);
    }
    if (url.pathname === "/rankset") {
      let b = {};
      try {
        b = await req.json();
      } catch (e) {
      }
      if (b && b.k) {
        const B = await this.ctx.storage.get("board") || {};
        B[b.k] = { n: String(b.n || "").replace(/[<>&"'`]/g, "").slice(0, 12), m: Math.max(0, Math.min(1e11, Math.floor(+b.m || 0))), a: Math.max(0, Math.min(500, Math.floor(+b.a || 0))), t: Date.now() };
        const ks = Object.keys(B);
        if (ks.length > 500) ks.sort((x, y) => B[x].m - B[y].m).slice(0, ks.length - 500).forEach((k) => delete B[k]);
        await this.ctx.storage.put("board", B);
      }
      return json({ ok: 1 });
    }
    if (url.pathname === "/rank") {
      const L = Object.values(await this.ctx.storage.get("board") || {});
      const top = /* @__PURE__ */ __name((f) => L.slice().sort((x, y) => y[f] - x[f] || y.t - x.t).slice(0, 30).map((e) => [e.n, e[f]]), "top");
      return json({ money: top("m"), ach: top("a"), n: L.length });
    }
    if (url.pathname === "/acct") {
      let b = {};
      try {
        b = await req.json();
      } catch (e) {
      }
      return this.acct(b || {});
    }
    const id = (url.searchParams.get("id") || "").slice(0, 40);
    const room = (url.searchParams.get("room") || "").toUpperCase();
    const sk = (url.searchParams.get("sk") || "").slice(0, 64);
    if (!id) return json({ error: "no id" }, 400);
    if (room && room !== this.room) {
      this.room = room;
      await this.ctx.storage.put("room", room);
    }
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    this.ctx.acceptWebSocket(server);
    const peers = this.peers(server);
    const old = peers.get(id);
    if (old) {
      let oa = null;
      try {
        oa = old.deserializeAttachment();
      } catch (e) {
      }
      if (oa && oa.sk && !safeEq(oa.sk, sk)) {
        this.send(server, { sys: "iddup" });
        try {
          server.close(4009, "iddup");
        } catch (e) {
        }
        return new Response(null, { status: 101, webSocket: client });
      }
      try {
        old.serializeAttachment(null);
        old.close(4e3, "replaced");
      } catch (e) {
      }
      peers.delete(id);
    }
    if (peers.size >= MAX_PLAYERS) {
      this.send(server, { sys: "full" });
      try {
        server.close(4001, "full");
      } catch (e) {
      }
      return new Response(null, { status: 101, webSocket: client });
    }
    server.serializeAttachment({ id, t: Date.now(), sk });
    if (!this.host || !peers.has(this.host)) {
      this.host = id;
      await this.ctx.storage.put("host", id);
    }
    const save = await this.ctx.storage.get("save") || null;
    this.send(server, { sys: "init", you: id, host: this.host, peers: [...peers.keys()], save });
    if (this.host !== id) {
      const h = peers.get(this.host);
      if (h) this.send(h, { sys: "join", id });
    }
    this.report(peers.size + 1);
    return new Response(null, { status: 101, webSocket: client });
  }
  async acct(b) {
    const S = this.ctx.storage, now = Date.now(), a = await S.get("acct"), op = b.op;
    const goodK = /* @__PURE__ */ __name((k) => typeof k === "string" && /^[0-9a-f]{64}$/.test(k), "goodK");
    const newTok = /* @__PURE__ */ __name(async () => {
      const t = rndHex(24);
      const L = (await S.get("toks") || []).filter((x) => now - x.ts < TOK_DAYS * 864e5).slice(-4);
      L.push({ t, ts: now });
      await S.put("toks", L);
      return t;
    }, "newTok");
    if (op === "exists") return json({ exists: !!a });
    if (op === "reg") {
      if (a) return json({ err: "taken" });
      if (!goodK(b.k)) return json({ err: "bad" });
      const salt = rndHex(16);
      await S.put("acct", { nick: b.nick, salt, h: await sha(salt + b.k), ct: now });
      const data = cleanSave(b.data);
      if (data) {
        data.money = Math.min(data.money, 5e6);
        await S.put("data", data);
      }
      return json({ ok: 1, tok: await newTok(), nick: b.nick, data: data || null });
    }
    if (!a) return json({ err: "noacct" });
    if (op === "login" || op === "pw") {
      const f = await S.get("fails") || { n: 0, until: 0 };
      if (f.until > now) return json({ err: "locked", wait: Math.ceil((f.until - now) / 6e4) });
      if (!goodK(b.k) || !safeEq(await sha(a.salt + b.k), a.h)) {
        f.n++;
        if (f.n >= 8) {
          f.n = 0;
          f.until = now + 10 * 6e4;
        }
        await S.put("fails", f);
        return json({ err: "pw" });
      }
      await S.put("fails", { n: 0, until: 0 });
      if (op === "pw") {
        if (!goodK(b.nk)) return json({ err: "bad" });
        const salt = rndHex(16);
        a.salt = salt;
        a.h = await sha(salt + b.nk);
        await S.put("acct", a);
        await S.put("toks", []);
        return json({ ok: 1, tok: await newTok() });
      }
      const live = await S.get("live");
      return json({ ok: 1, tok: await newTok(), nick: a.nick, data: await S.get("data") || null, busy: !!(live && now - live.t < 45e3) });
    }
    const toks = await S.get("toks") || [];
    if (typeof b.tok !== "string" || !toks.some((x) => safeEq(x.t, b.tok) && now - x.ts < TOK_DAYS * 864e5)) return json({ err: "tok" });
    if (op === "check") return json({ ok: 1 });
    if (op === "load") {
      const live = await S.get("live");
      return json({ ok: 1, nick: a.nick, data: await S.get("data") || null, busy: !!(live && live.sid !== b.sid && now - live.t < 45e3) });
    }
    if (op === "save") {
      const live = await S.get("live");
      const sid = String(b.sid || "").slice(0, 20);
      if (live && live.sid !== sid && now - live.t < 45e3) return json({ err: "busy" });
      if (live && live.sid === sid && live.t && now - live.t < 4e3 && !b.end) return json({ err: "slow" });
      const data = cleanSave(b.data);
      if (!data) return json({ err: "bad" });
      {
        const prevA = await S.get("data");
        const pa = prevA && Array.isArray(prevA.ach) ? prevA.ach.length : 0;
        let A = Array.isArray(data.ach) ? [...new Set(data.ach.filter((x) => typeof x === "string" && /^[a-z0-9_]{1,24}$/i.test(x)))] : [];
        if (A.length > 120) A = A.slice(0, 120);
        if (prevA && A.length > pa + 5) A = A.slice(0, pa + 5);
        data.ach = A;
      }
      const prev = await S.get("data");
      const eb = await S.get("eb") || { b: 8e6, t: now };
      eb.b = Math.min(8e6, eb.b + Math.max(0, now - eb.t) / 1e3 * 2e4);
      eb.t = now;
      if (prev && wealth(data) > wealth(prev)) {
        const inc = wealth(data) - wealth(prev);
        if (inc > eb.b) {
          let cut = Math.ceil(inc - eb.b);
          const m = Math.min(cut, data.money);
          data.money -= m;
          cut -= m;
          const c = Math.min(cut, data.card);
          data.card -= c;
          cut -= c;
          const B = data.w1 && data.w1.bank;
          if (cut > 0 && B && Array.isArray(B.dep)) for (const x of B.dep) {
            const t = Math.min(cut, x.amt);
            x.amt -= t;
            cut -= t;
          }
          eb.b = 0;
          a.sus = (a.sus || 0) + 1;
          await S.put("acct", a);
        } else eb.b -= inc;
      }
      await S.put("eb", eb);
      await S.put("data", data);
      await S.put("live", { sid, t: b.end ? 0 : now });
      const R = this.env.GAME_ROOMS.get(this.env.GAME_ROOMS.idFromName("__rank__"));
      this.ctx.waitUntil(R.fetch(new Request("https://rank/rankset", { method: "POST", body: JSON.stringify({ k: acctKey(a.nick), n: a.nick, m: Math.max(0, wealth(data)), a: Array.isArray(data.ach) ? data.ach.length : 0 }) })).catch(() => {
      }));
      return json({ ok: 1, money: data.money, card: data.card });
    }
    if (op === "logout") {
      await S.put("toks", toks.filter((x) => !safeEq(x.t, b.tok)));
      return json({ ok: 1 });
    }
    return json({ err: "op" });
  }
  // 소켓마다 초당 메시지 수 제한: 방장은 모두의 메시지를 중계하니 넉넉하게, 게스트는 적게 · 심하게 넘치면 연결을 끊는다
  rate(ws, id) {
    const now = Date.now();
    let r = this.rl.get(ws);
    if (!r || now - r.t > 1e3) {
      r = { t: now, n: 0, over: r ? r.over : 0 };
      this.rl.set(ws, r);
    }
    r.n++;
    const max = id === this.host ? 900 : 90;
    if (r.n > max) {
      if (r.n === max + 1) r.over++;
      if (r.over > 5) {
        try {
          ws.close(4008, "flood");
        } catch (e) {
        }
      }
      return false;
    }
    return true;
  }
  // 송금(xfer)·물건 선물(giveItem) 서버 검사
  //  - 송금 금액은 1천·5천·1만·5만 원만 · 보내는 사람마다 1분 6번 · 10분 합계 10만 원까지
  //  - 선물은 음식·음료 5종만 · 1분 6번 (우체국 택배 parcel도 같은 5종 · 한 번에 5개까지)
  //  - 방장이 '남이 보낸 것'으로 중계할 때는 그 사람이 실제로 보낸 기록(표)이 있어야 한다 (방장이 남인 척 찍어내기 방지)
  giftOk(from, isHost, m) {
    const now = Date.now();
    const t = m.t;
    const relay = isHost && typeof m.f === "string" && m.f !== from;
    if (t === "xfer" && ![1e3, 5e3, 1e4, 5e4].includes(m.a)) return false;
    if ((t === "giveItem" || t === "parcel") && !["food", "water", "drink", "ebar", "edrink"].includes(m.k)) return false;
    if (t === "parcel" && !(Number.isInteger(m.n) && m.n >= 1 && m.n <= 5)) return false;
    if (typeof m.to !== "string") return false;
    if (relay) {
      const key = m.f + "|" + t + "|" + m.to + "|" + (m.a || m.k) + (t === "parcel" ? ":" + m.n : "");
      const L2 = this.tk.get(key);
      while (L2 && L2.length && now - L2[0] > 3e4) L2.shift();
      if (!L2 || !L2.length) return false;
      L2.shift();
      if (!L2.length) this.tk.delete(key);
      return true;
    }
    const sender = from;
    let L = this.xl.get(sender);
    if (!L) {
      if (this.xl.size > 400) this.xl.clear();
      L = [];
      this.xl.set(sender, L);
    }
    while (L.length && now - L[0].t > 6e5) L.shift();
    if (L.filter((x) => x.k === t && now - x.t < 6e4).length >= 6) return false;
    if (t === "xfer" && L.reduce((s, x) => s + (x.k === "xfer" || x.k === "trade" ? x.a : 0), 0) + m.a > 1e5) return false;
    L.push({ t: now, k: t, a: t === "xfer" ? m.a : 0 });
    if (!isHost) {
      const key = from + "|" + t + "|" + m.to + "|" + (m.a || m.k) + (t === "parcel" ? ":" + m.n : "");
      let T = this.tk.get(key);
      if (!T) {
        if (this.tk.size > 400) this.tk.clear();
        T = [];
        this.tk.set(key, T);
      }
      T.push(now);
    }
    return true;
  }
  // 거래(웨이브4) 서버 검사: 게스트의 보관 알림(trPut)은 송금과 같은 한도로 세고 표를 남긴다.
  // 방장이 보내는 교환(trGo)은 '주는 사람'의 보관 표가 있어야만 전달된다 (방장이 남의 것을 찍어내기 방지 · 방장 본인 몫은 송금 한도로 센다)
  trC(o) {
    if (!o || typeof o !== "object") return null;
    const K = ["food", "water", "drink", "ebar", "edrink"];
    let tot = 0;
    const c = [];
    for (const k of K) {
      const n = (o.it && o.it[k]) | 0;
      if (n < 0 || n > 5) return null;
      tot += n;
      c.push(n);
    }
    if (o.it && Object.keys(o.it).some((k) => !K.includes(k) && o.it[k])) return null;
    if (tot > 5 || ![0, 1e3, 5e3, 1e4, 5e4].includes(o.a | 0)) return null;
    return c.join(".") + ":" + (o.a | 0);
  }
  quota(sender, a) {
    const now = Date.now();
    let L = this.xl.get(sender);
    if (!L) {
      if (this.xl.size > 400) this.xl.clear();
      L = [];
      this.xl.set(sender, L);
    }
    while (L.length && now - L[0].t > 6e5) L.shift();
    if (L.filter((x) => x.k === "trade" && now - x.t < 6e4).length >= 6) return false;
    if (a && L.reduce((s, x) => s + (x.k === "xfer" || x.k === "trade" ? x.a : 0), 0) + a > 1e5) return false;
    L.push({ t: now, k: "trade", a });
    return true;
  }
  tradeOk(from, isHost, m) {
    const now = Date.now();
    if (!this.tr) this.tr = /* @__PURE__ */ new Map();
    for (const [k, v] of this.tr) if (now - v.t > 36e5) this.tr.delete(k);
    if (m.t === "trPut") {
      if (isHost) return true;
      if (typeof m.n !== "string" || m.n.length > 12) return false;
      const c = this.trC(m.mine);
      if (c === null || this.trC(m.theirs) === null) return false;
      if (!this.quota(from, m.mine.a | 0)) return false;
      if (this.tr.size > 400) this.tr.clear();
      this.tr.set(from + "|" + m.n, { c, t: now, to: null });
      return true;
    }
    if (m.t === "trGo") {
      if (!isHost) return false;
      const c = this.trC(m.o);
      if (c === null || typeof m.g !== "string" || typeof m.to !== "string") return false;
      if (m.g === from) {
        const k = "h|" + m.gn;
        const v2 = this.tr.get(k);
        if (v2) return v2.to === m.to && v2.c === c;
        if (!this.quota(from, m.o.a | 0)) return false;
        this.tr.set(k, { c, t: now, to: m.to });
        return true;
      }
      const v = this.tr.get(m.g + "|" + m.gn);
      if (!v || v.c !== c) return false;
      if (v.to && v.to !== m.to) return false;
      v.to = m.to;
      return true;
    }
    return true;
  }
  async webSocketMessage(ws, msg) {
    let a = null;
    try {
      a = ws.deserializeAttachment();
    } catch (e) {
    }
    if (!a || !a.id) return;
    const from = a.id;
    const isHost = from === this.host;
    if (typeof msg !== "string" || msg.length > (isHost ? 4e5 : 64e3)) return;
    if (!this.rate(ws, from)) return;
    let d;
    try {
      d = JSON.parse(msg);
    } catch (e) {
      return;
    }
    if (!d || typeof d !== "object") return;
    if (d.sys) {
      if (d.sys === "save" && isHost && d.v && typeof d.v === "object" && !Array.isArray(d.v)) {
        if (JSON.stringify(d.v).length <= 1e5) await this.ctx.storage.put("save", d.v);
      } else if (d.sys === "sethost" && isHost) {
        const peers2 = this.peers();
        if (peers2.has(d.id)) {
          this.host = d.id;
          await this.ctx.storage.put("host", d.id);
          for (const w of peers2.values()) this.send(w, { sys: "host", id: d.id });
        }
      }
      return;
    }
    if (!d.m || typeof d.m !== "object" || Array.isArray(d.m)) return;
    if (!isHost && d.to !== "host") return;
    if ((d.m.t === "xfer" || d.m.t === "giveItem" || d.m.t === "parcel") && !this.giftOk(from, isHost, d.m)) return;
    if ((d.m.t === "trPut" || d.m.t === "trGo") && !this.tradeOk(from, isHost, d.m)) return;
    const peers = this.peers();
    const out = JSON.stringify({ from, m: d.m });
    if (d.to === "*") {
      for (const [id, w] of peers) if (id !== from && id !== d.ex) this.send(w, out);
    } else if (d.to === "host") {
      const h = peers.get(this.host);
      if (h && this.host !== from) this.send(h, out);
    } else if (typeof d.to === "string") {
      const w = peers.get(d.to);
      if (w) this.send(w, out);
    }
  }
  async webSocketClose(ws) {
    this.rl.delete(ws);
    await this.left(ws);
  }
  async webSocketError(ws) {
    this.rl.delete(ws);
    await this.left(ws);
  }
  async left(ws) {
    let a = null;
    try {
      a = ws.deserializeAttachment();
    } catch (e) {
    }
    if (!a || !a.id) return;
    try {
      ws.serializeAttachment(null);
    } catch (e) {
    }
    const peers = this.peers(ws);
    peers.delete(a.id);
    if (a.id === this.host) {
      let best = null;
      for (const [id, w] of peers) {
        let t = 0;
        try {
          t = w.deserializeAttachment().t;
        } catch (e) {
        }
        if (!best || t < best.t) best = { id, t };
      }
      this.host = best ? best.id : null;
      await this.ctx.storage.put("host", this.host);
      if (best) for (const w of peers.values()) this.send(w, { sys: "host", id: this.host, left: a.id });
    } else {
      const h = peers.get(this.host);
      if (h) this.send(h, { sys: "leave", id: a.id });
      for (const [id, w] of peers) if (id !== this.host) this.send(w, { sys: "gone", id: a.id });
    }
    this.report(peers.size);
  }
  report(n) {
    if (!this.room || !PUB_RE.test(this.room)) return;
    const lob = this.env.GAME_ROOMS.get(this.env.GAME_ROOMS.idFromName("__lobby__"));
    this.ctx.waitUntil(lob.fetch(new Request("https://lobby/set?room=" + encodeURIComponent(this.room) + "&n=" + n)).catch(() => {
    }));
  }
};

// ../../wr/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../wr/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    return Response.json(error, {
      status: 500,
      headers: { "MF-Experimental-Error-Stack": "true" }
    });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-nQyHuN/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// ../../wr/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-nQyHuN/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  GameRoom,
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=worker.js.map
