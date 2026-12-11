// Admin login of the control center.
//
// - Password: the DASHBOARD_PASSWORD secret (env ADMIN_PASSWORD) until a new one is set in the panel;
//   a panel password is stored as PBKDF2-SHA256 (100 000 rounds, random salt), never as text.
// - Two-step verification (TOTP, RFC 6238: any authenticator app) with 10 single-use recovery codes.
//   The TOTP secret is stored AES-GCM encrypted with a key from AUTH_SECRET (made once by the deploy workflow).
// - Recovery: changing the DASHBOARD_PASSWORD repository secret (and deploying) resets the panel password and
//   2FA, because both are bound to a keyed fingerprint of the deployed secret ("src").
// - Sessions are server side (table sess): the cookie __Host-s holds a random 256-bit token, the database only its
//   SHA-256. 30 days at most, 7 days without use. Every session can be ended from the panel.
// - CSRF: SameSite=Strict cookie + Sec-Fetch-Site / Origin check + a per-session token in the x-csrf header.
// - Brute force: 5 failures per address → locked 15 min, then 1 h, 4 h, 16 h, 24 h (table login_guard, the
//   address is only kept as a keyed hash). A right password with a wrong code, many failures from everywhere,
//   and every new login are pushed to the phone (ntfy) when that is set up.

import { qrSvg } from "./qr.js";

const te = new TextEncoder();
const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
export const SESSION_MAX = 30 * DAY, SESSION_IDLE = 7 * DAY;
export const LOCK_AFTER = 5;
const LOCK_STEPS = [15 * MIN, HOUR, 4 * HOUR, 16 * HOUR, DAY];
const GLOBAL_ALERT = 20; // failed logins per hour from all addresses together → one push
const PBKDF2_ITER = 100_000; // the most Cloudflare Workers allow
export const PW_MIN = 12;
const COOKIE = "__Host-s";

// ---------------------------------------------------------------- small helpers
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64u = (b) => b64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
export const sha256 = async (text) => hex(await crypto.subtle.digest("SHA-256", te.encode(text)));
export async function hmacHex(secret, text) {
  const key = await crypto.subtle.importKey("raw", te.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, te.encode(text)));
}
export function sameText(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const str = (v, n) => (v == null ? "" : String(v).slice(0, n));
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

/** keyed hashes (address, CSRF): AUTH_SECRET, or before the first deploy made it, a key from the password */
const serverKey = (env) => env.AUTH_SECRET || "pw:" + (env.ADMIN_PASSWORD || "-");

// ---------------------------------------------------------------- base32 + TOTP (RFC 4648 / 6238)
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function b32enc(bytes) {
  let bits = 0, v = 0, out = "";
  for (const x of bytes) { v = (v << 8) | x; bits += 8; while (bits >= 5) { out += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits) out += B32[(v << (5 - bits)) & 31];
  return out;
}
export function b32dec(s) {
  const clean = String(s).toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, v = 0; const out = [];
  for (const c of clean) { v = (v << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } }
  return new Uint8Array(out);
}
export async function hotp(secretB32, counter) {
  const key = await crypto.subtle.importKey("raw", b32dec(secretB32), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const msg = new Uint8Array(8);
  let c = counter;
  for (let i = 7; i >= 0; i--) { msg[i] = c & 255; c = Math.floor(c / 256); }
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", key, msg));
  const o = h[19] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, "0");
}
/** the time step a 6-digit code belongs to (now ± 30 s), newer than `last` (no replay); null = wrong */
export async function totpStep(secretB32, code, now = Date.now(), last = 0) {
  const c = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const t = Math.floor(now / 30_000);
  for (const s of [t, t - 1, t + 1]) if (s > last && sameText(await hotp(secretB32, s), c)) return s;
  return null;
}

// ---------------------------------------------------------------- stored state (meta "auth")
async function aesKey(env) {
  const raw = await crypto.subtle.digest("SHA-256", te.encode("totp:" + env.AUTH_SECRET));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function seal(env, text) {
  const iv = rand(12);
  return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(env), te.encode(text))) };
}
export async function unseal(env, box) {
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(box.iv) }, await aesKey(env), unb64(box.ct));
  return new TextDecoder().decode(pt);
}
async function pbkdf2(pw, salt, iter = PBKDF2_ITER) {
  const k = await crypto.subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unb64(salt), iterations: iter }, k, 256));
}
/** fingerprint of the deployed password secret: when it changes, the panel password and 2FA are reset */
const srcOf = async (env) => (env.AUTH_SECRET && env.ADMIN_PASSWORD ? (await hmacHex(env.AUTH_SECRET, "src:" + env.ADMIN_PASSWORD)).slice(0, 32) : null);

