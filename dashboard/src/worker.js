// Control center for all apps (FA IPTV, Mawaqit Home, Mawaqit Alathan, Device Agent, …):
// usage statistics, error reports, remote control, releases / CI from GitHub, alerts with phone push.
//
// Apps:   POST /v1/ping   {app, id, ver, build, kind, model, android, lang, errors}
//         → answer: {message, minBuild, flags, blocked}   (what the app should do)
//         POST /v1/report {app, id, ver, build, kind, model, android, reports: [{t, l, tag, m, st, ctx}]}
//         → error details (already redacted on the device), grouped per distinct error
//         /v1/vault/:id, /v1/relay/:id, /p   FA IPTV cloud sync and phone set-up (sync.js, end-to-end encrypted)
//         GET  /v1/weather?type=current|forecast&q=&lang=   OpenWeatherMap proxy for Mawaqit-byty (weather.js)
//         POST /v1/lic/check|redeem|transfer|request   per-device app licences (license.js)
// Admin:  GET  /          dashboard (password, cookie for 30 days)
//         GET  /api/overview · /api/apps · /api/stats?app= · /api/devices?app=&q= · /api/device?app=&id= · /api/audit
//         GET|POST /api/config?app= · POST /api/block · POST /api/note
//         GET  /api/issues?app=&resolved=0|1 · POST /api/issues/resolve {app, hash, resolved} · POST /api/issues/delete {app, hash}
//         POST /api/github/refresh · /api/notify/test · /api/logout-all
//         /api/lic/*   licences: overview, config, devices, trial, grant, revoke, block, answer, codes (license.js)
// Hourly: GitHub releases + CI status are cached, alerts are computed, new ones are pushed (ntfy, optional).
//
// No personal data: the id is random per installation, the IP address is never stored
// (Cloudflare only tells the country; failed logins are counted per keyed hash of the address).
// Optional secrets: NTFY_TOPIC (push to phone), GITHUB_TOKEN (read-only, higher GitHub rate limit),
// OWM_API_KEY (weather proxy; missing = /v1/weather answers 503).

import { PAGE } from "./page.js";
import { syncRoute, syncCleanup, CORS } from "./sync.js";
import { weatherRoute } from "./weather.js";
import { manageRoute } from "./manage.js";
import { managePage } from "./manage-page.js";
import { licRoute, licAdmin } from "./license.js";

const APP_RX = /^[a-z0-9][a-z0-9-]{1,31}$/;
const ID_RX = /^[A-Za-z0-9_-]{8,64}$/;
const DAY = 86_400_000;
const HOUR = 3_600_000;

/** Known apps: name in the panel and GitHub repository (releases, CI). Apps not listed here still work. */
export const APPS = {
  "fa-iptv": { name: "FA IPTV", repo: "Moh-F/FA-IPTV" },
  "mawaqit-alathan": { name: "Mawaqit Alathan", repo: "Moh-F/Mawaqit-Alathan" },
  "mawaqit-home": { name: "Mawaqit Home", repo: "Moh-F/Mawaqit-Home" },
  "device-agent": { name: "Device Agent", repo: "Moh-F/Device-Agent" },
};

const json = (o, status = 200, extra = {}) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });

const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : v == null ? null : String(v).slice(0, n));
const today = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
export const verOf = (s) => { const m = String(s || "").match(/(\d+(?:\.\d+)+)/); return m ? m[1] : null; };

// ---------------------------------------------------------------- small key/value store
async function getMeta(env, k) {
  const r = await env.DB.prepare("SELECT v, t FROM meta WHERE k = ?").bind(k).first();
  if (!r) return null;
  try { return { v: JSON.parse(r.v), t: r.t }; } catch { return null; }
}
const setMeta = (env, k, v) =>
  env.DB.prepare("INSERT INTO meta (k,v,t) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, t=excluded.t").bind(k, JSON.stringify(v), Date.now()).run();

const audit = (env, action, app, detail) =>
  env.DB.prepare("INSERT INTO audit (t,action,app,detail) VALUES (?,?,?,?)").bind(Date.now(), action, app || null, str(detail, 500)).run();

// ---------------------------------------------------------------- admin session (signed cookie)
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** session generation: "log out everywhere" raises it, so every older cookie stops working */
async function generation(env) { const m = await getMeta(env, "gen"); return (m && Number(m.v)) || 0; }

async function isAdmin(req, env) {
  const c = (req.headers.get("cookie") || "").match(/(?:^|;\s*)s=([0-9]+)\.([0-9]+)\.([0-9a-f]{64})/);
  if (!c || !env.ADMIN_PASSWORD) return false;
  if (Number(c[1]) < Date.now()) return false;
  if (Number(c[2]) !== (await generation(env))) return false;
  return sameText(await hmac(env.ADMIN_PASSWORD, "admin:" + c[1] + ":" + c[2]), c[3]);
}

