/*
 * Connection check, like the Android app (core/NetCheck.kt): network of the TV (watched all the time, with an
 * immediate notice when it drops), ping to the internet and to every server (with the Xtream login state and the
 * connections in use), speed test to the internet and to a server, and the likely cause when a channel fails.
 * NetCheck.M holds the pure rules, the same as NetMath in Android and tested with the same cases.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U;

  // ---------------------------------------------------------------- pure rules (= NetMath.kt)
  var M = {
    /** samples: answer time in ms per request, null = no answer. Jitter = mean change between answers. */
    stats: function (samples) {
      var ok = samples.filter(function (x) { return x != null; });
      if (!ok.length) return { sent: samples.length, ok: 0, minMs: 0, avgMs: 0, jitterMs: 0, lossPct: samples.length ? 100 : 0 };
      var sum = 0, jit = 0, min = ok[0];
      ok.forEach(function (x, i) { sum += x; if (x < min) min = x; if (i) jit += Math.abs(x - ok[i - 1]); });
      return {
        sent: samples.length, ok: ok.length, minMs: min, avgMs: Math.round(sum / ok.length),
        jitterMs: ok.length < 2 ? 0 : Math.floor(jit / (ok.length - 1)),
        lossPct: Math.floor((samples.length - ok.length) * 100 / samples.length)
      };
    },
    /** ok | slow | bad | down */
    level: function (s) {
      if (!s.ok) return 'down';
      if (s.lossPct >= 50 || s.avgMs >= 800) return 'bad';
      if (s.lossPct > 0 || s.avgMs >= 300 || s.jitterMs >= 150) return 'slow';
      return 'ok';
    },
    mbps: function (bytes, ms) { return ms <= 0 ? 0 : bytes * 8 / ms / 1000; },
    /** Which picture a download speed carries without stutter: 4k | fhd | hd | sd | low */
    verdict: function (mbps) { return mbps >= 25 ? '4k' : mbps >= 10 ? 'fhd' : mbps >= 5 ? 'hd' : mbps >= 2.5 ? 'sd' : 'low'; },
    /** offline | no_internet | server_down | server_login | internet_slow | server_slow | '' (all fine) */
    cause: function (link, internet, server, login) {
      if (!link) return 'offline';
      if (internet === 'down') return 'no_internet';
      if (server === 'down') return 'server_down';
      if (login) return 'server_login';
      if (internet === 'bad' || internet === 'slow') return 'internet_slow';
      if (server === 'bad' || server === 'slow') return 'server_slow';
      return '';
    },
    /** "http://host:port/" of a url (the server of an M3U list), '' for anything else (playlist file). */
    origin: function (url) {
      var m = /^(https?:\/\/[^\/?#]+)/i.exec(U.trim(url || ''));
      return m ? m[1] + '/' : '';
    },
    fmt: function (v) { return v >= 100 ? String(Math.round(v)) : v.toFixed(1); },
    /** Whole calendar months and days from now until exp (UTC; a month after Jan 31 is Feb 28/29), null when over. */
    left: function (now, exp) {
      if (!(exp > now)) return null;
      function plus(m) {
        var d = new Date(now), day = d.getUTCDate();
        d.setUTCDate(1);
        d.setUTCMonth(d.getUTCMonth() + m);
        var last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
        d.setUTCDate(Math.min(day, last));
        return d.getTime();
      }
      var m = 0;
      while (m < 1200 && plus(m + 1) <= exp) m++;
      return [m, Math.floor((exp - plus(m)) / 86400000)];
    }
  };

  var INTERNET = ['https://www.gstatic.com/generate_204', 'https://cp.cloudflare.com/generate_204'];
  // the TV keeps a download in memory: 30 MB at most (enough for a stable figure up to ~100 Mbit/s)
  var SPEED = ['https://speed.cloudflare.com/__down?bytes=30000000', 'https://proof.ovh.net/files/10Mb.dat'];
  var MAX_BYTES = 30000000;

  var N = new U.Emitter();
  N.M = M;
  N.link = { connected: true, type: '', ip: '' };
  N.internet = '';          // level of the last internet check, '' = not checked
  N.internetStats = null;
  N.internetConnectMs = 0;
  N.servers = {};           // account id → { at, level, stats, connectMs, login, apiMs, active, max }
  N.speeds = {};            // 'internet' or account id → { running, mbps, live, error, at }
  N.restoredAt = 0;
  N.checking = false;

  function now() { return g.performance && g.performance.now ? g.performance.now() : U.now(); }

  // ---------------------------------------------------------------- network of the TV
  var TYPES = ['none', 'wifi', 'cellular', 'ethernet'];
  function readLink() {
    var w = g.webapis && g.webapis.network;
    if (w) {
      try {
        var type = w.getActiveConnectionType();
        var gw = true;
        try { gw = w.isConnectedToGateway(); } catch (e) { gw = true; }
        var ip = '';
        try { ip = w.getIp() || ''; } catch (e) { ip = ''; }
        return { connected: type !== 0 && gw !== false, type: TYPES[type] || 'other', ip: ip };
      } catch (e) { /* fall through */ }
    }
    var on = !g.navigator || g.navigator.onLine !== false;
    return { connected: on, type: on ? 'other' : 'none', ip: '' };
  }

  function pollLink() {
    var was = N.link, l = readLink();
    if (l.connected === was.connected && l.type === was.type && l.ip === was.ip) { drawBanner(); return; }
    N.link = l;
    if (was.connected && !l.connected) { N.internet = ''; FA.Log.i('net', 'network lost'); }
    if (!was.connected && l.connected) {
      N.restoredAt = U.now();
      FA.Log.i('net', 'network back: ' + l.type);
      setTimeout(function () { N.quick(); }, 1500);
    }
    N.emit('change');
  }

  // ---------------------------------------------------------------- ping
  /** ms until the answer arrives (any HTTP status: the host answered), null = no answer. */
  function timed(url) {
    return new Promise(function (resolve) {
      var xhr = new XMLHttpRequest(), done = false, t0 = now();
      function end(v) { if (done) return; done = true; try { xhr.abort(); } catch (e) { /* ignore */ } resolve(v); }
      try {
        xhr.open('GET', url + (url.indexOf('?') < 0 ? '?' : '&') + '_=' + U.now(), true);
        xhr.timeout = 6000;
        xhr.onreadystatechange = function () { if (xhr.readyState >= 2) end(xhr.status > 0 ? Math.max(1, Math.round(now() - t0)) : null); };
        xhr.onerror = xhr.ontimeout = function () { end(null); };
        xhr.send();
      } catch (e) { end(null); }
    });
  }

  /** First request = DNS + connection (+ TLS), then n timed requests. Resolves [connectMs, stats]. */
  function ping(url, n) {
    var samples = [], first = null;
    return timed(url).then(function (f) {
      first = f;
      return new Promise(function (resolve) {
        function next() {
          if (samples.length >= n) { resolve([first || 0, M.stats(samples)]); return; }
          // nothing answers at all: do not wait for every timeout
          if (first == null && samples.length >= 1 && samples.every(function (x) { return x == null; })) { samples.push(null); next(); return; }
          timed(url).then(function (ms) { samples.push(ms); setTimeout(next, 150); });
        }
        next();
      });
    });
  }

  N.checkInternet = function (n) {
    var best = null, i = 0;
    function next() {
      if (i >= INTERNET.length) return Promise.resolve();
      return ping(INTERNET[i++], n || 5).then(function (r) {
        if (!best || r[1].ok > best[1].ok) best = r;
        if (r[1].ok === r[1].sent) return null;
        return next();
      });
    }
    return next().then(function () {
      N.internetConnectMs = best[0];
      N.internetStats = best[1];
      N.internet = M.level(best[1]);
      N.emit('change');
    });
  };

  /** Ping of the server's host, and for Xtream the login (state of the subscription, connections in use). */
  N.checkServer = function (a, n) {
    var base = a.type === 'XTREAM' ? String(a.server || '').replace(/\/+$/, '') + '/' : M.origin(a.m3uUrl);
    if (!base || base === '/') { N.servers[a.id] = { at: U.now(), level: 'file', login: '' }; N.emit('change'); return Promise.resolve(N.servers[a.id]); }
    var res = { login: '', apiMs: 0, active: -1, max: 0, status: '', expires: 0, created: 0, trial: false };
    var api = Promise.resolve();
    if (a.type === 'XTREAM') {
      var t0 = now();
      api = FA.Net.get(FA.Xtream.api(a), { timeout: 15000 }).then(function (text) {
        res.apiMs = Math.round(now() - t0);
        var info = null;
        try { info = FA.Xtream.Parse.login(text); } catch (e) { info = null; }
        if (info) { res.status = info.status; res.expires = info.expires; res.created = info.created; res.trial = info.trial; }
        if (!info) res.login = 'format';
        else if (!info.auth) res.login = 'auth';
        else if (info.status && info.status.toLowerCase() !== 'active') res.login = 'status:' + info.status;
        else { res.active = info.activeConnections; res.max = info.maxConnections; }
      }, function (e) {
        if (e && (e.code === 401 || e.code === 403)) res.login = 'auth';
        else if (e && e.code) res.login = 'http ' + e.code;
      });
    }
    return api.then(function () { return ping(base, n || 5); }).then(function (r) {
      var s = { at: U.now(), level: M.level(r[1]), stats: r[1], connectMs: r[0], login: res.login, apiMs: res.apiMs, active: res.active, max: res.max,
        status: res.status, expires: res.expires, created: res.created, trial: res.trial };
      N.servers[a.id] = s;
      if (s.level === 'down' || s.login) FA.Log.w('net', 'server ' + a.name + ': ' + s.level + ' ' + s.login);
      N.emit('change');
      return s;
    });
  };

  /** Full check: internet, then every server at the same time. */
  N.checkAll = function () {
    if (N.checking) return Promise.resolve();
    N.checking = true;
    N.emit('change');
    function end() { N.checking = false; N.emit('change'); }
    return N.checkInternet(5).then(function () {
      return Promise.all(FA.Store.data.accounts.map(function (a) { return N.checkServer(a, 5).then(null, function () { return null; }); }));
    }).then(end, end);
  };

  var quickP = null;
  /** Short check of the internet and the active server; resolves the likely cause of a problem ('' = none). */
  N.quick = function () {
    if (!N.link.connected) return Promise.resolve('offline');
    if (quickP) return quickP;
    var a = FA.Store.active();
    quickP = N.checkInternet(3).then(function () {
      return a && N.internet !== 'down' ? N.checkServer(a, 3).then(null, function () { return null; }) : null;
    }).then(function (sv) {
      quickP = null;
      return M.cause(N.link.connected, N.internet, sv ? sv.level : '', sv ? sv.login : '');
    }, function () { quickP = null; return ''; });
    return quickP;
  };

  N.currentCause = function () {
    var a = FA.Store.active(), sv = a ? N.servers[a.id] : null;
    return M.cause(N.link.connected, N.internet, sv ? sv.level : '', sv ? sv.login : '');
  };

  N.causeText = function (cause) {
    var t = FA.t, a = FA.Store.active(), name = a ? a.name : '', sv = a ? N.servers[a.id] : null;
    switch (cause) {
      case 'offline': return t('net_offline');
      case 'no_internet': return t('net_no_internet');
      case 'internet_slow': return t('net_internet_slow');
      case 'server_down': return t('net_server_down', name);
      case 'server_slow': return t('net_server_slow', name);
      case 'server_login': return t('net_server_login', name, sv ? String(sv.login).replace(/^status:/, '') : '');
    }
    return '';
  };

  // ---------------------------------------------------------------- speed
  /** Downloads url for up to maxMs (or 30 MB) and reports Mbit/s while it runs. */
  function download(url, maxMs, onProgress) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest(), done = false, t0 = 0, loaded = 0, lastUi = 0;
      function finish() {
        if (done) return;
        done = true;
        try { xhr.abort(); } catch (e) { /* ignore */ }
        var ms = Math.max(1, now() - t0);
        if (loaded < 65536) reject(new Error(xhr.status >= 400 ? 'HTTP ' + xhr.status : 'too little data'));
        else resolve(M.mbps(loaded, ms));
      }
      try {
        xhr.open('GET', url, true);
        xhr.responseType = 'arraybuffer';
        xhr.timeout = maxMs + 15000;
        xhr.onreadystatechange = function () {
          if (xhr.readyState === 2) {
            if (xhr.status >= 400) { done = true; try { xhr.abort(); } catch (e) { /* ignore */ } reject(new Error('HTTP ' + xhr.status)); return; }
            t0 = now();
          }
        };
        xhr.onprogress = function (e) {
          if (done) return;
          if (!t0) t0 = now();
          loaded = e.loaded;
          var ms = now() - t0;
          if (ms - lastUi >= 300) { lastUi = ms; onProgress(M.mbps(loaded, ms)); }
          if (ms >= maxMs || loaded >= MAX_BYTES) finish();
        };
        xhr.onload = finish;
        xhr.onerror = function () { if (!done) { done = true; reject(new Error(loaded ? 'cut off' : 'network')); } };
        xhr.ontimeout = function () { if (!done) { if (loaded >= 65536) finish(); else { done = true; reject(new Error('timeout')); } } };
        xhr.send();
      } catch (e) { reject(e); }
    });
  }

  function tryAll(key, list, live) {
    var i = 0, err = null;
    function next() {
      if (i >= list.length) {
        N.speeds[key] = { running: false, error: err ? err.message : '?', at: U.now() };
        N.emit('change');
        return;
      }
      var x = list[i++];
      download(x[0], 10000, function (v) { N.speeds[key] = { running: true, mbps: v, live: x[1] }; N.emit('change'); }).then(function (v) {
        N.speeds[key] = { running: false, mbps: v, live: x[1], at: U.now() };
        FA.Log.i('net', key + ' ' + M.fmt(v) + ' Mbit/s' + (x[1] ? ' (live)' : ''));
        N.emit('change');
      }, function (e) { err = e; next(); });
    }
    N.speeds[key] = { running: true, mbps: 0, live: !!live };
    N.emit('change');
    next();
  }

  N.speedInternet = function () {
    if (N.speeds.internet && N.speeds.internet.running) return;
    tryAll('internet', SPEED.map(function (u) { return [u, false]; }));
  };

  /** A film of the server (a file: full speed), otherwise a live channel (limited by its bitrate). */
  function speedTargets(a) {
    var lib = FA.Repo.lib && FA.Repo.lib.raw && FA.Repo.lib.raw.accountId === a.id ? FA.Repo.lib.raw : null;
    if (!lib) return [];
    var out = [];
    var m = (lib.movies || []).filter(function (x) { return a.type === 'XTREAM' || /^https?:/i.test(x.url || ''); })[0];
    if (m) out.push([FA.Repo.playMovie(a, m).url, false]);
    var byId = {};
    (lib.live || []).forEach(function (c) { byId[c.id] = c; });
    var ch = null;
    Object.keys(FA.Store.data.pdata).some(function (pid) {
      return ((FA.Store.data.pdata[pid].recentLive || {})[a.id] || []).some(function (id) { ch = byId[id] || null; return !!ch; });
    });
    ch = ch || (lib.live || [])[0];
    if (ch) out.push([FA.Repo.liveUrl(a, ch), true]);
    return out;
  }

  /** Returns false when it cannot run now (player open, or the list of that server is not loaded). */
  N.speedServer = function (a) {
    if (N.speeds[a.id] && N.speeds[a.id].running) return true;
    if (FA.Player && FA.Player.req) { FA.UI.toast(FA.t('net_stop_player')); return false; }
    var list = speedTargets(a);
    if (!list.length) { N.speeds[a.id] = { running: false, error: FA.t('net_speed_nothing'), at: U.now() }; N.emit('change'); return false; }
    tryAll(a.id, list, list[0][1]);
    return true;
  };

  // ---------------------------------------------------------------- watching + notice at the top
  var bannerEl = null, backT = null, showBack = false;
  function drawBanner() {
    if (!g.document || !FA.UI || !FA.UI.layersEl || !FA.UI.layersEl()) return;
    var cause = N.currentCause();
    var top = FA.UI.top && FA.UI.top();
    var inPlayer = !!(FA.Player && FA.Player.req);
    var serious = cause === 'offline' || cause === 'no_internet' || (!inPlayer && (cause === 'server_down' || cause === 'server_login'));
    var text = serious ? '⚠  ' + N.causeText(cause) : showBack && !cause ? '✓  ' + FA.t('net_back') : '';
    if (!text || (top && top.isNetCheck && serious)) { if (bannerEl) bannerEl.style.display = 'none'; return; }
    if (!bannerEl) { bannerEl = U.h('div.net-banner'); }
    FA.UI.layersEl().appendChild(bannerEl);
    bannerEl.textContent = text;
    bannerEl.className = 'net-banner ' + (serious ? 'bad' : 'good');
    bannerEl.style.display = 'block';
  }

  N.start = function () {
    N.link = readLink();
    setInterval(pollLink, 4000);
    if (g.addEventListener) { g.addEventListener('online', pollLink); g.addEventListener('offline', pollLink); }
    N.on('change', drawBanner);
    // short check at start and every 5 minutes while nothing plays
    setTimeout(function () { N.quick(); }, 8000);
    setInterval(function () { if (!(FA.Player && FA.Player.req)) N.quick(); }, 5 * 60000);
    if (FA.Store.on) FA.Store.on('settings', function (keys) { if (keys.indexOf('activeAccount') >= 0) setTimeout(function () { N.quick(); }, 2000); });
  };
  N.on('change', function () {
    if (N.restoredAt && U.now() - N.restoredAt < 1000 && !showBack) {
      showBack = true;
      clearTimeout(backT);
      backT = setTimeout(function () { showBack = false; drawBanner(); }, 4000);
    }
  });
  N.redrawBanner = drawBanner;

  // ---------------------------------------------------------------- screen
  FA.Screens = FA.Screens || {};
  FA.Screens.netCheck = function () {
    var S = FA.Screens, t = FA.t, h = U.h, Store = FA.Store;
    var el = h('div.screen.solid.stats.netcheck');
    var page = h('div.stats-page');
    el.appendChild(page);
    page.appendChild(h('div.st-head', h('div.page-title', { text: t('net_title') })));
    function section(title) { page.appendChild(h('div.st-sec', { text: title })); }
    function levelText(l) { return t({ ok: 'net_state_ok', slow: 'net_state_slow', bad: 'net_state_bad', down: 'net_state_down' }[l] || 'net_state_wait'); }
    function pingText(s) { return !s || !s.ok ? '—' : t('net_ping_val', s.avgMs, s.jitterMs, s.lossPct); }
    /** Card that stays the same element (the cursor stays on it); only its content is drawn again. */
    function card(onOk) {
      var c = h('div.st-card.f');
      c._ok = onOk;
      page.appendChild(c);
      return function (title, level, state, lines) {
        U.clear(c);
        c.appendChild(h('div.st-t.nc-t', h('span.nc-dot.' + (level || 'wait')), h('span.nc-name', { text: title, dir: 'auto' }), state ? h('span.nc-state.' + (level || 'wait'), { text: state }) : null));
        lines.forEach(function (l) {
          if (!l) return;
          if (l[1] === '') { c.appendChild(h('div.nc-note', { text: l[0], dir: 'auto' })); return; }
          c.appendChild(h('div.st-line', h('span.k', { text: l[0] }), h('span.v' + (l[2] ? '.' + l[2] : ''), { text: l[1], dir: 'auto' })));
        });
      };
    }
    function speedLines(sp, lines) {
      if (!sp) return;
      if (sp.running) lines.push([t('net_speed'), t('net_speed_running', M.fmt(sp.mbps || 0))]);
      else if (sp.error) lines.push([t('net_speed'), t('net_speed_fail', sp.error), 'bad']);
      else {
        var v = M.verdict(sp.mbps);
        lines.push([t('net_speed'), t('net_speed_val', M.fmt(sp.mbps)) + ' · ' + t('net_speed_v_' + v), v === 'low' ? 'bad' : v === 'sd' ? 'slow' : 'ok']);
        if (sp.live) lines.push([t('net_speed_live'), '']);
      }
    }
    function button(label, onOk) {
      var b = h('div.btn.f', { text: '▶ ' + label });
      b._ok = onOk;
      page.appendChild(h('div', b));
      return b;
    }

    section(t('net_device'));
    var linkCard = card(function () { N.checkAll(); });
    var netCard = card(function () { N.checkAll(); });
    button(t('net_speed_internet'), function () { N.speedInternet(); });
    section(t('net_servers'));
    var srv = Store.data.accounts.map(function (a) {
      var draw = card(function () { N.checkServer(a, 5); });
      var b = null;
      if (M.origin(a.type === 'XTREAM' ? a.server : a.m3uUrl)) {
        b = button(t('net_speed_server', a.name), function () { N.speedServer(a); });
        page.appendChild(h('div.muted.nc-hint', { text: t('net_speed_server_hint') }));
      }
      return { a: a, draw: draw, btn: b };
    });
    page.appendChild(h('div', { style: { height: '20px' } }));
    button(t('net_check_again'), function () { N.checkAll(); });

    function draw() {
      var l = N.link;
      var type = !l.connected ? t('net_type_none') : t({ wifi: 'net_type_wifi', ethernet: 'net_type_ethernet', cellular: 'net_type_cellular' }[l.type] || 'net_type_other');
      linkCard(t('net_link'), l.connected ? 'ok' : 'down', type, [l.ip ? [t('net_ip'), l.ip] : null]);
      var il = !l.connected ? 'down' : N.internet;
      var lines = [[t('net_ping'), pingText(N.internetStats)], N.internetConnectMs ? [t('net_connect'), N.internetConnectMs + ' ms'] : null];
      speedLines(N.speeds.internet, lines);
      netCard(t('net_internet'), il, levelText(il), lines);
      srv.forEach(function (x) {
        var a = x.a, sv = N.servers[a.id];
        if (sv && sv.level === 'file') { x.draw(a.name, '', '', [[t('net_state'), t('net_local_file')]]); return; }
        var lvl = !sv ? '' : sv.level === 'ok' && sv.login ? 'bad' : sv.level;
        var ls = [[t('net_ping'), pingText(sv && sv.stats)]];
        if (sv && sv.connectMs) ls.push([t('net_connect'), sv.connectMs + ' ms']);
        if (a.type === 'XTREAM' && sv) {
          ls.push([t('net_api'), sv.login ? '✗ ' + String(sv.login).replace(/^status:/, '') : sv.apiMs ? '✓ ' + sv.apiMs + ' ms' : '✗', sv.login || !sv.apiMs ? 'bad' : '']);
          if (sv.active >= 0) ls.push([t('net_conns'), sv.max > 0 ? sv.active + ' / ' + sv.max : String(sv.active)]);
        }
        if (sv && sv.at) ls.push([t('net_checked', U.hhmm(sv.at, Store.s.clock24)), '']);
        speedLines(N.speeds[a.id], ls);
        x.draw(a.name, lvl, levelText(lvl), ls);
      });
    }
    var s = S.simple(el, { destroy: function () { N.off('change', draw); } });
    s.isNetCheck = true;
    var show0 = s.show;
    s.show = function () { draw(); show0(); drawBanner(); };
    N.on('change', draw);
    draw();
    N.checkAll();
    return s;
  };

  FA.NetCheck = N;
})(typeof window !== 'undefined' ? window : global);
