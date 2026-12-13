/*
 * Screen saver after N idle minutes (never while a video plays full screen): big clock, date + Hijri date,
 * weather (Open-Meteo, free, no key) and the day's prayer times (the mosque's Mawaqit page, else calculated),
 * moving a little every minute against burn-in. Also the sun times for the "by sun" theme.
 * Same behaviour and sources as the Android app.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U, h = U.h, t = FA.t;

  // ---------------------------------------------------------------- sun (NOAA almanac method, ±2 min)
  var Sun = {};
  function rad(d) { return d * Math.PI / 180; }
  function deg(r) { return r * 180 / Math.PI; }
  function norm(x, m) { return ((x % m) + m) % m; }

  /** UTC ms of sunrise and sunset of the UTC day containing at; null = polar day/night. */
  Sun.times = function (at, lat, lon) {
    var d = new Date(at);
    var day0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    var n = Math.round((day0 - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000) + 1;
    function ut(rising) {
      var lngHour = lon / 15;
      var tt = n + ((rising ? 6 : 18) - lngHour) / 24;
      var m = 0.9856 * tt - 3.289;
      var l = norm(m + 1.916 * Math.sin(rad(m)) + 0.020 * Math.sin(rad(2 * m)) + 282.634, 360);
      var ra = norm(deg(Math.atan(0.91764 * Math.tan(rad(l)))), 360);
      ra += Math.floor(l / 90) * 90 - Math.floor(ra / 90) * 90;
      ra /= 15;
      var sinDec = 0.39782 * Math.sin(rad(l));
      var cosDec = Math.cos(Math.asin(sinDec));
      var cosH = (Math.cos(rad(90.833)) - sinDec * Math.sin(rad(lat))) / (cosDec * Math.cos(rad(lat)));
      if (cosH > 1 || cosH < -1) return null;
      var hh = (rising ? 360 - deg(Math.acos(cosH)) : deg(Math.acos(cosH))) / 15;
      return norm(hh + ra - 0.06571 * tt - 6.622 - lngHour, 24);
    }
    var r = ut(true), s = ut(false);
    if (r == null || s == null) return null;
    if (s < r) s += 24;
    return [day0 + r * 3600000, day0 + s * 3600000];
  };
  Sun.isNight = function (at, lat, lon) {
    if (!Sun.times(at, lat, lon)) { var mo = new Date(at).getMonth(); return (lat > 0) !== (mo >= 3 && mo <= 8); }
    for (var dd = -1; dd <= 1; dd++) {
      var x = Sun.times(at + dd * 86400000, lat, lon);
      if (x && at >= x[0] && at < x[1]) return false;
    }
    return true;
  };

  var KNOWN = {
    'Europe/Berlin': [52.52, 13.40], 'Europe/Vienna': [48.21, 16.37], 'Europe/Zurich': [47.37, 8.54], 'Europe/Amsterdam': [52.37, 4.90],
    'Europe/Brussels': [50.85, 4.35], 'Europe/Paris': [48.86, 2.35], 'Europe/London': [51.51, -0.13], 'Europe/Stockholm': [59.33, 18.07],
    'Europe/Copenhagen': [55.68, 12.57], 'Europe/Oslo': [59.91, 10.75], 'Europe/Istanbul': [41.01, 28.98], 'Europe/Madrid': [40.42, -3.70],
    'Europe/Rome': [41.90, 12.50], 'Asia/Damascus': [33.51, 36.29], 'Asia/Beirut': [33.89, 35.50], 'Asia/Amman': [31.95, 35.93],
    'Asia/Baghdad': [33.31, 44.37], 'Asia/Riyadh': [24.71, 46.68], 'Asia/Dubai': [25.20, 55.27], 'Asia/Kuwait': [29.38, 47.99],
    'Asia/Qatar': [25.29, 51.53], 'Africa/Cairo': [30.04, 31.24], 'Africa/Casablanca': [33.57, -7.59], 'Africa/Tunis': [36.81, 10.18],
    'Africa/Algiers': [36.75, 3.06], 'America/New_York': [40.71, -74.01], 'America/Chicago': [41.88, -87.63],
    'America/Los_Angeles': [34.05, -118.24], 'America/Toronto': [43.65, -79.38]
  };
  Sun.zone = function () {
    var z = '';
    try { z = g.tizen && tizen.time ? tizen.time.getLocalTimezone() : ''; } catch (e) { /* not on a TV */ }
    if (!z) { try { z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e2) { /* old engine */ } }
    return z;
  };
  function okPair(lat, lon) { return typeof lat === 'number' && typeof lon === 'number' && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180; }
  /**
   * Place for the sun times: a city / coordinates chosen in the settings (sunLat/sunLon, synced), else automatic:
   * the place of this TV's internet address (sunIp, local, renewed once a day), else the time zone
   * (city table, else latitude 50° and the zone's longitude).
   */
  Sun.place = function () {
    var s = FA.Store.s, ip = s.sunIp;
    if (okPair(s.sunLat, s.sunLon)) return [s.sunLat, s.sunLon];
    if (ip && okPair(ip.lat, ip.lon)) return [ip.lat, ip.lon];
    return KNOWN[Sun.zone()] || [50, -new Date().getTimezoneOffset() / 60 * 15];
  };
  Sun.auto = function () { var s = FA.Store.s; return !okPair(s.sunLat, s.sunLon); };
  /** Name shown for the place: the chosen city, the city of the internet address, or '' (coordinates / time zone). */
  Sun.placeName = function () {
    var s = FA.Store.s;
    if (!Sun.auto()) return s.sunCity || '';
    return s.sunIp && okPair(s.sunIp.lat, s.sunIp.lon) ? s.sunIp.city || '' : '';
  };
  /** Automatic place from the internet address (the app's own server asks Cloudflare; nothing is stored there). */
  Sun.refreshIp = function (force) {
    var s = FA.Store.s, ip = s.sunIp;
    if (!FA.DASH_URL || (!force && ip && U.now() - (ip.at || 0) < 24 * 3600000)) return Promise.resolve(ip || null);
    return FA.Net.get(FA.DASH_URL.replace(/\/$/, '') + '/v1/geo', { timeout: 10000 }).then(function (txt) {
      var o = JSON.parse(txt);
      if (!okPair(o.lat, o.lon)) return null;
      var n = { lat: o.lat, lon: o.lon, city: String(o.city || o.region || ''), at: U.now() };
      var moved = !ip || Math.abs(ip.lat - n.lat) > 0.05 || Math.abs(ip.lon - n.lon) > 0.05;
      FA.Store.update({ sunIp: n });
      if (moved && Sun.auto()) { if (FA.SaverData) FA.SaverData.reset(); if (FA.Theme) FA.Theme.apply(); }
      return n;
    }).then(null, function (e) { if (FA.Log) FA.Log.w('sun', 'place from the internet address: ' + (e && e.message)); return null; });
  };
  /** Cities by name (Open-Meteo geocoding, free, no key): [{ name, where, lat, lon }]. */
  Sun.search = function (name, lang) {
    var q = U.trim(String(name || ''));
    if (q.length < 2) return Promise.resolve([]);
    return FA.Net.get('https://geocoding-api.open-meteo.com/v1/search?count=8&format=json&language=' + (lang || 'en') + '&name=' + encodeURIComponent(q), { timeout: 15000 }).then(function (txt) {
      return Sun.parseSearch(txt);
    });
  };
  Sun.parseSearch = function (txt) {
    var o = typeof txt === 'string' ? JSON.parse(txt) : txt;
    return ((o && o.results) || []).filter(function (r) { return okPair(r.latitude, r.longitude) && r.name; }).map(function (r) {
      return { name: r.name, where: [r.admin1, r.country].filter(function (x) { return x && x !== r.name; }).join(', '), lat: Math.round(r.latitude * 1e4) / 1e4, lon: Math.round(r.longitude * 1e4) / 1e4 };
    });
  };
  FA.Sun = Sun;

  // ---------------------------------------------------------------- data (cached)
  var weather = null, prayers = null;
  var Data = {};
  Data.reset = function () { weather = null; prayers = null; };

  Data.weather = function (lat, lon) {
    if (weather && U.now() - weather.at < 30 * 60000) return Promise.resolve(weather);
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat.toFixed(4) + '&longitude=' + lon.toFixed(4) +
      '&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2';
    return FA.Net.get(url, { timeout: 15000 }).then(function (txt) {
      var o = JSON.parse(txt), c = o.current, d = o.daily;
      weather = { temp: c.temperature_2m, code: c.weather_code, max: d.temperature_2m_max[0], min: d.temperature_2m_min[0], tMax: d.temperature_2m_max[1], tMin: d.temperature_2m_min[1], tCode: d.weather_code[1], at: U.now() };
      return weather;
    }, function (e) { FA.Log.w('saver', 'weather', e); return null; });
  };

  function dayOfYear() { var d = new Date(); return d.getFullYear() * 1000 + Math.floor((d - new Date(d.getFullYear(), 0, 1)) / 86400000); }

  /** Mosque page: its configuration is JSON in the page: "times":["05:40",…] and "shuruq":"07:51". */
  Data.parseMawaqit = function (html) {
    var m = /"times"\s*:\s*\[([^\]]+)]/.exec(html);
    if (!m) return null;
    var times = m[1].split(',').map(function (x) { return U.trim(x).replace(/^"|"$/g, ''); }).filter(function (x) { return /^\d{1,2}:\d{2}$/.test(x); });
    if (times.length < 5) return null;
    var sh = /"shuruq"\s*:\s*"(\d{1,2}:\d{2})"/.exec(html);
    return [times[0], sh ? sh[1] : '', times[1], times[2], times[3], times[4]];
  };

  Data.prayers = function (lat, lon) {
    var today = dayOfYear();
    if (prayers && prayers.day === today) return Promise.resolve(prayers);
    var url = U.trim(FA.Store.s.mawaqitUrl || '');
    var mawaqit = /^https?:\/\//i.test(url) ? FA.Net.get(url, { timeout: 15000 }).then(function (html) {
      var x = Data.parseMawaqit(html);
      return x ? { times: x, source: 'Mawaqit', day: today } : null;
    }, function (e) { FA.Log.w('saver', 'mawaqit', e); return null; }) : Promise.resolve(null);
    return mawaqit.then(function (p) {
      if (p) return p;
      // calculated (Aladhan, method of the Turkish Diyanet, common in Germany)
      return FA.Net.get('https://api.aladhan.com/v1/timings/' + Math.floor(U.now() / 1000) + '?latitude=' + lat.toFixed(4) + '&longitude=' + lon.toFixed(4) + '&method=13', { timeout: 15000 }).then(function (txt) {
        var tm = JSON.parse(txt).data.timings;
        return { times: ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map(function (k) { return String(tm[k]).substring(0, 5); }), source: 'Aladhan', day: today };
      }, function (e) { FA.Log.w('saver', 'aladhan', e); return null; });
    }).then(function (p) { if (p) prayers = p; return p; });
  };

  /** WMO weather code → symbol */
  Data.icon = function (code, night) {
    if (code === 0) return night ? '🌙' : '☀️';
    if (code === 1 || code === 2) return night ? '☁️' : '🌤️';
    if (code === 3) return '☁️';
    if (code === 45 || code === 48) return '🌫️';
    if (code >= 51 && code <= 57) return '🌦️';
    if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return '🌧️';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return '❄️';
    if (code >= 95 && code <= 99) return '⛈️';
    return '🌡️';
  };

  var HIJRI_AR = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
  var HIJRI_EN = ['Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Akhirah', 'Rajab', 'Shaban', 'Ramadan', 'Shawwal', 'Dhu al-Qadah', 'Dhu al-Hijjah'];
  /** Hijri date: the engine's Umm al-Qura calendar when it has one, else the tabular (civil) calendar. */
  Data.hijri = function (ms) {
    var lang = FA.I18n.lang;
    try {
      var f = new Intl.DateTimeFormat((lang === 'ar' ? 'ar' : lang) + '-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' });
      if (f.resolvedOptions().calendar && f.resolvedOptions().calendar.indexOf('islamic') === 0) return f.format(new Date(ms));
    } catch (e) { /* no Intl calendars */ }
    var jd = Math.floor(ms / 86400000 + 2440587.5 + 0.5);
    var l = jd - 1948440 + 10632;
    var n = Math.floor((l - 1) / 10631);
    l = l - 10631 * n + 354;
    var j = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) + Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
    l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
    var mo = Math.floor((24 * l) / 709), d = l - Math.floor((709 * mo) / 24), y = 30 * n + j - 30;
    return d + ' ' + (lang === 'ar' ? HIJRI_AR : HIJRI_EN)[mo - 1] + ' ' + y;
  };
  FA.SaverData = Data;

  // ---------------------------------------------------------------- the screen saver layer
  var Saver = {};
  var layer = null, tickT = null, loadT = null, shift = 0;
  Saver.isOpen = function () { return !!layer; };

  Saver.open = function () {
    if (layer) return;
    if (FA.Player.req && FA.Player.rect) FA.Player.stop(); // live preview behind it
    var clock = h('div.sv-clock'), date = h('div.sv-date'), hij = h('div.sv-hijri');
    var wBox = h('div.sv-card.sv-w'), pBox = h('div.sv-card.sv-p'), next = h('div.sv-next');
    var cards = h('div.sv-cards', wBox, pBox);
    var inner = h('div.sv-inner', clock, date, hij, cards, next);
    var el = h('div.saver', inner, h('div.sv-brand', { text: 'FA IPTV' }));
    var w = null, p = null;
    shift = 0;
    function draw() {
      var now = new Date();
      clock.textContent = U.hhmm(now.getTime(), FA.Store.s.clock24).replace(/ (AM|PM)$/, '');
      date.textContent = U.fmtDate(now.getTime(), 'long');
      date.setAttribute('dir', 'auto');
      hij.textContent = Data.hijri(now.getTime());
      hij.setAttribute('dir', 'auto');
      U.clear(wBox);
      wBox.style.display = w ? '' : 'none';
      if (w) {
        var night = now.getHours() < 6 || now.getHours() > 19;
        wBox.appendChild(h('div.big', U.iso(Data.icon(w.code, night) + '  ' + Math.round(w.temp) + '°', 'ltr')));
        wBox.appendChild(h('div.sm', U.iso('↑ ' + Math.round(w.max) + '°   ↓ ' + Math.round(w.min) + '°', 'ltr')));
        wBox.appendChild(h('div.xs', t('saver_tomorrow') + '  ', U.iso(Data.icon(w.tCode) + '  ' + Math.round(w.tMax) + '° / ' + Math.round(w.tMin) + '°', 'ltr')));
      }
      U.clear(pBox); next.textContent = '';
      pBox.style.display = p ? '' : 'none';
      if (p) {
        var names = ['pr_fajr', 'pr_sunrise', 'pr_dhuhr', 'pr_asr', 'pr_maghrib', 'pr_isha'].map(function (k) { return t(k); });
        var mins = now.getHours() * 60 + now.getMinutes();
        var nextI = -1;
        for (var i = 0; i < 6; i++) {
          if (i === 1 || !p.times[i]) continue;
          var hm = p.times[i].split(':');
          if (+hm[0] * 60 + +hm[1] > mins) { nextI = i; break; }
        }
        p.times.forEach(function (tm, i) {
          if (!tm) return;
          pBox.appendChild(h('div.pr' + (i === nextI ? '.next' : ''), h('div.n', { text: names[i] }), h('div.t', { text: tm })));
        });
        if (nextI >= 0) {
          var hm2 = p.times[nextI].split(':');
          var left = +hm2[0] * 60 + +hm2[1] - mins;
          next.textContent = t('saver_next_prayer', names[nextI], Math.floor(left / 60) + ':' + U.pad(left % 60));
        }
      }
      var dx = [0, 14, 28, 14, 0, -14, -28, -14][shift % 8], dy = [0, -10, 0, 10][shift % 4];
      inner.style.transform = inner.style.webkitTransform = 'translate(' + dx * 2 + 'px,' + dy * 2 + 'px)';
    }
    function load() {
      var pl = Sun.place();
      if (FA.Store.s.saverWeather) Data.weather(pl[0], pl[1]).then(function (x) { w = x; if (layer) draw(); });
      if (FA.Store.s.saverPrayer) Data.prayers(pl[0], pl[1]).then(function (x) { p = x; if (layer) draw(); });
    }
    layer = {
      el: el,
      // any key closes it; that first press does nothing else
      key: function () { Saver.close(); return true; }
    };
    FA.UI.openLayer(layer);
    draw();
    load();
    var lastMin = new Date().getMinutes();
    tickT = setInterval(function () {
      var m = new Date().getMinutes();
      if (m !== lastMin) { lastMin = m; shift++; }
      draw();
    }, 1000);
    loadT = setInterval(load, 15 * 60000);
    FA.Log.i('saver', 'on');
  };

  Saver.close = function () {
    if (!layer) return;
    clearInterval(tickT); clearInterval(loadT);
    var l = layer;
    layer = null;
    FA.UI.closeLayer(l);
  };

  /** Checks idle time; never while a film / channel plays full screen. */
  Saver.check = function () {
    var m = FA.Store.s.saverMin;
    if (!m || layer || !FA.App) return;
    var top = FA.UI.top();
    if (top && top.isPlayer) return;
    if (U.now() - FA.App.lastInput() > m * 60000) Saver.open();
  };

  Saver.isOpen = function () { return !!layer; };

  FA.Saver = Saver;
})(typeof window !== 'undefined' ? window : global);