function sameText(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** state-changing requests must come from the dashboard page itself (no cross-site forms / scripts) */
// (the page sends no referrer, so browsers send "Origin: null" for its own POSTs: Sec-Fetch-Site decides first)
function sameOrigin(req, url) {
  const s = req.headers.get("sec-fetch-site");
  if (s) return s === "same-origin" || s === "none";
  const o = req.headers.get("origin");
  if (o && o !== "null") return o === url.origin;
  return true;
}

// failed logins: at most 8 per address and 15 minutes
const LOGIN_MAX = 8, LOGIN_WINDOW = 15 * 60_000;
async function throttleKey(req, env) {
  return "login:" + (await hmac(env.ADMIN_PASSWORD || "-", "ip:" + (req.headers.get("cf-connecting-ip") || ""))).slice(0, 24);
}

// ---------------------------------------------------------------- config
async function getConfig(env, app) {
  const row = await env.DB.prepare("SELECT json FROM config WHERE app = ?").bind(app).first();
  const def = { message: null, minBuild: 0, flags: {} };
  try { return row ? { ...def, ...JSON.parse(row.json) } : def; } catch { return def; }
}

/** short human summary of what changed in the control settings (for the audit log) */
export function cfgDiff(a, b) {
  const out = [];
  const mt = (m) => (m ? [m.ar, m.en, m.de].filter(Boolean).join(" / ") : "");
  if (mt(a.message) !== mt(b.message)) out.push(b.message ? "رسالة: " + mt(b.message).slice(0, 120) : "حذف الرسالة");
  if ((a.minBuild || 0) !== (b.minBuild || 0)) out.push("أقل بناء: " + (a.minBuild || 0) + " → " + (b.minBuild || 0));
  const fa = a.flags || {}, fb = b.flags || {};
  for (const k of new Set([...Object.keys(fa), ...Object.keys(fb)])) {
    if (!(k in fb)) out.push("حذف مفتاح " + k);
    else if (fa[k] !== fb[k]) out.push(k + " = " + (fb[k] ? "تشغيل" : "إيقاف"));
  }
  return out.join(" · ") || "بدون تغيير";
}

// ---------------------------------------------------------------- ping from an app
async function ping(req, env) {
  let b;
  try { b = await req.json(); } catch { return json({ error: "json" }, 400); }
  const app = str(b.app, 32), id = str(b.id, 64);
  if (!app || !APP_RX.test(app) || !id || !ID_RX.test(id)) return json({ error: "app/id" }, 400);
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
    // per day: pings and new devices (first_seen = now only for a device seen for the first time)
    env.DB.prepare(
      `INSERT INTO app_daily (day,app,pings,new_dev) VALUES (?1,?2,1,(SELECT COUNT(*) FROM devices WHERE app=?2 AND id=?3 AND first_seen=?4))
       ON CONFLICT(day,app) DO UPDATE SET pings=pings+1, new_dev=new_dev+excluded.new_dev`
    ).bind(today(now), app, id, now),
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

export function errorKey(app, r) {
  const norm = (s) => String(s || "").replace(/0x[0-9a-f]+/gi, "#").replace(/\d+/g, "#").trim();
  const top = String(r.st || "").split("\n").map((l) => l.trim()).filter((l) => l.startsWith("at ")).slice(0, 3).join("|");
  return [app, r.tag || "", norm(r.m).slice(0, 200), norm(top)].join("\u0001");
}

async function report(req, env) {
  let b;
  try { b = await req.json(); } catch { return json({ error: "json" }, 400); }
  const app = str(b.app, 32), id = str(b.id, 64);
  if (!app || !APP_RX.test(app) || !id || !ID_RX.test(id) || !Array.isArray(b.reports)) return json({ error: "app/id" }, 400);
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
    stmts.push(env.DB.prepare("INSERT INTO app_daily (day,app,reports) VALUES (?1,?2,?3) ON CONFLICT(day,app) DO UPDATE SET reports=reports+?3")
      .bind(today(now), app, list.length));
    stmts.push(env.DB.prepare("INSERT OR IGNORE INTO err_daily (day,app,id) VALUES (?,?,?)").bind(today(now), app, id));
    // keep the table small: errors not seen for 90 days go away
    stmts.push(env.DB.prepare("DELETE FROM issues WHERE last_seen < ?").bind(now - 90 * DAY));
    await env.DB.batch(stmts);
  }
  return json({ ok: true, n: list.length });
}

// ---------------------------------------------------------------- statistics (one app or all)
async function stats(env, app) {
  const now = Date.now();
  const where = app ? "WHERE app = ?1" : "";
  const bind = (s) => (app ? s.bind(app) : s);
  const q = (sql) => bind(env.DB.prepare(sql));
  const and = app ? "AND app = ?1" : "";
  const from = today(now - 59 * DAY);
  const [tot, act, series, ver, kind, country, lang, model, newDev, open, perDay, errDev, ret, w7, wPrev, android] = await env.DB.batch([
    q(`SELECT COUNT(*) n, SUM(errors) e FROM devices ${where}`),
    q(`SELECT SUM(last_seen > ${now - DAY}) d1, SUM(last_seen > ${now - 7 * DAY}) d7, SUM(last_seen > ${now - 30 * DAY}) d30 FROM devices ${where}`),
    q(`SELECT day, COUNT(DISTINCT app || id) n FROM daily WHERE day >= '${from}' ${and} GROUP BY day ORDER BY day`),
    q(`SELECT ver k, COUNT(*) n FROM devices WHERE last_seen > ${now - 30 * DAY} ${and} GROUP BY ver ORDER BY n DESC LIMIT 15`),
    q(`SELECT kind k, COUNT(*) n FROM devices WHERE last_seen > ${now - 30 * DAY} ${and} GROUP BY kind ORDER BY n DESC`),
    q(`SELECT country k, COUNT(*) n FROM devices WHERE last_seen > ${now - 30 * DAY} ${and} GROUP BY country ORDER BY n DESC LIMIT 20`),
    q(`SELECT lang k, COUNT(*) n FROM devices WHERE last_seen > ${now - 30 * DAY} ${and} GROUP BY lang ORDER BY n DESC LIMIT 10`),
    q(`SELECT model k, COUNT(*) n FROM devices WHERE last_seen > ${now - 30 * DAY} ${and} GROUP BY model ORDER BY n DESC LIMIT 15`),
    q(`SELECT COUNT(*) n FROM devices WHERE first_seen > ${now - 7 * DAY} ${and}`),
    q(`SELECT COUNT(*) n FROM issues WHERE resolved = 0 ${and}`),
    q(`SELECT day, SUM(new_dev) nd, SUM(reports) rp FROM app_daily WHERE day >= '${from}' ${and} GROUP BY day ORDER BY day`),
    q(`SELECT day, COUNT(*) n FROM err_daily WHERE day >= '${from}' ${and} GROUP BY day ORDER BY day`),
    // devices first seen 7–60 days ago: how many were still used a week later
    q(`SELECT COUNT(*) n, SUM(last_seen - first_seen >= ${7 * DAY}) r FROM devices WHERE first_seen BETWEEN ${now - 60 * DAY} AND ${now - 7 * DAY} ${and}`),
    q(`SELECT COUNT(DISTINCT app || id) n FROM daily WHERE day > '${today(now - 7 * DAY)}' ${and}`),
    q(`SELECT COUNT(DISTINCT app || id) n FROM daily WHERE day > '${today(now - 14 * DAY)}' AND day <= '${today(now - 7 * DAY)}' ${and}`),
    q(`SELECT android k, COUNT(*) n FROM devices WHERE last_seen > ${now - 30 * DAY} ${and} GROUP BY android ORDER BY n DESC LIMIT 10`),
  ]);
  const one = (r) => (r.results && r.results[0]) || {};
  const pd = new Map(perDay.results.map((r) => [r.day, r]));
  const ed = new Map(errDev.results.map((r) => [r.day, r.n]));
  const ac = new Map(series.results.map((r) => [r.day, r.n]));
  const trend = [];
  for (let i = 59; i >= 0; i--) {
    const d = today(now - i * DAY);
    const a = ac.get(d) || 0, e = ed.get(d) || 0;
    trend.push({ day: d, active: a, newDev: (pd.get(d) || {}).nd || 0, reports: (pd.get(d) || {}).rp || 0, errDev: e, ok: a ? Math.max(0, Math.round((1 - e / a) * 1000) / 10) : null });
  }
  return {
    total: one(tot).n || 0, errors: one(tot).e || 0, new7: one(newDev).n || 0, open: one(open).n || 0,
    d1: one(act).d1 || 0, d7: one(act).d7 || 0, d30: one(act).d30 || 0,
    w7: one(w7).n || 0, wPrev: one(wPrev).n || 0,
    retention: { n: one(ret).n || 0, r: one(ret).r || 0 },
    series: series.results, trend, versions: ver.results, kinds: kind.results, countries: country.results, langs: lang.results, models: model.results,
    androids: android.results,
  };
}

// ---------------------------------------------------------------- GitHub: releases, CI, pull requests (cached in meta)
async function gh(env, path) {
  const headers = { "user-agent": "apps-dashboard", accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };
  if (env.GITHUB_TOKEN) headers.authorization = "Bearer " + env.GITHUB_TOKEN;
  const r = await fetch("https://api.github.com/" + path, { headers });
  if (!r.ok) throw new Error("GitHub " + r.status + " " + path.split("?")[0]);
  return r.json();
}

export function summarizeRuns(runs) {
  // latest run of each workflow on main (pushes, manual and scheduled runs; not Dependabot / Pages internals)
  const seen = new Map();
  for (const w of runs || []) {
    if (!["push", "workflow_dispatch", "schedule", "release"].includes(w.event)) continue;
    if (!seen.has(w.name)) seen.set(w.name, { name: w.name, status: w.status, conclusion: w.conclusion, date: w.created_at, url: w.html_url, id: w.id });
  }
  return [...seen.values()];
}

async function refreshGithub(env) {
  const apps = {}, errors = [];
  for (const [app, a] of Object.entries(APPS)) {
    const o = {};
    const [rel, runs, prs] = await Promise.allSettled([
      gh(env, `repos/${a.repo}/releases?per_page=10`),
      gh(env, `repos/${a.repo}/actions/runs?branch=main&per_page=30`),
      gh(env, `repos/${a.repo}/pulls?state=open&per_page=30`),
    ]);
    if (rel.status === "fulfilled") {
      const list = rel.value.filter((x) => !x.draft && !x.prerelease);
      const r = list[0];
      const dl = (x) => (x.assets || []).reduce((s, y) => s + (y.download_count || 0), 0);
      o.release = r ? { tag: r.tag_name, name: r.name, ver: verOf(r.name) || verOf(r.tag_name), date: r.published_at, url: r.html_url, downloads: dl(r) } : null;
      o.downloads = list.reduce((s, x) => s + dl(x), 0);
      o.releases = list.slice(0, 5).map((x) => ({ ver: verOf(x.name) || verOf(x.tag_name) || x.tag_name, date: x.published_at, url: x.html_url, downloads: dl(x) }));
    } else errors.push(String(rel.reason && rel.reason.message));
    if (runs.status === "fulfilled") o.ci = summarizeRuns(runs.value.workflow_runs);
    else errors.push(String(runs.reason && runs.reason.message));
    if (prs.status === "fulfilled") o.prs = prs.value.map((p) => ({ n: p.number, title: str(p.title, 120), url: p.html_url, draft: !!p.draft, date: p.created_at }));
    else errors.push(String(prs.reason && prs.reason.message));
    apps[app] = o;
  }
  const old = await getMeta(env, "github");
  // keep the last good data of an app when GitHub failed this time
  if (old && old.v && old.v.apps) for (const k of Object.keys(apps)) {
    const prev = old.v.apps[k] || {};
    for (const f of ["release", "downloads", "releases", "ci", "prs"]) if (apps[k][f] === undefined && prev[f] !== undefined) apps[k][f] = prev[f];
  }
  const v = { apps, errors: [...new Set(errors)].slice(0, 6), at: Date.now() };
  await setMeta(env, "github", v);
  return v;
}

// ---------------------------------------------------------------- overview of all apps + alerts + health
async function overview(env) {
  const now = Date.now();
  const t0 = today(now);
  const [dev, iss, vers, cfgs, rep, w7, wPrev, newIss, sizeQ] = await env.DB.batch([
    env.DB.prepare(`SELECT app, COUNT(*) total, SUM(last_seen > ?1) d1, SUM(last_seen > ?2) d7, SUM(last_seen > ?3) d30,
      SUM(first_seen > ?2) new7, MAX(last_seen) last, MAX(build) build, SUM(blocked) blocked FROM devices GROUP BY app`).bind(now - DAY, now - 7 * DAY, now - 30 * DAY),
    env.DB.prepare(`SELECT app, COUNT(*) open, SUM(level = 'fatal') fatal, SUM(first_seen > ?1) new24, SUM(last_seen > ?1) seen24 FROM issues WHERE resolved = 0 GROUP BY app`).bind(now - DAY),
    env.DB.prepare(`SELECT app, ver, COUNT(*) n FROM devices WHERE last_seen > ? GROUP BY app, ver`).bind(now - 30 * DAY),
    env.DB.prepare(`SELECT app, json, updated FROM config`),
    env.DB.prepare(`SELECT app, SUM(CASE WHEN day = ?1 THEN reports ELSE 0 END) today, SUM(CASE WHEN day < ?1 THEN reports ELSE 0 END) week
      FROM app_daily WHERE day >= ?2 GROUP BY app`).bind(t0, today(now - 7 * DAY)),
    env.DB.prepare(`SELECT app, COUNT(DISTINCT id) n FROM daily WHERE day > ? GROUP BY app`).bind(today(now - 7 * DAY)),
    env.DB.prepare(`SELECT app, COUNT(DISTINCT id) n FROM daily WHERE day > ? AND day <= ? GROUP BY app`).bind(today(now - 14 * DAY), today(now - 7 * DAY)),
    env.DB.prepare(`SELECT app, hash, level, tag, msg, first_seen, count FROM issues WHERE resolved = 0 AND first_seen > ? ORDER BY first_seen DESC LIMIT 30`).bind(now - DAY),
    env.DB.prepare(`SELECT (SELECT COUNT(*) FROM devices) devices, (SELECT COUNT(*) FROM daily) daily, (SELECT COUNT(*) FROM issues) issues,
      (SELECT COUNT(*) FROM audit) audit`),
  ]);
  const by = (r, k = "app") => new Map(r.results.map((x) => [x[k], x]));
  const D = by(dev), I = by(iss), C = by(cfgs), R = by(rep), W = by(w7), P = by(wPrev);
  const [ghm, cron] = await Promise.all([getMeta(env, "github"), getMeta(env, "cron")]);
  const G = (ghm && ghm.v && ghm.v.apps) || {};
  const names = new Set([...Object.keys(APPS), ...D.keys()]);
  const apps = [...names].map((app) => {
    const d = D.get(app) || {}, i = I.get(app) || {}, g = G[app] || {}, r = R.get(app) || {};
    let cfg = { message: null, minBuild: 0, flags: {} };
    try { if (C.get(app)) cfg = { ...cfg, ...JSON.parse(C.get(app).json) }; } catch {}
    const vs = vers.results.filter((x) => x.app === app);
    const d30 = vs.reduce((s, x) => s + x.n, 0);
    const latest = g.release && g.release.ver;
    const onLatest = latest && d30 ? vs.filter((x) => verOf(x.ver) === latest).reduce((s, x) => s + x.n, 0) : null;
    return {
      app, name: (APPS[app] && APPS[app].name) || app, repo: APPS[app] && APPS[app].repo,
      total: d.total || 0, d1: d.d1 || 0, d7: d.d7 || 0, d30: d.d30 || 0, new7: d.new7 || 0, last: d.last || 0, build: d.build || 0, blocked: d.blocked || 0,
      w7: (W.get(app) || {}).n || 0, wPrev: (P.get(app) || {}).n || 0,
      open: i.open || 0, fatal: i.fatal || 0, new24: i.new24 || 0, seen24: i.seen24 || 0,
      reportsToday: r.today || 0, reportsWeek: r.week || 0,
      versions: vs.sort((a, b) => b.n - a.n).slice(0, 4).map((x) => ({ k: x.ver, n: x.n })),
      latest, onLatest, onLatestPct: onLatest == null ? null : Math.round((onLatest * 100) / d30),
      release: g.release || null, releases: g.releases || [], downloads: g.downloads || 0, ci: g.ci || [], prs: g.prs || [],
      control: { message: !!cfg.message, minBuild: cfg.minBuild || 0, flags: Object.keys(cfg.flags || {}).length,
        flagsOff: Object.values(cfg.flags || {}).filter((v) => !v).length, updated: C.get(app) ? C.get(app).updated : 0 },
    };
  }).sort((a, b) => b.d30 - a.d30 || a.name.localeCompare(b.name));
  const health = {
    rows: sizeQ.results[0] || {},
    dbBytes: (sizeQ.meta && (sizeQ.meta.size_after || sizeQ.meta.sizeAfter)) || null,
    cron: cron ? { at: cron.t, ...cron.v } : null,
    github: ghm ? { at: ghm.v.at || ghm.t, errors: ghm.v.errors || [] } : null,
    notify: !!(await ntfyTopic(env)), notifyFromSecret: !!env.NTFY_TOPIC, token: !!env.GITHUB_TOKEN,
  };
  return { apps, alerts: computeAlerts(apps, newIss.results, health, now), health, now };
}

/** alerts from the overview: severity bad | warn | info; notify = push to the phone once */
export function computeAlerts(apps, newIssues, health, now) {
  const out = [];
  const day = today(now);
  const LV = { fatal: "انهيار", error: "خطأ", warn: "تحذير" };
  for (const x of newIssues || []) {
    const a = apps.find((y) => y.app === x.app);
    out.push({ key: "issue:" + x.app + ":" + x.hash, sev: x.level === "warn" ? "warn" : "bad", app: x.app, t: x.first_seen,
      title: (LV[x.level] || "خطأ") + " جديد في " + ((a && a.name) || x.app), detail: [x.tag, x.msg].filter(Boolean).join(": ").slice(0, 200), notify: true });
  }
  for (const a of apps) {
    const avg = a.reportsWeek / 7;
    if (a.reportsToday >= 5 && a.reportsToday > 3 * avg)
      out.push({ key: "spike:" + a.app + ":" + day, sev: "bad", app: a.app, t: now, title: "قفزة في الأخطاء: " + a.name,
        detail: a.reportsToday + " تقرير اليوم مقابل متوسط " + avg.toFixed(1) + " يومياً", notify: true });
    if (a.d7 > 0 && a.last < now - 36 * HOUR)
      out.push({ key: "silent:" + a.app + ":" + day, sev: "warn", app: a.app, t: a.last, title: a.name + " لا يرسل بيانات",
        detail: "آخر إرسال قبل " + Math.round((now - a.last) / HOUR) + " ساعة (العادي كل 12 ساعة على الأكثر)", notify: true });
    if (a.total === 0 && a.repo)
      out.push({ key: "nodata:" + a.app, sev: "info", app: a.app, t: now, title: a.name + " غير مربوط باللوحة بعد", detail: "لم يصل أي جهاز من هذا التطبيق", notify: false });
    if (a.release && a.onLatestPct != null && a.d30 >= 3 && a.onLatestPct < 50 && Date.parse(a.release.date) < now - 3 * DAY)
      out.push({ key: "outdated:" + a.app + ":" + a.latest, sev: "info", app: a.app, t: Date.parse(a.release.date), title: "أغلب أجهزة " + a.name + " على نسخة قديمة",
        detail: a.onLatestPct + "% فقط على " + a.latest + " (صدرت قبل " + Math.round((now - Date.parse(a.release.date)) / DAY) + " يوم)", notify: false });
    if (a.control.minBuild && a.build && a.control.minBuild > a.build)
      out.push({ key: "minbuild:" + a.app + ":" + a.control.minBuild, sev: "warn", app: a.app, t: a.control.updated, title: "التحديث الإجباري لـ " + a.name + " أعلى من كل النسخ",
        detail: "أقل بناء مطلوب " + a.control.minBuild + " وأعلى بناء موجود " + a.build + ": كل الأجهزة ستُطلب منها التحديث", notify: false });
    for (const w of a.ci || []) if (w.conclusion === "failure")
      out.push({ key: "ci:" + a.app + ":" + w.id, sev: "bad", app: a.app, t: Date.parse(w.date), title: "فشل «" + w.name + "» في " + a.name, detail: "GitHub Actions", url: w.url, notify: true });
  }
  if (health.github && health.github.errors && health.github.errors.length)
    out.push({ key: "gh-err", sev: "info", app: "", t: health.github.at, title: "تعذّر جلب بعض بيانات GitHub", detail: health.github.errors.slice(0, 2).join(" · ") +
      (health.token ? "" : " — أضف GITHUB_TOKEN لرفع الحد"), notify: false });
  if (health.cron && health.cron.at < now - 3 * HOUR)
    out.push({ key: "cron", sev: "warn", app: "", t: health.cron.at, title: "الفحص التلقائي متوقف", detail: "آخر فحص قبل " + Math.round((now - health.cron.at) / HOUR) + " ساعة", notify: false });
  const rank = { bad: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a.sev] - rank[b.sev] || (b.t || 0) - (a.t || 0));
}

