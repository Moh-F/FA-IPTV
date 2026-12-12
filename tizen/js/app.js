/*
 * Boot: stage scaling, remote keys (long press on OK = menu), splash with real progress, profiles, exit.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U, h = U.h, t = FA.t;

  var App = { scale: 1 };
  FA.App = App;

  function fit() {
    var w = g.innerWidth || 1920, hh = g.innerHeight || 1080;
    App.scale = Math.min(w / 1920, hh / 1080);
    var st = document.getElementById('stage');
    st.style.transform = st.style.webkitTransform = 'scale(' + App.scale + ')';
  }

  // ---------------------------------------------------------------- keys with long press on OK
  var okDown = 0, okTimer = null, longFired = false;
  var lastInput = U.now();
  App.lastInput = function () { return lastInput; };

  function onKeyDown(ev) {
    var k = FA.F.CODES[ev.keyCode];
    lastInput = U.now();
    if (!k) return;
    if (FA.UI.isEditing()) {
      // let the TV keyboard work; only our leave keys
      if (k === 'done' || k === 'cancel' || k === 'back' || ((k === 'up' || k === 'down') && !ev.repeat)) { ev.preventDefault(); FA.UI.key(k); }
      return;
    }
    if (k === 'back' && ev.keyCode === 8 && ev.target && ev.target.tagName === 'INPUT') return;
    ev.preventDefault();
    if (k === 'ok') {
      if (okDown) return; // auto repeat while held
      okDown = U.now();
      longFired = false;
      okTimer = setTimeout(function () { longFired = true; FA.UI.key('longok'); }, 550);
      return;
    }
    FA.UI.key(k);
  }

  function onKeyUp(ev) {
    var k = FA.F.CODES[ev.keyCode];
    if (k !== 'ok' || !okDown) return;
    clearTimeout(okTimer);
    okDown = 0;
    if (!longFired) FA.UI.key('ok');
  }

  App.exit = function () {
    FA.Store.flush();
    FA.Usage.flush();
    try { FA.Player.stop(); } catch (e) { /* ignore */ }
    try { tizen.application.getCurrentApplication().exit(); } catch (e) { g.close(); }
  };

  App.askExit = function () {
    FA.UI.confirm(t('exit_title'), t('exit_text'), t('exit_yes'), App.exit);
  };

  // ---------------------------------------------------------------- splash with real steps
  function splash(done) {
    var bar = h('div');
    var pct = h('div.splash-pct', { text: '0%' });
    var label = h('div.splash-label', { text: '' });
    var logo = h('div.splash-logo', FA.Theme.logo(FA.VERSION));
    var el = h('div.screen.splash', h('div.splash-box', logo, h('div.splash-title', { text: 'FA IPTV' }), h('div.splash-bar', bar), pct, label),
      h('div.splash-ver', { text: 'v' + FA.VERSION + ' · Samsung Smart TV' }));
    FA.UI.reset({ el: el });
    var started = U.now();
    var steps = [
      { label: 'splash_accounts', run: function () { var a = FA.Store.active(); return a ? FA.Repo.loadCache(a) : null; } },
      {
        label: 'splash_library', run: function () {
          var a = FA.Store.active();
          // Saved lists open at once; a refresh at start-up only when there is nothing saved yet. Old lists are
          // renewed later in the background (timers below), so opening the app never waits for the server.
          if (a) {
            if (!FA.Repo.lib) FA.Repo.refresh(a).then(null, function () { /* error shown in the shell */ });
            else setTimeout(function () { FA.Repo.startXmltv(a); }, 4000);
          }
          return null;
        }
      },
      { label: 'splash_ready', run: function () { return null; } }
    ];
    var i = 0;
    function next() {
      if (i >= steps.length) {
        // no artificial wait: the app opens as soon as the saved lists are read
        FA.Log.i('init', 'splash ' + (U.now() - started) + ' ms');
        done();
        return;
      }
      var s = steps[i];
      label.textContent = t(s.label);
      var r;
      try { r = s.run(); } catch (e) { FA.Log.e('init', 'splash step', e); }
      Promise.resolve(r).then(null, function (e) { FA.Log.e('init', 'splash step', e); }).then(function () {
        i++;
        var p = Math.round(i / steps.length * 100);
        bar.style.width = p + '%';
        pct.textContent = p + '%';
        next();
      });
    }
    next();
  }

  App.start = function () {
    var a = FA.Store.active();
    if (!a) { FA.UI.reset(FA.Screens.welcome()); return; }
    FA.UI.reset(FA.Screens.shell());
    if (FA.Store.profiles().length > 1 && FA.Store.s.askProfile) FA.UI.push(FA.Screens.who());
  };

  /** Data from another device arrived: first start → into the app; the active server went away → the next one. */
  function onSynced(e) {
    var UI = FA.UI, a = FA.Store.active();
    var onWelcome = UI.stack().length && UI.stack()[0].isWelcome;
    if (a && (e.fresh || onWelcome)) {
      App.useAccount(a).then(null, function () { /* shown in the shell */ });
      App.start();
      return;
    }
    if (!a) { if (!onWelcome) { FA.Repo.clear(); UI.reset(FA.Screens.welcome()); } return; }
    if (!e.prevActive || e.prevActive.id !== a.id) App.useAccount(a).then(null, function () { /* shown in the shell */ });
    FA.Theme.apply();
    FA.UI.ribbon();
  }

  /** Switches the active account (library follows). */
  App.useAccount = function (a, force) {
    FA.Store.update({ activeAccount: a.id });
    return FA.Repo.activate(a, force);
  };

  // ---------------------------------------------------------------- periodic work
  function timers() {
    // lists are renewed in the background every N hours (Settings → Data, 12 by default), never while the app opens:
    // first look 3 minutes after the start, then every 10 minutes
    function bgRefresh() {
      var a = FA.Store.active();
      if (a && FA.Repo.lib && FA.Repo.isStale() && !FA.Repo.loading) FA.Repo.refresh(a).then(null, function () { /* logged, old lists stay */ });
    }
    setTimeout(bgRefresh, 3 * 60000);
    setInterval(bgRefresh, 10 * 60000);
    // reminders / automatic channel start, screen saver after N idle minutes, theme that follows the sun
    setInterval(function () { if (FA.Reminders) FA.Reminders.check(); }, 10000);
    setInterval(function () { if (FA.Saver) FA.Saver.check(); }, 15000);
    setInterval(function () { FA.Usage.sample(); }, 30000);
    // channels that do not answer: once a day while the app sits on a menu
    setInterval(function () { if (FA.Broken) FA.Broken.maybeRun(); }, 5 * 60000);
    var wasNight = null;
    setInterval(function () {
      if (FA.Store.s.theme !== 'sun') return;
      var pl = FA.Sun.place(), n = FA.Sun.isNight(U.now(), pl[0], pl[1]);
      if (wasNight !== null && n !== wasNight) FA.Theme.apply();
      wasNight = n;
    }, 60000);
    // automatic place for the sun times: from the internet address, once a day (only while no city is chosen)
    setTimeout(function () { if (FA.Sun.auto()) FA.Sun.refreshIp(false); }, 20000);
    setInterval(function () { if (FA.Sun.auto()) FA.Sun.refreshIp(false); }, 6 * 3600000);
    // connection: network of the TV watched all the time, short check of internet + server every 5 minutes
    if (FA.NetCheck) FA.NetCheck.start();
    // sync with the phone app (GitHub)
    if (FA.Sync.enabled()) FA.Sync.start();
    // anonymous statistics (opt-out in settings), same dashboard as the Android app
    setTimeout(function () { if (FA.Telemetry) FA.Telemetry.start(); }, 15000);
    // silent update in the background (newer app code from GitHub, used from the next start)
    if (FA.Ota) FA.Ota.start();
    // app licence: trial / licence of this TV, checked at start and once a day (js/license.js)
    if (FA.Lic) {
      FA.Lic.start();
      FA.Lic.onChange = function (d) {
        if (d.warn && d.canPlay && d.st !== 'unknown' && FA.Store.s.licWarnDay !== new Date().toDateString()) {
          FA.Store.update({ licWarnDay: new Date().toDateString() });
          FA.UI.toast(FA.t(d.st === 'grace' ? 'lic_warn_grace' : 'lic_warn_trial', d.days), 6000);
        }
      };
    }
  }

  App.boot = function () {
    fit();
    g.addEventListener('resize', fit);
    FA.Store.init();
    FA.Usage.appStart();
    FA.Sync.init();
    FA.Sync.on('applied', onSynced);
    FA.I18n.set(FA.Store.s.lang);
    FA.Theme.apply();
    FA.F.registerKeys();
    FA.Player.init();
    FA.UI.ribbon();
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('keyup', onKeyUp, true);
    FA.Store.on('settings', function (keys) {
      if (keys.indexOf('palette') >= 0 || keys.indexOf('theme') >= 0 || keys.indexOf('sunLat') >= 0 || keys.indexOf('sunIp') >= 0 || keys.indexOf('textSize') >= 0 || keys.indexOf('fontWeight') >= 0 || keys.indexOf('fontWidth') >= 0 || keys.indexOf('infoOpacity') >= 0 || keys.indexOf('overlayOpacity') >= 0) FA.Theme.apply();
      if (keys.indexOf('showRibbon') >= 0) FA.UI.ribbon();
    });
    g.addEventListener('beforeunload', function () { FA.Store.flush(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) { FA.Store.flush(); FA.Usage.flush(); } });
    FA.Log.i('app', 'start v' + FA.VERSION + ' ' + FA.Player.engine() + ' ' + (g.innerWidth + 'x' + g.innerHeight) + ' ' + (navigator.userAgent || '').substring(0, 120));
    splash(function () { App.start(); timers(); if (FA.AppLock) FA.AppLock.start(); });
  };

  g.addEventListener('load', function () {
    try { App.boot(); } catch (e) {
      FA.Log.e('app', 'boot failed', e);
      document.body.innerHTML = '<div style="color:#fff;font:30px sans-serif;padding:80px">FA IPTV: ' + U.esc(e.message) + '</div>';
    }
  });
})(typeof window !== 'undefined' ? window : global);
