// Online subscription management for FA IPTV (page /m, see manage-page.js). Zero-knowledge like the vault:
// everything readable is encrypted in the browser, the server only checks proofs and stores ciphertext.
//
// Manager accounts ("My devices"): any number of managers (later: resellers), each with their own devices.
//   The browser derives 64 bytes from the password with PBKDF2 (salt per account): the first half encrypts the
//   manager's device list (names, notes, sync codes), the second half is the login proof. The server stores
//   SHA-256 of the proof and the encrypted list, never the password or a key.
//   POST /v1/mgr/salt   {user}                              → {salt}   (unknown users get a stable fake salt)
//   POST /v1/mgr/signup {user, salt, auth, data}            → {rev}    | 409 taken | 429
//   POST /v1/mgr/login  {user, auth}                        → {rev, data, shares} | 401 | 429
//   POST /v1/mgr/save   {user, auth, rev, data}             → {rev}    | 409 {rev, data}
//   POST /v1/mgr/pass   {user, auth, salt, newAuth, data}   → {rev}    (new password = new salt, list re-encrypted)
//   POST /v1/mgr/delete {user, auth}                        → {ok}     (the account and all its personal links)
// Personal links: a manager gives one person (a friend, a customer) a link /m#s=<id>.<key> plus a password.
//   The browser derives 64 bytes from that password with the link key as salt: the first half encrypts the
//   device's sync code, the second half is the proof. Without the link nobody can even try passwords offline,
//   and online tries are throttled.
//   POST /v1/share/new  {user, auth, id, sauth, data}       → {ok}     (only a manager can create links)
//   POST /v1/share/del  {user, auth, id}                    → {ok}
//   POST /v1/share/open {id, proof}                         → {data}   | 401 | 404 | 429

const USER_RX = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const B64U_RX = /^[A-Za-z0-9_-]+$/;
const B64_RX = /^[A-Za-z0-9+/=]+$/;
const SHARE_RX = /^[A-Za-z0-9_-]{22,43}$/;
const MAX_LIST = 400_000;     // base64 characters of a manager's encrypted device list
const MAX_SHARE = 4_000;
const MAX_SHARES = 1_000;     // links per manager
const FAIL_MAX = 10, FAIL_WINDOW = 15 * 60_000;
const SIGNUP_MAX = 5, SIGNUP_WINDOW = 24 * 3_600_000;