// ---------------------------------------------------------------- push to the phone (ntfy.sh, optional)
/** ntfy topic: the secret NTFY_TOPIC, or the one entered in the panel (System tab) */
async function ntfyTopic(env) {
  if (env.NTFY_TOPIC) return env.NTFY_TOPIC;
  const m = await getMeta(env, "ntfy");
  return (m && m.v) || "";
}
const TOPIC_RX = /^[A-Za-z0-9_-]{6,64}$/;

async function push(env, title, message, sev, origin) {
  const topic = await ntfyTopic(env);
  if (!topic) return false;
  const r = await fetch((env.NTFY_SERVER || "https://ntfy.sh").replace(/\/$/, ""), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      topic, title: str(title, 200), message: str(message || " ", 1000),
      priority: sev === "bad" ? 4 : 3, tags: [sev === "bad" ? "rotating_light" : "warning"], ...(origin ? { click: origin } : {}),
    }),
  });
  return r.ok;
}

async function hourly(env) {
  let ghErr = null;
  try { await refreshGithub(env); } catch (e) { ghErr = String(e.message || e); }
  const ov = await overview(env);
  const sentM = await getMeta(env, "sent");
  const sent = (sentM && sentM.v) || {};
  const now = Date.now();
  for (const k of Object.keys(sent)) if (sent[k] < now - 30 * DAY) delete sent[k];
  const fresh = ov.alerts.filter((a) => a.notify && !sent[a.key]);
  const originM = await getMeta(env, "origin");
  const origin = originM && originM.v;
  let pushed = 0;
  if (fresh.length && (await ntfyTopic(env))) {
    try {
      if (fresh.length <= 4) for (const a of fresh) { if (await push(env, a.title, a.detail, a.sev, origin)) pushed++; }
      else if (await push(env, fresh.length + " تنبيهات جديدة في لوحة التطبيقات", fresh.slice(0, 6).map((a) => "• " + a.title).join("\n"), "bad", origin)) pushed = fresh.length;
    } catch {}
  }
  // without a phone push, alerts are only marked as sent once they are visible in the panel anyway
  for (const a of fresh) sent[a.key] = now;
  await setMeta(env, "sent", sent);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM throttle WHERE until < ?").bind(now),
    env.DB.prepare("DELETE FROM audit WHERE t < ?").bind(now - 180 * DAY),
  ]);
  await syncCleanup(env).catch(() => {});
  await setMeta(env, "cron", { alerts: ov.alerts.length, fresh: fresh.length, pushed, ghErr });
}

