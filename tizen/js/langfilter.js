/*
 * Detects the language/country code of IPTV categories ("AR | MBC", "|DE| Sport", "[EN] News", "ARABIC MOVIES")
 * so the user can keep only the languages they want. Port of data/LangFilter.kt. Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};

  var PREFIX = /^\s*[\[(|★#*•]*\s*([A-Za-z]{2,3})\s*[\])|:\-–—»\/]/;
  var STOP = ['HD', 'SD', 'FHD', 'UHD', 'VIP', 'TV', 'NEW', 'ALL', 'VOD', 'PPV', 'THE', 'TOP', 'BEST', 'HQ', 'LQ', 'ONE', 'XXX', 'MIX', 'KID', 'KIDS', 'BEIN', 'OSN', 'MBC', 'NBA', 'NFL', 'UFC', 'WWE', 'DAZN', 'SKY', 'BBC', 'ART', 'RAW', 'HEVC', 'LIVE', '4K', '8K'];
  var WORDS = [
    ['ARABIC', 'AR'], ['ARAB', 'AR'], ['عربي', 'AR'], ['العربية', 'AR'],
    ['GERMAN', 'DE'], ['DEUTSCH', 'DE'], ['GERMANY', 'DE'],
    ['ENGLISH', 'EN'], ['TURKISH', 'TR'], ['TURKEY', 'TR'], ['TÜRK', 'TR'],
    ['FRENCH', 'FR'], ['FRANCE', 'FR'], ['ITALIAN', 'IT'], ['ITALY', 'IT'], ['ITALIA', 'IT'],
    ['SPANISH', 'ES'], ['SPAIN', 'ES'], ['ESPAÑA', 'ES'], ['PORTUGAL', 'PT'], ['BRAZIL', 'BR'],
    ['KURDISH', 'KU'], ['KURD', 'KU'], ['PERSIAN', 'IR'], ['IRAN', 'IR'], ['AFGHAN', 'AF'],
    ['INDIA', 'IN'], ['HINDI', 'IN'], ['PAKISTAN', 'PK'], ['URDU', 'PK'],
    ['DUTCH', 'NL'], ['NETHERLANDS', 'NL'], ['POLAND', 'PL'], ['POLSKA', 'PL'], ['RUSSIA', 'RU'], ['RUSSIAN', 'RU'],
    ['GREECE', 'GR'], ['GREEK', 'GR'], ['ALBANIA', 'AL'], ['BALKAN', 'EXYU'], ['EX-YU', 'EXYU'],
    ['SWEDEN', 'SE'], ['NORWAY', 'NO'], ['DENMARK', 'DK'], ['FINLAND', 'FI'],
    ['UK', 'UK'], ['USA', 'US'], ['CANADA', 'CA'], ['AFRICA', 'AFR'], ['LATINO', 'LAT']
  ];
  // "not a letter" without \p{L} (no Unicode property escapes in old engines): Latin, Latin-1/Ext, Greek, Cyrillic, Arabic
  var NL = '[^A-Za-zÀ-ɏͰ-ӿ؀-ۿ]';
  var WORD_RX = WORDS.map(function (w) {
    return [new RegExp('(^|' + NL + ')' + w[0].toUpperCase().replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&') + '(' + NL + '|$)'), w[1]];
  });

  function code(name) {
    var m = PREFIX.exec(name);
    if (m) { var c = m[1].toUpperCase(); if (STOP.indexOf(c) < 0) return c; }
    var up = String(name).toUpperCase();
    for (var i = 0; i < WORD_RX.length; i++) if (WORD_RX[i][0].test(up)) return WORD_RX[i][1];
    return null;
  }

  function available(l) {
    var count = {};
    l.liveCats.concat(l.movieCats, l.seriesCats).forEach(function (c) {
      var x = code(c.name);
      if (x) count[x] = (count[x] || 0) + 1;
    });
    return Object.keys(count).sort(function (a, b) { return count[b] - count[a]; }).map(function (k) { return [k, count[k]]; });
  }

  function apply(l, keep, keepUnknown) {
    if (!keep || !keep.length) return l;
    function ok(c) { var x = code(c.name); return x ? keep.indexOf(x) >= 0 : keepUnknown; }
    function ids(cats) { var m = {}; cats.forEach(function (c) { m[c.id] = 1; }); return m; }
    var lc = l.liveCats.filter(ok), mc = l.movieCats.filter(ok), sc = l.seriesCats.filter(ok);
    var li = ids(lc), mi = ids(mc), si = ids(sc);
    var series = l.series.filter(function (s) { return si[s.categoryId]; });
    var sIds = ids(series);
    var eps = {};
    Object.keys(l.m3uEpisodes || {}).forEach(function (k) { if (sIds[k]) eps[k] = l.m3uEpisodes[k]; });
    return FA.U.extend({}, l, {
      liveCats: lc, live: l.live.filter(function (c) { return li[c.categoryId]; }),
      movieCats: mc, movies: l.movies.filter(function (m) { return mi[m.categoryId]; }),
      seriesCats: sc, series: series, m3uEpisodes: eps
    });
  }

  FA.LangFilter = { code: code, available: available, apply: apply };
})(typeof window !== 'undefined' ? window : global);
