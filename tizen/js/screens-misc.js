/*
 * Search, profiles ("who is watching", kids whitelist), settings by topic, error log.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U, h = U.h, t = FA.t, UI = FA.UI, Store = FA.Store;
  var S = FA.Screens = FA.Screens || {};

  // ---------------------------------------------------------------- search
  S.searchPage = function (shell) {
    var el = h('div.page');
    var results = [], filter = 'all', last = null;
    var info = h('div.muted', { style: { margin: '0 0 10px', height: '34px' } });
    var field = UI.field({ placeholder: t('search_hint'), onInput: U.debounce(function (v) { run(v); }, 450), onDone: function (v) { run(v); setTimeout(function () { zones.focus(list); }, 50); } });
    field.style.width = '1100px';
    var tabs = h('div.search-tabs');
    var topBox = h('div', h('div.page-title', { text: t('nav_search') }), field, tabs, info);
    var resEl = h('div.search-res');
    el.appendChild(topBox); el.appendChild(resEl);
    [['all', 'cat_all'], ['live', 'nav_live'], ['movie', 'nav_movies'], ['series', 'nav_series']].forEach(function (x) {
      var b = h('div.btn.f.small', { text: t(x[1]) });
      b._ok = function () { filter = x[0]; draw(); };
      b._f = x[0];
      tabs.appendChild(b);
    });
    var topGroup = new FA.F.Group({ el: topBox, rows: true });
    var list = new FA.F.List({
      el: resEl, rowH: 100,
      count: function () { return results.length; },
      render: function (i) {
        var r = results[i];
        var img = r.kind === 'live' ? r.item.logo : r.kind === 'movie' ? r.item.poster : r.item.cover;
        var vis = FA.Vis.get();
        var cat = r.kind === 'live' ? vis.lib.liveCatName[r.item.categoryId] : r.kind === 'movie' ? vis.lib.movieCatName[r.item.categoryId] : vis.lib.seriesCatName[r.item.categoryId];
        return h('div.ch-row', FA.Theme.icon(r.kind === 'live' ? 'live' : r.kind === 'movie' ? 'movie' : 'series', 'ic'), U.img(img, 'logo', r.item.name),
          h('div.txt', U.mq(r.kind === 'live' ? vis.liveName(r.item) : r.item.name, 'name'), U.mq((r.kind === 'live' ? '#' + r.item.num + ' · ' : '') + (cat || ''), 'now')));
      },
      onOk: function (i) {
        var r = results[i];
        var vis = FA.Vis.get();
        var lockedCat = r.kind === 'live' ? vis.lockedLive : r.kind === 'movie' ? vis.lockedMovie : vis.lockedSeries;
        UI.guarded(!!lockedCat[r.item.categoryId], function () {
          if (r.kind === 'live') S.playLive(r.item, results.filter(function (x) { return x.kind === 'live'; }).map(function (x) { return x.item; }), t('nav_search'));
          else if (r.kind === 'movie') S.openMovie(r.item);
          else S.openSeries(r.item);
        });
      }
    });
    var zones = new FA.F.Zones([topGroup, list]);

    function run(q) {
      last = q;
      var vis = FA.Vis.get();
      if (!vis) { results = []; list.reset(0); return; }
      var r = FA.Repo.search(q, 400);
      results = [];
      r.live.filter(vis.liveOk).forEach(function (x) { results.push({ kind: 'live', item: x }); });
      r.movies.filter(vis.movieOk).forEach(function (x) { results.push({ kind: 'movie', item: x }); });
      r.series.filter(vis.seriesOk).forEach(function (x) { results.push({ kind: 'series', item: x }); });
      S._searchAll = results;
      draw();
    }
    function draw() {
      var all = S._searchAll || [];
      results = filter === 'all' ? all : all.filter(function (x) { return x.kind === filter; });
      U.$$('.btn', tabs).forEach(function (b) { b.classList.toggle('sel', b._f === filter); });
      info.textContent = last ? t('search_count', results.length) : '';
      list.reset(0);
    }
    return {
      el: el, zones: zones,
      show: function () { draw(); },
      enter: function () { zones.focus(topGroup, null, field.input); },
      refocus: function () { zones.enter(); },
      key: function (k) { return zones.key(k); }
    };
  };

  // ---------------------------------------------------------------- profiles
  S.who = function (manage) {
    var el = h('div.screen.solid.who');
    var listEl = h('div.who-list');
    el.appendChild(h('h1', { text: t('profile_who') }));
    el.appendChild(listEl);
    el.appendChild(h('p.muted', { text: t('profile_hint'), style: { marginTop: '60px' } }));
    var s;
    function draw() {
      U.clear(listEl);
      Store.profiles().forEach(function (p) {
        var col = Store.profileColors[(p.color || 0) % Store.profileColors.length];
        var name = p.name || t('profile_me');
        var card = h('div.who-p.f', h('div.avatar', { text: name.charAt(0).toUpperCase(), style: { background: col } }), h('div.n', { text: name + (p.pinHash ? ' 🔒' : ''), dir: 'auto' }), p.kids ? h('div.muted.small', { text: t('profile_kids') }) : null);
        card._ok = function () {
          var go = function () { Store.selectProfile(p.id); var a = Store.active(); if (a && (!FA.Repo.lib || FA.Repo.lib.raw.accountId !== a.id)) FA.App.useAccount(a); UI.drop(s); if (!Store.active()) UI.reset(S.welcome()); };
          if (p.pinHash && p.id !== Store.profileId) UI.pin({ title: name, len: p.pinLen, onOk: function (pin) { if (Store.hash(pin) !== p.pinHash) return false; setTimeout(go, 0); return true; } });
          else go();
        };
        card._long = function () { UI.guarded(true, function () { UI.push(S.profileEdit(p)); }); };
        listEl.appendChild(card);
      });
      var add = h('div.who-p.f', h('div.avatar', { text: '+', style: { background: '#64748B' } }), h('div.n', { text: t('profile_add') }));
      add._ok = function () { UI.guarded(true, function () { UI.push(S.profileEdit(null)); }); };
      listEl.appendChild(add);
    }
    draw();
    s = S.simple(el, { key: function (k) { if (k === 'back') { UI.drop(s); return true; } return false; } });
    var show0 = s.show;
    s.show = function () { draw(); show0(); };
    void manage;
    return s;
  };

  S.profileEdit = function (prof) {
    var p = prof ? U.clone(prof) : { id: U.uuid(), name: '', color: Store.profiles().length % 8, kids: false, pinHash: '' };
    var el = h('div.screen.solid');
    var page = h('div.page', { style: { padding: '70px 160px' } });
    el.appendChild(page);
    var f = UI.field({ label: t('acc_name'), value: p.name });
    var colorBtn = h('div.btn.f');
    var kidsRow = h('div.set-row.f', h('div.lbl', h('div', { text: t('profile_kids') }), h('div.hint', { text: t('profile_kids_hint') })), h('div.switch'));
    var pinRow = h('div.set-row.f', h('div.lbl', { text: t('profile_pin_optional') }), h('div.val'));
    var allowRow = h('div.set-row.f', h('div.lbl', { text: t('profile_kids_content') }), h('div.val'));
    function drawRows() {
      colorBtn.textContent = '● ' + t('profile_color');
      colorBtn.style.color = Store.profileColors[p.color % 8];
      kidsRow.lastChild.classList.toggle('on', !!p.kids);
      pinRow.lastChild.textContent = p.pinHash ? '••••' : t('player_off');
      allowRow.style.display = p.kids ? '' : 'none';
      allowRow.lastChild.textContent = String(Store.allowedOf(p.id, (Store.active() || {}).id || '').length);
    }
    colorBtn._ok = function () { p.color = (p.color + 1) % 8; drawRows(); };
    kidsRow._ok = function () { p.kids = !p.kids; drawRows(); };
    pinRow._ok = function () {
      UI.menu({
        title: t('profile_pin_optional'), items: [
          { label: t('pin_set'), ok: function () { UI.pin({ title: t('pin_new'), onOk: function (pin) { p.pinHash = Store.hash(pin); p.pinLen = pin.length; drawRows(); return true; } }); } },
          { label: t('pin_remove'), ok: function () { p.pinHash = ''; p.pinLen = 0; drawRows(); } }
        ]
      });
    };
    allowRow._ok = function () { save(false); UI.push(S.kidsAllowed(p.id)); };
    function save(close) {
      p.name = U.trim(f.input.value);
      Store.saveProfile(p);
      if (close) UI.pop();
    }
    var saveB = h('div.btn.f.primary', { text: t('action_save') });
    saveB._ok = function () { save(true); };
    var del = h('div.btn.f', { text: t('action_delete') });
    del._ok = function () { UI.confirm(t('action_delete'), t('profile_delete_confirm'), t('action_delete'), function () { Store.deleteProfile(p.id); UI.pop(); }, true); };
    var cancel = h('div.btn.f', { text: t('action_cancel') });
    cancel._ok = function () { UI.pop(); };
    page.appendChild(h('h1', { text: prof ? t('profile_edit') : t('profile_add') }));
    U.append(page, [f, h('div', colorBtn), kidsRow, pinRow, allowRow, h('div', { style: { marginTop: '30px' } }, saveB, cancel, prof && Store.profiles().length > 1 ? del : null)]);
    drawRows();
    var s = S.simple(el);
    var show0 = s.show;
    s.show = function () { drawRows(); show0(); };
    return s;
  };

  /** Parents choose the groups a kids profile may see (same keys as Android: live:cat:<id>, movie:cat:<id>…). */
  S.kidsAllowed = function (profileId) {
    var a = Store.active();
    var lib = FA.Repo.lib;
    var el = h('div.screen.solid');
    var page = h('div.page');
    el.appendChild(page);
    page.appendChild(h('div.page-title', { text: t('profile_kids_content') }));
    var lEl = h('div', { style: { height: '900px' } });
    page.appendChild(lEl);
    var rows = [];
    if (lib && a) {
      [['live', lib.raw.liveCats, 'nav_live'], ['movie', lib.raw.movieCats, 'nav_movies'], ['series', lib.raw.seriesCats, 'nav_series']].forEach(function (x) {
        rows.push({ head: t(x[2]) });
        x[1].forEach(function (c) { rows.push({ key: x[0] + ':cat:' + c.id, label: c.name }); });
      });
    }
    var list = new FA.F.List({
      el: lEl, rowH: 80,
      count: function () { return rows.length; },
      render: function (i) {
        var r = rows[i];
        if (r.head) return h('div.set-head', { text: r.head });
        var on = Store.allowedOf(profileId, a.id).indexOf(r.key) >= 0;
        return h('div.grp-row', h('span', { text: on ? '☑' : '☐', style: { fontSize: '34px', margin: '0 16px' } }), U.mq(r.label));
      },
      onOk: function (i) { var r = rows[i]; if (r.key) { Store.toggleAllowed(profileId, a.id, r.key); list.redraw(i); } }
    });
    var zones = new FA.F.Zones([list]);
    return { el: el, zones: zones, show: function () { list.reset(); zones.enter(); }, refocus: function () { zones.enter(); }, key: function (k) { return zones.key(k); } };
  };

  // ---------------------------------------------------------------- settings
  S.settingsPage = function (shell) {
    var el = h('div.set');
    var topicsEl = h('div.set-topics');
    var bodyEl = h('div.set-body');
    el.appendChild(topicsEl); el.appendChild(bodyEl);
    var topic = 'general';

    function onOff(v) { return v ? t('on') : t('player_off'); }
    /**
     * The cloud after a setting: blue = the same on all devices of this sync code (press it to keep this one for
     * this TV only), struck through = this TV only. Settings that can never sync (screen, network) show a
     * device with a lock instead, so they are not mistaken for ones switched off by hand.
     */
    function mark(key) { return FA.Sync && FA.Sync.SHARED[key] ? (FA.Sync.isSynced(key) ? 'on' : 'paused') : 'off'; }
    function toggle(key, label, hint, after) { return { label: label, hint: hint, key: key, sync: mark(key), sw: function () { return !!Store.s[key]; }, ok: function () { var o = {}; o[key] = !Store.s[key]; Store.update(o); if (after) after(); } }; }
    function choice(key, label, options, after) {
      return {
        label: label, key: key, sync: mark(key),
        value: function () { var c = options.filter(function (o) { return o[0] === Store.s[key]; })[0]; return c ? c[1] : String(Store.s[key]); },
        ok: function () { UI.choose(label, options, Store.s[key], function (v) { var o = {}; o[key] = v; Store.update(o); if (after) after(v); draw(); }); }
      };
    }
    function num(key, label, values, unit) {
      return choice(key, label, values.map(function (v) { return [v, v + (unit ? ' ' + unit : '')]; }));
    }
    function action(label, fn, value, hint) { return { label: label, ok: fn, value: value, hint: hint }; }
    /** Text setting; secret ones never show their value (only that one is set). */
    function text(key, label, secret, clean) {
      var r = action(label, function () {
        UI.prompt({ title: label, value: secret ? '' : Store.s[key], ltr: true, password: secret && key !== 'osApiKey', onOk: function (v) { var o = {}; v = U.trim(v); o[key] = clean ? clean(v) : v; Store.update(o); draw(); } });
      }, function () { var v = Store.s[key]; return !v ? '—' : secret ? '••••' : v; });
      r.sync = mark(key);
      r.key = key;
      return r;
    }
    function local(r) { r.sync = 'off'; return r; }

    var TOPICS = [
      { id: 'general', icon: 'settings', title: 'set_general', hint: 'cat_general_hint' },
      { id: 'profiles', icon: 'people', title: 'set_profiles', hint: 'cat_profiles_hint' },
      { id: 'player', icon: 'play', title: 'set_player', hint: 'cat_player_hint' },
      { id: 'more', icon: 'subs', title: 'set_player_more', hint: 'cat_player_more_hint' },
      { id: 'infobar', icon: 'info', title: 'set_infobar', hint: 'cat_infobar_hint' },
      { id: 'parental', icon: 'lock', title: 'set_parental', hint: 'cat_parental_hint' },
      { id: 'data', icon: 'refresh', title: 'set_data', hint: 'cat_data_hint' },
      { id: 'sync', icon: 'cloud', title: 'set_sync', hint: 'cat_sync_hint' },
      FA.Lic && FA.Lic.enabled() ? { id: 'license', icon: 'lock', title: 'set_license', hint: 'cat_license_hint' } : null,
      { id: 'about', icon: 'info', title: 'set_about', hint: 'cat_about_hint' }
    ];

    function rowsFor(id) {
      var a = Store.active();
      switch (id) {
        case 'general': return [
          local(action(t('set_language'), function () { S.pickLanguage(function () { FA.Theme.apply(); S.current.reload(); }); }, function () { return { '': t('lang_system'), ar: 'العربية', en: 'English', de: 'Deutsch' }[Store.s.lang]; })),
          choice('theme', t('set_theme'), [['dark', t('theme_dark')], ['light', t('theme_light')], ['sun', t('theme_sun')]]),
          Store.s.theme === 'sun' ? placeRow() : null,
          choice('palette', t('set_palette'), FA.Theme.palettes.map(function (p) { return [p, t('palette_' + p)]; })),
          choice('textSize', t('set_text_size'), [['m', t('text_m')], ['l', t('text_l')], ['xl', t('text_xl')]]),
          choice('fontWeight', t('set_font_weight'), [['light', t('fw_light')], ['normal', t('fw_normal')], ['medium', t('fw_medium')], ['bold', t('fw_bold')]]),
          choice('fontWidth', t('set_font_width'), [['condensed', t('fwd_condensed')], ['normal', t('fw_normal')], ['wide', t('fwd_wide')]]),
          toggle('showTips', t('set_tips')),
          toggle('showRibbon', t('set_ribbon')),
          toggle('clock24', t('set_clock24')),
          choice('saverMin', t('set_saver'), [[0, t('afr_none')], [5, '5 min'], [10, '10 min'], [15, '15 min'], [30, '30 min'], [60, '60 min']]),
          Store.s.saverMin ? toggle('saverWeather', t('set_saver_weather')) : null,
          Store.s.saverMin ? toggle('saverPrayer', t('set_saver_prayer')) : null,
          Store.s.saverMin && Store.s.saverPrayer ? action(t('set_mawaqit'), function () {
            UI.prompt({ title: t('set_mawaqit'), value: Store.s.mawaqitUrl, ltr: true, placeholder: 'https://mawaqit.net/de/…', onOk: function (v) { Store.update({ mawaqitUrl: U.trim(v) }); FA.SaverData.reset(); draw(); } });
          }, function () { return Store.s.mawaqitUrl ? Store.s.mawaqitUrl.replace(/^https?:\/\/(www\.)?/, '') : t('mawaqit_calc'); }) : null,
          Store.s.saverMin && Store.s.theme !== 'sun' ? placeRow() : null,
          Store.s.saverMin ? action(t('saver_try'), function () { FA.Saver.open(); }) : null
        ];
        case 'profiles': return [
          toggle('askProfile', t('set_ask_profile')),
          action(t('profile_switch'), function () { UI.push(S.who()); }, function () { return Store.profile().name || t('profile_me'); }),
          action(t('profile_add'), function () { UI.guarded(true, function () { UI.push(S.profileEdit(null)); }); })
        ];
        case 'player': return [
          toggle('livePreview', t('set_live_preview')),
          choice('liveFormat', t('set_live_format'), [['ts', 'MPEG-TS (.ts)'], ['m3u8', 'HLS (.m3u8)']], function () { var x = Store.active(); if (x) FA.Repo.clear(); if (x) FA.Repo.activate(x); }),
          choice('buffer', t('set_buffer'), [['small', t('buffer_small')], ['normal', t('buffer_normal')], ['large', t('buffer_large')]]),
          choice('aspect', t('player_aspect'), [['fit', t('aspect_fit')], ['fill', t('aspect_fill')], ['auto', t('aspect_auto')]]),
          toggle('reconnect', t('set_reconnect')),
          num('zapDelayMs', t('set_zap_delay'), [0, 150, 250, 400, 600, 900], 'ms'),
          toggle('autoNext', t('set_auto_next')),
          num('nextCountdown', t('set_countdown'), [5, 10, 15, 20, 30], 's'),
          toggle('introSkip', t('set_intro')),
          action(t('set_user_agent'), function () { UI.prompt({ title: t('set_user_agent'), value: Store.s.userAgent, ltr: true, onOk: function (v) { Store.update({ userAgent: U.trim(v) }); draw(); } }); }, function () { return Store.s.userAgent || t('player_auto'); }, t('ua_hint'))
        ];
        case 'more': return [
          num('subSize', t('set_sub_size'), [18, 22, 24, 28, 34, 40], 'sp'),
          num('subBottom', t('set_sub_bottom'), [2, 5, 8, 12, 20], '%'),
          toggle('subBg', t('set_sub_bg')),
          text('subLangs', t('set_sub_langs'), false, function (v) { return v.toLowerCase().replace(/\s/g, ''); }),
          text('osApiKey', t('set_os_key'), true),
          text('osUser', t('set_os_user'), false),
          text('osPass', t('set_os_pass'), true),
          toggle('altSource', t('set_alt_source'))
        ];
        case 'infobar': return [
          choice('infoSize', t('set_info_size'), [['s', t('size_s')], ['m', t('size_m')], ['l', t('size_l')]]),
          toggle('infoTop', t('set_info_top')),
          toggle('infoTech', t('set_info_tech')),
          toggle('showSpeeds', t('set_show_speeds')),
          toggle('showClock', t('set_show_clock')),
          toggle('clockSeconds', t('set_clock_seconds')),
          toggle('showDate', t('set_show_date')),
          choice('dateFormat', t('set_date_format'), [['short', U.fmtDate(U.now(), 'short')], ['day', U.fmtDate(U.now(), 'day')], ['long', U.fmtDate(U.now(), 'long')]]),
          toggle('vodMiniBar', t('set_vod_minibar')),
          choice('infoSeconds', t('set_info_seconds'), [[3, '3 s'], [5, '5 s'], [8, '8 s'], [12, '12 s'], [0, t('info_always')]]),
          num('infoOpacity', t('set_info_opacity'), [30, 50, 75, 90, 100], '%'),
          num('overlayOpacity', t('set_overlay_opacity'), [40, 60, 70, 85, 100], '%')
        ];
        case 'parental': return [
          // app lock of this TV (js/applock.js): the app's PIN when the app opens; switching off asks for the PIN
          {
            label: t('set_app_lock'), hint: t('app_lock_tv_hint'), key: 'appLock', sync: 'off', sw: function () { return FA.AppLock.enabled(); },
            ok: function () {
              if (FA.AppLock.enabled()) {
                UI.pin({ len: Store.s.pinLen, onOk: function (p) { if (!FA.AppLock.check(p)) return false; Store.update({ appLock: 'off' }); setTimeout(draw, 0); return true; } });
                return;
              }
              if (Store.hasPin()) { Store.update({ appLock: 'pin' }); UI.toast('🔒'); draw(); return; }
              UI.pin({ title: t('pin_new'), onOk: function (p) { Store.setPin(p); Store.unlocked = false; Store.update({ appLock: 'pin' }); UI.toast('🔒'); setTimeout(draw, 0); return true; } });
            }
          },
          FA.AppLock.enabled() ? choice('appLockAfter', t('app_lock_after'), [[0, t('app_lock_now_opt')], [1, '1 min'], [5, '5 min'], [15, '15 min'], [30, '30 min']]) : null,
          FA.AppLock.enabled() ? action(t('app_lock_lock_now'), function () { FA.AppLock.lock(); }) : null,
          action(Store.hasPin() ? t('pin_change') : t('pin_set'), function () {
            UI.guarded(true, function () { UI.pin({ title: t('pin_new'), onOk: function (p) { Store.setPin(p); Store.unlocked = false; UI.toast('✓'); draw(); return true; } }); });
          }, function () { return Store.hasPin() ? '••••' : t('player_off'); }),
          Store.hasPin() ? action(t('pin_remove'), function () { UI.guarded(true, function () { Store.setPin(''); draw(); }); }) : null,
          toggle('autoLockAdult', t('set_auto_lock_adult'), t('set_locked_hint')),
          // servers need the PIN (Android: Prefs.serversLocked); without a PIN, switching it on asks for a new one first
          {
            label: t('set_srv_lock'), hint: t('set_srv_lock_hint'), key: 'srvLock', sync: mark('srvLock'), sw: function () { return Store.serversLocked(); },
            ok: function () {
              if (Store.serversLocked()) { UI.guarded(true, function () { Store.update({ srvLock: false }); draw(); }); return; }
              Store.update({ srvLock: true });
              if (!Store.hasPin()) UI.pin({ title: t('pin_new'), onOk: function (p) { Store.setPin(p); Store.unlocked = false; UI.toast('🔒'); draw(); return true; } });
              draw();
            }
          },
          action(t('pin_lock_now'), function () { Store.unlocked = false; UI.toast('🔒'); }),
          a ? action(t('set_hidden', Store.custom(a.id).hidden.length), function () { UI.guarded(true, function () { Store.unhideAll(a.id); UI.toast('✓'); draw(); }); }, function () { return t('set_unhide_all'); }) : null
        ];
        case 'data': return [
          num('refreshHours', t('set_refresh_hours'), [3, 6, 12, 24, 48], 'h'),
          a ? action(t('action_refresh'), function () { FA.App.useAccount(a, true).then(function () { UI.toast(t('refresh_done')); }, function (e) { UI.alert(a.name, S.loginError(e)); }); }, function () { return FA.Repo.lib ? U.dateShort(FA.Repo.lib.raw.loadedAt) + ' ' + U.hhmm(FA.Repo.lib.raw.loadedAt, true) : ''; }) : null,
          a ? action(t('set_lang_filter'), function () { langFilter(a); }, function () { var l = (Store.s.langFilter || {})[a.id] || []; return l.length ? l.join(', ') : t('lang_all'); }, t('lang_filter_hint')) : null,
          choice('brokenMode', t('set_broken'), [['mark', t('broken_mark')], ['alt', t('broken_alt')], ['off', t('afr_none')]]),
          Store.s.brokenMode !== 'off' ? action(t('broken_now'), function () {
            if (FA.Broken.running) return;
            FA.Broken.run(true).then(function () { draw(); UI.toast(t('broken_result', FA.Broken.checked(), a ? FA.Broken.count(a.id) : 0)); });
            draw();
          }, function () {
            if (FA.Broken.running) return '…';
            var lr = FA.Broken.lastRun();
            return lr ? U.dayLabel(lr) + ' ' + U.hhmm(lr, Store.s.clock24) + ' · ' + t('broken_result', FA.Broken.checked(), a ? FA.Broken.count(a.id) : 0) : '—';
          }) : null,
          Store.s.brokenMode !== 'off' ? action(t('broken_clear'), function () { FA.Broken.clear(); UI.toast('✓'); draw(); }) : null,
          toggle('refreshBadge', t('set_badge'), null, draw),
          Store.s.refreshBadge ? choice('badgePos', t('set_badge_pos'), [['tl', t('pos_tl')], ['tr', t('pos_tr')], ['bl', t('pos_bl')], ['br', t('pos_br')]]) : null,
          Store.s.refreshBadge ? choice('badgeSize', t('set_info_size'), [['s', t('size_s')], ['m', t('size_m')], ['l', t('size_l')]]) : null,
          Store.s.refreshBadge ? choice('badgeColor', t('set_badge_color'), [['accent', t('color_accent')], ['white', t('color_white')], ['amber', t('color_amber')], ['green', t('color_green')]]) : null,
          Store.s.refreshBadge ? num('badgeOpacity', t('set_info_opacity'), [40, 60, 85, 100], '%') : null,
          toggle('smartRow', t('set_smart_row')),
          num('remindMin', t('set_remind_min'), [1, 2, 5, 10, 15, 30], 'min'),
          action(t('rem_title'), function () { FA.Reminders.manage(); }, function () { return String(FA.Reminders.list().length); }),
          num('epgShiftMin', t('set_epg_shift'), [-180, -120, -60, -30, 0, 30, 60, 120, 180], 'min'),
          action(t('set_clear_history'), function () { UI.confirm(t('set_clear_history'), '', t('action_delete'), function () { Store.clearHistory(); UI.toast('✓'); }, true); }),
          action(t('set_clear_cache'), function () { FA.Cache.clear().then(function () { var x = Store.active(); if (x) FA.Repo.activate(x, true); UI.toast(t('splash_library')); }); })
        ];
        case 'sync': return syncRows();
        case 'license': return S.licRows(draw);
        case 'about': return [
          action('FA IPTV', function () { UI.alert('FA IPTV', t('about_text') + '\n\n' + t('privacy_text')); }, function () { return 'v' + FA.VERSION; }),
          action(t('stats_engine'), function () { }, function () { return FA.Player.engine() + (g.tizen ? ' · Tizen' : ' · Browser'); }),
          action(t('stats_title'), function () { UI.push(S.stats()); }),
          action(t('net_title'), function () { UI.push(S.netCheck()); }, null, t('net_hint')),
          toggle('stats', t('set_stats')),
          toggle('silentUpdate', t('set_silent_update'), t('silent_update_hint'), draw),
          FA.Ota && FA.Ota.enabled() ? action(t('set_check_now'), function () {
            UI.toast(t('update_downloading'));
            FA.Ota.check().then(function (v) {
              if (!v) { UI.toast(t('update_none')); return; }
              UI.confirm(t('update_title', v), t('update_restart'), t('update_install'), function () { FA.Ota.restart(); });
            });
          }, function () { return FA.Ota.staged ? '→ v' + FA.Ota.staged : 'v' + FA.VERSION; }) : null,
          action(t('set_log'), function () { showLog(); }, function () { return String(FA.Log.lines().length); }),
          action(t('app_exit'), function () { FA.App.askExit(); })
        ];
      }
      return [];
    }

    /**
     * Sync: the sync code (= the account on all devices), linking a new device, cloud on/off, sync now,
     * earlier saved states; the own GitHub repository stays as an advanced option.
     */
    function syncRows() {
      var Sync = FA.Sync, Cloud = FA.Cloud;
      function when() {
        if (Sync.running) return '…';
        if (Sync.status) return Sync.status;
        return Sync.lastSync ? t('sync_last', U.dayLabel(Sync.lastSync) + ' ' + U.hhmm(Sync.lastSync, Store.s.clock24)) : '—';
      }
      var rows = [];
      if (Cloud && Cloud.available()) {
        rows.push(local(action(t('device_id'), function () { UI.alert(t('device_id'), Cloud.publicId() + '\n\n' + t('device_id_hint')); },
          function () { return Cloud.publicId(); })));
        rows.push(local(action('☁ ' + t('sync_code'), function () {
          UI.guarded(true, function () {
            var code = Store.s.syncPass;
            var box = h('div', { style: { textAlign: 'center' } }, h('div.sync-code', { text: code || '—', dir: 'ltr' }), code ? Cloud.qr(code, 300) : null);
            UI.dialog({ title: '☁ ' + t('sync_code'), msg: t('sync_code_hint'), content: box, width: 1300, buttons: [{ label: t('action_close'), primary: true }] });
          });
        }, function () { return Store.s.syncPass ? (Cloud.isSyncCode(Store.s.syncPass) ? Store.s.syncPass.slice(0, 4) + '-••••' : '••••••••') : t('sync_off'); })));
        // an own pass phrase from before the sync codes: one press to a generated code, nothing is lost
        if (Store.s.syncPass && !Cloud.isSyncCode(Store.s.syncPass)) rows.push(local(action(t('sync_upgrade'), function () {
          UI.guarded(true, function () {
            UI.confirm(t('sync_upgrade'), t('sync_upgrade_q'), t('action_ok'), function () {
              UI.toast('…', 30000);
              Sync.newCode().then(function (err) { UI.toast(err || t('sync_new_done', Store.s.syncPass)); draw(); });
            });
          });
        }, null, t('sync_upgrade_hint'))));
        // the online page for this device's servers: QR with the sync code in the #fragment (never sent to the server)
        if (Store.s.syncPass) rows.push(local(action(t('manage_online'), function () {
          UI.guarded(true, function () {
            var url = Cloud.base() + '/m#c=' + encodeURIComponent(Store.s.syncPass); // also an older own pass phrase
            var box = h('div', { style: { textAlign: 'center' } }, h('div.sync-code', { text: Cloud.base().replace(/^https?:\/\//, '') + '/m', dir: 'ltr' }), Cloud.qr(url, 340));
            UI.dialog({ title: t('manage_online'), msg: t('manage_online_hint', ''), content: box, width: 1300, buttons: [{ label: t('action_close'), primary: true }] });
          });
        }, function () { return Cloud.base().replace(/^https?:\/\//, '') + '/m'; })));
        if (Store.s.syncPass) rows.push(local(action(t('manage_add'), function () {
          UI.guarded(true, function () {
            UI.toast('…', 30000);
            Sync.offerManage().then(function (code) {
              UI.toast('', 1);
              if (!code) { UI.alert(t('manage_code_title'), t('manage_code_fail')); return; }
              var box = h('div', { style: { textAlign: 'center' } }, h('div.sync-code', { text: code, dir: 'ltr' }),
                h('div', { text: Cloud.base().replace(/^https?:\/\//, '') + '/m', dir: 'ltr' }),
                h('div', { text: t('device_id') + ': ' + Cloud.publicId() }));
              UI.dialog({ title: t('manage_code_title'), msg: t('manage_code_hint'), content: box, width: 1300, buttons: [{ label: t('action_close'), primary: true }] });
            });
          });
        }, null, t('manage_add_hint'))));
        rows.push(local(toggle('syncCloud', t('sync_cloud'), null, function () { if (Sync.cloudOn()) { Sync.start(); Sync.now(true).then(draw); } })));
        rows.push(local(action(t('link_new_device'), function () {
          UI.prompt({ title: t('link_new_device'), msg: t('link_new_device_hint'), value: '', ltr: true, mask: FA.CodeMask.link, onOk: function (v) {
            UI.toast('…', 30000);
            Sync.sendLink(v).then(function (err) { if (err) UI.alert(t('link_new_device'), err); else UI.toast(t('link_sent')); });
          } });
        }, null, t('link_new_device_hint'))));
        rows.push(local(action(t('sync_join'), function () {
          UI.guarded(true, function () {
            UI.prompt({ title: t('sync_join'), msg: t('sync_join_hint'), value: '', ltr: true, mask: FA.CodeMask.sync, onOk: function (v) { S.linkWith(v).then(draw); } });
          });
        })));
      }
      rows.push(action(t('sync_now'), function () {
        Sync.now(true).then(function (ok) { draw(); UI.toast(ok ? '✓ ' + t('sync_now') : Sync.status || t('sync_off')); });
        draw();
      }, when));
      if (Sync.cloudOn() || Sync.configured()) rows.push(action(t('backup_title'), backups, function () { return t('backup_hint'); }));
      if (Cloud && Cloud.available() && Cloud.isSyncCode(Store.s.syncPass)) rows.push(local(action(t('sync_new_code'), function () {
        UI.guarded(true, function () {
          UI.confirm(t('sync_new_code'), t('sync_new_code_q'), t('action_ok'), function () {
            UI.toast('…', 30000);
            Sync.newCode().then(function (err) { UI.toast(err || t('sync_new_done', Store.s.syncPass)); draw(); });
          });
        });
      })));
      rows.push({ label: t('sync_advanced'), hint: t('sync_tv_note'), ok: function () { } });
      rows.push(local(action(t('sync_pass'), function () {
        UI.guarded(true, function () {
          UI.prompt({ title: t('sync_pass'), msg: t('sync_pass_hint'), value: '', ltr: true, password: true, onOk: function (v) {
            v = Cloud ? Cloud.normCode(v) : U.trim(v);
            if (v && v.length < 8) { UI.alert(t('sync_pass'), t('sync_pass_hint')); return; }
            Store.update({ syncPass: v }); if (Sync.enabled()) Sync.start(); draw();
          } });
        });
      }, function () { return Store.s.syncPass ? '••••••••' : t('sync_off'); })));
      rows.push(text('ghRepo', t('sync_gh_repo'), false, Sync.repoName));
      rows.push(text('ghToken', t('sync_gh_token'), true, function (v) { return v.replace(/\s/g, ''); }));
      if (Sync.configured()) {
        rows.push(local(action(t('restore_key'), function () {
          UI.guarded(true, function () { UI.alert(t('restore_key'), t('restore_key_hint') + '\n\n' + Sync.restoreKey()); });
        }, function () { return t('restore_key_short'); })));
      }
      rows.push(action(t('restore_title') + ' (GitHub)', function () { S.restoreDialog(); }));
      return rows;
    }
    function backups() {
      UI.toast('…');
      FA.Sync.backups().then(function (list) {
        if (!list.length) { UI.alert(t('backup_title'), t('backup_none')); return; }
        UI.menu({
          title: t('backup_title'),
          items: [{ label: t('backup_explain'), disabled: true }].concat(list.map(function (b) {
            var when = (b.cloud ? '☁ ' : 'GitHub · ') + U.fmtDate(b.at, 'day') + '  ' + U.hhmm(b.at, Store.s.clock24);
            return { label: when, ok: function () {
              UI.confirm(t('backup_title'), t('backup_confirm', when), t('restore_go'), function () {
                UI.toast(t('sync_working'), 60000);
                FA.Sync.restoreBackup(b).then(function (err) { if (err) UI.alert(t('backup_title'), err); else { UI.toast('✓'); draw(); } });
              }, true);
            } };
          }))
        });
      }, function (e) { UI.alert(t('backup_title'), e.message); });
    }

    /**
     * Place for sunrise/sunset and the screen saver: automatic from the internet address (IP), a city typed by name,
     * or coordinates. The chosen place (sunLat/sunLon/sunCity) syncs; the automatic one is found on each device.
     */
    function placeRow() {
      function done() { FA.SaverData.reset(); FA.Theme.apply(); draw(); }
      function setPlace(lat, lon, city) { Store.update({ sunLat: lat, sunLon: lon, sunCity: city || '' }); done(); }
      function auto() {
        Store.update({ sunLat: 999, sunLon: 999, sunCity: '' });
        UI.toast('…');
        FA.Sun.refreshIp(true).then(function (n) {
          UI.toast(n ? '✓ ' + (n.city || n.lat.toFixed(2) + ', ' + n.lon.toFixed(2)) : t('sun_ip_failed'), n ? 2500 : 5000);
          done();
        });
      }
      function city() {
        UI.prompt({
          title: t('sun_city'), msg: t('sun_city_hint'), value: Store.s.sunCity || '',
          onOk: function (v) {
            if (U.trim(v).length < 2) return;
            UI.toast('…', 15000);
            FA.Sun.search(v, FA.I18n.lang).then(function (list) {
              UI.toast('…', 1);
              if (!list.length) { UI.alert(t('sun_city'), t('sun_city_none')); return; }
              UI.menu({
                title: t('sun_city'),
                items: list.map(function (c) {
                  return { label: c.name, value: c.where, ok: function () { setPlace(c.lat, c.lon, c.name); } };
                })
              });
            }, function () { UI.toast('…', 1); UI.alert(t('sun_city'), t('acc_err_net')); });
          }
        });
      }
      function coords() {
        UI.prompt({
          title: t('sun_coords'), msg: t('sun_place_hint'), ltr: true, value: FA.Sun.auto() ? '' : Store.s.sunLat.toFixed(4) + ', ' + Store.s.sunLon.toFixed(4),
          onOk: function (v) {
            var p = String(v).replace(/;/g, ',').split(/[,\s]+/).map(parseFloat).filter(function (x) { return !isNaN(x); });
            if (p.length >= 2 && p[0] >= -90 && p[0] <= 90 && p[1] >= -180 && p[1] <= 180) setPlace(p[0], p[1], '');
            else auto();
          }
        });
      }
      var r = action(t('sun_place'), function () {
        var a = FA.Sun.auto();
        UI.menu({
          title: t('sun_place'),
          items: [
            { label: t('sun_auto_ip'), checked: a, ok: auto },
            { label: t('sun_city') + '…', checked: !a && !!Store.s.sunCity, value: !a && Store.s.sunCity ? Store.s.sunCity : null, ok: city },
            { label: t('sun_coords') + '…', checked: !a && !Store.s.sunCity, ok: coords }
          ]
        });
      }, function () {
        var pl = FA.Sun.place(), tm = FA.Sun.times(U.now(), pl[0], pl[1]), name = FA.Sun.placeName();
        return (FA.Sun.auto() ? t('sun_auto') + ' · ' : '') + (name || pl[0].toFixed(2) + ', ' + pl[1].toFixed(2)) + (tm ? '  ☀ ' + U.hhmm(tm[0], Store.s.clock24) + ' – ' + U.hhmm(tm[1], Store.s.clock24) : '');
      });
      return r;
    }

    function langFilter(a) {
      if (!FA.Repo.full) return;
      var avail = FA.LangFilter.available(FA.Repo.full);
      var cur = ((Store.s.langFilter || {})[a.id] || []).slice();
      function open() {
        UI.menu({
          title: t('set_lang_filter'),
          items: [{ label: t('lang_all'), checked: !cur.length, keep: true, ok: function () { cur = []; apply(); } }].concat(avail.map(function (x) {
            return { label: x[0], value: String(x[1]), checked: cur.indexOf(x[0]) >= 0, keep: true, ok: function () { var i = cur.indexOf(x[0]); if (i >= 0) cur.splice(i, 1); else cur.push(x[0]); apply(); } };
          })).concat([{ label: t('lang_keep_unknown'), checked: Store.s.langKeepUnknown, keep: true, ok: function () { Store.update({ langKeepUnknown: !Store.s.langKeepUnknown }); apply(); } }])
        });
      }
      function apply() {
        var m = U.clone(Store.s.langFilter || {});
        m[a.id] = cur;
        Store.update({ langFilter: m });
        FA.Repo.rebuild();
        UI.closeLayer();
        open();
        draw();
      }
      open();
    }

    /**
     * Error log: all kept lines (up to 300), opens at the newest one at the bottom.
     * ▲ ▼ scroll a few lines, CH+ / CH- a page; ◀ ▶ and OK stay on the buttons.
     * (It showed only the last 60 lines in a box that could not move.)
     */
    function showLog() {
      var lines = FA.Log.lines();
      var box = h('div.log-box', { text: lines.join('\n') || '—' });
      box.style.height = '600px';
      box.style.overflow = 'hidden';
      var pos = h('div.log-pos');
      var wrap = h('div', box, pos);
      function step() { return 3 * (parseFloat(g.getComputedStyle(box).lineHeight) || 30); }
      function show() {
        var max = box.scrollHeight - box.clientHeight;
        if (max <= 0) { pos.textContent = t('log_pos_all', lines.length); return; }
        pos.textContent = t('log_pos', Math.round(100 * box.scrollTop / max), lines.length);
      }
      function by(dy) { box.scrollTop = Math.max(0, box.scrollTop + dy); show(); }
      UI.dialog({
        title: t('set_log'), content: wrap, width: 1500,
        buttons: [{ label: t('action_close'), primary: true }, { label: t('action_delete'), ok: function () { FA.Log.clear(); } }],
        onKey: function (k) {
          if (k === 'up') { by(-step()); return true; }
          if (k === 'down') { by(step()); return true; }
          if (k === 'chup') { by(-(box.clientHeight - step())); return true; }
          if (k === 'chdown') { by(box.clientHeight - step()); return true; }
          return false;
        }
      });
      box.scrollTop = box.scrollHeight;
      show();
    }

    var topicGroup = new FA.F.Group({ el: topicsEl, onFocus: function (e) { if (e._topic !== topic) { topic = e._topic; draw(); } } });
    var bodyGroup = new FA.F.Group({ el: bodyEl, margin: 100 });
    var zones = new FA.F.Zones([topicGroup, bodyGroup]);
    TOPICS = TOPICS.filter(Boolean);
    TOPICS.forEach(function (tp) {
      var row = h('div.set-topic.f', FA.Theme.icon(tp.icon), h('div', h('div', { text: t(tp.title) }), h('div.h', { text: t(tp.hint) })));
      row._topic = tp.id;
      row._ok = function () { zones.focus(bodyGroup); };
      topicsEl.appendChild(row);
    });

    function draw() {
      var keepIdx = bodyGroup.cur ? U.$$('.f', bodyEl).indexOf(bodyGroup.cur) : -1;
      U.clear(bodyEl);
      U.$$('.set-topic', topicsEl).forEach(function (r) { r.classList.toggle('sel', r._topic === topic); });
      var rows = rowsFor(topic).filter(function (r) { return !!r; });
      var marks = topic !== 'sync' && rows.some(function (r) { return r.sync; });
      if (marks) bodyEl.appendChild(h('div.set-legend', { text: t('sync_legend') }));
      rows.forEach(function (r) {
        var val = r.value ? r.value() : null;
        // on = blue cloud, paused = grey struck cloud (this TV only, by choice: press it to sync again),
        // off = a device with a lock: this setting belongs to this TV and can never be synced
        var sm = marks && r.sync ? h('span.sync-ic.' + (r.sync === 'on' ? 'on' : r.sync === 'paused' ? 'paused' : 'never'),
          { title: t(r.sync === 'on' ? 'sync_mark_on' : r.sync === 'paused' ? 'sync_mark_off' : 'sync_mark_never') },
          FA.Theme.icon(r.sync === 'on' ? 'cloud' : r.sync === 'paused' ? 'cloudOff' : 'deviceLock')) : null;
        // one line each: a long name, hint or value scrolls while the row is focused (in its own reading direction)
        var row = h('div.set-row.f', h('div.lbl', h('div.ln', U.mq(r.label, 'lt'), sm), r.hint ? U.mq(r.hint, 'hint') : null),
          r.sw ? h('div.switch' + (r.sw() ? '.on' : '')) : (val != null ? U.mq(val, 'val') : null));
        row._ok = function () { r.ok(); if (r.sw) draw(); };
        // the setting's name must not go into row._key: the focus group calls row._key(k) as a key handler,
        // a string there threw on every arrow key and focus got stuck on that row
        if (sm && r.sync !== 'off') { row._tg = sm; row._skey = r.key; }
        bodyEl.appendChild(row);
      });
      if (zones.cur === bodyGroup) {
        var rows = U.$$('.f', bodyEl);
        bodyGroup.cur = null;
        bodyGroup.focus(null, rows[Math.min(Math.max(0, keepIdx), rows.length - 1)]);
      }
    }

    function selTg(key) {
      var row = bodyGroup.cur;
      if (row && row._skey === key && row._tg) row._tg.classList.add('sel');
    }

    return {
      el: el, zones: zones,
      show: function () { draw(); },
      enter: function () { zones.focus(topicGroup, null, U.$$('.set-topic', topicsEl).filter(function (r) { return r._topic === topic; })[0]); },
      refocus: function () { draw(); zones.enter(); },
      key: function (k) {
        // the cloud after a synced setting is its own little button: forward (right, left in Arabic) to reach it,
        // OK switches syncing of that one setting, back or the other way returns to the row
        var cur = zones.cur === bodyGroup ? bodyGroup.cur : null;
        if (cur && cur._tg) {
          var fwd = FA.I18n.rtl() ? 'left' : 'right', on = cur._tg.classList.contains('sel');
          if (!on && k === fwd) { cur._tg.classList.add('sel'); return true; }
          if (on) {
            if (k === 'ok') { var key = cur._skey; FA.Sync.setSynced(key, !FA.Sync.isSynced(key)); draw(); selTg(key); return true; }
            cur._tg.classList.remove('sel');
            if (k !== 'up' && k !== 'down') return true;
          }
        }
        if (k === 'back' && zones.cur === bodyGroup) { zones.focus(topicGroup); return true; }
        return zones.key(k);
      }
    };
  };
  // ---------------------------------------------------------------- licence (js/license.js)
  function licError(e) {
    e = e || {};
    var m = { code: 'lic_err_code', used: 'lic_err_used', key: 'lic_err_key', wait: 'lic_err_wait', sign: 'lic_err_sign' }[e.error];
    if (e.error === 'limit') return t('lic_err_limit', e.limit);
    return t(m || 'lic_err_net');
  }
  function fmtKey(k) { return String(k || '').replace(/(.{4})(?=.)/g, '$1-'); }
  /** Enter code / licence key; after() runs when it worked */
  function licAsk(kind, after) {
    UI.prompt({
      title: t(kind === 'code' ? 'lic_redeem' : 'lic_transfer'), msg: t(kind === 'code' ? 'lic_redeem_hint' : 'lic_transfer_hint'), ltr: true, mask: kind === 'code' ? FA.CodeMask.voucher : FA.CodeMask.lickey, okLabel: t('action_ok'),
      onOk: function (v) {
        UI.toast('…', 1500);
        (kind === 'code' ? FA.Lic.redeem(v) : FA.Lic.transfer(v)).then(function () {
          UI.toast(t('lic_ok')); if (after) after();
        }, function (e) {
          if (e && e.error === 'limit') {
            UI.dialog({ title: t('lic_transfer'), msg: licError(e), buttons: [{ label: t('lic_request_move'), primary: true, ok: function () { licRequest('transfer'); } }, { label: t('action_close') }] });
          } else UI.alert(t(kind === 'code' ? 'lic_redeem' : 'lic_transfer'), licError(e));
        });
      }
    });
  }
  /** Buy / renew (or manage the subscription with the key): QR code for the phone */
  function licBuy(manage) {
    var url = FA.Lic.buyUrl(FA.I18n ? FA.I18n.lang : 'en', !!manage);
    var box = h('div', { style: { textAlign: 'center' } }, h('div.sync-code', { text: FA.Lic.pub, dir: 'ltr' }), FA.Cloud.qr(url, 340));
    UI.dialog({ title: t(manage ? 'lic_manage' : 'lic_buy'), msg: t(manage ? 'lic_manage_hint' : 'lic_buy_hint'), content: box, width: 1300, buttons: [{ label: t('action_close'), primary: true }] });
  }
  S.licBuy = licBuy;
  function licRequest(kind) {
    FA.Lic.request(kind).then(function () { UI.toast(t('lic_request_sent')); }, function (e) { UI.alert(t('lic_request'), licError(e)); });
  }

  /** Rows of Settings → Licence */
  S.licRows = function (draw) {
    var L = FA.Lic;
    L.canPlay();
    var p = L.p;
    function row(label, fn, value, hint) { return { label: label, ok: fn, value: value, hint: hint, sync: 'off' }; }
    return [
      row(t('lic_device'), function () { }, function () { return L.pub; }),
      row(t('lic_state'), function () { S.licDialog(false); }, function () { return L.label(); }),
      L.st !== 'off' && L.st !== 'blocked' ? row(t('lic_buy'), function () { licBuy(false); }, null, t('lic_buy_row')) : null,
      row(t('lic_redeem'), function () { licAsk('code', draw); }, null, t('lic_redeem_hint')),
      L.st === 'active' || L.st === 'grace' ? row(t('lic_manage'), function () { licBuy(true); }, null, t('lic_manage_hint')) : null,
      p && p.key && L.st !== 'off' ? row(t('lic_key'), function () { UI.alert(t('lic_key'), fmtKey(p.key) + '\n\n' + t('lic_key_hint')); }, function () { return fmtKey(p.key); }, t('lic_key_hint')) : null,
      row(t('lic_transfer'), function () { licAsk('key', draw); }, null, t('lic_transfer_hint')),
      L.st === 'trial' || L.st === 'expired' ? row(t('lic_request'), function () { licRequest('trial'); }) : null,
      row(t('lic_check_now'), function () {
        L.check().then(function () { UI.toast(t('lic_ok')); draw(); }, function (e) { UI.alert(t('set_license'), licError(e)); });
      })
    ];
  };

  var licShownAt = 0;
  /** Why playback stopped + what to do. From the player at most once a minute. */
  S.licDialog = function (fromPlayer) {
    if (fromPlayer && U.now() - licShownAt < 60000) return;
    licShownAt = U.now();
    var L = FA.Lic;
    L.canPlay();
    var buttons = [];
    if (L.st !== 'off' && L.st !== 'blocked') buttons.push({ label: t('lic_buy'), primary: true, ok: function () { licBuy(false); } });
    buttons.push({ label: t('lic_redeem'), primary: !buttons.length, ok: function () { licAsk('code'); } });
    if (L.st === 'trial' || L.st === 'expired') buttons.push({ label: t('lic_request'), ok: function () { licRequest('trial'); } });
    if (L.st === 'needcheck' || L.st === 'unknown') buttons.push({ label: t('lic_check_now'), ok: function () { L.check().then(function () { UI.toast(L.label()); }, function (e) { UI.alert(t('set_license'), licError(e)); }); } });
    buttons.push({ label: t('lic_transfer'), ok: function () { licAsk('key'); } });
    buttons.push({ label: t('action_close') });
    var key = L.p && L.p.key && L.st !== 'off' ? '\n' + t('lic_key') + ': ' + fmtKey(L.p.key) : '';
    var msg = L.allowed ? L.label() + '\n\n' + t('lic_device') + ': ' + L.pub + key : t('lic_blocked_msg', L.label(), L.pub);
    UI.dialog({ title: t(L.allowed ? 'set_license' : 'lic_blocked_title'), msg: msg, buttons: buttons });
  };
})(typeof window !== 'undefined' ? window : global);
