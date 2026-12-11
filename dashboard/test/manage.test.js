// node --test dashboard/test  (D1 is node:sqlite with the real schema, see d1.js)
import test from "node:test";
import assert from "node:assert/strict";
import { memD1 } from "./d1.js";
import worker from "../src/worker.js";
import { MANAGE } from "../src/manage-page.js";

const ORIGIN = "https://dash.example";
const mkEnv = () => ({ DB: memD1(), ADMIN_PASSWORD: "admin-secret" });
const call = async (env, path, body, { origin = ORIGIN, ip = "1.2.3.4", method = "POST" } = {}) => {
  const headers = { "content-type": "application/json", "cf-connecting-ip": ip };
  if (origin) headers.origin = origin;
  const r = await worker.fetch(new Request(ORIGIN + path, { method, headers, body: method === "POST" ? JSON.stringify(body) : undefined }), env, { waitUntil() {} });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text, headers: r.headers };
};
const b64u = (u) => Buffer.from(u).toString("base64url");
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
const DATA = Buffer.from(rnd(60)).toString("base64");

async function derive(pass, salt) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 1000 }, k, 512));
  return { key: bits.slice(0, 32), proof: b64u(bits.slice(32)) };
}
async function signup(env, user = "moh", pass = "correct horse") {
  const salt = b64u(rnd(16));
  const k = await derive(pass, Buffer.from(salt, "base64url"));
  const r = await call(env, "/v1/mgr/signup", { user, salt, auth: k.proof, data: DATA });
  return { r, salt, auth: k.proof };
}

test("page /m is served with a strict CSP and no external sources", async () => {
  const r = await call(mkEnv(), "/m", null, { method: "GET" });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-security-policy"), /connect-src 'self'/);
  assert.equal(r.headers.get("x-frame-options"), "DENY");
  assert.equal(r.text, MANAGE);
  assert.doesNotMatch(MANAGE, /<script[^>]+src=|https?:\/\/(?!example)[a-z]/i);
});

test("sign up, salt, login, wrong password", async () => {
  const env = mkEnv();
  const { r, salt, auth } = await signup(env);
  assert.equal(r.status, 200);
  assert.equal((await signup(env)).r.status, 409, "same name twice");
  assert.equal((await call(env, "/v1/mgr/salt", { user: "MOH" })).json.salt, salt, "names are case-insensitive");
  const fake = (await call(env, "/v1/mgr/salt", { user: "nobody" })).json.salt;
  assert.match(fake, /^[A-Za-z0-9_-]{22}$/, "unknown names get a salt that looks real");
  assert.equal((await call(env, "/v1/mgr/salt", { user: "nobody" })).json.salt, fake, "and always the same one");
  const ok = await call(env, "/v1/mgr/login", { user: "moh", auth });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.data, DATA);
  assert.deepEqual(ok.json.shares, []);
  assert.equal((await call(env, "/v1/mgr/login", { user: "moh", auth: b64u(rnd(32)) })).status, 401);
  assert.equal((await call(env, "/v1/mgr/login", { user: "nobody", auth })).status, 401);
  // the server keeps neither the proof nor anything readable
  const row = env.DB.raw.prepare("SELECT * FROM mgr").get();
  assert.notEqual(row.auth, auth);
  assert.equal(row.auth.length, 64);
});

