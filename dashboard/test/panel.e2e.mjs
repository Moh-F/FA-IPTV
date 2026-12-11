// Browser test of the control center page against the real Worker code (D1 = node:sqlite):
// login, device name (inline ✎), 2FA set-up in the System tab, login with the code, session list.
// Needs Playwright + Chromium:  node dashboard/test/panel.e2e.mjs   (SHOTS=dir saves screenshots)
import http from "node:http";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { memD1 } from "./d1.js";
import worker from "../src/worker.js";
import { hotp } from "../src/auth.js";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const env = { DB: memD1(), ADMIN_PASSWORD: "panel-test-password", AUTH_SECRET: "e2e-secret" };
const now = Date.now();
env.DB.raw.prepare("INSERT INTO devices (app,id,first_seen,last_seen,ver,build,kind,model,android,country,lang) VALUES ('fa-iptv','abcdef1234567890',?,?,'1.15.0',115,'phone','SM-S926B','14','DE','ar')").run(now - 86_400_000, now);
env.DB.raw.prepare("INSERT INTO devices (app,id,first_seen,last_seen,ver,build,kind,model,android,country,lang) VALUES ('fa-iptv','1111aaaa2222bbbb',?,?,'1.15.0',115,'tv','AFTMM','7','DE','ar')").run(now - 86_400_000, now);
env.DB.raw.prepare("INSERT INTO issues (app,hash,first_seen,last_seen,level,msg,device) VALUES ('fa-iptv','h1',?,?,'error','Player failed','abcdef12')").run(now, now);

const srv = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request("http://localhost:" + srv.address().port + req.url, {
    method: req.method, headers: req.headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks),
  }), env, { waitUntil() {} });
  const h = {};
  r.headers.forEach((v, k) => { if (k !== "set-cookie") h[k] = v; });
  const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  if (sc.length) h["set-cookie"] = sc;
  res.writeHead(r.status, h);
  res.end(Buffer.from(await r.arrayBuffer()));
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const BASE = "http://localhost:" + srv.address().port;
const SHOTS = process.env.SHOTS;

const browser = await chromium.launch();
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("dialog", (d) => d.accept());
  await page.goto(BASE + "/");
  await page.fill('input[name="password"]', "wrong");
  await page.click('button[type="submit"]');
  await page.waitForSelector("text=كلمة المرور غير صحيحة");
  await page.fill('input[name="password"]', env.ADMIN_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForSelector("#tabs .tab");

  // device name, inline
  await page.click("#tabs .tab:has-text('FA IPTV')");
  await page.waitForSelector("#devs tr");
  await page.click("#nm0 .ned");
  await page.fill("#nm0 input", "جوال أخي");
  await page.press("#nm0 input", "Enter");
  await page.waitForSelector("#nm0 b:has-text('جوال أخي')");
  assert.equal(env.DB.raw.prepare("SELECT note FROM devices WHERE note IS NOT NULL").get().note, "جوال أخي");
  await page.click("#tabs .tab:has-text('FA IPTV')");
  await page.waitForSelector(".iss .pill:has-text('جوال أخي')");
  if (SHOTS) await page.screenshot({ path: SHOTS + "/devices.png", fullPage: true });

  // 2FA in the System tab
  await page.click("#tabs .tab:has-text('النظام')");
  await page.waitForSelector("#secBox >> text=التحقق بخطوتين غير مفعّل");
  await page.click("text=تفعيل التحقق بخطوتين");
  await page.fill("#sPw", env.ADMIN_PASSWORD);
  await page.click("#secForm button");
  await page.waitForSelector(".qr svg");
  if (SHOTS) await page.screenshot({ path: SHOTS + "/2fa-setup.png", fullPage: true });
  const secret = (await page.textContent("#secForm b.ltr")).replace(/\s/g, "");
  await page.fill("#sCode", await hotp(secret, Math.floor(Date.now() / 30_000)));
  await page.click("#secForm button");
  await page.waitForSelector("#dlg .codes span");
  const codes = await page.$$eval("#dlg .codes span", (s) => s.map((x) => x.textContent));
  assert.equal(codes.length, 10);
  if (SHOTS) await page.screenshot({ path: SHOTS + "/2fa-codes.png" });
  await page.click("#dlg button:has-text('إغلاق')");
  await page.waitForSelector("#secBox >> text=التحقق بخطوتين مفعّل");
  await page.waitForSelector("#sessBox .sess:has-text('هذا الجهاز')");
  if (SHOTS) await page.screenshot({ path: SHOTS + "/security.png", fullPage: true });

  // a second browser: password + code
  const p2 = await browser.newPage();
  p2.on("pageerror", (e) => errors.push(String(e)));
  await p2.goto(BASE + "/");
  await p2.waitForSelector('input[name="code"]');
  await p2.fill('input[name="password"]', env.ADMIN_PASSWORD);
  await p2.fill('input[name="code"]', codes[0]);
  await p2.click('button[type="submit"]');
  await p2.waitForSelector("#tabs .tab");
  if (SHOTS) await p2.screenshot({ path: SHOTS + "/login-2fa.png" });

  // the first browser sees two sessions and ends the other one
  await page.click("#tabs .tab:has-text('النظام')");
  await page.waitForFunction(() => document.querySelectorAll("#sessBox .sess").length === 2);
  await page.click("#sessBox button:has-text('إنهاء')");
  await page.waitForFunction(() => document.querySelectorAll("#sessBox .sess").length === 1);
  await p2.reload();
  await p2.waitForSelector('input[name="password"]');
  assert.deepEqual(errors, []);
  console.log("panel e2e ok");
} finally {
  await browser.close();
  srv.close();
}
