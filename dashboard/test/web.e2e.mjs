// Browser test of /w/test (FA IPTV in a web browser, step 1) against the real Worker and a fake Xtream server.
// Media is made with ffmpeg: HLS (fMP4 VP9 + Opus, which open-source Chromium plays), a WebM movie, and an
// H.264/AAC .ts that this Chromium cannot decode (checks the "format not supported" path).
// player_api.php sends no CORS header, so the page must use the /v1/xc relay. Needs Playwright + Chromium + ffmpeg:
//   node dashboard/test/web.e2e.mjs
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { memD1 } from "./d1.js";
import worker from "../src/worker.js";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

// ---------------------------------------------------------------- media
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fa-web-"));
const ff = (...a) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...a], { cwd: dir });
const SRC = ["-f", "lavfi", "-i", "testsrc=size=320x180:rate=25", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000", "-t", "8"];
ff(...SRC, "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "300k", "-g", "50", "-c:a", "libopus", "-f", "hls", "-hls_time", "2",
  "-hls_segment_type", "fmp4", "-hls_playlist_type", "vod", "-hls_fmp4_init_filename", "init.mp4", "-hls_segment_filename", "seg%d.m4s", "live.m3u8");
ff(...SRC, "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "300k", "-c:a", "libopus", "movie.webm");
ff(...SRC, "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", "-f", "mpegts", "live.ts");

// ---------------------------------------------------------------- fake Xtream server (plain http, like most)
const USER = "mohuser", PASS = "s3cretpw";
let apiHits = 0, streamHits = [];
const xc = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const send = (code, body, type, cors) => { res.writeHead(code, { "content-type": type, ...(cors ? { "access-control-allow-origin": "*" } : {}) }); res.end(body); };
  if (u.pathname === "/player_api.php") {
    apiHits++;
    if (u.searchParams.get("username") !== USER || u.searchParams.get("password") !== PASS) return send(200, JSON.stringify({ user_info: { auth: 0 } }), "application/json");
    const a = u.searchParams.get("action") || "";
    const out = {
      "": { user_info: { auth: 1, status: "Active", exp_date: "1893456000", max_connections: "2", active_cons: "0" }, server_info: { url: "127.0.0.1", port: String(xc.address().port), https_port: "", server_protocol: "http" } },
      get_live_categories: [{ category_id: "1", category_name: "News" }],
      get_live_streams: [{ stream_id: 99, name: "##### Account Information #####" }, { stream_id: 11, name: "Test HLS" }, { stream_id: 12, name: "Test TS" }, { stream_id: 13, name: "No CORS" }],
      get_vod_categories: [{ category_id: "5", category_name: "Films" }],
      get_vod_streams: [{ stream_id: 7, name: "Test movie", container_extension: "webm" }],
    }[a];
    return send(200, JSON.stringify(out ?? []), "application/json"); // no CORS: the browser must go through /v1/xc
  }
  if (u.pathname === "/list.m3u") return send(200, "#EXTM3U\n#EXTINF:-1,M3U HLS\nhttp://127.0.0.1:" + xc.address().port + "/live/" + USER + "/" + PASS + "/11.m3u8\n", "audio/x-mpegurl"); // a usual type for lists
  const m = u.pathname.match(/^\/(live|movie)\/([^/]+)\/([^/]+)\/(\d+)\.(\w+)$/);
  const seg = u.pathname.match(/^\/live\/[^/]+\/[^/]+\/((init\.mp4)|(seg\d+\.m4s))$/);
  if (seg) return send(200, fs.readFileSync(path.join(dir, seg[1])), "video/mp4", true);
  if (m && m[2] === USER && m[3] === PASS) {
    streamHits.push(m[1] + "/" + m[4] + "." + m[5]);
    if (m[5] === "m3u8") return send(200, fs.readFileSync(path.join(dir, "live.m3u8"), "utf8"), "application/vnd.apple.mpegurl", m[4] !== "13");
    if (m[5] === "ts") return send(200, fs.readFileSync(path.join(dir, "live.ts")), "video/mp2t", true);
    if (m[5] === "webm") return send(200, fs.readFileSync(path.join(dir, "movie.webm")), "video/webm", true);
  }
  send(404, "no", "text/plain");
});
await new Promise((r) => xc.listen(0, "127.0.0.1", r));
const XC = "http://127.0.0.1:" + xc.address().port;

