/*
 * FA IPTV for Samsung Tizen TV — small helpers shared by every module.
 * ES5 on purpose: Tizen 3.0 (2017 TVs) runs a Chromium 47 web engine.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};

  var U = {};

  U.now = function () { return Date.now(); };

  U.extend = function (dst) {
    for (var i = 1; i < arguments.length; i++) {
      var src = arguments[i];
      if (!src) continue;
      for (var k in src) if (Object.prototype.hasOwnProperty.call(src, k)) dst[k] = src[k];
    }
    return dst;
  };

  U.clone = function (o) { return o == null ? o : JSON.parse(JSON.stringify(o)); };

  U.uuid = function () {
    var s = '';
    for (var i = 0; i < 32; i++) {
      var r = Math.floor(Math.random() * 16);
      if (i === 12) r = 4;
      else if (i === 16) r = (r & 3) | 8;
      s += r.toString(16);
      if (i === 7 || i === 11 || i === 15 || i === 19) s += '-';
    }
    return s;
  };

  U.trim = function (s) { return s == null ? '' : String(s).replace(/^[\s﻿\xA0]+|[\s﻿\xA0]+$/g, ''); };
  U.startsWith = function (s, p) { return s.lastIndexOf(p, 0) === 0; };
  U.endsWith = function (s, p) { return s.length >= p.length && s.indexOf(p, s.length - p.length) !== -1; };
  U.startsWithI = function (s, p) { return U.startsWith(s.toLowerCase(), p.toLowerCase()); };
  U.endsWithI = function (s, p) { return U.endsWith(s.toLowerCase(), p.toLowerCase()); };
  U.pad = function (n, w) { n = String(n); while (n.length < (w || 2)) n = '0' + n; return n; };
  U.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  U.toInt = function (v) { var n = parseFloat(v); return isNaN(n) ? 0 : Math.floor(n); };
  U.ifBlank = function (s, d) { return (s == null || U.trim(s) === '') ? d : s; };

  /** Java String.hashCode as hex (stable ids identical to the Android app). */
  U.javaHash = function (s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(16);
  };

  U.esc = function (s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  U.distinctBy = function (list, key) {
    var seen = {}, out = [];
    for (var i = 0; i < list.length; i++) {
      var k = key(list[i]);
      if (seen['$' + k]) continue;
      seen['$' + k] = 1;
      out.push(list[i]);
    }
    return out;
  };

  U.groupBy = function (list, key) {
    var m = {};
    for (var i = 0; i < list.length; i++) {
      var k = key(list[i]);
      (m[k] || (m[k] = [])).push(list[i]);
    }
    return m;
  };

  U.indexBy = function (list, key) {
    var m = {};
    for (var i = 0; i < list.length; i++) m[key(list[i])] = list[i];
    return m;
  };

  U.debounce = function (fn, ms) {
    var t = null;
    var d = function () {
      var self = this, args = arguments;
      clearTimeout(t);
      t = setTimeout(function () { t = null; fn.apply(self, args); }, ms);
    };
    d.cancel = function () { clearTimeout(t); t = null; };
    return d;
  };

  /** Tiny event emitter. */
  U.Emitter = function () { this._h = {}; };
  U.Emitter.prototype.on = function (ev, fn) { (this._h[ev] || (this._h[ev] = [])).push(fn); return this; };
  U.Emitter.prototype.off = function (ev, fn) {
    var l = this._h[ev]; if (!l) return this;
    for (var i = l.length - 1; i >= 0; i--) if (l[i] === fn) l.splice(i, 1);
    return this;
  };
  U.Emitter.prototype.emit = function (ev) {
    var l = this._h[ev]; if (!l) return;
    var args = Array.prototype.slice.call(arguments, 1);
    l = l.slice();
    for (var i = 0; i < l.length; i++) { try { l[i].apply(null, args); } catch (e) { if (FA.Log) FA.Log.e('emit', ev, e); } }
  };

  /** Search normalisation identical to the Android app: lower case, no diacritics/tashkeel, unified alef/ta marbuta/ya. */
  U.norm = function (s) {
    s = String(s || '').toLowerCase();
    if (s.normalize) s = s.normalize('NFD');
    return s.replace(/[̀-ًͯ-ٰٟـ]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  };

  /** true when the text starts with Arabic/Hebrew letters (for per-item direction). */
  U.isRtlText = function (s) {
    var m = /[A-Za-z֐-ࣿ]/.exec(s || '');
    return !!m && /[֐-ࣿ]/.test(m[0]);
  };

  // ---------------------------------------------------------------- time zones
  var dtfCache = {};
  /** Wall clock parts of epoch ms in an IANA zone ("" = device zone). Falls back to the device zone. */
  U.zoned = function (ms, tz) {
    if (tz) {
      try {
        var f = dtfCache[tz] || (dtfCache[tz] = new Intl.DateTimeFormat('en-US', {
          timeZone: tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', second: '2-digit'
        }));
        var m = /(\d+)\/(\d+)\/(\d+),?\s+(\d+):(\d+):(\d+)/.exec(f.format(new Date(ms)));
        if (m) return { y: +m[3], mo: +m[1], d: +m[2], h: (+m[4]) % 24, mi: +m[5], s: +m[6] };
      } catch (e) { /* unknown zone: device zone below */ }
    }
    var d = new Date(ms);
    return { y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), mi: d.getMinutes(), s: d.getSeconds() };
  };

  /** Epoch ms for a wall clock time "yyyy-MM-dd HH:mm:ss" in zone tz ("" = UTC, like the Android app). */
  U.parseZoned = function (text, tz) {
    var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(U.trim(text));
    if (!m) return null;
    var guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    if (!tz) return guess;
    // two passes are enough for every real zone offset (also around DST changes)
    var t = guess;
    for (var i = 0; i < 2; i++) {
      var p = U.zoned(t, tz);
      var asUtc = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
      t += guess - asUtc;
    }
    return t;
  };

  // ---------------------------------------------------------------- formatting
  U.hhmm = function (ms, h24) {
    var d = new Date(ms);
    var h = d.getHours(), m = U.pad(d.getMinutes());
    if (h24 === false) { var ap = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12; return h + ':' + m + ' ' + ap; }
    return U.pad(h) + ':' + m;
  };

  U.dur = function (ms) {
    if (!(ms > 0)) ms = 0;
    var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    s = s % 60;
    return (h > 0 ? h + ':' + U.pad(m) : m) + ':' + U.pad(s);
  };

  U.dateShort = function (ms) {
    var d = new Date(ms);
    return U.pad(d.getDate()) + '.' + U.pad(d.getMonth() + 1) + '.' + d.getFullYear();
  };

  var MONTHS = { ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'] };
  var DAYS = { ar: ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
    en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    de: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'] };
  /** Date as in the Android settings: short dd.MM.yyyy | day "Mon, 30.11." | long "Monday, 30. November 2026". */
  U.fmtDate = function (ms, fmt) {
    var d = new Date(ms);
    var l = FA.I18n && MONTHS[FA.I18n.lang] ? FA.I18n.lang : 'en';
    var T = FA.I18n ? FA.I18n.t : function (k) { return k; };
    if (fmt === 'day') return T('weekday_' + d.getDay()) + ', ' + U.pad(d.getDate()) + '.' + U.pad(d.getMonth() + 1) + '.';
    if (fmt === 'long') return DAYS[l][d.getDay()] + ', ' + d.getDate() + '. ' + MONTHS[l][d.getMonth()] + ' ' + d.getFullYear();
    return U.pad(d.getDate()) + '.' + U.pad(d.getMonth() + 1) + '.' + d.getFullYear();
  };
  /** Clock with optional seconds. */
  U.clock = function (ms, h24, secs) {
    var s = U.hhmm(ms, h24);
    if (!secs) return s;
    var sec = ':' + U.pad(new Date(ms).getSeconds());
    return / (AM|PM)$/.test(s) ? s.replace(/ (AM|PM)$/, sec + ' $1') : s + sec;
  };

  U.bytes = function (n) {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(0) + ' KB';
    if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  };

  /** "Sat, 30.11." style relative day label. */
  U.dayLabel = function (ms) {
    var d = new Date(ms), today = new Date();
    var diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
    var T = FA.I18n ? FA.I18n.t : function (k) { return k; };
    if (diff === 0) return T('day_today');
    if (diff === -1) return T('day_yesterday');
    if (diff === 1) return T('day_tomorrow');
    return T('weekday_' + d.getDay()) + ' ' + U.pad(d.getDate()) + '.' + U.pad(d.getMonth() + 1) + '.';
  };

  // ---------------------------------------------------------------- DOM
  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /** h('div.cls#id', {attrs}, children...) */
  U.h = function (spec, attrs) {
    var m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(spec) || [];
    var el = document.createElement(m[1] || 'div');
    var rest = m[2] || '';
    rest.replace(/([.#])([\w-]+)/g, function (_, t, v) { if (t === '.') el.classList.add(v); else el.id = v; return ''; });
    var start = 1;
    if (attrs && typeof attrs === 'object' && !(attrs instanceof Node) && !(attrs instanceof Array)) {
      start = 2;
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
        var v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'text') el.textContent = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k === 'style' && typeof v === 'object') U.extend(el.style, v);
        else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.substring(2), v);
        else if (k === 'cls') el.className += ' ' + v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (var i = start; i < arguments.length; i++) U.append(el, arguments[i]);
    return el;
  };

  U.append = function (el, c) {
    if (c == null || c === false) return el;
    if (c instanceof Array) { for (var i = 0; i < c.length; i++) U.append(el, c[i]); return el; }
    if (typeof c === 'string' || typeof c === 'number') el.appendChild(document.createTextNode(String(c)));
    else el.appendChild(c);
    return el;
  };

  U.clear = function (el) { while (el && el.firstChild) el.removeChild(el.firstChild); return el; };
  /** Text run with its own direction (dir: 'ltr' for times, default auto for names/titles). */
  U.iso = function (text, dir) { return U.h('span.iso', { dir: dir || 'auto', text: text == null ? '' : String(text) }); };
  U.remove = function (el) { if (el && el.parentNode) el.parentNode.removeChild(el); };

  /** Image with a lazy load and a letter fallback (broken provider logos are very common). */
  var shown = {};
  U.img = function (src, cls, fallbackText) {
    var box = U.h('div.img' + (cls ? '.' + cls : ''));
    var letter = U.h('span.img-letter', { text: (U.trim(fallbackText || '').charAt(0) || '').toUpperCase() });
    box.appendChild(letter);
    if (src && /^https?:\/\//i.test(src)) {
      var im = new Image();
      var url = FA.Images ? FA.Images.src(src) : src;
      // a logo / poster that was shown before appears at once (no fade again when a row or card is redrawn)
      if (shown[url]) box.classList.add('loaded', 'now');
      im.onload = function () { shown[url] = 1; box.classList.add('loaded'); };
      im.onerror = function () { U.remove(im); };
      im.src = url;
      box.appendChild(im);
    }
    return box;
  };

  /** Moving text for long names while focused (marquee in both reading directions). */
  /* No CSS variables / keyframe tricks: Chromium 47 has no custom properties, so the loop runs in JS. */
  U.marquee = function (el, on) {
    if (!el) return;
    var inner = el.firstElementChild;
    if (el._mq) { clearTimeout(el._mq); el._mq = null; }
    if (!inner) return;
    if (!on) { inner.style.transition = 'none'; inner.style.transform = ''; return; }
    var over = inner.scrollWidth - el.clientWidth;
    if (over <= 4 || !el.clientWidth) return;
    // the direction the browser chose for dir="auto" (first strong letter), so the text always moves the way it
    // is read: Arabic towards the right, Latin towards the left, whatever the language of the menus
    var dir = '';
    try { dir = g.getComputedStyle ? g.getComputedStyle(el).direction : ''; } catch (e) { dir = ''; }
    var rtl = dir ? dir === 'rtl' : U.isRtlText(inner.textContent);
    var secs = Math.max(3, over / 45);
    var step = function (out) {
      inner.style.transition = out ? 'transform ' + secs + 's linear' : 'none';
      inner.style.transform = out ? 'translateX(' + (rtl ? over : -over) + 'px)' : '';
      el._mq = setTimeout(function () { step(!out); }, out ? secs * 1000 + 1400 : 1600);
    };
    el._mq = setTimeout(function () { step(true); }, 900);
  };

  /** <div class="mq"><span>text</span></div> — container for U.marquee. */
  U.mq = function (text, cls) {
    return U.h('div.mq' + (cls ? '.' + cls : ''), { dir: 'auto' }, U.h('span', { text: text }));
  };

  FA.U = U;
})(typeof window !== 'undefined' ? window : global);
