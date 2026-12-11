// node --test dashboard/test  — admin login: lockout, sessions, CSRF, 2FA, password change, reset; device notes
import test from "node:test";
import assert from "node:assert/strict";
import { memD1 } from "./d1.js";
import worker from "../src/worker.js";
import { hotp, totpStep, b32enc, b32dec, uaShort, LOCK_AFTER } from "../src/auth.js";

const ORIGIN = "https://dash.example";
const mkEnv = (pw = "admin-secret-long-1") => ({ DB: memD1(), ADMIN_PASSWORD: pw, AUTH_SECRET: "test-auth-secret" });
const ctx = { waitUntil() {} };

async function loginRaw(env, password, { code, ip = "1.2.3.4", site = "same-origin" } = {}) {
  const f = new FormData(); f.set("password", password); if (code != null) f.set("code", code);
  return worker.fetch(new Request(ORIGIN + "/login", { method: "POST", body: f, headers: { "sec-fetch-site": site, "cf-connecting-ip": ip } }), env, ctx);
}
async function login(env, password = env.ADMIN_PASSWORD, opt) {
  const r = await loginRaw(env, password, opt);
  const sc = r.headers.get("set-cookie") || "";
  const m = sc.match(/__Host-s=([A-Za-z0-9_-]{43})/);
  if (!m) return { r, ok: false };
  const cookie = "__Host-s=" + m[1];
  const page = await (await worker.fetch(new Request(ORIGIN + "/", { headers: { cookie } }), env, ctx)).text();
  return { r, ok: true, cookie, csrf: (page.match(/const CSRF="([0-9a-f]+)"/) || [])[1], page };
}
async function api(env, s, path, body, { csrf = true, site = "same-origin" } = {}) {
  const headers = { "content-type": "application/json", "sec-fetch-site": site, "cf-connecting-ip": "1.2.3.4" };
  if (s && s.cookie) headers.cookie = s.cookie;
  if (s && csrf) headers["x-csrf"] = s.csrf;
  const r = await worker.fetch(new Request(ORIGIN + path, { method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined }), env, ctx);
  let json = null; try { json = await r.json(); } catch {}
  return { status: r.status, json, headers: r.headers };
}
const codeNow = async (secret, offset = 0) => hotp(secret.replace(/\s/g, ""), Math.floor(Date.now() / 30_000) + offset);

