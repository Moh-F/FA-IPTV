/*
 * Xtream Codes player_api.php client + lenient JSON parsing (panels mix strings, numbers and nulls).
 * Port of data/Xtream.kt + data/XtreamParse.kt. Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U;

  function s(o, k) {
    if (!o || o[k] == null) return '';
    var v = o[k];
    if (typeof v === 'object') return '';
    v = String(v);
    return v === 'null' ? '' : v;
  }
  function i(o, k) { var n = parseFloat(s(o, k)); return isNaN(n) ? 0 : Math.floor(n); }
  function arr(x) { return x instanceof Array ? x : []; }
  function obj(x) { return x && typeof x === 'object' && !(x instanceof Array) ? x : null; }
  function firstOf(o, k) {
    if (!o || o[k] == null) return '';
    var v = o[k];
    if (v instanceof Array) return v.length && typeof v[0] !== 'object' ? String(v[0]) : '';
    return typeof v === 'object' ? '' : String(v);
  }

  var ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  /** base64 → UTF-8 text; returns the input unchanged if it is not valid base64 (some panels send plain text). */
  function b64(str) {
    var clean = U.trim(str).replace(/[\r\n]/g, '');
    if (!clean) return '';
    if (clean.length % 4 !== 0 || !/^[A-Za-z0-9+\/]*={0,2}$/.test(clean)) return str;
    var bytes = [], buf = 0, bits = 0;
    for (var j = 0; j < clean.length; j++) {
      var c = clean.charAt(j);
      if (c === '=') break;
      buf = ((buf << 6) | ALPHA.indexOf(c)) & 0xffffff;
      bits += 6;
      if (bits >= 8) { bits -= 8; bytes.push((buf >> bits) & 255); }
    }
    var r;
    try { r = decodeURIComponent(bytes.map(function (b) { return '%' + ('0' + b.toString(16)).slice(-2); }).join('')); } catch (e) { return str; }
    for (j = 0; j < r.length; j++) {
      var cc = r.charCodeAt(j);
      if (cc === 0xfffd || (cc < 32 && cc !== 10 && cc !== 13 && cc !== 9)) return str;
    }
    return r;
  }

  var Parse = {
    b64: b64,
    login: function (text) {
      var root = obj(JSON.parse(text));
      if (!root) throw new Error('not an object');
      var u = obj(root.user_info), srv = obj(root.server_info);
      return {
        auth: s(u, 'auth') === '1' || s(u, 'auth').toLowerCase() === 'true',
        status: s(u, 'status'),
        expires: i(u, 'exp_date') * 1000,
        maxConnections: i(u, 'max_connections'),
        activeConnections: i(u, 'active_cons'),
        timezone: s(srv, 'timezone'),
        message: s(u, 'message'),
        created: i(u, 'created_at') * 1000,
        trial: s(u, 'is_trial') === '1' || s(u, 'is_trial').toLowerCase() === 'true'
      };
    },
    categories: function (text) {
      var out = [];
      arr(JSON.parse(text)).forEach(function (o) {
        o = obj(o); if (!o) return;
        var id = s(o, 'category_id');
        if (id) out.push({ id: id, name: U.trim(s(o, 'category_name')) });
      });
      return U.distinctBy(out, function (c) { return c.id; });
    },
    live: function (text) {
      var out = [];
      arr(JSON.parse(text)).forEach(function (o) {
        o = obj(o); if (!o) return;
        var id = s(o, 'stream_id');
        if (!id) return;
        out.push({
          id: id, num: i(o, 'num'), name: U.trim(s(o, 'name')), logo: s(o, 'stream_icon'),
          categoryId: s(o, 'category_id'), epgId: s(o, 'epg_channel_id'),
          archiveDays: s(o, 'tv_archive') === '1' ? Math.max(1, i(o, 'tv_archive_duration')) : 0
        });
      });
      return U.distinctBy(out, function (c) { return c.id; });
    },
    movies: function (text) {
      var out = [];
      arr(JSON.parse(text)).forEach(function (o) {
        o = obj(o); if (!o) return;
        var id = s(o, 'stream_id');
        if (!id) return;
        out.push({
          id: id, name: U.trim(s(o, 'name')), poster: s(o, 'stream_icon'), categoryId: s(o, 'category_id'),
          rating: s(o, 'rating'), ext: U.trim(s(o, 'container_extension')) || 'mp4', added: i(o, 'added') * 1000
        });
      });
      return U.distinctBy(out, function (c) { return c.id; });
    },
    series: function (text) {
      var out = [];
      arr(JSON.parse(text)).forEach(function (o) {
        o = obj(o); if (!o) return;
        var id = s(o, 'series_id');
        if (!id) return;
        out.push({
          id: id, name: U.trim(s(o, 'name')), cover: s(o, 'cover'), categoryId: s(o, 'category_id'),
          plot: s(o, 'plot'), rating: s(o, 'rating'),
          year: (U.trim(s(o, 'releaseDate')) || s(o, 'release_date')).substring(0, 4),
          added: i(o, 'last_modified') * 1000
        });
      });
      return U.distinctBy(out, function (c) { return c.id; });
    },
    movieInfo: function (text) {
      var root = obj(JSON.parse(text)) || {};
      var inf = obj(root.info), d = obj(root.movie_data);
      return {
        plot: U.trim(s(inf, 'plot')) || s(inf, 'description'),
        cast: U.trim(s(inf, 'cast')) || s(inf, 'actors'),
        director: s(inf, 'director'), genre: s(inf, 'genre'), duration: s(inf, 'duration'),
        rating: s(inf, 'rating'), backdrop: U.trim(firstOf(inf, 'backdrop_path')) || s(inf, 'movie_image'),
        year: s(inf, 'releasedate').substring(0, 4), ext: s(d, 'container_extension')
      };
    },
    seriesInfo: function (text) {
      var root = obj(JSON.parse(text)) || {};
      var inf = obj(root.info);
      var eps = [];
      function add(e, seasonKey) {
        var o = obj(e); if (!o) return;
        var ii = obj(o.info);
        eps.push({
          id: s(o, 'id'), title: s(o, 'title'),
          season: i(o, 'season') > 0 ? i(o, 'season') : seasonKey,
          episode: i(o, 'episode_num'), ext: U.trim(s(o, 'container_extension')) || 'mp4',
          plot: s(ii, 'plot'), image: s(ii, 'movie_image'), duration: s(ii, 'duration'), url: ''
        });
      }
      var ep = root.episodes;
      if (ep instanceof Array) {
        ep.forEach(function (v, idx) { (v instanceof Array ? v : [v]).forEach(function (e) { add(e, idx + 1); }); });
      } else if (obj(ep)) {
        Object.keys(ep).forEach(function (k) { arr(ep[k]).forEach(function (e) { add(e, parseInt(k, 10) || 1); }); });
      }
      eps = eps.filter(function (e) { return !!e.id; });
      var seasons = {};
      eps.forEach(function (e) { (seasons[e.season] || (seasons[e.season] = [])).push(e); });
      Object.keys(seasons).forEach(function (k) { seasons[k].sort(function (a, b) { return a.episode - b.episode; }); });
      return {
        plot: s(inf, 'plot'), cast: s(inf, 'cast'), genre: s(inf, 'genre'),
        backdrop: U.trim(firstOf(inf, 'backdrop_path')) || s(inf, 'cover'),
        seasons: seasons
      };
    },
    /** get_short_epg and get_simple_data_table. Titles/descriptions are base64. */
    epg: function (text, tz) {
      var root = obj(JSON.parse(text));
      var list = root ? arr(root.epg_listings) : [];
      var out = [];
      list.forEach(function (o) {
        o = obj(o); if (!o) return;
        var st = i(o, 'start_timestamp') > 0 ? i(o, 'start_timestamp') * 1000 : U.parseZoned(s(o, 'start'), tz);
        var en = i(o, 'stop_timestamp') > 0 ? i(o, 'stop_timestamp') * 1000 : U.parseZoned(U.trim(s(o, 'end')) || s(o, 'stop'), tz);
        if (st == null || en == null) return;
        out.push({ start: st, end: en, title: U.trim(b64(s(o, 'title'))), desc: U.trim(b64(s(o, 'description'))), hasArchive: s(o, 'has_archive') === '1' });
      });
      out = U.distinctBy(out, function (p) { return p.start; });
      out.sort(function (a, b) { return a.start - b.start; });
      return out;
    }
  };

  function enc(x) { return encodeURIComponent(x); }

  var Xtream = {
    Parse: Parse,

    /** Accepts "host:port", "http://host:port/", ".../player_api.php", or a full get.php link. */
    normalizeServer: function (input) {
      var x = U.trim(input).replace(/\/+$/, '');
      if (!x) return x;
      if (!/^https?:\/\//i.test(x)) x = 'http://' + x;
      x = x.split('?')[0];
      ['/player_api.php', '/get.php', '/xmltv.php', '/panel_api.php', '/c'].forEach(function (suf) {
        if (U.endsWithI(x, suf)) x = x.substring(0, x.length - suf.length);
      });
      return x.replace(/\/+$/, '');
    },

    /** Detects Xtream credentials inside an M3U link like http://host/get.php?username=a&password=b&type=m3u_plus */
    fromM3uLink: function (url) {
      var qi = url.indexOf('?');
      if (qi < 0) return null;
      var map = {};
      url.substring(qi + 1).split('&').forEach(function (kv) {
        var e = kv.indexOf('=');
        if (e <= 0) return;
        var v = kv.substring(e + 1);
        try { v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (er) { /* keep raw */ }
        map[kv.substring(0, e).toLowerCase()] = v;
      });
      if (map.username == null || map.password == null) return null;
      if (!U.endsWithI(url.substring(0, qi), 'get.php')) return null;
      return { server: Xtream.normalizeServer(url), user: map.username, pass: map.password };
    },

    api: function (a, action, extra) {
      return a.server + '/player_api.php?username=' + enc(a.username) + '&password=' + enc(a.password) +
        (action ? '&action=' + action : '') + (extra || '');
    },

    login: function (a) {
      return FA.Net.get(Xtream.api(a), { timeout: 20000 }).then(function (text) {
        var info;
        try { info = Parse.login(text); } catch (e) { throw { reason: 'format' }; }
        if (!info.auth) throw { reason: 'auth' };
        if (info.status && info.status.toLowerCase() !== 'active') throw { reason: 'status', status: info.status };
        return U.extend({}, a, { expires: info.expires, maxConnections: info.maxConnections, activeConnections: info.activeConnections, status: info.status, timezone: info.timezone });
      }, function (e) {
        if (e && (e.code === 401 || e.code === 403)) throw { reason: 'auth' };
        throw { reason: e && e.code ? 'http ' + e.code : 'net' };
      });
    },

    library: function (a, onStep) {
      function step(x) { if (onStep) onStep(); return x; }
      function opt(p) { return p.then(null, function () { return []; }); }
      var T = { timeout: 120000 };
      var lc = FA.Net.get(Xtream.api(a, 'get_live_categories'), T).then(Parse.categories).then(step);
      var ls = FA.Net.get(Xtream.api(a, 'get_live_streams'), T).then(Parse.live).then(step);
      var mc = opt(FA.Net.get(Xtream.api(a, 'get_vod_categories'), T).then(Parse.categories)).then(step);
      var ms = opt(FA.Net.get(Xtream.api(a, 'get_vod_streams'), T).then(Parse.movies)).then(step);
      var sc = opt(FA.Net.get(Xtream.api(a, 'get_series_categories'), T).then(Parse.categories)).then(step);
      var ss = opt(FA.Net.get(Xtream.api(a, 'get_series'), T).then(Parse.series)).then(step);
      return Promise.all([lc, ls, mc, ms, sc, ss]).then(function (r) {
        return {
          accountId: a.id, loadedAt: U.now(),
          liveCats: r[0], live: r[1], movieCats: r[2], movies: r[3], seriesCats: r[4], series: r[5],
          m3uEpisodes: {}, epgUrl: ''
        };
      });
    },

    shortEpg: function (a, id) {
      return FA.Net.get(Xtream.api(a, 'get_short_epg', '&stream_id=' + id + '&limit=12')).then(function (t) { return Parse.epg(t, a.timezone); });
    },
    fullEpg: function (a, id) {
      return FA.Net.get(Xtream.api(a, 'get_simple_data_table', '&stream_id=' + id), { timeout: 45000 }).then(function (t) { return Parse.epg(t, a.timezone); });
    },
    movieInfo: function (a, id) { return FA.Net.get(Xtream.api(a, 'get_vod_info', '&vod_id=' + id)).then(Parse.movieInfo); },
    seriesInfo: function (a, id) { return FA.Net.get(Xtream.api(a, 'get_series_info', '&series_id=' + id), { timeout: 45000 }).then(Parse.seriesInfo); },

    liveUrl: function (a, id, format) { return a.server + '/live/' + a.username + '/' + a.password + '/' + id + '.' + format; },
    movieUrl: function (a, m) { return a.server + '/movie/' + a.username + '/' + a.password + '/' + m.id + '.' + m.ext; },
    episodeUrl: function (a, e) { return a.server + '/series/' + a.username + '/' + a.password + '/' + e.id + '.' + e.ext; },
    xmltvUrl: function (a) { return a.server + '/xmltv.php?username=' + enc(a.username) + '&password=' + enc(a.password); }
  };

  FA.Xtream = Xtream;
})(typeof window !== 'undefined' ? window : global);
