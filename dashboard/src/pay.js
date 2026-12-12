// Payments for the per-device app licences (any app with licences, see license.js). All rails end in the same
// licence: extend(app, fp, days, …). Nothing here works until the owner turns a rail on in the panel and, for
// cards / crypto, the secrets are in the Worker.
//
// Rails:  card   Stripe Checkout (cards, Apple Pay, Google Pay, SEPA… as switched on in Stripe). A plan marked
//                "recurring" is a Stripe subscription: it renews every period until the buyer cancels it
//                (Stripe customer portal, opened with the licence key). Secrets STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET.
//         crypto NOWPayments invoice (USDT, USDC, …), one payment, no renewal. Secrets NOWPAY_API_KEY, NOWPAY_IPN_SECRET.
//         manual bank / USDT transfer with the order number as reference; the owner confirms it in the panel.
//         codes  activation codes (license.js), also redeemable on the /buy page; a batch sold for money is an order.
//         donate only a link (not a licence).
//
// Public: GET  /buy                                   the buy page (buy-page.js)
//         GET  /v1/pay/info?app=&d=<number or fp>      → plans, prices, rails, device state
//         POST /v1/pay/start  {app, d, plan, cur, rail, consent, email?, lang?} → {url} | {order, ref, text, amount, cur}
//         POST /v1/pay/claim  {id, note?}              buyer says the manual transfer is done
//         GET  /v1/pay/order?id=                       → state of an order (+ licence end, key and bundle codes once paid)
//         POST /v1/pay/redeem {app, d, code}           an activation code for a device by its number
//         POST /v1/pay/portal {app, key}               → {url} Stripe portal (cancel, card, invoices) for that licence
//         POST /v1/pay/stripe                          Stripe webhook (signed)
//         POST /v1/pay/nowpay                          NOWPayments IPN (signed)
// Admin:  /api/pay/overview|config|confirm|reject|refund (payAdmin, after the cookie check in worker.js)

import { CORS } from "./sync.js";
import { licConfig, findDevice, pubId, extend, shorten, makeCodes, findVoucher, useVoucher, stateOf, randCode, ipKey, isThrottled, fail, event, activeLicense } from "./license.js";

const APP_RX = /^[a-z0-9][a-z0-9-]{1,31}$/;
const FP_RX = /^[0-9a-f]{64}$/;
const ID_RX = /^[0-9A-Z]{12}$/;
const DAY = 86_400_000;
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : null);
const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const out = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS } });

// Currencies with 2 decimals that Stripe and the crypto gateway both take. The page picks one from the country.
export const CURS = ["EUR", "USD", "GBP", "CHF", "AED", "SAR", "QAR"];
const EURO = "AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK".split(" ");
export function curFor(country, have) {
  const c = String(country || "").toUpperCase();
  const want = EURO.includes(c) ? "EUR" : c === "GB" ? "GBP" : c === "CH" || c === "LI" ? "CHF" : c === "AE" ? "AED" : c === "SA" ? "SAR" : c === "QA" ? "QAR" : "USD";
  for (const x of [want, "USD", "EUR"]) if (have.includes(x)) return x;
  return have[0] || "EUR";
}

export const PAY_DEFAULTS = {
  name: "",
  plans: [{ id: "y1", label: { ar: "سنة", en: "1 year", de: "1 Jahr" }, days: 365, devices: 1, recurring: true, prices: { EUR: 199, USD: 219 } }],
  card: false, stripeTax: false, crypto: false,
  manual: false, manualText: "",
  donate: "",
  seller: "", impressum: "", terms: "", privacy: "", support: "",
};

