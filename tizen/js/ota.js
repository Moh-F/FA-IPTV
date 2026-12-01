/*
 * Silent update of the TV app in the background (no reinstall, no question).
 * Every 12 hours (first time 2 minutes after the start) the newest tizen-vX.Y.Z release on GitHub is looked up. When it
 * is newer than the running code, its tizen-ota.json (all scripts + CSS of that version, made by tools/build.js) is
 * downloaded, checked and kept in localStorage. The loader of the package (shell/boot.js → js/boot.js) starts it the next
 * time the app opens; when the app sits unused behind the screen saver it restarts itself into the new version.
 * Only active in the installed package (FA_BOOT from the loader); never in the source folder or the tests.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U;
  var Ota = { staged: '' };
  var LS = null;
  try { LS = g.localStorage; } catch (e) { LS = null; }
  var boot = g.FA_BOOT || null;
  var checking = false;

  function versionBuild(v) {
    var p = String(v).split('.').map(Number);
    return p.length === 3 && p.every(function (x) { return x >= 0 && x < 100; }) ? p[0] * 10000 + p[1] * 100 + p[2] : 0;
  }
  Ota.versionBuild = versionBuild;

  /** Newest TV release with an update file in a GitHub releases list: { version, build, url } or null. Pure, tested. */
  Ota.pick = function (releases) {
    var best = null;
    (releases || []).forEach(function (r) {
      var m = /^tizen-v(\d+\.\d+\.\d+)$/.exec(r && r.tag_name || '');
      if (!m || r.draft || r.prerelease) return;
      var a = (r.assets || []).filter(function (x) { return x.name === 'tizen-ota.json'; })[0];
      var b = versionBuild(m[1]);
      if (a && b && (!best || b > best.build)) best = { version: m[1], build: b, url: a.browser_download_url };
    });
    return best;
  };

  /** Checks a downloaded update file; returns its meta data or throws. Pure, tested. */
  Ota.validate = function (o, want, shell) {
    if (!o || typeof o.js !== 'string' || typeof o.css !== 'string') throw new Error('bad update file');
    if (o.build !== want.build || o.version !== want.version) throw new Error('update file is for another version');
    if (!(o.shell <= shell)) throw new Error('needs a new install (shell ' + o.shell + ')');
    if (o.js.length !== o.jsLen || o.css.length !== o.cssLen || o.js.indexOf('FA.VERSION') < 0) throw new Error('update file incomplete');
    return { version: o.version, build: o.build, shell: o.shell, jsLen: o.jsLen, cssLen: o.cssLen, at: U.now() };
  };

  function clear() {
    ['fa.ota.meta', 'fa.ota.js', 'fa.ota.css', 'fa.ota.try'].forEach(function (k) { try { LS.removeItem(k); } catch (e) { /* ignore */ } });
  }

  function stagedMeta() { try { return JSON.parse(LS.getItem('fa.ota.meta') || 'null'); } catch (e) { return null; } }

  Ota.enabled = function () { return !!(boot && LS && FA.Store.s.silentUpdate !== false); };

  /** Looks for a newer version and keeps it for the next start. Resolves with the staged version or ''. */
  Ota.check = function () {
    if (!Ota.enabled() || checking) return Promise.resolve('');
    checking = true;
    var repo = FA.GITHUB_REPO || 'Moh-F/FA-IPTV';
    return FA.Net.json('https://api.github.com/repos/' + repo + '/releases?per_page=20', { timeout: 20000, headers: { Accept: 'application/vnd.github+json' } })
      .then(function (list) {
        var want = Ota.pick(list);
        if (!want || want.build <= FA.BUILD) return '';
        var m = stagedMeta();
        if (m && m.build === want.build) return want.version;
        if (LS.getItem('fa.ota.bad') === String(want.build)) return '';
        return FA.Net.get(want.url, { timeout: 120000 }).then(function (text) {
          var o = JSON.parse(text);
          var meta = Ota.validate(o, want, boot.shell);
          clear();
          try {
            LS.setItem('fa.ota.js', o.js);
            LS.setItem('fa.ota.css', o.css);
            LS.setItem('fa.ota.meta', JSON.stringify(meta)); // last: the loader only trusts complete sets
          } catch (e) { clear(); throw new Error('no room for the update: ' + e.message); }
          FA.Log.i('ota', 'v' + meta.version + ' ready for the next start');
          return meta.version;
        });
      })
      .then(function (v) { checking = false; Ota.staged = v; return v; }, function (e) {
        checking = false;
        FA.Log.w('ota', 'update check: ' + (e && e.message || e));
        return '';
      });
  };

  /** Restart into the new version now (only while nobody watches: screen saver, no player). */
  Ota.restart = function () {
    FA.Log.i('ota', 'restart into v' + Ota.staged);
    try { FA.Store.flush(); FA.Usage.flush(); } catch (e) { /* ignore */ }
    g.location.reload();
  };

  function idleRestart() {
    if (!Ota.staged || !FA.Saver || !FA.Saver.isOpen()) return;
    var top = FA.UI.top();
    if (top && top.isPlayer) return;
    if (U.now() - FA.App.lastInput() < 30 * 60000) return;
    Ota.restart();
  }

  Ota.start = function () {
    if (!boot || !LS) return;
    var m = stagedMeta();
    // a manual install of the same or a newer package makes a kept update useless
    if (m && m.build <= boot.build && !boot.ota) clear();
    if (boot.ota) {
      FA.Log.i('ota', 'running v' + FA.VERSION + ' (package v' + boot.build + ')');
      // the new code started fine: no longer counted as a failed start
      setTimeout(function () { try { LS.setItem('fa.ota.try', '0'); } catch (e) { /* ignore */ } }, 15000);
    }
    setTimeout(Ota.check, 2 * 60000);
    setInterval(Ota.check, 12 * 3600000);
    setInterval(idleRestart, 60000);
  };

  FA.Ota = Ota;
})(typeof window !== 'undefined' ? window : global);
