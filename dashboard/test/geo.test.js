// node --test dashboard/test
import test from "node:test";
import assert from "node:assert/strict";
import { geoRoute } from "../src/geo.js";

const req = (method = "GET") => new Request("https://x.workers.dev/v1/geo", { method });

test("city and coordinates from request.cf", async () => {
  const r = geoRoute(req(), { city: "Saarbrücken", region: "Saarland", country: "DE", latitude: "49.23401", longitude: "6.99694", timezone: "Europe/Berlin" });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  assert.deepEqual(await r.json(), { city: "Saarbrücken", region: "Saarland", country: "DE", lat: 49.234, lon: 6.9969, tz: "Europe/Berlin" });
});

test("unknown place → null coordinates, never half a pair", async () => {
  assert.deepEqual(await geoRoute(req(), {}).json(), { city: "", region: "", country: "", lat: null, lon: null, tz: "" });
  const o = await geoRoute(req(), { latitude: "52.5", longitude: "999" }).json();
  assert.equal(o.lat, null);
  assert.equal(o.lon, null);
});

test("only GET and OPTIONS", async () => {
  assert.equal(geoRoute(req("OPTIONS"), {}).status, 204);
  assert.equal(geoRoute(req("POST"), {}).status, 405);
});
