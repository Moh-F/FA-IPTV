// Usage statistics and remote control for all apps (FA IPTV, Mawaqit Home, Mawaqit Alathan, …).
//
// Apps:   POST /v1/ping   {app, id, ver, build, kind, model, android, lang, errors}
//         → answer: {message, minBuild, flags, blocked}   (what the app should do)
//         POST /v1/report {app, id, ver, build, kind, model, android, reports: [{t, l, tag, m, st, ctx}]}
//         → error details (already redacted on the device), grouped per distinct error
// Admin:  GET  /          dashboard (password, cookie for 30 days)
//         GET  /api/apps · /api/stats?app= · /api/devices?app=&q= · GET|POST /api/config?app= · POST /api/block
//         GET  /api/issues?app=&resolved=0|1 · POST /api/issues/resolve {app, hash, resolved} · POST /api/issues/delete {app, hash}
//
// No personal data: the id is random per installation, the IP address is never stored
// (Cloudflare only tells the country).

import { PAGE } from "./page.js";

const APP_RX = /^[a-z0-9][a-z0-9-]{1,31}$/;
const DAY = 86_400_000;

const json = (o, status = 200, extra = {}) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });

const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : v == null ? null : String(v).slice(0, n));
const today = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);

// ---------------------------------------------------------------- admin session (signed cookie)
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function isAdmin(req, env) {
  const c = (req.headers.get("cookie") || "").match(/(?:^|;\s*)s=([0-9]+)\.([0-9a-f]{64})/);
  if (!c || !env.ADMIN_PASSWORD) return false;
  if (Number(c[1]) < Date.now()) return false;
  return (await hmac(env.ADMIN_PASSWORD, "admin:" + c[1])) === c[2];
}

