// List relay for the browser version (/v1/xc): only list URLs, only from this origin, never video, capped size.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { xcRoute, xcTarget, XC_MAX } from "../src/xc.js";
import { PROBE } from "../src/web-probe.js";

const ORIGIN = "https://dash.example";
const call = (u, { site = "same-origin", up } = {}) => {
  const h = { "user-agent": "UA-test" };
  if (site) h["sec-fetch-site"] = site;
  const req = new Request(ORIGIN + "/v1/xc?u=" + encodeURIComponent(u), { headers: h });
  return xcRoute(req, new URL(req.url), {}, up || (async () => new Response("{}", { headers: { "content-type": "application/json" } })));
};

test("only list paths on public hosts", () => {
  assert.equal(typeof xcTarget("http://s.example:8080/player_api.php", "dash.example"), "object");
  assert.equal(typeof xcTarget("https://s.example/get.php", "dash.example"), "object");
  assert.equal(typeof xcTarget("http://lists.example/kids.m3u", "dash.example"), "object");
  assert.equal(xcTarget("http://s.example/live/u/p/1.ts", "dash.example"), "path");
  assert.equal(xcTarget("http://s.example/movie/u/p/1.mp4", "dash.example"), "path");
  assert.equal(xcTarget("http://s.example/x.m3u8", "dash.example"), "path");
  assert.equal(xcTarget("ftp://s.example/get.php", "dash.example"), "url");
  assert.equal(xcTarget("http://a:b@s.example/get.php", "dash.example"), "url");
  for (const h of ["localhost", "127.0.0.1", "10.0.0.5", "192.168.1.2", "172.20.0.1", "169.254.169.254", "nas.local", "[::1]", "dash.example"])
    assert.equal(xcTarget("http://" + h + "/get.php", "dash.example"), "host", h);
  assert.equal(typeof xcTarget("http://127.0.0.1:9/get.php", "x", true), "object");
});

test("relays JSON as JSON and lists as plain text, nothing else", async () => {
  let seen;
  const r = await call("http://s.example:8080/player_api.php?username=u&password=p", { up: async (u, o) => { seen = { u, ua: o.headers["user-agent"] }; return new Response('{"user_info":{"auth":1}}', { headers: { "content-type": "application/json" } }); } });
  assert.equal(r.status, 200);
  assert.equal(seen.u, "http://s.example:8080/player_api.php?username=u&password=p");
  assert.equal(seen.ua, "UA-test");
  assert.match(r.headers.get("content-type"), /^application\/json/);
  assert.equal(r.headers.get("access-control-allow-origin"), null);
  assert.equal((await r.json()).user_info.auth, 1);
  const h = await call("http://s.example/get.php", { up: async () => new Response("<script>x</script>", { headers: { "content-type": "text/html" } }) });
  assert.match(h.headers.get("content-type"), /^text\/plain/);
  assert.match(h.headers.get("content-security-policy"), /sandbox/);
});

test("refuses other sites, video answers, errors and oversize", async () => {
  assert.equal((await call("http://s.example/get.php", { site: "cross-site" })).status, 403);
  assert.equal((await call("http://s.example/get.php", { site: "same-site" })).status, 403);
  assert.equal((await call("http://s.example/get.php", { site: "" })).status, 200); // old browsers send nothing
  const m3u = await call("http://s.example/get.php", { up: async () => new Response("#EXTM3U", { headers: { "content-type": "audio/x-mpegurl" } }) });
  assert.equal(m3u.status, 200); assert.equal(await m3u.text(), "#EXTM3U");
  for (const ct of ["video/mp2t", "video/mp4", "audio/mpeg", "image/png"]) {
    const r = await call("http://s.example/get.php", { up: async () => new Response("x", { headers: { "content-type": ct } }) });
    assert.equal(r.status, 502); assert.equal((await r.json()).error, "type");
  }
  let r = await call("http://s.example/get.php", { up: async () => new Response("no", { status: 403 }) });
  assert.deepEqual(await r.json(), { error: "status", status: 403 });
  r = await call("http://s.example/get.php", { up: async () => { throw new TypeError("dns"); } });
  assert.equal((await r.json()).error, "connect");
  r = await call("http://s.example/get.php", { up: async () => new Response("x", { headers: { "content-length": String(XC_MAX + 1) } }) });
  assert.equal((await r.json()).error, "size");
  // no content-length: cut while streaming
  const big = new ReadableStream({ i: 0, pull(c) { if (this.i++ > 50) c.close(); else c.enqueue(new Uint8Array(1024 * 1024)); } });
  r = await call("http://s.example/get.php", { up: async () => new Response(big) });
  await assert.rejects(r.arrayBuffer());
  const post = new Request(ORIGIN + "/v1/xc?u=x", { method: "POST" });
  assert.equal((await xcRoute(post, new URL(post.url))).status, 405);
});

test("player libraries on the page match the pinned npm packages (Subresource Integrity)", () => {
  const require = createRequire(import.meta.url);
  for (const [pkg, file] of [["hls.js", "dist/hls.min.js"], ["mpegts.js", "dist/mpegts.js"]]) {
    const dir = require.resolve(pkg + "/package.json").replace(/package\.json$/, "");
    const ver = JSON.parse(readFileSync(dir + "package.json", "utf8")).version;
    const sri = "sha384-" + createHash("sha384").update(readFileSync(dir + file)).digest("base64");
    assert.ok(PROBE.includes("npm/" + pkg + "@" + ver + "/" + file + '" integrity="' + sri + '"'), pkg + " " + ver);
  }
});
