/*
 * Welcome, account editor (Xtream Codes / M3U), accounts page.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U, h = U.h, t = FA.t, UI = FA.UI;
  var S = FA.Screens = FA.Screens || {};

  function solidScreen(cls) { return h('div.screen.solid' + (cls ? '.' + cls : '')); }

  /** Generic screen built from one focus Group over its element. */
  S.simple = function (el, opts) {
    opts = opts || {};
    var group = new FA.F.Group({ el: el, margin: 80 });
    var zones = new FA.F.Zones([group]);
    var s = {
      el: el, zones: zones,
      show: function () { setTimeout(function () { zones.enter(); }, 0); },
      refocus: function () { zones.enter(); },
      key: function (k) { if (opts.key && opts.key(k)) return true; return zones.key(k); },
      destroy: opts.destroy
    };
    return s;
  };

  S.welcome = function () {
    var el = solidScreen('who');
    var logo = h('div.splash-logo', FA.Theme.logo(FA.VERSION));
    var bx = h('div.btn.f.primary', { text: t('acc_add_xtream') });
    var bm = h('div.btn.f', { text: t('acc_add_m3u') });
    bx._ok = function () { UI.push(S.accountEdit(null, 'XTREAM')); };
    bm._ok = function () { UI.push(S.accountEdit(null, 'M3U')); };
    var rs = h('div.btn.f', { text: '☁ ' + t('restore_title') });
    rs._ok = function () { S.restoreDialog(); };
    var lang = h('div.btn.f.small', { text: FA.I18n.lang.toUpperCase() + ' · ' + t('set_language') });
    lang._ok = function () { S.pickLanguage(function () { UI.reset(S.welcome()); }); };
    el.style.paddingTop = '150px';
    el.appendChild(h('div', { style: { textAlign: 'center' } },
      logo,
      h('h1', { text: t('acc_welcome') }),
      h('p.muted', { text: t('acc_welcome_sub'), style: { maxWidth: '1200px', margin: '0 auto 40px', fontSize: '28px' } }),
      h('div', bx, bm, rs), h('div', { style: { marginTop: '30px' } }, lang),
      h('p.muted.small', { text: t('acc_privacy_note'), style: { marginTop: '40px' } })));
    var scr = S.simple(el, { key: function (k) { if (k === 'back') { FA.App.askExit(); return true; } return false; } });
    scr.isWelcome = true;
    return scr;
  };

  /** Restore from the cloud: the restore key of another device, or repository + token + pass phrase. */
  S.restoreDialog = function () {
    var Sync = FA.Sync;
    function run(repo, token, pass) {
      UI.toast(t('sync_working'), 60000);
      Sync.restore(repo, token, pass).then(function (err) {
        if (err) { UI.alert(t('restore_title'), err); return; }
        var n = FA.Store.data.accounts.length;
        UI.toast(t('sync_restored', n, FA.Store.data.profiles.length));
        if (!n) UI.alert(t('restore_title'), t('sync_empty'));
      });
    }
    function manual() {
      UI.prompt({ title: t('sync_gh_repo'), value: FA.Store.s.ghRepo, ltr: true, placeholder: 'owner/name', onOk: function (repo) {
        UI.prompt({ title: t('sync_gh_token'), value: '', ltr: true, onOk: function (token) {
          UI.prompt({ title: t('sync_pass'), msg: t('sync_pass_hint'), value: '', ltr: true, password: true, onOk: function (pass) { run(repo, token, pass); } });
        } });
      } });
    }
    UI.dialog({
      title: t('restore_title'), msg: t('restore_hint'),
      buttons: [
        { label: t('restore_key'), primary: true, ok: function () {
          UI.prompt({ title: t('restore_key'), value: '', ltr: true, onOk: function (key) {
            var k = Sync.parseKey(key);
            if (!k) { UI.alert(t('restore_key'), t('restore_key_bad')); return; }
            run(k.repo, k.token, k.pass);
          } });
        } },
        { label: t('sync_gh_repo'), ok: manual },
        { label: t('action_cancel') }
      ]
    });
  };

  S.pickLanguage = function (after) {
    UI.choose(t('set_language'), [['', t('lang_system')], ['ar', 'العربية'], ['en', 'English'], ['de', 'Deutsch']], FA.Store.s.lang, function (v) {
      FA.Store.update({ lang: v });
      FA.I18n.set(v);
      if (after) after();
    });
  };

  function loginError(e) {
    var r = e && e.reason || '';
    if (r === 'auth') return t('acc_err_auth');
    if (r === 'status') return t('acc_err_status', e.status);
    if (r === 'format') return t('acc_err_format');
    if (r === 'empty') return t('acc_err_empty');
    if (r.indexOf('http') === 0) return t('acc_err_net') + ' (' + r.toUpperCase() + ')';
    return t('acc_err_net');
  }
  S.loginError = loginError;

  /** account: existing account or null; type: XTREAM | M3U */
  S.accountEdit = function (account, type) {
    var a = account ? U.clone(account) : { id: U.uuid(), name: '', type: type, server: '', username: '', password: '', m3uUrl: '', epgUrl: '', userAgent: '', owner: '' };
    type = a.type;
    var el = solidScreen();
    var page = h('div.page', { style: { padding: '60px 120px', overflow: 'hidden' } });
    el.appendChild(page);
    var title = account ? t('action_edit') + ': ' + (a.name || a.server || a.m3uUrl) : (type === 'XTREAM' ? t('acc_add_xtream') : t('acc_add_m3u'));
    var fName = UI.field({ label: t('acc_name'), value: a.name });
    var fServer = UI.field({ label: t('acc_server'), value: a.server, ltr: true, placeholder: 'http://example.com:8080' });
    var fUser = UI.field({ label: t('acc_user'), value: a.username, ltr: true });
    var fPass = UI.field({ label: t('acc_pass'), value: a.password, ltr: true, password: true });
    var fUrl = UI.field({ label: t('acc_m3u_url'), value: a.m3uUrl, ltr: true, placeholder: 'http://…/playlist.m3u' });
    var fEpg = UI.field({ label: t('acc_epg_url'), value: a.epgUrl, ltr: true });
    var fUa = UI.field({ label: t('acc_ua'), value: a.userAgent, ltr: true });
    var status = h('div.msg', { style: { minHeight: '40px', fontSize: '26px', margin: '6px 0 14px' } });
    var showPass = h('div.btn.f.icon.small', { 'data-tip': t('action_show_pass') }, FA.Theme.icon('eye'));
    showPass._ok = function () { fPass.input.type = fPass.input.type === 'password' ? 'text' : 'password'; };
    var shared = h('div.btn.f.small', { text: '' });
    function drawShared() { shared.textContent = !a.owner ? t('acc_shared_on') : t('acc_shared_off', FA.Store.profile().name || t('profile_me')); }
    shared._ok = function () { a.owner = a.owner ? '' : FA.Store.profileId; drawShared(); };
    drawShared();
    var save = h('div.btn.f.primary', { text: t('acc_login') });
    var cancel = h('div.btn.f', { text: t('action_cancel') });
    cancel._ok = function () { UI.pop(); };
    var busy = false;

    save._ok = function () {
      if (busy) return;
      a.name = U.trim(fName.input.value);
      a.userAgent = U.trim(fUa.input.value);
      if (type === 'M3U') {
        a.m3uUrl = U.trim(fUrl.input.value);
        a.epgUrl = U.trim(fEpg.input.value);
        var c = FA.Xtream.fromM3uLink(a.m3uUrl);
        if (c) { type = a.type = 'XTREAM'; a.server = c.server; a.username = c.user; a.password = c.pass; UI.toast(t('acc_detected')); }
        else if (!/^https?:\/\//i.test(a.m3uUrl)) { status.textContent = t('acc_m3u_url'); return; }
      } else {
        a.server = FA.Xtream.normalizeServer(fServer.input.value);
        a.username = U.trim(fUser.input.value);
        a.password = fPass.input.value;
        if (!a.server || !a.username) { status.textContent = t('acc_err_auth'); return; }
      }
      if (!a.name) a.name = type === 'XTREAM' ? a.server.replace(/^https?:\/\//, '') : 'M3U';
      busy = true;
      status.textContent = t('splash_library');
      var check = type === 'XTREAM' ? FA.Xtream.login(a) : Promise.resolve(a);
      check.then(function (logged) {
        FA.Store.saveAccount(logged);
        FA.Store.update({ activeAccount: logged.id });
        var first = !FA.Repo.lib || !account;
        FA.Repo.activate(logged, true).then(null, function () { /* shown on the pages */ });
        busy = false;
        if (first && UI.stack().length <= 2 && !(UI.stack()[0] && UI.stack()[0].isShell)) UI.reset(S.shell());
        else UI.pop();
      }, function (e) {
        busy = false;
        status.textContent = loginError(e);
        FA.Log.w('account', 'login failed', e && e.reason);
      });
    };

    page.appendChild(h('h1', { text: title, style: { fontSize: '44px', margin: '0 0 30px' } }));
    var cols = h('div.flex');
    var c1 = h('div.grow', { style: { margin: '0 40px' } }), c2 = h('div.grow', { style: { margin: '0 40px' } });
    if (type === 'XTREAM') {
      U.append(c1, [fServer, fUser, h('div.flex.center', h('div.grow', fPass), showPass)]);
      U.append(c2, [fName, fUa]);
    } else {
      U.append(c1, [fUrl, fEpg]);
      U.append(c2, [fName, fUa]);
    }
    cols.appendChild(c1); cols.appendChild(c2);
    page.appendChild(cols);
    page.appendChild(h('div', { style: { margin: '0 40px' } }, status, save, cancel, FA.Store.profiles().length > 1 ? shared : null,
      h('p.muted.small', { text: t('acc_privacy_note') + ' ' + t('acc_tv_keyboard') })));
    return S.simple(el);
  };

  // ---------------------------------------------------------------- accounts page (tab)
  S.accountsPage = function (shell) {
    var el = h('div.page');
    var list = h('div', { style: { height: '900px', overflow: 'hidden' } });
    el.appendChild(h('div.page-title', { text: t('nav_accounts') }));
    el.appendChild(list);
    var group = new FA.F.Group({ el: list, margin: 60 });
    var zones = new FA.F.Zones([group]);

    function draw() {
      U.clear(list);
      var bx = h('div.btn.f.primary', FA.Theme.icon('add'), ' ' + t('acc_add_xtream'));
      var bm = h('div.btn.f', FA.Theme.icon('add'), ' ' + t('acc_add_m3u'));
      bx._ok = function () { UI.push(S.accountEdit(null, 'XTREAM')); };
      bm._ok = function () { UI.push(S.accountEdit(null, 'M3U')); };
      list.appendChild(h('div', { style: { marginBottom: '16px' } }, bx, bm));
      var active = FA.Store.active();
      FA.Store.accounts().forEach(function (a) {
        var info = [];
        info.push(a.type === 'XTREAM' ? 'Xtream Codes' : 'M3U');
        if (a.type === 'XTREAM') {
          info.push(a.expires > 0 ? t('acc_expires', U.dateShort(a.expires)) : t('acc_unlimited'));
          if (a.maxConnections) info.push(t('acc_connections', a.maxConnections));
          if (a.status) info.push(a.status);
        }
        var isAct = active && active.id === a.id;
        var counts = '';
        if (isAct && FA.Repo.lib) { var r = FA.Repo.lib.raw; counts = t('acc_counts', r.live.length, r.movies.length, r.series.length); }
        var days = a.expires > 0 ? Math.floor((a.expires - U.now()) / 86400000) : null;
        var card = h('div.acc-card.f' + (isAct ? '.sel' : ''),
          h('div.txt',
            h('div.t', { text: (isAct ? '● ' : '') + a.name, dir: 'auto' }),
            h('div.muted', { text: info.join(' · ') }),
            counts ? h('div.muted.small', { text: counts }) : null),
          days != null && days <= (FA.Store.s.subWarnDays || 7) ? h('span.chip.warn', { text: t('stats_days_left', Math.max(0, days)) }) : null,
          isAct && FA.Repo.loading ? h('span.chip.acc', { text: t('update_downloading') }) : null);
        card._ok = function () { menu(a); };
        card._long = card._ok;
        list.appendChild(card);
      });
    }

    function menu(a) {
      UI.menu({
        title: a.name,
        items: [
          { label: t('acc_use'), icon: 'check', ok: function () { FA.App.useAccount(a); shell.go('home'); } },
          { label: t('action_refresh'), icon: 'refresh', ok: function () { FA.App.useAccount(a, true).then(function () { UI.toast(t('refresh_done')); draw(); }, function (e) { UI.alert(a.name, loginError(e)); }); } },
          { label: t('acc_test'), icon: 'info', ok: function () { test(a); } },
          { label: t('action_edit'), icon: 'settings', ok: function () { UI.push(S.accountEdit(a, a.type)); } },
          { label: t('action_delete'), icon: 'close', ok: function () { UI.confirm(t('action_delete'), t('acc_delete_confirm', a.name), t('action_delete'), function () { FA.Store.deleteAccount(a.id); var n = FA.Store.active(); if (n) FA.App.useAccount(n); else { FA.Repo.clear(); UI.reset(S.welcome()); } draw(); }, true); } }
        ]
      });
    }

    function test(a) {
      var t0 = U.now();
      UI.toast(t('acc_test') + '…');
      var p = a.type === 'XTREAM' ? FA.Xtream.login(a) : FA.Net.get(a.m3uUrl, { timeout: 20000 }).then(function () { return a; }, function (e) { throw { reason: e.code ? 'http ' + e.code : 'net' }; });
      p.then(function () { UI.alert(a.name, '✓ ' + t('test_ok', U.now() - t0)); }, function (e) { UI.alert(a.name, loginError(e)); });
    }

    var onLib = function () { if (el.parentNode && el.offsetParent) { draw(); group.refocus(); } };
    return {
      el: el, zones: zones,
      show: function () { draw(); FA.Repo.on('loading', onLib); },
      hide: function () { FA.Repo.off('loading', onLib); },
      key: function (k) { return zones.key(k); }
    };
  };
})(typeof window !== 'undefined' ? window : global);
