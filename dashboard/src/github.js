// GitHub data for the panel: latest releases, CI runs and open pull requests of every app (cached in D1 meta).
//
// - Token: the GITHUB_TOKEN secret, or one pasted in the panel (System tab), stored AES-GCM sealed with AUTH_SECRET
//   (meta "ghtoken"). It is never sent back to the page: only its last 4 characters. All repos are public, so a
//   fine-grained token with "Public repositories (read-only)" and no extra permissions is enough.
// - Without a token GitHub allows 60 requests per hour per address, and Cloudflare's addresses are shared with
//   other sites, so that limit is often used up before we ask. Therefore:
//   · conditional requests (ETag, meta "ghcache"): an unchanged answer is a 304, which does not count against the limit
//   · on a rate-limit answer the remaining calls are skipped, and no call is made until the reset time
//   · the last good data of every app is kept and shown; errors are stored as short Arabic explanations.

import { seal, unseal } from "./auth.js";

const MIN = 60_000;
const API = "https://api.github.com/";
const TOKEN_RX = /^(github_pat_[A-Za-z0-9_]{20,255}|gh[pousr]_[A-Za-z0-9]{30,255})$/;

async function getMeta(env, k) {
  const r = await env.DB.prepare("SELECT v, t FROM meta WHERE k = ?").bind(k).first();
  if (!r) return null;
  try { return { v: JSON.parse(r.v), t: r.t }; } catch { return null; }
}
const setMeta = (env, k, v) =>
  env.DB.prepare("INSERT INTO meta (k,v,t) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, t=excluded.t").bind(k, JSON.stringify(v), Date.now()).run();

// ---------------------------------------------------------------- token
/** {token, src: "secret" | "panel", hint} or null */
export async function ghToken(env) {
  if (env.GITHUB_TOKEN) return { token: env.GITHUB_TOKEN, src: "secret", hint: String(env.GITHUB_TOKEN).slice(-4) };
  const m = await getMeta(env, "ghtoken");
  if (!m || !m.v || !m.v.box || !env.AUTH_SECRET) return null;
  try { return { token: await unseal(env, m.v.box), src: "panel", hint: m.v.hint || "", at: m.v.at }; } catch { return null; }
}

const headersFor = (token) => {
  const h = { "user-agent": "apps-dashboard", accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };
  if (token) h.authorization = "Bearer " + token;
  return h;
};

/** save (or with an empty text, remove) the token pasted in the panel; it is checked with GitHub first */
export async function saveToken(env, text) {
  const t = String(text || "").trim();
  if (!t) { await env.DB.prepare("DELETE FROM meta WHERE k = 'ghtoken'").run(); return { ok: true, removed: true }; }
  if (!TOKEN_RX.test(t)) return { ok: false, error: "format" };
  if (!env.AUTH_SECRET) return { ok: false, error: "not-ready" };
  // /rate_limit does not count against the limit and answers 401 for a wrong / expired token
  let r;
  try { r = await fetch(API + "rate_limit", { headers: headersFor(t) }); } catch { return { ok: false, error: "network" }; }
  if (r.status === 401) return { ok: false, error: "bad" };
  if (!r.ok) return { ok: false, error: "github", status: r.status };
  const core = ((await r.json().catch(() => ({}))).resources || {}).core || {};
  await setMeta(env, "ghtoken", { box: await seal(env, t), hint: t.slice(-4), at: Date.now() });
  return { ok: true, limit: core.limit || null, remaining: core.remaining ?? null };
}

// ---------------------------------------------------------------- what is read from GitHub
export const verOf = (s) => { const m = String(s || "").match(/(\d+(?:\.\d+)+)/); return m ? m[1] : null; };
const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : v == null ? null : String(v).slice(0, n));

export function summarizeRuns(runs) {
  // latest run of each workflow on main (pushes, manual and scheduled runs; not Dependabot / Pages internals)
  const seen = new Map();
  for (const w of runs || []) {
    if (!["push", "workflow_dispatch", "schedule", "release"].includes(w.event)) continue;
    if (!seen.has(w.name)) seen.set(w.name, { name: w.name, status: w.status, conclusion: w.conclusion, date: w.created_at, url: w.html_url, id: w.id });
  }
  return [...seen.values()];
}

const KINDS = [
  { k: "releases", path: (repo) => `repos/${repo}/releases?per_page=10`, read: (data) => {
    const list = (data || []).filter((x) => !x.draft && !x.prerelease);
    const r = list[0];
    const dl = (x) => (x.assets || []).reduce((s, y) => s + (y.download_count || 0), 0);
    return {
      release: r ? { tag: r.tag_name, name: r.name, ver: verOf(r.name) || verOf(r.tag_name), date: r.published_at, url: r.html_url, downloads: dl(r) } : null,
      downloads: list.reduce((s, x) => s + dl(x), 0),
      releases: list.slice(0, 5).map((x) => ({ ver: verOf(x.name) || verOf(x.tag_name) || x.tag_name, date: x.published_at, url: x.html_url, downloads: dl(x) })),
    };
  } },
  { k: "ci", path: (repo) => `repos/${repo}/actions/runs?branch=main&per_page=30`, read: (data) => ({ ci: summarizeRuns(data && data.workflow_runs) }) },
  { k: "prs", path: (repo) => `repos/${repo}/pulls?state=open&per_page=30`,
    read: (data) => ({ prs: (data || []).map((p) => ({ n: p.number, title: str(p.title, 120), url: p.html_url, draft: !!p.draft, date: p.created_at })) }) },
];