test("TOTP matches RFC 6238 / 4226 test vectors", async () => {
  const secret = b32enc(new TextEncoder().encode("12345678901234567890"));
  assert.equal(secret, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.deepEqual([...b32dec(secret)], [...new TextEncoder().encode("12345678901234567890")]);
  assert.equal(await hotp(secret, 0), "755224");
  assert.equal(await hotp(secret, 1), "287082");
  assert.equal(await totpStep(secret, "287082", 59_000), 1, "T = 59 s (RFC 6238, last 6 digits of 94287082)");
  assert.equal(await totpStep(secret, "287082", 59_000, 1), null, "same step twice = replay");
  assert.equal(await totpStep(secret, "12345", 59_000), null);
});

test("login: secure session cookie, token stored only as a hash, old cookie format refused", async () => {
  const env = mkEnv();
  const s = await login(env);
  assert.ok(s.ok);
  const sc = s.r.headers.get("set-cookie");
  for (const part of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/"]) assert.ok(sc.includes(part), part);
  assert.ok(s.page.includes("مركز التحكم") && s.csrf && s.csrf.length === 32);
  const row = env.DB.raw.prepare("SELECT * FROM sess").get();
  assert.ok(!sc.includes(row.id), "the database never holds the token itself");
  assert.equal(s.r.headers.get("strict-transport-security").startsWith("max-age="), true);
  assert.equal((await api(env, { cookie: "s=1.0." + "a".repeat(64) }, "/api/apps")).status, 401);
  assert.equal((await api(env, null, "/api/apps")).status, 401);
  assert.equal((await api(env, s, "/api/apps")).status, 200);
  const audit = env.DB.raw.prepare("SELECT action, detail FROM audit WHERE action = 'login'").get();
  assert.ok(audit, "login is in the audit log");
});

test("CSRF: POST needs the session token and a same-origin request", async () => {
  const env = mkEnv();
  const s = await login(env);
  assert.equal((await api(env, s, "/api/note", { app: "fa-iptv", id: "x", note: "a" }, { csrf: false })).status, 403);
  assert.equal((await api(env, { ...s, csrf: "0".repeat(32) }, "/api/note", { app: "fa-iptv", id: "x", note: "a" })).status, 403);
  assert.equal((await api(env, s, "/api/note", { app: "fa-iptv", id: "x", note: "a" }, { site: "cross-site" })).status, 403);
  assert.equal((await api(env, s, "/api/note", { app: "fa-iptv", id: "x", note: "a" })).status, 200);
  assert.equal((await loginRaw(env, env.ADMIN_PASSWORD, { site: "cross-site" })).status, 403, "no login from other sites");
});

test("brute force: address locked after 5 failures, even the right password waits, locks grow", async () => {
  const env = mkEnv();
  for (let i = 1; i < LOCK_AFTER; i++) assert.match((await loginRaw(env, "wrong")).headers.get("location"), /wrong=1/);
  assert.match((await loginRaw(env, "wrong")).headers.get("location"), /wait=15/);
  assert.match((await loginRaw(env, env.ADMIN_PASSWORD)).headers.get("location"), /wait=/, "locked: right password refused too");
  assert.ok((await login(env, env.ADMIN_PASSWORD, { ip: "5.6.7.8" })).ok, "another address is not affected");
  // the lock ends; 5 more failures → the next lock is longer (1 h)
  env.DB.raw.prepare("UPDATE login_guard SET until = ? WHERE k LIKE 'ip:%'").run(Date.now() - 1);
  for (let i = 1; i < LOCK_AFTER; i++) await loginRaw(env, "wrong");
  assert.match((await loginRaw(env, "wrong")).headers.get("location"), /wait=60/);
  assert.ok(!JSON.stringify(env.DB.raw.prepare("SELECT k FROM login_guard").all()).includes("1.2.3.4"), "the address is never stored");
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) n FROM audit WHERE action = 'login-fail'").get().n, 2 * LOCK_AFTER);
});

test("sessions: idle timeout, logout, end other sessions", async () => {
  const env = mkEnv();
  const a = await login(env), b = await login(env);
  const sec = await api(env, a, "/api/security");
  assert.equal(sec.json.sessions.length, 2);
  assert.equal(sec.json.sessions.filter((x) => x.current).length, 1);
  const other = sec.json.sessions.find((x) => !x.current);
  assert.equal((await api(env, a, "/api/security/session/end", { id: other.id })).json.ok, true);
  assert.equal((await api(env, b, "/api/apps")).status, 401, "ended session is out");
  // idle for 8 days → out
  env.DB.raw.prepare("UPDATE sess SET seen = ?").run(Date.now() - 8 * 86_400_000);
  assert.equal((await api(env, a, "/api/apps")).status, 401);
  const c = await login(env);
  const out = await worker.fetch(new Request(ORIGIN + "/logout", { headers: { cookie: c.cookie } }), env, ctx);
  assert.equal(out.status, 303);
  assert.equal((await api(env, c, "/api/apps")).status, 401, "logout ends the session on the server");
});

test("2FA: set up, login needs the code, no replay, recovery code once, others signed out", async () => {
  const env = mkEnv();
  const s = await login(env), other = await login(env);
  assert.equal((await api(env, s, "/api/security/2fa/start", { password: "nope" })).status, 403);
  const st = await api(env, s, "/api/security/2fa/start", { password: env.ADMIN_PASSWORD });
  assert.ok(st.json.qr.startsWith("<svg") && st.json.uri.startsWith("otpauth://totp/"));
  assert.equal((await api(env, s, "/api/security/2fa/confirm", { code: "000000" })).status, 403);
  const secret = st.json.secret.replace(/\s/g, "");
  const conf = await api(env, s, "/api/security/2fa/confirm", { code: await codeNow(secret) });
  assert.equal(conf.json.ok, true);
  assert.equal(conf.json.codes.length, 10);
  assert.ok(!JSON.stringify(env.DB.raw.prepare("SELECT v FROM meta WHERE k='auth'").get()).includes(secret), "secret stored encrypted");
  assert.equal((await api(env, other, "/api/apps")).status, 401, "turning 2FA on signs out the other devices");
  assert.equal((await api(env, s, "/api/apps")).status, 200, "this device stays signed in");

  const form = await (await worker.fetch(new Request(ORIGIN + "/"), env, ctx)).text();
  assert.ok(form.includes('name="code"'), "login form asks for the code");
  assert.equal((await login(env, env.ADMIN_PASSWORD, { ip: "2.2.2.1" })).ok, false, "password alone is not enough");
  assert.ok(env.DB.raw.prepare("SELECT detail FROM audit WHERE action='login-fail' ORDER BY t DESC").get().detail.includes("رمز التحقق خاطئ"));
  const code = await codeNow(secret, 1); // next step: the confirm step was used already
  assert.ok((await login(env, env.ADMIN_PASSWORD, { code, ip: "2.2.2.2" })).ok);
  assert.equal((await login(env, env.ADMIN_PASSWORD, { code, ip: "2.2.2.3" })).ok, false, "a code works once");
  const rc = conf.json.codes[0];
  assert.ok((await login(env, env.ADMIN_PASSWORD, { code: rc.toUpperCase(), ip: "2.2.2.4" })).ok, "recovery code (any case)");
  assert.equal((await login(env, env.ADMIN_PASSWORD, { code: rc, ip: "2.2.2.5" })).ok, false, "recovery code works once");
  assert.equal((await api(env, s, "/api/security")).json.recoveryLeft, 9);

  // turn off: password + code
  assert.equal((await api(env, s, "/api/security/2fa/off", { password: env.ADMIN_PASSWORD, code: "111111" })).status, 403);
  assert.equal((await api(env, s, "/api/security/2fa/off", { password: env.ADMIN_PASSWORD, code: conf.json.codes[1] })).json.ok, true);
  assert.ok((await login(env, env.ADMIN_PASSWORD, { ip: "2.2.2.6" })).ok);
});

test("password change in the panel, then reset by changing the deployed secret", async () => {
  const env = mkEnv();
  const s = await login(env), other = await login(env);
  assert.equal((await api(env, s, "/api/security/password", { password: env.ADMIN_PASSWORD, next: "short" })).json.error, "short");
  assert.equal((await api(env, s, "/api/security/password", { password: "bad", next: "a much longer new passphrase" })).status, 403);
  assert.equal((await api(env, s, "/api/security/password", { password: env.ADMIN_PASSWORD, next: "a much longer new passphrase" })).json.ok, true);
  assert.equal((await api(env, other, "/api/apps")).status, 401, "other sessions ended");
  const stored = env.DB.raw.prepare("SELECT v FROM meta WHERE k='auth'").get().v;
  assert.ok(!stored.includes("a much longer new passphrase") && JSON.parse(stored).pw.iter === 100_000, "PBKDF2, never the text");
  assert.equal((await login(env, env.ADMIN_PASSWORD, { ip: "3.3.3.1" })).ok, false, "the secret's password no longer works");
  assert.ok((await login(env, "a much longer new passphrase", { ip: "3.3.3.2" })).ok);
  // Moh forgot it: a new DASHBOARD_PASSWORD (deploy) resets the panel password
  env.ADMIN_PASSWORD = "brand-new-secret-from-github";
  assert.equal((await login(env, "a much longer new passphrase", { ip: "3.3.3.3" })).ok, false);
  assert.ok((await login(env, "brand-new-secret-from-github", { ip: "3.3.3.4" })).ok);
  assert.ok(env.DB.raw.prepare("SELECT 1 FROM audit WHERE action='auth-reset'").get(), "reset is logged");
});

test("device notes: saved trimmed, audited, searchable, shown with errors and licences", async () => {
  const env = mkEnv();
  const now = Date.now();
  env.DB.raw.prepare("INSERT INTO devices (app,id,first_seen,last_seen,model) VALUES ('fa-iptv','abcdef1234567890',?,?,'SM-S926B')").run(now, now);
  env.DB.raw.prepare("INSERT INTO issues (app,hash,first_seen,last_seen,msg,device) VALUES ('fa-iptv','h1',?,?,'boom','abcdef12')").run(now, now);
  const s = await login(env);
  const r = await api(env, s, "/api/note", { app: "fa-iptv", id: "abcdef1234567890", note: "  جوال   أخي  " });
  assert.deepEqual(r.json, { ok: true, note: "جوال أخي" });
  assert.equal((await api(env, s, "/api/devices?app=fa-iptv&q=" + encodeURIComponent("أخي"))).json.length, 1);
  assert.equal((await api(env, s, "/api/issues?app=fa-iptv")).json[0].note, "جوال أخي");
  assert.ok(env.DB.raw.prepare("SELECT detail FROM audit WHERE action='note'").get().detail.includes("جوال أخي"));
  // blocking keeps the name
  await api(env, s, "/api/block", { app: "fa-iptv", id: "abcdef1234567890", blocked: true, note: "reason" });
  assert.equal(env.DB.raw.prepare("SELECT note FROM devices").get().note, "جوال أخي");
  assert.equal((await api(env, s, "/api/note", { app: "fa-iptv", id: "abcdef1234567890", note: "" })).json.note, null, "empty = removed");
  assert.equal((await api(env, s, "/api/note", { app: "fa-iptv", id: "nope", note: "x" })).json.ok, false);
});

test("user agent summary for the session list", () => {
  assert.equal(uaShort("Mozilla/5.0 (Linux; Android 14; SM-S926B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"), "Chrome · Android");
  assert.equal(uaShort("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0"), "Edge · Windows");
});
