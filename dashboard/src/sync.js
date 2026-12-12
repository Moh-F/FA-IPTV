// Cloud sync for FA IPTV: an end-to-end encrypted mailbox. The server only ever sees ciphertext.
//
// Vault (one per sync code): the encrypted document all devices of a user share.
//   GET  /v1/vault/:id              → {rev, at, data}            | 404
//   PUT  /v1/vault/:id  {rev, data} → {rev, at}                  | 409 {rev, at, data} (someone was faster: merge, retry)
//   GET  /v1/vault/:id/days         → [{day, at}]  one saved state per day, last 60 days (the backup)
//   GET  /v1/vault/:id/day/:day     → {at, data}
// The id is derived on the device from the sync code (SHA-256 of the PBKDF2 key), so it cannot be guessed
// and does not reveal the code. data = base64 of 0x01 | IV | AES-256-GCM ciphertext | tag.
//
// Relay (short-lived, read once): a new device waits on a random id, another device or a phone drops an
// encrypted message there (sync code for "link a device", or the subscription typed on the phone page).
//   PUT  /v1/relay/:id  {data}      → {ok}                       | 409 when something is already waiting
//   GET  /v1/relay/:id              → {data} and gone             | 204 nothing yet | 429 too many guesses
// The temporary codes are short (8 digits), so guessing is throttled: an address that asks for more than RELAY_GUESS
// different empty ids within 15 minutes gets 429 for the rest of that window (a device waiting on its own id asks
// for the same id again and again, which counts once).
//   GET  /p                         phone page (encrypts in the browser with the key from the QR code's #fragment)

import { PHONE } from "./phone.js";

const DAY = 86_400_000;
const VAULT_RX = /^[0-9a-f]{64}$/;
const RELAY_RX = /^[A-Za-z0-9_-]{24,64}$/;
const B64_RX = /^[A-Za-z0-9+/=]+$/;
const MAX_VAULT = 1_500_000;   // base64 characters (D1 values may be up to 2 MB)
const MAX_RELAY = 16_000;
const RELAY_TTL = 15 * 60_000;
const KEEP_DAYS = 60;
const RELAY_GUESS = 30;

export const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, PUT, OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-max-age": "86400",
};

const out = (o, status = 200) =>
  new Response(o == null ? null : JSON.stringify(o), {
    status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS },
  });