/** one request: { kind: "ok" | "same" | "rate" | "auth" | "missing" | "other", status, val?, etag?, rate } */
async function call(path, token, cached) {
  const h = headersFor(token);
  if (cached && cached.etag) h["if-none-match"] = cached.etag;
  let r;
  try { r = await fetch(API + path, { headers: h }); } catch { return { kind: "other", status: 0 }; }
  const num = (k) => { const v = r.headers.get(k); return v == null || v === "" ? null : Number(v); };
  const rate = { limit: num("x-ratelimit-limit"), remaining: num("x-ratelimit-remaining"), reset: num("x-ratelimit-reset") };
  if (r.status === 304) return { kind: "same", status: 304, rate };
  if (r.ok) return { kind: "ok", status: r.status, data: await r.json(), etag: r.headers.get("etag"), rate };
  const body = await r.text().catch(() => "");
  if ((r.status === 403 || r.status === 429) && (rate.remaining === 0 || /rate limit/i.test(body) || r.headers.get("retry-after"))) {
    const ra = num("retry-after");
    return { kind: "rate", status: r.status, rate, until: rate.reset ? rate.reset * 1000 : Date.now() + (ra ? ra * 1000 : 15 * MIN) };
  }
  if (r.status === 401) return { kind: "auth", status: 401, rate };
  if (r.status === 404) return { kind: "missing", status: 404, rate };
  return { kind: "other", status: r.status, rate };
}

const mins = (t, now) => Math.max(1, Math.round((t - now) / MIN));

/** short explanation of the problem in Arabic (also used by the alert) */
export function explain(problem, { authed, until, now = Date.now(), repos = [] } = {}) {
  if (problem === "rate")
    return authed
      ? "وصل مفتاح GitHub إلى حدّه المسموح. تُعاد المحاولة تلقائياً بعد " + mins(until, now) + " د."
      : "GitHub يسمح بدون مفتاح بـ 60 طلباً في الساعة فقط، وهذا الحد مشترك مع مواقع أخرى تعمل على خوادم Cloudflare نفسها، فنفد قبل أن تستخدمه اللوحة. " +
        "تُعاد المحاولة تلقائياً بعد " + mins(until, now) + " د. الحل الدائم: أضف مفتاح GitHub من «⚙ النظام» (دقيقتان).";
  if (problem === "auth") return "مفتاح GitHub مرفوض (انتهت صلاحيته أو حُذف). أنشئ مفتاحاً جديداً وضعه في «⚙ النظام».";
  if (problem === "missing") return "لم يُعثر على المستودع " + repos.join("، ") + " (حُذف أو صار خاصاً).";
  if (problem === "other") return "GitHub لم يرد كما يجب الآن. تُعاد المحاولة مع الفحص التالي.";
  return "";
}

/**
 * Fetch everything (or as much as the limit allows) and store it in meta "github":
 * { apps: {app: {release, downloads, releases, ci, prs}}, at, okAt, problem, errors: [text], until, authed, rate }
 * manual = the refresh button: tries even while waiting for the reset (e.g. right after a token was added).
 */
export async function refreshGithub(env, apps, { manual = false } = {}) {
  const now = Date.now();
  const tk = await ghToken(env);
  const authed = !!tk;
  const oldM = await getMeta(env, "github");
  const old = (oldM && oldM.v) || {};
  const prevApps = old.apps || {};
  // still inside a rate-limit window with the same kind of access: ask nobody, keep what we have
  if (!manual && old.problem === "rate" && old.until > now && old.authed === authed)
    return { ...old, errors: [explain("rate", { authed, until: old.until, now })], skipped: true };

  const cacheM = await getMeta(env, "ghcache");
  const cache = (cacheM && cacheM.v) || {};
  const out = {}, problems = new Set(), missing = new Set();
  let until = 0, rate = null, stop = false;
  for (const [app, a] of Object.entries(apps)) {
    const o = { ...(prevApps[app] || {}) };
    if (!stop) {
      const res = await Promise.all(KINDS.map((K) => call(K.path(a.repo), tk && tk.token, cache[K.path(a.repo)])));
      res.forEach((x, i) => {
        const K = KINDS[i], p = K.path(a.repo);
        if (x.rate && x.rate.limit != null) rate = x.rate;
        if (x.kind === "ok") {
          let val;
          try { val = K.read(x.data); } catch { problems.add("other"); return; }
          Object.assign(o, val);
          if (x.etag) cache[p] = { etag: x.etag, val }; else delete cache[p];
        } else if (x.kind === "same") {
          if (cache[p] && cache[p].val) Object.assign(o, cache[p].val);
        } else {
          problems.add(x.kind);
          if (x.kind === "missing") missing.add(a.repo);
          if (x.kind === "rate") { until = Math.max(until, x.until || 0); stop = true; }
          if (x.kind === "auth") { delete cache[p]; stop = true; }
        }
      });
    }
    out[app] = o;
  }
  // keep the cache small: only the paths of the known apps
  const keep = new Set(Object.values(apps).flatMap((a) => KINDS.map((K) => K.path(a.repo))));
  for (const k of Object.keys(cache)) if (!keep.has(k)) delete cache[k];
  await setMeta(env, "ghcache", cache);

  const order = ["auth", "rate", "missing", "other"];
  const problem = order.find((k) => problems.has(k)) || null;
  const errors = order.filter((k) => problems.has(k)).map((k) => explain(k, { authed, until, now, repos: [...missing] }));
  const v = {
    apps: out, at: now, okAt: problem ? old.okAt || null : now, problem, errors, authed,
    until: problem === "rate" ? until : 0, rate,
  };
  await setMeta(env, "github", v);
  return v;
}
