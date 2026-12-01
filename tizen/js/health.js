/*
 * Channel health, like the Android app: how reliably each channel plays (Quality), other versions of the same
 * channel (Alternatives: FHD / HD / SD / backup feeds) and channels that do not answer (Broken: struck through and
 * skipped while zapping, or replaced by another version).
 * The TV app only runs while it is open, so the check runs when nothing plays and stops as soon as playback starts
 * (many subscriptions allow one connection only).
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U;

  var LS = g.localStorage;
  function load(k, d) { try { var v = LS && LS.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { if (LS) LS.setItem(k, JSON.stringify(v)); } catch (e) { /* full */ } }

  // ---------------------------------------------------------------- quality per channel (device-local)
  var Q = { map: load('fa.quality', {}) };
  var qT = null;
  function qSave() { clearTimeout(qT); qT = setTimeout(function () { save('fa.quality', Q.map); }, 3000); }
  function edit(key, fn) {
    var q = Q.map[key] || { plays: 0, failures: 0, rebuffers: 0, startMsSum: 0, starts: 0, last: 0 };
    fn(q);
    q.last = U.now();
    Q.map[key] = q;
    var keys = Object.keys(Q.map);
    if (keys.length > 3000) keys.sort(function (a, b) { return Q.map[a].last - Q.map[b].last; }).slice(0, 500).forEach(function (k) { delete Q.map[k]; });
    qSave();
  }
  Q.started = function (key, ms) { edit(key, function (q) { q.plays++; q.startMsSum += ms; q.starts++; }); };
  Q.failed = function (key) { edit(key, function (q) { q.plays++; q.failures++; }); };
  Q.rebuffer = function (key) { edit(key, function (q) { q.rebuffers++; }); };
  /** 0..100: success rate, fewer stalls, fast start (same formula as Android). */
  Q.score = function (key) {
    var q = Q.map[key];
    if (!q || !q.plays) return 50;
    var ok = Math.max(0, q.plays - q.failures) / q.plays;
    var stall = Math.min(q.rebuffers / q.plays, 5) / 5;
    var start = Math.min((q.starts ? q.startMsSum / q.starts : 0) / 8000, 1);
    return Math.floor((ok * 0.6 + (1 - stall) * 0.25 + (1 - start) * 0.15) * 100);
  };
  Q.count = function () { return Object.keys(Q.map).length; };
  FA.Quality = Q;

  // ---------------------------------------------------------------- other versions of a channel (pure)
  var Alt = {};
  var NOISE = /\b(fhd|uhd|hd|sd|hq|lq|4k|8k|hevc|h\.?265|h\.?264|raw|backup|bkp|alt|vip|50fps|60fps|1080p?|720p?|576p?)\b|[\[(].*?[\])]|[|:•*★_\-]+/gi;
  var PREFIX = /^\s*[A-Za-z]{2,3}\s*[|:\-]\s*/;
  Alt.base = function (name) { return String(name || '').replace(PREFIX, ' ').replace(NOISE, ' ').toLowerCase().replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, ''); };
  Alt.rank = function (name) {
    var n = String(name || '').toLowerCase();
    if (/\b(4k|uhd)\b/.test(n)) return 4;
    if (/\bfhd\b|1080/.test(n)) return 3;
    if (/\bhd\b|720/.test(n)) return 2;
    if (/\bsd\b|576/.test(n)) return 1;
    return 2;
  };
  Alt.find = function (all, ch) {
    var b = Alt.base(ch.name);
    if (b.length < 2) return [];
    return all.filter(function (x) { return x.id !== ch.id && Alt.base(x.name) === b; }).sort(function (x, y) {
      return (Q.score('live:' + y.id) - Q.score('live:' + x.id)) || (Alt.rank(y.name) - Alt.rank(x.name));
    });
  };
  FA.Alternatives = Alt;

  // ---------------------------------------------------------------- channels that do not answer
  var B = load('fa.broken', null) || { broken: {}, lastRun: 0, checked: 0 };
  var Broken = new U.Emitter();
  Broken.running = false;
  function bKey(acc, id) { return acc + ':' + id; }
  function bSave() { save('fa.broken', B); Broken.emit('change'); }
  Broken.isBroken = function (acc, liveId) { return FA.Store.s.brokenMode !== 'off' && !!B.broken[bKey(acc, liveId)]; };
  Broken.count = function (acc) { var p = acc + ':'; return Object.keys(B.broken).filter(function (k) { return k.indexOf(p) === 0; }).length; };
  Broken.ok = function (acc, liveId) { if (B.broken[bKey(acc, liveId)]) { delete B.broken[bKey(acc, liveId)]; bSave(); } };
  Broken.clear = function () { B.broken = {}; bSave(); };
  Broken.lastRun = function () { return B.lastRun; };
  Broken.checked = function () { return B.checked; };

  /** Reads the first bytes of a stream: true when it answers. */
  Broken.probe = function (url, ua) {
    return new Promise(function (resolve) {
      var xhr = new XMLHttpRequest(), done = false;
      function end(ok) { if (done) return; done = true; try { xhr.abort(); } catch (e) { /* ignore */ } resolve(ok); }
      try {
        xhr.open('GET', url, true);
        xhr.timeout = 12000;
        try { xhr.setRequestHeader('Range', 'bytes=0-4095'); } catch (e) { /* ignore */ }
        void ua;
        xhr.onprogress = function (e) { if (e.loaded > 0 && xhr.status >= 200 && xhr.status < 400) end(true); };
        xhr.onload = function () { end(xhr.status >= 200 && xhr.status < 300 && (xhr.responseText || '').length > 0); };
        xhr.onerror = xhr.ontimeout = function () { end(false); };
        xhr.send();
      } catch (e) { end(false); }
    });
  };

  /** Favourite and recently watched channels of every profile, active account only (its list is loaded). */
  Broken.run = function (manual) {
    var a = FA.Store.active(), lib = FA.Repo.lib;
    if (Broken.running || !a || !lib || FA.Store.s.brokenMode === 'off') return Promise.resolve(false);
    if (FA.Player.req && !manual) return Promise.resolve(false);
    var ids = {}, list = [];
    Object.keys(FA.Store.data.pdata).forEach(function (pid) {
      var pd = FA.Store.data.pdata[pid];
      (pd.favLists || []).forEach(function (l) { if (l.accountId === a.id) l.items.forEach(function (k) { if (k.indexOf('live:') === 0) ids[k.substring(5)] = 1; }); });
      ((pd.recentLive || {})[a.id] || []).forEach(function (id) { ids[id] = 1; });
    });
    Object.keys(ids).forEach(function (id) { if (lib.liveById[id]) list.push(lib.liveById[id]); });
    list = list.slice(0, 400);
    Broken.running = true;
    Broken.emit('change');
    var i = 0, n = 0, stopped = false;
    return new Promise(function (resolve) {
      function next() {
        // stop when something starts playing (one connection per subscription is common)
        if (FA.Player.req) stopped = true;
        if (stopped || i >= list.length) {
          Broken.running = false;
          if (!stopped || n > 0) { B.lastRun = U.now(); B.checked = n; }
          bSave();
          FA.Log.i('broken', 'checked ' + n + ' channels, ' + Broken.count(a.id) + ' not working' + (stopped ? ' (stopped: playback)' : ''));
          resolve(!stopped);
          return;
        }
        var ch = list[i++];
        Broken.probe(FA.Repo.liveUrl(a, ch), ch.userAgent || a.userAgent).then(function (ok) {
          n++;
          if (ok) delete B.broken[bKey(a.id, ch.id)]; else B.broken[bKey(a.id, ch.id)] = U.now();
          setTimeout(next, 150);
        });
      }
      next();
    });
  };

  /** Automatic run: once a day, while the app is idle on a menu. */
  Broken.maybeRun = function () {
    if (FA.Store.s.brokenMode === 'off' || U.now() - B.lastRun < 20 * 3600000) return;
    if (FA.Player.req || !FA.App || U.now() - FA.App.lastInput() < 3 * 60000) return;
    Broken.run(false);
  };

  FA.Broken = Broken;
})(typeof window !== 'undefined' ? window : global);