const day = (t) => new Date(t).toISOString().slice(0, 10);
/** keyed hash of the caller's address (the address itself is never stored) */
async function addrKey(req, env) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.ADMIN_PASSWORD || "fa-iptv-relay"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("relay:" + (req.headers.get("cf-connecting-ip") || "")));
  return [...new Uint8Array(sig)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function body(req, max) {
  const text = await req.text().catch(() => "");
  if (text.length > max + 200) return { tooBig: true };
  try { return JSON.parse(text) || {}; } catch { return {}; }
}

/** Returns a Response for the sync routes, or null when the path is not one of them. */
export async function syncRoute(req, env, url) {
  const p = url.pathname;
  if (p === "/p" || p === "/p/") {
    return new Response(PHONE, {
      headers: {
        "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300",
        "x-frame-options": "DENY", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      },
    });
  }
  let m = p.match(/^\/v1\/vault\/([^/]+)(?:\/(days|day)\/?([0-9-]*))?$/);
  if (m) {
    const id = m[1];
    if (!VAULT_RX.test(id)) return out({ error: "id" }, 400);
    if (m[2] === "days" && req.method === "GET") {
      const r = await env.DB.prepare("SELECT day, t AS at FROM vault_hist WHERE id = ? ORDER BY day DESC LIMIT ?").bind(id, KEEP_DAYS).all();
      return out(r.results);
    }
    if (m[2] === "day" && req.method === "GET") {
      const r = await env.DB.prepare("SELECT t AS at, data FROM vault_hist WHERE id = ? AND day = ?").bind(id, m[3] || "").first();
      return r ? out(r) : out({ error: "not found" }, 404);
    }
    if (m[2]) return out({ error: "not found" }, 404);
    if (req.method === "GET") {
      const r = await env.DB.prepare("SELECT rev, updated AS at, data FROM vault WHERE id = ?").bind(id).first();
      return r ? out(r) : out({ error: "not found" }, 404);
    }
    if (req.method === "PUT") {
      const b = await body(req, MAX_VAULT);
      if (b.tooBig) return out({ error: "too big" }, 413);
      const data = typeof b.data === "string" ? b.data : "";
      const rev = Math.max(0, Math.floor(Number(b.rev) || 0));
      if (!data || data.length > MAX_VAULT || !B64_RX.test(data)) return out({ error: "data" }, 400);
      const now = Date.now();
      // optimistic concurrency: the write only counts when nobody wrote in between
      const res = rev === 0
        ? await env.DB.prepare("INSERT INTO vault (id, rev, data, created, updated) VALUES (?1, 1, ?2, ?3, ?3) ON CONFLICT(id) DO NOTHING").bind(id, data, now).run()
        : await env.DB.prepare("UPDATE vault SET rev = rev + 1, data = ?2, updated = ?3 WHERE id = ?1 AND rev = ?4").bind(id, data, now, rev).run();
      if (!res.meta || !res.meta.changes) {
        const cur = await env.DB.prepare("SELECT rev, updated AS at, data FROM vault WHERE id = ?").bind(id).first();
        return out(cur || { rev: 0, at: 0, data: "" }, 409);
      }
      // the last state of each day stays as a backup
      await env.DB.batch([
        env.DB.prepare("INSERT INTO vault_hist (id, day, t, data) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(id, day) DO UPDATE SET t = excluded.t, data = excluded.data").bind(id, day(now), now, data),
        env.DB.prepare("DELETE FROM vault_hist WHERE id = ? AND day < ?").bind(id, day(now - KEEP_DAYS * DAY)),
      ]);
      return out({ rev: rev + 1, at: now });
    }
    return out({ error: "method" }, 405);
  }
  m = p.match(/^\/v1\/relay\/([^/]+)$/);
  if (m) {
    const id = m[1];
    if (!RELAY_RX.test(id)) return out({ error: "id" }, 400);
    const now = Date.now();
    if (req.method === "PUT") {
      const b = await body(req, MAX_RELAY);
      const data = typeof b.data === "string" ? b.data : "";
      if (b.tooBig || !data || data.length > MAX_RELAY || !B64_RX.test(data)) return out({ error: "data" }, 400);
      const res = await env.DB.prepare(
        "INSERT INTO relay (id, data, until) VALUES (?1, ?2, ?3) ON CONFLICT(id) DO UPDATE SET data = excluded.data, until = excluded.until WHERE relay.until < ?4"
      ).bind(id, data, now + RELAY_TTL, now).run();
      return res.meta && res.meta.changes ? out({ ok: true }) : out({ error: "busy" }, 409);
    }
    if (req.method === "GET") {
      const ip = await addrKey(req, env);
      const g = await env.DB.prepare("SELECT n, until FROM throttle WHERE k = ?").bind("rly:" + ip).first();
      if (g && g.until > now && g.n >= RELAY_GUESS) return out({ error: "wait" }, 429);
      const r = await env.DB.prepare("DELETE FROM relay WHERE id = ? AND until >= ? RETURNING data").bind(id, now).first();
      if (r) return out({ data: r.data });
      // first miss of this id from this address: one more guess (the throttle table is emptied hourly by "until")
      const first = await env.DB.prepare("INSERT OR IGNORE INTO throttle (k,n,until) VALUES (?1,1,?2)").bind("rid:" + ip + ":" + id, now + RELAY_TTL).run();
      if (first.meta && first.meta.changes) {
        await env.DB.prepare(`INSERT INTO throttle (k,n,until) VALUES (?1,1,?2) ON CONFLICT(k) DO UPDATE SET
            n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END`).bind("rly:" + ip, now + RELAY_TTL, now).run();
      }
      return out(null, 204);
    }
    return out({ error: "method" }, 405);
  }
  return null;
}

/** Hourly: expired relay messages, old daily states, vaults nobody used for over a year. */
export async function syncCleanup(env) {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM relay WHERE until < ?").bind(now),
    env.DB.prepare("DELETE FROM vault_hist WHERE day < ?").bind(day(now - KEEP_DAYS * DAY)),
    env.DB.prepare("DELETE FROM vault WHERE updated < ?").bind(now - 400 * DAY),
  ]);
}
