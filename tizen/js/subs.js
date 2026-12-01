/*
 * External subtitles: SRT / WebVTT parsing, the cue for a time, and OpenSubtitles.com (REST API v1) like the
 * Android app: a free API key (Settings → More player options); user + password raise the daily limit.
 * The subtitle is drawn by the app over the video, so size, distance and background follow the settings.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U;

  var Subs = {};

  function ms(h, m, s, f) { return ((+h * 60 + +m) * 60 + +s) * 1000 + +String(f || '0').substring(0, 3) * Math.pow(10, 3 - String(f || '0').substring(0, 3).length); }

  /** SRT and WebVTT → [{ s, e, text }] sorted by start. */
  Subs.parse = function (text) {
    var src = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    var blocks = src.split(/\n\s*\n/);
    var out = [];
    var rx = /(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/;
    blocks.forEach(function (b) {
      var lines = b.split('\n');
      for (var i = 0; i < lines.length; i++) {
        var m = rx.exec(lines[i]);
        if (!m) continue;
        var body = lines.slice(i + 1).join('\n')
          .replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\{\\[^}]*\}/g, '')
          .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
        body = U.trim(body);
        if (body) out.push({ s: ms(m[1] || 0, m[2], m[3], m[4]), e: ms(m[5] || 0, m[6], m[7], m[8]), text: body });
        break;
      }
    });
    out.sort(function (a, b) { return a.s - b.s; });
    return out;
  };

  /** Text shown at time t (binary search; overlapping cues are joined). */
  Subs.at = function (cues, t) {
    var lo = 0, hi = cues.length - 1, idx = -1;
    while (lo <= hi) { var mid = (lo + hi) >> 1; if (cues[mid].s <= t) { idx = mid; lo = mid + 1; } else hi = mid - 1; }
    var parts = [];
    for (var i = idx; i >= 0 && i > idx - 4; i--) if (cues[i].s <= t && t < cues[i].e) parts.unshift(cues[i].text);
    return parts.join('\n');
  };

  /** "Name (2019) [FHD]" → query + year; series: S01E02 from the subtitle line. */
  Subs.query = function (title, subtitle) {
    var se = /S(\d+)\s*E(\d+)/i.exec(subtitle || '') || /S(\d+)\s*E(\d+)/i.exec(title || '');
    var year = /\b(19|20)\d{2}\b/.exec(title || '');
    var clean = String(title || '').replace(/\s*[\[(].*?[\])]/g, ' ').replace(/^\s*[A-Za-z]{2,3}\s*[|:\-]\s*/, '')
      .replace(/\bS\d+\s*E\d+\b.*$/i, '').replace(/\b(19|20)\d{2}\b/g, '');
    return { q: U.trim(clean.replace(/\s+/g, ' ')), year: year ? year[0] : '', season: se ? +se[1] : null, episode: se ? +se[2] : null };
  };

  // ---------------------------------------------------------------- OpenSubtitles.com
  var API = 'https://api.opensubtitles.com/api/v1';
  var token = null;
  Subs.ready = function () { return !!U.trim(FA.Store.s.osApiKey || ''); };

  function call(method, path, body) {
    var headers = { 'Api-Key': U.trim(FA.Store.s.osApiKey), 'Accept': 'application/json', 'X-User-Agent': 'FA IPTV v' + FA.VERSION };
    if (body) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    return FA.Net.request(API + path, { method: method, headers: headers, body: body ? JSON.stringify(body) : null, timeout: 20000 })
      .then(function (t) { return JSON.parse(t); }, function (e) { throw new Error('OpenSubtitles ' + (e && e.code ? 'HTTP ' + e.code : (e && e.message) || '')); });
  }

  function login() {
    var s = FA.Store.s;
    if (token || !U.trim(s.osUser || '') || !s.osPass) return Promise.resolve();
    return call('POST', '/login', { username: U.trim(s.osUser), password: s.osPass })
      .then(function (o) { token = o.token || null; }, function (e) { FA.Log.w('subs', 'login', e.message); });
  }
  FA.Store.on && FA.Store.on('settings', function (keys) { if (keys.indexOf('osUser') >= 0 || keys.indexOf('osPass') >= 0 || keys.indexOf('osApiKey') >= 0) token = null; });

  /** Film by title (+ year), episode by series name + season + episode. Sorted by preferred language, then downloads. */
  Subs.search = function (title, subtitle) {
    var langs = String(FA.Store.s.subLangs || 'ar,de').toLowerCase().replace(/\s/g, '');
    var q = Subs.query(title, subtitle);
    var path = '/subtitles?query=' + encodeURIComponent(q.q) + '&languages=' + encodeURIComponent(langs);
    if (q.season != null && q.episode != null) path += '&type=episode&season_number=' + q.season + '&episode_number=' + q.episode;
    else { path += '&type=movie'; if (q.year) path += '&year=' + q.year; }
    var order = langs.split(',');
    return login().then(function () { return call('GET', path); }).then(function (o) {
      return (o.data || []).map(function (d) {
        var a = d.attributes || {}, f = (a.files || [])[0];
        if (!f) return null;
        return { fileId: f.file_id, lang: a.language || '', release: a.release || f.file_name || '', downloads: a.download_count || 0, hearing: !!a.hearing_impaired };
      }).filter(Boolean).sort(function (x, y) {
        var px = order.indexOf(x.lang), py = order.indexOf(y.lang);
        return ((px < 0 ? 99 : px) - (py < 0 ? 99 : py)) || (y.downloads - x.downloads);
      });
    });
  };

  /** Downloads one hit as SRT text. */
  Subs.download = function (hit) {
    return login().then(function () { return call('POST', '/download', { file_id: hit.fileId, sub_format: 'srt' }); }).then(function (o) {
      if (!o.link) throw new Error(o.message || 'no link');
      FA.Log.i('subs', 'downloaded ' + hit.lang + ' (' + (o.remaining != null ? o.remaining : '?') + ' left today)');
      return FA.Net.request(o.link, { type: 'arraybuffer', timeout: 30000 }).then(function (buf) { return FA.Inflate.utf8(new Uint8Array(buf)); });
    });
  };

  FA.Subs = Subs;
})(typeof window !== 'undefined' ? window : global);
