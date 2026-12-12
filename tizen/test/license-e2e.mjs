#!/usr/bin/env node
// Licence walk-through: the Tizen app in Chromium against the real licence server code (dashboard/src, D1 on
// node:sqlite). Trial, system on, trial over → playback stopped with the licence dialog, activation code typed
// with the keyboard → playback allowed, licence key shown. Local only (Node 22+), like dashboard/test/manage.e2e.mjs.
// Run: node tizen/test/mock-server.js &  then  node tizen/test/license-e2e.mjs [outDir]
import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { memD1 } = await import(path.join(here, "../../dashboard/test/d1.js"));
const worker = (await import(path.join(here, "../../dashboard/src/worker.js"))).default;

const OUT = process.argv[2] || path.join(here, "..", "..", "dist", "screens-lic");
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || "http://localhost:8099/";
const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const PUB = Buffer.from(await crypto.subtle.exportKey("raw", kp.publicKey)).toString("base64");
const env = { DB: memD1(), ADMIN_PASSWORD: "pw", LIC_PRIVATE_KEY: Buffer.from(await crypto.subtle.exportKey("pkcs8", kp.privateKey)).toString("base64") };
const W = "https://dash.test";
const wf = (p, init) => worker.fetch(new Request(W + p, init), env, { waitUntil() {} });
const form = new FormData(); form.set("password", "pw");
const cookie = (await wf("/login", { method: "POST", body: form })).headers.get("set-cookie").split(";")[0];
// every admin POST needs the CSRF token of the page (dashboard/src/auth.js)
const csrf = (await (await wf("/", { headers: { cookie } })).text()).match(/const CSRF="([0-9a-f]+)"/)[1];
const admin = async (p, b) => (await wf(p + "?app=fa-iptv", { method: "POST", body: JSON.stringify(b), headers: { cookie, "x-csrf": csrf, "content-type": "application/json", "sec-fetch-site": "same-origin" } })).json();

let failed = 0;
const ok = (v, m) => { if (!v) { failed++; console.error("FAIL " + m); } else console.log("ok   " + m); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript((k) => { window.FA_LIC_TEST_PUB = k; }, PUB);
// the licence server: the real Worker code; everything else of the dashboard answers {}
await page.route(/\/v1\//, async (route) => {
  const u = new URL(route.request().url());
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  if (!u.pathname.startsWith("/v1/lic/")) return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: "{}" });
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  const r = await wf(u.pathname, { method: "POST", body: route.request().postData(), headers: { "content-type": "application/json", "cf-connecting-ip": "1.2.3.4" } });
  route.fulfill({ status: r.status, contentType: "application/json", headers: cors, body: await r.text() });
});
await page.route(/generate_204|open-meteo|aladhan/, (r) => r.fulfill({ status: 204, headers: { "Access-Control-Allow-Origin": "*" }, body: "" }));
const shot = async (n) => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, n + ".png") }); };
const lic = () => page.evaluate(() => { const can = FA.Lic.canPlay(); return { can, st: FA.Lic.st, pub: FA.Lic.pub, label: FA.Lic.label(), key: FA.Lic.p && FA.Lic.p.key }; });
const playErr = () => page.evaluate(() => new Promise((res) => {
  let got = null; const f = (w) => { got = w; }; FA.Player.on("error", f);
  FA.Player.play({ url: "http://localhost:8099/x.ts", kind: "LIVE" }, {});
  setTimeout(() => { FA.Player.off && FA.Player.off("error", f); FA.Player.stop(); res(got); }, 300);
}));

await page.goto(BASE);
await page.evaluate(() => { localStorage.clear(); });
await page.goto(BASE);
await page.waitForTimeout(6000);   // FA.Lic.start checks after 4 s
let s = await lic();
ok(s.st === "off" && s.can, "system off on the server: free, token signed and verified (" + s.st + ")");
ok(/^FA-[0-9A-F]{4}-[0-9A-F]{4}$/.test(s.pub), "device number " + s.pub);

await admin("/api/lic/config", { on: true, trialDays: 7 });
await page.evaluate(() => FA.Lic.check());
s = await lic();
ok(s.st === "trial" && s.can && /7/.test(s.label), "trial: " + s.label);
ok((await playErr()) !== "LICENSE", "trial: playback allowed");

// trial over (on the server), the TV checks again
env.DB.raw.prepare("UPDATE lic_device SET trial_end = ?").run(Date.now() - 1000);
await page.evaluate(() => FA.Lic.check());
s = await lic();
ok(s.st === "expired" && !s.can, "trial over: " + s.label);
ok((await playErr()) === "LICENSE", "trial over: the player refuses to open a stream");
// a stored answer that was changed by hand does not unlock anything
await page.evaluate(() => { const o = JSON.parse(localStorage.getItem("fa.lic")); const [p, sg] = o.tok.split("."); const j = JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/"))); j.st = "active"; j.exp = Date.now() + 1e10; o.tok = btoa(JSON.stringify(j)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") + "." + sg; localStorage.setItem("fa.lic", JSON.stringify(o)); });
s = await lic();
ok(!s.can && s.st === "needcheck", "changed token rejected (" + s.st + ")");
await page.evaluate(() => FA.Lic.check());

await page.evaluate(() => FA.Screens.licDialog(false));
await shot("lic-01-blocked");
const [code] = (await admin("/api/lic/codes", { n: 1, days: 365 })).codes;
// "Buy / renew" is the first (primary) button: a QR code for the phone with this TV's buy page
const btns = await page.evaluate(() => [...document.querySelectorAll("#layers .dialog .btn")].map((b) => b.textContent));
const buyLabel = await page.evaluate(() => FA.t("lic_buy"));
ok(btns[0] === buyLabel, "dialog buttons: " + btns.join(" · "));
const buyUrl = await page.evaluate(() => FA.Lic.buyUrl("de"));
ok(/\/buy\?app=fa-iptv&fp=[0-9a-f]{64}&l=de$/.test(buyUrl), "buy page link: " + buyUrl.replace(/fp=.{8}.*&/, "fp=…&"));
await page.keyboard.press("Enter");
await page.waitForTimeout(500);
ok(await page.evaluate(() => !!document.querySelector("#layers .dialog canvas.qr")), "buy: QR code shown");
await shot("lic-01b-buy");
await page.keyboard.press("Enter");   // close
await page.waitForTimeout(300);
await page.evaluate(() => FA.Screens.licDialog(false));
await page.waitForTimeout(300);
// "Enter activation code" is the second button: OK, type the code with the TV keyboard, OK
await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowLeft");
await page.evaluate(() => { const b = document.querySelectorAll("#layers .dialog .btn")[1]; if (b && b._ok) b._ok(); });
await page.waitForTimeout(500);
await page.keyboard.type(code.toLowerCase().replace(/-/g, ""), { delay: 5 });
await shot("lic-02-code");
await page.keyboard.press("Enter"); await page.waitForTimeout(200);
await page.evaluate(() => { const b = document.querySelector("#layers .dialog .btn.primary"); if (b && b._ok) b._ok(); });
await page.waitForTimeout(800);
s = await lic();
ok(s.st === "active" && s.can, "code typed on the remote: " + s.label);
ok(/^[0-9A-Z]{16}$/.test(s.key || ""), "licence key for moving it: " + s.key);
ok((await playErr()) !== "LICENSE", "licence: playback allowed");
await page.evaluate(() => FA.Screens.licDialog(false));
await shot("lic-03-active");
ok(!errors.length, "no JavaScript errors " + errors.join(" | "));
await browser.close();
console.log(failed ? failed + " failed" : "all ok");
process.exit(failed ? 1 : 0);
