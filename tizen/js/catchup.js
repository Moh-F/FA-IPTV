/*
 * Catch-up (archive) URLs for Xtream panels and the common M3U flavours
 * (default, append, shift, flussonic, xc). Port of data/CatchUp.kt. Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U;

  var XC_URL = /^(https?:\/\/[^\/]+)\/(?:live\/)?([^\/]+)\/([^\/]+)\/(\d+)(\.\w+)?$/;
  var FMT_VAR = /\$?\{(utc|start|end|utcend|lutc|now|timestamp):([^}]+)\}/g;
  var NUM_VAR = /\$?\{(duration|offset):(\d+)\}/g;

  function beforeQ(s) { var i = s.indexOf('?'); return i < 0 ? s : s.substring(0, i); }

  function xtreamTime(ms, tz) {
    var p = U.zoned(ms, tz);
    return p.y + '-' + U.pad(p.mo) + '-' + U.pad(p.d) + ':' + U.pad(p.h) + '-' + U.pad(p.mi);
  }

  function xtream(server, user, pass, streamId, startMs, endMs, tz) {
    var minutes = Math.max(1, Math.floor((endMs - startMs) / 60000));
    return server + '/timeshift/' + user + '/' + pass + '/' + minutes + '/' + xtreamTime(startMs, tz) + '/' + streamId + '.ts';
  }

  function dateFormat(pattern, ms, tz) {
    var p = U.zoned(ms, tz), out = '';
    for (var i = 0; i < pattern.length; i++) {
      var ch = pattern.charAt(i);
      out += ch === 'Y' ? U.pad(p.y, 4) : ch === 'm' ? U.pad(p.mo) : ch === 'd' ? U.pad(p.d) :
        ch === 'H' ? U.pad(p.h) : ch === 'M' ? U.pad(p.mi) : ch === 'S' ? U.pad(p.s) : ch;
    }
    return out;
  }

  function fill(src, startMs, endMs, nowMs, tz) {
    var s = Math.floor(startMs / 1000), e = Math.floor(endMs / 1000), n = Math.floor(nowMs / 1000);
    var dur = Math.max(0, e - s), off = Math.max(0, n - s);
    var out = src.replace(FMT_VAR, function (_, k, fmt) {
      var t = (k === 'end' || k === 'utcend') ? endMs : (k === 'lutc' || k === 'now' || k === 'timestamp') ? nowMs : startMs;
      return dateFormat(fmt, t, tz);
    });
    out = out.replace(NUM_VAR, function (_, k, d) {
      var div = Math.max(1, parseInt(d, 10));
      return String(Math.floor((k === 'duration' ? dur : off) / div));
    });
    var map = [['utcend', e], ['utc', s], ['start', s], ['end', e], ['lutc', n], ['now', n], ['timestamp', n], ['duration', dur], ['offset', off]];
    map.forEach(function (kv) {
      out = out.split('${' + kv[0] + '}').join(String(kv[1])).split('{' + kv[0] + '}').join(String(kv[1]));
    });
    var p = U.zoned(startMs, tz);
    return out.split('{Y}').join(U.pad(p.y, 4)).split('{m}').join(U.pad(p.mo)).split('{d}').join(U.pad(p.d))
      .split('{H}').join(U.pad(p.h)).split('{M}').join(U.pad(p.mi)).split('{S}').join(U.pad(p.s));
  }

  function shift(url, startMs, nowMs) {
    return url + (url.indexOf('?') >= 0 ? '&' : '?') + 'utc=' + Math.floor(startMs / 1000) + '&lutc=' + Math.floor(nowMs / 1000);
  }

  function flussonic(url, startMs, endMs) {
    var s = Math.floor(startMs / 1000);
    var d = Math.max(60, Math.floor((endMs - startMs) / 1000));
    var base = beforeQ(url);
    var qi = url.indexOf('?');
    var q = qi < 0 || qi === url.length - 1 ? '' : '?' + url.substring(qi + 1);
    var dir = base.substring(0, base.lastIndexOf('/'));
    var last = base.substring(base.lastIndexOf('/') + 1);
    if (U.endsWith(last, '.m3u8')) return dir + '/' + last.substring(0, last.length - 5) + '-' + s + '-' + d + '.m3u8' + q;
    if (last === 'mpegts' || U.endsWith(last, '.ts')) return dir + '/timeshift_abs-' + s + '.ts' + q;
    return base + '/index-' + s + '-' + d + '.m3u8' + q;
  }

  function xcFromUrl(url, startMs, endMs, tz) {
    var m = XC_URL.exec(beforeQ(url));
    if (!m) return null;
    return xtream(m[1], m[2], m[3], m[4], startMs, endMs, tz);
  }

  function absolute(url, filled) { return /^https?:\/\//.test(filled) ? filled : url + filled; }

  function m3u(live, startMs, endMs, nowMs, tz) {
    nowMs = nowMs || U.now();
    tz = tz || '';
    var type = (live.catchup || '').toLowerCase();
    var src = live.catchupSource || '';
    var url = live.url;
    switch (type) {
      case 'append': return url + fill(src, startMs, endMs, nowMs, tz);
      case 'default': return U.trim(src) ? absolute(url, fill(src, startMs, endMs, nowMs, tz)) : shift(url, startMs, nowMs);
      case 'shift': case 'timeshift': return shift(url, startMs, nowMs);
      case 'flussonic': case 'flussonic-hls': case 'flussonic-ts': case 'fs': return flussonic(url, startMs, endMs);
      case 'xc': return xcFromUrl(url, startMs, endMs, tz) || shift(url, startMs, nowMs);
      default:
        if (U.trim(src)) return absolute(url, fill(src, startMs, endMs, nowMs, tz));
        if (XC_URL.test(beforeQ(url))) return xcFromUrl(url, startMs, endMs, tz);
        return shift(url, startMs, nowMs);
    }
  }

  FA.CatchUp = { xtream: xtream, xtreamTime: xtreamTime, m3u: m3u, fill: fill, shift: shift, flussonic: flussonic, xcFromUrl: xcFromUrl, dateFormat: dateFormat };
})(typeof window !== 'undefined' ? window : global);