// ---------------------------------------------------------------- Worker
const env = { DB: memD1(), ADMIN_PASSWORD: "x", XC_ALLOW_LOCAL: "1" };
let relayHits = 0;
const srv = http.createServer(async (req, res) => {
  if (req.url.startsWith("/v1/xc")) relayHits++;
  const r = await worker.fetch(new Request("http://127.0.0.1:" + srv.address().port + req.url, { method: req.method, headers: req.headers }), env, { waitUntil() {} });
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const BASE = "http://127.0.0.1:" + srv.address().port;

// ---------------------------------------------------------------- browser (players from npm instead of jsDelivr)
const lib = { "hls.js": "dist/hls.min.js", "mpegts.js": "dist/mpegts.js" };
const browser = await chromium.launch();
const ctx = await browser.newContext({ locale: "ar", deviceScaleFactor: process.env.SHOT ? 2 : 1 });
ctx.setDefaultTimeout(90000);
await ctx.route("https://cdn.jsdelivr.net/**", (route) => {
  const m = route.request().url().match(/npm\/([^@]+)@[^/]+\/(.+)$/);
  const file = require.resolve(m[1] + "/package.json").replace(/package\.json$/, "") + m[2];
  route.fulfill({ status: 200, contentType: "application/javascript", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(file) });
});
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const rows = () => page.evaluate(() => window.__probe.res().map((r) => r.st + " " + r.t + " | " + r.d));
const idle = () => page.waitForFunction(() => !document.getElementById("go").disabled && document.getElementById("resCard").hidden === false);

await page.goto(BASE + "/w/test");
assert.equal(await page.locator("h1").textContent(), "فحص FA IPTV في المتصفح");
const can = await page.evaluate(() => window.__probe.CAN);
assert.ok(can.hlsjs && can.mpegts, "players loaded with integrity check");

// wrong password
await page.fill("#url", XC); await page.fill("#user", USER); await page.fill("#pass", "nope");
await page.click("#go"); await idle();
assert.ok((await rows()).some((r) => r.startsWith("err اسم المستخدم أو كلمة المرور غير صحيحة")), (await rows()).join("\n"));

// full get.php link fills user and password, then the whole probe
await page.fill("#user", ""); await page.fill("#pass", "");
await page.fill("#url", XC + "/get.php?username=" + USER + "&password=" + PASS + "&type=m3u_plus");
streamHits = []; relayHits = 0;
await page.click("#go"); await idle();
let R = await rows();
console.log(R.join("\n"));
assert.equal(await page.inputValue("#user"), USER);
assert.equal(await page.inputValue("#url"), XC, "the password does not stay visible in the link field");
assert.ok(relayHits >= 4, "lists via /v1/xc (no CORS on player_api.php)");
assert.ok(R.some((r) => r.startsWith("ok الاشتراك: Active")), "login row");
assert.ok(R.some((r) => /عبر خادم FA IPTV/.test(r)), "relay named");
const hlsOk = R.find((r) => /^ok قناة «Test HLS» · HLS .*http :\d+: تعمل/.test(r));
assert.ok(hlsOk, "HLS plays over the plain http base");
assert.match(hlsOk, /320×180/);
assert.match(hlsOk, /vp09|vp9/i);
assert.match(hlsOk, /الصوت يعمل/);
assert.ok(R.some((r) => /^ok فيلم «Test movie» .*: يعمل/.test(r)), "movie plays");
assert.ok(R.some((r) => /^err فيلم «Test movie» .*https :\d+: لا يعمل \| لا يوجد رد/.test(r)), "unreachable https movie is not called a format problem");
assert.ok(R.some((r) => /^err قناة «Test HLS» · HLS .*https :\d+: لا تعمل \| لا يوجد رد على هذا العنوان/.test(r)), "https variant tried and explained");
assert.ok(streamHits.includes("live/11.m3u8") && streamHits.includes("movie/7.webm"));
assert.equal(await page.locator("#verdict").textContent(), "اشتراكك يعمل في هذا المتصفح");
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true }); // SHOT=/path.png for a picture

// .ts with H.264 in a browser without H.264 → explained as unsupported format
await page.selectOption("#ch", "12");
await page.click("#tryCh"); await page.waitForFunction(() => !document.getElementById("tryCh").disabled);
R = await rows();
assert.ok(R.some((r) => /^err قناة «Test TS» · MPEG-TS .*http :\d+: لا تعمل \| الصيغة أو الترميز غير مدعوم/.test(r)) || R.some((r) => /^ok قناة «Test TS» · MPEG-TS/.test(r)), R.join("\n"));

// a server that answers but sends no CORS header: hls.js cannot read it
await page.selectOption("#ch", "13");
await page.click("#tryCh"); await page.waitForFunction(() => !document.getElementById("tryCh").disabled);
R = await rows();
assert.ok(R.some((r) => /^err قناة «No CORS» · HLS .*http :\d+: لا تعمل \| السيرفر يرد لكنه لا يسمح/.test(r)), R.join("\n"));

