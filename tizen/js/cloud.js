/*
 * Cloud sync and phone set-up through the app's own server (Cloudflare Worker, FA.DASH_URL), the same as the
 * Android app's core/Cloud.kt. Everything is end-to-end encrypted on the device; the server only stores ciphertext.
 *  - sync code "XXXX-XXXX-XXXX-XXXX" (80 bits): key = PBKDF2 like before, vault id = SHA-256(key | label)
 *  - link code "1234-5678" (8 digits, 15 minutes, read once, guesses throttled by the server): a new device or
 *    "Add to My devices" shows it, the other side types it (digits are the easiest to type with a remote / phone)
 *  - CodeMask: one rule per typed code (characters, length, dashes) shared with Android and the web pages
 *  - phone page: QR with a random relay id and a random key in the #fragment (never sent to the server)
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};

  /** No 0/O and 1/I: nothing to confuse when it is read off a TV screen. */
  var ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

  function C() { return FA.Crypto; }
  function hex(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
  function b64url(bytes) { return C().toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function randomCode(n) {
    var r = C().random(n), s = '';
    for (var i = 0; i < n; i++) s += ALPHA.charAt(r[i] & 31);
    return s;
  }
  function group(s) { return s.match(/.{1,4}/g).join('-'); }
  function clean(s) { return String(s == null ? '' : s).toUpperCase().replace(/[\s\-_.]/g, ''); }
  function isCode(s, n) {
    if (s.length !== n) return false;
    for (var i = 0; i < n; i++) if (ALPHA.indexOf(s.charAt(i)) < 0) return false;
    return true;
  }

  /**
   * Typed codes: which characters, how many, dashes every 4. The field shows the whole shape at once ("1234-____")
   * and only takes what fits. Same rules in Android's core/CodeMask.kt and the pages /m and /p of the dashboard.
   */
  var CROCK = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  var CodeMask = FA.CodeMask = {
    link: { chars: '0123456789', len: 8, group: 4, digits: true },   // temporary code (link a device, add to My devices)
    sync: { chars: ALPHA, len: 16, group: 4 },                         // sync code
    voucher: { chars: CROCK, len: 12, group: 4, crock: true },        // licence activation code
    lickey: { chars: CROCK, len: 16, group: 4, crock: true },         // licence key (move to another device)
    pin: { chars: '0123456789', len: 8, group: 0, digits: true }
  };
  /** Only the allowed characters, upper case; in licence codes I/L → 1, O → 0, U → V (Crockford, like the server). */
  CodeMask.clean = function (m, s) {
    s = String(s == null ? '' : s).toUpperCase();
    if (m.crock) s = s.replace(/[IL]/g, '1').replace(/O/g, '0').replace(/U/g, 'V');
    var o = '';
    for (var i = 0; i < s.length && o.length < m.len; i++) if (m.chars.indexOf(s.charAt(i)) >= 0) o += s.charAt(i);
    return o;
  };
  CodeMask.group = function (m, raw) { return m.group && raw ? raw.match(new RegExp('.{1,' + m.group + '}', 'g')).join('-') : raw; };
  CodeMask.format = function (m, s) { return CodeMask.group(m, CodeMask.clean(m, s)); };
  /** The whole shape, e.g. "____-____". */
  CodeMask.template = function (m) { return CodeMask.group(m, new Array(m.len + 1).join('_')); };
  /** The part of the shape still to type after the formatted text: "1234" → "-____". */
  CodeMask.rest = function (m, formatted) { return CodeMask.template(m).slice(formatted.length); };
  /** Caret in the formatted text after the first n characters. */
  CodeMask.caret = function (m, n) { return m.group && n > 0 ? n + Math.floor((n - 1) / m.group) : n; };
  CodeMask.done = function (m, s) { return CodeMask.clean(m, s).length === m.len; };

  var Cloud = {};
  Cloud.ALPHA = ALPHA;
  Cloud.hex = hex;
  Cloud.b64url = b64url;
  Cloud.base = function () { return String(FA.DASH_URL || '').replace(/\/+$/, ''); };
  Cloud.available = function () { return /^https:\/\//.test(Cloud.base()); };

  /** New sync code: 16 characters = 80 random bits. */
  Cloud.newCode = function () { return group(randomCode(16)); };
  /** Typed sync code in its one written form; anything else is an own pass phrase (older versions) and stays as typed. */
  Cloud.normCode = function (s) {
    var c = clean(s);
    return isCode(c, 16) ? group(c) : String(s == null ? '' : s).replace(/^\s+|\s+$/g, '');
  };
  Cloud.isSyncCode = function (s) { return isCode(clean(s), 16); };

  /**
   * Public number of this installation, shaped like a MAC address ("FA-3B9C-2D7E"), the same as Android's
   * Cloud.deviceLabel: shown in the settings and in "My devices"; the base for a per-device licence later. Opens nothing.
   */
  Cloud.deviceLabel = function (id) {
    var c = String(id || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);
    return 'FA-' + (c.match(/.{1,4}/g) || []).join('-');
  };
  /**
   * The device number people see: from the licence fingerprint (js/license.js, hash of the TV's DUID), so it is the
   * same after a reinstall or a factory reset and equals the number in the licence panel. Falls back to deviceId.
   */
  Cloud.publicId = function () {
    var fp = FA.Lic && FA.Lic.fingerprint ? FA.Lic.fingerprint() : '';
    return Cloud.deviceLabel(fp || Cloud.deviceId());
  };
  /** This TV's own id, made once (8 hex characters like Android's deviceId). */
  Cloud.deviceId = function () {
    var S = FA.Store;
    if (!S.s.deviceId) S.update({ deviceId: hex(C().random(4)) });
    return S.s.deviceId;
  };

  /** Where the encrypted document of this sync code lives (does not reveal the code). */
  Cloud.vaultId = function (pass) { return hex(C().sha256(C().key(pass).concat(C().utf8('|fa-iptv-vault-v1')))); };

  // ---------------------------------------------------------------- link a new device
  /** 8 random digits (no modulo bias: bytes 250..255 are drawn again). */
  Cloud.newLinkCode = function () {
    var s = '';
    while (s.length < 8) { var r = C().random(16); for (var i = 0; i < r.length && s.length < 8; i++) if ((r[i] & 255) < 250) s += String((r[i] & 255) % 10); }
    return group(s);
  };
  /** 8 digits, or 8 characters of a code shown by an older version (letters). */
  Cloud.normLink = function (s) { var c = clean(s); return /^[0-9]{8}$/.test(c) || isCode(c, 8) ? group(c) : ''; };
  Cloud.linkIds = function (code) {
    var c = clean(code);
    return { id: hex(C().sha256(C().utf8('fa-link-v1:' + c))), key: C().sha256(C().utf8('fa-link-key-v1:' + c)) };
  };

  // ---------------------------------------------------------------- encrypted messages
  Cloud.seal = function (obj, key) { return C().toBase64(C().encryptBytes(C().utf8(JSON.stringify(obj)), key)); };
  Cloud.open = function (b64, key) { return JSON.parse(C().fromUtf8(C().decryptBytes(C().fromBase64(b64), key))); };

  // ---------------------------------------------------------------- server
  function call(method, path, body) {
    return FA.Net.request(Cloud.base() + path + (method === 'GET' ? (path.indexOf('?') >= 0 ? '&' : '?') + '_=' + Date.now() : ''), {
      method: method, timeout: 25000, body: body ? JSON.stringify(body) : null,
      headers: body ? { 'Content-Type': 'application/json' } : {}
    }).then(function (t) { return t ? JSON.parse(t) : null; });
  }
  function bodyOf(e) { try { return e && e.body ? JSON.parse(e.body) : null; } catch (x) { return null; } }

  /** {rev, at, data} or null when there is nothing yet. */
  Cloud.vaultGet = function (id) {
    return call('GET', '/v1/vault/' + id).then(null, function (e) { if (e && e.code === 404) return null; throw e; });
  };
  /** Resolves {rev, at}; rejects with e.code 409 and e.current = {rev, data} when another device was faster. */
  Cloud.vaultPut = function (id, rev, data) {
    return call('PUT', '/v1/vault/' + id, { rev: rev, data: data }).then(null, function (e) {
      if (e && e.code === 409) e.current = bodyOf(e);
      throw e;
    });
  };
  Cloud.days = function (id) { return call('GET', '/v1/vault/' + id + '/days').then(function (a) { return a instanceof Array ? a : []; }); };
  Cloud.day = function (id, day) { return call('GET', '/v1/vault/' + id + '/day/' + day); };

  Cloud.relayPut = function (id, data) { return call('PUT', '/v1/relay/' + id, { data: data }); };
  /** The waiting message (read once), or null. */
  Cloud.relayGet = function (id) { return call('GET', '/v1/relay/' + id).then(function (o) { return o && o.data ? o.data : null; }); };

  /** Phone page session: QR link + where the answer arrives. */
  Cloud.phoneSession = function (lang) {
    var id = hex(C().random(16)), key = C().random(32);
    return { id: id, key: key, url: Cloud.base() + '/p#' + id + '.' + b64url(key) + '.' + (lang || 'en') };
  };

  /**
   * Polls a relay id until a message arrives (fn(obj)), the time is up (onTimeout) or stop() is called.
   * Network errors are retried quietly.
   */
  Cloud.wait = function (id, key, fn, opts) {
    opts = opts || {};
    var stopped = false, timer = null, until = Date.now() + (opts.ms || 15 * 60000);
    function tick() {
      if (stopped) return;
      if (Date.now() > until) { stopped = true; if (opts.onTimeout) opts.onTimeout(); return; }
      Cloud.relayGet(id).then(function (data) {
        if (stopped) return;
        if (data) {
          var obj = null;
          try { obj = Cloud.open(data, key); } catch (e) { FA.Log.w('cloud', 'unreadable message'); }
          if (obj) { stopped = true; fn(obj); return; }
        }
        timer = setTimeout(tick, opts.every || 2500);
      }, function () { if (!stopped) timer = setTimeout(tick, 5000); });
    }
    timer = setTimeout(tick, 600);
    return { stop: function () { stopped = true; if (timer) clearTimeout(timer); } };
  };

  /** QR code as a canvas (black on white with a quiet zone), px = size on screen. */
  Cloud.qr = function (text, px) {
    var q = g.qrcode(0, 'M');
    q.addData(text);
    q.make();
    var n = q.getModuleCount(), quiet = 2, cell = Math.max(2, Math.floor(px / (n + quiet * 2)));
    var size = cell * (n + quiet * 2);
    var cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    cv.className = 'qr';
    var x = cv.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, size, size);
    x.fillStyle = '#000000';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
    return cv;
  };

  FA.Cloud = Cloud;
})(typeof window !== 'undefined' ? window : global);