const out = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
async function hmac(secret, text) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(text)));
}
/** hex → base64url without padding (the fake salt looks like a real one: 16 bytes = 22 characters) */
function b64u(h) {
  let s = "";
  for (let i = 0; i < h.length; i += 2) s += String.fromCharCode(parseInt(h.slice(i, i + 2), 16));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function same(a, b) {
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
const pepper = (env) => env.ADMIN_PASSWORD || "fa-iptv-mgr";
const ipKey = async (req, env, what) => what + ":" + (await hmac(pepper(env), "ip:" + (req.headers.get("cf-connecting-ip") || ""))).slice(0, 24);
const authOk = (s) => typeof s === "string" && s.length >= 40 && s.length <= 100 && B64U_RX.test(s);
const dataOk = (s, max) => typeof s === "string" && s.length > 20 && s.length <= max && B64_RX.test(s);

// ---------------------------------------------------------------- throttle (shared table with the admin login)
async function blocked(env, k) {
  const r = await env.DB.prepare("SELECT n, until FROM throttle WHERE k = ?").bind(k).first();
  return !!(r && r.until > Date.now() && r.n >= (k.startsWith("signup:") ? SIGNUP_MAX : FAIL_MAX));
}
async function count(env, k, windowMs) {
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO throttle (k,n,until) VALUES (?1,1,?2) ON CONFLICT(k) DO UPDATE SET
      n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END`).bind(k, now + windowMs, now).run();
}
const slow = () => new Promise((r) => setTimeout(r, 400));

/** The manager row when user + proof match, otherwise a Response to send back. */
async function manager(req, env, b) {
  const user = String(b.user || "").toLowerCase();
  if (!USER_RX.test(user) || !authOk(b.auth)) return out({ error: "login" }, 401);
  const ku = "mgr:" + (await sha(user)).slice(0, 24), ki = await ipKey(req, env, "mgrip");
  if ((await blocked(env, ku)) || (await blocked(env, ki))) return out({ error: "wait" }, 429);
  const row = await env.DB.prepare("SELECT user, salt, auth, rev, data FROM mgr WHERE user = ?").bind(user).first();
  if (!row || !same(row.auth, await sha(b.auth))) {
    await count(env, ku, FAIL_WINDOW);
    await count(env, ki, FAIL_WINDOW);
    await slow();
    return out({ error: "login" }, 401);
  }
  return row;
}

async function body(req) {
  const t = await req.text().catch(() => "");
  if (t.length > MAX_LIST + 2000) return null;
  try { const o = JSON.parse(t); return o && typeof o === "object" ? o : null; } catch { return null; }
}

/** Returns a Response for /v1/mgr/* and /v1/share/*, or null for other paths. */
export async function manageRoute(req, env, url) {
  const p = url.pathname;
  if (!p.startsWith("/v1/mgr/") && !p.startsWith("/v1/share/")) return null;
  if (req.method !== "POST") return out({ error: "method" }, 405);
  // only the page itself (same origin) talks to these routes
  const origin = req.headers.get("origin");
  if (origin && origin !== url.origin) return out({ error: "origin" }, 403);
  const b = await body(req);
  if (!b) return out({ error: "json" }, 400);
  const now = Date.now();

  if (p === "/v1/mgr/salt") {
    const user = String(b.user || "").toLowerCase();
    if (!USER_RX.test(user)) return out({ error: "user" }, 400);
    const r = await env.DB.prepare("SELECT salt FROM mgr WHERE user = ?").bind(user).first();
    // unknown names get a salt too (always the same one), so the answer does not tell who has an account
    return out({ salt: r ? r.salt : b64u((await hmac(pepper(env), "salt:" + user)).slice(0, 32)) });
  }

  if (p === "/v1/mgr/signup") {
    const user = String(b.user || "").toLowerCase();
    if (!USER_RX.test(user)) return out({ error: "user" }, 400);
    if (typeof b.salt !== "string" || !/^[A-Za-z0-9_-]{22,43}$/.test(b.salt) || !authOk(b.auth) || !dataOk(b.data, MAX_LIST)) return out({ error: "data" }, 400);
    const ki = await ipKey(req, env, "signup");
    if (await blocked(env, ki)) return out({ error: "wait" }, 429);
    const res = await env.DB.prepare("INSERT INTO mgr (user, salt, auth, rev, data, created, updated) VALUES (?1, ?2, ?3, 1, ?4, ?5, ?5) ON CONFLICT(user) DO NOTHING")
      .bind(user, b.salt, await sha(b.auth), b.data, now).run();
    if (!res.meta || !res.meta.changes) return out({ error: "taken" }, 409);
    await count(env, ki, SIGNUP_WINDOW);
    return out({ rev: 1 });
  }

  if (p === "/v1/share/open") {
    const id = String(b.id || "");
    if (!SHARE_RX.test(id) || !authOk(b.proof)) return out({ error: "id" }, 400);
    const ks = "share:" + id.slice(0, 24), ki = await ipKey(req, env, "shareip");
    if ((await blocked(env, ks)) || (await blocked(env, ki))) return out({ error: "wait" }, 429);
    const r = await env.DB.prepare("SELECT auth, data FROM share WHERE id = ?").bind(id).first();
    if (!r) { await count(env, ki, FAIL_WINDOW); await slow(); return out({ error: "gone" }, 404); }
    if (!same(r.auth, await sha(b.proof))) {
      await count(env, ks, FAIL_WINDOW);
      await count(env, ki, FAIL_WINDOW);
      await slow();
      return out({ error: "login" }, 401);
    }
    await env.DB.prepare("UPDATE share SET used = ? WHERE id = ?").bind(now, id).run();
    return out({ data: r.data });
  }

  // everything below needs the manager's proof
  const m = await manager(req, env, b);
  if (m instanceof Response) return m;
  const user = m.user;

  if (p === "/v1/mgr/login") {
    const s = await env.DB.prepare("SELECT id, created, used FROM share WHERE owner = ? ORDER BY created").bind(user).all();
    return out({ rev: m.rev, data: m.data, shares: s.results });
  }
  if (p === "/v1/mgr/save") {
    if (!dataOk(b.data, MAX_LIST)) return out({ error: "data" }, 413);
    const rev = Math.floor(Number(b.rev) || 0);
    const res = await env.DB.prepare("UPDATE mgr SET rev = rev + 1, data = ?2, updated = ?3 WHERE user = ?1 AND rev = ?4").bind(user, b.data, now, rev).run();
    if (!res.meta || !res.meta.changes) {
      const cur = await env.DB.prepare("SELECT rev, data FROM mgr WHERE user = ?").bind(user).first();
      return out(cur, 409);
    }
    return out({ rev: rev + 1 });
  }
  if (p === "/v1/mgr/pass") {
    if (typeof b.salt !== "string" || !/^[A-Za-z0-9_-]{22,43}$/.test(b.salt) || !authOk(b.newAuth) || !dataOk(b.data, MAX_LIST)) return out({ error: "data" }, 400);
    await env.DB.prepare("UPDATE mgr SET salt = ?2, auth = ?3, data = ?4, rev = rev + 1, updated = ?5 WHERE user = ?1")
      .bind(user, b.salt, await sha(b.newAuth), b.data, now).run();
    return out({ rev: m.rev + 1 });
  }
  if (p === "/v1/mgr/delete") {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM share WHERE owner = ?").bind(user),
      env.DB.prepare("DELETE FROM mgr WHERE user = ?").bind(user),
    ]);
    return out({ ok: true });
  }
  if (p === "/v1/share/new") {
    const id = String(b.id || "");
    if (!SHARE_RX.test(id) || !authOk(b.sauth) || !dataOk(b.data, MAX_SHARE)) return out({ error: "data" }, 400);
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM share WHERE owner = ?").bind(user).first();
    if (n && n.n >= MAX_SHARES) return out({ error: "limit" }, 403);
    const res = await env.DB.prepare("INSERT INTO share (id, owner, auth, data, created, used) VALUES (?1, ?2, ?3, ?4, ?5, 0) ON CONFLICT(id) DO NOTHING")
      .bind(id, user, await sha(b.sauth), b.data, now).run();
    return res.meta && res.meta.changes ? out({ ok: true }) : out({ error: "taken" }, 409);
  }
  if (p === "/v1/share/del") {
    await env.DB.prepare("DELETE FROM share WHERE id = ? AND owner = ?").bind(String(b.id || ""), user).run();
    return out({ ok: true });
  }
  return out({ error: "not found" }, 404);
}
