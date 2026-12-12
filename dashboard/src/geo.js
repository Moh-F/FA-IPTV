// Rough place of the caller from Cloudflare's own IP look-up (request.cf), for the apps' "place for sunrise / sunset".
//
//   GET /v1/geo → { city, region, country, lat, lon, tz }   (empty strings / null when Cloudflare does not know)
//
// Nothing is stored or logged; the IP never leaves Cloudflare. City level only, which is what the sun times need.

const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
};

const num = (v, lim) => { const n = parseFloat(v); return isFinite(n) && Math.abs(n) <= lim ? Math.round(n * 1e4) / 1e4 : null; };
const txt = (v) => String(v || "").slice(0, 80);

/** Handles /v1/geo (GET + OPTIONS). cf = request.cf (passed in by the tests). */
export function geoRoute(req, cf = req.cf || {}) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: HEADERS });
  if (req.method !== "GET") return new Response(JSON.stringify({ error: "method" }), { status: 405, headers: HEADERS });
  const out = {
    city: txt(cf.city), region: txt(cf.region), country: txt(cf.country || req.headers.get("cf-ipcountry")),
    lat: num(cf.latitude, 90), lon: num(cf.longitude, 180), tz: txt(cf.timezone),
  };
  if (out.lat == null || out.lon == null) { out.lat = null; out.lon = null; }
  return new Response(JSON.stringify(out), { status: 200, headers: HEADERS });
}
