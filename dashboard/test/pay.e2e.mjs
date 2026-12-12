// Browser test of selling licences against the real Worker code (D1 = node:sqlite, fake Stripe):
// panel "البيع والمالية" (plans, rails, save), buy page in 3 languages (plans, consent, card → Stripe → back,
// paid page with the key), manual transfer (claim → confirm in the panel), activation code on the buy page.
// Needs Playwright + Chromium:  node dashboard/test/pay.e2e.mjs   (SHOTS=dir saves screenshots)
import http from "node:http";
import { createRequire } from "node:module";
import { createHash, createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { memD1 } from "./d1.js";
import worker from "../src/worker.js";
import { pubId } from "../src/license.js";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const PRIV = Buffer.from(await crypto.subtle.exportKey("pkcs8", kp.privateKey)).toString("base64");
let BASE = "";
const sessions = [];
const env = {
  DB: memD1(), ADMIN_PASSWORD: "pay-test-password", AUTH_SECRET: "e2e", LIC_PRIVATE_KEY: PRIV,
  STRIPE_SECRET_KEY: "sk_test", STRIPE_WEBHOOK_SECRET: "whsec_e2e",
  FETCH: async (u, o) => {
    const b = Object.fromEntries(new URLSearchParams(o.body || ""));
    if (u.endsWith("/checkout/sessions")) { sessions.push(b); return new Response(JSON.stringify({ id: "cs_e2e", url: b.success_url })); }   // "Stripe" sends the buyer straight back
    return new Response("{}", { status: 404 });
  },
};
const srv = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request(BASE + req.url, { method: req.method, headers: req.headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks) }), env, { waitUntil() {} });
  const h = {};
  r.headers.forEach((v, k) => { if (k !== "set-cookie") h[k] = v; });
  const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  if (sc.length) h["set-cookie"] = sc;
  res.writeHead(r.status, h);
  res.end(Buffer.from(await r.arrayBuffer()));
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
BASE = "http://localhost:" + srv.address().port;
const SHOTS = process.env.SHOTS;
const fp = createHash("sha256").update("e2e-phone").digest("hex"), fp2 = createHash("sha256").update("e2e-tv").digest("hex");
const appCall = (path, body) => worker.fetch(new Request(BASE + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), env, { waitUntil() {} }).then((r) => r.json());
async function hook(ev) {
  const raw = JSON.stringify(ev), t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET).update(t + "." + raw).digest("hex");
  await worker.fetch(new Request(BASE + "/v1/pay/stripe", { method: "POST", headers: { "stripe-signature": "t=" + t + ",v1=" + sig }, body: raw }), env, { waitUntil() {} });
}

