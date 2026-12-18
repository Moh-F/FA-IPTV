/*
 * Shell: side bar (icons, opens on focus), clock + profile, background refresh badge, tab pages. Home page.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U, h = U.h, t = FA.t, UI = FA.UI;
  var S = FA.Screens = FA.Screens || {};

  // same order as the side bar of the Android app
  var TABS = [
    ['home', 'home', 'nav_home'], ['search', 'search', 'nav_search'], ['live', 'live', 'nav_live'], ['movies', 'movie', 'nav_movies'],
    ['series', 'series', 'nav_series'], ['accounts', 'server', 'nav_accounts'], ['settings', 'settings', 'nav_settings']
  ];

  S.shell = function () {
    var el = h('div.screen.shell');
    var side = h('div.side');
    var content = h('div.content.grow');
    var clock = h('span.clock');
    var avatar = h('div.avatar');
    var badge = h('div.badge-refresh.hidden');
    el.appendChild(side);
    el.appendChild(content);
    content.appendChild(h('div.topbar', clock, avatar));
    el.appendChild(badge);

    side.appendChild(h('div.side-logo', FA.Theme.logo(), h('b', { text: 'FA IPTV' })));
    var items = {};
    TABS.forEach(function (tb) {
      var it = h('div.side-item.f', FA.Theme.icon(tb[1]), h('span', { text: t(tb[2]) }));
      it._tab = tb[0];
      it._ok = function () { shell.go(tb[0], true); };
      items[tb[0]] = it;
      side.appendChild(it);
    });
    var prof = h('div.side-item.f', h('div.avatar', { style: { width: '44px', height: '44px', fontSize: '22px' } }), h('span'));
    prof._ok = function () { UI.push(S.who()); };
    side.appendChild(h('div.side-bottom', prof));

    var sideGroup = new FA.F.Group({
      el: side,
      onFocus: function () { side.classList.add('open'); }
    });

    var pages = {};
    var cur = null, curTab = null, onSide = true;

    function makePage(tab) {
      switch (tab) {
        case 'home': return S.homePage(shell);
        case 'live': return S.livePage(shell);
        case 'movies': return S.vodPage(shell, 'movie');
        case 'series': return S.vodPage(shell, 'series');
        case 'search': return S.searchPage(shell);
        case 'accounts': return S.accountsPage(shell);
        case 'settings': return S.settingsPage(shell);
      }
      return null;
    }

    function drawProfile() {
      var p = FA.Store.profile();
      var col = FA.Store.profileColors[(p.color || 0) % FA.Store.profileColors.length];
      var name = p.name || t('profile_me');
      avatar.textContent = name.charAt(0).toUpperCase();
      avatar.style.background = col;
      var a2 = prof.firstChild;
      a2.textContent = avatar.textContent;
      a2.style.background = col;
      prof.lastChild.textContent = name + (p.kids ? ' · ' + t('profile_kids') : '');
    }

    function tick() {
      var d = new Date();
      clock.textContent = U.hhmm(d.getTime(), FA.Store.s.clock24);
    }
    var clockT = setInterval(tick, 10000);
    tick();

    function onProgress(p) {
      var s = FA.Store.s;
      if (p == null || s.refreshBadge === false) { badge.classList.add('hidden'); return; }
      badge.classList.remove('hidden');
      S.styleBadge(badge, s);
      badge.textContent = '⟳ ' + (p < 0 ? '…' : Math.round(p * 100) + '%');
    }

    function focusSide() {
      if (cur && cur.zones) cur.zones.leave();
      if (cur && cur.leave) cur.leave();
      onSide = true;
      sideGroup.focus(null, items[curTab]);
    }
    function focusPage() {
      if (!cur) return;
      var r = sideGroup.rect();
      sideGroup.blur();
      side.classList.remove('open');
      onSide = false;
      if (cur.enter) cur.enter(r); else if (cur.zones) cur.zones.enter();
    }

    var shell = {
      el: el, isShell: true,
      go: function (tab, enter) {
        if (tab !== curTab) {
          if (cur) { if (cur.hide) cur.hide(); U.remove(cur.el); }
          curTab = tab;
          cur = pages[tab] || (pages[tab] = makePage(tab));
          content.appendChild(cur.el);
          if (cur.show) cur.show();
          Object.keys(items).forEach(function (k) { items[k].classList.toggle('sel', k === tab); });
          content.classList.toggle('see', tab === 'live'); // live page: the preview box shows the video plane
        }
        if (enter) focusPage(); else if (onSide) sideGroup.focus(null, items[tab]);
      },
      page: function () { return cur; },
      tab: function () { return curTab; },
      focusSide: focusSide,
      show: function () {
        drawProfile();
        if (!curTab) { shell.go('home', false); focusPage(); return; }
        if (cur && cur.show) cur.show();
        if (onSide) sideGroup.focus(null, items[curTab]); else if (cur.refocus) cur.refocus(); else if (cur.zones) cur.zones.enter();
      },
      hide: function () { if (cur && cur.hide) cur.hide(); if (cur && cur.leave) cur.leave(); },
      refocus: function () { if (onSide) sideGroup.focus(null, items[curTab]); else if (cur.refocus) cur.refocus(); else if (cur.zones) cur.zones.enter(); },
      destroy: function () {
        clearInterval(clockT);
        FA.Repo.off('progress', onProgress);
        Object.keys(pages).forEach(function (k) { if (pages[k].destroy) pages[k].destroy(); });
      },
      key: function (k) {
        if (onSide) {
          var fwd = FA.I18n.rtl() ? 'left' : 'right';
          if (k === fwd) { focusPage(); return true; }
          if (k === 'back') { if (curTab !== 'home') { shell.go('home'); return true; } FA.App.askExit(); return true; }
          if (sideGroup.key(k)) {
            return true;
          }
          return FA.F.isDir(k);
        }
        if (cur && cur.key(k)) return true;
        var backDir = FA.I18n.rtl() ? 'right' : 'left';
        if (k === backDir) { focusSide(); return true; }
        // Back like the Android app: from any page straight to Home (cursor on Home in the side bar), on Home: leave?
        if (k === 'back') {
          if (curTab !== 'home') { shell.go('home'); focusSide(); return true; }
          FA.App.askExit();
          return true;
        }
        return FA.F.isDir(k);
      },
      reload: function () {
        // rebuild every page (language or profile changed)
        Object.keys(pages).forEach(function (k) { if (pages[k].destroy) pages[k].destroy(); U.remove(pages[k].el); });
        pages = {};
        var tab = curTab;
        cur = null; curTab = null;
        TABS.forEach(function (tb) { items[tb[0]].lastChild.textContent = t(tb[2]); });
        drawProfile();
        shell.go(tab || 'home', !onSide);
      }
    };
    FA.Repo.on('progress', onProgress);
    FA.Store.on('profile', function () { if (el.parentNode) shell.reload(); });
    S.current = shell;
    return shell;
  };

  /** Position, size, colour and opacity of the refresh indicator (Android: settings → lists). */
  S.styleBadge = function (b, s) {
    var pos = s.badgePos || 'br', sc = { s: 0.8, m: 1, l: 1.3 }[s.badgeSize] || 1;
    var colors = { white: ['#FFFFFF', '#0B1220'], amber: ['#F59E0B', '#0B1220'], green: ['#34D399', '#0B1220'] };
    var c = colors[s.badgeColor];
    var st = b.style;
    st.top = pos.charAt(0) === 't' ? '24px' : 'auto';
    st.bottom = pos.charAt(0) === 'b' ? (pos === 'br' && s.showRibbon ? '90px' : '30px') : 'auto';
    st.left = pos.charAt(1) === 'l' ? '150px' : 'auto';
    st.right = pos.charAt(1) === 'r' ? '40px' : 'auto';
    st.fontSize = Math.round(22 * sc) + 'px';
    st.padding = Math.round(10 * sc) + 'px ' + Math.round(20 * sc) + 'px';
    st.opacity = String((s.badgeOpacity || 85) / 100);
    st.background = c ? c[0] : '';
    st.color = c ? c[1] : '';
  };

  // ---------------------------------------------------------------- shared card builders
  S.posterCard = function (item, kind) {
    var name = item.name;
    var r = FA.Store.resume(kind === 'movie' ? 'movie:' + item.id : '');
    var c = h('div.card.poster.f',
      U.img(kind === 'movie' ? item.poster : item.cover, 'cover', name),
      item.rating && +item.rating > 0 ? h('div.rate', { text: '★ ' + (+item.rating).toFixed(1) }) : null,
      h('div.cap', U.mq(name)));
    if (r && r.durMs > 0 && !FA.Store.isFinished(r)) c.appendChild(h('div.prog', h('div', { style: { width: Math.round(r.posMs / r.durMs * 100) + '%' } })));
    return c;
  };

  S.channelCard = function (ch) {
    var a = FA.Store.active();
    return h('div.card.chan.f', U.img(ch.logo, '', ch.name), h('div.cap', U.mq(FA.Store.nameOf(a.id, 'live:' + ch.id, ch.name))));
  };

  /** Plays a live channel full screen with the given zapping queue. */
  S.playLive = function (ch, queue, groupLabel) {
    var a = FA.Store.active();
    if (!a) return;
    FA.Store.pushRecent(a.id, ch.id);
    S.keepPlayback = true;
    UI.push(S.player(FA.Repo.playLive(a, ch), { queue: queue || [ch], group: groupLabel }));
  };

  S.openMovie = function (m) { UI.push(S.movieDetail(m)); };
  S.openSeries = function (s) { UI.push(S.seriesDetail(s)); };

  // ---------------------------------------------------------------- home
  S.homePage = function (shell) {
    var el = h('div.home');
    var group = new FA.F.Group({ el: el, margin: 70, rows: true });
    var zones = new FA.F.Zones([group]);
    var dirty = true;

    function row(title, cards) {
      if (!cards.length) return;
      el.appendChild(h('div.hrow-title', { text: title }));
      el.appendChild(h('div.hrow', cards));
    }

    function visibleLive(vis, ids) {
      var out = [];
      ids.forEach(function (id) { var c = vis.lib.liveById[id]; if (c && vis.liveOk(c)) out.push(c); });
      return out;
    }

    function draw() {
      dirty = false;
      U.clear(el);
      var a = FA.Store.active();
      var lib = FA.Repo.lib;
      if (!a) return;
      if (!lib) {
        el.appendChild(h('div.hero', h('h1', { text: t('acc_welcome') }), h('p', { text: FA.Repo.loading ? t('splash_library') : (FA.Repo.error ? S.loginError(FA.Repo.error) : t('splash_library')) }),
          (function () { var b = h('div.btn.f.primary', FA.Theme.icon('refresh'), ' ' + t('retry')); b._ok = function () { FA.App.useAccount(a, true).then(null, function (e) { UI.alert(a.name, S.loginError(e)); }); }; return b; })()));
        if (FA.Repo.loading) el.appendChild(UI.spinner());
        return;
      }
      var vis = FA.Vis.get();
      var pd = FA.Store.pd();
      // continue watching
      var res = Object.keys(pd.resume).map(function (k) { return pd.resume[k]; })
        .filter(function (r) { return r.accountId === a.id && !FA.Store.isFinished(r) && r.posMs > 30000; })
        .sort(function (x, y) { return y.updated - x.updated; }).slice(0, 20);
      row(t('home_continue'), res.map(function (r) {
        var c = h('div.card.wide.f', U.img(r.poster, 'cover', r.title), h('div.cap', U.mq(r.title + (r.subtitle ? ' · ' + r.subtitle : ''))),
          h('div.prog', h('div', { style: { width: Math.round(r.posMs / Math.max(1, r.durMs) * 100) + '%' } })));
        c._ok = function () { resumeItem(a, r); };
        c._long = function () { UI.menu({ title: r.title, items: [{ label: t('action_delete'), icon: 'close', ok: function () { FA.Store.clearResume(r.key); draw(); group.refocus(); } }] }); };
        return c;
      }));
      // what this profile usually watches around this hour
      if (FA.Store.s.smartRow !== false) {
        var smart = FA.Usage.forThisTime(FA.Store.profileId, a.id).map(function (w) {
          var id = w.key.substring(w.key.indexOf(':') + 1), c;
          if (w.key.indexOf('live:') === 0) { var ch = lib.liveById[id]; if (!ch || !vis.liveOk(ch)) return null; c = S.channelCard(ch); c._ok = function () { S.playLive(ch, [ch], ''); }; return c; }
          if (w.key.indexOf('movie:') === 0) { var m = lib.movieById[id]; if (!m || !vis.movieOk(m)) return null; c = S.posterCard(m, 'movie'); c._ok = function () { S.openMovie(m); }; return c; }
          if (w.key.indexOf('series:') === 0) { var se = lib.seriesById[id]; if (!se || !vis.seriesOk(se)) return null; c = S.posterCard(se, 'series'); c._ok = function () { S.openSeries(se); }; return c; }
          return null;
        }).filter(Boolean);
        row(t('home_for_now'), smart);
      }
      // favourite and recent channels
      var favIds = FA.Store.favKeys(a.id).filter(function (k) { return k.indexOf('live:') === 0; }).map(function (k) { return k.substring(5); });
      var favs = visibleLive(vis, favIds);
      row(t('home_fav_channels'), favs.slice(0, 40).map(function (ch) { var c = S.channelCard(ch); c._ok = function () { S.playLive(ch, favs, t('cat_favorites')); }; return c; }));
      var rec = visibleLive(vis, FA.Store.recent(a.id));
      row(t('home_recent_channels'), rec.slice(0, 20).map(function (ch) { var c = S.channelCard(ch); c._ok = function () { S.playLive(ch, rec, t('cat_recent')); }; return c; }));
      // favourite films/series
      var vf = FA.Store.favKeys(a.id).filter(function (k) { return k.indexOf('movie:') === 0 || k.indexOf('series:') === 0; });
      row(t('home_fav_vod'), vf.slice(0, 40).map(function (k) {
        if (k.indexOf('movie:') === 0) { var m = lib.movieById[k.substring(6)]; if (!m) return null; var c = S.posterCard(m, 'movie'); c._ok = function () { S.openMovie(m); }; return c; }
        var s = lib.seriesById[k.substring(7)]; if (!s) return null; var c2 = S.posterCard(s, 'series'); c2._ok = function () { S.openSeries(s); }; return c2;
      }).filter(function (x) { return !!x; }));
      {
        row(t('home_new_movies'), lib.recentMovies().filter(function (m) { return vis.movieOk(m) && !vis.lockedMovie[m.categoryId]; }).slice(0, 30).map(function (m) { var c = S.posterCard(m, 'movie'); c._ok = function () { S.openMovie(m); }; return c; }));
        row(t('home_new_series'), lib.recentSeries().filter(function (s) { return vis.seriesOk(s) && !vis.lockedSeries[s.categoryId]; }).slice(0, 30).map(function (s) { var c = S.posterCard(s, 'series'); c._ok = function () { S.openSeries(s); }; return c; }));
      }
      if (!el.querySelector('.f')) {
        var b = h('div.btn.f.primary', FA.Theme.icon('live'), ' ' + t('nav_live'));
        b._ok = function () { shell.go('live', true); };
        el.appendChild(h('div.hero', h('h1', { text: a.name, dir: 'auto' }), h('p', { text: t('acc_counts', lib.raw.live.length, lib.raw.movies.length, lib.raw.series.length) }), b));
      }
    }

    function resumeItem(a, r) {
      var lib = FA.Repo.lib;
      if (r.kind === 'MOVIE') { var m = lib.movieById[r.itemId || r.key.substring(6)]; if (m) UI.push(S.player(FA.Repo.playMovie(a, m), {})); return; }
      if (r.kind === 'SERIES') {
        var s = lib.seriesById[r.seriesId];
        if (s) S.playEpisodeById(a, s, r.episodeId);
      }
    }

    var onLib = function () { dirty = true; if (el.parentNode) { draw(); if (shell.page() && shell.page().el === el) group.refocus(); } };
    // a background refresh starting / ending does not touch a page that already shows the lists (no flicker)
    var onLoading = function () { if (!FA.Repo.lib) onLib(); };
    FA.Repo.on('lib', onLib);
    FA.Repo.on('loading', onLoading);
    return {
      el: el, zones: zones,
      show: function () { draw(); },
      enter: function () { zones.enter(); },
      key: function (k) { return zones.key(k); },
      destroy: function () { FA.Repo.off('lib', onLib); FA.Repo.off('loading', onLoading); }
    };
  };

})(typeof window !== 'undefined' ? window : global);