/** {pw, totp, rec, pending, src, reset}: reset = a stored state exists but belongs to an older secret */
export async function loadAuth(env) {
  const src = await srcOf(env);
  const r = await env.DB.prepare("SELECT v FROM meta WHERE k = 'auth'").first();
  let a = null;
  try { a = r && JSON.parse(r.v); } catch {}
  if (a && src && a.src === src) return { pw: null, totp: null, rec: [], pending: null, ...a, reset: false };
  return { pw: null, totp: null, rec: [], pending: null, src, reset: !!a };
}
async function saveAuth(env, a) {
  const { reset, ...keep } = a;
  await env.DB.prepare("INSERT INTO meta (k,v,t) VALUES ('auth',?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, t=excluded.t").bind(JSON.stringify(keep), Date.now()).run();
}
async function checkPassword(env, a, pw) {
  pw = String(pw || "");
  if (!pw || pw.length > 256) return false;
  if (a.pw) return sameText(await pbkdf2(pw, a.pw.salt, a.pw.iter), a.pw.hash);
  if (!env.ADMIN_PASSWORD) return false;
  const k = serverKey(env); // compare keyed hashes: same length, constant time
  return sameText(await hmacHex(k, "pw:" + pw), await hmacHex(k, "pw:" + env.ADMIN_PASSWORD));
}
const normRec = (c) => String(c || "").toLowerCase().replace(/[^a-z2-7]/g, "");
function newRecoveryCodes() {
  return Array.from({ length: 10 }, () => { const s = b32enc(rand(7)).toLowerCase().slice(0, 10); return s.slice(0, 5) + "-" + s.slice(5); });
}
/** second factor: a TOTP code (a.totp.last moves on) or an unused recovery code (removed); false = wrong */
async function checkSecond(env, a, code) {
  if (!a.totp) return true;
  const secret = await unseal(env, a.totp.box).catch(() => null);
  if (!secret) return false;
  const step = await totpStep(secret, code, Date.now(), a.totp.last || 0);
  if (step) { a.totp.last = step; return "totp"; }
  const n = normRec(code);
  if (n.length === 10) {
    const h = await sha256("rec:" + n);
    const i = a.rec.indexOf(h);
    if (i >= 0) { a.rec.splice(i, 1); return "recovery"; }
  }
  return false;
}

// ---------------------------------------------------------------- brute-force guard
const ipOf = (req) => req.headers.get("cf-connecting-ip") || "";
const guardKey = async (req, env) => "ip:" + (await hmacHex(serverKey(env), "ip:" + ipOf(req))).slice(0, 24);
/** locked until (ms), or 0 */
export async function lockedUntil(req, env, now = Date.now()) {
  const g = await env.DB.prepare("SELECT n, until FROM login_guard WHERE k = ?").bind(await guardKey(req, env)).first();
  return g && g.n >= LOCK_AFTER && g.until > now ? g.until : 0;
}
/** one more failure from this address; answers {locked, n} and counts all failures of this hour */
export async function guardFail(req, env, now = Date.now()) {
  const k = await guardKey(req, env);
  const g = await env.DB.prepare("SELECT n, lv, until, last FROM login_guard WHERE k = ?").bind(k).first();
  let n = 1, lv = 0, until = now + LOCK_STEPS[0];
  if (g) {
    lv = now - g.last > DAY ? 0 : g.lv; // a quiet day forgets earlier locks
    n = g.until > now && g.n < LOCK_AFTER ? g.n + 1 : 1; // window still open → count on, otherwise start again
  }
  if (n >= LOCK_AFTER) { until = now + LOCK_STEPS[Math.min(lv, LOCK_STEPS.length - 1)]; lv++; }
  await env.DB.prepare("INSERT INTO login_guard (k,n,lv,until,last) VALUES (?1,?2,?3,?4,?5) ON CONFLICT(k) DO UPDATE SET n=?2, lv=?3, until=?4, last=?5")
    .bind(k, n, lv, until, now).run();
  const hk = "all:" + Math.floor(now / HOUR);
  await env.DB.prepare("INSERT INTO login_guard (k,n,lv,until,last) VALUES (?1,1,0,?2,?2) ON CONFLICT(k) DO UPDATE SET n=n+1, last=?2").bind(hk, now + 2 * HOUR).run();
  const all = await env.DB.prepare("SELECT n FROM login_guard WHERE k = ?").bind(hk).first();
  return { locked: n >= LOCK_AFTER ? until : 0, n, hourAll: all ? all.n : 1 };
}
const guardClear = async (req, env) => env.DB.prepare("DELETE FROM login_guard WHERE k = ?").bind(await guardKey(req, env)).run();

