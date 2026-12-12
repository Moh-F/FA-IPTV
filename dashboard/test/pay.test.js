// Payments (pay.js): plans, buy page API, Stripe checkout + webhooks (fake Stripe), crypto IPN, manual transfer,
// refunds, bundles, codes on the buy page, finance overview. D1 is node:sqlite with the real schema (d1.js).
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { memD1 } from "./d1.js";
import worker from "../src/worker.js";
import { pubId } from "../src/license.js";
import { form, curFor, cleanPayConfig, PAY_DEFAULTS, interval } from "../src/pay.js";

const ORIGIN = "https://dash.example";
const DAY = 86_400_000;
const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const PRIV = Buffer.from(await crypto.subtle.exportKey("pkcs8", kp.privateKey)).toString("base64");
const fpOf = (s) => createHash("sha256").update(s).digest("hex");
const WHSEC = "whsec_test", IPN = "ipn_test";

/** fake Stripe + NOWPayments: remembers what was asked, answers like the real APIs (only the fields we use) */
function fakeApis() {
  const calls = [];
  const subs = {};
  const f = async (u, o) => {
    const body = o.body ? (o.headers["content-type"].includes("json") ? JSON.parse(o.body) : Object.fromEntries(new URLSearchParams(o.body))) : null;
    calls.push({ url: u, method: o.method, body, headers: o.headers });
    const ok = (j) => new Response(JSON.stringify(j), { status: 200, headers: { "content-type": "application/json" } });
    if (u.endsWith("/checkout/sessions")) return ok({ id: "cs_" + calls.length, url: "https://checkout.stripe.test/cs_" + calls.length });
    if (u.includes("/subscriptions/")) return ok(subs[u.split("/").pop()] || { metadata: {} });
    if (u.endsWith("/billing_portal/sessions")) return ok({ url: "https://billing.stripe.test/p" });
    if (u.endsWith("/v1/invoice")) return ok({ id: 555, invoice_url: "https://nowpayments.test/inv/555" });
    return new Response("{}", { status: 404 });
  };
  return { f, calls, subs };
}
function mkEnv(extra = {}) {
  const api = fakeApis();
  return { env: { DB: memD1(), ADMIN_PASSWORD: "admin-secret", LIC_PRIVATE_KEY: PRIV, STRIPE_SECRET_KEY: "sk_test", STRIPE_WEBHOOK_SECRET: WHSEC, NOWPAY_API_KEY: "np", NOWPAY_IPN_SECRET: IPN, FETCH: api.f, ...extra }, api };
}

async function call(env, path, body, { method = "POST", cookie, ip = "1.2.3.4", headers: h = {}, raw } = {}) {
  const headers = { "content-type": "application/json", "cf-connecting-ip": ip, "sec-fetch-site": "same-origin", ...h };
  if (cookie) { headers.cookie = cookie.cookie; headers["x-csrf"] = cookie.csrf; }
  const r = await worker.fetch(new Request(ORIGIN + path, { method, headers, body: method === "POST" ? raw ?? JSON.stringify(body) : undefined }), env, { waitUntil() {} });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text, headers: r.headers };
}
async function login(env) {
  const f = new FormData(); f.set("password", "admin-secret");
  const r = await worker.fetch(new Request(ORIGIN + "/login", { method: "POST", body: f, headers: { "sec-fetch-site": "same-origin" } }), env, { waitUntil() {} });
  const c = r.headers.get("set-cookie").split(";")[0];
  const page = await (await worker.fetch(new Request(ORIGIN + "/", { headers: { cookie: c } }), env, { waitUntil() {} })).text();
  return { cookie: c, csrf: page.match(/const CSRF="([0-9a-f]+)"/)[1] };
}
const admin = (env, ck, path, body) => call(env, path + (path.includes("?") ? "&" : "?") + "app=fa-iptv", body, { cookie: ck, method: body ? "POST" : "GET" });
const check = (env, fp) => call(env, "/v1/lic/check", { app: "fa-iptv", fp, platform: "android", model: "SM-S926B", ver: "1.18.0" });
async function hook(env, ev) {
  const raw = JSON.stringify(ev), t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", WHSEC).update(t + "." + raw).digest("hex");
  return call(env, "/v1/pay/stripe", null, { raw, headers: { "stripe-signature": "t=" + t + ",v1=" + sig } });
}
const sortKeys = (v) => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v;
const ipn = (env, b) => call(env, "/v1/pay/nowpay", null, { raw: JSON.stringify(b), headers: { "x-nowpayments-sig": createHmac("sha512", IPN).update(JSON.stringify(sortKeys(b))).digest("hex") } });