export async function payConfig(env, app) {
  const r = await env.DB.prepare("SELECT v FROM meta WHERE k = ?").bind("pay:" + app).first();
  let c = {};
  try { c = r ? JSON.parse(r.v) : {}; } catch {}
  return { ...PAY_DEFAULTS, ...c };
}
const url = (s) => { const v = String(s || "").trim().slice(0, 300); return /^(https:\/\/|mailto:)[^\s"<>]+$/.test(v) ? v : ""; };

/** checks what the panel sends; bad entries are dropped, never stored */
export function cleanPayConfig(b, old) {
  const plans = [];
  for (const p of Array.isArray(b.plans) ? b.plans.slice(0, 8) : []) {
    const id = String(p.id || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12);
    if (!id || plans.some((x) => x.id === id)) continue;
    const prices = {};
    for (const c of CURS) { const v = int(p.prices && p.prices[c], 0, 1e7, 0); if (v >= 50) prices[c] = v; }   // Stripe minimum ~0.50
    if (!Object.keys(prices).length) continue;
    const label = {};
    for (const l of ["ar", "en", "de"]) label[l] = String((p.label && p.label[l]) || "").slice(0, 40);
    const days = int(p.days, 1, 3650, 365), devices = int(p.devices, 1, 20, 1);
    // renewals and bundles do not mix: a bundle is paid once (its extra devices get codes)
    plans.push({ id, label, days, devices, recurring: !!p.recurring && devices === 1 && !!interval(days), prices });
  }
  return {
    name: String(b.name || "").slice(0, 40),
    plans: plans.length ? plans : old.plans,
    card: !!b.card, stripeTax: !!b.stripeTax, crypto: !!b.crypto,
    manual: !!b.manual, manualText: String(b.manualText || "").slice(0, 1500),
    donate: url(b.donate),
    seller: String(b.seller || "").slice(0, 120), impressum: url(b.impressum), terms: url(b.terms), privacy: url(b.privacy), support: url(b.support),
  };
}
/** Stripe renewal period for a number of days, or null when it has none */
export function interval(days) {
  if (days === 365) return { interval: "year", interval_count: 1 };
  if (days === 730) return { interval: "year", interval_count: 2 };
  if (days === 30 || days === 31) return { interval: "month", interval_count: 1 };
  if (days === 90) return { interval: "month", interval_count: 3 };
  if (days === 180) return { interval: "month", interval_count: 6 };
  return null;
}

// ---------------------------------------------------------------- Stripe (REST, no SDK)
/** {a: {b: 1}} → "a[b]=1" (Stripe's form encoding) */
export function form(o, pre = "", acc = []) {
  for (const [k, v] of Object.entries(o)) {
    if (v == null) continue;
    const key = pre ? pre + "[" + k + "]" : k;
    if (typeof v === "object") form(v, key, acc);
    else acc.push(encodeURIComponent(key) + "=" + encodeURIComponent(String(v)));
  }
  return acc.join("&");
}
async function stripe(env, method, path, body) {
  const r = await (env.FETCH || fetch)("https://api.stripe.com/v1/" + path, {
    method, headers: { authorization: "Bearer " + env.STRIPE_SECRET_KEY, "content-type": "application/x-www-form-urlencoded" },
    body: body ? form(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("stripe " + r.status + " " + ((j.error && j.error.message) || ""));
  return j;
}
/** Stripe-Signature: t=<time>,v1=<HMAC-SHA256(secret, t + "." + body)>; 5 minutes tolerance */
export async function stripeSigOk(secret, header, body, now = Date.now()) {
  if (!secret || !header) return false;
  const parts = Object.fromEntries(String(header).split(",").map((x) => x.split("=")).filter((x) => x.length === 2).map(([a, b]) => [a.trim(), b.trim()]));
  const sigs = String(header).split(",").filter((x) => x.trim().startsWith("v1=")).map((x) => x.trim().slice(3));
  const t = Number(parts.t);
  if (!t || !sigs.length || Math.abs(now / 1000 - t) > 300) return false;
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const want = hex(await crypto.subtle.sign("HMAC", k, enc.encode(t + "." + body)));
  return sigs.some((s) => s.length === want.length && timingEq(s, want));
}
function timingEq(a, b) { let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

// ---------------------------------------------------------------- NOWPayments
const sortKeys = (v) => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v;
/** x-nowpayments-sig = HMAC-SHA512(IPN secret, JSON with sorted keys) */
export async function nowSigOk(secret, header, body) {
  if (!secret || !header) return false;
  let o; try { o = JSON.parse(body); } catch { return false; }
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  const want = hex(await crypto.subtle.sign("HMAC", k, enc.encode(JSON.stringify(sortKeys(o)))));
  return String(header).length === want.length && timingEq(String(header).toLowerCase(), want);
}

// ---------------------------------------------------------------- orders
const getOrder = (env, id) => env.DB.prepare("SELECT * FROM pay_order WHERE id = ?").bind(id).first();
const rails = (env, c) => ({
  card: !!(c.card && env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET),
  crypto: !!(c.crypto && env.NOWPAY_API_KEY && env.NOWPAY_IPN_SECRET),
  manual: !!(c.manual && c.manualText),
});

/** the order is paid: licence for its device (+ codes for the other devices of a bundle). Safe to call twice. */
export async function markPaid(env, o, extra = {}) {
  const now = Date.now();
  const r = await env.DB.prepare("UPDATE pay_order SET state = 'paid', paid_at = ?, ext_id = COALESCE(?, ext_id), pi = COALESCE(?, pi), email = COALESCE(?, email) WHERE id = ? AND state NOT IN ('paid','refunded')")
    .bind(now, extra.ext || null, extra.pi || null, extra.email || null, o.id).run();
  if (!r.meta || !r.meta.changes) return false;
  if (!o.fp) return true;
  const licId = await extend(env, o.app, o.fp, o.days, "std", o.rail === "card" ? "stripe" : o.rail, o.id);
  let codes = null;
  if (o.devices > 1) codes = JSON.stringify(await makeCodes(env, o.app, o.devices - 1, o.days, "order " + o.id));
  await env.DB.prepare("UPDATE pay_order SET lic_id = ?, codes = COALESCE(?, codes) WHERE id = ?").bind(licId, codes, o.id).run();
  await event(env, o.app, o.fp, "paid", o.rail + " " + (o.amount / 100).toFixed(2) + " " + o.cur + " · " + o.id);
  if (env.onPaid) await env.onPaid(o);
  return true;
}
/** money went back (refund in Stripe, chargeback, or by the owner): the days of that order are taken off */
async function markRefunded(env, o, why) {
  const r = await env.DB.prepare("UPDATE pay_order SET state = 'refunded', note = ? WHERE id = ? AND state = 'paid'").bind(why, o.id).run();
  if (!r.meta || !r.meta.changes) return false;
  if (o.lic_id) await shorten(env, o.app, o.lic_id, o.days * (o.devices > 1 ? 1 : 1), why);
  if (o.codes) {   // codes of a bundle that nobody used yet stop working
    await env.DB.prepare("UPDATE voucher SET disabled = 1 WHERE app = ? AND batch = ? AND used_at IS NULL").bind(o.app, "order " + o.id).run();
  }
  return true;
}

// ---------------------------------------------------------------- public routes
export async function payRoute(req, env, url) {
  const p = url.pathname;
  const origin = url.origin;

  if (p === "/v1/pay/stripe") return stripeHook(req, env);
  if (p === "/v1/pay/nowpay") return nowHook(req, env);

  if (p === "/v1/pay/order") {
    const id = String(url.searchParams.get("id") || "").toUpperCase();
    const o = ID_RX.test(id) ? await getOrder(env, id) : null;
    if (!o) return out({ error: "order" }, 404);
    const cfg = await licConfig(env, o.app);
    const res = { id: o.id, app: o.app, state: o.state, rail: o.rail, plan: o.plan, days: o.days, amount: o.amount, cur: o.cur, pub: o.fp ? pubId(o.fp, cfg.prefix) : null };
    if (o.state === "paid" && o.fp) {
      const lic = o.lic_id ? await env.DB.prepare("SELECT end, key FROM license WHERE id = ?").bind(o.lic_id).first() : null;
      if (lic) { res.end = lic.end; res.key = lic.key; }
      res.codes = o.codes ? JSON.parse(o.codes) : [];
    }
    return out(res);
  }

  const q = req.method === "POST" ? (await req.json().catch(() => null)) || {} : Object.fromEntries(url.searchParams);
  const app = String(q.app || "");
  if (!APP_RX.test(app)) return out({ error: "app" }, 400);
  const [cfg, pc] = await Promise.all([licConfig(env, app), payConfig(env, app)]);
  const dev = async () => {
    const d = String(q.d || q.fp || "").trim();
    return d ? FP_RX.test(d) ? env.DB.prepare("SELECT * FROM lic_device WHERE app = ? AND fp = ?").bind(app, d).first() : findDevice(env, app, d) : null;
  };

  if (p === "/v1/pay/info") {
    const d = await dev();
    const have = [...new Set(pc.plans.flatMap((x) => Object.keys(x.prices)))];
    const cur = CURS.includes(q.cur) && have.includes(q.cur) ? q.cur : curFor(req.cf && req.cf.country, have);
    let device = null;
    if (d) {
      const st = await stateOf(env, app, d, cfg);
      const sub = await env.DB.prepare("SELECT state, cancel_at_end, period_end FROM pay_sub WHERE app = ? AND fp = ? ORDER BY created DESC LIMIT 1").bind(app, d.fp).first();
      device = { pub: pubId(d.fp, cfg.prefix), st: st.st, exp: st.exp, model: d.model, sub: sub ? { state: sub.state, cancelAtEnd: !!sub.cancel_at_end, periodEnd: sub.period_end } : null };
    }
    return out({
      app, name: pc.name || app, prefix: cfg.prefix, on: !!cfg.on, device, cur, curs: have,
      plans: pc.plans.map((x) => ({ id: x.id, label: x.label, days: x.days, devices: x.devices, recurring: x.recurring, prices: x.prices })),
      rails: rails(env, pc), manualText: pc.manual ? pc.manualText : "", donate: pc.donate,
      legal: { seller: pc.seller, impressum: pc.impressum, terms: pc.terms, privacy: pc.privacy, support: pc.support },
    });
  }

  if (req.method !== "POST") return out({ error: "method" }, 405);

  if (p === "/v1/pay/start") {
    const tk = await ipKey(req, env, "pay");
    if (await isThrottled(env, tk)) return out({ error: "wait" }, 429);
    await fail(env, tk);   // every start counts: 10 per 15 minutes and address
    const d = await dev();
    if (!d) return out({ error: "device" }, 404);
    const plan = pc.plans.find((x) => x.id === q.plan);
    if (!plan) return out({ error: "plan" }, 400);
    const cur = String(q.cur || "");
    const amount = plan.prices[cur];
    if (!amount) return out({ error: "cur" }, 400);
    if (q.consent !== true) return out({ error: "consent" }, 400);
    const rail = String(q.rail || ""), ok = rails(env, pc);
    if (!ok[rail]) return out({ error: "rail" }, 400);
    const id = randCode(12), now = Date.now();
    const email = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(String(q.email || "")) ? q.email : null;
    const country = (req.cf && req.cf.country) || null;
    const recurring = rail === "card" && plan.recurring;
    await env.DB.prepare("INSERT INTO pay_order (id,app,fp,plan,days,devices,amount,cur,rail,state,created,email,consent_at,country) VALUES (?,?,?,?,?,?,?,?,?,'open',?,?,?,?)")
      .bind(id, app, d.fp, plan.id, plan.days, plan.devices, amount, cur, rail, now, email, now, country).run();
    const name = (pc.name || app) + " · " + (plan.label.en || plan.id) + " · " + pubId(d.fp, cfg.prefix);
    const lang = ["ar", "en", "de"].includes(q.lang) ? q.lang : "en";
    const done = origin + "/buy?app=" + app + "&o=" + id + "&l=" + lang;
    const back = origin + "/buy?app=" + app + "&d=" + pubId(d.fp, cfg.prefix) + "&l=" + lang;

    if (rail === "card") {
      const meta = { order: id, app, fp: d.fp };
      const s = await stripe(env, "POST", "checkout/sessions", {
        mode: recurring ? "subscription" : "payment",
        client_reference_id: id, success_url: done, cancel_url: back, locale: lang === "ar" ? "auto" : lang,
        customer_email: email || undefined,
        line_items: { 0: { quantity: 1, price_data: { currency: cur.toLowerCase(), unit_amount: amount, product_data: { name }, recurring: recurring ? interval(plan.days) : undefined } } },
        metadata: meta,
        subscription_data: recurring ? { metadata: meta } : undefined,
        payment_intent_data: recurring ? undefined : { metadata: meta },
        automatic_tax: pc.stripeTax ? { enabled: true } : undefined,
        billing_address_collection: pc.stripeTax ? "required" : undefined,
      });
      await env.DB.prepare("UPDATE pay_order SET ext_id = ? WHERE id = ?").bind(s.id, id).run();
      return out({ url: s.url, order: id });
    }
    if (rail === "crypto") {
      const r = await (env.FETCH || fetch)("https://api.nowpayments.io/v1/invoice", {
        method: "POST", headers: { "x-api-key": env.NOWPAY_API_KEY, "content-type": "application/json" },
        body: JSON.stringify({ price_amount: amount / 100, price_currency: cur.toLowerCase(), order_id: id, order_description: name, ipn_callback_url: origin + "/v1/pay/nowpay", success_url: done, cancel_url: back }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.invoice_url) { await env.DB.prepare("UPDATE pay_order SET state = 'failed', note = ? WHERE id = ?").bind("gateway " + r.status, id).run(); return out({ error: "gateway" }, 502); }
      await env.DB.prepare("UPDATE pay_order SET ext_id = ? WHERE id = ?").bind(String(j.id || ""), id).run();
      return out({ url: j.invoice_url, order: id });
    }
    // manual: the buyer transfers with the order number as reference, the owner confirms it in the panel
    return out({ order: id, ref: cfg.prefix + "-" + id, text: pc.manualText, amount, cur });
  }

  if (p === "/v1/pay/redeem") {
    const tk = await ipKey(req, env, "lic");
    if (await isThrottled(env, tk)) return out({ error: "wait" }, 429);
    const d = await dev();
    if (!d) return out({ error: "device" }, 404);
    const v = await findVoucher(env, app, q.code);
    if (!v) { await fail(env, tk); return out({ error: "code" }, 404); }
    if (v.used_at || !(await useVoucher(env, app, d.fp, v))) return out({ error: "used" }, 409);
    const st = await stateOf(env, app, d, cfg);
    return out({ ok: true, st: st.st, exp: st.exp });
  }

  if (p === "/v1/pay/portal") {
    const tk = await ipKey(req, env, "lic");
    if (await isThrottled(env, tk)) return out({ error: "wait" }, 429);
    const key = String(q.key || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
    const lic = /^[0-9A-Z]{16}$/.test(key) ? await env.DB.prepare("SELECT fp FROM license WHERE app = ? AND key = ? AND revoked = 0").bind(app, key).first() : null;
    if (!lic) { await fail(env, tk); return out({ error: "key" }, 404); }
    const sub = await env.DB.prepare("SELECT customer FROM pay_sub WHERE app = ? AND fp = ? AND customer IS NOT NULL ORDER BY created DESC LIMIT 1").bind(app, lic.fp).first();
    if (!sub || !env.STRIPE_SECRET_KEY) return out({ error: "nosub" }, 404);
    const s = await stripe(env, "POST", "billing_portal/sessions", { customer: sub.customer, return_url: origin + "/buy?app=" + app + "&d=" + pubId(lic.fp, cfg.prefix) });
    return out({ url: s.url });
  }
  return out({ error: "not found" }, 404);
}

/** POST /v1/pay/claim lives outside the per-app part (it only needs the order number) */
export async function payClaim(req, env) {
  const b = (await req.json().catch(() => null)) || {};
  const id = String(b.id || "").toUpperCase();
  const o = ID_RX.test(id) ? await getOrder(env, id) : null;
  if (!o || o.rail !== "manual") return out({ error: "order" }, 404);
  if (o.state === "open") await env.DB.prepare("UPDATE pay_order SET state = 'claimed', note = ? WHERE id = ?").bind(str(b.note, 200), id).run();
  if (env.onClaim && o.state === "open") await env.onClaim(o);
  return out({ ok: true });
}

// ---------------------------------------------------------------- webhooks
async function once(env, id, fn) {
  if (await env.DB.prepare("SELECT 1 AS x FROM pay_event WHERE id = ?").bind(id).first()) return out({ ok: true, dup: true });
  await fn();
  await env.DB.prepare("INSERT OR IGNORE INTO pay_event (id, t) VALUES (?, ?)").bind(id, Date.now()).run();
  return out({ ok: true });
}

async function stripeHook(req, env) {
  const body = await req.text();
  if (!(await stripeSigOk(env.STRIPE_WEBHOOK_SECRET, req.headers.get("stripe-signature"), body))) return out({ error: "sig" }, 400);
  const ev = JSON.parse(body);
  const o = ev.data && ev.data.object || {};
  return once(env, "st:" + ev.id, async () => {
    if (ev.type === "checkout.session.completed" || ev.type === "checkout.session.async_payment_succeeded") {
      const id = (o.metadata && o.metadata.order) || o.client_reference_id;
      const ord = id && await getOrder(env, id);
      if (!ord) return;
      await env.DB.prepare("UPDATE pay_order SET ext_id = ?, customer = COALESCE(?, customer), sub_id = COALESCE(?, sub_id), email = COALESCE(?, email) WHERE id = ?")
        .bind(o.id, o.customer || null, o.subscription || null, (o.customer_details && o.customer_details.email) || null, id).run();
      if (o.subscription) await upsertSub(env, { id: o.subscription, app: ord.app, fp: ord.fp, customer: o.customer, order_id: id, state: "active" });
      // a one-time payment is done here; a subscription's money comes with invoice.paid
      if (o.mode === "payment" && o.payment_status === "paid") await markPaid(env, ord, { pi: o.payment_intent, email: o.customer_details && o.customer_details.email });
      return;
    }
    if (ev.type === "invoice.paid") {
      if (!o.amount_paid) return;
      const subId = o.subscription || (o.parent && o.parent.subscription_details && o.parent.subscription_details.subscription);
      if (!subId) return;
      let meta = (o.parent && o.parent.subscription_details && o.parent.subscription_details.metadata) || (o.subscription_details && o.subscription_details.metadata) || {};
      if (!meta.order) meta = (await stripe(env, "GET", "subscriptions/" + subId)).metadata || {};
      const first = meta.order && await getOrder(env, meta.order);
      if (!first) return;
      const line = o.lines && o.lines.data && o.lines.data[0];
      await upsertSub(env, { id: subId, app: first.app, fp: first.fp, customer: o.customer, order_id: first.id, state: "active", period_end: line && line.period ? line.period.end * 1000 : null });
      const pi = typeof o.payment_intent === "string" ? o.payment_intent : null;
      if (first.state !== "paid" && first.state !== "refunded") {   // the first year
        await markPaid(env, first, { ext: o.id, pi, email: o.customer_email });
        return;
      }
      if (await env.DB.prepare("SELECT 1 AS x FROM pay_order WHERE ext_id = ?").bind(o.id).first()) return;
      // a renewal: its own order, so every year shows in the finance view
      const id = randCode(12), now = Date.now();
      await env.DB.prepare("INSERT INTO pay_order (id,app,fp,plan,days,devices,amount,cur,rail,state,created,ext_id,sub_id,customer,parent,country) VALUES (?,?,?,?,?,1,?,?,'card','open',?,?,?,?,?,?)")
        .bind(id, first.app, first.fp, first.plan, first.days, o.amount_paid, String(o.currency || first.cur).toUpperCase(), now, o.id, subId, o.customer || null, first.id, first.country).run();
      await markPaid(env, await getOrder(env, id), { pi });
      return;
    }
    if (ev.type === "customer.subscription.updated" || ev.type === "customer.subscription.deleted") {
      await env.DB.prepare("UPDATE pay_sub SET state = ?, cancel_at_end = ?, period_end = COALESCE(?, period_end), updated = ? WHERE id = ?")
        .bind(ev.type.endsWith("deleted") ? "canceled" : String(o.status || "active"), o.cancel_at_period_end ? 1 : 0, o.current_period_end ? o.current_period_end * 1000 : null, Date.now(), o.id).run();
      return;
    }
    if (ev.type === "charge.refunded" || ev.type === "charge.dispute.created") {
      const pi = ev.type === "charge.refunded" ? o.payment_intent : o.payment_intent;
      if (ev.type === "charge.refunded" && o.amount_refunded < o.amount) return;   // part refund: the owner decides in the panel
      let ord = pi ? await env.DB.prepare("SELECT * FROM pay_order WHERE pi = ?").bind(pi).first() : null;
      if (!ord && o.invoice) ord = await env.DB.prepare("SELECT * FROM pay_order WHERE ext_id = ?").bind(o.invoice).first();
      if (ord) await markRefunded(env, ord, ev.type === "charge.refunded" ? "refund" : "dispute");
    }
  });
}

async function upsertSub(env, s) {
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO pay_sub (id,app,fp,customer,order_id,state,cancel_at_end,period_end,created,updated) VALUES (?,?,?,?,?,?,0,?,?,?)
      ON CONFLICT(id) DO UPDATE SET customer = COALESCE(excluded.customer, customer), period_end = COALESCE(excluded.period_end, period_end), updated = excluded.updated`)
    .bind(s.id, s.app, s.fp, s.customer || null, s.order_id, s.state, s.period_end || null, now, now).run();
}

async function nowHook(req, env) {
  const body = await req.text();
  if (!(await nowSigOk(env.NOWPAY_IPN_SECRET, req.headers.get("x-nowpayments-sig"), body))) return out({ error: "sig" }, 400);
  const b = JSON.parse(body);
  const ord = ID_RX.test(String(b.order_id || "")) ? await getOrder(env, b.order_id) : null;
  if (!ord || ord.rail !== "crypto") return out({ ok: true });
  return once(env, "np:" + b.payment_id + ":" + b.payment_status, async () => {
    if (b.payment_status === "finished" || b.payment_status === "confirmed") await markPaid(env, ord, { pi: "np:" + b.payment_id });
    else if (b.payment_status === "partially_paid") await env.DB.prepare("UPDATE pay_order SET note = ? WHERE id = ? AND state = 'open'").bind("partly paid: " + b.actually_paid + " " + b.pay_currency, ord.id).run();
    else if (b.payment_status === "failed" || b.payment_status === "expired") await env.DB.prepare("UPDATE pay_order SET state = 'failed', note = ? WHERE id = ? AND state = 'open'").bind(b.payment_status, ord.id).run();
  });
}

// ---------------------------------------------------------------- admin (/api/pay/*)
export async function payAdmin(req, env, url, audit) {
  const p = url.pathname;
  const app = url.searchParams.get("app") || "fa-iptv";
  if (!APP_RX.test(app)) return out({ error: "app" }, 400);
  const b = req.method === "POST" ? (await req.json().catch(() => null)) || {} : {};
  const now = Date.now();
  const [cfg, pc] = await Promise.all([licConfig(env, app), payConfig(env, app)]);

  if (p === "/api/pay/overview") {
    const sum = (since) => env.DB.prepare("SELECT cur, rail, COUNT(*) AS n, SUM(amount) AS amount FROM pay_order WHERE app = ? AND state = 'paid' AND paid_at >= ? GROUP BY cur, rail").bind(app, since).all();
    const y = new Date(now); const yearStart = Date.UTC(y.getUTCFullYear(), 0, 1), monthStart = Date.UTC(y.getUTCFullYear(), y.getUTCMonth(), 1);
    const state = String(url.searchParams.get("state") || "");
    const [m, yr, all, refunds, subs, orders] = await Promise.all([
      sum(monthStart), sum(yearStart), sum(0),
      env.DB.prepare("SELECT cur, COUNT(*) AS n, SUM(amount) AS amount FROM pay_order WHERE app = ? AND state = 'refunded' GROUP BY cur").bind(app).all(),
      env.DB.prepare("SELECT SUM(state IN ('active','trialing','past_due') AND cancel_at_end = 0) AS renewing, SUM(state IN ('active','trialing','past_due') AND cancel_at_end = 1) AS ending, SUM(state = 'canceled') AS canceled FROM pay_sub WHERE app = ?").bind(app).first(),
      env.DB.prepare("SELECT * FROM pay_order WHERE app = ? AND (? = '' OR state = ?) ORDER BY (state = 'claimed') DESC, created DESC LIMIT 200").bind(app, state, state).all(),
    ]);
    return out({
      config: pc, ready: { stripe: !!(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET), crypto: !!(env.NOWPAY_API_KEY && env.NOWPAY_IPN_SECRET) },
      licOn: !!cfg.on, revenue: { month: m.results, year: yr.results, all: all.results, refunds: refunds.results },
      subs: { renewing: (subs && subs.renewing) || 0, ending: (subs && subs.ending) || 0, canceled: (subs && subs.canceled) || 0 },
      orders: orders.results.map((o) => ({ id: o.id, pub: o.fp ? pubId(o.fp, cfg.prefix) : null, plan: o.plan, days: o.days, devices: o.devices, amount: o.amount, cur: o.cur, rail: o.rail, state: o.state, created: o.created, paidAt: o.paid_at, email: o.email, note: o.note, country: o.country, parent: o.parent, sub: !!o.sub_id })),
    });
  }
  if (p === "/api/pay/config" && req.method === "POST") {
    const c = cleanPayConfig(b, pc);
    await env.DB.prepare("INSERT INTO meta (k,v,t) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, t=excluded.t").bind("pay:" + app, JSON.stringify(c), now).run();
    await audit("pay-config", app, c.plans.map((x) => x.id + ":" + Object.entries(x.prices).map(([k, v]) => (v / 100).toFixed(2) + k).join("/")).join(" ") + " card=" + c.card + " crypto=" + c.crypto + " manual=" + c.manual);
    return out({ ok: true, config: c });
  }
  const id = String(b.id || "").toUpperCase();
  const o = ID_RX.test(id) ? await env.DB.prepare("SELECT * FROM pay_order WHERE id = ? AND app = ?").bind(id, app).first() : null;
  if (p === "/api/pay/confirm" && req.method === "POST") {
    if (!o || !["open", "claimed", "failed"].includes(o.state)) return out({ error: "order" }, 404);
    await markPaid(env, o, {});
    await audit("pay-confirm", app, o.id + " " + (o.amount / 100).toFixed(2) + " " + o.cur);
    return out({ ok: true });
  }
  if (p === "/api/pay/reject" && req.method === "POST") {
    if (!o || !["open", "claimed"].includes(o.state)) return out({ error: "order" }, 404);
    await env.DB.prepare("UPDATE pay_order SET state = 'canceled' WHERE id = ?").bind(o.id).run();
    await audit("pay-reject", app, o.id);
    return out({ ok: true });
  }
  if (p === "/api/pay/refund" && req.method === "POST") {
    if (!o || o.state !== "paid") return out({ error: "order" }, 404);
    await markRefunded(env, o, "owner");
    await audit("pay-refund", app, o.id);
    return out({ ok: true, note: o.rail === "card" ? "stripe" : null });
  }
  return out({ error: "not found" }, 404);
}
