// node --test dashboard/test  (D1 is node:sqlite with the real schema, see d1.js)
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { memD1 } from "./d1.js";
import worker from "../src/worker.js";
import { pubId, normCode } from "../src/license.js";

const ORIGIN = "https://dash.example";
const DAY = 86_400_000;
const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const PRIV = Buffer.from(await crypto.subtle.exportKey("pkcs8", kp.privateKey)).toString("base64");
const mkEnv = (key = true) => ({ DB: memD1(), ADMIN_PASSWORD: "admin-secret", ...(key ? { LIC_PRIVATE_KEY: PRIV } : {}) });
const fpOf = (s) => createHash("sha256").update(s).digest("hex");

async function call(env, path, body, { method = "POST", cookie, ip = "1.2.3.4" } = {}) {
  const headers = { "content-type": "application/json", "cf-connecting-ip": ip, "sec-fetch-site": "same-origin" };
  if (cookie) { headers.cookie = cookie.cookie; headers["x-csrf"] = cookie.csrf; }
  const r = await worker.fetch(new Request(ORIGIN + path, { method, headers, body: method === "POST" ? JSON.stringify(body) : undefined }), env, { waitUntil() {} });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, headers: r.headers };
}
async function login(env) {
  const f = new FormData(); f.set("password", "admin-secret");
  const r = await worker.fetch(new Request(ORIGIN + "/login", { method: "POST", body: f, headers: { "sec-fetch-site": "same-origin" } }), env, { waitUntil() {} });
  const c = r.headers.get("set-cookie").split(";")[0];
  const page = await (await worker.fetch(new Request(ORIGIN + "/", { headers: { cookie: c } }), env, { waitUntil() {} })).text();
  return { cookie: c, csrf: page.match(/const CSRF="([0-9a-f]+)"/)[1] };
}
const admin = (env, cookie, path, body) => call(env, path + (path.includes("?") ? "&" : "?") + "app=fa-iptv", body, { cookie, method: body ? "POST" : "GET" });
const check = (env, fp, extra = {}) => call(env, "/v1/lic/check", { app: "fa-iptv", fp, platform: "tizen", model: "UE50MU6170", ver: "1.10.0", ...extra });

async function verify(token) {
  const [p, s] = token.split(".");
  const text = Buffer.from(p, "base64url");
  return crypto.subtle.verify({ name: "Ed25519" }, kp.publicKey, Buffer.from(s, "base64url"), text);
}

test("system switched off: every device gets a signed 'off' token, a trial still starts", async () => {
  const env = mkEnv(); const fp = fpOf("tv");
  const r = await check(env, fp);
  assert.equal(r.status, 200);
  assert.equal(r.json.st, "off");
  assert.equal(r.json.pub, pubId(fp));
  assert.match(r.json.pub, /^FA-[0-9A-F]{4}-[0-9A-F]{4}$/);
  assert.ok(await verify(r.json.token));
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
});

test("without the signing key the server says so (503) instead of an unsigned answer", async () => {
  const r = await check(mkEnv(false), fpOf("x"));
  assert.equal(r.status, 503);
  assert.equal(r.json.error, "nokey");
});

test("bad input is refused", async () => {
  const env = mkEnv();
  assert.equal((await call(env, "/v1/lic/check", { app: "fa-iptv", fp: "abc" })).status, 400);
  assert.equal((await call(env, "/v1/lic/check", { app: "FA IPTV", fp: fpOf("a") })).status, 400);
  assert.equal((await call(env, "/v1/lic/check", null, { method: "GET" })).status, 405);
});

test("trial: 7 days, bound to the fingerprint, reinstall does not restart it, token is tamper-proof", async () => {
  const env = mkEnv(); const ck = await login(env);
  assert.equal((await admin(env, ck, "/api/lic/config", { on: true })).json.config.trialDays, 7);
  const fp = fpOf("phone");
  const a = await check(env, fp);
  assert.equal(a.json.st, "trial");
  assert.ok(Math.abs(a.json.exp - (Date.now() + 7 * DAY)) < 5000);
  // same device again (reinstall): same end
  env.DB.raw.prepare("UPDATE lic_device SET trial_end = ?").run(Date.now() - 1000);
  const b = await check(env, fp);
  assert.equal(b.json.st, "expired");
  assert.ok(await verify(b.json.token));
  // changing the payload breaks the signature
  const [p, s] = b.json.token.split(".");
  const fake = JSON.parse(Buffer.from(p, "base64url")); fake.st = "active";
  assert.equal(await verify(Buffer.from(JSON.stringify(fake)).toString("base64url") + "." + s), false);
});