// ---------------------------------------------------------------- sessions
export function uaShort(ua) {
  ua = String(ua || "");
  const b = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox"
    : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "متصفح";
  const o = /Android/.test(ua) ? "Android" : /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Windows/.test(ua) ? "Windows"
    : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return b + (o ? " · " + o : "");
}
const cookieToken = (req) => {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)__Host-s=([A-Za-z0-9_-]{43})(?:;|$)/);
  return m ? m[1] : null;
};
/** the signed-in session of this request: {id, created, seen, country, ua, mfa}, or null */
export async function getSession(req, env, now = Date.now()) {
  const tok = cookieToken(req);
  if (!tok || !env.ADMIN_PASSWORD) return null;
  const id = await sha256("sess:" + tok);
  const s = await env.DB.prepare("SELECT id, created, seen, country, ua, mfa FROM sess WHERE id = ?").bind(id).first();
  if (!s) return null;
  if (now - s.created > SESSION_MAX || now - s.seen > SESSION_IDLE) {
    await env.DB.prepare("DELETE FROM sess WHERE id = ?").bind(id).run();
    return null;
  }
  if (now - s.seen > 10 * MIN) await env.DB.prepare("UPDATE sess SET seen = ? WHERE id = ?").bind(now, id).run();
  return s;
}
export const csrfToken = async (env, sess) => (await hmacHex(serverKey(env), "csrf:" + sess.id)).slice(0, 32);
export async function csrfOk(req, env, sess) {
  return sameText(req.headers.get("x-csrf") || "", await csrfToken(env, sess));
}
const setCookie = (tok, maxAge) => `${COOKIE}=${tok}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
export const clearCookies = () => [setCookie("", 0), "s=; Path=/; Max-Age=0"];

async function newSession(req, env, mfa) {
  const tok = b64u(rand(32)), now = Date.now();
  await env.DB.prepare("INSERT INTO sess (id, created, seen, country, ua, mfa) VALUES (?,?,?,?,?,?)")
    .bind(await sha256("sess:" + tok), now, now, (req.cf && req.cf.country) || "", uaShort(req.headers.get("user-agent")), mfa ? 1 : 0).run();
  return tok;
}
export async function logout(req, env) {
  const tok = cookieToken(req);
  if (tok) await env.DB.prepare("DELETE FROM sess WHERE id = ?").bind(await sha256("sess:" + tok)).run();
}
/** is 2FA on? (the login form shows the code field) */
export async function twoFactorOn(env) { return !!(await loadAuth(env)).totp; }

// ---------------------------------------------------------------- POST /login
/**
 * hooks: audit(action, detail), notify(title, message, sev): both may be no-ops.
 * Answers a 303 redirect: "/" with the session cookie, or back to the form with ?wrong=1 / ?wait=<minutes>.
 */
export async function handleLogin(req, env, url, hooks) {
  const now = Date.now();
  const where = ((req.cf && req.cf.country) || "?") + " · " + uaShort(req.headers.get("user-agent"));
  const back = (q) => new Response(null, { status: 303, headers: { location: url.origin + "/?" + q } });
  const lock = await lockedUntil(req, env, now);
  if (lock) return back("wait=" + Math.ceil((lock - now) / MIN));
  const f = await req.formData().catch(() => null);
  const a = await loadAuth(env);
  const pwOk = await checkPassword(env, a, f && f.get("password"));
  const second = pwOk ? await checkSecond(env, a, f && f.get("code")) : false;
  if (!pwOk || !second) {
    const g = await guardFail(req, env, now);
    await hooks.audit("login-fail", where + (pwOk ? " · كلمة المرور صحيحة لكن رمز التحقق خاطئ" : "") + (g.locked ? " · قُفل العنوان" : ""));
    if (pwOk) await hooks.notify("⚠ كلمة مرور مركز التحكم صحيحة لكن رمز التحقق خاطئ", where + "\nإذا لم تكن أنت: غيّر كلمة المرور من «النظام ← الأمان».", "bad");
    if (g.hourAll === GLOBAL_ALERT) await hooks.notify("⚠ محاولات دخول كثيرة إلى مركز التحكم", GLOBAL_ALERT + " محاولة خاطئة خلال ساعة. كل عنوان يُقفل بعد " + LOCK_AFTER + " محاولات.", "bad");
    await new Promise((r) => setTimeout(r, 600 + Math.random() * 400));
    return back(g.locked ? "wait=" + Math.ceil((g.locked - now) / MIN) : "wrong=1");
  }
  if (a.reset) await hooks.audit("auth-reset", "تغيّر DASHBOARD_PASSWORD: أُعيدت كلمة المرور والتحقق بخطوتين إلى الإعداد الأول");
  if ((a.reset && a.src) || second === "totp" || second === "recovery") await saveAuth(env, a);
  await guardClear(req, env);
  const tok = await newSession(req, env, !!a.totp);
  await hooks.audit("login", where + (second === "totp" ? " · بخطوتين" : second === "recovery" ? " · برمز احتياطي (بقي " + a.rec.length + ")" : ""));
  await hooks.notify("🔐 دخول جديد إلى مركز التحكم", where + (second === "recovery" ? "\nاستُخدم رمز احتياطي، بقي " + a.rec.length : ""), "info");
  const h = new Headers({ location: url.origin + "/" });
  h.append("set-cookie", setCookie(tok, SESSION_MAX / 1000));
  h.append("set-cookie", "s=; Path=/; Max-Age=0"); // the old signed cookie (before server-side sessions)
  return new Response(null, { status: 303, headers: h });
}

// ---------------------------------------------------------------- /api/security/* (signed in, CSRF checked)
export async function securityRoute(req, env, url, sess, audit) {
  const p = url.pathname;
  const b = req.method === "POST" ? (await req.json().catch(() => null)) || {} : {};
  const a = await loadAuth(env);
  const short = (id) => id.slice(0, 12);
  /** sensitive steps ask for the password again (and the code when 2FA is on); failures count like logins */
  const reauth = async (needCode) => {
    if (!(await checkPassword(env, a, b.password))) { await guardFail(req, env); return "password"; }
    if (needCode && a.totp && !(await checkSecond(env, a, b.code))) { await guardFail(req, env); return "code"; }
    return null;
  };
  if ((await lockedUntil(req, env)) && req.method === "POST") return json({ error: "locked" }, 429);
  const endOthers = () => env.DB.prepare("DELETE FROM sess WHERE id != ?").bind(sess.id).run();

  if (p === "/api/security") {
    const [ss, fails] = await Promise.all([
      env.DB.prepare("SELECT id, created, seen, country, ua, mfa FROM sess ORDER BY seen DESC LIMIT 50").all(),
      env.DB.prepare("SELECT COUNT(*) n FROM audit WHERE action = 'login-fail' AND t > ?").bind(Date.now() - DAY).all(),
    ]);
    const locked = await env.DB.prepare("SELECT COUNT(*) n FROM login_guard WHERE k LIKE 'ip:%' AND n >= ? AND until > ?").bind(LOCK_AFTER, Date.now()).first();
    return json({
      twofa: !!a.totp, recoveryLeft: a.rec.length, panelPassword: !!a.pw, ready: !!env.AUTH_SECRET,
      weak: !a.pw && String(env.ADMIN_PASSWORD || "").length < 16, pwMin: PW_MIN,
      failed24h: (fails.results[0] || {}).n || 0, lockedNow: (locked && locked.n) || 0,
      sessions: ss.results.map((s) => ({ id: short(s.id), created: s.created, seen: s.seen, country: s.country, ua: s.ua, mfa: !!s.mfa, current: s.id === sess.id })),
      limits: { lockAfter: LOCK_AFTER, sessionDays: SESSION_MAX / DAY, idleDays: SESSION_IDLE / DAY },
    });
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);

  if (p === "/api/security/password") {
    if (!env.AUTH_SECRET) return json({ error: "not-ready" }, 503);
    const bad = await reauth(true);
    if (bad) return json({ error: bad }, 403);
    const next = String(b.next || "");
    if (next.length < PW_MIN || next.length > 256) return json({ error: "short" }, 400);
    if (await checkPassword(env, a, next)) return json({ error: "same" }, 400);
    const salt = b64(rand(16));
    a.pw = { salt, iter: PBKDF2_ITER, hash: await pbkdf2(next, salt), t: Date.now() };
    await saveAuth(env, a);
    await endOthers();
    await audit("password", "تغيير كلمة المرور من اللوحة؛ أُنهيت الجلسات الأخرى");
    return json({ ok: true });
  }
  if (p === "/api/security/2fa/start") {
    if (!env.AUTH_SECRET) return json({ error: "not-ready" }, 503);
    if (a.totp) return json({ error: "on" }, 400);
    const bad = await reauth(false);
    if (bad) return json({ error: bad }, 403);
    const secret = b32enc(rand(20));
    a.pending = { box: await seal(env, secret), t: Date.now() };
    await saveAuth(env, a);
    const uri = "otpauth://totp/" + encodeURIComponent("مركز التحكم:" + url.hostname.split(".")[0]) + "?secret=" + secret + "&issuer=" + encodeURIComponent("Apps Dashboard") + "&algorithm=SHA1&digits=6&period=30";
    return json({ secret: secret.replace(/(.{4})/g, "$1 ").trim(), uri, qr: qrSvg(uri) });
  }
  if (p === "/api/security/2fa/confirm") {
    if (!a.pending || Date.now() - a.pending.t > 15 * MIN) return json({ error: "expired" }, 400);
    const secret = await unseal(env, a.pending.box).catch(() => null);
    const step = secret && (await totpStep(secret, b.code));
    if (!step) { await guardFail(req, env); return json({ error: "code" }, 403); }
    const codes = newRecoveryCodes();
    a.totp = { box: a.pending.box, last: step, t: Date.now() };
    a.rec = await Promise.all(codes.map((c) => sha256("rec:" + normRec(c))));
    a.pending = null;
    await saveAuth(env, a);
    await env.DB.prepare("UPDATE sess SET mfa = 1 WHERE id = ?").bind(sess.id).run();
    await endOthers();
    await audit("2fa-on", "تفعيل التحقق بخطوتين؛ أُنهيت الجلسات الأخرى");
    return json({ ok: true, codes });
  }
  if (p === "/api/security/2fa/recovery") {
    if (!a.totp) return json({ error: "off" }, 400);
    const bad = await reauth(true);
    if (bad) return json({ error: bad }, 403);
    const codes = newRecoveryCodes();
    a.rec = await Promise.all(codes.map((c) => sha256("rec:" + normRec(c))));
    await saveAuth(env, a);
    await audit("2fa-recovery", "رموز احتياطية جديدة (القديمة لم تعد تعمل)");
    return json({ ok: true, codes });
  }
  if (p === "/api/security/2fa/off") {
    if (!a.totp) return json({ error: "off" }, 400);
    const bad = await reauth(true);
    if (bad) return json({ error: bad }, 403);
    a.totp = null; a.rec = []; a.pending = null;
    await saveAuth(env, a);
    await audit("2fa-off", "إيقاف التحقق بخطوتين");
    return json({ ok: true });
  }
  if (p === "/api/security/session/end") {
    const id = String(b.id || "");
    if (!/^[0-9a-f]{12}$/.test(id)) return json({ error: "id" }, 400);
    const r = await env.DB.prepare("DELETE FROM sess WHERE substr(id,1,12) = ? AND id != ?").bind(id, sess.id).run();
    await audit("session-end", id);
    return json({ ok: !!(r.meta && r.meta.changes) });
  }
  if (p === "/api/security/sessions/end-others") {
    await endOthers();
    await audit("logout-all", "إنهاء كل الجلسات الأخرى");
    return json({ ok: true });
  }
  return json({ error: "not found" }, 404);
}

/** hourly cleanup: expired sessions, old guard rows */
export function authCleanup(env, now = Date.now()) {
  return env.DB.batch([
    env.DB.prepare("DELETE FROM sess WHERE created < ? OR seen < ?").bind(now - SESSION_MAX, now - SESSION_IDLE),
    env.DB.prepare("DELETE FROM login_guard WHERE until < ? AND last < ?").bind(now, now - DAY),
  ]);
}