async function setup(env, cfg = {}) {
  const ck = await login(env);
  await admin(env, ck, "/api/lic/config", { on: true, trialDays: 7, graceDays: 7, transfersPerYear: 2, offlineDays: 14 });
  const r = await admin(env, ck, "/api/pay/config", {
    name: "FA IPTV", card: true, crypto: true, manual: true, manualText: "IBAN DE00 1234\nUSDT (TRC20): T-address",
    plans: [
      { id: "y1", label: { ar: "سنة", en: "1 year", de: "1 Jahr" }, days: 365, devices: 1, recurring: true, prices: { EUR: 249, USD: 279 } },
      { id: "fam3", label: { en: "3 devices" }, days: 365, devices: 3, recurring: true, prices: { EUR: 599 } },
    ],
    terms: "https://example.com/terms", seller: "Moh", ...cfg,
  });
  assert.equal(r.status, 200);
  return ck;
}

test("helpers: Stripe form encoding, currency by country, plan cleaning, renewal periods", () => {
  assert.equal(form({ a: 1, b: { c: "x y", d: { 0: 2 } }, n: null }), "a=1&b%5Bc%5D=x%20y&b%5Bd%5D%5B0%5D=2");
  assert.equal(curFor("DE", ["EUR", "USD"]), "EUR");
  assert.equal(curFor("AE", ["EUR", "USD"]), "USD");
  assert.equal(curFor("AE", ["AED", "EUR"]), "AED");
  assert.equal(curFor("SY", ["EUR"]), "EUR");
  const c = cleanPayConfig({ plans: [{ id: "Y 1!", days: 365, devices: 3, recurring: true, prices: { EUR: 599, XXX: 100, USD: 10 } }, { id: "y1", prices: { EUR: 1 } }], donate: "javascript:alert(1)", terms: "https://ok.example/t" }, PAY_DEFAULTS);
  assert.deepEqual(c.plans.map((p) => [p.id, p.recurring, Object.keys(p.prices)]), [["y1", false, ["EUR"]]]);   // bundle: no renewal; USD below minimum dropped; 2nd plan has no valid price
  assert.equal(c.donate, ""); assert.equal(c.terms, "https://ok.example/t");
  assert.deepEqual(interval(365), { interval: "year", interval_count: 1 });
  assert.equal(interval(100), null);
});

test("buy page info: plans in the buyer's currency, device state, only rails that are on and have secrets", async () => {
  const { env } = mkEnv({ NOWPAY_API_KEY: "" });
  await setup(env);
  const fp = fpOf("phone"); await check(env, fp);
  const r = await call(env, "/v1/pay/info?app=fa-iptv&d=" + pubId(fp), null, { method: "GET" });
  assert.equal(r.status, 200);
  assert.equal(r.json.device.pub, pubId(fp));
  assert.equal(r.json.device.st, "trial");
  assert.deepEqual(r.json.rails, { card: true, crypto: false, manual: true });
  assert.equal(r.json.plans.length, 2);
  assert.ok(["EUR", "USD"].includes(r.json.cur));
  assert.equal(r.json.legal.seller, "Moh");
  const page = await call(env, "/buy?app=fa-iptv", null, { method: "GET" });
  assert.match(page.headers.get("content-type"), /text\/html/);
  assert.match(page.headers.get("content-security-policy"), /default-src 'none'/);
});