// ---------------------------------------------------------------- router
const SEC_HEADERS = {
  "x-frame-options": "DENY", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};

export default {
  async scheduled(_ev, env, ctx) { ctx.waitUntil(hourly(env)); },

  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const p = url.pathname;
    // Weather proxy for static pages (key stays here, own origin allowlist, see weather.js)
    if (p === "/v1/weather") return weatherRoute(req, env, url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: p.startsWith("/v1/") ? CORS : {} });

    // FA IPTV cloud sync + phone set-up (end-to-end encrypted, see sync.js)
    if (p === "/p" || p === "/p/" || p.startsWith("/v1/vault/") || p.startsWith("/v1/relay/")) {
      const r = await syncRoute(req, env, url);
      if (r) return r;
    }

    // FA IPTV online subscription management: page /m + manager accounts and personal links (see manage.js)
    if (p === "/m" || p === "/m/") return managePage();
    if (p.startsWith("/v1/mgr/") || p.startsWith("/v1/share/")) return manageRoute(req, env, url);

    // Per-device app licences: trial, signed licence, activation codes (see license.js)
    if (p.startsWith("/v1/lic/")) return licRoute(req, env, url);

    if (p === "/v1/ping" && req.method === "POST") return ping(req, env);
    if (p === "/v1/report" && req.method === "POST") return report(req, env);
    if (p === "/v1/health") return json({ ok: true });

    if (p === "/login" && req.method === "POST") {
      if (!sameOrigin(req, url)) return new Response("Forbidden", { status: 403 });
      const tk = await throttleKey(req, env);
      const now = Date.now();
      const th = await env.DB.prepare("SELECT n, until FROM throttle WHERE k = ?").bind(tk).first();
      if (th && th.until > now && th.n >= LOGIN_MAX) return Response.redirect(url.origin + "/?wait=" + Math.ceil((th.until - now) / 60_000), 303);
      const f = await req.formData().catch(() => null);
      const pw = f && f.get("password");
      if (!env.ADMIN_PASSWORD || !sameText(String(pw || ""), env.ADMIN_PASSWORD)) {
        await env.DB.prepare(`INSERT INTO throttle (k,n,until) VALUES (?1,1,?2) ON CONFLICT(k) DO UPDATE SET
            n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END`).bind(tk, now + LOGIN_WINDOW, now).run();
        await audit(env, "login-fail", "", (req.cf && req.cf.country) || "");
        await new Promise((r) => setTimeout(r, 800));
        return Response.redirect(url.origin + "/?wrong=1", 303);
      }
      await env.DB.prepare("DELETE FROM throttle WHERE k = ?").bind(tk).run();
      await audit(env, "login", "", (req.cf && req.cf.country) || "");
      await setMeta(env, "origin", url.origin);
      const exp = now + 30 * DAY, gen = await generation(env);
      const sig = await hmac(env.ADMIN_PASSWORD, "admin:" + exp + ":" + gen);
      return new Response(null, {
        status: 303,
        headers: { location: "/", "set-cookie": `s=${exp}.${gen}.${sig}; Path=/; Max-Age=${30 * 86400}; HttpOnly; Secure; SameSite=Strict` },
      });
    }
    if (p === "/logout") return new Response(null, { status: 303, headers: { location: "/", "set-cookie": "s=; Path=/; Max-Age=0" } });

    if (p === "/" || p === "/index.html") {
      const ok = await isAdmin(req, env);
      return new Response(PAGE(ok, url.searchParams.has("wrong"), Number(url.searchParams.get("wait")) || 0), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...SEC_HEADERS },
      });
    }

    if (p.startsWith("/api/")) {
      if (!(await isAdmin(req, env))) return json({ error: "login" }, 401);
      if (req.method !== "GET" && !sameOrigin(req, url)) return json({ error: "origin" }, 403);
      const app = url.searchParams.get("app") || "";
      if (app && !APP_RX.test(app)) return json({ error: "app" }, 400);
      const body = async () => (req.method === "POST" ? await req.json().catch(() => null) : null);

      if (p.startsWith("/api/lic/")) return licAdmin(req, env, url, (a, ap, d) => audit(env, a, ap, d));
      if (p === "/api/overview") {
        // GitHub data older than 2 hours (or never fetched): refresh in the background
        const g = await getMeta(env, "github");
        if (!g || g.t < Date.now() - 2 * HOUR) ctx.waitUntil(refreshGithub(env).catch(() => {}));
        return json(await overview(env));
      }
      if (p === "/api/github/refresh" && req.method === "POST") {
        try { const g = await refreshGithub(env); return json({ ok: true, errors: g.errors }); }
        catch (e) { return json({ ok: false, error: String(e.message || e) }, 502); }
      }
      if (p === "/api/notify/test" && req.method === "POST") {
        if (!(await ntfyTopic(env))) return json({ ok: false, error: "NTFY_TOPIC" }, 400);
        const ok = await push(env, "تجربة من لوحة التطبيقات", "الإشعارات تعمل ✓", "info", url.origin).catch(() => false);
        return json({ ok });
      }
      if (p === "/api/notify/config" && req.method === "POST") {
        const b = await body();
        const t = String((b && b.topic) || "").trim();
        if (t && !TOPIC_RX.test(t)) return json({ ok: false, error: "topic" }, 400);
        await setMeta(env, "ntfy", t);
        await audit(env, "notify-config", "", t ? "تفعيل الإشعارات" : "إيقاف الإشعارات");
        return json({ ok: true });
      }
      if (p === "/api/logout-all" && req.method === "POST") {
        await setMeta(env, "gen", (await generation(env)) + 1);
        await audit(env, "logout-all", "", "");
        return json({ ok: true });
      }
      if (p === "/api/audit") {
        const r = await env.DB.prepare("SELECT t, action, app, detail FROM audit ORDER BY t DESC LIMIT 150").all();
        return json(r.results);
      }
      if (p === "/api/apps") {
        const r = await env.DB.prepare(
          `SELECT app, COUNT(*) total, SUM(last_seen > ?1) d1, SUM(last_seen > ?2) d30, MAX(build) build FROM devices GROUP BY app ORDER BY total DESC`
        ).bind(Date.now() - DAY, Date.now() - 30 * DAY).all();
        const have = new Set(r.results.map((x) => x.app));
        return json([...r.results, ...Object.keys(APPS).filter((k) => !have.has(k)).map((k) => ({ app: k, total: 0, d1: 0, d30: 0, build: 0 }))]);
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
      if (p === "/api/device") {
        const id = str(url.searchParams.get("id"), 64) || "";
        if (!app || !id) return json({ error: "app/id" }, 400);
        const [d, days, errDays, iss] = await env.DB.batch([
          env.DB.prepare("SELECT * FROM devices WHERE app=? AND id=?").bind(app, id),
          env.DB.prepare("SELECT day FROM daily WHERE app=? AND id=? AND day >= ? ORDER BY day").bind(app, id, today(Date.now() - 89 * DAY)),
          env.DB.prepare("SELECT day FROM err_daily WHERE app=? AND id=? AND day >= ? ORDER BY day").bind(app, id, today(Date.now() - 89 * DAY)),
          env.DB.prepare("SELECT hash, level, tag, msg, count, last_seen, resolved FROM issues WHERE app=? AND device=? ORDER BY last_seen DESC LIMIT 30").bind(app, id.slice(0, 8)),
        ]);
        if (!d.results.length) return json({ error: "not found" }, 404);
        return json({ device: d.results[0], days: days.results.map((x) => x.day), errDays: errDays.results.map((x) => x.day), issues: iss.results });
      }
      if (p === "/api/config") {
        if (!app) return json({ error: "app" }, 400);
        if (req.method === "POST") {
          const b = await body();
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
          const old = await getConfig(env, app);
          await env.DB.prepare("INSERT INTO config (app,json,updated) VALUES (?,?,?) ON CONFLICT(app) DO UPDATE SET json=excluded.json, updated=excluded.updated")
            .bind(app, JSON.stringify(cfg), Date.now()).run();
          await audit(env, "config", app, cfgDiff(old, cfg));
          return json(cfg);
        }
        return json(await getConfig(env, app));
      }
      if (p === "/api/block" && req.method === "POST") {
        const b = await body();
        if (!b || !APP_RX.test(b.app || "") || !b.id) return json({ error: "app/id" }, 400);
        await env.DB.prepare("UPDATE devices SET blocked=?, note=COALESCE(?, note) WHERE app=? AND id=?").bind(b.blocked ? 1 : 0, b.note ? str(b.note, 100) : null, b.app, str(b.id, 64)).run();
        await audit(env, b.blocked ? "block" : "unblock", b.app, str(b.id, 8) + (b.note ? " · " + str(b.note, 100) : ""));
        return json({ ok: true });
      }
      if (p === "/api/note" && req.method === "POST") {
        const b = await body();
        if (!b || !APP_RX.test(b.app || "") || !b.id) return json({ error: "app/id" }, 400);
        await env.DB.prepare("UPDATE devices SET note=? WHERE app=? AND id=?").bind(str(b.note, 100) || null, b.app, str(b.id, 64)).run();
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
        const b = await body();
        if (!b || !APP_RX.test(b.app || "") || typeof b.hash !== "string") return json({ error: "app/hash" }, 400);
        const del = p.endsWith("delete");
        const st = del
          ? env.DB.prepare("DELETE FROM issues WHERE app=? AND hash=?").bind(b.app, b.hash)
          : env.DB.prepare("UPDATE issues SET resolved=? WHERE app=? AND hash=?").bind(b.resolved ? 1 : 0, b.app, b.hash);
        await st.run();
        await audit(env, del ? "issue-delete" : b.resolved ? "issue-resolve" : "issue-reopen", b.app, str(b.hash, 24));
        return json({ ok: true });
      }
      return json({ error: "not found" }, 404);
    }
    return new Response("Not found", { status: 404 });
  },
};
