// Per-device app licences (FA IPTV first, any app later): free trial, signed licence, activation codes, requests.
//
// A device is known by a hashed hardware fingerprint the app computes (Android: Widevine device id, fallback
// ANDROID_ID; Tizen: product DUID), SHA-256 with an app salt: 64 hex characters. It survives reinstalls and, on
// most devices, a factory reset, so the trial cannot be restarted and a paid licence comes back by itself.
// The public device id shown to people (FA-XXXX-XXXX) is the first 8 characters of that hash.
//
// The answer is a token signed with Ed25519 (secret LIC_PRIVATE_KEY, PKCS#8 base64; the public key is in the apps):
//   token = base64url(JSON payload) + "." + base64url(signature over the payload text)
//   payload {v, app, fp, pub, st, exp, grace, plan, feats, key, iat, off}
//     st: off (system switched off: everything allowed) | trial | active | grace | expired | blocked
//     exp: end of trial or licence (ms) · iat: server time · off: works without internet until then
// The app verifies the signature, refuses a token for another fingerprint, and never trusts its own clock
// earlier than iat.
//
// Apps:  GET  /v1/lic/pub                                               → {alg, key}  (public key, raw base64)
//        POST /v1/lic/check    {app, fp, alt?, platform?, model?, ver?}  → {token, ...payload}
//        POST /v1/lic/redeem   {app, fp, code}                           → {token, ...} | 404 | 409 used | 429
//        POST /v1/lic/transfer {app, fp, key}                            → {token, ...} | 404 | 403 {limit} | 429
//        POST /v1/lic/request  {app, fp, kind: "trial"|"transfer", msg?} → {ok, id}
// Admin (cookie, see worker.js): /api/lic/*  (licAdmin below)

const APP_RX = /^[a-z0-9][a-z0-9-]{1,31}$/;
const FP_RX = /^[0-9a-f]{64}$/;
const CODE_RX = /^[0-9A-Z]{12}$/;
const KEY_RX = /^[0-9A-Z]{16}$/;
const DAY = 86_400_000;
const FAIL_MAX = 10, FAIL_WINDOW = 15 * 60_000;
// Crockford base32 without I L O U: easy to read aloud and to type with a remote
const ALPHA = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export const LIC_DEFAULTS = { on: false, trialDays: 7, graceDays: 7, transfersPerYear: 2, offlineDays: 14, refreshHours: 24 };
// Letters in front of the public device number (FA-XXXX-XXXX). Must match the app's client (LIC_PREFIX in App-Template).
const PREFIX = { "fa-iptv": "FA", "device-agent": "DA", "mawaqit-home": "MH", "mawaqit-alathan": "MA" };
export const prefixOf = (app) => PREFIX[app] || app.split("-").map((w) => w[0]).join("").slice(0, 3).toUpperCase() || "AP";

import { CORS } from "./sync.js";

// app answers carry CORS (the Tizen app calls from its own file origin); admin answers are same-origin anyway
const out = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS } });
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : null);
const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

/** FA-XXXX-XXXX from the fingerprint hash (same rule as the apps) */
export const pubId = (fp, prefix = "FA") => prefix + "-" + fp.slice(0, 4).toUpperCase() + "-" + fp.slice(4, 8).toUpperCase();
/** what a person types: upper case, letters and digits only, the easily confused letters mapped */
export const normCode = (s) => String(s || "").toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/[IL]/g, "1").replace(/O/g, "0").replace(/U/g, "V");
export function randCode(n) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  let s = "";
  for (const x of b) s += ALPHA[x & 31];
  return s;
}
export const fmtCode = (c) => c.match(/.{1,4}/g).join("-");

// ---------------------------------------------------------------- config (meta table, one entry per app)
export async function licConfig(env, app) {
  const r = await env.DB.prepare("SELECT v FROM meta WHERE k = ?").bind("lic:" + app).first();
  let c = {};
  try { c = r ? JSON.parse(r.v) : {}; } catch {}
  return { ...LIC_DEFAULTS, prefix: prefixOf(app), ...c };
}
const saveConfig = (env, app, c) =>
  env.DB.prepare("INSERT INTO meta (k,v,t) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, t=excluded.t").bind("lic:" + app, JSON.stringify(c), Date.now()).run();