test("card, yearly subscription: checkout → invoice.paid gives the licence after the trial; renewals extend; cancel shows; webhook repeats change nothing", async () => {
  const { env, api } = mkEnv();
  await setup(env);
  const fp = fpOf("tv-1"); await check(env, fp);
  assert.equal((await call(env, "/v1/pay/start", { app: "fa-iptv", d: pubId(fp), plan: "y1", cur: "EUR", rail: "card" })).json.error, "consent");
  const s = await call(env, "/v1/pay/start", { app: "fa-iptv", d: pubId(fp), plan: "y1", cur: "EUR", rail: "card", consent: true, lang: "de" });
  assert.equal(s.status, 200);
  assert.match(s.json.url, /checkout\.stripe\.test/);
  const sent = api.calls.find((c) => c.url.endsWith("/checkout/sessions")).body;
  assert.equal(sent.mode, "subscription");
  assert.equal(sent["line_items[0][price_data][unit_amount]"], "249");
  assert.equal(sent["line_items[0][price_data][currency]"], "eur");
  assert.equal(sent["line_items[0][price_data][recurring][interval]"], "year");
  assert.equal(sent["subscription_data[metadata][order]"], s.json.order);
  assert.equal(sent.locale, "de");

  // a forged webhook is refused
  const bad = await call(env, "/v1/pay/stripe", null, { raw: "{}", headers: { "stripe-signature": "t=1,v1=00" } });
  assert.equal(bad.status, 400);

  await hook(env, { id: "evt_1", type: "checkout.session.completed", data: { object: { id: "cs_x", mode: "subscription", client_reference_id: s.json.order, metadata: { order: s.json.order }, customer: "cus_1", subscription: "sub_1", payment_status: "paid", customer_details: { email: "a@b.de" } } } });
  let o = await call(env, "/v1/pay/order?id=" + s.json.order, null, { method: "GET" });
  assert.equal(o.json.state, "open");   // money comes with the invoice
  const inv = { id: "in_1", amount_paid: 249, currency: "eur", customer: "cus_1", billing_reason: "subscription_create", parent: { subscription_details: { subscription: "sub_1", metadata: { order: s.json.order } } }, lines: { data: [{ period: { end: Math.floor(Date.now() / 1000) + 365 * 86400 } }] } };
  await hook(env, { id: "evt_2", type: "invoice.paid", data: { object: inv } });
  await hook(env, { id: "evt_2", type: "invoice.paid", data: { object: inv } });   // repeat
  o = await call(env, "/v1/pay/order?id=" + s.json.order, null, { method: "GET" });
  assert.equal(o.json.state, "paid");
  assert.match(o.json.key, /^[0-9A-Z]{16}$/);
  const c1 = await check(env, fp);
  assert.equal(c1.json.st, "active");
  assert.ok(c1.json.exp > Date.now() + 365 * DAY + 6 * DAY);   // starts after the 7-day trial
  // renewal: invoice of an old-API shape without metadata → subscription fetched from Stripe
  api.subs.sub_1 = { metadata: { order: s.json.order } };
  await hook(env, { id: "evt_3", type: "invoice.paid", data: { object: { id: "in_2", amount_paid: 249, currency: "eur", subscription: "sub_1", customer: "cus_1", billing_reason: "subscription_cycle" } } });
  const c2 = await check(env, fp);
  assert.ok(c2.json.exp > c1.json.exp + 364 * DAY);
  await hook(env, { id: "evt_4", type: "customer.subscription.updated", data: { object: { id: "sub_1", status: "active", cancel_at_period_end: true } } });
  const info = await call(env, "/v1/pay/info?app=fa-iptv&d=" + fp, null, { method: "GET" });
  assert.equal(info.json.device.sub.cancelAtEnd, true);

  // portal with the licence key (wrong key → 404)
  assert.equal((await call(env, "/v1/pay/portal", { app: "fa-iptv", key: "AAAABBBBCCCCDDDD" })).status, 404);
  const pt = await call(env, "/v1/pay/portal", { app: "fa-iptv", key: o.json.key });
  assert.match(pt.json.url, /billing\.stripe\.test/);
  assert.equal(api.calls.at(-1).body.customer, "cus_1");

  // finance: two paid orders (first year + renewal)
  const ck = await login(env);
  const ov = await admin(env, ck, "/api/pay/overview");
  assert.equal(ov.json.revenue.all.reduce((a, x) => a + x.amount, 0), 498);
  assert.equal(ov.json.subs.ending, 1);
  assert.equal(ov.json.orders.filter((x) => x.state === "paid").length, 2);

  // full refund of the renewal takes its year off again
  const renewal = ov.json.orders.find((x) => x.parent);
  await env.DB.prepare("UPDATE pay_order SET pi = 'pi_9' WHERE id = ?").bind(renewal.id).run();
  await hook(env, { id: "evt_5", type: "charge.refunded", data: { object: { payment_intent: "pi_9", amount: 249, amount_refunded: 249 } } });
  const c3 = await check(env, fp);
  assert.ok(Math.abs(c3.json.exp - c1.json.exp) < 60_000);
});