function sameText(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ---------------------------------------------------------------- config
async function getConfig(env, app) {
  const row = await env.DB.prepare("SELECT json FROM config WHERE app = ?").bind(app).first();
  const def = { message: null, minBuild: 0, flags: {} };
  try { return row ? { ...def, ...JSON.parse(row.json) } : def; } catch { return def; }
}

// ---------------------------------------------------------------- ping from an app
async function ping(req, env) {
  let b;
  try { b = await req.json(); } catch { return json({ error: "json" }, 400); }
  const app = str(b.app, 32), id = str(b.id, 64);
  if (!app || !APP_RX.test(app) || !id || id.length < 8) return json({ error: "app/id" }, 400);
  const now = Date.now();
  const country = (req.cf && req.cf.country) || req.headers.get("cf-ipcountry") || "";
  const errors = Math.max(0, Math.min(10_000, Number(b.errors) || 0));
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO devices (app,id,first_seen,last_seen,ver,build,kind,model,android,lang,country,errors,starts)
       VALUES (?1,?2,?3,?3,?4,?5,?6,?7,?8,?9,?10,?11,1)
       ON CONFLICT(app,id) DO UPDATE SET last_seen=?3, ver=COALESCE(?4,ver), build=MAX(?5,build), kind=COALESCE(?6,kind),
         model=COALESCE(?7,model), android=COALESCE(?8,android), lang=COALESCE(?9,lang), country=COALESCE(NULLIF(?10,''),country),
         errors=errors+?11, starts=starts+1`
    ).bind(app, id, now, str(b.ver, 20), Number(b.build) || 0, str(b.kind, 12), str(b.model, 60), str(b.android, 12), str(b.lang, 8), country, errors),
    env.DB.prepare("INSERT OR IGNORE INTO daily (day,app,id) VALUES (?,?,?)").bind(today(now), app, id),
  ]);
  const dev = await env.DB.prepare("SELECT blocked FROM devices WHERE app=? AND id=?").bind(app, id).first();
  const cfg = await getConfig(env, app);
  // a message can target versions below a build ("only old versions")
  let message = cfg.message;
  if (message && message.belowBuild && (Number(b.build) || 0) >= message.belowBuild) message = null;
  return json({ message, minBuild: cfg.minBuild || 0, flags: cfg.flags || {}, blocked: !!(dev && dev.blocked) });
}

// ---------------------------------------------------------------- error reports from an app
// The same error (same app, tag, message without numbers, first stack lines) is one row with a counter,
// so a crash loop cannot fill the database. A resolved error that comes back is shown again.
async function sha(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function errorKey(app, r) {
  const norm = (s) => String(s || "").replace(/0x[0-9a-f]+/gi, "#").replace(/\d+/g, "#").trim();
  const top = String(r.st || "").split("\n").map((l) => l.trim()).filter((l) => l.startsWith("at ")).slice(0, 3).join("|");
  return [app, r.tag || "", norm(r.m).slice(0, 200), norm(top)].join("\u0001");
}

async function report(req, env) {
  let b;
  try { b = await req.json(); } catch { return json({ error: "json" }, 400); }
  const app = str(b.app, 32), id = str(b.id, 64);
  if (!app || !APP_RX.test(app) || !id || id.length < 8 || !Array.isArray(b.reports)) return json({ error: "app/id" }, 400);
  const now = Date.now();
  const list = b.reports.filter((r) => r && typeof r === "object" && (r.m || r.st)).slice(-20);
  const stmts = [];
  for (const r of list) {
    const hash = await sha(errorKey(app, r));
    const ctx = typeof r.ctx === "string" ? r.ctx : r.ctx == null ? null : JSON.stringify(r.ctx);
    stmts.push(env.DB.prepare(
      `INSERT INTO issues (app,hash,first_seen,last_seen,count,level,tag,msg,stack,ctx,at,ver,build,kind,model,android,device)
       VALUES (?1,?2,?3,?3,1,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15)
       ON CONFLICT(app,hash) DO UPDATE SET last_seen=?3, count=count+1, level=?4, msg=?6, stack=COALESCE(?7,stack), ctx=COALESCE(?8,ctx),
         at=?9, ver=?10, build=?11, kind=?12, model=?13, android=?14, device=?15, resolved=0`
    ).bind(app, hash, now, str(r.l, 10) || "error", str(r.tag, 40), str(r.m, 2000), str(r.st, 12000), str(ctx, 6000), str(r.t, 30),
      str(b.ver, 20), Number(b.build) || 0, str(b.kind, 12), str(b.model, 60), str(b.android, 12), id.slice(0, 8)));
  }
  if (stmts.length) {
    // keep the table small: errors not seen for 90 days go away
    stmts.push(env.DB.prepare("DELETE FROM issues WHERE last_seen < ?").bind(now - 90 * DAY));
    await env.DB.batch(stmts);
  }
  return json({ ok: true, n: list.length });
}

// ---------------------------------------------------------------- statistics
async function stats(env, app) {
  const now = Date.now();
  const where = app ? "WHERE app = ?1" : "";
  const bind = (s) => (app ? s.bind(app) : s);
  const q = (sql) => bind(env.DB.prepare(sql));
  const and = app ? "AND app = ?1" : "";
  const [tot, act, series, ver, kind, country, lang, model, newDev, open] = await env.DB.batch([
    q(`SELECT COUNT(*) n, SUM(errors) e FROM devices ${where}`),
    bind(env.DB.prepare(
      `SELECT SUM(last_seen > ${now - DAY}) d1, SUM(last_seen > ${now - 7 * DAY}) d7, SUM(last_seen > ${now - 30 * DAY}) d30 FROM devices ${where}`)),
    q(`SELECT day, COUNT(DISTINCT app || id) n FROM daily WHERE day >= '${today(now - 59 * DAY)}' ${and} GROUP BY day ORDER BY day`),
    q(`SELECT ver k, COUNT(*) n FROM devices WHERE last_seen > ${now - 30 * DAY} ${and} GROUP BY ver ORDER BY n DESC LIMIT 15`),
    q(`SELECT kind k, COUNT(*) n FROM devices WHERE last_seen > ${now - 30 * DAY} ${and} GROUP BY kind ORDER BY n DESC`),
    q(`SELECT country k, COUNT(*) n FROM devices WHERE last_seen > ${now - 30 * DAY} ${and} GROUP BY country ORDER BY n DESC LIMIT 20`),
    q(`SELECT lang k, COUNT(*) n FROM devices WHERE last_seen > ${now - 30 * DAY} ${and} GROUP BY lang ORDER BY n DESC LIMIT 10`),
    q(`SELECT model k, COUNT(*) n FROM devices WHERE last_seen > ${now - 30 * DAY} ${and} GROUP BY model ORDER BY n DESC LIMIT 15`),
    q(`SELECT COUNT(*) n FROM devices WHERE first_seen > ${now - 7 * DAY} ${and}`),
    q(`SELECT COUNT(*) n FROM issues WHERE resolved = 0 ${and}`),
  ]);
  const one = (r) => (r.results && r.results[0]) || {};
  return {
    total: one(tot).n || 0, errors: one(tot).e || 0, new7: one(newDev).n || 0, open: one(open).n || 0,
    d1: one(act).d1 || 0, d7: one(act).d7 || 0, d30: one(act).d30 || 0,
    series: series.results, versions: ver.results, kinds: kind.results, countries: country.results, langs: lang.results, models: model.results,
  };
}

// ---------------------------------------------------------------- router
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (req.method === "OPTIONS") return new Response(null, { status: 204 });

    if (p === "/v1/ping" && req.method === "POST") return ping(req, env);
    if (p === "/v1/report" && req.method === "POST") return report(req, env);
    if (p === "/v1/health") return json({ ok: true });

    if (p === "/login" && req.method === "POST") {
      const f = await req.formData().catch(() => null);
      const pw = f && f.get("password");
      if (!env.ADMIN_PASSWORD || !sameText(String(pw || ""), env.ADMIN_PASSWORD)) {
        await new Promise((r) => setTimeout(r, 800));
        return Response.redirect(url.origin + "/?wrong=1", 303);
      }
      const exp = Date.now() + 30 * DAY;
      const sig = await hmac(env.ADMIN_PASSWORD, "admin:" + exp);
      return new Response(null, {
        status: 303,
        headers: { location: "/", "set-cookie": `s=${exp}.${sig}; Path=/; Max-Age=${30 * 86400}; HttpOnly; Secure; SameSite=Strict` },
      });
    }
    if (p === "/logout") return new Response(null, { status: 303, headers: { location: "/", "set-cookie": "s=; Path=/; Max-Age=0" } });

    if (p === "/" || p === "/index.html") {
      const ok = await isAdmin(req, env);
      return new Response(PAGE(ok, url.searchParams.has("wrong")), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "referrer-policy": "no-referrer" },
      });
    }

    if (p.startsWith("/api/")) {
      if (!(await isAdmin(req, env))) return json({ error: "login" }, 401);
      const app = url.searchParams.get("app") || "";
      if (app && !APP_RX.test(app)) return json({ error: "app" }, 400);

      if (p === "/api/apps") {
        const r = await env.DB.prepare(
          `SELECT app, COUNT(*) total, SUM(last_seen > ?1) d1, SUM(last_seen > ?2) d30, MAX(build) build FROM devices GROUP BY app ORDER BY total DESC`
        ).bind(Date.now() - DAY, Date.now() - 30 * DAY).all();
        return json(r.results);
      }
      if (p === "/api/stats") return json(await stats(env, app));
      if (p === "/api/devices") {
        const qs = "%" + (url.searchParams.get("q") || "") + "%";
        const r = await env.DB.prepare(
          `SELECT app,id,first_seen,last_seen,ver,build,kind,model,android,lang,country,errors,starts,blocked,note FROM devices
           WHERE (?1 = '' OR app = ?1) AND (id LIKE ?2 OR model LIKE ?2 OR country LIKE ?2 OR ver LIKE ?2 OR IFNULL(note,'') LIKE ?2)
           ORDER BY last_seen DESC LIMIT 300`
        ).bind(app, qs).all();
        return json(r.results);
      }
      if (p === "/api/config") {
        if (!app) return json({ error: "app" }, 400);
        if (req.method === "POST") {
          const b = await req.json().catch(() => null);
          if (!b) return json({ error: "json" }, 400);
          const cfg = {
            message: b.message && (b.message.ar || b.message.en || b.message.de)
              ? {
                  id: str(b.message.id, 40) || String(Date.now()),
                  ar: str(b.message.ar, 1000), en: str(b.message.en, 1000), de: str(b.message.de, 1000),
                  level: ["info", "warn"].includes(b.message.level) ? b.message.level : "info",
                  belowBuild: Number(b.message.belowBuild) || 0,
                }
              : null,
            minBuild: Math.max(0, Number(b.minBuild) || 0),
            flags: typeof b.flags === "object" && b.flags ? Object.fromEntries(Object.entries(b.flags).slice(0, 50).map(([k, v]) => [str(k, 40), !!v])) : {},
          };
          await env.DB.prepare("INSERT INTO config (app,json,updated) VALUES (?,?,?) ON CONFLICT(app) DO UPDATE SET json=excluded.json, updated=excluded.updated")
            .bind(app, JSON.stringify(cfg), Date.now()).run();
          return json(cfg);
        }
        return json(await getConfig(env, app));
      }
      if (p === "/api/block" && req.method === "POST") {
        const b = await req.json().catch(() => null);
        if (!b || !APP_RX.test(b.app || "") || !b.id) return json({ error: "app/id" }, 400);
        await env.DB.prepare("UPDATE devices SET blocked=?, note=? WHERE app=? AND id=?").bind(b.blocked ? 1 : 0, str(b.note, 100), b.app, str(b.id, 64)).run();
        return json({ ok: true });
      }
      if (p === "/api/issues") {
        const r = await env.DB.prepare(
          `SELECT app,hash,first_seen,last_seen,count,level,tag,msg,stack,ctx,at,ver,build,kind,model,android,device,resolved FROM issues
           WHERE (?1 = '' OR app = ?1) AND resolved = ?2 ORDER BY last_seen DESC LIMIT 200`
        ).bind(app, url.searchParams.get("resolved") === "1" ? 1 : 0).all();
        return json(r.results);
      }
      if ((p === "/api/issues/resolve" || p === "/api/issues/delete") && req.method === "POST") {
        const b = await req.json().catch(() => null);
        if (!b || !APP_RX.test(b.app || "") || typeof b.hash !== "string") return json({ error: "app/hash" }, 400);
        const st = p.endsWith("delete")
          ? env.DB.prepare("DELETE FROM issues WHERE app=? AND hash=?").bind(b.app, b.hash)
          : env.DB.prepare("UPDATE issues SET resolved=? WHERE app=? AND hash=?").bind(b.resolved ? 1 : 0, b.app, b.hash);
        await st.run();
        return json({ ok: true });
      }
      return json({ error: "not found" }, 404);
    }
    return new Response("Not found", { status: 404 });
  },
};
