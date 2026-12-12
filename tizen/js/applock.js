/*
 * App lock (same keys and rules as the Android app, core/AppLock.kt): asked when the app opens and when it comes back
 * after appLockAfter minutes in the background. On the TV the lock is the app's PIN (parental PIN) from the remote;
 * password, pattern and fingerprint are Android only. Settings of this TV only: appLock, appLockAfter (never synced,
 * not in Sync.SHARED). Too many wrong tries: 5 free, then 30 s doubling up to 15 minutes (AppLock.M = AppLockMath).
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U;

  /** Pure rules, unit-tested with the same cases as AppLockMathTest.kt. */
  var M = {
    FREE: 5,
    waitSeconds: function (fails) {
      if (fails < M.FREE) return 0;
      return Math.min(30 * Math.pow(2, Math.min(fails - M.FREE, 5)), 900);
    },
    graceMs: function (afterMin) { return Math.max(10000, (afterMin || 0) * 60000); }
  };

  var AppLock = { M: M, layer: null };
  var leftAt = 0;

  AppLock.enabled = function () { return FA.Store.s.appLock === 'pin' && FA.Store.hasPin(); };
  AppLock.isLocked = function () { return !!AppLock.layer; };

  /** Checks a PIN; wrong tries count for the waiting time. */
  AppLock.check = function (pin) {
    var s = FA.Store.s;
    if (U.now() < (s.appLockUntil || 0)) return false;
    if (FA.Store.checkPin(pin)) { FA.Store.update({ appLockFails: 0, appLockUntil: 0 }); return true; }
    var f = (s.appLockFails || 0) + 1, w = M.waitSeconds(f);
    FA.Store.update({ appLockFails: f, appLockUntil: w ? U.now() + w * 1000 : 0 });
    return false;
  };

  AppLock.lock = function () {
    if (AppLock.layer || !AppLock.enabled()) return;
    FA.Store.unlocked = false;   // the parental PIN is asked again too
    show();
  };

  /** After the first screen: lock at once, and again when the app comes back from the background. */
  AppLock.start = function () {
    AppLock.lock();
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (!AppLock.layer) leftAt = U.now(); return; }
      var a = leftAt;
      leftAt = 0;
      if (a && U.now() - a >= M.graceMs(FA.Store.s.appLockAfter)) AppLock.lock();
    });
  };

  function hideApp() {
    try { tizen.application.getCurrentApplication().hide(); } catch (e) { /* not on a TV */ }
  }

  function show() {
    var h = U.h, t = FA.t, UI = FA.UI;
    var pin = '', timer = null;
    var dots = h('div.pin-dots');
    var msg = h('div.msg', { style: { textAlign: 'center', minHeight: '40px', margin: '0' } });
    var pad = h('div.pin-pad');
    function waitLeft() { return Math.max(0, Math.ceil(((FA.Store.s.appLockUntil || 0) - U.now()) / 1000)); }
    function draw() {
      U.clear(dots);
      for (var i = 0; i < Math.max(4, pin.length); i++) dots.appendChild(h('span' + (i < pin.length ? '.on' : '')));
      var w = waitLeft();
      if (w > 0) msg.textContent = t('app_lock_wait', w);
    }
    function tick() {
      clearInterval(timer);
      if (!waitLeft()) return;
      timer = setInterval(function () { draw(); if (!waitLeft()) { clearInterval(timer); msg.textContent = ''; } }, 1000);
    }
    function submit() {
      if (pin.length < 4) return;
      var ok = AppLock.check(pin);
      pin = '';
      if (ok) { close(); return; }
      msg.textContent = t('app_lock_wrong');
      draw(); tick();
    }
    function add(d) { if (pin.length < 8 && !waitLeft()) { pin += d; if (msg.textContent === t('app_lock_wrong')) msg.textContent = ''; draw(); } }
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'].forEach(function (d) {
      var b = h('div.btn.f', { text: d });
      b._ok = function () { if (d === '⌫') { pin = pin.slice(0, -1); draw(); } else if (d === '✓') submit(); else add(d); };
      pad.appendChild(b);
    });
    var box = h('div.dialog.applock-box',
      h('h2', { text: '🔒 ' + t('app_lock_title'), dir: 'auto' }),
      h('div.msg', { text: t('pin_enter'), dir: 'auto', style: { textAlign: 'center', marginBottom: '6px' } }),
      dots, msg, pad,
      h('div.muted.small', { text: t('app_lock_tv_forgot'), dir: 'auto', style: { textAlign: 'center', marginTop: '10px' } }));
    var group = new FA.F.Group({ el: pad, margin: 60 });
    var l = {
      el: h('div.scrim.applock', box),
      isLock: true,
      focus: function () { group.focus(null, pad.children[4]); },
      key: function (k) {
        if (/^\d$/.test(k)) { add(k); return true; }
        if (k === 'back') { hideApp(); return true; }
        if (group.key(k)) return true;
        return true;   // nothing behind the lock gets a key
      }
    };
    function close() { clearInterval(timer); AppLock.layer = null; UI.closeLayer(l); }
    draw(); tick();
    AppLock.layer = l;
    UI.openLayer(l);
  }

  FA.AppLock = AppLock;
})(typeof window !== 'undefined' ? window : global);