export const event = (env, app, fp, kind, detail) =>
  env.DB.prepare("INSERT INTO lic_event (t,app,fp,kind,detail) VALUES (?,?,?,?,?)").bind(Date.now(), app, fp, kind, detail == null ? null : String(detail).slice(0, 300)).run();

// ---------------------------------------------------------------- signing
let keyCache = null;
async function signKey(env) {
  if (!env.LIC_PRIVATE_KEY) return null;
  if (keyCache && keyCache.src === env.LIC_PRIVATE_KEY) return keyCache.key;
  const raw = Uint8Array.from(atob(env.LIC_PRIVATE_KEY.trim()), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", raw, { name: "Ed25519" }, false, ["sign"]);
  keyCache = { src: env.LIC_PRIVATE_KEY, key };
  return key;
}
export async function sign(env, payload) {
  const key = await signKey(env);
  if (!key) return null;
  const text = JSON.stringify(payload);
  const sig = await crypto.subtle.sign({ name: "Ed25519" }, key, enc.encode(text));
  return b64u(enc.encode(text)) + "." + b64u(sig);
}

// ---------------------------------------------------------------- throttle (shared table with the admin login)
export async function ipKey(req, env, what) {
  const k = await crypto.subtle.importKey("raw", enc.encode(env.ADMIN_PASSWORD || "lic"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return what + ":" + hex(await crypto.subtle.sign("HMAC", k, enc.encode("ip:" + (req.headers.get("cf-connecting-ip") || "")))).slice(0, 24);
}
export async function isThrottled(env, k) {
  const r = await env.DB.prepare("SELECT n, until FROM throttle WHERE k = ?").bind(k).first();
  return !!(r && r.until > Date.now() && r.n >= FAIL_MAX);
}
export const fail = (env, k) => {
  const now = Date.now();
  return env.DB.prepare(`INSERT INTO throttle (k,n,until) VALUES (?1,1,?2) ON CONFLICT(k) DO UPDATE SET
      n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END`).bind(k, now + FAIL_WINDOW, now).run();
};

// ---------------------------------------------------------------- state of one device
/** the device row; a known fallback fingerprint (alt) moves the row to the new main fingerprint */
async function device(env, app, fp, alt, info, cfg) {
  const now = Date.now();
  let d = await env.DB.prepare("SELECT * FROM lic_device WHERE app = ? AND fp = ?").bind(app, fp).first();
  if (!d && alt) {
    d = await env.DB.prepare("SELECT * FROM lic_device WHERE app = ? AND alt = ?").bind(app, alt).first();
    if (d) {
      await env.DB.batch([
        env.DB.prepare("UPDATE lic_device SET fp = ? WHERE app = ? AND fp = ?").bind(fp, app, d.fp),
        env.DB.prepare("UPDATE license SET fp = ? WHERE app = ? AND fp = ?").bind(fp, app, d.fp),
        env.DB.prepare("UPDATE lic_request SET fp = ? WHERE app = ? AND fp = ?").bind(fp, app, d.fp),
      ]);
      await event(env, app, fp, "rebind", d.fp.slice(0, 8));
      d.fp = fp;
    }
  }
  if (!d) {
    d = { app, fp, alt: alt || null, platform: info.platform, model: info.model, ver: info.ver, first: now, seen: now, trial_end: now + cfg.trialDays * DAY, blocked: 0, note: null };
    await env.DB.prepare("INSERT INTO lic_device (app,fp,alt,platform,model,ver,first,seen,trial_end,blocked) VALUES (?,?,?,?,?,?,?,?,?,0)")
      .bind(app, fp, d.alt, d.platform, d.model, d.ver, now, now, d.trial_end).run();
    await event(env, app, fp, "trial", cfg.trialDays + "d");
  } else {
    await env.DB.prepare("UPDATE lic_device SET seen = ?, alt = COALESCE(?, alt), platform = COALESCE(?, platform), model = COALESCE(?, model), ver = COALESCE(?, ver) WHERE app = ? AND fp = ?")
      .bind(now, alt || null, info.platform, info.model, info.ver, app, fp).run();
  }
  return d;
}

/** the licence that counts for a device: the one that runs longest */
export const activeLicense = (env, app, fp) =>
  env.DB.prepare("SELECT * FROM license WHERE app = ? AND fp = ? AND revoked = 0 ORDER BY end DESC LIMIT 1").bind(app, fp).first();

export async function stateOf(env, app, d, cfg, now = Date.now()) {
  const lic = await activeLicense(env, app, d.fp);
  const base = { v: 1, app, fp: d.fp, pub: pubId(d.fp, cfg.prefix), grace: cfg.graceDays * DAY, iat: now, off: now + cfg.offlineDays * DAY, plan: null, feats: [], key: null };
  if (!cfg.on) return { ...base, st: "off", exp: now + cfg.offlineDays * DAY };
  if (d.blocked) return { ...base, st: "blocked", exp: now };
  if (lic && lic.end > d.trial_end) {
    const st = lic.end > now ? "active" : lic.end + cfg.graceDays * DAY > now ? "grace" : "expired";
    return { ...base, st, exp: lic.end, plan: lic.plan, feats: JSON.parse(lic.feats || "[]"), key: lic.key };
  }
  return { ...base, st: d.trial_end > now ? "trial" : "expired", exp: d.trial_end };
}

async function answer(env, app, d, cfg) {
  const p = await stateOf(env, app, d, cfg);
  const token = await sign(env, p);
  if (!token) return out({ error: "nokey" }, 503);
  return out({ token, ...p, transfersPerYear: cfg.transfersPerYear });
}

const fpOk = (s) => typeof s === "string" && FP_RX.test(s);

// ---------------------------------------------------------------- app routes
export async function licRoute(req, env, url) {
  const p = url.pathname;
  if (p === "/v1/lic/pub") return out({ alg: "Ed25519", key: env.LIC_PUBLIC_KEY || null });
  if (req.method !== "POST") return out({ error: "method" }, 405);
  const b = await req.json().catch(() => null);
  if (!b || typeof b.app !== "string" || !APP_RX.test(b.app) || !fpOk(b.fp)) return out({ error: "bad" }, 400);
  const app = b.app, fp = b.fp;
  const alt = fpOk(b.alt) && b.alt !== fp ? b.alt : null;
  const cfg = await licConfig(env, app);
  const info = { platform: str(b.platform, 24), model: str(b.model, 60), ver: str(b.ver, 24) };

  if (p === "/v1/lic/check") {
    const d = await device(env, app, fp, alt, info, cfg);
    return answer(env, app, d, cfg);
  }

  if (p === "/v1/lic/redeem") {
    const tk = await ipKey(req, env, "lic");
    if (await isThrottled(env, tk)) return out({ error: "wait" }, 429);
    const v = await findVoucher(env, app, b.code);
    if (!v) { await fail(env, tk); return out({ error: "code" }, 404); }
    if (v.used_at) return out({ error: "used" }, 409);
    const d = await device(env, app, fp, alt, info, cfg);
    if (!(await useVoucher(env, app, fp, v))) return out({ error: "used" }, 409);
    return answer(env, app, d, cfg);
  }

  if (p === "/v1/lic/transfer") {
    const tk = await ipKey(req, env, "lic");
    if (await isThrottled(env, tk)) return out({ error: "wait" }, 429);
    const key = normCode(b.key);
    const lic = KEY_RX.test(key) ? await env.DB.prepare("SELECT * FROM license WHERE app = ? AND key = ? AND revoked = 0").bind(app, key).first() : null;
    if (!lic) { await fail(env, tk); return out({ error: "key" }, 404); }
    const d = await device(env, app, fp, alt, info, cfg);
    if (lic.fp === fp) return answer(env, app, d, cfg);
    const moves = JSON.parse(lic.moves || "[]").filter((t) => t > Date.now() - 365 * DAY);
    if (moves.length >= cfg.transfersPerYear) return out({ error: "limit", limit: cfg.transfersPerYear }, 403);
    moves.push(Date.now());
    await env.DB.prepare("UPDATE license SET fp = ?, moves = ? WHERE id = ?").bind(fp, JSON.stringify(moves), lic.id).run();
    await event(env, app, fp, "transfer", "from " + pubId(lic.fp, cfg.prefix));
    return answer(env, app, d, cfg);
  }

  if (p === "/v1/lic/request") {
    const kind = b.kind === "transfer" ? "transfer" : "trial";
    const d = await env.DB.prepare("SELECT fp FROM lic_device WHERE app = ? AND fp = ?").bind(app, fp).first();
    if (!d) return out({ error: "unknown" }, 404);
    const open = await env.DB.prepare("SELECT id FROM lic_request WHERE app = ? AND fp = ? AND kind = ? AND state = 'open'").bind(app, fp, kind).first();
    if (open) return out({ ok: true, id: open.id, already: true });
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM lic_request WHERE app = ? AND fp = ? AND t > ?").bind(app, fp, Date.now() - 30 * DAY).first();
    if (n && n.n >= 5) return out({ error: "wait" }, 429);
    const r = await env.DB.prepare("INSERT INTO lic_request (app,fp,kind,msg,t,state) VALUES (?,?,?,?,?,'open') RETURNING id")
      .bind(app, fp, kind, str(b.msg, 300), Date.now()).first();
    return out({ ok: true, id: r.id });
  }
  return out({ error: "not found" }, 404);
}

/** a live activation code (not disabled; may be used already: check used_at) or null */
export async function findVoucher(env, app, raw) {
  const code = normCode(raw);
  if (!CODE_RX.test(code)) return null;
  const v = await env.DB.prepare("SELECT * FROM voucher WHERE hash = ? AND app = ?").bind(await sha("v:" + code), app).first();
  return v && !v.disabled ? v : null;
}
/** spends a code on a device; false when another device was faster */
export async function useVoucher(env, app, fp, v) {
  // mark first (a second device with the same code loses the race instead of getting a free licence)
  const r = await env.DB.prepare("UPDATE voucher SET used_at = ?, used_fp = ? WHERE hash = ? AND used_at IS NULL").bind(Date.now(), fp, v.hash).run();
  if (!r.meta || !r.meta.changes) return false;
  await extend(env, app, fp, v.days, v.plan, "code", v.batch);
  return true;
}
/** makes n codes of a batch; answers the codes as people type them (shown once, only hashes are stored) */
export async function makeCodes(env, app, n, days, batch) {
  const now = Date.now(), codes = [], stmts = [];
  for (let i = 0; i < n; i++) {
    const c = randCode(12);
    codes.push(fmtCode(c));
    stmts.push(env.DB.prepare("INSERT INTO voucher (hash,app,batch,days,plan,created,disabled) VALUES (?,?,?,?,?,?,0)").bind(await sha("v:" + c), app, batch, days, "std", now));
  }
  if (stmts.length) await env.DB.batch(stmts);
  return codes;
}
/** takes days off the licence a payment gave (refund, chargeback); never below now */
export async function shorten(env, app, licId, days, why) {
  const lic = await env.DB.prepare("SELECT * FROM license WHERE app = ? AND id = ?").bind(app, licId).first();
  if (!lic) return;
  const end = Math.max(Date.now(), lic.end - days * DAY);
  await env.DB.prepare("UPDATE license SET end = ? WHERE id = ?").bind(end, lic.id).run();
  await event(env, app, lic.fp, "shorten", why + " -" + days + "d");
}

/** adds days to the device's licence (from its end if it still runs, else from now), or creates one */
export async function extend(env, app, fp, days, plan, source, ref) {
  const now = Date.now();
  const lic = await activeLicense(env, app, fp);
  if (lic && lic.plan === (plan || "std")) {
    const end = Math.max(lic.end, now) + days * DAY;
    await env.DB.prepare("UPDATE license SET end = ? WHERE id = ?").bind(end, lic.id).run();
    await event(env, app, fp, "extend", source + " +" + days + "d");
    return lic.id;
  }
  const id = randCode(10);
  const dev = await env.DB.prepare("SELECT trial_end FROM lic_device WHERE app = ? AND fp = ?").bind(app, fp).first();
  // a licence bought during the trial starts after the trial: no day is lost
  const start = Math.max(now, (dev && dev.trial_end) || 0);
  await env.DB.prepare("INSERT INTO license (id,app,fp,plan,feats,start,end,source,ref,key,moves,created,revoked) VALUES (?,?,?,?,?,?,?,?,?,?,'[]',?,0)")
    .bind(id, app, fp, plan || "std", "[]", start, start + days * DAY, source, ref || null, randCode(16), now).run();
  await event(env, app, fp, "license", source + " " + days + "d");
  return id;
}

// ---------------------------------------------------------------- admin (/api/lic/*, after the cookie check in worker.js)
/** a device by its public id (FA-1A2B-3C4D, case and dashes do not matter) or its full fingerprint */
export function findDevice(env, app, pub) {
  const raw = String(pub || "").trim();
  if (FP_RX.test(raw)) return env.DB.prepare("SELECT * FROM lic_device WHERE app = ? AND fp = ?").bind(app, raw).first();
  // the number is letters + 8 hex characters (FA-1A2B-3C4D); the letters may be hex too, so take the last 8
  const all = raw.toUpperCase().replace(/^[A-Z]{1,4}-/, "").replace(/[^0-9A-F]/g, "");
  const h = (all.length > 8 && all.length <= 12 ? all.slice(-8) : all).toLowerCase();
  if (h.length !== 8) return null;
  return env.DB.prepare("SELECT * FROM lic_device WHERE app = ? AND fp LIKE ? ORDER BY seen DESC LIMIT 1").bind(app, h + "%").first();
}

export async function licAdmin(req, env, url, audit) {
  const p = url.pathname;
  const app = url.searchParams.get("app") || "fa-iptv";
  if (!APP_RX.test(app)) return out({ error: "app" }, 400);
  const b = req.method === "POST" ? (await req.json().catch(() => null)) || {} : {};
  const now = Date.now();
  const cfg = await licConfig(env, app);

  if (p === "/api/lic/overview") {
    const q = (sql, ...a) => env.DB.prepare(sql).bind(app, ...a).first();
    const [dev, trial, act, soon, open, codes, used] = await Promise.all([
      q("SELECT COUNT(*) AS n FROM lic_device WHERE app = ?"),
      q("SELECT COUNT(*) AS n FROM lic_device d WHERE app = ? AND trial_end > ? AND NOT EXISTS (SELECT 1 FROM license l WHERE l.app = d.app AND l.fp = d.fp AND l.revoked = 0 AND l.end > ?)", now, now),
      q("SELECT COUNT(DISTINCT fp) AS n FROM license WHERE app = ? AND revoked = 0 AND end > ?", now),
      q("SELECT COUNT(DISTINCT fp) AS n FROM license WHERE app = ? AND revoked = 0 AND end > ? AND end < ?", now, now + 30 * DAY),
      q("SELECT COUNT(*) AS n FROM lic_request WHERE app = ? AND state = 'open'"),
      q("SELECT COUNT(*) AS n FROM voucher WHERE app = ? AND disabled = 0 AND used_at IS NULL"),
      q("SELECT COUNT(*) AS n FROM voucher WHERE app = ? AND used_at IS NOT NULL"),
    ]);
    const reqs = await env.DB.prepare("SELECT * FROM lic_request WHERE app = ? AND state = 'open' ORDER BY t LIMIT 100").bind(app).all();
    return out({
      config: cfg, keyReady: !!env.LIC_PRIVATE_KEY,
      counts: { devices: dev.n, trials: trial.n, active: act.n, endingIn30: soon.n, requests: open.n, codesFree: codes.n, codesUsed: used.n },
      requests: reqs.results.map((r) => ({ ...r, pub: pubId(r.fp, cfg.prefix), fp: undefined })),
    });
  }

  if (p === "/api/lic/config" && req.method === "POST") {
    const c = {
      on: !!b.on,
      trialDays: int(b.trialDays, 0, 90, cfg.trialDays),
      graceDays: int(b.graceDays, 0, 60, cfg.graceDays),
      transfersPerYear: int(b.transfersPerYear, 0, 20, cfg.transfersPerYear),
      offlineDays: int(b.offlineDays, 1, 60, cfg.offlineDays),
      refreshHours: int(b.refreshHours, 1, 168, cfg.refreshHours),
    };
    await saveConfig(env, app, c);
    await audit("lic-config", app, JSON.stringify(c));
    return out({ ok: true, config: c });
  }

  if (p === "/api/lic/devices") {
    const q = String(url.searchParams.get("q") || "").trim();
    const hexq = q.toUpperCase().replace(/^[A-Z]{1,4}-/, "").replace(/^FA/, "").replace(/[^0-9A-F]/g, "").toLowerCase();
    const like = "%" + q.replace(/[%_]/g, "") + "%";
    const rows = await env.DB.prepare(`SELECT d.*, (SELECT MAX(end) FROM license l WHERE l.app = d.app AND l.fp = d.fp AND l.revoked = 0) AS lic_end
        FROM lic_device d WHERE d.app = ? AND (? = '' OR d.fp LIKE ? OR d.model LIKE ? OR IFNULL(d.note,'') LIKE ?) ORDER BY d.seen DESC LIMIT 200`)
      .bind(app, q, (hexq || "-") + "%", like, like).all();
    return out({ devices: rows.results.map((d) => ({ pub: pubId(d.fp, cfg.prefix), platform: d.platform, model: d.model, ver: d.ver, first: d.first, seen: d.seen, trialEnd: d.trial_end, licEnd: d.lic_end, blocked: !!d.blocked, note: d.note })) });
  }

  // everything below works on one device, named by its public id
  const d = await findDevice(env, app, b.pub || url.searchParams.get("pub"));
  if (p === "/api/lic/device") {
    if (!d) return out({ error: "device" }, 404);
    const [lics, evs, reqs] = await Promise.all([
      env.DB.prepare("SELECT id, plan, start, end, source, ref, key, moves, created, revoked FROM license WHERE app = ? AND fp = ? ORDER BY created DESC").bind(app, d.fp).all(),
      env.DB.prepare("SELECT t, kind, detail FROM lic_event WHERE app = ? AND fp = ? ORDER BY t DESC LIMIT 100").bind(app, d.fp).all(),
      env.DB.prepare("SELECT id, kind, msg, t, state, days FROM lic_request WHERE app = ? AND fp = ? ORDER BY t DESC LIMIT 50").bind(app, d.fp).all(),
    ]);
    const st = await stateOf(env, app, d, cfg);
    return out({ device: { pub: pubId(d.fp, cfg.prefix), platform: d.platform, model: d.model, ver: d.ver, first: d.first, seen: d.seen, trialEnd: d.trial_end, blocked: !!d.blocked, note: d.note }, state: st.st, exp: st.exp, licenses: lics.results, events: evs.results, requests: reqs.results });
  }

  if (p === "/api/lic/trial" && req.method === "POST") {
    if (!d) return out({ error: "device" }, 404);
    const days = int(b.days, -365, 365, 7);
    const end = Math.max(d.trial_end, now) + days * DAY;
    await env.DB.prepare("UPDATE lic_device SET trial_end = ? WHERE app = ? AND fp = ?").bind(end, app, d.fp).run();
    await event(env, app, d.fp, "trial+", days + "d by admin");
    await audit("lic-trial", app, pubId(d.fp, cfg.prefix) + " " + days + "d");
    return out({ ok: true, trialEnd: end });
  }

  if (p === "/api/lic/grant" && req.method === "POST") {
    if (!d) return out({ error: "device" }, 404);
    const owner = b.source === "owner";
    const days = owner ? 36500 : int(b.days, 1, 3650, 365);
    const id = await extend(env, app, d.fp, days, owner ? "owner" : "std", owner ? "owner" : "gift", str(b.note, 100));
    await audit("lic-grant", app, pubId(d.fp, cfg.prefix) + " " + (owner ? "owner" : days + "d"));
    return out({ ok: true, id });
  }

  if (p === "/api/lic/revoke" && req.method === "POST") {
    const r = await env.DB.prepare("UPDATE license SET revoked = 1 WHERE app = ? AND id = ?").bind(app, String(b.id || "")).run();
    await audit("lic-revoke", app, String(b.id || ""));
    return out({ ok: !!(r.meta && r.meta.changes) });
  }

  if (p === "/api/lic/block" && req.method === "POST") {
    if (!d) return out({ error: "device" }, 404);
    await env.DB.prepare("UPDATE lic_device SET blocked = ?, note = COALESCE(?, note) WHERE app = ? AND fp = ?").bind(b.blocked ? 1 : 0, str(b.note, 200), app, d.fp).run();
    await event(env, app, d.fp, b.blocked ? "block" : "unblock", "admin");
    await audit("lic-block", app, pubId(d.fp, cfg.prefix) + " " + !!b.blocked);
    return out({ ok: true });
  }

  if (p === "/api/lic/note" && req.method === "POST") {
    if (!d) return out({ error: "device" }, 404);
    const note = String(b.note == null ? "" : b.note).slice(0, 120).replace(/\s+/g, " ").trim() || null;
    await env.DB.prepare("UPDATE lic_device SET note = ? WHERE app = ? AND fp = ?").bind(note, app, d.fp).run();
    await audit("lic-note", app, pubId(d.fp, cfg.prefix) + " · " + (note || "(حُذفت)"));
    return out({ ok: true, note });
  }

  if (p === "/api/lic/answer" && req.method === "POST") {
    const r = await env.DB.prepare("SELECT * FROM lic_request WHERE app = ? AND id = ?").bind(app, int(b.id, 0, 1e12, 0)).first();
    if (!r || r.state !== "open") return out({ error: "request" }, 404);
    const days = int(b.days, 1, 365, 7);
    if (b.ok && r.kind === "trial") {
      const dev = await env.DB.prepare("SELECT trial_end FROM lic_device WHERE app = ? AND fp = ?").bind(app, r.fp).first();
      await env.DB.prepare("UPDATE lic_device SET trial_end = ? WHERE app = ? AND fp = ?").bind(Math.max((dev && dev.trial_end) || 0, now) + days * DAY, app, r.fp).run();
      await event(env, app, r.fp, "trial+", days + "d on request");
    }
    if (b.ok && r.kind === "transfer") {
      // one extra move this year: forget the oldest one of the device's licence
      const lic = await activeLicense(env, app, r.fp);
      if (lic) { const m = JSON.parse(lic.moves || "[]"); m.shift(); await env.DB.prepare("UPDATE license SET moves = ? WHERE id = ?").bind(JSON.stringify(m), lic.id).run(); }
    }
    await env.DB.prepare("UPDATE lic_request SET state = ?, days = ?, decided = ? WHERE id = ?").bind(b.ok ? "ok" : "no", b.ok ? days : null, now, r.id).run();
    await audit("lic-request", app, pubId(r.fp, cfg.prefix) + " " + r.kind + " " + (b.ok ? "+" + days + "d" : "no"));
    return out({ ok: true });
  }

  if (p === "/api/lic/codes" && req.method === "POST") {
    const n = int(b.n, 1, 500, 10), days = int(b.days, 1, 3650, 365);
    const batch = str(b.batch, 40) || new Date(now).toISOString().slice(0, 10);
    const codes = await makeCodes(env, app, n, days, batch);
    // optional: price per code (sold to a reseller or for cash) goes into the finance view as one order
    const price = int(b.price, 0, 1e7, 0), cur = /^[A-Z]{3}$/.test(String(b.cur || "")) ? b.cur : "EUR";
    if (price > 0) await env.DB.prepare("INSERT INTO pay_order (id,app,plan,days,devices,amount,cur,rail,state,created,paid_at,note) VALUES (?,?,?,?,?,?,?,'codes','paid',?,?,?)")
      .bind(randCode(12), app, "codes", days, n, price * n, cur, now, now, batch).run();
    await audit("lic-codes", app, n + " × " + days + "d · " + batch + (price ? " · " + (price / 100).toFixed(2) + " " + cur : ""));
    return out({ ok: true, batch, days, codes });
  }
  if (p === "/api/lic/codes") {
    const rows = await env.DB.prepare(`SELECT batch, days, COUNT(*) AS n, SUM(used_at IS NOT NULL) AS used, SUM(disabled) AS off, MIN(created) AS created
        FROM voucher WHERE app = ? GROUP BY batch, days ORDER BY created DESC LIMIT 200`).bind(app).all();
    return out({ batches: rows.results });
  }
  if (p === "/api/lic/codes/disable" && req.method === "POST") {
    await env.DB.prepare("UPDATE voucher SET disabled = ? WHERE app = ? AND batch = ? AND used_at IS NULL").bind(b.disabled ? 1 : 0, app, String(b.batch || "")).run();
    await audit("lic-codes-off", app, String(b.batch || "") + " " + !!b.disabled);
    return out({ ok: true });
  }
  return out({ error: "not found" }, 404);
}
