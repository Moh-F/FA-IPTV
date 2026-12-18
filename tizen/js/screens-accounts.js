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
    logo.style.width = logo.style.height = '170px';
    var bx = h('div.btn.f.primary', { text: t('acc_add_xtream') });
    var bm = h('div.btn.f', { text: t('acc_add_m3u') });
    bx._ok = function () { UI.guarded(FA.Store.serversLocked(), function () { UI.push(S.accountEdit(null, 'XTREAM')); }); };
    bm._ok = function () { UI.guarded(FA.Store.serversLocked(), function () { UI.push(S.accountEdit(null, 'M3U')); }); };
    var link = h('div.btn.f', { text: '☁ ' + t('link_title') });
    link._ok = function () { S.linkDialog(); };
    var rs = h('div.btn.f.small', { text: t('restore_title') + ' (GitHub)' });
    rs._ok = function () { S.restoreDialog(); };
    var lang = h('div.btn.f.small', { text: FA.I18n.lang.toUpperCase() + ' · ' + t('set_language') });
    lang._ok = function () { S.pickLanguage(function () { UI.reset(S.welcome()); }); };
    el.style.paddingTop = '90px';
    var left = h('div.welcome-main',
      logo,
      h('h1', { text: t('acc_welcome') }),
      h('p.muted', { text: t('acc_welcome_sub'), style: { margin: '0 auto 34px', fontSize: '28px' } }),
      h('div', bx, bm), h('div', { style: { marginTop: '14px' } }, link), h('div', { style: { marginTop: '24px' } }, lang, rs),
      h('p.muted.small', { text: t('acc_privacy_note'), style: { marginTop: '30px' } }));
    var phone = S.phoneCard();
    el.appendChild(h('div.welcome', left, phone ? phone.el : null));
    var scr = S.simple(el, {
      key: function (k) { if (k === 'back') { FA.App.askExit(); return true; } return false; },
      destroy: function () { if (phone) phone.stop(); }
    });
    scr.isWelcome = true;
    return scr;
  };

  /**
   * "Set up from your phone": QR → phone page → typed there, encrypted there, arrives here.
   * Xtream / M3U open the account editor filled in and sign in by themselves; a sync code links this TV.
   */
  S.phoneCard = function () {
    var Cloud = FA.Cloud;
    if (!Cloud || !Cloud.available()) return null;
    var qrBox = h('div.qr-box'), note = h('div.small', { text: '' });
    var el = h('div.phone-card', h('div.t', { text: '📱 ' + t('setup_phone_title') }), qrBox, h('p.muted.small', { text: t('setup_phone_hint') }), note);
    var waiter = null, stopped = false;
    function session() {
      if (stopped) return;
      var ses = Cloud.phoneSession(FA.I18n.lang);
      U.clear(qrBox);
      qrBox.appendChild(Cloud.qr(ses.url, 360));
      waiter = Cloud.wait(ses.id, ses.key, function (o) { got(o); session(); }, { onTimeout: session });
    }
    function got(o) {
      FA.Log.i('cloud', 'phone set-up: ' + o.t);
      note.textContent = '✓ ' + t('setup_phone_got');
      UI.toast('✓ ' + t('setup_phone_got'));
      S.fromPhone(o);
    }
    session();
    return { el: el, stop: function () { stopped = true; if (waiter) waiter.stop(); } };
  };

  /** What the phone page sent: {t: 'xtream'|'m3u'|'sync', …} */
  S.fromPhone = function (o) {
    var locked = FA.Store.serversLocked();
    if (o.t === 'xtream') UI.guarded(locked, function () { UI.push(S.accountEdit(null, 'XTREAM', { name: o.name, server: o.server, username: o.user, password: o.pass })); });
    else if (o.t === 'm3u') UI.guarded(locked, function () { UI.push(S.accountEdit(null, 'M3U', { name: o.name, m3uUrl: o.url, epgUrl: o.epg })); });
    else if (o.t === 'sync') S.linkWith(o.code);
  };

  /** Takes a sync code: everything of the other devices comes over (the welcome screen moves on by itself). */
  S.linkWith = function (code) {
    UI.toast(t('sync_working'), 60000);
    return FA.Sync.link(code).then(function (err) {
      if (err) { UI.alert(t('link_title'), err); return false; }
      var n = FA.Store.data.accounts.length;
      UI.toast(t('link_done', n, FA.Store.data.profiles.length));
      if (!n) UI.alert(t('link_title'), t('sync_empty'));
      return true;
    });
  };

  /** New device: shows a short code; the other device enters it (Settings → Sync → Link a new device). */
  S.linkDialog = function () {
    var Cloud = FA.Cloud, waiter = null, layer = null;
    var codeEl = h('div.link-code', { dir: 'ltr' }), state = h('div.muted', { text: t('link_waiting') });
    function fresh() {
      var code = Cloud.newLinkCode(), ids = Cloud.linkIds(code);
      codeEl.textContent = code;
      if (waiter) waiter.stop();
      waiter = Cloud.wait(ids.id, ids.key, function (o) {
        if (layer) UI.closeLayer(layer);
        if (o && o.code) S.linkWith(o.code);
      }, { onTimeout: function () { state.textContent = t('link_expired'); fresh(); }, every: 2000 });
    }
    fresh();
    layer = UI.dialog({
      title: '☁ ' + t('link_title'), msg: t('link_show_hint'), width: 1300,
      content: h('div', { style: { textAlign: 'center' } }, codeEl, state),
      onClose: function () { if (waiter) waiter.stop(); },
      buttons: [
        { label: t('link_enter_code'), ok: function () {
          if (waiter) waiter.stop();
          UI.prompt({ title: t('sync_code'), value: '', ltr: true, mask: FA.CodeMask.sync, onOk: function (v) { S.linkWith(v); } });
        } },
        { label: t('action_cancel'), primary: true }
      ]
    });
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

  /** account: existing account or null; type: XTREAM | M3U; prefill: fields from the phone (signs in right away) */
  S.accountEdit = function (account, type, prefill) {
    var a = account ? U.clone(account) : { id: U.uuid(), name: '', type: type, server: '', username: '', password: '', m3uUrl: '', epgUrl: '', userAgent: '', owner: '' };
    if (prefill) Object.keys(prefill).forEach(function (k) { if (prefill[k]) a[k] = String(prefill[k]); });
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
      h('p.muted.small', { text: t('acc_privacy_note') + ' ' + t('acc_tv_keyboard') }),
      FA.Sync && FA.Sync.cloudOn() ? h('p.small.sync-note', { text: t('acc_synced_note') }) : null));
    var scr = S.simple(el);
    if (prefill) { var show0 = scr.show, auto = true; scr.show = function () { show0(); if (auto) { auto = false; setTimeout(function () { save._ok(); }, 250); } }; }
    return scr;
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
      bx._ok = function () { UI.guarded(FA.Store.serversLocked(), function () { UI.push(S.accountEdit(null, 'XTREAM')); }); };
      bm._ok = function () { UI.guarded(FA.Store.serversLocked(), function () { UI.push(S.accountEdit(null, 'M3U')); }); };
      list.appendChild(h('div', { style: { marginBottom: '16px' } }, bx, bm));
      var NC = FA.NetCheck;
      var br = h('div.btn.f', FA.Theme.icon('refresh'), ' ' + (NC.checking || FA.Repo.loading ? t('srv_checking') : t('srv_refresh')));
      br._ok = refreshAll;
      bx.parentNode.appendChild(br);
      var active = FA.Store.active();
      FA.Store.accounts().forEach(function (a) { list.appendChild(card(a, active && active.id === a.id)); });
    }

    /** Every server's state (reachable, account, connections, expiry), then the selected server's list again. */
    function refreshAll() {
      var NC = FA.NetCheck, act = FA.Store.active();
      if (NC.checking) return;
      UI.toast(t('srv_checking'));
      NC.checkAll().then(function () {
        if (act) return FA.App.useAccount(act, true).then(null, function (e) { UI.alert(act.name, loginError(e)); });
      }).then(function () { UI.toast(t('refresh_done')); onLib(); });
      onLib();
    }

    /** Months and days left until exp, or why there are none. */
    function leftText(exp) {
      if (!(exp > 0)) return t('acc_unlimited');
      var l = FA.NetCheck.M.left(U.now(), exp);
      if (!l) return t('srv_expired_on', U.dateShort(exp));
      var left = l[0] > 0 ? t('srv_left_md', l[0], l[1]) : l[1] > 0 ? t('srv_left_d', l[1]) : t('srv_left_today');
      return t('acc_expires', U.dateShort(exp)) + '  ·  ' + left;
    }

    function fmtN(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

    /** One server, always with everything known about it. The selected one: bold, coloured and framed. */
    function card(a, isAct) {
      var NC = FA.NetCheck, sv = NC.servers[a.id], xt = a.type === 'XTREAM';
      // address and kind of connection
      var addr = xt ? String(a.server || '').replace(/^[a-z]+:\/\//i, '').replace(/\/+$/, '') + '  ·  ' + (/^https:/i.test(a.server || '') ? 'HTTPS' : 'HTTP')
        : String(a.m3uUrl || '').replace(/^[a-z]+:\/\//i, '').split('?')[0].slice(0, 60);
      // reachable + ping
      var dot = 'idle', state;
      if (!sv) state = t(NC.checking ? 'srv_checking' : 'srv_unchecked');
      else if (sv.level === 'file') state = t('net_local_file');
      else if (sv.level === 'down') { dot = 'off'; state = t('srv_offline'); }
      else { dot = sv.level === 'ok' ? 'on' : 'slow'; state = t('srv_online') + (sv.stats && sv.stats.ok > 0 ? ' · ' + sv.stats.avgMs + ' ms' : ''); }
      var parts = [state];
      if (xt && sv && sv.level !== 'file') {
        var lg = sv.login || '';
        if (!lg && sv.apiMs > 0) parts.push(t('srv_ok'));
        else if (lg === 'auth') parts.push(t('acc_err_auth'));
        else if (/^status:expired$/i.test(lg)) parts.push(t('srv_st_expired'));
        else if (lg.indexOf('status:') === 0) parts.push(t('srv_st_blocked', lg.slice(7)));
        else if (lg) parts.push(t('srv_st_error', lg));
        var max = sv.max > 0 ? sv.max : a.maxConnections;
        if (sv.active >= 0 && max > 0) parts.push(t('srv_conns', sv.active, max));
        else if (max > 0) parts.push(t('acc_connections', max));
      } else if (xt && a.maxConnections) parts.push(t('acc_connections', a.maxConnections));
      // expiry
      var expLine = null;
      var exp = sv && sv.expires > 0 ? sv.expires : a.expires;
      // "no expiry" only when the server said so (a login that worked), not when it never answered
      if (xt && (exp > 0 || (sv && !sv.login && sv.apiMs > 0))) {
        var ex = [leftText(exp)];
        if (sv && sv.trial) ex.push(t('srv_trial'));
        if (sv && sv.created > 0) ex.push(t('srv_since', U.dateShort(sv.created)));
        expLine = h('div.acc-l' + (exp > 0 && exp <= U.now() ? '.bad' : ''), { text: ex.join('  ·  ') });
      }
      // list sizes and their last update on this device
      var u = FA.Usage.data().accounts[a.id], lib = FA.Repo.lib && FA.Repo.lib.raw.accountId === a.id ? FA.Repo.lib.raw : null, counts;
      if (lib) counts = t('acc_counts', fmtN(lib.live.length), fmtN(lib.movies.length), fmtN(lib.series.length)) + '  ·  ' + t('srv_updated', U.dateShort(lib.loadedAt) + ' ' + U.hhmm(lib.loadedAt, true));
      else if (u && u.countedAt) counts = t('acc_counts', fmtN(u.live), fmtN(u.movies), fmtN(u.series)) + '  ·  ' + t('srv_updated', U.dateShort(u.countedAt) + ' ' + U.hhmm(u.countedAt, true));
      else counts = t('srv_not_loaded');

      var c = h('div.acc-card.f' + (isAct ? '.sel' : ''),
        h('div.txt',
          h('div.acc-h',
            isAct ? h('span.acc-ic', FA.Theme.icon('check')) : null,
            h('span.t', { text: a.name, dir: 'auto' }),
            isAct ? h('span.chip.acc-sel', { text: t('srv_selected') }) : null,
            h('span.muted.small', { text: xt ? 'Xtream' : 'M3U' })),
          h('div.muted.small', { text: addr, dir: 'ltr' }),
          h('div.acc-l', h('span.acc-dot.' + dot), document.createTextNode(parts.join('  ·  '))),
          expLine,
          h('div.muted.small', { text: counts })),
        isAct && FA.Repo.loading ? h('span.chip.acc', { text: t('update_downloading') }) : null);
      c._ok = function () { menu(a); };
      c._long = c._ok;
      return c;
    }

    function menu(a) {
      UI.menu({
        title: a.name,
        items: [
          { label: t('acc_use'), icon: 'check', ok: function () { FA.App.useAccount(a); shell.go('home'); } },
          { label: t('action_refresh'), icon: 'refresh', ok: function () { FA.App.useAccount(a, true).then(function () { UI.toast(t('refresh_done')); draw(); }, function (e) { UI.alert(a.name, loginError(e)); }); } },
          { label: t('acc_test'), icon: 'info', ok: function () { test(a); } },
          { label: t('action_edit'), icon: 'settings', ok: function () { UI.guarded(FA.Store.serversLocked(), function () { UI.push(S.accountEdit(a, a.type)); }); } },
          { label: t('action_delete'), icon: 'close', ok: function () { UI.guarded(FA.Store.serversLocked(), function () { UI.confirm(t('action_delete'), t('acc_delete_confirm', a.name), t('action_delete'), function () { FA.Store.deleteAccount(a.id); var n = FA.Store.active(); if (n) FA.App.useAccount(n); else { FA.Repo.clear(); UI.reset(S.welcome()); } draw(); }, true); }); } }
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
    var netT = null;
    var onNet = function () { clearTimeout(netT); netT = setTimeout(onLib, 300); };
    return {
      el: el, zones: zones,
      show: function () {
        draw(); FA.Repo.on('loading', onLib); FA.NetCheck.on('change', onNet);
        // servers not checked in the last 5 minutes: check them now (short check)
        FA.Store.accounts().forEach(function (a) { var x = FA.NetCheck.servers[a.id]; if (!x || U.now() - x.at > 300000) FA.NetCheck.checkServer(a, 3).then(null, function () {}); });
      },
      hide: function () { FA.Repo.off('loading', onLib); FA.NetCheck.off('change', onNet); clearTimeout(netT); },
      key: function (k) { return zones.key(k); }
    };
  };
})(typeof window !== 'undefined' ? window : global);
