// List relay for the browser version of FA IPTV (/w). A web page cannot read an IPTV server's lists itself:
// player_api.php / get.php send no CORS headers, and most servers are http:// which an https page may not load.
// So the page asks GET /v1/xc?u=<list URL> and this Worker fetches it.
//  - Lists only (Xtream API JSON, M3U, XMLTV), never video: Cloudflare's terms forbid serving video this way,
//    and the provider would see every viewer coming from Cloudflare's addresses. Video goes browser → server.
//  - Nothing is stored or logged. The answer is always text/plain or JSON (no HTML on this origin), capped in size.
//  - Only the FA IPTV pages of this origin may use it (Sec-Fetch-Site); it is not an open proxy for other sites.

const PATH_OK = /\/(player_api|get|xmltv|panel_api)\.php$|\.m3u$/i;
const BLOCKED_HOST = /^(localhost|.*\.local|.*\.internal|.*\.localhost|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[.*\])$/i;
export const XC_MAX = 48 * 1024 * 1024; // big M3U lists are tens of MB
const TIMEOUT = 25000;

const fail = (code, status = 502, extra = {}) => new Response(JSON.stringify({ error: code, ...extra }), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
});

/** Checks a list URL; returns the URL object or an error code. */
export function xcTarget(raw, self, allowLocal = false) {
  let t;
  try { t = new URL(raw || ""); } catch { return "url"; }
  if (t.protocol !== "http:" && t.protocol !== "https:") return "url";
  if (t.username || t.password) return "url";
  if (!allowLocal && (BLOCKED_HOST.test(t.hostname) || t.hostname === self)) return "host";
  if (!PATH_OK.test(t.pathname)) return "path";
  return t;
}

export async function xcRoute(req, url, env = {}, fetchFn = fetch) {
  if (req.method !== "GET") return fail("method", 405);
  // Browsers say where a request comes from; only this origin's own pages (old browsers send nothing)
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return fail("origin", 403);
  const t = xcTarget(url.searchParams.get("u"), url.hostname, !!env.XC_ALLOW_LOCAL); // local: tests only
  if (typeof t === "string") return fail(t, 400);

  let r;
  try {
    r = await fetchFn(t.toString(), {
      headers: { "user-agent": req.headers.get("user-agent") || "Mozilla/5.0", accept: "*/*" },
      redirect: "follow", signal: AbortSignal.timeout(TIMEOUT),
    });
  } catch (e) {
    return fail(e && e.name === "TimeoutError" ? "timeout" : "connect");
  }
  if (!r.ok) return fail("status", 502, { status: r.status });
  const ct = (r.headers.get("content-type") || "").toLowerCase();
  // M3U lists often come as audio/x-mpegurl: allowed (the path rule already keeps out HLS .m3u8 and segments)
  if ((/^(video|audio|image)\//.test(ct) && !ct.includes("mpegurl")) || ct.includes("mp2t")) { try { await r.body?.cancel(); } catch {} return fail("type"); }
  const len = Number(r.headers.get("content-length") || 0);
  if (len > XC_MAX) { try { await r.body?.cancel(); } catch {} return fail("size"); }

  // Count bytes on the way through: stop at the cap even without content-length
  let seen = 0;
  const cap = new TransformStream({
    transform(chunk, c) {
      seen += chunk.byteLength;
      if (seen > XC_MAX) { c.error(new Error("size")); return; }
      c.enqueue(chunk);
    },
  });
  return new Response(r.body ? r.body.pipeThrough(cap) : "", {
    status: 200,
    headers: {
      "content-type": ct.includes("json") ? "application/json; charset=utf-8" : "text/plain; charset=utf-8",
      "cache-control": "no-store", "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox", "referrer-policy": "no-referrer",
    },
  });
}