test("bundle (3 devices, one payment): licence here + 2 codes shown once paid; codes work on other devices", async () => {
  const { env } = mkEnv();
  await setup(env);
  const fp = fpOf("phone-a"); await check(env, fp);
  const s = await call(env, "/v1/pay/start", { app: "fa-iptv", d: fp, plan: "fam3", cur: "EUR", rail: "card", consent: true });
  await hook(env, { id: "evt_b", type: "checkout.session.completed", data: { object: { id: "cs_b", mode: "payment", payment_status: "paid", payment_intent: "pi_b", metadata: { order: s.json.order } } } });
  const o = await call(env, "/v1/pay/order?id=" + s.json.order, null, { method: "GET" });
  assert.equal(o.json.state, "paid");
  assert.equal(o.json.codes.length, 2);
  const other = fpOf("tv-b"); await check(env, other);
  const r = await call(env, "/v1/pay/redeem", { app: "fa-iptv", d: pubId(other), code: o.json.codes[0].toLowerCase() });
  assert.equal(r.json.ok, true);
  assert.equal(r.json.st, "active");
  assert.equal((await call(env, "/v1/pay/redeem", { app: "fa-iptv", d: pubId(other), code: o.json.codes[0] })).json.error, "used");
});

test("crypto: invoice link, signed IPN 'finished' → licence; bad signature ignored", async () => {
  const { env, api } = mkEnv();
  await setup(env);
  const fp = fpOf("fire"); await check(env, fp);
  const s = await call(env, "/v1/pay/start", { app: "fa-iptv", d: pubId(fp), plan: "y1", cur: "USD", rail: "crypto", consent: true });
  assert.match(s.json.url, /nowpayments\.test/);
  assert.equal(api.calls.at(-1).body.price_amount, 2.79);
  assert.equal(api.calls.at(-1).body.order_id, s.json.order);
  const forged = await call(env, "/v1/pay/nowpay", null, { raw: JSON.stringify({ order_id: s.json.order, payment_status: "finished" }), headers: { "x-nowpayments-sig": "00" } });
  assert.equal(forged.status, 400);
  await ipn(env, { payment_id: 77, order_id: s.json.order, payment_status: "waiting" });
  assert.equal((await call(env, "/v1/pay/order?id=" + s.json.order, null, { method: "GET" })).json.state, "open");
  await ipn(env, { payment_id: 77, order_id: s.json.order, payment_status: "finished", pay_currency: "usdttrc20" });
  assert.equal((await call(env, "/v1/pay/order?id=" + s.json.order, null, { method: "GET" })).json.state, "paid");
  assert.equal((await check(env, fp)).json.st, "active");
});