const browser = await chromium.launch();
const errors = [];
try {
  // ---- panel: switch licences on, set plans and rails
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("pageerror", (e) => errors.push("panel: " + e));
  page.on("dialog", (d) => d.accept());
  await page.goto(BASE + "/");
  await page.fill('input[name="password"]', env.ADMIN_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForSelector("#tabs .tab");
  await appCall("/v1/lic/check", { app: "fa-iptv", fp, platform: "android", model: "SM-S926B" });
  await appCall("/v1/lic/check", { app: "fa-iptv", fp: fp2, platform: "tizen", model: "UE50MU6170" });
  await page.click("#tabs .tab:has-text('FA IPTV')");
  await page.waitForSelector("#plans tr.pl");
  await page.check("#lOn"); await page.click("text=حفظ إعدادات التراخيص");
  await page.fill("#plans tr.pl .p-EUR", "2.49");
  await page.fill("#plans tr.pl .p-USD", "2.79");
  await page.click("text=+ خطة");
  const row = page.locator("#plans tr.pl").nth(1);
  await row.locator(".p-id").fill("fam3"); await row.locator(".p-en").fill("3 devices"); await row.locator(".p-ar").fill("3 أجهزة");
  await row.locator(".p-dev").fill("3"); await row.locator(".p-EUR").fill("5.99");
  await page.check("#pCard"); await page.check("#pManual");
  await page.fill("#pManualText", "IBAN: DE00 0000 0000\nUSDT TRC20: Txxxx");
  await page.fill("#pName", "FA IPTV"); await page.fill("#pSeller", "Moh F."); await page.fill("#pTerms", "https://example.com/agb");
  await page.click("text=حفظ إعدادات البيع");
  await page.waitForSelector("#pSaved:has-text('تم الحفظ')");
  const cfg = JSON.parse(env.DB.raw.prepare("SELECT v FROM meta WHERE k = 'pay:fa-iptv'").get().v);
  assert.equal(cfg.plans[0].prices.EUR, 249);
  assert.equal(cfg.plans[1].devices, 3);
  assert.equal(cfg.plans[1].recurring, false);
  assert.ok(cfg.card && cfg.manual);
  if (SHOTS) await page.screenshot({ path: SHOTS + "/panel-pay.png", fullPage: true });

  // ---- buy page (German), card: consent required, then "Stripe" sends back to the paid page
  const buy = await browser.newPage({ viewport: { width: 420, height: 900 } });
  buy.on("pageerror", (e) => errors.push("buy: " + e));
  await buy.goto(BASE + "/buy?app=fa-iptv&fp=" + fp + "&l=de");
  await buy.waitForSelector(".plan");
  assert.equal(await buy.locator(".plan").count(), 1);   // no country here → USD; the bundle has only a EUR price
  await buy.selectOption("#cur", "EUR");
  await buy.waitForFunction(() => document.querySelectorAll(".plan").length === 2);
  await buy.waitForSelector("text=Kostenlos testen bis");
  await buy.click("button[data-r=card]");
  await buy.waitForSelector("#pmsg.err");   // no consent yet
  await buy.check("#agree");
  if (SHOTS) await buy.screenshot({ path: SHOTS + "/buy-de.png", fullPage: true });
  await buy.click("button[data-r=card]");
  await buy.waitForURL(/[?&]o=/);
  await buy.waitForSelector("text=Warte auf die Zahlung");
  assert.equal(sessions[0].mode, "subscription");
  const order = new URL(buy.url()).searchParams.get("o");
  await hook({ id: "evt_e1", type: "checkout.session.completed", data: { object: { id: "cs_e2e", mode: "subscription", subscription: "sub_e", customer: "cus_e", metadata: { order } } } });
  await hook({ id: "evt_e2", type: "invoice.paid", data: { object: { id: "in_e", amount_paid: 249, currency: "eur", customer: "cus_e", parent: { subscription_details: { subscription: "sub_e", metadata: { order } } } } } });
  await buy.waitForSelector("text=Bezahlt. Lizenziert bis", { timeout: 10000 });
  await buy.waitForSelector("pre.code");
  if (SHOTS) await buy.screenshot({ path: SHOTS + "/buy-paid.png", fullPage: true });
  assert.equal((await appCall("/v1/lic/check", { app: "fa-iptv", fp })).st, "active");

  // ---- buy page (Arabic, RTL), manual transfer for the TV, confirmed in the panel
  await buy.goto(BASE + "/buy?app=fa-iptv&d=" + pubId(fp2) + "&l=ar");
  await buy.waitForSelector(".plan");
  assert.equal(await buy.evaluate(() => document.documentElement.dir), "rtl");
  await buy.check("#agree");
  await buy.click("button[data-r=manual]");
  await buy.waitForSelector("text=IBAN: DE00");
  const ref = await buy.locator("#manual pre.code").textContent();
  assert.match(ref, /^FA-[0-9A-Z]{12}$/);
  await buy.fill("#mnote", "Ref 123");
  await buy.click("#mdone");
  await buy.waitForSelector("text=سيُفعَّل الترخيص بعد تأكيد التحويل");
  if (SHOTS) await buy.screenshot({ path: SHOTS + "/buy-manual-ar.png", fullPage: true });
  await page.reload();
  await page.click("#tabs .tab:has-text('FA IPTV')");
  await page.waitForSelector("#orders button:has-text('تأكيد الدفع')");
  await page.click("#orders button:has-text('تأكيد الدفع')");
  await page.waitForFunction(() => !document.querySelector("#orders button") || !/تأكيد الدفع/.test(document.querySelector("#orders").textContent));
  assert.equal((await appCall("/v1/lic/check", { app: "fa-iptv", fp: fp2 })).st, "active");
  await page.waitForSelector("#payTiles .tile");
  const tiles = await page.locator("#payTiles").textContent();
  assert.match(tiles, /2,49 EUR \+ 2,79 USD/);   // card in EUR, the TV paid in USD (no country here)
  if (SHOTS) await page.screenshot({ path: SHOTS + "/panel-orders.png", fullPage: true });

  // ---- an activation code typed on the buy page (English)
  const codes = (await appCall("/v1/lic/check", { app: "fa-iptv", fp })) && null;
  const ck = await page.context().cookies();
  const csrf = await page.evaluate(() => CSRF);
  const made = await page.evaluate(async (c) => (await fetch("/api/lic/codes?app=fa-iptv", { method: "POST", headers: { "content-type": "application/json", "x-csrf": c }, body: JSON.stringify({ n: 1, days: 30, batch: "e2e" }) })).json(), csrf);
  const fp3 = createHash("sha256").update("e2e-tablet").digest("hex");
  await appCall("/v1/lic/check", { app: "fa-iptv", fp: fp3 });
  await buy.goto(BASE + "/buy?app=fa-iptv&d=" + pubId(fp3) + "&l=en");
  await buy.waitForSelector("#code");
  await buy.fill("#code", made.codes[0].replace(/-/g, "").toLowerCase());
  assert.equal(await buy.inputValue("#code"), made.codes[0]);
  await buy.click("#redeem");
  await buy.waitForSelector("text=Done! Licensed until");
  assert.ok(ck.length && codes === null);
} finally {
  await browser.close();
  srv.close();
}
assert.deepEqual(errors, []);
console.log("pay e2e: all ok");
