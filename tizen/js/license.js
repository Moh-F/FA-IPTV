/*
 * Per-device app licence (same rules as the Android app's core/License.kt; server: dashboard/src/license.js).
 * The TV is known by SHA-256 of its product DUID (stays the same after a reinstall and a factory reset), so the
 * 7-day trial cannot be restarted and a paid licence comes back by itself. FA-XXXX-XXXX = first 8 of that hash.
 * The server answers with a token signed by Ed25519; it is checked here with the public key below (js/nacl.js),
 * so changing the stored answer or copying it to another TV does not work. Works without internet until `off`.
 * No public key yet, or the system switched off on the server = everything allowed, nothing is ever locked.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U, t = FA.t;
  var C = FA.Crypto;

  // Ed25519 public key of the server (raw 32 bytes, base64). Empty = licences are not checked at all.
  var PUB = 'tI3uiWfU/MqiTdZJCLffUUmJvF8dQ8LU6Ws7NTulU/o=';
  // tests in a desktop browser (tizen/test/e2e.js) bring their own key; never on a TV
  if (!g.tizen && g.FA_LIC_TEST_PUB) PUB = g.FA_LIC_TEST_PUB;
  var APP = 'fa-iptv';
  var SALT = 'fa-iptv-lic-v1:';
  var LS_KEY = 'fa.lic';
  var DAY = 86400000;
  var NO_TOKEN_DAYS = 3;     // a TV that never reached the server works this long, then it must check once

  var L = FA.Lic = { st: 'unknown', p: null, fp: '', pub: '' };

  function hex(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += ('0' + bytes[i].toString(16)).slice(-2); return s; }
  function b64u(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return C.fromBase64(s); }
  function load() { try { return JSON.parse(g.localStorage.getItem(LS_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save(o) { try { g.localStorage.setItem(LS_KEY, JSON.stringify(o)); } catch (e) { /* full */ } }

  /** FA-XXXX-XXXX from the fingerprint hash (same rule as the server and the Android app) */
  L.pubId = function (fp) { return 'FA-' + fp.slice(0, 4).toUpperCase() + '-' + fp.slice(4, 8).toUpperCase(); };
  L.hashId = function (id) { return hex(C.sha256(C.utf8(SALT + id))); };

  /** The TV's hardware id: product DUID on Tizen; in a browser (tests, preview) a random id kept in storage. */
  function sourceId() {
    try { if (g.webapis && g.webapis.productinfo) { var d = g.webapis.productinfo.getDuid(); if (d) return 'duid:' + d; } } catch (e) { /* no privilege */ }
    var o = load();
    if (!o.rnd) { o.rnd = hex(C.random(16)); save(o); }
    return 'rnd:' + o.rnd;
  }
  L.fingerprint = function () {
    if (!L.fp) { L.fp = L.hashId(sourceId()); L.pub = L.pubId(L.fp); }
    return L.fp;
  };

  /** Checks a server token: signature, this TV. Returns the payload or null. */
  L.verify = function (token, fp, pubKey) {
    pubKey = pubKey === undefined ? PUB : pubKey;
    if (!token || !pubKey || !g.nacl) return null;
    var parts = String(token).split('.');
    if (parts.length !== 2) return null;
    try {
      var msg = new Uint8Array(b64u(parts[0])), sig = new Uint8Array(b64u(parts[1])), key = new Uint8Array(C.fromBase64(pubKey));
      if (sig.length !== 64 || key.length !== 32 || !g.nacl.sign.detached.verify(msg, sig, key)) return null;
      var p = JSON.parse(C.fromUtf8(msg));
      if (!p || p.app !== APP || p.fp !== fp) return null;
      return p;
    } catch (e) { return null; }
  };

  /**
   * What the app may do, from a verified payload (or none) and the times it knows. The clock is never trusted
   * before the last server time it saw, so turning the TV's date back does not stretch a licence.
   * Returns { st, canPlay, days (left), warn }.
   */
  L.decide = function (p, now, seen, first) {
    now = Math.max(now, seen || 0, p ? p.iat : 0);
    if (!p) {
      var ok = !first || now - first < NO_TOKEN_DAYS * DAY;
      return { st: ok ? 'unknown' : 'needcheck', canPlay: ok, days: 0, warn: !ok };
    }
    if (p.st === 'off') return { st: 'off', canPlay: true, days: 0, warn: false };
    if (now > p.off) return { st: 'needcheck', canPlay: false, days: 0, warn: true };
    if (p.st === 'blocked') return { st: 'blocked', canPlay: false, days: 0, warn: true };
    var left = Math.ceil((p.exp - now) / DAY);
    if (p.st === 'trial' || p.st === 'active') {
      if (now < p.exp) return { st: p.st, canPlay: true, days: left, warn: left <= (p.st === 'trial' ? 3 : 14) };
      if (p.st === 'active' && now < p.exp + (p.grace || 0)) return { st: 'grace', canPlay: true, days: Math.ceil((p.exp + p.grace - now) / DAY), warn: true };
      return { st: 'expired', canPlay: false, days: 0, warn: true };
    }
    if (p.st === 'grace' && now < p.exp + (p.grace || 0)) return { st: 'grace', canPlay: true, days: Math.ceil((p.exp + p.grace - now) / DAY), warn: true };
    return { st: 'expired', canPlay: false, days: 0, warn: true };
  };

  function refresh() {
    var o = load();
    L.p = L.verify(o.tok, L.fingerprint());
    // a stored answer that does not verify (changed by hand, another TV's) counts as "must check now"
    var d = !L.p && o.tok ? { st: 'needcheck', canPlay: false, days: 0, warn: true } : L.decide(L.p, U.now(), o.seen || 0, o.first || 0);
    L.st = d.st; L.days = d.days; L.warn = d.warn; L.allowed = d.canPlay;
    return d;
  }

  L.enabled = function () { return !!PUB; };
  /** Playback allowed? Used by FA.Player.play before any stream opens. */
  L.canPlay = function () { if (!PUB) return true; refresh(); return L.allowed; };

  function base() { return String(FA.DASH_URL || '').replace(/\/+$/, ''); }
  function model(cb) {
    try { g.tizen.systeminfo.getPropertyValue('BUILD', function (b) { cb(((b.manufacturer || '') + ' ' + (b.model || '')).substring(0, 60)); }, function () { cb('Samsung TV'); }); }
    catch (e) { cb('Browser'); }
  }
  function post(path, extra) {
    var fp = L.fingerprint();
    return new Promise(function (resolve, reject) {
      model(function (m) {
        var body = U.extend({ app: APP, fp: fp, platform: 'tizen', model: m, ver: FA.VERSION }, extra || {});
        FA.Net.request(base() + path, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' }, timeout: 20000 })
          .then(function (text) { resolve(JSON.parse(text || '{}')); }, function (e) {
            var o = null; try { o = JSON.parse(e.body || 'null'); } catch (x) { /* not JSON */ }
            reject({ status: e.status || 0, error: (o && o.error) || 'net', limit: o && o.limit });
          });
      });
    });
  }
  /** Keeps a verified answer; returns the new state. */
  function take(res) {
    var p = L.verify(res && res.token, L.fingerprint());
    if (!p) throw { status: 0, error: 'sign' };
    var o = load();
    o.tok = res.token; o.seen = Math.max(o.seen || 0, p.iat); o.at = U.now(); o.every = (res.refreshHours || 24) * 3600000;
    save(o);
    var d = refresh();
    if (FA.Lic.onChange) FA.Lic.onChange(d);
    return d;
  }

  L.check = function () { if (!PUB || !FA.DASH_URL) return Promise.resolve(refresh()); return post('/v1/lic/check').then(take); };
  L.redeem = function (code) { return post('/v1/lic/redeem', { code: code }).then(take); };
  L.transfer = function (key) { return post('/v1/lic/transfer', { key: key }).then(take); };
  /** The buy page for this TV (dashboard /buy, pay.js); with the licence key it also offers "manage / cancel subscription". */
  L.buyUrl = function (lang, withKey) {
    var key = withKey && L.p && L.p.key && L.st !== 'off' ? '#k=' + L.p.key : '';
    return base() + '/buy?app=' + APP + '&fp=' + L.fingerprint() + '&l=' + (/^(ar|en|de)$/.test(lang || '') ? lang : 'en') + key;
  };
  L.request = function (kind, msg) { return post('/v1/lic/request', { kind: kind || 'trial', msg: msg || '' }); };

  /** At start and then every few hours (default once a day, the server can change it). */
  L.start = function () {
    var o = load();
    if (!o.first) { o.first = U.now(); save(o); }
    L.fingerprint();
    refresh();
    if (!PUB) return;
    function due() { var x = load(); return !x.at || U.now() - x.at > (x.every || DAY) || L.st === 'needcheck' || L.st === 'unknown'; }
    function run() { if (due()) L.check().then(null, function (e) { FA.Log.w('lic', 'check', e && e.error); }); }
    setTimeout(run, 4000);
    setInterval(run, 3600000);
  };

  /** Text of the state for the settings row and the dialog. */
  L.label = function () {
    refresh();
    var p = L.p;
    if (!PUB || L.st === 'off') return t('lic_st_free');
    if (L.st === 'unknown' || L.st === 'needcheck') return t('lic_st_needcheck');
    if (L.st === 'trial') return t('lic_st_trial', L.days);
    if (L.st === 'active') return t('lic_st_active', U.fmtDate ? U.fmtDate(p.exp) : new Date(p.exp).toLocaleDateString());
    if (L.st === 'grace') return t('lic_st_grace', L.days);
    if (L.st === 'blocked') return t('lic_st_blocked');
    return t('lic_st_expired');
  };
})(typeof window !== 'undefined' ? window : global);
