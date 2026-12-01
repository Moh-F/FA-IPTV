/*
 * Programme guide as a grid (channels × time, like the Android app), programme actions
 * (watch, catch-up, remind, open at the start) and the reminders that fire while the app is open.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U, h = U.h, t = FA.t, UI = FA.UI, Store = FA.Store;
  var S = FA.Screens = FA.Screens || {};

  var HALF = 30 * 60000;

  // ---------------------------------------------------------------- reminders (device-local, same fields as Android)
  var Rem = {};
  Rem.list = function () { return (Store.data.reminders || []).slice().sort(function (a, b) { return a.at - b.at; }); };
  Rem.fireAt = function (r) { return r.open ? r.at : r.at - (Store.s.remindMin || 5) * 60000; };
  Rem.add = function (r) {
    Store.edit(function (d) {
      d.reminders = (d.reminders || []).filter(function (x) { return !(x.liveId === r.liveId && x.at === r.at && x.open === r.open); });
      d.reminders.push(r);
    });
  };
  Rem.remove = function (id) { Store.edit(function (d) { d.reminders = (d.reminders || []).filter(function (x) { return x.id !== id; }); }); };
  Rem.has = function (liveId, at) { return (Store.data.reminders || []).some(function (x) { return x.liveId === liveId && x.at === at; }); };

  /** Called every few seconds: due reminders ask, automatic starts switch to the channel. */
  Rem.check = function () {
    var now = U.now();
    var due = (Store.data.reminders || []).filter(function (r) { return Rem.fireAt(r) <= now; });
    if (!due.length) return;
    due.forEach(function (r) {
      Rem.remove(r.id);
      // missed while the TV was off: an automatic start more than 10 min late is dropped
      if (r.open && now - r.at > 10 * 60000) return;
      if (!r.open && now > r.at + 30 * 60000) return;
      FA.Log.i('reminder', r.open ? 'auto start' : 'reminder');
      if (FA.Saver) FA.Saver.close();
      if (r.open) { Rem.play(r); return; }
      UI.dialog({
        title: r.channel,
        msg: t('rem_starts', r.title, U.hhmm(r.at, Store.s.clock24)),
        buttons: [{ label: t('rem_watch'), primary: true, ok: function () { Rem.play(r); } }, { label: t('action_close') }]
      });
    });
  };

  /** Switches the account when needed, then plays the channel full screen. */
  Rem.play = function (r) {
    var acc = Store.accounts().filter(function (a) { return a.id === r.accountId; })[0];
    if (!acc) return;
    var go = function () {
      var lib = FA.Repo.lib;
      var ch = lib && lib.liveById[r.liveId];
      if (!ch) { UI.toast(t('rem_invalid')); return; }
      UI.closeAll();
      while (UI.stack().length > 1 && !UI.top().isShell) UI.pop();
      S.playLive(ch, [ch], '');
    };
    var a = Store.active();
    if (a && a.id === acc.id && FA.Repo.lib && FA.Repo.lib.raw.accountId === acc.id) go();
    else FA.App.useAccount(acc).then(go, function () { /* error shown in the shell */ });
  };

  /** Settings: upcoming reminders, OK deletes one. */
  Rem.manage = function () {
    var items = Rem.list().map(function (r) {
      return {
        label: (r.open ? '▶ ' : '⏰ ') + r.channel + ' · ' + r.title,
        value: U.dayLabel(r.at) + ' ' + U.hhmm(r.at, Store.s.clock24),
        ok: function () { UI.confirm(t('action_delete'), r.channel + ' · ' + r.title, t('action_delete'), function () { Rem.remove(r.id); }, true); }
      };
    });
    if (!items.length) items.push({ label: '—', disabled: true });
    UI.menu({ title: t('rem_title'), items: items, width: 1300 });
  };

  FA.Reminders = Rem;

  // ---------------------------------------------------------------- programme actions (guide, live page, player)
  function archived(ch, p, now) {
    return p.end <= now && (p.hasArchive || (ch.archiveDays > 0 && p.start > now - ch.archiveDays * 86400000));
  }
  S.isArchived = archived;

  /** Everything about one programme + what can be done with it. */
  S.programmeActions = function (acc, ch, p, onPlay) {
    var vis = FA.Vis.get();
    var name = vis ? vis.liveName(ch) : ch.name;
    var now = U.now();
    var arch = archived(ch, p, now);
    var isNow = p.start <= now && now < p.end;
    var buttons = [];
    if (isNow) buttons.push({ label: t('action_play'), primary: true, ok: function () { if (onPlay) onPlay(); else S.playLive(ch, [ch], ''); } });
    if (arch) buttons.push({ label: t('epg_catchup'), primary: true, ok: function () { UI.push(S.player(FA.Repo.playCatchup(acc, ch, p), { queue: [ch], catchup: true })); } });
    if (p.start > now) {
      var mk = function (open) {
        return function () {
          Rem.add({ id: U.uuid(), accountId: acc.id, liveId: ch.id, channel: name, title: p.title || name, at: p.start, open: open });
          UI.toast(t('rem_saved') + ' ✓');
        };
      };
      buttons.push({ label: t('rem_remind', Store.s.remindMin || 5), primary: true, ok: mk(false) });
      buttons.push({ label: t('rem_open_at_start'), ok: mk(true) });
    }
    buttons.push({ label: t('action_close') });
    var mins = Math.round((p.end - p.start) / 60000);
    var content = h('div');
    var head = h('div.prog-when', U.iso(U.dayLabel(p.start) + '  ' + U.hhmm(p.start, Store.s.clock24) + ' – ' + U.hhmm(p.end, Store.s.clock24) + '  ·  ' + mins + ' min', 'ltr'));
    content.appendChild(head);
    content.appendChild(h('div.prog-ch', { text: name, dir: 'auto' }));
    if (isNow) {
      content.appendChild(h('div.epg-row', { style: { padding: '0' } }, h('div.bar', h('div', { style: { width: Math.round((now - p.start) / (p.end - p.start) * 100) + '%' } }))));
      content.appendChild(h('div.muted', { text: t('epg_left', Math.max(0, Math.round((p.end - now) / 60000))) }));
    } else if (arch) content.appendChild(h('div.muted', { text: '⟲ ' + t('epg_catchup') }));
    if (Rem.has(ch.id, p.start)) content.appendChild(h('div.muted', { text: '⏰ ' + t('rem_saved') }));
    content.appendChild(h('div.msg', { text: p.desc || t('epg_no_desc'), dir: 'auto', style: { marginTop: '18px' } }));
    return UI.dialog({ title: p.title || name, content: content, buttons: buttons, width: 1200 });
  };

  // ---------------------------------------------------------------- grid guide
  var ROWS = 7, CH_W = 330, GRID_W = 1500;

  S.guide = function (group0) {
    var a = Store.active();
    var vis = FA.Vis.get();
    var el = h('div.screen.solid.guide');
    if (!a || !vis) { el.appendChild(UI.spinner()); return S.simple(el); }
    var rtl = FA.I18n.rtl();
    var groups = S.liveGroups(vis, false);
    var group = groups.some(function (x) { return x.id === group0; }) ? group0 : '*all';
    var chans = [];
    var now0 = U.now();
    var winStart = now0 - now0 % HALF - HALF;
    var winLen = 4 * HALF;
    var epg = {};          // channel id -> list | 'loading'
    var row = 0, top = 0, cursor = U.now(), curCell = null, curProg = null;
    var loadQ = [], loading = 0;

    // header
    var dayEl = h('div.muted.g-day');
    var clock = h('div.g-clock');
    var earlier = h('div.btn.f.small', { 'data-tip': t('guide_earlier') }, '‹‹');
    var nowB = h('div.btn.f.small', FA.Theme.icon('history'), ' ' + t('epg_now'));
    var later = h('div.btn.f.small', { 'data-tip': t('guide_later') }, '››');
    earlier._ok = function () { shift(-4); };
    later._ok = function () { shift(4); };
    nowB._ok = function () { var n = U.now(); winStart = n - n % HALF - HALF; cursor = n; draw(); };
    var head = h('div.g-head', h('div.g-title', { text: t('guide_grid') }), dayEl, h('div.grow'), earlier, nowB, later, clock);
    var chips = h('div.g-chips');
    groups.forEach(function (gr) {
      var c = h('div.btn.f.small' + (gr.id === group ? '.sel' : ''), { text: gr.label + (gr.locked ? ' 🔒' : ''), dir: 'auto' });
      c._ok = function () { UI.guarded(gr.locked, function () { group = gr.id; U.$$('.btn', chips).forEach(function (b) { b.classList.toggle('sel', b === c); }); setGroup(); zones.focus(grid); }); };
      chips.appendChild(c);
    });
    var info = h('div.g-info');
    var ruler = h('div.g-ruler');
    var rowsEl = h('div.g-rows');
    el.appendChild(head); el.appendChild(chips); el.appendChild(info); el.appendChild(ruler); el.appendChild(rowsEl);

    var headGroup = new FA.F.Group({ el: head });
    var chipGroup = new FA.F.Group({ el: chips, margin: 120 });

    function setGroup() {
      chans = S.channelsOf(vis, group);
      if (!chans.length) chans = vis.allLive();
      row = 0; top = 0;
      draw();
    }

    function x(ms) { return Math.round((ms - winStart) / winLen * GRID_W); }
    function place(elm, l, w) { elm.style.width = w + 'px'; if (rtl) elm.style.right = l + 'px'; else elm.style.left = l + 'px'; }

    function drawRuler() {
      U.clear(ruler);
      ruler.appendChild(h('div', { style: { width: CH_W + 'px', display: 'inline-block' } }));
      var line = h('div.g-line');
      for (var tt = winStart; tt < winStart + winLen; tt += HALF) {
        var lab = h('div.g-tick', U.iso(U.hhmm(tt, Store.s.clock24), 'ltr'));
        place(lab, x(tt), HALF / winLen * GRID_W);
        line.appendChild(lab);
      }
      ruler.appendChild(line);
      dayEl.textContent = U.dayLabel(winStart + HALF);
      clock.textContent = U.hhmm(U.now(), Store.s.clock24);
    }

    function want(ch) {
      if (epg[ch.id]) return;
      epg[ch.id] = 'loading';
      loadQ.push(ch);
      pump();
    }
    function pump() {
      while (loading < 3 && loadQ.length) {
        var ch = loadQ.shift();
        if (chans.indexOf(ch) < top - 2 || chans.indexOf(ch) > top + ROWS + 2) { delete epg[ch.id]; continue; }
        loading++;
        (function (c) {
          FA.Repo.epg(a, c, true).then(function (l) { epg[c.id] = l || []; }, function () { epg[c.id] = []; }).then(function () {
            loading--;
            if (el.parentNode) { var i = chans.indexOf(c); if (i >= top && i < top + ROWS) drawRows(); }
            pump();
          });
        })(ch);
      }
    }

    function progsIn(ch) {
      var l = epg[ch.id];
      if (!l || l === 'loading') return null;
      var end = winStart + winLen;
      return l.filter(function (p) { return p.end > winStart && p.start < end; });
    }

    function drawRows() {
      U.clear(rowsEl);
      var now = U.now();
      curCell = null; curProg = null;
      for (var i = top; i < Math.min(chans.length, top + ROWS); i++) {
        var ch = chans[i];
        want(ch);
        var r = h('div.g-row' + (i === row ? '.cur' : ''));
        r.appendChild(h('div.g-ch', h('span.num', { text: ch.num ? String(ch.num) : '' }), U.img(ch.logo, 'logo', ch.name), h('div.nm', { text: vis.liveName(ch), dir: 'auto' })));
        var line = h('div.g-line');
        var ps = progsIn(ch);
        if (ps === null) line.appendChild(h('div.g-none', { text: '…' }));
        else if (!ps.length) {
          var none = h('div.g-p.g-empty', h('div.tt', { text: t('epg_none') }));
          place(none, 0, GRID_W - 4);
          none._p = { start: winStart, end: winStart + winLen, title: '', none: true };
          line.appendChild(none);
          if (i === row) { curCell = none; curProg = none._p; }
        } else {
          ps.forEach(function (p) {
            var s = Math.max(p.start, winStart), e = Math.min(p.end, winStart + winLen);
            var isNow = p.start <= now && now < p.end;
            var c = h('div.g-p' + (isNow ? '.now' : '') + (p.end <= now ? '.past' : '') + (archived(ch, p, now) ? '.arch' : ''),
              U.mq(p.title || '—', 'tt'), h('div.tm', U.iso(U.hhmm(p.start, Store.s.clock24), 'ltr')));
            place(c, x(s) + 2, Math.max(8, x(e) - x(s) - 4));
            c._p = p;
            line.appendChild(c);
            if (i === row && (!curProg || (p.start <= cursor && cursor < p.end))) { curCell = c; curProg = p; }
          });
        }
        if (now >= winStart && now < winStart + winLen) { var nl = h('div.g-nowline'); place(nl, x(now), 3); line.appendChild(nl); }
        r.appendChild(line);
        rowsEl.appendChild(r);
      }
      if (grid.active) markFocus();
    }

    function markFocus() {
      U.$$('.g-p.focus', rowsEl).forEach(function (e) { if (e !== curCell) e.classList.remove('focus'); });
      FA.F.setFocusEl(null, curCell);
      showInfo();
    }

    function showInfo() {
      U.clear(info);
      var ch = chans[row];
      if (!curProg || curProg.none || !ch) { if (ch) info.appendChild(h('div.g-it', { text: vis.liveName(ch), dir: 'auto' })); return; }
      var p = curProg;
      info.appendChild(h('div.g-it', U.iso(U.hhmm(p.start, Store.s.clock24) + ' – ' + U.hhmm(p.end, Store.s.clock24), 'ltr'), '   ', U.iso(p.title || '—'), '   ', h('span.muted', { text: vis.liveName(ch), dir: 'auto' })));
      if (p.desc) info.appendChild(h('div.g-desc.nowrap', { text: p.desc.replace(/\n/g, ' '), dir: 'auto' }));
      info.appendChild(h('div.muted.small', { text: t('epg_ok_details') }));
    }

    function draw() { drawRuler(); drawRows(); }

    function shift(halves) {
      winStart += halves * HALF;
      if (cursor < winStart || cursor >= winStart + winLen) cursor = halves < 0 ? winStart + winLen - HALF : winStart;
      draw();
    }

    function moveRow(d) {
      var n = row + d;
      if (n < 0 || n >= chans.length) return false;
      row = n;
      if (row < top) top = row;
      if (row >= top + ROWS) top = row - ROWS + 1;
      drawRows();
      return true;
    }

    function moveTime(forward) {
      var ps = progsIn(chans[row]) || [];
      var i = curProg ? ps.indexOf(curProg) : -1;
      if (forward) {
        if (i >= 0 && i < ps.length - 1) { curProg = ps[i + 1]; cursor = Math.max(curProg.start, winStart); drawRows(); return; }
        shift(4); cursor = winStart; drawRows();
      } else {
        if (i > 0) { curProg = ps[i - 1]; cursor = Math.max(curProg.start, winStart); drawRows(); return; }
        if (winStart - 4 * HALF < U.now() - 8 * 86400000) return;
        shift(-4); cursor = winStart + winLen - 1; drawRows();
      }
    }

    // the grid is one zone with its own keys (left/right in time, up/down through channels)
    var grid = {
      el: rowsEl, active: false,
      isEmpty: function () { return !chans.length; },
      zoneRect: function () { return FA.F.rectOf(rowsEl); },
      rect: function () { return curCell ? FA.F.rectOf(curCell) : FA.F.rectOf(rowsEl); },
      focus: function () { grid.active = true; markFocus(); },
      blur: function () { grid.active = false; FA.F.setFocusEl(curCell, null); if (curCell) curCell.classList.remove('focus'); },
      key: function (k) {
        var fwd = rtl ? 'left' : 'right', back = rtl ? 'right' : 'left';
        if (k === 'up') return moveRow(-1);
        if (k === 'down') return moveRow(1);
        if (k === fwd) { moveTime(true); return true; }
        if (k === back) { moveTime(false); return true; }
        if (k === 'chup') { moveRow(-ROWS); return true; }
        if (k === 'chdown') { moveRow(ROWS); return true; }
        if (k === 'ff') { shift(4); return true; }
        if (k === 'rw') { shift(-4); return true; }
        if (k === 'ok' || k === 'info') {
          var ch = chans[row];
          if (!ch) return true;
          if (!curProg || curProg.none) { S.playLive(ch, chans, ''); return true; }
          var p = curProg;
          var nw = U.now();
          if (k === 'ok' && p.start <= nw && nw < p.end) { S.playLive(ch, chans, ''); return true; }
          S.programmeActions(a, ch, p, function () { S.playLive(ch, chans, ''); });
          return true;
        }
        if (k === 'longok' || k === 'menu') {
          if (curProg && !curProg.none) S.programmeActions(a, chans[row], curProg, function () { S.playLive(chans[row], chans, ''); });
          return true;
        }
        return false;
      }
    };
    var zones = new FA.F.Zones([grid, chipGroup, headGroup]);

    var tick = setInterval(function () { if (el.parentNode) { clock.textContent = U.hhmm(U.now(), Store.s.clock24); } }, 20000);
    setGroup();

    return {
      el: el, zones: zones,
      show: function () { setTimeout(function () { if (!zones.cur) zones.focus(grid); else zones.enter(); }, 0); },
      refocus: function () { draw(); zones.enter(); },
      key: function (k) {
        if (k === 'back' && zones.cur !== grid) { zones.focus(grid); return true; }
        return zones.key(k);
      },
      destroy: function () { clearInterval(tick); loadQ = []; }
    };
  };
})(typeof window !== 'undefined' ? window : global);
