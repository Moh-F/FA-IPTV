/*
 * Anonymous usage statistics + developer messages from the shared dashboard (dashboard/ in this repo).
 * Sends at start and every 12 h: random id, app version, "tv", TV model, Tizen version, app language, error count.
 * Nothing about the user, the IPTV servers or what is watched. Off switch: Settings → About.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U, t = FA.t;

  var T = { message: null, minBuild: 0, blocked: false, flags: {} };

  function model(cb) {
    var out = { model: 'Browser', os: (navigator.userAgent || '').substring(0, 40) };
    try {
      out.os = 'Tizen ' + tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version');
      tizen.systeminfo.getPropertyValue('BUILD', function (b) { out.model = ((b.manufacturer || '') + ' ' + (b.model || '')).substring(0, 60); cb(out); }, function () { cb(out); });
    } catch (e) { cb(out); }
  }

  function ping() {
    var s = FA.Store.s;
    if (!s.stats || !FA.DASH_URL) return;
    if (!s.statsId) FA.Store.update({ statsId: U.uuid().replace(/-/g, '') });
    model(function (m) {
      var body = JSON.stringify({
        app: 'fa-iptv-tizen', id: FA.Store.s.statsId, ver: FA.VERSION, build: FA.BUILD, kind: 'tv',
        model: m.model, android: m.os, lang: FA.I18n.lang, errors: FA.Log.errorCount
      });
      FA.Net.request(FA.DASH_URL.replace(/\/$/, '') + '/v1/ping', { method: 'POST', body: body, headers: { 'Content-Type': 'application/json' }, timeout: 15000 }).then(function (text) {
        FA.Log.errorCount = 0;
        var o = JSON.parse(text || '{}');
        T.minBuild = o.minBuild || 0;
        T.blocked = !!o.blocked;
        T.flags = o.flags || {};
        var msg = o.message;
        if (msg && msg.id && msg.id !== FA.Store.s.seenMessage) {
          var text2 = msg[FA.I18n.lang] || msg.en || msg.ar || msg.de;
          if (text2) {
            FA.UI.dialog({ title: 'FA IPTV', msg: text2, buttons: [{ label: t('action_ok'), primary: true, ok: function () { FA.Store.update({ seenMessage: msg.id }); } }] });
          }
        }
        if (T.blocked) FA.UI.dialog({ title: 'FA IPTV', msg: t('blocked_text'), buttons: [{ label: t('exit_yes'), primary: true, ok: FA.App.exit }] });
        else if (T.minBuild > FA.BUILD) FA.UI.dialog({ title: 'FA IPTV', msg: t('update_required'), buttons: [{ label: t('action_ok'), primary: true }] });
      }, function (e) { FA.Log.w('stats', 'ping', e && e.message); });
    });
  }

  T.start = function () {
    ping();
    setInterval(ping, 12 * 3600000);
  };
  T.flag = function (name) { return T.flags[name] !== false; };

  T.model = model;
  FA.Telemetry = T;
})(typeof window !== 'undefined' ? window : global);