// copied report: no address, user or password
const rep = await page.evaluate(() => window.__probe.report());
assert.ok(!rep.includes(USER) && !rep.includes(PASS) && !rep.includes("127.0.0.1"), rep);
assert.ok(rep.includes("Test HLS"));

// M3U list (served as audio/x-mpegurl, like most panels)
await page.fill("#url", XC + "/list.m3u");
await page.dispatchEvent("#url", "change");
assert.equal(await page.isHidden("#xcFields"), true);
await page.click("#go"); await idle();
R = await rows();
assert.ok(R.some((r) => r.startsWith("ok القائمة: 1 عنصر")), R.join("\n"));
assert.ok(R.some((r) => /^ok «M3U HLS» · HLS .*: تعمل/.test(r)), R.join("\n"));

// the relay refuses video
const v = await page.evaluate(async (u) => (await fetch("/v1/xc?u=" + encodeURIComponent(u))).status, XC + "/live/" + USER + "/" + PASS + "/12.ts");
assert.equal(v, 400);

assert.deepEqual(errors, []);
await browser.close();

// ---------------------------------------------------------------- https page, http-only provider (the usual case)
// The page is served over https (self-signed) and the provider is a real host name (iptv.test → 127.0.0.1),
// because Chrome treats http://127.0.0.1 as trustworthy and would not block it.
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=dash.test", "-days", "1", "-keyout", "k.pem", "-out", "c.pem"], { cwd: dir, stdio: "ignore" });
const https = await import("node:https");
const tls = https.createServer({ key: fs.readFileSync(path.join(dir, "k.pem")), cert: fs.readFileSync(path.join(dir, "c.pem")) }, (req, res) => srv.emit("request", req, res));
await new Promise((r) => tls.listen(0, "127.0.0.1", r));
const realFetch = globalThis.fetch; // the Worker's relay resolves iptv.test like the browser does
globalThis.fetch = (u, o) => realFetch(typeof u === "string" ? u.replace("//iptv.test:", "//127.0.0.1:") : u, o);
const XCH = "http://iptv.test:" + xc.address().port;
async function httpsRun(args) {
  const b = await chromium.launch({ args: ["--proxy-server=direct://", "--host-resolver-rules=MAP iptv.test 127.0.0.1, MAP dash.test 127.0.0.1", ...args] });
  const c = await b.newContext({ locale: "ar", ignoreHTTPSErrors: true });
  c.setDefaultTimeout(120000);
  await c.route("https://cdn.jsdelivr.net/**", (route) => {
    const m = route.request().url().match(/npm\/([^@]+)@[^/]+\/(.+)$/);
    route.fulfill({ status: 200, contentType: "application/javascript", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(require.resolve(m[1] + "/package.json").replace(/package\.json$/, "") + m[2]) });
  });
  const pg = await c.newPage();
  const errs = []; pg.on("pageerror", (e) => errs.push(String(e)));
  await pg.goto("https://dash.test:" + tls.address().port + "/w/test");
  await pg.fill("#url", XCH); await pg.fill("#user", USER); await pg.fill("#pass", PASS);
  await pg.click("#go");
  await pg.waitForFunction(() => !document.getElementById("go").disabled && !document.getElementById("sumCard").hidden);
  const out = { rows: await pg.evaluate(() => window.__probe.res().map((r) => r.st + " " + r.t + " | " + r.d)), help: await pg.isVisible("#mixHelp"), verdict: await pg.locator("#verdict").textContent(), errs };
  await b.close();
  return out;
}
// 1) default Chrome: every http stream is blocked, the page says so and shows how to allow it
let H = await httpsRun([]);
console.log(H.rows.join("\n"));
assert.ok(H.rows.some((r) => r.startsWith("ok الاشتراك: Active")), "lists still come through the relay");
assert.ok(H.rows.some((r) => /^warn قناة «Test HLS» · HLS ‏\(m3u8\) · http :\d+: لا تعمل \| المتصفح يمنع بث http/.test(r)), "blocked http stream named as such");
assert.ok(H.rows.some((r) => /^warn فيلم «Test movie» .*http :\d+: لا يعمل \| المتصفح يمنع بث http/.test(r)), "blocked http movie named as such");
assert.equal(H.help, true, "help card for Insecure content");
assert.equal(H.verdict, "لم يعمل شيء في هذا المتصفح");
assert.deepEqual(H.errs, []);
// 2) "Insecure content: Allow" (chrome://settings/content/insecureContent) cannot be switched on in headless Chromium here
//    (the old --allow-running-insecure-content flag and a profile preference both still block), so that path is
//    not covered: the page simply tries http and reports what the browser did.
globalThis.fetch = realFetch;
tls.close(); srv.close(); xc.close();
fs.rmSync(dir, { recursive: true, force: true });
console.log("web.e2e: ok");