test("bad input and other origins are refused", async () => {
  const env = mkEnv();
  const { auth } = await signup(env);
  assert.equal((await call(env, "/v1/mgr/login", { user: "moh", auth }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await call(env, "/v1/mgr/signup", { user: "a", salt: b64u(rnd(16)), auth, data: DATA })).status, 400);
  assert.equal((await call(env, "/v1/mgr/signup", { user: "x<y>", salt: b64u(rnd(16)), auth, data: DATA })).status, 400);
  assert.equal((await call(env, "/v1/mgr/signup", { user: "ok-name", salt: "short", auth, data: DATA })).status, 400);
  assert.equal((await call(env, "/v1/mgr/login", null, { method: "GET" })).status, 405);
});

test("failed logins are throttled per name", async () => {
  const env = mkEnv();
  const { auth } = await signup(env);
  for (let i = 0; i < 10; i++) assert.equal((await call(env, "/v1/mgr/login", { user: "moh", auth: b64u(rnd(32)) }, { ip: "9.9.9." + i })).status, 401);
  assert.equal((await call(env, "/v1/mgr/login", { user: "moh", auth }, { ip: "8.8.8.8" })).status, 429, "even the right password waits");
});

test("sign-ups per address are limited", async () => {
  const env = mkEnv();
  for (let i = 0; i < 5; i++) assert.equal((await signup(env, "user" + i)).r.status, 200);
  assert.equal((await signup(env, "user9")).r.status, 429);
});

test("save with revision check, password change, delete", async () => {
  const env = mkEnv();
  const { auth } = await signup(env);
  const D2 = Buffer.from(rnd(80)).toString("base64");
  assert.equal((await call(env, "/v1/mgr/save", { user: "moh", auth, rev: 1, data: D2 })).json.rev, 2);
  const stale = await call(env, "/v1/mgr/save", { user: "moh", auth, rev: 1, data: DATA });
  assert.equal(stale.status, 409);
  assert.deepEqual(stale.json, { rev: 2, data: D2 });
  const salt = b64u(rnd(16)), k = await derive("new password!", Buffer.from(salt, "base64url"));
  assert.equal((await call(env, "/v1/mgr/pass", { user: "moh", auth, salt, newAuth: k.proof, data: DATA })).status, 200);
  assert.equal((await call(env, "/v1/mgr/login", { user: "moh", auth })).status, 401, "old password is gone");
  assert.equal((await call(env, "/v1/mgr/login", { user: "moh", auth: k.proof })).json.data, DATA);
  assert.equal((await call(env, "/v1/mgr/salt", { user: "moh" })).json.salt, salt);
  await call(env, "/v1/share/new", { user: "moh", auth: k.proof, id: b64u(rnd(16)), sauth: b64u(rnd(32)), data: DATA });
  assert.equal((await call(env, "/v1/mgr/delete", { user: "moh", auth: k.proof })).status, 200);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) n FROM mgr").get().n, 0);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) n FROM share").get().n, 0, "its links are gone too");
});

test("personal links: only managers create, password proof opens, owner revokes", async () => {
  const env = mkEnv();
  const { auth } = await signup(env);
  const other = (await signup(env, "reseller2")).auth;
  const id = b64u(rnd(16)), key = rnd(32);
  const s = await derive("link-pass", key);
  assert.equal((await call(env, "/v1/share/new", { user: "moh", auth: b64u(rnd(32)), id, sauth: s.proof, data: DATA })).status, 401);
  assert.equal((await call(env, "/v1/share/new", { user: "moh", auth, id, sauth: s.proof, data: DATA })).status, 200);
  assert.equal((await call(env, "/v1/share/new", { user: "moh", auth, id, sauth: s.proof, data: DATA })).status, 409);
  const open = await call(env, "/v1/share/open", { id, proof: s.proof });
  assert.equal(open.status, 200);
  assert.equal(open.json.data, DATA);
  assert.equal((await call(env, "/v1/share/open", { id, proof: (await derive("wrong", key)).proof })).status, 401);
  const login = await call(env, "/v1/mgr/login", { user: "moh", auth });
  assert.equal(login.json.shares.length, 1);
  assert.ok(login.json.shares[0].used > 0, "last use is shown to the manager");
  // another manager cannot revoke it
  await call(env, "/v1/share/del", { user: "reseller2", auth: other, id });
  assert.equal((await call(env, "/v1/share/open", { id, proof: s.proof })).status, 200);
  await call(env, "/v1/share/del", { user: "moh", auth, id });
  assert.equal((await call(env, "/v1/share/open", { id, proof: s.proof })).status, 404);
});

test("guessing a link password is throttled", async () => {
  const env = mkEnv();
  const { auth } = await signup(env);
  const id = b64u(rnd(16)), s = await derive("link-pass", rnd(32));
  await call(env, "/v1/share/new", { user: "moh", auth, id, sauth: s.proof, data: DATA });
  for (let i = 0; i < 10; i++) assert.equal((await call(env, "/v1/share/open", { id, proof: b64u(rnd(32)) }, { ip: "7.7.7." + i })).status, 401);
  assert.equal((await call(env, "/v1/share/open", { id, proof: s.proof }, { ip: "6.6.6.6" })).status, 429);
});
