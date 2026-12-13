// FA IPTV in a web browser, step 1: /w/test. Moh opens it in any browser, types one subscription, and the page
// shows what of it really plays there, before the web version is built (decision 12-12: video straight from the
// browser, no video proxy). Lists go through /v1/xc (see xc.js); video never touches this server.
// Players: hls.js (m3u8) and mpegts.js (.ts), pinned versions from jsDelivr with Subresource Integrity.
// Nothing is stored; the copied report has no server address, user name or password.

const HLS = { src: "https://cdn.jsdelivr.net/npm/hls.js@1.7.5/dist/hls.min.js", sri: "sha384-OYXwUsBNRex9vwWB4Qxhv5BJQXmysScivKT6Q/AC3xiCOcczxtUcVMrTZ4DbM7M2" };
const MPEGTS = { src: "https://cdn.jsdelivr.net/npm/mpegts.js@1.8.2/dist/mpegts.js", sri: "sha384-sQp+4cJv0jChNCYvgy6W0RSfQZB/w6d3ZTDoIBlY4Uorfw4PLS56T2yM2z47bSkl" };

const HEADERS = {
  "content-type": "text/html; charset=utf-8", "cache-control": "no-store",
  "x-frame-options": "DENY", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff",
  // The stream servers are the user's own and unknown: connect/media to any http(s) host
  "content-security-policy": "default-src 'none'; script-src 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'unsafe-inline'; " +
    "connect-src 'self' https: http:; media-src https: http: blob:; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

export function probePage() { return new Response(PROBE, { headers: HEADERS }); }

export const PROBE = String.raw`<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="robots" content="noindex"><title>FA IPTV · فحص المتصفح</title>
<style>
:root{--bg:#f4f6fb;--card:#fff;--fg:#0f172a;--mut:#475569;--line:#cbd5e1;--acc:#0f766e;--accfg:#fff;--ok:#166534;--err:#b91c1c;--warn:#92400e;--chip:#e2e8f0}
@media (prefers-color-scheme:dark){:root{--bg:#0b1220;--card:#172033;--fg:#f8fafc;--mut:#cbd5e1;--line:#475569;--acc:#2dd4bf;--accfg:#04201c;--ok:#86efac;--err:#fca5a5;--warn:#fcd34d;--chip:#24314a}}
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Arabic",sans-serif}
main{max-width:860px;margin:0 auto;padding:20px 16px 60px}h1{font-size:24px;margin:4px 0 6px}h2{font-size:19px;margin:0 0 10px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin:14px 0}
.mut{color:var(--mut)}label{display:block;font-weight:600;margin:10px 0 4px}
input,select{width:100%;font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--fg)}
input[dir=ltr]{text-align:left}
button{font:inherit;font-weight:700;padding:10px 18px;border-radius:10px;border:1px solid var(--acc);background:var(--acc);color:var(--accfg);cursor:pointer;margin:12px 0 0 8px}
button.sec{background:transparent;color:var(--acc)}button:disabled{opacity:.5;cursor:default}
.row{display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-top:1px solid var(--line)}.row:first-child{border-top:0}
.ic{flex:0 0 26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:15px;background:var(--chip)}
.ic.ok{color:var(--ok)}.ic.err{color:var(--err)}.ic.warn{color:var(--warn)}.ic.run{color:var(--mut)}
.row b{display:block}.row small{display:block;color:var(--mut)}
#verdict{font-size:19px;font-weight:700}#verdict.ok{color:var(--ok)}#verdict.err{color:var(--err)}#verdict.warn{color:var(--warn)}
video{width:100%;max-height:360px;background:#000;border-radius:10px;margin-top:10px;display:none}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:600px){.grid{grid-template-columns:1fr}}
code{background:var(--chip);padding:1px 6px;border-radius:6px}
</style>
<script src="${HLS.src}" integrity="${HLS.sri}" crossorigin="anonymous"></script>
<script src="${MPEGTS.src}" integrity="${MPEGTS.sri}" crossorigin="anonymous"></script>
</head><body><main>
<h1>فحص FA IPTV في المتصفح</h1>
<p class="mut">هذه الصفحة تجرّب في متصفحك هذا ماذا يعمل من اشتراكك، قبل بناء نسخة الويب. لا تحفظ شيئاً. القوائم تمر عبر خادم FA IPTV لأن المتصفح يمنع قراءتها مباشرة، أما الفيديو فيأتي من سيرفرك إلى متصفحك مباشرة ولا يمر بنا. كل تجربة تشغيل تأخذ اتصالاً من اشتراكك لثوانٍ.</p>

<div class="card" id="form">
  <h2>الاشتراك</h2>
  <label for="url">رابط السيرفر أو رابط القائمة</label>
  <input id="url" dir="ltr" inputmode="url" autocomplete="off" spellcheck="false" placeholder="http://server.example:8080">
  <small class="mut">يقبل رابط السيرفر، أو رابط get.php كاملاً (يملأ الاسم وكلمة المرور)، أو رابط M3U.</small>
  <div class="grid" id="xcFields">
    <div><label for="user">اسم المستخدم</label><input id="user" dir="ltr" autocomplete="off" spellcheck="false"></div>
    <div><label for="pass">كلمة المرور</label><input id="pass" dir="ltr" type="password" autocomplete="off"></div>
  </div>
  <button id="go">ابدأ الفحص</button>
</div>

<div class="card" id="sumCard" hidden><div id="verdict"></div><div id="sumText" class="mut"></div>
  <button class="sec" id="copy">نسخ النتيجة (بدون بيانات الدخول)</button></div>

<div class="card" id="mixHelp" hidden><h2>اسمح لهذه الصفحة ببث http (Chrome و Edge)</h2>
  <ol><li>اضغط على الأيقونة يسار عنوان الصفحة، ثم «إعدادات الموقع» (Site settings).</li>
  <li>عند «المحتوى غير الآمن» (Insecure content) اختر «السماح» (Allow).</li>
  <li>ارجع لهذه الصفحة، حدّثها، وابدأ الفحص من جديد.</li></ol>
  <p class="mut">هذا الإذن لهذا الموقع فقط، ويسمح له بتحميل بث سيرفرك عبر http.</p></div>

<div class="card" id="resCard" hidden><h2>النتائج</h2><div id="res"></div></div>

<div class="card" id="pickCard" hidden>
  <h2>جرّب قناة أو فيلماً آخر</h2>
  <div class="grid">
    <div><label for="cat">المجموعة</label><select id="cat"></select></div>
    <div><label for="ch">القناة</label><select id="ch"></select></div>
  </div>
  <button class="sec" id="tryCh">جرّب هذه القناة</button>
  <div id="vodPick"><div class="grid">
    <div><label for="vcat">مجموعة الأفلام</label><select id="vcat"></select></div>
    <div><label for="vod">الفيلم</label><select id="vod"></select></div>
  </div>
  <button class="sec" id="tryVod">جرّب هذا الفيلم</button></div>
</div>
<video id="v" muted playsinline controls></video>
</main>
<script>
"use strict";
var $ = function (id) { return document.getElementById(id); };
var V = $("v"), PAGE_HTTPS = location.protocol === "https:";
var S = { kind: "", base: "", host: "", user: "", pass: "", info: null, api: "", m3u: [], bases: [], live: null, vod: null };
var RES = [], KN = 0; // {k, st, t, d}

// ------------------------------------------------------------------ results
function row(k, st, t, d) {
  var r = RES.filter(function (x) { return x.k === k; })[0];
  if (!r) { r = { k: k }; RES.push(r); }
  r.st = st; r.t = t; r.d = d || "";
  draw();
  return r;
}
function draw() {
  $("resCard").hidden = false;
  var box = $("res"); box.textContent = "";
  RES.forEach(function (r) {
    var e = document.createElement("div"); e.className = "row";
    var i = document.createElement("div"); i.className = "ic " + r.st; i.textContent = { ok: "✓", err: "✗", warn: "!", run: "…" }[r.st] || "·";
    var x = document.createElement("div"); var b = document.createElement("b"); b.textContent = r.t; x.appendChild(b);
    if (r.d) { var s = document.createElement("small"); s.textContent = r.d; x.appendChild(s); }
    e.appendChild(i); e.appendChild(x); box.appendChild(e);
  });
}
function portOf(b) { try { var u = new URL(b); return u.protocol.replace(":", "") + (u.port ? " :" + u.port : ""); } catch (e) { return "?"; } }

// ------------------------------------------------------------------ browser abilities
var MS = window.ManagedMediaSource || window.MediaSource;
function mse(t) { try { return !!(MS && MS.isTypeSupported(t)); } catch (e) { return false; } }
var CAN = {
  mse: !!MS, h264: mse('video/mp4; codecs="avc1.64001f"'), hevc: mse('video/mp4; codecs="hvc1.1.6.L120.90"') || mse('video/mp4; codecs="hev1.1.6.L120.90"'),
  aac: mse('audio/mp4; codecs="mp4a.40.2"'), ac3: mse('audio/mp4; codecs="ac-3"'), eac3: mse('audio/mp4; codecs="ec-3"'),
  nativeHls: !!V.canPlayType("application/vnd.apple.mpegurl"), hlsjs: !!(window.Hls && Hls.isSupported()),
  mpegts: !!(window.mpegts && mpegts.isSupported() && mpegts.getFeatureList().mseLivePlayback),
};
function browserRows() {
  var yes = function (b) { return b ? "نعم" : "لا"; };
  row("br", CAN.h264 || CAN.nativeHls ? "ok" : "err", "المتصفح: " + browserName(),
    "H.264: " + yes(CAN.h264) + " · H.265: " + yes(CAN.hevc) + " · AAC: " + yes(CAN.aac) + " · AC3: " + yes(CAN.ac3) + " · E-AC3: " + yes(CAN.eac3) +
    " · HLS مدمج: " + yes(CAN.nativeHls));
  if (!window.Hls || !window.mpegts) row("lib", "warn", "لم تُحمَّل مكتبات التشغيل", "مانع إعلانات أو شبكة تمنع cdn.jsdelivr.net؛ النتائج ستعتمد على مشغّل المتصفح فقط.");
  if (!CAN.ac3 && !CAN.eac3) row("ac3", "warn", "صوت AC3 / E-AC3 غير مدعوم في هذا المتصفح", "القنوات والأفلام بهذا الصوت ستظهر بدون صوت هنا. Safari وEdge على Windows يدعمانه غالباً.");
}
function browserName() {
  var u = navigator.userAgent, m;
  if ((m = u.match(/Edg\/(\d+)/))) return "Edge " + m[1];
  if ((m = u.match(/Firefox\/(\d+)/))) return "Firefox " + m[1];
  if ((m = u.match(/SamsungBrowser\/(\d+)/))) return "Samsung Internet " + m[1];
  if ((m = u.match(/Chrome\/(\d+)/))) return "Chrome " + m[1];
  if ((m = u.match(/Version\/(\d+).*Safari/))) return "Safari " + m[1];
  return "غير معروف";
}

// ------------------------------------------------------------------ lists: direct if the browser may, else via /v1/xc
async function getText(url) {
  var direct = url.indexOf("https:") === 0 || !PAGE_HTTPS;
  if (direct) {
    try { var r = await fetch(url, { mode: "cors", cache: "no-store" }); if (r.ok) { S.api = S.api || "direct"; return await r.text(); } } catch (e) {}
  }
  var x = await fetch("/v1/xc?u=" + encodeURIComponent(url), { cache: "no-store" });
  if (!x.ok) {
    var j = {}; try { j = await x.json(); } catch (e) {}
    var why = { timeout: "السيرفر لم يرد خلال 25 ث", connect: "تعذّر الاتصال بالسيرفر", status: "السيرفر رد بخطأ " + (j.status || ""),
      path: "هذا الرابط ليس رابط قائمة", host: "عنوان غير مسموح", url: "رابط غير صحيح", size: "القائمة أكبر من 48 MB", type: "الرابط فيديو وليس قائمة" }[j.error] || ("خطأ " + x.status);
    var err = new Error(why); err.code = j.error; err.status = j.status; throw err;
  }
  S.api = S.api || "relay";
  return await x.text();
}
async function api(q) {
  var u = S.base + "/player_api.php?username=" + encodeURIComponent(S.user) + "&password=" + encodeURIComponent(S.pass) + (q ? "&" + q : "");
  var t = await getText(u);
  try { return JSON.parse(t); } catch (e) { throw new Error("رد السيرفر ليس JSON"); }
}

// ------------------------------------------------------------------ input
function parseInput() {
  var raw = $("url").value.trim(); if (!raw) return "اكتب رابط السيرفر";
  if (!/^https?:\/\//i.test(raw)) raw = "http://" + raw;
  var u; try { u = new URL(raw); } catch (e) { return "الرابط غير صحيح"; }
  var qu = u.searchParams.get("username"), qp = u.searchParams.get("password");
  if (/\/(get|player_api)\.php$/i.test(u.pathname) && qu && qp) { $("user").value = qu; $("pass").value = qp; $("url").value = u.origin; } // password out of sight
  S.host = u.hostname;
  if (/\.m3u8?$/i.test(u.pathname) && !qu) { S.kind = "m3u"; S.base = u.origin; S.m3uUrl = u.toString(); return ""; }
  S.kind = "xc"; S.base = u.origin; S.user = $("user").value.trim(); S.pass = $("pass").value;
  if (!S.user || !S.pass) return "اكتب اسم المستخدم وكلمة المرور";
  return "";
}

// Bases a stream may come from: the browser can only use https ones from an https page
function streamBases() {
  var out = [], add = function (b) { if (b && out.indexOf(b) < 0) out.push(b); };
  var u = new URL(S.base), si = (S.info && S.info.server_info) || {};
  var host = u.hostname;
  if (u.protocol === "https:") add(u.origin);
  if (si.https_port && String(si.https_port) !== "0") {
    add("https://" + host + (String(si.https_port) === "443" ? "" : ":" + si.https_port));
    if (si.url && si.url !== host) add("https://" + si.url + (String(si.https_port) === "443" ? "" : ":" + si.https_port));
  }
  if (u.protocol === "http:") { add("https://" + host + (u.port ? ":" + u.port : "")); add("https://" + host); add(u.origin); }
  return out;
}

// ------------------------------------------------------------------ playback test
var cur = null;
function stop() {
  if (cur) { try { cur.destroy(); } catch (e) {} cur = null; }
  V.pause(); V.removeAttribute("src"); try { V.load(); } catch (e) {}
}
// Resolves {ok, why, codecs, w, h, audio}
function tryPlay(url, fmt) {
  return new Promise(function (done) {
    stop();
    var finished = false, info = { codecs: "" }, t0 = 0;
    var end = function (r) {
      if (finished) return; finished = true; clearTimeout(timer); clearInterval(tick);
      r.codecs = info.codecs; r.w = V.videoWidth; r.h = V.videoHeight; stop(); done(r);
    };
    // http from an https page: Chrome blocks it unless the user allowed "Insecure content" for this site, so try anyway
    var mixed = PAGE_HTTPS && url.indexOf("http:") === 0;
    var timer = setTimeout(function () { end({ ok: false, why: "timeout" }); }, 15000);
    var tick = setInterval(function () {
      if (V.currentTime > 0 && !t0) t0 = V.currentTime;
      if (t0 && V.currentTime - t0 >= 1.5) {
        // playing: give the audio decoder a moment, then read what it did
        clearInterval(tick);
        setTimeout(function () { end({ ok: true, audio: audioState(info) }); }, 1500);
      }
    }, 250);
    V.style.display = "block";
    var fail = function (why, status) {
      if (finished) return;
      if (!mixed && why !== "cors" && !(why === "format" && (fmt === "file" || fmt === "native"))) return end({ ok: false, why: why, status: status });
      // status 0 / a media error hides why: can the browser reach the address at all?
      clearTimeout(timer); clearInterval(tick);
      // (the server answered the list request, so from an https page "no answer" on http means blocked)
      reach(url).then(function (ok) { if (!ok && mixed) S.sawMixed = true; end({ ok: false, why: ok ? why : mixed ? "mixed" : "unreach", status: status }); });
    };
    V.onerror = function () { var c = V.error && V.error.code; fail(c === 4 ? "format" : c === 3 ? "decode" : "network"); };
    if (fmt === "hls" && CAN.hlsjs) {
      var h = cur = new Hls({ enableWorker: false, manifestLoadingMaxRetry: 0, levelLoadingMaxRetry: 0, fragLoadingMaxRetry: 1 });
      h.on(Hls.Events.MANIFEST_PARSED, function (e, d) {
        var l = d.levels && d.levels[0]; if (l) info.codecs = [l.videoCodec, l.audioCodec].filter(Boolean).join(", ");
      });
      h.on(Hls.Events.BUFFER_CODECS, function (e, d) {
        if (info.codecs) return; // tracks: video / audio, or audiovideo for one muxed stream
        info.codecs = Object.keys(d).map(function (k) { return d[k] && (d[k].codec || d[k].levelCodec); }).filter(Boolean).join(", ");
      });
      h.on(Hls.Events.ERROR, function (e, d) {
        if (!d.fatal) return;
        var st = d.response && d.response.code;
        if (d.type === Hls.ErrorTypes.NETWORK_ERROR) fail(st ? "status" : "cors", st);
        else if (/codec|Incompatible/i.test(d.details || "")) fail("format"); else fail("decode");
      });
      h.loadSource(url); h.attachMedia(V);
    } else if ((fmt === "hls" && CAN.nativeHls) || fmt === "native") {
      V.src = url;
    } else if (fmt === "ts" && CAN.mpegts) {
      var p = cur = mpegts.createPlayer({ type: "mpegts", isLive: true, url: url }, { enableWorker: false, lazyLoad: false, liveBufferLatencyChasing: false });
      p.on(mpegts.Events.MEDIA_INFO, function (mi) { info.codecs = [mi.videoCodec, mi.audioCodec].filter(Boolean).join(", "); info.hasAudio = mi.hasAudio; });
      p.on(mpegts.Events.ERROR, function (type, detail, ei) {
        var st = ei && ei.code;
        if (type === mpegts.ErrorTypes.NETWORK_ERROR) fail(st > 0 ? "status" : "cors", st > 0 ? st : 0);
        else fail(/Codec|Unsupported/i.test(String(detail) + JSON.stringify(ei || {})) ? "format" : "decode");
      });
      p.attachMediaElement(V); p.load();
    } else if (fmt === "file") {
      V.src = url;
    } else return end({ ok: false, why: "nolib" });
    var pp = V.play(); if (pp && pp.catch) pp.catch(function () {});
  });
}
// true if the address answers at all (opaque answer, no CORS needed); false: closed port, bad certificate, no server
function reach(url) {
  var c = window.AbortController ? new AbortController() : null;
  var t = setTimeout(function () { if (c) c.abort(); }, 6000);
  return fetch(url, { method: "HEAD", mode: "no-cors", cache: "no-store", signal: c && c.signal })
    .then(function () { return true; }, function () { return false; }).then(function (r) { clearTimeout(t); return r; });
}
function audioState(info) {
  var c = (info.codecs || "").toLowerCase();
  if (/ac-3|ec-3|ac3/.test(c) && !CAN.ac3 && !CAN.eac3) return "none-ac3";
  if (typeof V.webkitAudioDecodedByteCount === "number") return V.webkitAudioDecodedByteCount > 0 ? "yes" : (info.hasAudio === false ? "nostream" : "none");
  if (typeof V.mozHasAudio === "boolean") return V.mozHasAudio ? "yes" : "none";
  if (V.audioTracks && V.audioTracks.length) return "yes";
  return "unknown";
}
function whyText(r) {
  return {
    mixed: "المتصفح يمنع بث http داخل صفحة https",
    cors: "السيرفر يرد لكنه لا يسمح للمتصفح بقراءة البث من موقع آخر (CORS)",
    unreach: "لا يوجد رد على هذا العنوان (المنفذ مغلق أو شهادة https غير صالحة)",
    status: "السيرفر رد بخطأ " + (r.status || "") + (r.status == 509 || r.status == 429 ? " (حد الاتصالات ممتلئ؟)" : r.status == 403 ? " (مرفوض)" : r.status == 404 ? " (غير موجود)" : ""),
    format: "الصيغة أو الترميز غير مدعوم في هذا المتصفح", decode: "فشل فك الفيديو", network: "خطأ شبكة أثناء التحميل",
    timeout: "لم يبدأ التشغيل خلال 15 ث", nolib: "لا يوجد مشغّل لهذه الصيغة هنا",
  }[r.why] || r.why;
}
function okText(r) {
  var a = { yes: "الصوت يعمل", "none-ac3": "بدون صوت: الصوت AC3 غير مدعوم هنا", none: "لم يُسمع صوت (قد يكون الترميز غير مدعوم)", nostream: "البث بلا صوت أصلاً", unknown: "حالة الصوت غير معروفة في هذا المتصفح" }[r.audio];
  return [r.w ? r.w + "×" + r.h : "", r.codecs, a].filter(Boolean).join(" · ");
}
var FMT_NAME = { hls: "HLS ‏(m3u8)", ts: "MPEG-TS ‏(.ts)", native: "HLS بمشغّل المتصفح", file: "ملف" };

// Live channel: every https base with m3u8 and .ts until one base works; returns the working {base, fmt} or null
async function testLive(id, name) {
  var best = null;
  for (var i = 0; i < S.bases.length && !best; i++) {
    // the browser's own HLS player needs no CORS from the server (Safari, newer Chrome)
    var b = S.bases[i], fmts = ["hls", "ts"].concat(CAN.nativeHls && CAN.hlsjs ? ["native"] : []);
    for (var j = 0; j < fmts.length; j++) {
      var key = "p" + (KN++);
      row(key, "run", "قناة «" + name + "» · " + FMT_NAME[fmts[j]] + " · " + portOf(b), "جاري التشغيل…");
      var url = b + "/live/" + encodeURIComponent(S.user) + "/" + encodeURIComponent(S.pass) + "/" + id + (fmts[j] === "ts" ? ".ts" : ".m3u8");
      var r = await tryPlay(url, fmts[j]);
      if (r.ok) { if (!best) best = { base: b, fmt: fmts[j], r: r }; row(key, r.audio === "yes" || r.audio === "unknown" ? "ok" : "warn", "قناة «" + name + "» · " + FMT_NAME[fmts[j]] + " · " + portOf(b) + ": تعمل", okText(r)); }
      else row(key, r.why === "mixed" ? "warn" : "err", "قناة «" + name + "» · " + FMT_NAME[fmts[j]] + " · " + portOf(b) + ": لا تعمل", whyText(r));
      if (r.why === "mixed") break; // the other format is blocked the same way
    }
  }
  return best;
}
async function testVod(item) {
  var ext = item.container_extension || "mp4", name = item.name || "فيلم", found = null;
  for (var i = 0; i < S.bases.length && !found; i++) {
    var b = S.bases[i], key = "p" + (KN++);
    row(key, "run", "فيلم «" + name + "» ‏(." + ext + ") · " + portOf(b), "جاري التشغيل…");
    var r = await tryPlay(b + "/movie/" + encodeURIComponent(S.user) + "/" + encodeURIComponent(S.pass) + "/" + item.stream_id + "." + ext, "file");
    if (r.ok) { found = { base: b, r: r }; row(key, r.audio === "yes" || r.audio === "unknown" ? "ok" : "warn", "فيلم «" + name + "» ‏(." + ext + ") · " + portOf(b) + ": يعمل", okText(r)); }
    else row(key, r.why === "mixed" ? "warn" : "err", "فيلم «" + name + "» ‏(." + ext + ") · " + portOf(b) + ": لا يعمل",
      whyText(r) + (r.why === "format" && /mkv|avi/i.test(ext) ? " (ملفات ." + ext + " لا تعمل في معظم المتصفحات)" : ""));
  }
  return found;
}
async function testM3uEntry(e) {
  var urls = [e.url];
  if (PAGE_HTTPS && e.url.indexOf("http:") === 0) urls.unshift("https:" + e.url.slice(5));
  var fmt = /\.m3u8(\?|$)/i.test(e.url) ? ["hls"].concat(CAN.nativeHls && CAN.hlsjs ? ["native"] : []) : /\.(mp4|mkv|webm|avi)(\?|$)/i.test(e.url) ? ["file"] : ["ts", "hls"];
  for (var i = 0; i < urls.length; i++) for (var j = 0; j < fmt.length; j++) {
    var key = "p" + (KN++), lbl = "«" + e.name + "» · " + FMT_NAME[fmt[j]] + " · " + portOf(urls[i]);
    row(key, "run", lbl, "جاري التشغيل…");
    var r = await tryPlay(urls[i], fmt[j]);
    if (r.ok) { row(key, r.audio === "yes" || r.audio === "unknown" ? "ok" : "warn", lbl + ": تعمل", okText(r)); return { base: urls[i], fmt: fmt[j], r: r }; }
    row(key, r.why === "mixed" ? "warn" : "err", lbl + ": لا تعمل", whyText(r));
    if (r.why === "mixed") break;
  }
  return null;
}

// ------------------------------------------------------------------ summary
function summary(live, vod) {
  $("sumCard").hidden = false;
  var v = $("verdict"), s = $("sumText"), lines = [];
  var httpOnly = !S.bases.some(function (b) { return b.indexOf("https:") === 0 && RES.some(function (r) { return r.st === "ok" && r.t.indexOf(portOf(b)) >= 0; }); });
  var silent = (live && live.r.audio && live.r.audio.indexOf("none") === 0) || (vod && vod.r.audio && vod.r.audio.indexOf("none") === 0);
  if (live && (vod || S.kind === "m3u" || S.noVod)) { v.className = silent ? "warn" : "ok"; v.textContent = silent ? "يعمل في هذا المتصفح، لكن بدون صوت في بعض المحتوى" : "اشتراكك يعمل في هذا المتصفح"; }
  else if (live || vod) { v.className = "warn"; v.textContent = live ? "البث المباشر يعمل، الأفلام لا" : "الأفلام تعمل، البث المباشر لا"; }
  else { v.className = "err"; v.textContent = "لم يعمل شيء في هذا المتصفح"; }
  if (live) lines.push("البث المباشر: " + FMT_NAME[live.fmt] + " عبر " + portOf(live.base) + ".");
  if (!live && !vod && PAGE_HTTPS && httpOnly) lines.push("السبب الأرجح: سيرفرك يبث عبر http فقط، والمتصفح لا يسمح بذلك من صفحة آمنة.");
  $("mixHelp").hidden = !S.sawMixed;
  if (silent) lines.push("الصوت AC3 غير مدعوم هنا؛ جرّب Safari أو Edge.");
  lines.push("القوائم: " + (S.api === "direct" ? "يقرؤها المتصفح مباشرة" : "عبر خادم FA IPTV") + ".");
  s.textContent = lines.join(" ");
}
function report() {
  var t = ["FA IPTV · فحص المتصفح · " + new Date().toISOString().slice(0, 16).replace("T", " "), "الصفحة: " + location.protocol.replace(":", "") + " · " + navigator.userAgent, $("verdict").textContent, ""];
  RES.forEach(function (r) { t.push(({ ok: "✓", err: "✗", warn: "!", run: "…" }[r.st] || "·") + " " + r.t + (r.d ? " · " + r.d : "")); });
  // never the address, user or password (names of channels stay: they help to see what was tried)
  var out = t.join("\n");
  [S.host, S.user, S.pass].forEach(function (x) { if (x && x.length > 2) out = out.split(x).join("***"); });
  return out;
}

// ------------------------------------------------------------------ pickers
function fill(sel, items, val, txt) {
  sel.textContent = "";
  items.forEach(function (it) { var o = document.createElement("option"); o.value = it[val]; o.textContent = it[txt]; sel.appendChild(o); });
}
async function loadCh(catId) {
  var list = await api("action=get_live_streams&category_id=" + encodeURIComponent(catId));
  S.liveList = (Array.isArray(list) ? list : []).slice(0, 300);
  fill($("ch"), S.liveList, "stream_id", "name");
  return S.liveList;
}
async function loadVod(catId) {
  var list = await api("action=get_vod_streams&category_id=" + encodeURIComponent(catId));
  S.vodList = (Array.isArray(list) ? list : []).slice(0, 300);
  fill($("vod"), S.vodList, "stream_id", "name");
  return S.vodList;
}
function parseM3u(t) {
  var out = [], name = "";
  t.split(/\r?\n/).forEach(function (l) {
    l = l.trim();
    if (l.indexOf("#EXTINF") === 0) { var i = l.lastIndexOf(","); name = i >= 0 ? l.slice(i + 1).trim() : ""; }
    else if (l && l[0] !== "#") { out.push({ name: name || ("#" + (out.length + 1)), url: l, id: String(out.length) }); name = ""; }
  });
  return out;
}

// ------------------------------------------------------------------ run
var busy = false;
function lock(b) { busy = b; ["go", "tryCh", "tryVod"].forEach(function (id) { $(id).disabled = b; }); }
async function run() {
  if (busy) return;
  var bad = parseInput(); if (bad) { alertRow(bad); return; }
  lock(true); RES = []; S.api = ""; S.sawMixed = false; S.info = null; S.noVod = false; $("sumCard").hidden = true; $("pickCard").hidden = true;
  browserRows();
  var live = null, vod = null;
  try {
    if (S.kind === "m3u") {
      row("api", "run", "قراءة القائمة…");
      var list = parseM3u(await getText(S.m3uUrl));
      if (!list.length) throw new Error("القائمة فارغة أو ليست M3U");
      row("api", "ok", "القائمة: " + list.length + " عنصر", S.api === "direct" ? "يقرؤها المتصفح مباشرة" : "عبر خادم FA IPTV (المتصفح لا يستطيع قراءتها مباشرة)");
      S.m3u = list; S.bases = [];
      $("cat").parentNode.hidden = true; $("vodPick").hidden = true;
      fill($("ch"), list.slice(0, 500), "id", "name"); $("pickCard").hidden = false;
      live = await testM3uEntry(list[0]);
    } else {
      row("api", "run", "الدخول إلى السيرفر…");
      var info = S.info = await api("");
      var ui = info && info.user_info;
      if (!ui || String(ui.auth) !== "1") throw new Error("اسم المستخدم أو كلمة المرور غير صحيحة");
      var exp = Number(ui.exp_date) ? new Date(Number(ui.exp_date) * 1000).toISOString().slice(0, 10) : "بلا انتهاء";
      row("api", ui.status === "Active" ? "ok" : "warn", "الاشتراك: " + (ui.status || "?") + " · ينتهي " + exp,
        "الاتصالات " + (ui.active_cons || 0) + " من " + (ui.max_connections || "?") + " · القوائم " + (S.api === "direct" ? "يقرؤها المتصفح مباشرة" : "عبر خادم FA IPTV (المتصفح لا يستطيع قراءتها مباشرة)"));
      var si = info.server_info || {};
      S.bases = streamBases();
      row("https", si.https_port && String(si.https_port) !== "0" ? "ok" : "warn", "https عند السيرفر: " + (si.https_port && String(si.https_port) !== "0" ? "منفذ " + si.https_port : "لم يعلن عن منفذ https"),
        "سنجرّب: " + S.bases.map(portOf).join(" ، "));
      var cats = await api("action=get_live_categories");
      if (Array.isArray(cats) && cats.length) {
        fill($("cat"), cats, "category_id", "category_name");
        var chs = [], ci = 0;
        while (!chs.length && ci < Math.min(cats.length, 5)) { $("cat").value = cats[ci].category_id; chs = await loadCh(cats[ci].category_id); ci++; }
        // providers often put fake "channels" with account info or separators first
        var real = chs.filter(function (c) { return !/account|info|expir|^[\s#=*_.~-]+|[#=*]{3,}/i.test(c.name || ""); })[0] || chs[0];
        if (real) { $("ch").value = String(real.stream_id); live = await testLive(real.stream_id, real.name || "قناة"); }
      } else row("live", "warn", "لا توجد قنوات مباشرة في الاشتراك");
      var vc = await api("action=get_vod_categories").catch(function () { return []; });
      if (Array.isArray(vc) && vc.length) {
        fill($("vcat"), vc, "category_id", "category_name");
        var vs = [], vi = 0;
        while (!vs.length && vi < Math.min(vc.length, 5)) { $("vcat").value = vc[vi].category_id; vs = await loadVod(vc[vi].category_id); vi++; }
        if (vs.length) vod = await testVod(vs[0]); else S.noVod = true;
      } else S.noVod = true;
      $("cat").parentNode.hidden = false; $("vodPick").hidden = S.noVod; $("pickCard").hidden = false;
    }
    summary(live, vod);
  } catch (e) {
    row("api", "err", e.message || String(e), e.code === "connect" || e.code === "timeout" ? "قد يكون السيرفر يحظر عناوين الخوادم السحابية، أو العنوان خطأ." : "");
    summary(null, null);
  } finally { stop(); V.style.display = "none"; lock(false); }
}
function alertRow(t) { RES = []; row("in", "err", t); }

$("go").onclick = run;
$("url").addEventListener("change", function () { var b = $("url").value; $("xcFields").hidden = /\.m3u8?(\?|$)/i.test(b) && !/username=/.test(b); });
$("cat").onchange = function () { if (!busy) loadCh($("cat").value).catch(function () {}); };
$("vcat").onchange = function () { if (!busy) loadVod($("vcat").value).catch(function () {}); };
$("tryCh").onclick = async function () {
  if (busy) return; lock(true);
  try {
    var r;
    if (S.kind === "m3u") r = await testM3uEntry(S.m3u[Number($("ch").value)]);
    else { var o = $("ch").selectedOptions[0]; if (o) r = await testLive(o.value, o.textContent); }
  } finally { V.style.display = "none"; lock(false); }
};
$("tryVod").onclick = async function () {
  if (busy) return; lock(true);
  try { var it = (S.vodList || []).filter(function (x) { return String(x.stream_id) === $("vod").value; })[0]; if (it) await testVod(it); }
  finally { V.style.display = "none"; lock(false); }
};
$("copy").onclick = function () {
  var t = report();
  (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { $("copy").textContent = "نُسخت ✓"; }, function () {
    var a = document.createElement("textarea"); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand("copy"); } catch (e) {} a.remove(); $("copy").textContent = "نُسخت ✓";
  });
};
window.__probe = { S: S, res: function () { return RES; }, report: report, CAN: CAN };
</script></body></html>`;
