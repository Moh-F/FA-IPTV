/*
 * Sync with the other devices (same document, same encryption, same merge as the Android app):
 * servers, profiles, favourites lists, order / names / hidden, history, resume points, locks and the shared settings.
 *  - cloud (default): the app's own server keeps the encrypted document per sync code + one state per day (cloud.js)
 *  - GitHub (optional): the user's private repository; every upload is a commit, the history is the backup
 * The TV cannot be found in the home network (no mDNS for web apps), so there is no home-network sync here.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U;

  var GH_PATH = 'fa-iptv-sync.bin';
  var DAY = 86400000;
  /** Android stores the profile colour as an ARGB int; the TV keeps the index into the same list. */
  var COLORS = [0xFF2DD4BF, 0xFF38BDF8, 0xFFF472B6, 0xFFF59E0B, 0xFFA78BFA, 0xFF34D399, 0xFFF87171, 0xFF60A5FA].map(function (c) { return c | 0; });

  /** Settings both apps know (Android's AppSettings minus the device keys). Type: b, s, i (Int), d (Double), m (map). */
  var SHARED = {
    theme: 's', palette: 's', textSize: 's', fontWeight: 's', fontWidth: 's', showRibbon: 'b', showTips: 'b', livePreview: 'b', previewSound: 'b',
    liveFormat: 's', buffer: 's', autoNext: 'b', nextCountdown: 'i', introSkip: 'b', userAgent: 's', pinHash: 's', pinLen: 'i', autoLockAdult: 'b', srvLock: 'b',
    refreshHours: 'i', epgShiftMin: 'i', infoSeconds: 'i', infoOpacity: 'i', overlayOpacity: 'i', showClock: 'b', clock24: 'b',
    zapDelayMs: 'i', askProfile: 'b', langFilter: 'm', langKeepUnknown: 'b', subWarnDays: 'i', stats: 'b', saverMin: 'i',
    saverWeather: 'b', saverPrayer: 'b', mawaqitUrl: 's', sunLat: 'd', sunLon: 'd', sunCity: 's', remindMin: 'i', smartRow: 'b', subSize: 'i',
    subBottom: 'i', subBg: 'b', subLangs: 's', osApiKey: 's', osUser: 's', osPass: 's', brokenMode: 's', altSource: 'b',
    infoSize: 's', infoTop: 'b', infoTech: 'b', showDate: 'b', clockSeconds: 'b', dateFormat: 's', showSpeeds: 'b', vodMiniBar: 'b',
    refreshBadge: 'b', badgePos: 's', badgeSize: 's', badgeColor: 's', badgeOpacity: 'i'
  };
  /** Values the TV understands for a few choice settings (anything else from a phone is left as it is here). */
  var DOMAIN = {
    theme: ['dark', 'light', 'sun', 'system'], textSize: ['m', 'l', 'xl'], fontWeight: ['light', 'normal', 'medium', 'bold'],
    fontWidth: ['condensed', 'normal', 'wide'], liveFormat: ['ts', 'm3u8'], buffer: ['small', 'normal', 'large'],
    brokenMode: ['mark', 'alt', 'off'], infoSize: ['s', 'm', 'l'], dateFormat: ['short', 'day', 'long'],
    badgePos: ['tl', 'tr', 'bl', 'br'], badgeSize: ['s', 'm', 'l'], badgeColor: ['accent', 'white', 'amber', 'green']
  };

  // ---------------------------------------------------------------- pure helpers (unit-tested)
  function str(v) { return v == null ? '' : String(v); }
  function int(v) { var n = Math.floor(+v); return isFinite(n) ? n : 0; }
  function strList(v) { return (v instanceof Array ? v : []).map(str); }
  function mapOf(v, fn) { var o = {}; if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { o[k] = fn(v[k]); }); return o; }

  /** TV objects → the shape the Android app reads (all fields it requires, right types). Extra TV fields stay. */
  function exportAccount(a) {
    var o = U.extend({}, a);
    ['id', 'name', 'server', 'username', 'password', 'm3uUrl', 'epgUrl', 'userAgent', 'status', 'timezone', 'owner'].forEach(function (k) { o[k] = str(a[k]); });
    o.type = a.type === 'M3U' ? 'M3U' : 'XTREAM';
    o.expires = int(a.expires); o.maxConnections = int(a.maxConnections); o.updated = int(a.updated);
    return o;
  }
  function exportProfile(p) {
    var c = int(p.color);
    return U.extend({}, p, { id: str(p.id), name: str(p.name), color: c >= 0 && c < COLORS.length ? COLORS[c] : c, kids: !!p.kids, pinHash: str(p.pinHash), pinLen: int(p.pinLen), updated: int(p.updated) });
  }
  function importProfile(p) {
    var c = int(p.color), i = COLORS.indexOf(c);
    return U.extend({}, p, { color: i >= 0 ? i : (c >= 0 && c < COLORS.length ? c : 0) });
  }
  function exportResume(r) {
    var o = U.extend({}, r);
    ['key', 'accountId', 'kind', 'title', 'poster', 'seriesId', 'episodeId', 'itemId'].forEach(function (k) { o[k] = str(r[k]); });
    o.posMs = int(r.posMs); o.durMs = int(r.durMs); o.updated = int(r.updated);
    return o;
  }
  function exportPd(p) {
    p = p || {};
    return {
      favLists: (p.favLists || []).map(function (l) { return { id: str(l.id), name: str(l.name), accountId: str(l.accountId), items: strList(l.items), updated: int(l.updated) }; }),
      recentLive: mapOf(p.recentLive, strList),
      resume: mapOf(p.resume, exportResume),
      locked: mapOf(p.locked, strList),
      custom: mapOf(p.custom, function (c) { c = c || {}; return { hidden: strList(c.hidden), renamed: mapOf(c.renamed, str), order: mapOf(c.order, strList) }; }),
      allowed: mapOf(p.allowed, strList),
      updated: int(p.updated)
    };
  }
  function exportDoc(d) {
    return {
      v: 1,
      accounts: (d.accounts || []).map(exportAccount),
      profiles: (d.profiles || []).map(exportProfile),
      pdata: mapOf(d.pdata, exportPd),
      tomb: mapOf(d.tomb, int),
      at: int(d.at),
      settings: str(d.settings),
      settingsAt: int(d.settingsAt),
      moved: str(d.moved) // only in the vault of an old own pass phrase: the sync code that replaced it
    };
  }

  /** Last-writer-wins, exactly like Android's SyncMerge (a = this device, b = the other one). */
  function lww(a, b, t) {
    var out = {}, order = [];
    a.forEach(function (e) { if (!(e.id in out)) order.push(e.id); out[e.id] = e; });
    b.forEach(function (e) { var cur = out[e.id]; if (!cur) { order.push(e.id); out[e.id] = e; } else if (t(e) > t(cur)) out[e.id] = e; });
    return order.map(function (id) { return out[id]; });
  }
  function upd(x) { return int(x.updated); }
  function mergeProfile(x, y) {
    var newer = upd(y) > upd(x) ? y : x;
    var lists = lww(x.favLists || [], y.favLists || [], upd);
    var order = (newer.favLists || []).map(function (l) { return l.id; }).concat(lists.map(function (l) { return l.id; }));
    var sorted = lists.slice().sort(function (p, q) { return order.indexOf(p.id) - order.indexOf(q.id); });
    var resume = {}, rx = x.resume || {}, ry = y.resume || {};
    Object.keys(rx).concat(Object.keys(ry)).forEach(function (k) {
      var r1 = rx[k], r2 = ry[k];
      resume[k] = !r1 ? r2 : !r2 ? r1 : upd(r2) > upd(r1) ? r2 : r1;
    });
    return U.extend({}, newer, { favLists: sorted, resume: resume, updated: Math.max(upd(x), upd(y)) });
  }
  function merge(a, b) {
    var tomb = {};
    Object.keys(a.tomb || {}).concat(Object.keys(b.tomb || {})).forEach(function (k) { tomb[k] = Math.max(int((a.tomb || {})[k]), int((b.tomb || {})[k])); });
    function dead(key, updated) { return (key in tomb ? tomb[key] : -1) >= updated; }
    var accounts = lww(a.accounts || [], b.accounts || [], upd).filter(function (x) { return !dead('acc:' + x.id, upd(x)); });
    var profiles = lww(a.profiles || [], b.profiles || [], upd).filter(function (x) { return !dead('prof:' + x.id, upd(x)); });
    var pdata = {};
    profiles.forEach(function (p) {
      var x = (a.pdata || {})[p.id], y = (b.pdata || {})[p.id];
      var m = !x && !y ? exportPd({}) : !x ? y : !y ? x : mergeProfile(x, y);
      pdata[p.id] = U.extend({}, m, { favLists: (m.favLists || []).filter(function (l) { return !dead('fav:' + l.id, upd(l)); }) });
    });
    var at = Math.max(int(a.at), int(b.at));
    var cutoff = at - 90 * DAY, keep = {};
    Object.keys(tomb).forEach(function (k) { if (tomb[k] > cutoff) keep[k] = tomb[k]; });
    var st = int(b.settingsAt) > int(a.settingsAt) ? b : a;
    return { v: 1, accounts: accounts, profiles: profiles, pdata: pdata, tomb: keep, at: at, settings: str(st.settings), settingsAt: int(st.settingsAt), moved: str(b.moved) || str(a.moved) };
  }

  /** JSON with sorted keys: two documents are "the same" when their Android-shaped content is equal. */
  function stable(v) {
    if (v instanceof Array) return '[' + v.map(stable).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  /** Only the fields the Android app knows (extra TV fields never cause an upload). */
  function androidView(d) {
    var e = exportDoc(d);
    function pick(o, keys) { var r = {}; keys.forEach(function (k) { r[k] = o[k]; }); return r; }
    e.accounts = e.accounts.map(function (x) { return pick(x, ['id', 'name', 'type', 'server', 'username', 'password', 'm3uUrl', 'epgUrl', 'userAgent', 'expires', 'maxConnections', 'status', 'timezone', 'updated', 'owner']); });
    e.profiles = e.profiles.map(function (x) { return pick(x, ['id', 'name', 'color', 'kids', 'pinHash', 'pinLen', 'updated']); });
    Object.keys(e.pdata).forEach(function (id) {
      var r = e.pdata[id].resume;
      Object.keys(r).forEach(function (k) { r[k] = pick(r[k], ['key', 'accountId', 'kind', 'title', 'poster', 'posMs', 'durMs', 'updated', 'seriesId', 'episodeId', 'itemId']); });
    });
    e.at = 0;
    try { e.settings = e.settings ? stable(JSON.parse(e.settings)) : ''; } catch (x) { /* keep as text */ }
    return stable(e);
  }
  function same(a, b) { return androidView(a) === androidView(b); }

  /** One shared setting in the type Android expects, or undefined when the TV value does not fit. */
  function coerce(type, v) {
    if (type === 'b') return typeof v === 'boolean' ? v : undefined;
    if (type === 's') return typeof v === 'string' ? v : undefined;
    if (type === 'i') return typeof v === 'number' && isFinite(v) ? Math.round(v) : undefined;
    if (type === 'd') return typeof v === 'number' && isFinite(v) ? v : undefined;
    if (type === 'm') return v && typeof v === 'object' && !(v instanceof Array) ? mapOf(v, strList) : undefined;
    return undefined;
  }
  /** Shared settings of this TV over the last settings text seen from a phone (keeps the phone-only settings). */
  function settingsJson(s, raw) {
    var base = null;
    try { base = raw ? JSON.parse(raw) : null; } catch (e) { base = null; }
    var out = base && typeof base === 'object' ? base : {};
    var changed = !base;
    var off = s.syncOff || [];
    Object.keys(SHARED).forEach(function (k) {
      if (base && off.indexOf(k) >= 0) return; // kept on this TV only: the others keep their value
      var v = coerce(SHARED[k], s[k]);
      if (v === undefined) return;
      if (k === 'theme' && v !== 'sun' && out.theme === 'system' && v === 'dark') return; // "system" means dark on a TV
      if (stable(out[k]) !== stable(v)) { out[k] = v; changed = true; }
    });
    // unchanged: send the phone's own text, so both sides see the same document and nobody uploads again
    return changed ? JSON.stringify(out) : raw;
  }
  /** Settings text from a phone → patch for this TV (only known keys with fitting values). */
  function settingsPatch(text, palettes, off) {
    var o;
    try { o = JSON.parse(text); } catch (e) { return null; }
    if (!o || typeof o !== 'object') return null;
    var patch = {};
    Object.keys(SHARED).forEach(function (k) {
      if (!(k in o) || (off && off.indexOf(k) >= 0)) return;
      var v = coerce(SHARED[k], o[k]);
      if (v === undefined) return;
      if (k === 'theme' && v === 'system') v = 'dark';
      if (DOMAIN[k] && DOMAIN[k].indexOf(v) < 0) return;
      if (k === 'palette' && palettes && palettes.indexOf(v) < 0) return;
      patch[k] = v;
    });
    return patch;
  }

  /** "owner/name" also from a pasted link like https://github.com/owner/name.git */
  function repoName(raw) {
    return str(raw).replace(/^\s+|\s+$/g, '').replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/^github\.com\//, '')
      .replace(/\/$/, '').replace(/\.git$/, '').split('/').filter(function (x) { return !!x; }).slice(0, 2).join('/');
  }
  function b64urlToBytes(s) {
    s = str(s).replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return FA.Crypto.fromBase64(s);
  }
  function restoreKey(repo, token, pass) {
    return FA.Crypto.toBase64(FA.Crypto.utf8(repo + '\n' + token + '\n' + pass)).replace(/\+/g, '-').replace(/\//g, '_');
  }
  function parseKey(key) {
    try {
      var p = FA.Crypto.fromUtf8(b64urlToBytes(key)).split('\n');
      return p.length === 3 && p[0].indexOf('/') > 0 ? { repo: p[0], token: p[1], pass: p[2] } : null;
    } catch (e) { return null; }
  }

  function seal(doc, pass) {
    return FA.Crypto.encryptBytes(FA.Crypto.utf8(JSON.stringify(doc)), FA.Crypto.key(pass));
  }
  function open(bytes, pass) {
    return JSON.parse(FA.Crypto.fromUtf8(FA.Crypto.decryptBytes(bytes, FA.Crypto.key(pass))));
  }

  var Sync = new U.Emitter();
  Sync.GH_PATH = GH_PATH;
  Sync.SHARED = SHARED;
  Sync.exportDoc = exportDoc;
  Sync.importProfile = importProfile;
  Sync.merge = merge;
  Sync.same = same;
  Sync.settingsJson = settingsJson;
  Sync.settingsPatch = settingsPatch;
  Sync.repoName = repoName;
  Sync.restoreKeyOf = restoreKey;
  Sync.parseKey = parseKey;
  Sync.seal = seal;
  Sync.open = open;

  // ---------------------------------------------------------------- state
  var Store = null;
  Sync.status = '';
  Sync.lastSync = 0;
  Sync.running = false;
  var lastGitHub = 0, pending = false, applying = false, started = false, queue = null;
  function LSget(k) { try { return +(g.localStorage && g.localStorage.getItem(k)) || 0; } catch (e) { return 0; } }
  function LSset(k, v) { try { if (g.localStorage) g.localStorage.setItem(k, String(v)); } catch (e) { /* full */ } }

  Sync.enabled = function () { return !!Store && str(Store.s.syncPass).length >= 8; };
  /** Cloud sync: on by default, needs the app's server and a code. */
  Sync.cloudOn = function () { return Sync.enabled() && Store.s.syncCloud !== false && !!FA.Cloud && FA.Cloud.available() && (!FA.Telemetry || !FA.Telemetry.flag || FA.Telemetry.flag('cloudSync')); };
  Sync.configured = function () { return Sync.enabled() && !!repoName(Store.s.ghRepo) && !!str(Store.s.ghToken).replace(/\s/g, ''); };

  /** Fresh install / nothing of the user yet: the cloud copy may replace everything. */
  Sync.pristine = function () {
    var d = Store.data;
    return !d.accounts.length && d.profiles.length <= 1 &&
      d.profiles.every(function (p) { return !U.trim(p.name || '') && !p.pinHash; }) &&
      Object.keys(d.pdata).every(function (id) { var p = d.pdata[id]; return (p.favLists || []).every(function (l) { return !l.items.length; }) && !Object.keys(p.resume || {}).length; });
  };

  Sync.localDoc = function () {
    var d = Store.data;
    return exportDoc({ accounts: d.accounts, profiles: d.profiles, pdata: d.pdata, tomb: d.tomb, at: U.now(), settings: settingsJson(Store.s, d.syncSettings || ''), settingsAt: d.settingsAt || 0 });
  };
  function mine() { return Sync.pristine() ? exportDoc({ at: U.now() }) : Sync.localDoc(); }

  /** The merged document becomes this TV's data (profiles keep the TV's colour index). */
  function apply(m) {
    var fresh = Sync.pristine() && m.accounts.length > 0;
    var before = androidView(Sync.localDoc());
    var prevActive = Store.active();
    applying = true;
    try {
      Store.edit(function (d) {
        d.accounts = m.accounts.map(function (a) { return U.extend({}, a); });
        d.profiles = m.profiles.map(importProfile);
        var pd = {};
        Object.keys(m.pdata).forEach(function (id) { pd[id] = U.extend({ favLists: [], recentLive: {}, resume: {}, locked: {}, custom: {}, allowed: {}, updated: 0 }, m.pdata[id]); });
        d.pdata = pd;
        d.tomb = m.tomb;
        if (m.settings && (m.settingsAt > (d.settingsAt || 0) || !d.syncSettings)) {
          var patch = settingsPatch(m.settings, FA.Theme && FA.Theme.palettes, Store.s.syncOff);
          if (patch && m.settingsAt > (d.settingsAt || 0)) {
            Store.update(patch);
            d.settingsAt = m.settingsAt;
          }
          d.syncSettings = m.settings;
        } else if (m.settings && m.settingsAt === d.settingsAt && settingsJson(Store.s, m.settings) === m.settings) {
          d.syncSettings = m.settings; // the phone's text of the same values: adopt it so both send the same
        }
      });
    } finally { applying = false; }
    if (!Store.data.profiles.length) Store.init();
    var changed = before !== androidView(Sync.localDoc());
    if (Store.data.profiles.every(function (p) { return p.id !== Store.profileId; })) Store.selectProfile(Store.data.profiles[0].id);
    if (fresh) FA.Log.i('sync', 'restored from the cloud: ' + m.accounts.length + ' servers, ' + m.profiles.length + ' profiles');
    if (changed) Sync.emit('applied', { fresh: fresh, prevActive: prevActive });
    return changed;
  }

  // ---------------------------------------------------------------- GitHub
  function gh(method, path, body) {
    var url = 'https://api.github.com/repos/' + repoName(Store.s.ghRepo) + path;
    if (method === 'GET') url += (url.indexOf('?') >= 0 ? '&' : '?') + '_=' + U.now(); // never a cached answer (old sha)
    return FA.Net.request(url, {
      method: method, timeout: 30000, body: body ? JSON.stringify(body) : null,
      headers: { Authorization: 'Bearer ' + str(Store.s.ghToken).replace(/\s/g, ''), Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }
    }).then(function (t) { return t ? JSON.parse(t) : {}; });
  }
  function codeOf(e) { return e && e.code != null ? e.code : 0; }

  /** Plain reason for 404/403 (GitHub answers 404 when the token may not see the repository). */
  function diagnose() {
    var repo = repoName(Store.s.ghRepo);
    if (repo.indexOf('/') < 0) return Promise.resolve('repository must be owner/name (e.g. Moh-F/FA-IPTV-sync)');
    return gh('GET', '').then(function (o) {
      return o.permissions && o.permissions.push ? 'GitHub refused writing (Contents: Read and write needed)'
        : 'token may only read ' + repo + ' — set Permissions → Contents: Read and write';
    }, function (e) {
      var c = codeOf(e);
      if (c === 404) return 'repository ' + repo + ' not found, or the token has no access to it (token → Repository access → select ' + repo + ')';
      if (c === 401) return 'token invalid or expired (HTTP 401)';
      return c ? 'HTTP ' + c : 'no connection';
    });
  }

  function syncGitHub(pass, retry) {
    var sha = null, remote = null, stale = false;
    return gh('GET', '/contents/' + GH_PATH).then(function (o) {
      sha = o.sha;
      var bytes = FA.Crypto.fromBase64(o.content || '');
      try { remote = open(bytes, pass); } catch (e) {
        // right after an upgrade the file is still sealed with the old pass phrase; written again with the new code
        if (!prevPass || prevPass === pass) throw e;
        stale = true;
        remote = open(bytes, prevPass);
      }
    }, function (e) {
      var c = codeOf(e);
      if (c === 404) return null; // first sync: no file yet (or a wrong repository name; the upload tells)
      if (c === 401) throw new Error('token invalid (HTTP 401)');
      if (c === 403) throw new Error('token has no access to this repository (HTTP 403)');
      throw new Error(c ? 'HTTP ' + c : 'no connection');
    }).then(function () {
      var merged = remote ? merge(mine(), remote) : Sync.localDoc();
      apply(merged);
      if (!stale && remote && same(remote, merged)) { FA.Log.i('sync', 'GitHub already up to date'); return; }
      var model = Sync.model || (g.tizen ? 'Samsung TV' : 'TV');
      var body = { message: 'FA IPTV sync ' + model, content: FA.Crypto.toBase64(seal(merged, pass)) };
      if (sha) body.sha = sha;
      return gh('PUT', '/contents/' + GH_PATH, body).then(function () { FA.Log.i('sync', 'synced with GitHub'); }, function (e) {
        var c = codeOf(e);
        if ((c === 409 || c === 422) && !retry) return syncGitHub(pass, true); // another device was faster: merge again
        if (c === 404 || c === 403) return diagnose().then(function (why) { throw new Error(why); });
        throw new Error(c ? 'HTTP ' + c : 'no connection');
      });
    });
  }

  // ---------------------------------------------------------------- cloud (the app's own server)
  /** Read, merge, write back only when something changed; another device in between = merge again. */
  var prevPass = ''; // old pass phrase of this session after an upgrade (GitHub's file is still sealed with it)

  /** The old vault points to the new code; only who knows the old phrase can read it. */
  function markMoved(old, code, tries) {
    var Cloud = FA.Cloud, id = Cloud.vaultId(old);
    return Cloud.vaultGet(id).then(function (r) {
      var remote = r && r.data ? open(FA.Crypto.fromBase64(r.data), old) : null;
      var doc = remote ? merge(mine(), remote) : Sync.localDoc();
      doc.moved = code;
      return Cloud.vaultPut(id, r ? r.rev : 0, FA.Crypto.toBase64(seal(doc, old))).then(null, function (e) {
        if (e && e.code === 409 && (tries || 0) < 3) return markMoved(old, code, (tries || 0) + 1);
        throw e;
      });
    });
  }

  /** Another device upgraded this pass phrase to a sync code: take it over (only from an own pass phrase). */
  function followMoved(pass, remote) {
    var code = remote && remote.moved ? FA.Cloud.normCode(remote.moved) : '';
    if (!code || !FA.Cloud.isSyncCode(code) || FA.Cloud.isSyncCode(pass) || Store.s.syncPass !== pass) return false;
    apply(merge(mine(), remote));
    prevPass = pass;
    Store.update({ syncPass: code });
    FA.Log.i('sync', 'pass phrase upgraded on another device: following');
    return true;
  }

  function syncCloud(pass, tries) {
    var Cloud = FA.Cloud, id = Cloud.vaultId(pass);
    return Cloud.vaultGet(id).then(function (r) {
      var remote = r && r.data ? open(FA.Crypto.fromBase64(r.data), pass) : null;
      if (followMoved(pass, remote)) return syncCloud(Store.s.syncPass);
      if (!remote && Sync.pristine()) return; // nothing of the user yet: nothing to keep
      var merged = remote ? merge(mine(), remote) : Sync.localDoc();
      apply(merged);
      if (remote && same(remote, merged)) return;
      return Cloud.vaultPut(id, r ? r.rev : 0, FA.Crypto.toBase64(seal(merged, pass))).then(function () {
        FA.Log.i('sync', 'cloud updated');
      }, function (e) {
        if (e && e.code === 409 && (tries || 0) < 3) return syncCloud(pass, (tries || 0) + 1);
        throw e;
      });
    });
  }
  function why(e) {
    var w = e && e.message ? e.message : String(e);
    if (/pass phrase|unknown format/.test(w)) w = 'wrong sync code (or not an FA IPTV file)';
    return w;
  }

  /** Cloud every time; GitHub when asked, otherwise at most every 10 minutes (each change is a commit). */
  Sync.now = function (manual) {
    if (queue) return queue;
    if (!Sync.enabled()) return Promise.resolve(false);
    var cloud = Sync.cloudOn();
    var ghDue = Sync.configured() && (manual || U.now() - lastGitHub >= 10 * 60000);
    if (!cloud && !ghDue) return Promise.resolve(false);
    if (ghDue) lastGitHub = U.now();
    pending = false;
    Sync.running = true;
    Sync.emit('change');
    var pass = Store.s.syncPass, ok = false, errs = [];
    queue = new Promise(function (resolve) { setTimeout(resolve, 30); }) // let the UI draw "…" first: the key takes seconds once
      .then(function () {
        if (!cloud) return;
        return syncCloud(pass).then(function () { ok = true; }, function (e) { FA.Log.w('sync', 'cloud: ' + why(e)); errs.push('☁ ' + why(e)); });
      })
      .then(function () {
        if (!ghDue) return;
        return syncGitHub(pass).then(function () { ok = true; }, function (e) { FA.Log.w('sync', 'github: ' + why(e)); errs.push('GitHub: ' + why(e)); });
      })
      .then(function () {
        if (ok) { Sync.lastSync = U.now(); LSset('fa.sync.last', Sync.lastSync); }
        Sync.status = errs.join(' · ');
        return ok && !errs.length;
      }, function (e) { Sync.status = why(e); return false; })
      .then(function (r) { queue = null; Sync.running = false; Sync.emit('change'); return r; });
    return queue;
  };

  /** After a change: cloud after a short pause, GitHub once its 10-minute pause is over. */
  var changedAt = 0;
  Sync.schedule = function () { if (!applying && Sync.enabled()) { pending = true; changedAt = U.now(); } };

  Sync.start = function () {
    if (started) return;
    started = true;
    setTimeout(function () { Sync.now(false); }, 3000);
    setInterval(function () {
      if (!pending || U.now() - changedAt < 10000) return;
      if (Sync.cloudOn() || U.now() - lastGitHub >= 10 * 60000) Sync.now(false);
    }, 5000);
    // other devices' changes: every 3 minutes, and right away when the TV app comes back to the front
    setInterval(function () { Sync.now(false); }, 3 * 60000);
    if (g.document) g.document.addEventListener('visibilitychange', function () { if (!g.document.hidden) setTimeout(function () { Sync.now(false); }, 1500); });
  };

  /**
   * This device takes a sync code (typed, from the phone, or sent by another device): the data of both is merged,
   * nothing is lost. Resolves an error text or null.
   */
  Sync.link = function (code) {
    var c = FA.Cloud.normCode(code);
    if (c.length < 8) return Promise.resolve(t0('link_bad_code'));
    Store.update({ syncPass: c, syncCloud: true });
    return Sync.now(true).then(function (ok) { Sync.start(); return ok ? null : (Sync.status || '?'); });
  };
  function t0(k) { return FA.t ? FA.t(k) : k; }

  /** The old device: send our sync code to the new device that shows this link code. Resolves an error text or null. */
  /**
   * "Add to My devices": a short temporary code (8 characters, 15 minutes, read once) under which this TV leaves
   * its sync code for the online page /m (Android Sync.offerManage). Resolves the code or null.
   */
  Sync.offerManage = function () {
    if (!Sync.enabled() || !FA.Cloud.available()) return Promise.resolve(null);
    var flush = Sync.cloudOn() ? Sync.now(true) : Promise.resolve(true);
    function attempt(n) {
      var code = FA.Cloud.newLinkCode(), ids = FA.Cloud.linkIds(code);
      var msg = { t: 'manage', code: Store.s.syncPass, dev: FA.Cloud.publicId(), name: 'Samsung TV' };
      return FA.Cloud.relayPut(ids.id, FA.Cloud.seal(msg, ids.key)).then(function () { return code; }, function (e) {
        if (e && e.code === 409 && n < 3) return attempt(n + 1);
        FA.Log.w('sync', 'offer: ' + why(e));
        return null;
      });
    }
    return flush.then(function () { return attempt(1); });
  };

  /** A new random sync code (upgrade from an own pass phrase, or after the code got known); resolves an error text or null. */
  Sync.newCode = function () {
    var old = str(Store.s.syncPass);
    // upgrade from an own pass phrase: every device on that phrase moves to the same new code.
    // Not on "change code": that is used after the code got known, so the old vault must not tell the new one.
    var upgrade = !!old && !FA.Cloud.isSyncCode(old) && FA.Cloud.available();
    function done(ok) { Sync.start(); return ok ? null : (Sync.status || '?'); }
    function change() {
      var code = FA.Cloud.newCode();
      var mark = upgrade ? markMoved(old, code) : Promise.resolve();
      return mark.then(function () {
        prevPass = old;
        Store.update({ syncPass: code, syncCloud: true });
        return idle().then(function () { return Sync.now(true); }).then(done);
      }, function (e) { FA.Log.w('sync', 'upgrade mark: ' + why(e)); return '☁ ' + why(e); });
    }
    if (!upgrade) return change();
    Store.update({ syncCloud: true });
    return idle().then(function () { return Sync.now(true); }).then(function () {   // takes over a code another device already chose
      return FA.Cloud.isSyncCode(Store.s.syncPass) ? done(true) : change();
    });
  };
  function idle() { return queue ? queue.then(function () {}, function () {}) : Promise.resolve(); }

  Sync.sendLink = function (linkCode) {
    var c = FA.Cloud.normLink(linkCode);
    if (!c || !Sync.enabled()) return Promise.resolve(t0('link_bad_code'));
    var ids = FA.Cloud.linkIds(c);
    var flush = Sync.cloudOn() ? Sync.now(true) : Promise.resolve(true); // the newest state is in the cloud before the new device reads it
    return flush.then(function () { return FA.Cloud.relayPut(ids.id, FA.Cloud.seal({ t: 'sync', code: Store.s.syncPass }, ids.key)); })
      .then(function () { return null; }, function (e) { return e && e.code === 409 ? t0('link_bad_code') : (e && e.message) || '?'; });
  };

  /** New TV / reinstalled: repository, token and pass phrase (from the restore key or typed in). */
  Sync.restore = function (repo, token, pass) {
    Store.update({ ghRepo: repoName(repo), ghToken: str(token).replace(/\s/g, ''), syncPass: U.trim(str(pass)) });
    if (!Sync.enabled()) return Promise.resolve('pass phrase: min. 8');
    return Sync.now(true).then(function (ok) { Sync.start(); return ok ? null : (Sync.status || '?'); });
  };
  Sync.restoreKey = function () { return restoreKey(repoName(Store.s.ghRepo), str(Store.s.ghToken), str(Store.s.syncPass)); };

  /** Saved states of the last weeks, newest first, at most one per day (the last of that day). */
  Sync.backups = function () {
    var cloud = Sync.cloudOn() ? FA.Cloud.days(FA.Cloud.vaultId(Store.s.syncPass)).then(function (a) {
      return a.map(function (d) { return { day: d.day, at: d.at, cloud: true }; });
    }) : Promise.resolve([]);
    if (!Sync.configured()) return cloud;
    // both: the cloud's daily states and the GitHub history (one failing does not hide the other)
    var fail = null;
    function soft(p) { return p.then(null, function (e) { fail = e; return []; }); }
    return Promise.all([soft(cloud), soft(githubBackups())]).then(function (r) {
      if (!r[0].length && !r[1].length && fail) throw fail;
      return r[0].concat(r[1]).sort(function (a, b) { return b.at - a.at; });
    });
  };
  function githubBackups() {
    return gh('GET', '/commits?path=' + GH_PATH + '&per_page=100').then(function (arr) {
      var seen = {};
      return (arr || []).map(function (o) {
        var d = o.commit && o.commit.committer && o.commit.committer.date;
        var at = d ? Date.parse(d) : NaN;
        return isFinite(at) ? { sha: o.sha, at: at } : null;
      }).filter(Boolean).sort(function (a, b) { return b.at - a.at; }).filter(function (b) {
        var day = new Date(b.at).toDateString();
        if (seen[day]) return false;
        seen[day] = 1; return true;
      });
    }, function (e) {
      var c = codeOf(e);
      if (c === 404 || c === 403) return diagnose().then(function (why) { throw new Error(why); });
      throw new Error(c ? 'HTTP ' + c : 'no connection');
    });
  }

  /** Back to a saved state: stamped as newest so the other devices take it over too. Returns an error text or null. */
  Sync.restoreBackup = function (b) {
    var load = b.cloud
      ? FA.Cloud.day(FA.Cloud.vaultId(Store.s.syncPass), b.day).then(function (o) { return o.data; })
      : gh('GET', '/contents/' + GH_PATH + '?ref=' + b.sha).then(function (o) { return o.content || ''; });
    return load.then(function (b64) {
      var old = open(FA.Crypto.fromBase64(b64), Store.s.syncPass);
      var now = U.now(), cur = Sync.localDoc(), tomb = U.extend({}, cur.tomb);
      function has(list, id) { return (list || []).some(function (x) { return x.id === id; }); }
      cur.accounts.forEach(function (a) { if (!has(old.accounts, a.id)) tomb['acc:' + a.id] = now; });
      cur.profiles.forEach(function (p) { if (!has(old.profiles, p.id)) tomb['prof:' + p.id] = now; });
      var oldLists = [];
      Object.keys(old.pdata || {}).forEach(function (id) { oldLists = oldLists.concat(old.pdata[id].favLists || []); });
      Object.keys(cur.pdata).forEach(function (id) { cur.pdata[id].favLists.forEach(function (l) { if (!has(oldLists, l.id)) tomb['fav:' + l.id] = now; }); });
      var pd = {};
      Object.keys(old.pdata || {}).forEach(function (id) {
        var p = old.pdata[id];
        pd[id] = U.extend({}, p, { updated: now, favLists: (p.favLists || []).map(function (l) { return U.extend({}, l, { updated: now }); }) });
      });
      var doc = exportDoc({
        accounts: (old.accounts || []).map(function (a) { return U.extend({}, a, { updated: now }); }),
        profiles: (old.profiles || []).map(function (p) { return U.extend({}, p, { updated: now }); }),
        pdata: pd, tomb: tomb, at: now, settings: old.settings, settingsAt: old.settings ? now : 0
      });
      apply(doc);
      FA.Log.i('sync', 'restored the state of ' + new Date(b.at).toISOString());
      return Sync.now(true).then(function () { return null; });
    }).then(null, function (e) { return e && e.message ? e.message : String(e); });
  };

  /** The ☁ next to a setting: is it the same on all devices? */
  Sync.isSynced = function (key) { return !!SHARED[key] && (Store.s.syncOff || []).indexOf(key) < 0; };
  /** Tapped: off = this TV keeps its own value; on again = this TV's value goes to the other devices. */
  Sync.setSynced = function (key, on) {
    var keys = key === 'pinHash' ? ['pinHash', 'pinLen'] : [key];   // the PIN and its length go together
    var off = (Store.s.syncOff || []).filter(function (k) { return keys.indexOf(k) < 0; });
    if (!on) off = off.concat(keys);
    Store.update({ syncOff: off });
    if (on) { Store.data.settingsAt = U.now(); Store.flush(); Sync.schedule(); }
  };

  Sync.init = function () {
    Store = FA.Store;
    // every installation gets its own sync code right away: the cloud copy then exists from the first server on
    if (!str(Store.s.syncPass) && FA.Cloud && FA.Cloud.available()) Store.update({ syncPass: FA.Cloud.newCode() });
    Sync.lastSync = LSget('fa.sync.last');
    if (FA.Telemetry && FA.Telemetry.model) FA.Telemetry.model(function (m) { Sync.model = m && m.model; });
    Store.on('data', function () { Sync.schedule(); });
    Store.on('settings', function (keys) {
      if (applying) return;
      var off = Store.s.syncOff || [];
      if (keys.some(function (k) { return k in SHARED && off.indexOf(k) < 0; })) { Store.data.settingsAt = U.now(); Store.flush(); Sync.schedule(); }
    });
  };

  FA.Sync = Sync;
})(typeof window !== 'undefined' ? window : global);
