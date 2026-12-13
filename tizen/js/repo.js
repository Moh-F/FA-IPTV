/*
 * Library of the active server with lookup indexes, background refresh, programme guide and play requests.
 * Port of data/Repo.kt. Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U;

  function Lib(raw) {
    this.raw = raw;
    this.liveById = U.indexBy(raw.live, function (x) { return x.id; });
    this.liveByCat = U.groupBy(raw.live, function (x) { return x.categoryId; });
    this.moviesByCat = U.groupBy(raw.movies, function (x) { return x.categoryId; });
    this.movieById = U.indexBy(raw.movies, function (x) { return x.id; });
    this.seriesByCat = U.groupBy(raw.series, function (x) { return x.categoryId; });
    this.seriesById = U.indexBy(raw.series, function (x) { return x.id; });
    this.liveCatName = {}; raw.liveCats.forEach(function (c) { this.liveCatName[c.id] = c.name; }, this);
    this.movieCatName = {}; raw.movieCats.forEach(function (c) { this.movieCatName[c.id] = c.name; }, this);
    this.seriesCatName = {}; raw.seriesCats.forEach(function (c) { this.seriesCatName[c.id] = c.name; }, this);
    this._norm = null;
  }
  Lib.prototype.recentMovies = function () {
    if (!this._rm) this._rm = this.raw.movies.slice().sort(function (a, b) { return b.added - a.added; }).slice(0, 40);
    return this._rm;
  };
  Lib.prototype.recentSeries = function () {
    if (!this._rs) this._rs = this.raw.series.slice().sort(function (a, b) { return b.added - a.added; }).slice(0, 40);
    return this._rs;
  };
  /** Normalised names for fast search, built on first use. */
  Lib.prototype.norm = function () {
    if (this._norm) return this._norm;
    var n = { l: [], m: [], s: [] };
    this.raw.live.forEach(function (x) { n.l.push(U.norm(x.name)); });
    this.raw.movies.forEach(function (x) { n.m.push(U.norm(x.name)); });
    this.raw.series.forEach(function (x) { n.s.push(U.norm(x.name)); });
    this._norm = n;
    return n;
  };

  var Repo = new U.Emitter();
  Repo.lib = null;
  Repo.full = null;
  Repo.loading = false;
  Repo.progress = null; // 0..1, -1 = unknown, null = idle
  Repo.error = null;
  Repo.epgVersion = 0;
  var xmltv = {};
  var epgCache = {};
  var xmltvReq = null;
  var refreshing = null;

  function filtered(l) {
    var keep = (FA.Store.s.langFilter || {})[l.accountId] || [];
    return FA.LangFilter.apply(l, keep, FA.Store.s.langKeepUnknown);
  }
  function setProgress(p) { Repo.progress = p; Repo.emit('progress', p); }

  Repo.rebuild = function () {
    if (!Repo.full) return;
    Repo.lib = new Lib(filtered(Repo.full));
    Repo.emit('lib');
  };

  Repo.loadCache = function (a) {
    return FA.Cache.get('lib:' + a.id).then(function (l) {
      if (!l) return false;
      Repo.full = l;
      Repo.lib = new Lib(filtered(l));
      Repo.emit('lib');
      return true;
    }, function () { return false; });
  };

  Repo.isStale = function () {
    var l = Repo.lib && Repo.lib.raw;
    if (!l) return true;
    return U.now() - l.loadedAt > (FA.Store.s.refreshHours || 12) * 3600000;
  };

  /** Downloads the whole library. Keeps the old one on failure. */
  Repo.refresh = function (a) {
    if (refreshing) return refreshing;
    Repo.loading = true;
    Repo.error = null;
    setProgress(0);
    Repo.emit('loading', true);
    var p;
    if (a.type === 'XTREAM') {
      p = FA.Xtream.login(a).then(function (logged) {
        if (FA.Usage) FA.Usage.login(a.id, true);
        var known = FA.Store.data.accounts.some(function (x) { return x.id === a.id; });
        if (known) FA.Store.saveAccount(logged);
        return logged;
      }, function (e) {
        if (e && (e.reason === 'auth' || e.reason === 'status')) { if (FA.Usage) FA.Usage.login(a.id, false); throw e; }
        return a; // panel without login answer: still try the lists
      }).then(function (acc) {
        setProgress(0.05);
        var steps = 0;
        return FA.Xtream.library(acc, function () { steps++; setProgress(0.05 + 0.9 * steps / 6); });
      });
    } else {
      p = loadM3u(a);
    }
    refreshing = p.then(function (l) {
      Repo.full = l;
      Repo.lib = new Lib(filtered(l));
      epgCache = {};
      Repo.emit('lib');
      FA.Cache.put('lib:' + a.id, l);
      if (FA.Usage) FA.Usage.counts(l);
      FA.Log.i('repo', 'library ' + a.type + ': ' + l.live.length + ' live, ' + l.movies.length + ' movies, ' + l.series.length + ' series');
      Repo.startXmltv(a);
      return true;
    }, function (e) {
      Repo.error = e;
      FA.Log.e('repo', 'refresh failed', e && (e.reason || e.message));
      throw e;
    });
    var done = function () { refreshing = null; Repo.loading = false; setProgress(null); Repo.emit('loading', false); };
    refreshing.then(done, done);
    return refreshing;
  };

  function loadM3u(a) {
    return FA.Net.get(a.m3uUrl, {
      timeout: 180000,
      onProgress: function (n, total) { setProgress(total > 0 ? Math.min(0.9, 0.9 * n / total) : -1); }
    }).then(function (text) {
      var l = FA.M3u.parse(text, a.id);
      if (!l.live.length && !l.movies.length && !l.series.length) throw { reason: 'empty' };
      return l;
    }, function (e) { throw { reason: e && e.code ? 'http ' + e.code : 'net' }; });
  }

  /** Switches the active server: cache first, network when stale. */
  Repo.activate = function (a, force) {
    if (xmltvReq) { xmltvReq.abort(); xmltvReq = null; }
    xmltv = {};
    epgCache = {};
    Repo.lib = null;
    Repo.full = null;
    Repo.emit('lib');
    return Repo.loadCache(a).then(function (cached) {
      if (cached && !force && !Repo.isStale()) { setTimeout(function () { Repo.startXmltv(a); }, 1500); return true; }
      var r = Repo.refresh(a);
      if (cached) { r.then(null, function () { Repo.startXmltv(a); }); return true; }
      return r;
    });
  };

  Repo.clear = function () { Repo.full = null; Repo.lib = null; xmltv = {}; epgCache = {}; Repo.emit('lib'); };

  Repo.startXmltv = function (a) {
    if (!a || a.type !== 'M3U') return;
    var url = U.trim(a.epgUrl) || (Repo.lib && Repo.lib.raw.epgUrl) || '';
    if (!url || !Repo.lib) return;
    var wanted = [];
    Repo.lib.raw.live.forEach(function (c) { if (c.epgId) wanted.push(c.epgId); });
    if (xmltvReq) xmltvReq.abort();
    var now = U.now();
    xmltvReq = FA.Net.getMaybeGzip(url, { timeout: 240000 });
    xmltvReq.then(function (text) {
      xmltv = FA.Xmltv.parse(text, wanted, now - 7 * 86400000, now + 2 * 86400000);
      Repo.epgVersion++;
      epgCache = {};
      Repo.emit('epg');
      FA.Log.i('epg', 'xmltv loaded for ' + Object.keys(xmltv).length + ' channels');
    }, function (e) { FA.Log.w('epg', 'xmltv failed', e && e.message); });
  };

  function shifted(list) {
    var sh = (FA.Store.s.epgShiftMin || 0) * 60000;
    if (!sh) return list;
    return list.map(function (p) { return U.extend({}, p, { start: p.start + sh, end: p.end + sh }); });
  }

  /** Programmes for a channel; full = include the past (catch-up). Promise. */
  Repo.epg = function (a, ch, full) {
    var key = a.id + ':' + ch.id + ':' + (full ? 1 : 0);
    var hit = epgCache[key];
    if (hit && U.now() - hit.t < 15 * 60000) return Promise.resolve(hit.l);
    var p;
    if (a.type === 'XTREAM') {
      p = (full ? FA.Xtream.fullEpg(a, ch.id) : FA.Xtream.shortEpg(a, ch.id)).then(null, function (e) {
        FA.Log.w('epg', 'xtream epg failed', e && e.message);
        return full ? FA.Xtream.shortEpg(a, ch.id).then(null, function () { return []; }) : [];
      });
    } else {
      var l = xmltv[(ch.epgId || '').toLowerCase()] || [];
      if (!full) { var n = U.now(); l = l.filter(function (x) { return x.end > n; }).slice(0, 12); }
      p = Promise.resolve(l);
    }
    return p.then(function (list) {
      var r = shifted(list);
      epgCache[key] = { t: U.now(), l: r };
      return r;
    });
  };

  /** Current programme title for list rows (M3U with XMLTV only). */
  Repo.nowTitle = function (ch) {
    if (!ch.epgId) return null;
    var l = xmltv[ch.epgId.toLowerCase()];
    if (!l) return null;
    var now = U.now() - (FA.Store.s.epgShiftMin || 0) * 60000;
    for (var i = 0; i < l.length; i++) if (l[i].start <= now && now < l[i].end) return l[i].title;
    return null;
  };

  Repo.movieInfo = function (a, m) {
    if (a.type !== 'XTREAM') return Promise.resolve({});
    return FA.Xtream.movieInfo(a, m.id).then(null, function () { return {}; });
  };

  Repo.seriesInfo = function (a, s) {
    if (a.type === 'XTREAM') {
      return FA.Xtream.seriesInfo(a, s.id).then(null, function (e) { FA.Log.w('repo', 'series info failed', e && e.message); return { seasons: {} }; });
    }
    var eps = (Repo.lib && Repo.lib.raw.m3uEpisodes[s.id]) || [];
    var seasons = {};
    eps.forEach(function (e) { (seasons[e.season] || (seasons[e.season] = [])).push(e); });
    return Promise.resolve({ plot: s.plot, seasons: seasons });
  };

  // ---------------------------------------------------------------- urls / play requests
  Repo.liveUrl = function (a, ch) {
    return a.type === 'XTREAM' ? FA.Xtream.liveUrl(a, ch.id, FA.Store.s.liveFormat || 'ts') : ch.url;
  };
  Repo.catchupUrl = function (a, ch, p) {
    var sh = (FA.Store.s.epgShiftMin || 0) * 60000;
    var s = p.start - sh, e = p.end - sh;
    return a.type === 'XTREAM' ? FA.CatchUp.xtream(a.server, a.username, a.password, ch.id, s, e, a.timezone || '') : FA.CatchUp.m3u(ch, s, e, U.now(), a.timezone || '');
  };
  Repo.playLive = function (a, ch) {
    return { url: Repo.liveUrl(a, ch), title: ch.name, kind: 'LIVE', key: 'live:' + ch.id, poster: ch.logo, userAgent: ch.userAgent || a.userAgent || '', referrer: ch.referrer || '', liveId: ch.id };
  };
  Repo.playCatchup = function (a, ch, p) {
    return { url: Repo.catchupUrl(a, ch, p), title: p.title || ch.name, subtitle: ch.name, kind: 'LIVE', key: 'catchup:' + ch.id + ':' + p.start, poster: ch.logo, userAgent: ch.userAgent || a.userAgent || '', referrer: ch.referrer || '', liveId: ch.id, isCatchup: true, prog: p };
  };
  function resumeAt(key) {
    var r = FA.Store.resume(key);
    return r ? r.posMs : 0; // always where it was left, also a second before the end (Moh)
  }
  Repo.playMovie = function (a, m, ext) {
    var mm = ext ? U.extend({}, m, { ext: ext }) : m;
    return { url: a.type === 'XTREAM' ? FA.Xtream.movieUrl(a, mm) : m.url, title: m.name, kind: 'MOVIE', key: 'movie:' + m.id, poster: m.poster, userAgent: a.userAgent || '', itemId: m.id, startAtMs: resumeAt('movie:' + m.id) };
  };
  Repo.playEpisode = function (a, s, e) {
    var t = e.title && e.title !== s.name ? e.title : '';
    return {
      url: a.type === 'XTREAM' ? FA.Xtream.episodeUrl(a, e) : e.url,
      title: s.name, subtitle: 'S' + U.pad(e.season) + ' E' + U.pad(e.episode) + (t ? ' ' + t : ''),
      kind: 'SERIES', key: 'ep:' + e.id, poster: s.cover || e.image, userAgent: a.userAgent || '',
      seriesId: s.id, episodeId: e.id, startAtMs: resumeAt('ep:' + e.id)
    };
  };

  // ---------------------------------------------------------------- search
  /** Returns { live:[], movies:[], series:[] } (max per kind), Arabic-aware. */
  Repo.search = function (q, max) {
    var l = Repo.lib;
    var out = { live: [], movies: [], series: [] };
    q = U.norm(U.trim(q));
    if (!l || !q) return out;
    var words = q.split(/\s+/);
    var n = l.norm();
    function hit(s) { for (var i = 0; i < words.length; i++) if (s.indexOf(words[i]) < 0) return false; return true; }
    max = max || 300;
    var i;
    for (i = 0; i < n.l.length && out.live.length < max; i++) if (hit(n.l[i])) out.live.push(l.raw.live[i]);
    for (i = 0; i < n.m.length && out.movies.length < max; i++) if (hit(n.m[i])) out.movies.push(l.raw.movies[i]);
    for (i = 0; i < n.s.length && out.series.length < max; i++) if (hit(n.s[i])) out.series.push(l.raw.series[i]);
    // names that start with the query first
    function rank(arr, list) {
      return list.map(function (x, idx) { return { x: x, s: U.norm(x.name).indexOf(q) === 0 ? 0 : 1, i: idx }; })
        .sort(function (a, b) { return a.s - b.s || a.i - b.i; }).map(function (o) { return o.x; });
    }
    out.live = rank(null, out.live); out.movies = rank(null, out.movies); out.series = rank(null, out.series);
    return out;
  };

  Repo.Lib = Lib;
  FA.Repo = Repo;
})(typeof window !== 'undefined' ? window : global);
