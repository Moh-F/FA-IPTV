// node --test dashboard/test  — GitHub data: token from the panel, ETag cache, rate limit, kept data, friendly errors
import test from "node:test";
import assert from "node:assert/strict";
import { memD1 } from "./d1.js";
import worker, { computeAlerts } from "../src/worker.js";
import { refreshGithub, ghToken, explain } from "../src/github.js";

const APPS = { a: { repo: "O/A" }, b: { repo: "O/B" } };
const mkEnv = () => ({ DB: memD1(), ADMIN_PASSWORD: "admin-secret-long-1", AUTH_SECRET: "test-auth-secret" });
const ctx = { waitUntil() {} };
const TOKEN = "github_pat_" + "A1b2C3d4E5".repeat(6);

/** fake GitHub: mode "ok" | "rate" | "auth"; counts calls, answers 304 for a known ETag */
function fakeGithub() {
  const g = { mode: "ok", calls: [], auth: [] };
  globalThis.fetch = async (url, opt = {}) => {
    const u = String(url), h = opt.headers || {};
    g.calls.push(u); g.auth.push(h.authorization || null);
    const rate = { "x-ratelimit-limit": h.authorization ? "5000" : "60", "x-ratelimit-remaining": g.mode === "rate" ? "0" : "42", "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 1800) };
    if (u.endsWith("/rate_limit")) return h.authorization === "Bearer " + TOKEN
      ? new Response(JSON.stringify({ resources: { core: { limit: 5000, remaining: 4999 } } }), { headers: rate })
      : new Response("{}", { status: 401 });
    if (g.mode === "rate") return new Response('{"message":"API rate limit exceeded for 1.2.3.4."}', { status: 403, headers: rate });
    if (g.mode === "auth") return new Response('{"message":"Bad credentials"}', { status: 401, headers: rate });
    const etag = '"' + u.length + '"';
    if (h["if-none-match"] === etag) return new Response(null, { status: 304, headers: rate });
    let body;
    if (u.includes("/releases")) body = [{ tag_name: "v1.2.0", name: "v1.2.0", published_at: "2026-12-01T00:00:00Z", html_url: "x", assets: [{ download_count: 7 }] }];
    else if (u.includes("/actions/runs")) body = { workflow_runs: [{ name: "CI", event: "push", status: "completed", conclusion: "success", created_at: "2026-12-01T00:00:00Z", html_url: "y", id: 1 }] };
    else body = [{ number: 5, title: "PR", html_url: "z", draft: false, created_at: "2026-12-01T00:00:00Z" }];
    return new Response(JSON.stringify(body), { headers: { ...rate, etag } });
  };
  return g;
}

test("fetches all apps, then uses ETags (304 keeps the data)", async () => {
  const env = mkEnv(), g = fakeGithub();
  const v = await refreshGithub(env, APPS);
  assert.equal(v.problem, null);
  assert.equal(g.calls.length, 6);
  assert.equal(v.apps.a.release.ver, "1.2.0");
  assert.equal(v.apps.b.prs[0].n, 5);
  assert.ok(v.okAt);
  const v2 = await refreshGithub(env, APPS);
  assert.equal(v2.apps.a.release.ver, "1.2.0", "304 answer → cached data");
  assert.equal(v2.apps.b.ci[0].name, "CI");
  assert.equal(v2.rate.remaining, 42);
});

test("rate limit: stops early, keeps last good data, waits for the reset, friendly text", async () => {
  const env = mkEnv(), g = fakeGithub();
  await refreshGithub(env, APPS);
  g.mode = "rate"; g.calls.length = 0;
  const v = await refreshGithub(env, APPS);
  assert.equal(v.problem, "rate");
  assert.equal(g.calls.length, 3, "the second app is not asked any more");
  assert.equal(v.apps.a.release.ver, "1.2.0", "last good data kept");
  assert.equal(v.apps.b.prs[0].n, 5);
  assert.ok(v.until > Date.now());
  assert.match(v.errors[0], /60 طلباً/);
  assert.ok(!v.errors[0].includes("403"), "no raw status list");
  g.calls.length = 0;
  const v2 = await refreshGithub(env, APPS);
  assert.equal(g.calls.length, 0, "inside the window nobody is asked");
  assert.equal(v2.problem, "rate");
  // the refresh button still tries
  await refreshGithub(env, APPS, { manual: true });
  assert.equal(g.calls.length, 3);
});

test("token from the panel: checked, sealed, never returned, used for requests", async () => {
  const env = mkEnv(), g = fakeGithub();
  // log in like the panel does
  const f = new FormData(); f.set("password", env.ADMIN_PASSWORD);
  const lr = await worker.fetch(new Request("https://d.example/login", { method: "POST", body: f, headers: { "sec-fetch-site": "same-origin", "cf-connecting-ip": "1.1.1.1" } }), env, ctx);
  const cookie = "__Host-s=" + lr.headers.get("set-cookie").match(/__Host-s=([A-Za-z0-9_-]{43})/)[1];
  const page = await (await worker.fetch(new Request("https://d.example/", { headers: { cookie } }), env, ctx)).text();
  const csrf = page.match(/const CSRF="([0-9a-f]+)"/)[1];
  const post = async (path, body) => {
    const r = await worker.fetch(new Request("https://d.example" + path, { method: "POST", body: JSON.stringify(body || {}),
      headers: { cookie, "x-csrf": csrf, "sec-fetch-site": "same-origin", "content-type": "application/json" } }), env, ctx);
    return { status: r.status, json: await r.json() };
  };
  assert.equal((await post("/api/github/token", { token: "hello" })).json.error, "format");
  assert.equal((await post("/api/github/token", { token: "github_pat_" + "Z".repeat(60) })).json.error, "bad");
  const ok = await post("/api/github/token", { token: TOKEN });
  assert.equal(ok.json.ok, true);
  const row = env.DB.raw.prepare("SELECT v FROM meta WHERE k = 'ghtoken'").get();
  assert.ok(!row.v.includes(TOKEN), "stored sealed, not as text");
  assert.equal((await ghToken(env)).token, TOKEN);
  const ov = await (await worker.fetch(new Request("https://d.example/api/overview", { headers: { cookie } }), env, ctx)).text();
  assert.ok(!ov.includes(TOKEN) && ov.includes('"tokenHint":"' + TOKEN.slice(-4) + '"'), "only the last 4 characters reach the page");
  g.auth.length = 0;
  await refreshGithub(env, APPS);
  assert.ok(g.auth.every((x) => x === "Bearer " + TOKEN));
  // removed
  assert.equal((await post("/api/github/token", { token: "" })).json.removed, true);
  assert.equal(await ghToken(env), null);
  const audit = env.DB.raw.prepare("SELECT COUNT(*) n FROM audit WHERE action = 'github-token'").get();
  assert.equal(audit.n, 2);
});

test("a rejected token is a warning; old data alone is not an alert", async () => {
  const env = mkEnv(), g = fakeGithub();
  env.GITHUB_TOKEN = TOKEN;
  await refreshGithub(env, APPS);
  g.mode = "auth";
  const v = await refreshGithub(env, APPS);
  assert.equal(v.problem, "auth");
  assert.match(v.errors[0], /مرفوض/);
  const now = Date.now();
  const al = (gh) => computeAlerts([], [], { github: gh, cron: { at: now }, twofa: true }, now).filter((a) => a.key === "gh-err");
  assert.equal(al({ at: now, okAt: now - 3600_000, problem: "auth", errors: v.errors })[0].sev, "warn");
  assert.equal(al({ at: now, okAt: now - 3600_000, problem: "rate", errors: ["x"] }).length, 0, "data from 1 h ago: no alert");
  assert.equal(al({ at: now, okAt: now - 5 * 3600_000, problem: "rate", errors: ["x"] }).length, 1);
  assert.equal(al({ at: now, okAt: now, problem: null, errors: [] }).length, 0);
});

test("explain: texts for every problem", () => {
  const now = Date.now();
  assert.match(explain("rate", { authed: true, until: now + 10 * 60_000, now }), /10 د/);
  assert.match(explain("missing", { repos: ["O/X"] }), /O\/X/);
  assert.ok(explain("other").length > 10);
});
