/*
 * M3U/M3U8 playlist parser: splits entries into live channels, movies and series episodes.
 * Port of data/M3uParser.kt with identical ids (same favourites keys as the Android app).
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U;

  var ATTR = /([\w-]+)\s*=\s*"([^"]*)"/g;
  var EPISODE = /^(.*?)[\s._\-|]*[Ss](\d{1,2})[\s._\-]*[Ee](\d{1,4})\b.*$/;
  var VOD_EXT = { mp4: 1, mkv: 1, avi: 1, mov: 1, m4v: 1, wmv: 1, flv: 1, webm: 1, mpg: 1, mpeg: 1 };

  function attrs(line) {
    var m, out = {};
    ATTR.lastIndex = 0;
    while ((m = ATTR.exec(line))) out[m[1].toLowerCase()] = m[2];
    return out;
  }

  function displayName(extinf) {
    var lastQuote = extinf.lastIndexOf('"');
    var comma = extinf.indexOf(',', lastQuote >= 0 ? lastQuote : 0);
    return comma >= 0 ? U.trim(extinf.substring(comma + 1)) : '';
  }

  function afterLast(s, ch, missing) { var i = s.lastIndexOf(ch); return i < 0 ? missing : s.substring(i + 1); }
  function beforeQ(s) { var i = s.indexOf('?'); return i < 0 ? s : s.substring(0, i); }

  function classify(e) {
    var path = beforeQ(e.url).toLowerCase();
    if (path.indexOf('/series/') >= 0) return 'EPISODE';
    if (path.indexOf('/movie/') >= 0) return 'MOVIE';
    var ext = afterLast(afterLast(path, '/', path), '.', '');
    if (VOD_EXT[ext]) return EPISODE.test(e.name) ? 'EPISODE' : 'MOVIE';
    return 'LIVE';
  }

  function episodeName(name) {
    var m = EPISODE.exec(U.trim(name));
    if (!m) return null;
    var s = U.trim(U.trim(m[1]).replace(/[-|._]+$/, ''));
    return { series: s || name, season: parseInt(m[2], 10), episode: parseInt(m[3], 10) };
  }

  function stableId(prefix) {
    return prefix + U.javaHash(Array.prototype.slice.call(arguments, 1).join('|'));
  }

  function parse(text, accountId, now) {
    now = now || U.now();
    var epgUrl = '';
    var entries = [];
    var info = null, group = '', ua = '', ref = '';
    var lines = text.split(/\r?\n|\r/);
    for (var li = 0; li < lines.length; li++) {
      var line = U.trim(lines[li]);
      if (!line) continue;
      if (U.startsWithI(line, '#EXTM3U')) {
        var a = attrs(line);
        epgUrl = U.trim((a['url-tvg'] || a['x-tvg-url'] || a['tvg-url'] || '').split(',')[0]);
      } else if (U.startsWithI(line, '#EXTINF')) {
        info = line; group = ''; ua = ''; ref = '';
      } else if (U.startsWithI(line, '#EXTGRP:')) {
        group = U.trim(line.substring(line.indexOf(':') + 1));
      } else if (U.startsWithI(line, '#EXTVLCOPT:')) {
        var kv = line.substring(line.indexOf(':') + 1);
        var eq = kv.indexOf('=');
        var k = U.trim(eq < 0 ? kv : kv.substring(0, eq)).toLowerCase();
        var v = eq < 0 ? '' : U.trim(kv.substring(eq + 1));
        if (k === 'http-user-agent') ua = v;
        if (k === 'http-referrer' || k === 'http-referer') ref = v;
      } else if (line.charAt(0) === '#') {
        continue;
      } else {
        var inf = info || ('#EXTINF:-1,' + afterLast(line, '/', line));
        var at = attrs(inf);
        var name = displayName(inf);
        if (!U.trim(name)) name = at['tvg-name'] != null ? at['tvg-name'] : afterLast(line, '/', line);
        entries.push({ name: name, url: line, attrs: at, group: (at['group-title'] && U.trim(at['group-title'])) ? at['group-title'] : group, userAgent: ua, referrer: ref });
        info = null;
      }
    }
    return build(entries, accountId, epgUrl, now);
  }

  function build(entries, accountId, epgUrl, now) {
    var live = [], movies = [], seriesMap = {}, seriesOrder = [], episodes = {};
    var liveCats = [], movieCats = [], seriesCats = [];
    var lcSeen = {}, mcSeen = {}, scSeen = {}, used = {};
    var epCount = 0;
    function unique(id) {
      var x = id, n = 1;
      while (used['$' + x]) x = id + '-' + (n++);
      used['$' + x] = 1;
      return x;
    }
    var num = 0;
    entries.forEach(function (e) {
      var group = U.trim(e.group) ? e.group : '—';
      var ext = afterLast(beforeQ(e.url), '.', 'mp4').substring(0, 5);
      var t = classify(e);
      if (t === 'LIVE') {
        if (!lcSeen['$' + group]) { lcSeen['$' + group] = 1; liveCats.push(group); }
        var dayStr = e.attrs['catchup-days'] != null ? e.attrs['catchup-days'] : e.attrs.timeshift != null ? e.attrs.timeshift : e.attrs['tvg-rec'];
        var days = dayStr != null && /^-?\d+$/.test(U.trim(dayStr)) ? parseInt(dayStr, 10) : 0;
        var chno = e.attrs['tvg-chno'] != null && /^-?\d+$/.test(U.trim(e.attrs['tvg-chno'])) ? parseInt(e.attrs['tvg-chno'], 10) : null;
        var n = chno != null ? chno : ++num;
        if (n > num) num = n;
        live.push({
          id: unique(stableId('l', group, e.name, e.attrs['tvg-id'] || '')),
          num: n, name: e.name, logo: e.attrs['tvg-logo'] || '', categoryId: group,
          epgId: (e.attrs['tvg-id'] && U.trim(e.attrs['tvg-id'])) ? e.attrs['tvg-id'] : (e.attrs['tvg-name'] || ''),
          url: e.url,
          archiveDays: ('catchup' in e.attrs || 'catchup-days' in e.attrs || days > 0) ? Math.max(days, 1) : 0,
          catchup: e.attrs.catchup || e.attrs['catchup-type'] || '',
          catchupSource: e.attrs['catchup-source'] || '',
          userAgent: e.userAgent, referrer: e.referrer
        });
      } else if (t === 'MOVIE') {
        if (!mcSeen['$' + group]) { mcSeen['$' + group] = 1; movieCats.push(group); }
        movies.push({ id: unique(stableId('m', group, e.name)), name: e.name, poster: e.attrs['tvg-logo'] || '', categoryId: group, ext: ext, url: e.url, added: now, rating: '' });
      } else {
        if (!scSeen['$' + group]) { scSeen['$' + group] = 1; seriesCats.push(group); }
        var en = episodeName(e.name) || { series: e.name, season: 1, episode: epCount + 1 };
        var sid = stableId('s', group, en.series.toLowerCase());
        if (!seriesMap[sid]) {
          seriesMap[sid] = { id: sid, name: en.series, cover: e.attrs['tvg-logo'] || '', categoryId: group, plot: '', rating: '', year: '', added: now };
          seriesOrder.push(sid);
          epCount++;
        }
        (episodes[sid] || (episodes[sid] = [])).push({
          id: stableId('e', sid, String(en.season), String(en.episode), e.url),
          title: e.name, season: en.season, episode: en.episode, ext: ext, url: e.url, image: e.attrs['tvg-logo'] || '', plot: '', duration: ''
        });
      }
    });
    Object.keys(episodes).forEach(function (k) {
      episodes[k].sort(function (a, b) { return a.season - b.season || a.episode - b.episode; });
    });
    function cats(l) { return l.map(function (x) { return { id: x, name: x }; }); }
    return {
      accountId: accountId, loadedAt: now,
      liveCats: cats(liveCats), live: live,
      movieCats: cats(movieCats), movies: movies,
      seriesCats: cats(seriesCats), series: seriesOrder.map(function (k) { return seriesMap[k]; }),
      m3uEpisodes: episodes, epgUrl: epgUrl
    };
  }

  FA.M3u = { parse: parse, attrs: attrs, displayName: displayName, classify: classify, episodeName: episodeName, stableId: stableId };
})(typeof window !== 'undefined' ? window : global);