test("manual transfer: order number as reference, buyer claims, owner confirms or rejects; refund by owner", async () => {
  const { env } = mkEnv();
  const ck = await setup(env);
  const fp = fpOf("tab"); await check(env, fp);
  const s = await call(env, "/v1/pay/start", { app: "fa-iptv", d: pubId(fp), plan: "y1", cur: "EUR", rail: "manual", consent: true });
  assert.equal(s.json.ref, "FA-" + s.json.order);
  assert.match(s.json.text, /IBAN/);
  await call(env, "/v1/pay/claim", { id: s.json.order, note: "tx 0xabc" });
  let ov = await admin(env, ck, "/api/pay/overview");
  assert.equal(ov.json.orders[0].state, "claimed");
  assert.equal(ov.json.orders[0].note, "tx 0xabc");
  assert.equal((await check(env, fp)).json.st, "trial");
  await admin(env, ck, "/api/pay/confirm", { id: s.json.order });
  assert.equal((await check(env, fp)).json.st, "active");
  await admin(env, ck, "/api/pay/refund", { id: s.json.order });
  ov = await admin(env, ck, "/api/pay/overview");
  assert.equal(ov.json.orders[0].state, "refunded");
  assert.equal((await check(env, fp)).json.st, "trial");   // the year went off again, the trial still runs
  const s2 = await call(env, "/v1/pay/start", { app: "fa-iptv", d: pubId(fp), plan: "y1", cur: "EUR", rail: "manual", consent: true });
  await admin(env, ck, "/api/pay/reject", { id: s2.json.order });
  ov = await admin(env, ck, "/api/pay/overview?state=canceled");
  assert.equal(ov.json.orders.length, 1);
});

test("codes sold with a price count as revenue; start is throttled; unknown device and plan refused; rails off refused", async () => {
  const { env } = mkEnv({ STRIPE_WEBHOOK_SECRET: "" });
  const ck = await setup(env, { manual: false });
  await admin(env, ck, "/api/lic/codes", { n: 5, days: 365, batch: "Damascus shop", price: 150, cur: "USD" });
  const ov = await admin(env, ck, "/api/pay/overview");
  assert.deepEqual(ov.json.revenue.all.map((x) => [x.rail, x.cur, x.amount]), [["codes", "USD", 750]]);
  assert.equal(ov.json.ready.stripe, false);
  const fp = fpOf("x"); await check(env, fp);
  assert.equal((await call(env, "/v1/pay/start", { app: "fa-iptv", d: "FA-0000-0000", plan: "y1", cur: "EUR", rail: "card", consent: true })).json.error, "device");
  assert.equal((await call(env, "/v1/pay/start", { app: "fa-iptv", d: pubId(fp), plan: "nope", cur: "EUR", rail: "card", consent: true })).json.error, "plan");
  assert.equal((await call(env, "/v1/pay/start", { app: "fa-iptv", d: pubId(fp), plan: "y1", cur: "EUR", rail: "card", consent: true })).json.error, "rail");   // no webhook secret = card off
  for (let i = 0; i < 8; i++) await call(env, "/v1/pay/start", { app: "fa-iptv", d: pubId(fp), plan: "y1", cur: "GBP", rail: "card", consent: true });
  assert.equal((await call(env, "/v1/pay/start", { app: "fa-iptv", d: pubId(fp), plan: "y1", cur: "EUR", rail: "card", consent: true })).status, 429);
});

test("other apps: own number prefix (DA- for Device Agent), own plans and prices", async () => {
  const { env } = mkEnv();
  const ck = await login(env);
  await call(env, "/api/lic/config?app=device-agent", { on: true }, { cookie: ck });
  await call(env, "/api/pay/config?app=device-agent", { name: "Device Agent", card: true, plans: [{ id: "y1", days: 365, recurring: true, prices: { EUR: 299 } }] }, { cookie: ck });
  const fp = fpOf("agent");
  const c = await call(env, "/v1/lic/check", { app: "device-agent", fp });
  assert.match(c.json.pub, /^DA-[0-9A-F]{4}-[0-9A-F]{4}$/);
  const i = await call(env, "/v1/pay/info?app=device-agent&d=" + c.json.pub, null, { method: "GET" });
  assert.equal(i.json.device.pub, c.json.pub);
  assert.equal(i.json.plans[0].prices.EUR, 299);
  assert.equal(i.json.prefix, "DA");
});
