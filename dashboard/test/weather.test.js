// node --test dashboard/test  (no Cloudflare needed: fetch and cache are faked)
import test from "node:test";
import assert from "node:assert/strict";
import { weatherRoute } from "../src/weather.js";

const env = { OWM_API_KEY: "k123" };
const mk = (path, origin = "https://moh-f.github.io", method = "GET") => {
  const url = new URL("https://x.workers.dev" + path);
  return [new Request(url, { method, headers: origin ? { origin } : {} }), url];
};
function memCache() {
  const m = new Map();
  return { match: async (k) => (m.has(k.url) ? new Response(m.get(k.url)) : undefined), put: async (k, r) => m.set(k.url, await r.text()) };
}
function fakeFetch(calls, status = 200) {
  return async (u) => { calls.push(u); return new Response(JSON.stringify({ ok: 1 }), { status }); };
}

test("other origins and missing origin are refused", async () => {
  for (const o of ["https://evil.example", null]) {
    const r = await weatherRoute(...mk("/v1/weather?q=Saarbrucken,DE", o), env, fakeFetch([]), memCache());
    assert.equal(r.status, 403);
    assert.equal(r.headers.get("access-control-allow-origin"), null);
  }
});

test("missing secret → 503", async () => {
  const [req, url] = mk("/v1/weather?q=Saarbrucken,DE");
  assert.equal((await weatherRoute(req, {}, url, fakeFetch([]), memCache())).status, 503);
});

test("bad parameters → 400", async () => {
  for (const q of ["?q=", "?q=a<b>", "?q=Berlin&type=x", "?q=Berlin&lang=../"]) {
    const [req, url] = mk("/v1/weather" + q);
    assert.equal((await weatherRoute(req, env, url, fakeFetch([]), memCache())).status, 400, q);
  }
});

test("proxies with the secret, caches, never returns the key", async () => {
  const calls = [], cache = memCache();
  const [req, url] = mk("/v1/weather?type=forecast&q=Saarbrucken,DE&lang=ar&cnt=5");
  const r = await weatherRoute(req, env, url, fakeFetch(calls), cache);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("access-control-allow-origin"), "https://moh-f.github.io");
  assert.match(calls[0], /api\.openweathermap\.org\/data\/2\.5\/forecast\?q=Saarbrucken%2CDE&units=metric&lang=ar&cnt=5&appid=k123/);
  assert.ok(!(await r.text()).includes("k123"));
  const [req2, url2] = mk("/v1/weather?type=forecast&q=saarbrucken,DE&lang=ar&cnt=5");
  const r2 = await weatherRoute(req2, env, url2, fakeFetch(calls), cache);
  assert.equal(r2.headers.get("x-cache"), "hit");
  assert.equal(calls.length, 1);
});

test("upstream errors are not cached and hide the body", async () => {
  const calls = [], cache = memCache();
  const [req, url] = mk("/v1/weather?q=Saarbrucken,DE");
  const r = await weatherRoute(req, env, url, fakeFetch(calls, 401), cache);
  assert.equal(r.status, 502);
  assert.deepEqual(await r.json(), { error: "upstream", status: 401 });
  await weatherRoute(req, env, url, fakeFetch(calls), cache);
  assert.equal(calls.length, 2);
});

test("preflight from the allowed origin", async () => {
  const r = await weatherRoute(...mk("/v1/weather", "https://moh-f.github.io", "OPTIONS"), env, fakeFetch([]), memCache());
  assert.equal(r.status, 204);
  assert.equal(r.headers.get("access-control-allow-methods"), "GET, OPTIONS");
});
