// Weather proxy for static pages (Mawaqit-byty on GitHub Pages): the OpenWeatherMap key stays on the server.
//
//   GET /v1/weather?type=current|forecast&q=Saarbrucken,DE&lang=ar[&cnt=5]
//   → the OpenWeatherMap JSON (units=metric), cached for 10 minutes per request.
//
// Secret:  OWM_API_KEY (wrangler secret, or the repository secret OWM_API_KEY via dashboard.yml). Missing → 503.
// Origins: only browser pages from WEATHER_ORIGINS (comma list, default https://moh-f.github.io) may call it.

const DEFAULT_ORIGINS = "https://moh-f.github.io";
const CITY_RX = /^[\p{L}\p{M} .,'-]{2,60}$/u;
const LANG_RX = /^[a-z]{2}(_[a-z]{2})?$/i;
const TTL = 600; // seconds

const origins = (env) =>
  String(env.WEATHER_ORIGINS || DEFAULT_ORIGINS).split(",").map((s) => s.trim().replace(/\/$/, "").toLowerCase()).filter(Boolean);

function headers(origin, extra = {}) {
  const h = { "content-type": "application/json; charset=utf-8", "x-content-type-options": "nosniff", vary: "origin", ...extra };
  if (origin) { h["access-control-allow-origin"] = origin; h["access-control-allow-methods"] = "GET, OPTIONS"; h["access-control-max-age"] = "86400"; }
  return h;
}
const reply = (o, status, origin, extra) =>
  new Response(typeof o === "string" ? o : JSON.stringify(o), { status, headers: headers(origin, extra) });

/** Handles /v1/weather (GET + OPTIONS). Exported pieces are used by the tests. */
export async function weatherRoute(req, env, url, fetcher = fetch, cache = globalThis.caches && caches.default) {
  const origin = (req.headers.get("origin") || "").replace(/\/$/, "").toLowerCase();
  if (!origin || !origins(env).includes(origin)) return reply({ error: "origin" }, 403, null);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
  if (req.method !== "GET") return reply({ error: "method" }, 405, origin);
  if (!env.OWM_API_KEY) return reply({ error: "OWM_API_KEY" }, 503, origin, { "cache-control": "no-store" });

  const q = url.searchParams;
  const type = q.get("type") || "current";
  const city = (q.get("q") || "").trim();
  const lang = (q.get("lang") || "en").toLowerCase();
  const cnt = Math.min(40, Math.max(1, parseInt(q.get("cnt") || "5", 10) || 5));
  if (type !== "current" && type !== "forecast") return reply({ error: "type" }, 400, origin);
  if (!CITY_RX.test(city)) return reply({ error: "q" }, 400, origin);
  if (!LANG_RX.test(lang)) return reply({ error: "lang" }, 400, origin);

  // Cache key without the secret; one upstream call per city/type/lang/cnt every 10 minutes at most.
  const key = new Request(`https://weather.cache/${type}?q=${encodeURIComponent(city.toLowerCase())}&lang=${lang}${type === "forecast" ? "&cnt=" + cnt : ""}`);
  if (cache) {
    const hit = await cache.match(key);
    if (hit) return reply(await hit.text(), 200, origin, { "cache-control": `public, max-age=${TTL}`, "x-cache": "hit" });
  }

  const up = new URL(`https://api.openweathermap.org/data/2.5/${type === "current" ? "weather" : "forecast"}`);
  up.searchParams.set("q", city);
  up.searchParams.set("units", "metric");
  up.searchParams.set("lang", lang);
  if (type === "forecast") up.searchParams.set("cnt", String(cnt));
  up.searchParams.set("appid", env.OWM_API_KEY);

  let r;
  try { r = await fetcher(up.toString(), { cf: { cacheTtl: 0 } }); }
  catch { return reply({ error: "upstream" }, 502, origin, { "cache-control": "no-store" }); }
  const body = await r.text();
  // Never leak upstream error text (it may echo the request); pass only the status on.
  if (!r.ok) return reply({ error: "upstream", status: r.status }, r.status === 404 ? 404 : 502, origin, { "cache-control": "no-store" });
  if (cache) await cache.put(key, new Response(body, { headers: { "cache-control": `public, max-age=${TTL}` } }));
  return reply(body, 200, origin, { "cache-control": `public, max-age=${TTL}`, "x-cache": "miss" });
}
