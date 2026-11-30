/*
 * Live TV: groups | channels | live picture + programme guide with catch-up.
 * Favourites lists, recent, all, categories; hide / rename / order / lock; number jump; live preview
 * that becomes the full-screen player without a restart.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U, h = U.h, t = FA.t, UI = FA.UI, Store = FA.Store;
  var S = FA.Screens = FA.Screens || {};

  var CAT_ALL = '*all', CAT_RECENT = '*recent', CAT_NEW = '*new', LIST = '*list:';

  /** Groups for the current profile: favourites lists, new list, recent, all, categories. */
  S.liveGroups = function (vis, withNew) {
    var acc = vis.acc, out = [];
    Store.favLists(acc).forEach(function (l) {
      out.push({ id: LIST + l.id, label: '★ ' + (l.name || t('cat_favorites')), count: l.items.filter(function (k) { return k.indexOf('live:') === 0; }).length, isList: true });
    });
    if (withNew && !vis.kids) out.push({ id: CAT_NEW, label: '+ ' + t('fav_new_list'), count: -1 });
    out.push({ id: CAT_RECENT, label: t('cat_recent'), count: Store.recent(acc).length });
    out.push({ id: CAT_ALL, label: t('cat_all'), count: vis.allLive().length });
    vis.liveCats.forEach(function (c) {
      out.push({ id: c.id, label: vis.catName('live', c), count: (vis.lib.liveByCat[c.id] || []).length, locked: !!vis.lockedLive[c.id], name: c.name });
    });
    return out;
  };

  S.channelsOf = function (vis, group) {
    var lib = vis.lib, acc = vis.acc;
    if (group === CAT_ALL) return vis.allLive();
    if (group === CAT_RECENT) return Store.recent(acc).map(function (id) { return lib.liveById[id]; }).filter(function (c) { return c && vis.liveOk(c); });
    if (group.indexOf(LIST) === 0) {
      var l = Store.favLists(acc).filter(function (x) { return x.id === group.substring(LIST.length); })[0];
      return (l ? l.items : []).filter(function (k) { return k.indexOf('live:') === 0; })
        .map(function (k) { return lib.liveById[k.substring(5)]; }).filter(function (c) { return c && vis.liveOk(c); });
    }
    return vis.liveIn(group);
  };

  S.livePage = function (shell) {
    var el = h('div.live-page');
    var colG = h('div.live-col.col-groups', h('div.col-title', { text: t('nav_live') }));
    var colC = h('div.live-col.col-channels');
    var chTitle = h('div.col-title', U.mq(''));
    colC.appendChild(chTitle);
    var colP = h('div.col-preview');
    var gListEl = h('div'), cListEl = h('div');
    colG.appendChild(gListEl); colC.appendChild(cListEl);
    el.appendChild(colG); el.appendChild(colC); el.appendChild(colP);

    var box = h('div.preview-box', h('div.pv-hint', { text: '' }));
    var pvLogo = h('div.logo');
    var pvName = h('div.name');
    var pvMeta = h('div.muted.small');
    var pvHead = h('div.pv-head', pvLogo, h('div.grow', pvName, pvMeta));
    var epgEl = h('div.epg-list', { style: { overflow: 'hidden' } });
    // the video plane (AVPlay) is under the whole page: everything around the preview box is painted by opaque
    // fillers and the box itself stays transparent, so the picture shows through it
    colP.appendChild(h('div.pv-top.pv-fill'));
    colP.appendChild(h('div.pv-mid', h('div.pv-side.pv-fill'), box, h('div.pv-side.pv-fill')));
    colP.appendChild(h('div.pv-rest.pv-fill', pvHead, epgEl));

    var vis = null, groups = [], chans = [], group = CAT_ALL;
    var memory = {}; // group → channel index
    var playingId = null;
    var moving = null; // { key, scope }
    var numBuf = '', numT = null, numOsd = null;

    function acc() { return Store.active(); }

    var gList = new FA.F.List({
      el: gListEl, rowH: 84,
      count: function () { return groups.length; },
      render: function (i) {
        var gr = groups[i];
        var row = h('div.grp-row', gr.locked ? FA.Theme.icon('lock') : null, U.mq(gr.label), gr.count >= 0 ? h('span.cnt', { text: String(gr.count) }) : null);
        if (gr.id === group) row.classList.add('sel');
        return row;
      },
      onFocus: U.debounce(function (i) { var gr = groups[i]; if (gr && gr.id !== CAT_NEW && gr.id !== group) selectGroup(gr, false); }, 220),
      onOk: function (i) {
        var gr = groups[i];
        if (gr.id === CAT_NEW) { newList(null); return; }
        selectGroup(gr, true);
      },
      onLong: function (i) { groupMenu(groups[i]); },
      onKey: function (k) { return moving && moving.scope === 'cats' ? moveKey(k) : false; }
    });
    gList.links = {};

    var cList = new FA.F.List({
      el: cListEl, rowH: 96,
      count: function () { return chans.length; },
      render: function (i) {
        var ch = chans[i];
        var a = acc();
        var now = FA.Repo.nowTitle(ch);
        var row = h('div.ch-row' + (ch.id === playingId ? '.playing' : ''),
          h('div.num', { text: String(ch.num || i + 1) }),
          U.img(ch.logo, 'logo', ch.name),
          h('div.txt', U.mq(vis.liveName(ch), 'name'), now ? h('div.now.nowrap', { text: now, dir: 'auto' }) : null),
          ch.archiveDays > 0 ? FA.Theme.icon('history', 'ic') : null,
          a && Store.isFav(a.id, 'live:' + ch.id) ? h('span.mark', { text: '★' }) : null);
        if (moving && moving.key === 'live:' + ch.id) row.classList.add('sel');
        return row;
      },
      onFocus: function (i) { memory[group] = i; focusChannel(chans[i]); },
      onOk: function (i) { if (moving) { moving = null; cList.reset(); return; } play(chans[i]); },
      onLong: function (i) { channelMenu(chans[i]); },
      onKey: function (k) {
        if (moving && moving.scope !== 'cats') return moveKey(k);
        if (/^\d$/.test(k)) { typeNumber(k); return true; }
        if (k === 'guide' || k === 'info') { enterEpg(); return true; }
        if (k === 'red' || k === 'yellow') { var c = chans[cList.index]; if (c) toggleFav(c); return true; }
        return false;
      }
    });

    var epgGroup = new FA.F.Group({ el: epgEl, margin: 90 });
    var zones = new FA.F.Zones([gList, cList, epgGroup], 1);

    // ------------------------------------------------------------ data
    function rebuild(keepGroup) {
      vis = FA.Vis.get();
      if (!vis) { groups = []; chans = []; gList.reset(0); cList.reset(0); showEmpty(); return; }
      groups = S.liveGroups(vis, true);
      var gi = groups.map(function (x) { return x.id; }).indexOf(group);
      void keepGroup;
      if (gi < 0) { group = Store.favLists(vis.acc).length ? groups[0].id : CAT_ALL; gi = groups.map(function (x) { return x.id; }).indexOf(group); }
      gList.reset(Math.max(0, gi));
      loadChannels();
    }

    function loadChannels() {
      chans = vis ? S.channelsOf(vis, group) : [];
      var gr = groups.filter(function (x) { return x.id === group; })[0];
      chTitle.firstChild.textContent = (gr ? gr.label : '') + (chans.length ? '  ·  ' + chans.length : '');
      var idx = memory[group] || 0;
      if (playingId) { var p = indexOfId(playingId); if (p >= 0 && (!memory[group] || chans[memory[group]] && chans[memory[group]].id !== playingId)) idx = memory[group] != null ? memory[group] : p; }
      cList.reset(U.clamp(idx, 0, Math.max(0, chans.length - 1)));
      if (!chans.length) { clearPreview(); }
    }

    function indexOfId(id) { for (var i = 0; i < chans.length; i++) if (chans[i].id === id) return i; return -1; }

    function selectGroup(gr, enter) {
      var go = function () {
        group = gr.id;
        loadChannels();
        // mark selected group
        gList.reset(gList.index);
        if (enter && chans.length) zones.focus(cList, null, memory[group] || 0);
      };
      if (gr.locked) UI.guarded(true, function () { rebuild(true); go(); });
      else go();
    }

    function showEmpty() {
      clearPreview();
      box.firstChild.textContent = FA.Repo.loading ? t('splash_library') : t('empty_list');
    }

    // ------------------------------------------------------------ preview + programme guide
    var previewT = null, epgT = null, epgToken = 0, currentCh = null, epgFull = false;

    function clearPreview() {
      currentCh = null;
      U.clear(pvLogo); pvName.textContent = ''; pvMeta.textContent = '';
      U.clear(epgEl);
      stopPreview();
    }

    function previewRect() {
      var r = box.getBoundingClientRect(), k = FA.App.scale || 1;
      return [Math.round(r.left / k) + 2, Math.round(r.top / k) + 2, Math.round(r.width / k) - 4, Math.round(r.height / k) - 4];
    }

    function stopPreview() {
      clearTimeout(previewT);
      box.classList.remove('playing');
      if (FA.Player.req && FA.Player.rect) FA.Player.stop();
    }

    function focusChannel(ch) {
      if (!ch) return;
      currentCh = ch;
      epgFull = false;
      U.clear(pvLogo); pvLogo.appendChild(U.img(ch.logo, '', ch.name));
      pvLogo.firstChild.style.width = '100%'; pvLogo.firstChild.style.height = '100%';
      pvName.textContent = vis.liveName(ch);
      pvName.setAttribute('dir', 'auto');
      pvMeta.textContent = '#' + (ch.num || '') + (ch.archiveDays > 0 ? '  ·  ' + t('epg_archive_days', ch.archiveDays) : '');
      clearTimeout(epgT);
      U.clear(epgEl);
      epgT = setTimeout(function () { loadEpg(ch, false); }, 300);
      clearTimeout(previewT);
      if (FA.Player.req && FA.Player.req.liveId !== ch.id && FA.Player.rect) { FA.Player.stop(); box.classList.remove('playing'); }
      box.firstChild.textContent = Store.s.livePreview ? '' : vis.liveName(ch);
      if (Store.s.livePreview && !locked(ch)) previewT = setTimeout(function () { startPreview(ch); }, 800);
    }

    function locked(ch) { return !!(vis && vis.lockedLive[ch.categoryId]) && !Store.unlocked; }

    function startPreview(ch) {
      var a = acc();
      if (!a || currentCh !== ch || !el.parentNode || UI.top() !== S.current) return;
      if (FA.Player.req && FA.Player.req.liveId === ch.id) { FA.Player.setRect(previewRect()); box.classList.add('playing'); return; }
      box.firstChild.textContent = '…';
      FA.Player.play(FA.Repo.playLive(a, ch), { rect: previewRect(), aspect: Store.s.aspect });
      box.classList.add('playing');
    }

    function loadEpg(ch, full) {
      var a = acc();
      if (!a) return;
      var token = ++epgToken;
      if (full) { U.clear(epgEl); epgEl.appendChild(UI.spinner()); }
      FA.Repo.epg(a, ch, full).then(function (list) {
        if (token !== epgToken || currentCh !== ch) return;
        drawEpg(ch, list, full);
      });
    }

    function archived(ch, p, now) {
      return p.end <= now && (p.hasArchive || (ch.archiveDays > 0 && p.start > now - ch.archiveDays * 86400000));
    }

    function drawEpg(ch, list, full) {
      U.clear(epgEl);
      var now = U.now();
      if (!list.length) { epgEl.appendChild(h('div.muted', { text: t('epg_none'), style: { padding: '20px' } })); return; }
      var focusRow = null, lastDay = '';
      list.forEach(function (p) {
        if (!full && p.end <= now) return;
        var isNow = p.start <= now && now < p.end;
        var arch = archived(ch, p, now);
        var day = U.dayLabel(p.start);
        if (full && day !== lastDay) { lastDay = day; epgEl.appendChild(h('div.set-head', { text: day })); }
        var row = h('div.epg-row.f' + (isNow ? '.now' : '') + (p.end <= now ? '.past' : ''),
          h('div.flex.center', h('span.t', { text: U.hhmm(p.start, Store.s.clock24) + ' – ' + U.hhmm(p.end, Store.s.clock24) }),
            isNow ? h('span.chip.live', { text: t('epg_now'), style: { margin: '0 12px' } }) : null,
            arch ? h('span.chip.acc', { text: t('epg_catchup'), style: { margin: '0 12px' } }) : null),
          h('div.title.nowrap', { text: p.title || '—', dir: 'auto' }),
          isNow ? h('div.bar', h('div', { style: { width: Math.round((now - p.start) / (p.end - p.start) * 100) + '%' } })) : null);
        row._ok = function () {
          if (isNow || p.start > now) play(ch);
          else if (arch) playCatchup(ch, p);
          else epgDetails(ch, p);
        };
        row._long = function () { epgDetails(ch, p); };
        if (isNow) focusRow = row;
        epgEl.appendChild(row);
      });
      if (!full && ch.archiveDays > 0) {
        var more = h('div.btn.f.small', FA.Theme.icon('history'), ' ' + t('epg_catchup') + ' · ' + t('epg_archive_days', ch.archiveDays));
        more._ok = function () { epgFull = true; loadEpg(ch, true); };
        epgEl.insertBefore(more, epgEl.firstChild);
      }
      if (full && focusRow && zones.cur === epgGroup) epgGroup.focus(null, focusRow);
      else if (full && zones.cur === epgGroup) epgGroup.focus();
      epgGroup.nowRow = focusRow;
    }

    function epgDetails(ch, p) {
      var now = U.now();
      var buttons = [];
      if (p.start <= now && now < p.end) buttons.push({ label: t('action_play'), primary: true, ok: function () { play(ch); } });
      else if (archived(ch, p, now)) buttons.push({ label: t('epg_catchup'), primary: true, ok: function () { playCatchup(ch, p); } });
      buttons.push({ label: t('action_close') });
      UI.dialog({
        title: p.title || vis.liveName(ch),
        msg: U.dayLabel(p.start) + '  ' + U.hhmm(p.start, Store.s.clock24) + ' – ' + U.hhmm(p.end, Store.s.clock24) + '  ·  ' + vis.liveName(ch) + '\n\n' + (p.desc || t('epg_no_desc')),
        buttons: buttons, width: 1100
      });
    }

    function enterEpg() {
      if (!currentCh) return;
      if (currentCh.archiveDays > 0 && !epgFull) { epgFull = true; loadEpg(currentCh, true); }
      zones.focus(epgGroup, null, epgGroup.nowRow);
    }

    // ------------------------------------------------------------ playback
    function play(ch) {
      var gr = groups.filter(function (x) { return x.id === group; })[0];
      var go = function () {
        playingId = ch.id;
        memory[group] = indexOfId(ch.id);
        S.playLive(ch, chans, gr ? gr.label : '');
      };
      if (locked(ch)) UI.guarded(true, function () { rebuild(true); go(); }); else go();
    }

    function playCatchup(ch, p) {
      var a = acc();
      UI.push(S.player(FA.Repo.playCatchup(a, ch, p), { queue: [ch], catchup: true }));
    }

    /** Called by the player when it closes: cursor back on the channel watched last. */
    S.liveReturn = function (liveId) {
      playingId = liveId;
      var i = indexOfId(liveId);
      if (i < 0 && vis) {
        var c = vis.lib.liveById[liveId];
        if (c && group !== CAT_ALL && group.indexOf(LIST) !== 0 && group !== CAT_RECENT) { group = c.categoryId; rebuild(true); i = indexOfId(liveId); }
      }
      if (i >= 0) { memory[group] = i; cList.index = i; }
      returnTo = liveId;
    };
    var returnTo = null;

    // ------------------------------------------------------------ number jump
    function typeNumber(d) {
      numBuf = (numBuf + d).substring(0, 5);
      if (!numOsd) { numOsd = h('div.osd-num'); el.appendChild(numOsd); }
      numOsd.textContent = numBuf;
      numOsd.style.display = 'block';
      clearTimeout(numT);
      numT = setTimeout(function () {
        var n = parseInt(numBuf, 10);
        numBuf = '';
        numOsd.style.display = 'none';
        var i = -1;
        for (var j = 0; j < chans.length; j++) if (chans[j].num === n) { i = j; break; }
        if (i < 0 && vis) {
          var all = vis.allLive();
          for (j = 0; j < all.length; j++) if (all[j].num === n) { group = CAT_ALL; rebuild(true); i = indexOfId(all[j].id); break; }
        }
        if (i >= 0) zones.focus(cList, null, i);
        else UI.toast('#' + n + ' ?');
      }, 1300);
    }

    // ------------------------------------------------------------ menus
    function toggleFav(ch) {
      var a = acc();
      var on = Store.toggleFav(a.id, 'live:' + ch.id);
      UI.toast(on ? t('action_fav_add') + ' ★' : t('action_fav_remove'));
      afterEdit();
    }

    function afterEdit() {
      vis = FA.Vis.get();
      groups = S.liveGroups(vis, true);
      gList.reset();
      var keep = cList.index;
      chans = S.channelsOf(vis, group);
      cList.reset(Math.min(keep, Math.max(0, chans.length - 1)));
    }

    function newList(pendingKey) {
      var a = acc();
      UI.prompt({
        title: t('fav_new_list'), value: '', onOk: function (name) {
          var id = Store.newFavList(a.id, U.trim(name), pendingKey ? [pendingKey] : []);
          if (!pendingKey) group = LIST + id;
          afterEdit();
          if (!pendingKey) rebuild(true);
        }
      });
    }

    function currentListId() { return group.indexOf(LIST) === 0 ? group.substring(LIST.length) : null; }

    function channelMenu(ch) {
      var a = acc(), key = 'live:' + ch.id;
      var lists = Store.favLists(a.id);
      var listId = currentListId();
      var items = [
        { label: t('action_play'), icon: 'play', ok: function () { play(ch); } },
        { label: Store.isFav(a.id, key) ? t('action_fav_remove') : t('action_fav_add'), icon: 'star', ok: function () { toggleFav(ch); } },
        {
          label: t('fav_add_to_list'), icon: 'list', ok: function () {
            UI.menu({
              title: t('fav_add_to_list'),
              items: lists.map(function (l) {
                return { label: l.name || t('cat_favorites'), checked: l.items.indexOf(key) >= 0, ok: function () { if (l.items.indexOf(key) >= 0) Store.removeFromList(l.id, key); else Store.addToList(l.id, key); afterEdit(); } };
              }).concat([{ label: '+ ' + t('fav_new_list'), ok: function () { newList(key); } }])
            });
          }
        }
      ];
      if (listId) items.push({ label: t('fav_remove_from_list'), icon: 'close', ok: function () { Store.removeFromList(listId, key); afterEdit(); } });
      if (!vis.kids) {
        items.push({ label: t('action_move'), icon: 'list', ok: function () { moving = { key: key, scope: listId ? 'list:' + listId : 'live:' + group, id: ch.id }; cList.reset(); UI.toast(t('action_move')); } });
        items.push({ label: t('action_rename'), icon: 'settings', ok: function () { UI.prompt({ title: t('action_rename'), value: vis.liveName(ch), onOk: function (v) { Store.rename(a.id, key, v); afterEdit(); } }); } });
        items.push({ label: t('action_hide'), icon: 'close', ok: function () { Store.toggleHidden(a.id, key); afterEdit(); UI.toast(t('set_hidden', Store.custom(a.id).hidden.length)); } });
      }
      if (ch.archiveDays > 0) items.push({ label: t('epg_catchup'), icon: 'history', ok: function () { focusChannel(ch); enterEpg(); } });
      items.push({ label: t('guide'), icon: 'guide', ok: function () { focusChannel(ch); enterEpg(); } });
      UI.menu({ title: vis.liveName(ch), items: items });
    }

    function groupMenu(gr) {
      var a = acc();
      if (!gr || gr.id === CAT_NEW || vis.kids) return;
      if (gr.id.charAt(0) === '*' && !gr.isList) return;
      var items = [];
      if (gr.isList) {
        var id = gr.id.substring(LIST.length);
        items.push({ label: t('action_rename'), icon: 'settings', ok: function () { var l = Store.favLists(a.id).filter(function (x) { return x.id === id; })[0]; UI.prompt({ title: t('action_rename'), value: l ? l.name : '', onOk: function (v) { Store.renameList(id, U.trim(v)); afterEdit(); } }); } });
        items.push({ label: t('action_move_up'), icon: 'list', ok: function () { Store.editPd(function (p) { var ids = p.favLists.map(function (x) { return x.id; }); var m = Store.moved(ids, id, -1); p.favLists = m.map(function (i) { return p.favLists.filter(function (x) { return x.id === i; })[0]; }); }); afterEdit(); } });
        items.push({ label: t('action_move_down'), icon: 'list', ok: function () { Store.editPd(function (p) { var ids = p.favLists.map(function (x) { return x.id; }); var m = Store.moved(ids, id, 1); p.favLists = m.map(function (i) { return p.favLists.filter(function (x) { return x.id === i; })[0]; }); }); afterEdit(); } });
        items.push({ label: t('fav_delete_list'), icon: 'close', ok: function () { UI.confirm(t('fav_delete_list'), gr.label, t('action_delete'), function () { Store.deleteList(id); if (group === gr.id) group = CAT_ALL; rebuild(true); }, true); } });
      } else {
        var ck = 'livecat:' + gr.id, lk = 'live:' + gr.id;
        var catIds = function () { return vis.liveCats.map(function (c) { return c.id; }); };
        items.push({ label: t('action_move'), icon: 'list', ok: function () { moving = { key: gr.id, scope: 'cats' }; UI.toast(t('action_move')); } });
        items.push({ label: t('action_move_top'), icon: 'list', ok: function () { Store.move(a.id, 'cats:live', catIds(), gr.id, -100000); afterEdit(); } });
        items.push({ label: t('action_move_bottom'), icon: 'list', ok: function () { Store.move(a.id, 'cats:live', catIds(), gr.id, 100000); afterEdit(); } });
        items.push({ label: t('action_rename'), icon: 'settings', ok: function () { UI.prompt({ title: t('action_rename'), value: gr.label, onOk: function (v) { Store.rename(a.id, ck, v); afterEdit(); } }); } });
        items.push({ label: t('action_hide'), icon: 'close', ok: function () { Store.toggleHidden(a.id, ck); if (group === gr.id) group = CAT_ALL; rebuild(true); } });
        items.push({ label: Store.isLockedManually(a.id, lk) ? t('action_unlock') : t('action_lock'), icon: 'lock', ok: function () { UI.guarded(true, function () { Store.toggleLock(a.id, lk); rebuild(true); }); } });
        items.push({ label: t('action_reset_order'), icon: 'refresh', ok: function () { Store.resetOrder(a.id, 'live:' + gr.id); afterEdit(); } });
      }
      UI.menu({ title: gr.label, items: items });
    }

    /** Up/Down move the item while move mode is on; OK or Back ends it. */
    function moveKey(k) {
      var a = acc();
      if (k === 'ok' || k === 'back') { moving = null; cList.reset(); gList.reset(); return true; }
      if (k !== 'up' && k !== 'down') return true;
      var d = k === 'up' ? -1 : 1;
      if (moving.scope === 'cats') {
        Store.move(a.id, 'cats:live', vis.liveCats.map(function (c) { return c.id; }), moving.key, d);
        afterEdit();
        var gi = groups.map(function (x) { return x.id; }).indexOf(moving.key);
        if (gi >= 0) gList.go(gi);
        return true;
      }
      if (moving.scope.indexOf('list:') === 0) Store.moveInList(moving.scope.substring(5), moving.key, d);
      else Store.move(a.id, moving.scope, chans.map(function (c) { return c.id; }), moving.id, d);
      afterEdit();
      var ci = indexOfId(moving.id);
      if (ci >= 0) cList.go(ci);
      return true;
    }

    // ------------------------------------------------------------ lifecycle
    var onLib = function () { if (el.parentNode) rebuild(true); else dirty = true; };
    var onEpg = function () { if (el.parentNode) cList.reset(); };
    var dirty = true;
    FA.Repo.on('lib', onLib);
    FA.Repo.on('epg', onEpg);
    var onPlayerState = function (s) {
      if (!FA.Player.rect) return;
      if (s === 'error') { box.classList.remove('playing'); box.firstChild.textContent = t('player_error', ''); }
    };
    FA.Player.on('state', onPlayerState);

    return {
      el: el, zones: zones,
      show: function () {
        if (dirty || !vis || vis !== FA.Vis.get()) { dirty = false; rebuild(true); }
        if (returnTo) {
          var i = indexOfId(returnTo);
          returnTo = null;
          if (i >= 0) { cList.index = i; zones.cur = cList; cList.go(i, true); }
        }
        // the player may still run the channel: shrink it into the preview box
        if (FA.Player.req && FA.Player.req.kind === 'LIVE' && !FA.Player.req.isCatchup && currentCh && FA.Player.req.liveId === currentCh.id && Store.s.livePreview) {
          FA.Player.setRect(previewRect());
          box.classList.add('playing');
        } else if (FA.Player.req && !FA.Player.rect) FA.Player.stop();
      },
      hide: function () {
        clearTimeout(previewT);
        if (!S.keepPlayback) stopPreview();
        S.keepPlayback = false;
      },
      enter: function () { zones.enter(); },
      refocus: function () { zones.enter(); },
      key: function (k) {
        if (moving && (k === 'back' || k === 'ok')) return moveKey(k);
        if (k === 'back' && zones.cur === epgGroup) { zones.focus(cList); return true; }
        if (k === 'back' && zones.cur === cList) { zones.focus(gList); return true; }
        return zones.key(k);
      },
      destroy: function () {
        FA.Repo.off('lib', onLib); FA.Repo.off('epg', onEpg); FA.Player.off('state', onPlayerState);
        stopPreview();
      }
    };
  };
})(typeof window !== 'undefined' ? window : global);
