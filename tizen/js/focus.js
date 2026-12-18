/*
 * Remote-control navigation: key names, long press on OK, and focus zones
 *  - Group: any focusable children (.f), moves geometrically (works in RTL and LTR alike)
 *  - List:  virtual vertical list (thousands of channels stay smooth on 2017 TVs)
 *  - Grid:  virtual poster grid
 *  - Zones: moves between zones of a screen by geometry, remembers the cursor inside every zone
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U;

  // ---------------------------------------------------------------- keys
  var CODES = {
    37: 'left', 38: 'up', 39: 'right', 40: 'down', 13: 'ok', 10009: 'back', 27: 'back', 8: 'back',
    415: 'play', 19: 'pause', 10252: 'playpause', 413: 'stop', 417: 'ff', 412: 'rw',
    427: 'chup', 428: 'chdown', 33: 'chup', 34: 'chdown',
    457: 'info', 403: 'red', 404: 'green', 405: 'yellow', 406: 'blue',
    10135: 'menu', 93: 'menu', 458: 'guide', 10073: 'chlist', 10190: 'prech', 10182: 'exit',
    65376: 'done', 65385: 'cancel', 10232: 'prevtrack', 10233: 'nexttrack', 10221: 'caption'
  };
  for (var d = 0; d <= 9; d++) { CODES[48 + d] = String(d); CODES[96 + d] = String(d); }

  /** Remote keys that must be registered on Tizen to reach the app. */
  var TIZEN_KEYS = ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop', 'MediaFastForward', 'MediaRewind',
    'ChannelUp', 'ChannelDown', 'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue', 'Info', 'Tools',
    'Guide', 'ChannelList', 'PreviousChannel', 'Caption', 'MediaTrackPrevious', 'MediaTrackNext',
    '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

  function registerKeys() {
    try {
      if (g.tizen && tizen.tvinputdevice) {
        var supported = tizen.tvinputdevice.getSupportedKeys().map(function (k) { return k.name; });
        TIZEN_KEYS.forEach(function (k) {
          if (supported.indexOf(k) >= 0) { try { tizen.tvinputdevice.registerKey(k); } catch (e) { /* ignore */ } }
        });
      }
    } catch (e) { FA.Log.w('keys', 'register failed', e); }
  }

  function isDir(k) { return k === 'left' || k === 'right' || k === 'up' || k === 'down'; }

  // ---------------------------------------------------------------- geometry
  function rectOf(el) {
    var r = el.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  }
  function visible(el) {
    if (!el || !el.offsetParent && el !== document.body) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  /** Score of candidate rect c when moving in dir from rect a (lower is better, null = not in that direction). */
  function score(a, c, dir) {
    var main, cross;
    if (dir === 'left') { if (c.r > a.l + 2 && c.cx >= a.cx) return null; main = a.l - c.r; cross = overlap(a.t, a.b, c.t, c.b) ? 0 : Math.abs(a.cy - c.cy); }
    else if (dir === 'right') { if (c.l < a.r - 2 && c.cx <= a.cx) return null; main = c.l - a.r; cross = overlap(a.t, a.b, c.t, c.b) ? 0 : Math.abs(a.cy - c.cy); }
    else if (dir === 'up') { if (c.b > a.t + 2 && c.cy >= a.cy) return null; main = a.t - c.b; cross = overlap(a.l, a.r, c.l, c.r) ? 0 : Math.abs(a.cx - c.cx); }
    else { if (c.t < a.b - 2 && c.cy <= a.cy) return null; main = c.t - a.b; cross = overlap(a.l, a.r, c.l, c.r) ? 0 : Math.abs(a.cx - c.cx); }
    if (main < 0) main = 0;
    var align;
    if (dir === 'left' || dir === 'right') align = Math.abs(a.cy - c.cy);
    else if (cross === 0 && (c.r - c.l) < (a.r - a.l) * 0.7) {
      // a wide item (a field) above a row of buttons: go to the button at the reading start, not the one under the middle
      var rtl = document.documentElement.dir === 'rtl';
      align = rtl ? Math.abs(a.r - c.r) : Math.abs(a.l - c.l);
    } else align = Math.abs(a.cx - c.cx);
    return main + cross * 3 + align * 0.15;
  }
  function overlap(a1, a2, b1, b2) { return Math.min(a2, b2) - Math.max(a1, b1) > 4; }

  function best(fromRect, cands, dir, rectFn) {
    var bestEl = null, bestS = Infinity;
    for (var i = 0; i < cands.length; i++) {
      var s = score(fromRect, rectFn(cands[i]), dir);
      if (s != null && s < bestS) { bestS = s; bestEl = cands[i]; }
    }
    return bestEl;
  }

  function nearest(fromRect, cands, rectFn) {
    var bestEl = null, bestD = Infinity;
    for (var i = 0; i < cands.length; i++) {
      var c = rectFn(cands[i]);
      var dd = Math.pow(c.cx - fromRect.cx, 2) + Math.pow(c.cy - fromRect.cy, 2);
      if (dd < bestD) { bestD = dd; bestEl = cands[i]; }
    }
    return bestEl;
  }

  /** Scrolls the nearest scrollable parent (up to stop) so el is inside with a margin. */
  function reveal(el, stop, margin) {
    margin = margin == null ? 40 : margin;
    var p = el.parentNode;
    while (p && p !== document.body) {
      var st = g.getComputedStyle(p);
      var oy = st.overflowY, ox = st.overflowX;
      if ((oy === 'auto' || oy === 'scroll' || oy === 'hidden') && p.scrollHeight > p.clientHeight + 1) {
        var pr = p.getBoundingClientRect(), er = el.getBoundingClientRect();
        if (er.top < pr.top + margin) p.scrollTop -= (pr.top + margin - er.top);
        else if (er.bottom > pr.bottom - margin) p.scrollTop += (er.bottom - (pr.bottom - margin));
      }
      if ((ox === 'auto' || ox === 'scroll' || ox === 'hidden') && p.scrollWidth > p.clientWidth + 1) {
        var pr2 = p.getBoundingClientRect(), er2 = el.getBoundingClientRect();
        if (er2.left < pr2.left + margin) p.scrollLeft -= (pr2.left + margin - er2.left);
        else if (er2.right > pr2.right - margin) p.scrollLeft += (er2.right - (pr2.right - margin));
      }
      if (p === stop) break;
      p = p.parentNode;
    }
  }

  // ---------------------------------------------------------------- tips (button names)
  var tipEl = null;
  function tip(el) {
    if (!tipEl) { tipEl = U.h('div.tip'); document.getElementById('layers').appendChild(tipEl); }
    var text = el && el.getAttribute('data-tip');
    if (!text || !FA.Store.s.showTips) { tipEl.style.display = 'none'; return; }
    tipEl.textContent = text;
    tipEl.style.display = 'block';
    var r = rectOf(el), sc = FA.App ? FA.App.scale : 1;
    var w = tipEl.offsetWidth;
    var left = (r.cx / sc) - w / 2;
    tipEl.style.left = U.clamp(left, 8, 1912 - w) + 'px';
    tipEl.style.top = ((r.b / sc) + 10) + 'px';
  }

  // ---------------------------------------------------------------- base
  /** Starts / stops every moving text (.mq) of a row: name, programme, hint and value all scroll while focused. */
  function marqueeAll(el, on) {
    if (!el) return;
    if (el.classList.contains('mq')) U.marquee(el, on);
    U.$$('.mq', el).forEach(function (m) { U.marquee(m, on); });
  }
  function setFocusEl(old, el) {
    if (old && old !== el) { old.classList.remove('focus'); marqueeAll(old, false); }
    if (el) {
      el.classList.add('focus');
      marqueeAll(el, true);
      tip(el);
    } else tip(null);
  }

  // ---------------------------------------------------------------- Group
  /**
   * opts: { el, onOk(el), onLong(el), onFocus(el), sel: '.f', keep: true, rows: false }
   * rows: left/right stay on the same row (no diagonal step to the row below/above), so at the row's start
   *       the key leaves the group at once (e.g. straight to the side bar)
   * Children can have data-ok handlers via el._ok function.
   */
  function Group(opts) {
    this.el = opts.el;
    this.opts = opts;
    this.cur = null;
    this.active = false;
  }
  Group.prototype.items = function () {
    return U.$$(this.opts.sel || '.f', this.el).filter(function (e) { return !e.classList.contains('disabled') && visible(e); });
  };
  Group.prototype.isEmpty = function () { return this.items().length === 0; };
  Group.prototype.zoneRect = function () { return rectOf(this.el); };
  Group.prototype.rect = function () { return this.cur && visible(this.cur) ? rectOf(this.cur) : rectOf(this.el); };
  Group.prototype.focus = function (fromRect, el) {
    var items = this.items();
    if (!items.length) return false;
    var target = el && items.indexOf(el) >= 0 ? el :
      (this.cur && items.indexOf(this.cur) >= 0 && this.opts.keep !== false && !this.opts.nearest) ? this.cur :
      fromRect ? nearest(fromRect, items, rectOf) : items[0];
    this.active = true;
    this.set(target);
    return true;
  };
  Group.prototype.set = function (el) {
    var old = this.cur;
    this.cur = el;
    setFocusEl(old, el);
    if (el) {
      reveal(el, this.el, this.opts.margin);
      if (this.opts.onFocus) this.opts.onFocus(el);
    }
  };
  Group.prototype.blur = function () {
    this.active = false;
    if (this.cur) { this.cur.classList.remove('focus'); marqueeAll(this.cur, false); }
    tip(null);
  };
  Group.prototype.refocus = function () { if (this.active) this.focus(null, this.cur); };
  Group.prototype.key = function (k) {
    var items = this.items();
    if (!this.cur || items.indexOf(this.cur) < 0) { if (!items.length) return false; this.set(items[0]); if (isDir(k)) return true; }
    if (isDir(k)) {
      if (this.cur._key && this.cur._key(k)) return true;
      var from = rectOf(this.cur);
      var cands = items.filter(function (e) { return e !== this.cur; }, this);
      if (this.opts.rows && (k === 'left' || k === 'right')) cands = cands.filter(function (e) { var c = rectOf(e); return overlap(from.t, from.b, c.t, c.b); });
      var nxt = best(from, cands, k, rectOf);
      if (!nxt) return false;
      this.set(nxt);
      return true;
    }
    if (k === 'ok') {
      if (this.cur._ok) { this.cur._ok(this.cur); return true; }
      if (this.opts.onOk) { this.opts.onOk(this.cur); return true; }
      return false;
    }
    if (k === 'longok' || k === 'menu') {
      if (this.cur._long) { this.cur._long(this.cur); return true; }
      if (this.opts.onLong) { this.opts.onLong(this.cur); return true; }
      return false;
    }
    if (this.cur._key) return !!this.cur._key(k);
    return false;
  };

  // ---------------------------------------------------------------- virtual List
  /**
   * opts: { el, rowH, count(), render(i) → element, onOk(i), onLong(i), onFocus(i), onKey(k,i), wrap: false }
   */
  function List(opts) {
    this.opts = opts;
    this.el = opts.el;
    this.el.classList.add('vlist');
    this.inner = U.h('div.vlist-inner');
    this.el.appendChild(this.inner);
    this.index = 0;
    this.active = false;
    this.rows = {};
    this.n = 0;
    var self = this;
    this.el.addEventListener('scroll', function () { self.draw(); });
  }
  List.prototype.count = function () { return this.opts.count(); };
  List.prototype.isEmpty = function () { return this.count() === 0; };
  List.prototype.zoneRect = function () { return rectOf(this.el); };
  List.prototype.rect = function () { var r = this.rows[this.index]; return r && visible(r) ? rectOf(r) : rectOf(this.el); };
  /** Rebuilds all rows (data changed). keepIndex: stay on the same position. */
  List.prototype.reset = function (index) {
    for (var k in this.rows) U.remove(this.rows[k]);
    this.rows = {};
    this.n = this.count();
    this.inner.style.height = (this.n * this.opts.rowH) + 'px';
    if (index != null) this.index = index;
    this.index = U.clamp(this.index, 0, Math.max(0, this.n - 1));
    this.scrollTo(this.index, true);
    this.draw();
    if (this.active) this.mark();
  };
  List.prototype.scrollTo = function (i, center) {
    var h = this.opts.rowH, view = this.el.clientHeight || 600;
    var top = i * h, st = this.el.scrollTop;
    if (center) st = top - view / 2 + h / 2;
    else if (top < st + h) st = top - h;
    else if (top + h > st + view - h) st = top + 2 * h - view;
    this.el.scrollTop = Math.max(0, st);
  };
  List.prototype.draw = function () {
    var h = this.opts.rowH, view = this.el.clientHeight || 600;
    var first = Math.max(0, Math.floor(this.el.scrollTop / h) - 3);
    var last = Math.min(this.n - 1, Math.ceil((this.el.scrollTop + view) / h) + 3);
    for (var k in this.rows) {
      var i = +k;
      if (i < first || i > last) { U.remove(this.rows[k]); delete this.rows[k]; }
    }
    for (var j = first; j <= last; j++) {
      if (this.rows[j]) continue;
      var row = this.opts.render(j);
      row.classList.add('vrow');
      row.style.top = (j * h) + 'px';
      row.style.height = h + 'px';
      row._index = j;
      this.rows[j] = row;
      this.inner.appendChild(row);
      if (this.active && j === this.index) setFocusEl(null, row);
    }
  };
  /** Redraws one row (e.g. favourite star changed). */
  List.prototype.redraw = function (i) {
    if (this.rows[i]) { U.remove(this.rows[i]); delete this.rows[i]; }
    this.draw();
    if (this.active && i === this.index) this.mark();
  };
  List.prototype.mark = function () {
    var cur = this.el.querySelector('.vrow.focus');
    var row = this.rows[this.index];
    if (cur && cur !== row) setFocusEl(cur, null);
    if (row) setFocusEl(null, row);
  };
  List.prototype.focus = function (fromRect, index) {
    if (!this.count()) return false;
    this.active = true;
    this.el.classList.add('active');
    if (index != null) this.index = index;
    else if (fromRect && this.opts.nearest) {
      var r = rectOf(this.el);
      var i = Math.floor((fromRect.cy - r.t + this.el.scrollTop) / this.opts.rowH);
      this.index = U.clamp(i, 0, this.count() - 1);
    }
    this.go(this.index, true);
    return true;
  };
  List.prototype.blur = function () {
    this.active = false;
    this.el.classList.remove('active');
    var row = this.rows[this.index];
    if (row) setFocusEl(row, null);
    var stale = this.el.querySelector('.vrow.focus');
    if (stale) setFocusEl(stale, null);
  };
  List.prototype.go = function (i, force) {
    var n = this.count();
    if (!n) return;
    i = U.clamp(i, 0, n - 1);
    var old = this.rows[this.index];
    var changed = i !== this.index;
    this.index = i;
    this.scrollTo(i, false);
    this.draw();
    if (old && changed) setFocusEl(old, null);
    if (this.active) this.mark();
    if ((changed || force) && this.opts.onFocus) this.opts.onFocus(i);
  };
  List.prototype.key = function (k) {
    var n = this.count();
    if (!n) return false;
    if (this.opts.onKey && this.opts.onKey(k, this.index)) return true;
    var page = Math.max(1, Math.floor((this.el.clientHeight || 600) / this.opts.rowH) - 1);
    if (k === 'up') { if (this.index === 0) { if (this.opts.wrap) { this.go(n - 1); return true; } return false; } this.go(this.index - 1); return true; }
    if (k === 'down') { if (this.index >= n - 1) { if (this.opts.wrap) { this.go(0); return true; } return false; } this.go(this.index + 1); return true; }
    if (k === 'chup') { this.go(this.index - page); return true; }
    if (k === 'chdown') { this.go(this.index + page); return true; }
    if (k === 'ok' && this.opts.onOk) { this.opts.onOk(this.index); return true; }
    if ((k === 'longok' || k === 'menu') && this.opts.onLong) { this.opts.onLong(this.index); return true; }
    return false;
  };

  // ---------------------------------------------------------------- virtual Grid
  var GAP = 12; // margin around each cell (css .vgrid .vcell)
  /** opts: { el, cols, cellH, count(), render(i), onOk(i), onLong(i), onFocus(i) } */
  function Grid(opts) {
    List.call(this, U.extend({}, opts, { rowH: opts.cellH }));
    this.cols = opts.cols;
    this.el.classList.add('vgrid');
  }
  Grid.prototype = Object.create(List.prototype);
  Grid.prototype.rect = function () { var r = this.rows[this.index]; return r && visible(r) ? rectOf(r) : rectOf(this.el); };
  Grid.prototype.reset = function (index) {
    for (var k in this.rows) U.remove(this.rows[k]);
    this.rows = {};
    this.n = this.count();
    this.inner.style.height = (Math.ceil(this.n / this.cols) * this.opts.cellH) + 'px';
    if (index != null) this.index = index;
    this.index = U.clamp(this.index, 0, Math.max(0, this.n - 1));
    this.scrollTo(Math.floor(this.index / this.cols), true);
    this.draw();
    if (this.active) this.mark();
  };
  Grid.prototype.draw = function () {
    var h = this.opts.cellH, view = this.el.clientHeight || 600, cols = this.cols;
    var firstRow = Math.max(0, Math.floor(this.el.scrollTop / h) - 2);
    var lastRow = Math.ceil((this.el.scrollTop + view) / h) + 2;
    var first = firstRow * cols, last = Math.min(this.n - 1, (lastRow + 1) * cols - 1);
    for (var k in this.rows) { var i = +k; if (i < first || i > last) { U.remove(this.rows[k]); delete this.rows[k]; } }
    var w = 100 / cols;
    var rtl = FA.I18n.rtl();
    for (var j = first; j <= last; j++) {
      if (this.rows[j]) continue;
      var cell = this.opts.render(j);
      cell.classList.add('vcell');
      cell.style.top = (Math.floor(j / cols) * h) + 'px';
      cell.style[rtl ? 'right' : 'left'] = ((j % cols) * w) + '%';
      cell.style.width = 'calc(' + w + '% - ' + (2 * GAP) + 'px)';
      cell.style.height = (h - 2 * GAP) + 'px';
      cell._index = j;
      this.rows[j] = cell;
      this.inner.appendChild(cell);
      if (this.active && j === this.index) setFocusEl(null, cell);
    }
  };
  Grid.prototype.go = function (i, force) {
    var n = this.count();
    if (!n) return;
    i = U.clamp(i, 0, n - 1);
    var old = this.rows[this.index];
    var changed = i !== this.index;
    this.index = i;
    this.scrollTo(Math.floor(i / this.cols), false);
    this.draw();
    if (old && changed) setFocusEl(old, null);
    if (this.active) this.mark();
    if ((changed || force) && this.opts.onFocus) this.opts.onFocus(i);
  };
  Grid.prototype.focus = function (fromRect, index) {
    if (!this.count()) return false;
    this.active = true;
    this.el.classList.add('active');
    if (index != null) this.index = index;
    this.go(this.index, true);
    return true;
  };
  Grid.prototype.key = function (k) {
    var n = this.count(), c = this.cols, i = this.index;
    if (!n) return false;
    if (this.opts.onKey && this.opts.onKey(k, i)) return true;
    var fwd = FA.I18n.rtl() ? 'left' : 'right', back = FA.I18n.rtl() ? 'right' : 'left';
    if (k === fwd) { if (i % c === c - 1 || i >= n - 1) return false; this.go(i + 1); return true; }
    if (k === back) { if (i % c === 0) return false; this.go(i - 1); return true; }
    if (k === 'up') { if (i < c) return false; this.go(i - c); return true; }
    if (k === 'down') { if (Math.floor(i / c) >= Math.floor((n - 1) / c)) return false; this.go(Math.min(n - 1, i + c)); return true; }
    if (k === 'chup') { this.go(i - c * 3); return true; }
    if (k === 'chdown') { this.go(i + c * 3); return true; }
    if (k === 'ok' && this.opts.onOk) { this.opts.onOk(i); return true; }
    if ((k === 'longok' || k === 'menu') && this.opts.onLong) { this.opts.onLong(i); return true; }
    return false;
  };
  Grid.prototype.scrollTo = function (row, center) { List.prototype.scrollTo.call(this, row, center); };

  // ---------------------------------------------------------------- Zones (one per screen)
  /** zones: [zone…]; first focusable one starts. links: optional { zoneIndex: { left: zoneIndex } } */
  function Zones(zones, start) {
    this.zones = zones;
    this.cur = null;
    this.start = start || 0;
  }
  Zones.prototype.focus = function (z, fromRect, arg) {
    if (typeof z === 'number') z = this.zones[z];
    if (!z) return false;
    if (z.isEmpty()) return false;
    if (this.cur && this.cur !== z) this.cur.blur();
    this.cur = z;
    z.focus(fromRect, arg);
    return true;
  };
  Zones.prototype.enter = function () {
    if (this.cur && !this.cur.isEmpty()) { this.cur.focus(); return; }
    for (var i = 0; i < this.zones.length; i++) {
      var z = this.zones[(this.start + i) % this.zones.length];
      if (!z.isEmpty() && visible(z.el)) { this.focus(z); return; }
    }
  };
  Zones.prototype.leave = function () { if (this.cur) this.cur.blur(); };
  Zones.prototype.key = function (k) {
    if (!this.cur || this.cur.isEmpty()) { this.enter(); if (isDir(k)) return true; }
    if (!this.cur) return false;
    if (this.cur.key(k)) return true;
    if (!isDir(k)) return false;
    // explicit link wins over geometry
    var link = this.cur.links && this.cur.links[k];
    if (link) { var lz = typeof link === 'function' ? link() : link; if (lz && !lz.isEmpty() && visible(lz.el)) { this.focus(lz, this.cur.rect()); return true; } }
    var from = this.cur.rect();
    var self = this;
    var cands = this.zones.filter(function (z) { return z !== self.cur && !z.isEmpty() && visible(z.el) && !z.noAuto; });
    var nxt = best(from, cands, k, function (z) { return z.zoneRect(); });
    if (!nxt) return false;
    this.focus(nxt, from);
    return true;
  };

  FA.F = {
    CODES: CODES, registerKeys: registerKeys, isDir: isDir,
    Group: Group, List: List, Grid: Grid, Zones: Zones,
    rectOf: rectOf, visible: visible, reveal: reveal, setFocusEl: setFocusEl, tip: tip
  };
})(typeof window !== 'undefined' ? window : global);