test("fallback fingerprint: a changed main fingerprint keeps the device (and its trial)", async () => {
  const env = mkEnv(); const ck = await login(env);
  await admin(env, ck, "/api/lic/config", { on: true });
  const fp1 = fpOf("widevine-1"), fp2 = fpOf("widevine-2"), alt = fpOf("android-id");
  const a = await check(env, fp1, { alt });
  const b = await check(env, fp2, { alt });
  assert.equal(b.json.fp, fp2);
  assert.equal(b.json.exp, a.json.exp);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM lic_device").get().n, 1);
});

test("codes: made in the panel, redeemed once, licence starts after the trial, typing mistakes forgiven", async () => {
  const env = mkEnv(); const ck = await login(env);
  await admin(env, ck, "/api/lic/config", { on: true });
  const made = await admin(env, ck, "/api/lic/codes", { n: 2, days: 365, batch: "shop-1" });
  assert.equal(made.json.codes.length, 2);
  assert.match(made.json.codes[0], /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  const fp = fpOf("tablet");
  const t = await check(env, fp);
  const typed = made.json.codes[0].toLowerCase().replace(/-/g, " ");
  const r = await call(env, "/v1/lic/redeem", { app: "fa-iptv", fp, code: typed });
  assert.equal(r.status, 200);
  assert.equal(r.json.st, "active");
  assert.ok(Math.abs(r.json.exp - (t.json.exp + 365 * DAY)) < 5000, "no trial day is lost");
  assert.match(r.json.key, /^[0-9A-Z]{16}$/);
  // second use (other device) fails
  assert.equal((await call(env, "/v1/lic/redeem", { app: "fa-iptv", fp: fpOf("other"), code: made.json.codes[0] })).status, 409);
  // second code on the same device extends
  const r2 = await call(env, "/v1/lic/redeem", { app: "fa-iptv", fp, code: made.json.codes[1] });
  assert.ok(Math.abs(r2.json.exp - (r.json.exp + 365 * DAY)) < 5000);
  const list = await admin(env, ck, "/api/lic/codes");
  assert.deepEqual([list.json.batches[0].n, list.json.batches[0].used], [2, 2]);
  assert.equal(normCode("i0-lo u"), "1010V");
});

test("wrong codes are throttled per address", async () => {
  const env = mkEnv();
  for (let i = 0; i < 10; i++) assert.equal((await call(env, "/v1/lic/redeem", { app: "fa-iptv", fp: fpOf("z"), code: "AAAA-BBBB-CCCC" })).status, 404);
  assert.equal((await call(env, "/v1/lic/redeem", { app: "fa-iptv", fp: fpOf("z"), code: "AAAA-BBBB-CCCC" })).status, 429);
  assert.equal((await call(env, "/v1/lic/redeem", { app: "fa-iptv", fp: fpOf("z"), code: "AAAA-BBBB-CCCC" }, { ip: "5.6.7.8" })).status, 404);
});

test("moving a licence: key moves it, old device loses it, 2 moves a year, a request opens one more", async () => {
  const env = mkEnv(); const ck = await login(env);
  await admin(env, ck, "/api/lic/config", { on: true });
  const [c] = (await admin(env, ck, "/api/lic/codes", { n: 1, days: 365 })).json.codes;
  const old = fpOf("old-tv");
  await check(env, old);
  const key = (await call(env, "/v1/lic/redeem", { app: "fa-iptv", fp: old, code: c })).json.key;
  const devs = [fpOf("new-1"), fpOf("new-2"), fpOf("new-3")];
  for (const f of devs) await check(env, f);
  assert.equal((await call(env, "/v1/lic/transfer", { app: "fa-iptv", fp: devs[0], key })).json.st, "active");
  assert.equal((await check(env, old)).json.st, "trial", "the old device is back to its own (running) trial");
  assert.equal((await call(env, "/v1/lic/transfer", { app: "fa-iptv", fp: devs[1], key })).json.st, "active");
  const lim = await call(env, "/v1/lic/transfer", { app: "fa-iptv", fp: devs[2], key });
  assert.equal(lim.status, 403);
  assert.equal(lim.json.limit, 2);
  // the new device asks Moh, he says yes, the move works
  const q = await call(env, "/v1/lic/request", { app: "fa-iptv", fp: devs[1], kind: "transfer", msg: "TV broke" });
  assert.ok(q.json.ok);
  const ov = await admin(env, ck, "/api/lic/overview");
  assert.equal(ov.json.counts.requests, 1);
  assert.equal(ov.json.requests[0].pub, pubId(devs[1]));
  assert.equal(ov.json.requests[0].fp, undefined, "the panel never shows full fingerprints");
  await admin(env, ck, "/api/lic/answer", { id: q.json.id, ok: true });
  assert.equal((await call(env, "/v1/lic/transfer", { app: "fa-iptv", fp: devs[2], key })).json.st, "active");
  assert.equal((await call(env, "/v1/lic/transfer", { app: "fa-iptv", fp: devs[2], key: "WRONGKEY00000000" })).status, 404);
});

test("trial extension: asked from the app, granted in the panel; or given directly by public id", async () => {
  const env = mkEnv(); const ck = await login(env);
  await admin(env, ck, "/api/lic/config", { on: true, trialDays: 7 });
  const fp = fpOf("friend");
  const t0 = (await check(env, fp)).json.exp;
  const q = await call(env, "/v1/lic/request", { app: "fa-iptv", fp, kind: "trial" });
  assert.ok((await call(env, "/v1/lic/request", { app: "fa-iptv", fp, kind: "trial" })).json.already);
  await admin(env, ck, "/api/lic/answer", { id: q.json.id, ok: true, days: 3 });
  const t1 = (await check(env, fp)).json.exp;
  assert.ok(Math.abs(t1 - (t0 + 3 * DAY)) < 5000);
  const pub = pubId(fp).toLowerCase().replace(/-/g, " ");
  await admin(env, ck, "/api/lic/trial", { pub, days: 7 });
  assert.ok(Math.abs((await check(env, fp)).json.exp - (t1 + 7 * DAY)) < 5000);
  assert.equal((await call(env, "/v1/lic/request", { app: "fa-iptv", fp: fpOf("unknown"), kind: "trial" })).status, 404);
});

test("panel: owner licence, block, revoke, device details and search", async () => {
  const env = mkEnv(); const ck = await login(env);
  await admin(env, ck, "/api/lic/config", { on: true });
  const fp = fpOf("moh-tv");
  await check(env, fp);
  const pub = pubId(fp);
  const g = await admin(env, ck, "/api/lic/grant", { pub, source: "owner" });
  assert.equal((await check(env, fp)).json.plan, "owner");
  await admin(env, ck, "/api/lic/block", { pub, blocked: true });
  assert.equal((await check(env, fp)).json.st, "blocked");
  await admin(env, ck, "/api/lic/block", { pub, blocked: false });
  await admin(env, ck, "/api/lic/revoke", { id: g.json.id });
  assert.equal((await check(env, fp)).json.st, "trial");
  const det = await admin(env, ck, "/api/lic/device?pub=" + pub);
  assert.equal(det.json.device.pub, pub);
  assert.ok(det.json.events.length >= 3);
  const s = await admin(env, ck, "/api/lic/devices?q=" + pub);
  assert.equal(s.json.devices.length, 1);
  assert.equal((await admin(env, ck, "/api/lic/devices?q=UE50")).json.devices.length, 1);
  // not logged in
  assert.equal((await call(env, "/api/lic/overview?app=fa-iptv", null, { method: "GET" })).status, 401);
});

test("expired licence: grace days first, then expired", async () => {
  const env = mkEnv(); const ck = await login(env);
  await admin(env, ck, "/api/lic/config", { on: true, graceDays: 7 });
  const fp = fpOf("late");
  await check(env, fp);
  await admin(env, ck, "/api/lic/grant", { pub: pubId(fp), days: 30 });
  env.DB.raw.prepare("UPDATE lic_device SET trial_end = 0").run();
  env.DB.raw.prepare("UPDATE license SET end = ?").run(Date.now() - 2 * DAY);
  assert.equal((await check(env, fp)).json.st, "grace");
  env.DB.raw.prepare("UPDATE license SET end = ?").run(Date.now() - 8 * DAY);
  assert.equal((await check(env, fp)).json.st, "expired");
});
