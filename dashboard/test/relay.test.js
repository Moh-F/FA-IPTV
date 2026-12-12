// node --test dashboard/test  : the relay of the temporary codes (sync.js) and its guess throttle
import test from "node:test";
import assert from "node:assert/strict";
import { memD1 } from "./d1.js";
import worker from "../src/worker.js";

const ORIGIN = "https://dash.example";
const mkEnv = () => ({ DB: memD1(), ADMIN_PASSWORD: "admin-secret" });
const call = async (env, path, { method = "GET", body, ip = "1.2.3.4" } = {}) => {
  const r = await worker.fetch(new Request(ORIGIN + path, { method, headers: { "content-type": "application/json", "cf-connecting-ip": ip }, body: body ? JSON.stringify(body) : undefined }), env, { waitUntil() {} });
  return { status: r.status, json: await r.json().catch(() => null) };
};
const id = (n) => "a".repeat(40) + String(n).padStart(24, "0");
const DATA = Buffer.from("x".repeat(40)).toString("base64");

test("relay: read once", async () => {
  const env = mkEnv();
  assert.equal((await call(env, "/v1/relay/" + id(1), { method: "PUT", body: { data: DATA } })).status, 200);
  const r = await call(env, "/v1/relay/" + id(1));
  assert.equal(r.status, 200);
  assert.equal(r.json.data, DATA);
  assert.equal((await call(env, "/v1/relay/" + id(1))).status, 204);
});

test("relay: a device waiting on its own id is never throttled", async () => {
  const env = mkEnv();
  for (let i = 0; i < 100; i++) assert.equal((await call(env, "/v1/relay/" + id(7))).status, 204);
  await call(env, "/v1/relay/" + id(7), { method: "PUT", body: { data: DATA } });
  assert.equal((await call(env, "/v1/relay/" + id(7))).status, 200);
});

test("relay: guessing many codes from one address gets 429, other addresses are not affected", async () => {
  const env = mkEnv();
  await call(env, "/v1/relay/" + id(999), { method: "PUT", body: { data: DATA } });
  for (let i = 0; i < 30; i++) assert.equal((await call(env, "/v1/relay/" + id(i + 100))).status, 204);
  assert.equal((await call(env, "/v1/relay/" + id(500))).status, 429, "31st different empty id");
  assert.equal((await call(env, "/v1/relay/" + id(999))).status, 429, "even the right guess is refused now");
  assert.equal((await call(env, "/v1/relay/" + id(999), { ip: "5.6.7.8" })).status, 200, "another address reads it");
});
