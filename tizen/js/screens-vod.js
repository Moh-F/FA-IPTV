/*
 * Movies and series: groups + poster grid, details with resume, seasons and episodes.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U, h = U.h, t = FA.t, UI = FA.UI, Store = FA.Store;
  var S = FA.Screens = FA.Screens || {};

  var CAT_ALL = '*all', CAT_FAV = '*fav', CAT_NEW = '*newest', CAT_CONT = '*continue';

  /** kind: movie | series */
  S.vodPage = function (shell, kind) {
    var isMovie = kind === 'movie';
    var el = h('div.vod');
    var colG = h('div.live-col.col-groups', h('div.col-title', { text: t(isMovie ? 'nav_movies' : 'nav_series') }));
    var gEl = h('div');
    colG.appendChild(gEl);
    var wrap = h('div.vod-grid-wrap');
    var title = h('div.col-title', U.mq(''));
    var sortBtn = h('div.btn.f.small.vod-sort');
    // title and sort button share one header row that keeps clear of the clock and the profile in the corner
    var head = h('div.vod-head', title, sortBtn);
    var gridEl = h('div');
    wrap.appendChild(head); wrap.appendChild(gridEl);
    el.appendChild(colG); el.appendChild(wrap);

    var vis = null, groups = [], items = [], group = CAT_ALL, sort = 'default';
    var memory = {};

    var gList = new FA.F.List({
      el: gEl, rowH: 84,
      count: function () { return groups.length; },
      render: function (i) {
        var gr = groups[i];
        var row = h('div.grp-row', gr.locked ? FA.Theme.icon('lock') : null, U.mq(gr.label), h('span.cnt', { text: String(gr.count) }));
        if (gr.id === group) row.classList.add('sel');
        return row;
      },
      onFocus: U.debounce(function (i) { var gr = groups[i]; if (gr && gr.id !== group && !gr.locked) select(gr, false); }, 250),
      onOk: function (i) { select(groups[i], true); },
      onLong: function (i) { groupMenu(groups[i]); }
    });
    var grid = new FA.F.Grid({
      el: gridEl, cols: 6, cellH: 350,
      count: function () { return items.length; },
      render: function (i) {
        var it = items[i];
        var c = S.posterCard(it, kind);
        c.classList.remove('f');
        var a = Store.active();
        if (a && Store.isFav(a.id, kind + ':' + it.id)) c.appendChild(h('div.fav', { text: '★' }));
        return c;
      },
      onFocus: function (i) { memory[group] = i; },
      onOk: function (i) { open(items[i]); },
      onLong: function (i) { itemMenu(items[i]); },
      onKey: function (k) { if (k === 'red' || k === 'yellow') { var it = items[grid.index]; if (it) { Store.toggleFav(Store.active().id, kind + ':' + it.id); grid.redraw(grid.index); } return true; } return false; }
    });
    var sortGroup = new FA.F.Group({ el: head, sel: '.btn.f' });
    // ▲ on the first poster row reaches the sort button, ▼ from it goes back to the posters
    grid.links = { up: sortGroup };
    sortGroup.links = { down: grid };
    var zones = new FA.F.Zones([gList, grid, sortGroup], 1);
    sortBtn._ok = function () {
      UI.choose(t('sort_title'), [['default', t('sort_default')], ['newest', t('sort_newest')], ['az', t('sort_az')], ['rating', t('sort_rating')]], sort, function (v) { sort = v; load(); });
    };

    function catsOf() { return isMovie ? vis.movieCats : vis.seriesCats; }
    function byCat() { return isMovie ? vis.lib.moviesByCat : vis.lib.seriesByCat; }
    function locked() { return isMovie ? vis.lockedMovie : vis.lockedSeries; }
    function ok(x) { return isMovie ? vis.movieOk(x) : vis.seriesOk(x); }

    function rebuild() {
      vis = FA.Vis.get();
      if (!vis) { groups = []; items = []; gList.reset(0); grid.reset(0); return; }
      var a = vis.acc;
      var favCount = Store.favKeys(a).filter(function (k) { return k.indexOf(kind + ':') === 0; }).length;
      groups = [];
      if (favCount) groups.push({ id: CAT_FAV, label: '★ ' + t('cat_favorites'), count: favCount });
      var cont = continueItems();
      if (cont.length) groups.push({ id: CAT_CONT, label: t('home_continue'), count: cont.length });
      groups.push({ id: CAT_NEW, label: t(isMovie ? 'home_new_movies' : 'home_new_series'), count: 40 });
      groups.push({ id: CAT_ALL, label: t('cat_all'), count: (isMovie ? vis.allMovies() : vis.allSeries()).length });
      var bc = byCat(), lk = locked();
      catsOf().forEach(function (c) { groups.push({ id: c.id, label: vis.catName(kind, c), count: (bc[c.id] || []).length, locked: !!lk[c.id], name: c.name }); });
      var gi = groups.map(function (x) { return x.id; }).indexOf(group);
      if (gi < 0) { group = CAT_ALL; gi = groups.map(function (x) { return x.id; }).indexOf(CAT_ALL); }
      gList.reset(gi);
      load();
    }

    function continueItems() {
      var a = vis.acc, pd = Store.pd(), out = [], seen = {};
      Object.keys(pd.resume).map(function (k) { return pd.resume[k]; })
        .filter(function (r) { return r.accountId === a && !Store.isFinished(r) && r.kind === (isMovie ? 'MOVIE' : 'SERIES'); })
        .sort(function (x, y) { return y.updated - x.updated; })
        .forEach(function (r) {
          var it = isMovie ? vis.lib.movieById[r.itemId || r.key.substring(6)] : vis.lib.seriesById[r.seriesId];
          if (it && !seen[it.id]) { seen[it.id] = 1; out.push(it); }
        });
      return out;
    }

    function load() {
      var list;
      var a = vis.acc;
      if (group === CAT_ALL) list = isMovie ? vis.allMovies() : vis.allSeries();
      else if (group === CAT_FAV) {
        var idx = isMovie ? vis.lib.movieById : vis.lib.seriesById;
        list = Store.favKeys(a).filter(function (k) { return k.indexOf(kind + ':') === 0; }).map(function (k) { return idx[k.substring(kind.length + 1)]; }).filter(function (x) { return x && ok(x); });
      } else if (group === CAT_NEW) list = (isMovie ? vis.lib.recentMovies() : vis.lib.recentSeries()).filter(function (x) { return ok(x) && !locked()[x.categoryId]; });
      else if (group === CAT_CONT) list = continueItems();
      else list = (byCat()[group] || []).filter(ok);
      if (sort === 'newest') list = list.slice().sort(function (x, y) { return y.added - x.added; });
      else if (sort === 'az') list = list.slice().sort(function (x, y) { return String(x.name).localeCompare(String(y.name)); });
      else if (sort === 'rating') list = list.slice().sort(function (x, y) { return (+y.rating || 0) - (+x.rating || 0); });
      items = list;
      var gr = groups.filter(function (x) { return x.id === group; })[0];
      title.firstChild.textContent = (gr ? gr.label : '') + '  ·  ' + items.length;
      sortBtn.textContent = t('sort_title') + ': ' + t({ default: 'sort_default', newest: 'sort_newest', az: 'sort_az', rating: 'sort_rating' }[sort]);
      grid.reset(memory[group] || 0);
    }

    function select(gr, enter) {
      var go = function () {
        group = gr.id;
        load();
        gList.reset(gList.index);
        if (enter && items.length) zones.focus(grid, null, memory[group] || 0);
      };
      if (gr.locked) UI.guarded(true, function () { rebuild(); go(); }); else go();
    }

    function open(it) {
      var gr = groups.filter(function (x) { return x.id === group; })[0];
      var lockedNow = gr && gr.locked || !!locked()[it.categoryId] && !Store.unlocked;
      UI.guarded(lockedNow, function () { if (isMovie) S.openMovie(it); else S.openSeries(it); });
    }

    function itemMenu(it) {
      var a = Store.active(), key = kind + ':' + it.id;
      var items2 = [
        { label: t('action_info'), icon: 'info', ok: function () { open(it); } },
        { label: Store.isFav(a.id, key) ? t('action_fav_remove') : t('action_fav_add'), icon: 'star', ok: function () { Store.toggleFav(a.id, key); rebuild(); } }
      ];
      if (!vis.kids) items2.push({ label: t('action_hide'), icon: 'close', ok: function () { Store.toggleHidden(a.id, key); rebuild(); } });
      UI.menu({ title: it.name, items: items2 });
    }

    function groupMenu(gr) {
      var a = Store.active();
      if (!gr || gr.id.charAt(0) === '*' || vis.kids) return;
      var ck = kind + 'cat:' + gr.id, lk = kind + ':' + gr.id;
      var ids = function () { return catsOf().map(function (c) { return c.id; }); };
      UI.menu({
        title: gr.label, items: [
          { label: t('action_move_up'), icon: 'list', ok: function () { Store.move(a.id, 'cats:' + kind, ids(), gr.id, -1); rebuild(); } },
          { label: t('action_move_down'), icon: 'list', ok: function () { Store.move(a.id, 'cats:' + kind, ids(), gr.id, 1); rebuild(); } },
          { label: t('action_move_top'), icon: 'list', ok: function () { Store.move(a.id, 'cats:' + kind, ids(), gr.id, -100000); rebuild(); } },
          { label: t('action_rename'), icon: 'settings', ok: function () { UI.prompt({ title: t('action_rename'), value: gr.label, onOk: function (v) { Store.rename(a.id, ck, v); rebuild(); } }); } },
          { label: t('action_hide'), icon: 'close', ok: function () { Store.toggleHidden(a.id, ck); rebuild(); } },
          { label: Store.isLockedManually(a.id, lk) ? t('action_unlock') : t('action_lock'), icon: 'lock', ok: function () { UI.guarded(true, function () { Store.toggleLock(a.id, lk); rebuild(); }); } }
        ]
      });
    }

    var dirty = true;
    var onLib = function () { if (el.parentNode) rebuild(); else dirty = true; };
    FA.Repo.on('lib', onLib);
    return {
      el: el, zones: zones,
      show: function () { if (dirty || vis !== FA.Vis.get()) { dirty = false; rebuild(); } else grid.reset(); },
      enter: function () { zones.enter(); },
      refocus: function () { zones.enter(); },
      key: function (k) {
        return zones.key(k);
      },
      destroy: function () { FA.Repo.off('lib', onLib); }
    };
  };

  // ---------------------------------------------------------------- details
  function detailFrame(img, poster, name) {
    var el = h('div.screen.solid');
    var d = h('div.detail');
    var back = U.img(img, 'cover', '');
    back.classList.add('backdrop');
    d.appendChild(back);
    d.appendChild(h('div.shade'));
    var body = h('div.body');
    var p = U.img(poster, 'cover', name);
    p.classList.add('poster');
    body.appendChild(p);
    var info = h('div.grow');
    body.appendChild(info);
    d.appendChild(body);
    el.appendChild(d);
    return { el: el, info: info, setBackdrop: function (url) { if (!url) return; var nb = U.img(url, 'cover', ''); nb.classList.add('backdrop'); d.replaceChild(nb, d.firstChild); } };
  }

  function facts(info) {
    var out = h('div.facts');
    [['genre', info.genre], ['director', info.director], ['cast', info.cast]].forEach(function (f) {
      if (f[1]) out.appendChild(h('div.nowrap', h('b', { text: t(f[0]) + ': ' }), h('span', { text: f[1], dir: 'auto' })));
    });
    return out;
  }

  S.movieDetail = function (m) {
    var a = Store.active();
    var fr = detailFrame(m.poster, m.poster, m.name);
    var info = fr.info;
    var key = 'movie:' + m.id;
    var meta = h('div.meta');
    var plot = h('div.plot.clamp4', { dir: 'auto' });
    var factsBox = h('div');
    var btns = h('div');
    var ext = '';
    info.appendChild(h('h1', { text: m.name, dir: 'auto' }));
    info.appendChild(meta);
    info.appendChild(plot);
    info.appendChild(factsBox);
    info.appendChild(btns);
    if (m.rating && +m.rating > 0) meta.appendChild(h('span.chip.acc', { text: '★ ' + (+m.rating).toFixed(1) }));
    var cat = FA.Repo.lib && FA.Repo.lib.movieCatName[m.categoryId];
    if (cat) meta.appendChild(h('span.chip', { text: cat, dir: 'auto' }));

    function drawButtons() {
      U.clear(btns);
      var r = Store.resume(key);
      var resumable = r && r.posMs >= 1000 && !Store.isFinished(r);
      var play = h('div.btn.f.primary', FA.Theme.icon('play'), ' ' + (resumable ? t('action_resume', U.dur(r.posMs)) : t('action_play')));
      play._ok = function () { UI.push(S.player(FA.Repo.playMovie(a, m, ext), {})); };
      btns.appendChild(play);
      if (resumable) {
        var re = h('div.btn.f', FA.Theme.icon('refresh'), ' ' + t('action_restart'));
        re._ok = function () { var req = FA.Repo.playMovie(a, m, ext); req.startAtMs = 0; UI.push(S.player(req, {})); };
        btns.appendChild(re);
      }
      var fav = h('div.btn.f', FA.Theme.icon('star'), ' ' + (Store.isFav(a.id, key) ? t('action_fav_remove') : t('action_fav_add')));
      fav._ok = function () { Store.toggleFav(a.id, key); drawButtons(); s.zones.enter(); };
      btns.appendChild(fav);
    }
    drawButtons();
    plot.textContent = '…';
    FA.Repo.movieInfo(a, m).then(function (mi) {
      plot.textContent = mi.plot || '';
      if (mi.year) meta.insertBefore(h('span.chip', { text: mi.year }), meta.firstChild);
      if (mi.duration) meta.appendChild(h('span.chip', { text: mi.duration }));
      if (mi.ext) ext = mi.ext;
      factsBox.appendChild(facts(mi));
      fr.setBackdrop(mi.backdrop);
    });
    var s = S.simple(fr.el);
    var show0 = s.show;
    s.show = function () { drawButtons(); show0(); };
    return s;
  };

  /** Next episode to watch: last started (not finished) or the one after the last finished. */
  function nextToWatch(seasons) {
    var all = [];
    Object.keys(seasons).sort(function (x, y) { return x - y; }).forEach(function (k) { all = all.concat(seasons[k]); });
    var best = null, bestT = 0, idx = -1;
    all.forEach(function (e, i) {
      var r = Store.resume('ep:' + e.id);
      if (r && r.updated > bestT) { bestT = r.updated; best = r; idx = i; }
    });
    if (!best) return { ep: all[0], all: all, resume: null };
    if (Store.isFinished(best) && idx + 1 < all.length) return { ep: all[idx + 1], all: all, resume: null };
    return { ep: all[idx], all: all, resume: best };
  }

  /** Plays an episode with the queue of following episodes ("next episode"). */
  S.playEpisode = function (a, s, all, e, fromStart) {
    var i = all.indexOf(e);
    var req = FA.Repo.playEpisode(a, s, e);
    if (fromStart) req.startAtMs = 0;
    UI.push(S.player(req, { series: s, episodes: all, index: i }));
  };

  S.playEpisodeById = function (a, s, episodeId) {
    FA.Repo.seriesInfo(a, s).then(function (si) {
      var all = [];
      Object.keys(si.seasons).sort(function (x, y) { return x - y; }).forEach(function (k) { all = all.concat(si.seasons[k]); });
      var e = all.filter(function (x) { return x.id === episodeId; })[0];
      if (e) S.playEpisode(a, s, all, e); else S.openSeries(s);
    });
  };

  S.seriesDetail = function (s) {
    var a = Store.active();
    var fr = detailFrame(s.cover, s.cover, s.name);
    var info = fr.info;
    var key = 'series:' + s.id;
    var meta = h('div.meta');
    var plot = h('div.plot.clamp2', { dir: 'auto', text: s.plot || '' });
    var btns = h('div');
    var seasonsEl = h('div.seasons');
    var epEl = h('div.ep-list');
    info.appendChild(h('h1', { text: s.name, dir: 'auto' }));
    info.appendChild(meta);
    info.appendChild(plot);
    info.appendChild(btns);
    info.appendChild(seasonsEl);
    info.appendChild(epEl);
    if (s.year) meta.appendChild(h('span.chip', { text: s.year }));
    if (s.rating && +s.rating > 0) meta.appendChild(h('span.chip.acc', { text: '★ ' + (+s.rating).toFixed(1) }));

    var data = null, season = null, eps = [], all = [];
    var btnGroup = new FA.F.Group({ el: btns });
    var seasonGroup = new FA.F.Group({ el: seasonsEl });
    var epList = new FA.F.List({
      el: epEl, rowH: 122,
      count: function () { return eps.length; },
      render: function (i) {
        var e = eps[i];
        var r = Store.resume('ep:' + e.id);
        var pct = r && r.durMs ? Math.round(r.posMs / r.durMs * 100) : 0;
        return h('div.ep-row',
          U.img(e.image || s.cover, 'cover', String(e.episode)),
          h('div.grow',
            h('div.n', { text: 'E' + U.pad(e.episode) + (e.duration ? '  ·  ' + e.duration : '') }),
            h('div.nowrap', { text: e.title || (t('player_next_ep')), dir: 'auto' }),
            pct ? h('div.bar', h('div', { style: { width: pct + '%' } })) : null));
      },
      onOk: function (i) { S.playEpisode(a, s, all, eps[i]); },
      onLong: function (i) {
        var e = eps[i];
        UI.menu({
          title: e.title, items: [
            { label: t('action_play'), icon: 'play', ok: function () { S.playEpisode(a, s, all, e); } },
            { label: t('action_restart'), icon: 'refresh', ok: function () { S.playEpisode(a, s, all, e, true); } },
            { label: t('mark_watched'), icon: 'check', ok: function () { Store.saveResume({ key: 'ep:' + e.id, accountId: a.id, kind: 'SERIES', title: s.name, poster: s.cover, posMs: 1, durMs: 1, seriesId: s.id, episodeId: e.id }); epList.reset(); } }
          ]
        });
      }
    });
    var zones = new FA.F.Zones([btnGroup, seasonGroup, epList]);

    function drawButtons() {
      U.clear(btns);
      if (data) {
        var nx = nextToWatch(data.seasons);
        if (nx.ep) {
          var label = nx.resume ? t('action_continue') + ' · S' + U.pad(nx.ep.season) + 'E' + U.pad(nx.ep.episode) + ' · ' + U.dur(nx.resume.posMs) : t('action_play') + ' · S' + U.pad(nx.ep.season) + 'E' + U.pad(nx.ep.episode);
          var p = h('div.btn.f.primary', FA.Theme.icon('play'), ' ' + label);
          p._ok = function () { S.playEpisode(a, s, all, nx.ep); };
          btns.appendChild(p);
        }
      }
      var fav = h('div.btn.f', FA.Theme.icon('star'), ' ' + (Store.isFav(a.id, key) ? t('action_fav_remove') : t('action_fav_add')));
      fav._ok = function () { Store.toggleFav(a.id, key); drawButtons(); btnGroup.focus(); };
      btns.appendChild(fav);
    }

    function drawSeasons() {
      U.clear(seasonsEl);
      Object.keys(data.seasons).sort(function (x, y) { return x - y; }).forEach(function (k) {
        var b = h('div.btn.f.small' + (String(k) === String(season) ? '.sel' : ''), { text: t('season_n', k) });
        b._key = function (dir) { return false; };
        b._ok = function () { pickSeason(k); zones.focus(epList, null, 0); };
        seasonsEl.appendChild(b);
      });
    }

    function pickSeason(k) {
      season = k;
      eps = data.seasons[k] || [];
      drawSeasons();
      epList.reset(0);
    }

    epEl.appendChild(UI.spinner());
    FA.Repo.seriesInfo(a, s).then(function (si) {
      data = si;
      U.clear(epEl);
      epList.el = epEl;
      epEl.appendChild(epList.inner);
      if (si.plot) plot.textContent = si.plot;
      if (si.genre) meta.appendChild(h('span.chip', { text: si.genre, dir: 'auto' }));
      fr.setBackdrop(si.backdrop);
      Object.keys(si.seasons).sort(function (x, y) { return x - y; }).forEach(function (k) { all = all.concat(si.seasons[k]); });
      var nx = nextToWatch(si.seasons);
      pickSeason(nx.ep ? nx.ep.season : Object.keys(si.seasons)[0]);
      if (nx.ep) epList.index = Math.max(0, eps.indexOf(nx.ep));
      epList.reset();
      drawButtons();
      if (!all.length) epEl.appendChild(h('div.empty', { text: t('empty_list') }));
      zones.enter();
    });
    drawButtons();

    return {
      el: fr.el, zones: zones,
      show: function () { drawButtons(); if (data) epList.reset(); setTimeout(function () { zones.enter(); }, 0); },
      refocus: function () { zones.enter(); },
      key: function (k) { return zones.key(k); }
    };
  };
})(typeof window !== 'undefined' ? window : global);
