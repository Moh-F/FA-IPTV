/*
 * XMLTV reader. Keeps only the wanted channels and a time window so weak TV CPUs stay responsive.
 * A forward scanner over the text (no DOMParser: a 100 MB DOM would not fit into TV memory).
 * Port of data/Xmltv.kt. Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U;

  /** "20240101123000 +0100" → epoch ms. */
  function time(s) {
    var t = U.trim(s);
    if (t.length < 12 || !/^\d{12}/.test(t)) return null;
    var sec = t.length >= 14 && /\d/.test(t.charAt(12)) ? parseInt(t.substring(12, 14), 10) : 0;
    var ms = Date.UTC(+t.substring(0, 4), +t.substring(4, 6) - 1, +t.substring(6, 8), +t.substring(8, 10), +t.substring(10, 12), sec);
    var sp = t.indexOf(' ');
    var tz = sp < 0 ? '' : U.trim(t.substring(sp + 1));
    if (tz.length === 5 && (tz.charAt(0) === '+' || tz.charAt(0) === '-')) {
      var off = (parseInt(tz.substring(1, 3), 10) * 60 + parseInt(tz.substring(3, 5), 10)) * 60000;
      ms -= tz.charAt(0) === '+' ? off : -off;
    }
    return ms;
  }

  function decode(s) {
    return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&#x([0-9a-f]+);/gi, function (_, h) { return String.fromCharCode(parseInt(h, 16)); })
      .replace(/&#(\d+);/g, function (_, d) { return String.fromCharCode(parseInt(d, 10)); })
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  }

  function attr(tag, name) {
    var m = new RegExp('\\s' + name + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')').exec(tag);
    return m ? decode(m[2] != null ? m[2] : m[3]) : null;
  }

  function inner(block, name) {
    var m = new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>').exec(block);
    return m ? U.trim(decode(m[1])) : '';
  }

  /** wanted: list of channel ids (case-insensitive). Returns { lowercaseId: [programme…] } sorted by start. */
  function parse(text, wanted, fromMs, toMs) {
    var want = {};
    wanted.forEach(function (w) { if (w) want[String(w).toLowerCase()] = 1; });
    var out = {};
    var pos = 0;
    for (;;) {
      var st = text.indexOf('<programme', pos);
      if (st < 0) break;
      var gt = text.indexOf('>', st);
      if (gt < 0) break;
      var end = text.indexOf('</programme>', gt);
      var selfClose = text.charAt(gt - 1) === '/';
      var tag = text.substring(st, gt);
      pos = selfClose ? gt + 1 : (end < 0 ? text.length : end + 12);
      var c = attr(tag, 'channel');
      if (!c) continue;
      c = c.toLowerCase();
      if (!want[c]) continue;
      var s = time(attr(tag, 'start') || ''), e = time(attr(tag, 'stop') || '');
      if (s == null || e == null || e <= fromMs || s >= toMs) continue;
      var body = selfClose || end < 0 ? '' : text.substring(gt + 1, end);
      (out[c] || (out[c] = [])).push({ start: s, end: e, title: inner(body, 'title'), desc: inner(body, 'desc').substring(0, 400), hasArchive: false });
    }
    Object.keys(out).forEach(function (k) { out[k].sort(function (a, b) { return a.start - b.start; }); });
    return out;
  }

  FA.Xmltv = { parse: parse, time: time };
})(typeof window !== 'undefined' ? window : global);
