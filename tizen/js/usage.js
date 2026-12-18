/*
 * Device statistics like the Android app (kept on this TV): watch time per item / profile / server and per hour
 * of the day (for the home row "for this time of day"), logins, list sizes, starts and failures per server,
 * data volume of the app's own requests. Plus the statistics screen.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U, h = U.h, t = FA.t;

  var LS = g.localStorage;
  var d = null, saveT = null;
  function fresh() { return { since: U.now(), appStarts: 0, rx: 0, accounts: {}, watch: [], errors: 0 }; }
  function data() {
    if (!d) { try { d = JSON.parse((LS && LS.getItem('fa.usage')) || 'null'); } catch (e) { d = null; } d = d || fresh(); }
    return d;
  }
  function save() { clearTimeout(saveT); saveT = setTimeout(Usage.flush, 5000); }
  function acc(id) { var x = data().accounts; return x[id] || (x[id] = { logins: 0, lastLogin: 0, loginErrors: 0, rx: 0, live: 0, movies: 0, series: 0, liveCats: 0, movieCats: 0, seriesCats: 0, refreshes: 0, starts: 0, failures: 0, startMsSum: 0 }); }

  var Usage = {};
  Usage.data = data;
  Usage.flush = function () { clearTimeout(saveT); try { if (LS && d) LS.setItem('fa.usage', JSON.stringify(d)); } catch (e) { /* full */ } };
  Usage.appStart = function () { data().appStarts++; save(); };
  Usage.login = function (id, ok) { var a = acc(id); if (ok) { a.logins++; a.lastLogin = U.now(); } else a.loginErrors++; save(); };
  Usage.counts = function (l) {
    var a = acc(l.accountId);
    a.live = l.live.length; a.movies = l.movies.length; a.series = l.series.length;
    a.liveCats = l.liveCats.length; a.movieCats = l.movieCats.length; a.seriesCats = l.seriesCats.length;
    a.countedAt = U.now(); a.refreshes++; save();
  };
  Usage.started = function (id, ms) { var a = acc(id); a.starts++; a.startMsSum += ms; save(); };
  Usage.failed = function (id) { acc(id).failures++; save(); };

  /** Adds watch time of a play request for a profile (series are counted as the series). */
  Usage.watch = function (profile, account, r, ms, started) {
    if (ms <= 0 && !started) return;
    var u = data();
    var key = r.seriesId ? 'series:' + r.seriesId : r.key;
    var w = null;
    for (var i = 0; i < u.watch.length; i++) { var x = u.watch[i]; if (x.profile === profile && x.account === account && x.key === key) { w = x; break; } }
    if (!w) { w = { profile: profile, account: account, key: key, name: r.title, kind: r.kind, ms: 0, plays: 0, last: 0, hours: [], image: '' }; u.watch.push(w); }
    if (w.hours.length !== 24) { w.hours = []; for (var k = 0; k < 24; k++) w.hours.push(0); }
    w.hours[new Date().getHours()] += ms;
    w.ms += ms; if (started) w.plays++;
    w.last = U.now(); w.name = r.title || w.name; w.image = r.poster || w.image;
    if (u.watch.length > 4000) u.watch = u.watch.sort(function (a, b) { return b.last - a.last; }).slice(0, 3000);
    save();
  };

  /** What this profile usually watches around this hour (±1 h), best first. */
  Usage.forThisTime = function (profile, account, max) {
    var hh = new Date().getHours();
    function near(w) { return w.hours.length !== 24 ? 0 : w.hours[(hh + 23) % 24] / 2 + w.hours[hh] + w.hours[(hh + 1) % 24] / 2; }
    return data().watch.filter(function (w) { return w.profile === profile && w.account === account; })
      .map(function (w) { return [w, near(w)]; }).filter(function (x) { return x[1] >= 5 * 60000; })
      .sort(function (a, b) { return b[1] - a[1]; }).slice(0, max || 12).map(function (x) { return x[0]; });
  };

  /** App requests since the last call, given to the active server. */
  Usage.sample = function () {
    var rx = FA.Net.stats.rx, u = data();
    if (Usage._lastRx == null || rx < Usage._lastRx) { Usage._lastRx = rx; return; }
    var dr = rx - Usage._lastRx;
    Usage._lastRx = rx;
    if (!dr) return;
    u.rx += dr;
    var a = FA.Store.active();
    if (a) acc(a.id).rx += dr;
    save();
  };
  Usage.reset = function () { d = fresh(); Usage.flush(); };
  FA.Usage = Usage;

  // ---------------------------------------------------------------- statistics screen
  function hours(ms) { var m = Math.round(ms / 60000); return Math.floor(m / 60) + ' h ' + U.pad(m % 60) + ' min'; }
  function kindName(k) { return t(k === 'LIVE' ? 'nav_live' : k === 'MOVIE' ? 'nav_movies' : 'nav_series'); }

  FA.Screens = FA.Screens || {};
  FA.Screens.stats = function () {
    var S = FA.Screens, Store = FA.Store;
    Usage.sample();
    var u = data();
    var el = h('div.screen.solid.stats');
    var page = h('div.stats-page');
    el.appendChild(page);
    var names = {};
    Store.profiles().forEach(function (p) { names[p.id] = p.name || t('profile_me'); });
    var totalMs = u.watch.reduce(function (s, w) { return s + w.ms; }, 0);
    function pct(ms) { return totalMs > 0 ? ' · ' + Math.round(ms * 100 / totalMs) + '%' : ''; }
    function section(title) { page.appendChild(h('div.st-sec', { text: title })); }
    function card(title, lines) {
      var c = h('div.st-card.f', title ? h('div.st-t', { text: title, dir: 'auto' }) : null);
      lines.forEach(function (l) { if (l) c.appendChild(h('div.st-line', h('span.k', { text: l[0], dir: 'auto' }), h('span.v', { text: l[1], dir: 'auto' }))); });
      page.appendChild(c);
    }
    page.appendChild(h('div.st-head', h('div.page-title', { text: t('stats_title') }), h('div.muted', { text: t('stats_since', U.dateShort(u.since)) })));
    var tiles = h('div.st-tiles');
    [[t('stats_watch_total'), hours(totalMs)], ['▼ ' + t('stats_received'), U.bytes(u.rx)],
      [t('stats_logins'), String(Object.keys(u.accounts).reduce(function (s, k) { return s + u.accounts[k].logins; }, 0))],
      [t('stats_app_starts'), String(u.appStarts)], [t('stats_plays'), String(u.watch.reduce(function (s, w) { return s + w.plays; }, 0))],
      [t('nav_accounts'), String(Store.accounts().length)], [t('stats_profiles'), String(Store.profiles().length)]
    ].forEach(function (x) { tiles.appendChild(h('div.st-tile', h('div.v', { text: x[1] }), h('div.k', { text: x[0] }))); });
    page.appendChild(tiles);

    section(t('stats_servers'));
    Store.data.accounts.forEach(function (a) {
      var au = u.accounts[a.id];
      var w = u.watch.filter(function (x) { return x.account === a.id; });
      var lines = [[t('stats_type'), a.type]];
      if (a.status) lines.push([t('stats_status'), a.status]);
      if (a.expires > 0) lines.push([t('stats_expires'), U.dateShort(a.expires) + '  (' + t('stats_days_left', Math.floor((a.expires - U.now()) / 86400000)) + ')']);
      if (a.maxConnections > 0) lines.push([t('stats_connections'), String(a.maxConnections)]);
      if (au) {
        lines.push([t('nav_live'), au.live + '  (' + au.liveCats + ' ' + t('stats_groups') + ')']);
        lines.push([t('nav_movies'), au.movies + '  (' + au.movieCats + ' ' + t('stats_groups') + ')']);
        lines.push([t('nav_series'), au.series + '  (' + au.seriesCats + ' ' + t('stats_groups') + ')']);
        lines.push([t('stats_logins'), au.logins + (au.loginErrors ? '  ·  ✗ ' + au.loginErrors : '') + (au.lastLogin ? '  ·  ' + U.dateShort(au.lastLogin) + ' ' + U.hhmm(au.lastLogin, Store.s.clock24) : '')]);
        lines.push([t('stats_refreshes'), String(au.refreshes)]);
        lines.push([t('stats_data'), '▼ ' + U.bytes(au.rx)]);
        var tries = au.starts + au.failures;
        if (tries > 0) {
          lines.push([t('stats_success'), Math.round(au.starts * 100 / tries) + ' %  (' + au.starts + ' / ' + tries + ')']);
          if (au.starts > 0) lines.push([t('stats_start_avg'), (au.startMsSum / au.starts / 1000).toFixed(1) + ' s']);
        }
        var br = FA.Broken ? FA.Broken.count(a.id) : 0;
        if (br > 0) lines.push([t('stats_broken'), String(br)]);
      }
      var ms = w.reduce(function (s, x) { return s + x.ms; }, 0);
      lines.push([t('stats_watch_total'), hours(ms) + pct(ms)]);
      ['LIVE', 'MOVIE', 'SERIES'].forEach(function (k) {
        var km = w.filter(function (x) { return x.kind === k; }).reduce(function (s, x) { return s + x.ms; }, 0);
        if (km > 0) lines.push(['   ' + kindName(k), hours(km)]);
      });
      card(a.name, lines);
    });

    section(t('stats_profiles'));
    Store.profiles().forEach(function (p) {
      var w = u.watch.filter(function (x) { return x.profile === p.id; });
      var ms = w.reduce(function (s, x) { return s + x.ms; }, 0);
      var pd = Store.data.pdata[p.id];
      var lines = [[t('stats_watch_total'), hours(ms) + pct(ms)], [t('stats_items'), String(w.length)]];
      if (pd) {
        lines.push([t('stats_favs'), pd.favLists.reduce(function (s, l) { return s + l.items.length; }, 0) + '  (' + pd.favLists.length + ' ' + t('stats_lists') + ')']);
        lines.push([t('stats_resume'), String(Object.keys(pd.resume || {}).length)]);
      }
      w.slice().sort(function (a, b) { return b.ms - a.ms; }).slice(0, 3).forEach(function (x) { lines.push(['   ★ ' + x.name, hours(x.ms)]); });
      card(names[p.id] + (p.kids ? '  · ' + t('profile_kids') : ''), lines);
    });

    ['LIVE', 'MOVIE', 'SERIES'].forEach(function (k) {
      var m = {};
      u.watch.filter(function (x) { return x.kind === k; }).forEach(function (x) {
        var id = x.account + '|' + x.key;
        var e = m[id] || (m[id] = { name: x.name, ms: 0, plays: 0 });
        e.ms += x.ms; e.plays += x.plays;
      });
      var top = Object.keys(m).map(function (id) { return m[id]; }).sort(function (a, b) { return b.ms - a.ms; }).slice(0, 25);
      if (!top.length) return;
      section(t('stats_top', kindName(k)));
      card('', top.map(function (x, i) { return [(i + 1) + '.  ' + x.name, x.plays + '×   ' + hours(x.ms)]; }));
    });

    section(t('stats_device'));
    card('', [['App', 'v' + FA.VERSION + ' (' + FA.BUILD + ')'], [t('stats_model'), '…'],
      [t('stats_screen'), (g.screen ? g.screen.width + '×' + g.screen.height : '')], [t('stats_engine'), FA.Player.engine()], [t('stats_quality_known'), String(FA.Quality ? FA.Quality.count() : 0)]]);
    var modelV = U.$$('.st-card .v', page).filter(function (x) { return x.textContent === '…'; })[0];
    if (FA.Telemetry && FA.Telemetry.model && modelV) FA.Telemetry.model(function (m) { modelV.textContent = m.model + ' · ' + m.os; });
    var reset = h('div.btn.f', { text: t('stats_reset'), style: { marginTop: '30px' } });
    reset._ok = function () { FA.UI.confirm(t('stats_reset') + '?', '', t('action_delete'), function () { Usage.reset(); FA.UI.pop(); }, true); };
    page.appendChild(reset);
    return S.simple(el);
  };
})(typeof window !== 'undefined' ? window : global);
