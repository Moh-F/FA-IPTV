/*
 * Persistent state. Same data model as the Android app (accounts, profiles, per-profile favourites lists,
 * order/names/hidden, history, resume points, locks, kids whitelist) so a later sync can share it 1:1.
 * Small data in localStorage, the big channel/film lists in IndexedDB.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U;

  // ---------------------------------------------------------------- SHA-256 (PIN hashes, identical to Android)
  function sha256(str) {
    var bytes = utf8(str);
    var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var l = bytes.length;
    var withOne = l + 1;
    var total = Math.ceil((withOne + 8) / 64) * 64;
    var m = new Array(total);
    for (var i = 0; i < total; i++) m[i] = 0;
    for (i = 0; i < l; i++) m[i] = bytes[i];
    m[l] = 0x80;
    var bits = l * 8;
    m[total - 4] = (bits >>> 24) & 255; m[total - 3] = (bits >>> 16) & 255; m[total - 2] = (bits >>> 8) & 255; m[total - 1] = bits & 255;
    var w = new Array(64);
    for (var off = 0; off < total; off += 64) {
      for (i = 0; i < 16; i++) w[i] = (m[off + i * 4] << 24) | (m[off + i * 4 + 1] << 16) | (m[off + i * 4 + 2] << 8) | m[off + i * 4 + 3];
      for (i = 16; i < 64; i++) {
        var x = w[i - 15], y = w[i - 2];
        var s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        var s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], gg = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ (~e & gg);
        var t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        h = gg; gg = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + gg) | 0; H[7] = (H[7] + h) | 0;
    }
    var hex = '';
    for (i = 0; i < 8; i++) hex += ('00000000' + (H[i] >>> 0).toString(16)).slice(-8);
    return hex;
  }

  function utf8(s) {
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) { c = 0x10000 + ((c - 0xd800) << 10) + (s.charCodeAt(++i) - 0xdc00); }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }

  // ---------------------------------------------------------------- defaults
  var DEFAULTS = {
    lang: '',                 // '' = TV language
    theme: 'dark',            // dark | light
    palette: 'navy',          // navy | gold | contrast | gray | ocean | green | purple
    textSize: 'm',            // m | l | xl
    showRibbon: true,
    showTips: true,
    livePreview: true,
    previewSound: true,
    liveFormat: 'ts',         // ts | m3u8
    buffer: 'normal',         // small | normal | large
    aspect: 'fit',            // fit | fill | zoom
    autoNext: true,
    nextCountdown: 10,
    introSkip: true,
    userAgent: '',
    pinHash: '',
    pinLen: 0,   // digits of that PIN (0 = not known yet, learnt at the next right entry): the PIN pad shows that many boxes
    autoLockAdult: true,
    srvLock: false,
    // app lock of this TV (js/applock.js; never synced): 'off' | 'pin', minutes in the background before it comes back
    appLock: 'off',
    appLockAfter: 0,
    appLockFails: 0,
    appLockUntil: 0,
    refreshHours: 12,
    epgShiftMin: 0,
    activeAccount: '',
    infoSeconds: 5,
    infoOpacity: 75,
    overlayOpacity: 70,
    showClock: true,
    clock24: true,
    zapDelayMs: 250,
    lastProfile: '',
    askProfile: true,
    langFilter: {},
    langKeepUnknown: true,
    subWarnDays: 7,
    stats: true,
    statsId: '',
    deviceId: '',   // this installation (8 hex characters, never synced): Cloud.deviceLabel shows it as FA-XXXX-XXXX
    seenMessage: '',
    licWarnDay: '',
    reconnect: true,
    // screen saver (0 = off), weather, prayer times, mosque page on mawaqit.net
    saverMin: 10,
    saverWeather: true,
    saverPrayer: true,
    mawaqitUrl: '',
    // place for the sun theme and the screen saver: chosen city / coordinates (999 = automatic), its name,
    // and the automatic place from the internet address ({ lat, lon, city, at }, this TV only, never synced)
    sunLat: 999,
    sunLon: 999,
    sunCity: '',
    sunIp: null,
    remindMin: 5,
    smartRow: true,
    // subtitles: size (sp like Android), distance from the bottom (%), background, languages, OpenSubtitles
    subSize: 24,
    subBottom: 8,
    subBg: true,
    subLangs: 'ar,de',
    osApiKey: '',
    osUser: '',
    osPass: '',
    // channels that do not answer: mark (struck through, skipped while zapping) | alt (other version) | off
    brokenMode: 'mark',
    altSource: true,
    // info bar in the player (Android: infoTop false = at the bottom; the TV keeps it at the top by default)
    infoSize: 'm',
    infoTop: true,
    infoTech: true,
    showDate: true,
    clockSeconds: false,
    dateFormat: 'short',
    showSpeeds: true,
    vodMiniBar: true,
    // look: font thickness and width (like Android)
    fontWeight: 'normal',     // light | normal | medium | bold
    fontWidth: 'normal',      // condensed | normal | wide
    // background refresh indicator
    refreshBadge: true,
    badgePos: 'br',           // tl | tr | bl | br
    badgeSize: 'm',           // s | m | l
    badgeColor: 'accent',     // accent | white | amber | green
    badgeOpacity: 85,
    // silent update of the app code in the background (js/ota.js)
    silentUpdate: true,
    // sync with the Android app through a private GitHub repository (this TV only, never shared)
    syncPass: '',
    syncCloud: true,
    /** shared settings this TV keeps for itself (the ☁ next to a setting, tapped off) */
    syncOff: [],
    ghRepo: '',
    ghToken: '',
  };

  function emptyUserData() { return { accounts: [], profiles: [], pdata: {}, tomb: {}, settingsAt: 0, syncSettings: '', reminders: [] }; }
  function emptyPd() { return { favLists: [], recentLive: {}, resume: {}, locked: {}, custom: {}, allowed: {}, updated: 0 }; }

  var LS = g.localStorage;
  function load(key, def) {
    try { var v = LS && LS.getItem(key); return v ? JSON.parse(v) : def; } catch (e) { return def; }
  }
  function save(key, val) {
    try { LS && LS.setItem(key, JSON.stringify(val)); return true; } catch (e) { FA.Log && FA.Log.e('store', 'save ' + key, e); return false; }
  }

  var Store = new U.Emitter();
  Store.sha256 = sha256;
  Store.DEFAULTS = DEFAULTS;
  Store.s = U.extend({}, DEFAULTS, load('fa.settings', {}));
  Store.data = U.extend(emptyUserData(), load('fa.data', {}));
  Store.profileId = '';
  /** PIN entered once per session unlocks locked groups until the app is closed or "lock again". */
  Store.unlocked = false;

  var saveT = null;
  function persistSoon() {
    clearTimeout(saveT);
    saveT = setTimeout(Store.flush, 400);
  }
  Store.flush = function () {
    clearTimeout(saveT);
    save('fa.settings', Store.s);
    save('fa.data', Store.data);
  };

  Store.update = function (patch) {
    var changed = [];
    for (var k in patch) if (JSON.stringify(Store.s[k]) !== JSON.stringify(patch[k])) { Store.s[k] = patch[k]; changed.push(k); }
    if (changed.length) { persistSoon(); Store.emit('settings', changed); }
  };

  Store.edit = function (fn) {
    fn(Store.data);
    persistSoon();
    Store.emit('data');
  };

  // ---------------------------------------------------------------- profiles
  Store.init = function () {
    if (!Store.data.profiles.length) {
      Store.data.profiles.push({ id: U.uuid(), name: '', color: 0, kids: false, pinHash: '', updated: U.now() });
    }
    var last = Store.s.lastProfile;
    var p = Store.data.profiles.filter(function (x) { return x.id === last; })[0] || Store.data.profiles[0];
    Store.profileId = p.id;
    // 1.3.2: quicker zapping (old default 400 ms → 250 ms), once, so a value chosen later is kept
    try {
      if (!g.localStorage.getItem('fa.mig.zap250')) {
        if (Store.s.zapDelayMs === 400) Store.update({ zapDelayMs: 250 });
        g.localStorage.setItem('fa.mig.zap250', '1');
      }
    } catch (e) { /* no storage */ }
    persistSoon();
  };

  Store.profiles = function () { return Store.data.profiles; };
  Store.profile = function () {
    var id = Store.profileId;
    return Store.data.profiles.filter(function (p) { return p.id === id; })[0] || Store.data.profiles[0];
  };
  Store.isKids = function () { return !!Store.profile().kids; };
  Store.pd = function () {
    var id = Store.profileId;
    if (!Store.data.pdata[id]) Store.data.pdata[id] = emptyPd();
    var p = Store.data.pdata[id];
    var d = emptyPd();
    for (var k in d) if (p[k] == null) p[k] = d[k];
    return p;
  };
  Store.editPd = function (fn) {
    Store.edit(function () { var p = Store.pd(); fn(p); p.updated = U.now(); });
  };
  Store.selectProfile = function (id) {
    Store.profileId = id;
    Store.unlocked = false;
    Store.update({ lastProfile: id });
    Store.emit('profile');
  };
  Store.saveProfile = function (p) {
    Store.edit(function (d) {
      p.updated = U.now();
      var i = -1;
      for (var j = 0; j < d.profiles.length; j++) if (d.profiles[j].id === p.id) i = j;
      if (i >= 0) d.profiles[i] = p; else d.profiles.push(p);
      delete d.tomb['prof:' + p.id];
    });
  };
  Store.deleteProfile = function (id) {
    if (Store.data.profiles.length <= 1) return;
    Store.edit(function (d) {
      d.profiles = d.profiles.filter(function (p) { return p.id !== id; });
      delete d.pdata[id];
      d.tomb['prof:' + id] = U.now();
    });
    if (Store.profileId === id) Store.selectProfile(Store.data.profiles[0].id);
  };
  Store.profileColors = ['#2DD4BF', '#38BDF8', '#F472B6', '#F59E0B', '#A78BFA', '#34D399', '#F87171', '#60A5FA'];

  // ---------------------------------------------------------------- accounts
  /** Servers this profile sees: its own and the shared ones. */
  Store.accounts = function () {
    var pid = Store.profileId;
    return Store.data.accounts.filter(function (a) { return !a.owner || a.owner === pid; });
  };
  Store.active = function () {
    var l = Store.accounts();
    return l.filter(function (a) { return a.id === Store.s.activeAccount; })[0] || l[0] || null;
  };
  Store.saveAccount = function (a) {
    a.updated = U.now();
    Store.edit(function (d) {
      var i = -1;
      for (var j = 0; j < d.accounts.length; j++) if (d.accounts[j].id === a.id) i = j;
      if (i >= 0) d.accounts[i] = a; else d.accounts.push(a);
      delete d.tomb['acc:' + a.id];
    });
    if (!Store.s.activeAccount || Store.accounts().length === 1) Store.update({ activeAccount: a.id });
  };
  Store.deleteAccount = function (id) {
    Store.edit(function (d) {
      d.accounts = d.accounts.filter(function (a) { return a.id !== id; });
      for (var pid in d.pdata) {
        var p = d.pdata[pid];
        p.favLists = (p.favLists || []).filter(function (l) { return l.accountId !== id; });
        if (p.recentLive) delete p.recentLive[id];
        if (p.locked) delete p.locked[id];
        if (p.custom) delete p.custom[id];
        if (p.allowed) delete p.allowed[id];
        var r = p.resume || {};
        for (var k in r) if (r[k].accountId === id) delete r[k];
        p.updated = U.now();
      }
      d.tomb['acc:' + id] = U.now();
    });
    if (Store.s.activeAccount === id) { var f = Store.accounts()[0]; Store.update({ activeAccount: f ? f.id : '' }); }
    if (FA.Cache) FA.Cache.del(id);
  };

  // ---------------------------------------------------------------- favourites lists
  Store.favLists = function (acc) { return Store.pd().favLists.filter(function (l) { return l.accountId === acc; }); };
  Store.favKeys = function (acc) {
    var out = [], seen = {};
    Store.favLists(acc).forEach(function (l) { l.items.forEach(function (k) { if (!seen[k]) { seen[k] = 1; out.push(k); } }); });
    return out;
  };
  Store.isFav = function (acc, key) { return Store.favLists(acc).some(function (l) { return l.items.indexOf(key) >= 0; }); };
  Store.toggleFav = function (acc, key) {
    var lists = Store.favLists(acc);
    if (Store.isFav(acc, key)) {
      Store.editPd(function (p) {
        p.favLists.forEach(function (l) {
          if (l.accountId === acc && l.items.indexOf(key) >= 0) { l.items = l.items.filter(function (k) { return k !== key; }); l.updated = U.now(); }
        });
      });
      return false;
    }
    if (!lists.length) Store.newFavList(acc, '', [key]); else Store.addToList(lists[0].id, key);
    return true;
  };
  Store.newFavList = function (acc, name, items) {
    var id = U.uuid();
    Store.editPd(function (p) { p.favLists.push({ id: id, name: name || '', accountId: acc, items: items || [], updated: U.now() }); });
    return id;
  };
  function editList(id, fn) {
    Store.editPd(function (p) { p.favLists.forEach(function (l) { if (l.id === id) { fn(l); l.updated = U.now(); } }); });
  }
  Store.renameList = function (id, name) { editList(id, function (l) { l.name = name; }); };
  Store.addToList = function (id, key) { editList(id, function (l) { if (l.items.indexOf(key) < 0) l.items.push(key); }); };
  Store.removeFromList = function (id, key) { editList(id, function (l) { l.items = l.items.filter(function (k) { return k !== key; }); }); };
  Store.moveInList = function (id, key, delta) { editList(id, function (l) { l.items = Store.moved(l.items, key, delta); }); };
  Store.deleteList = function (id) {
    Store.edit(function (d) {
      var p = Store.pd();
      p.favLists = p.favLists.filter(function (l) { return l.id !== id; });
      p.updated = U.now();
      d.tomb['fav:' + id] = U.now();
    });
  };
  Store.moved = function (list, item, delta) {
    var i = list.indexOf(item);
    if (i < 0) return list;
    var j = U.clamp(i + delta, 0, list.length - 1);
    if (i === j) return list;
    var m = list.slice();
    m.splice(i, 1);
    m.splice(j, 0, item);
    return m;
  };

  // ---------------------------------------------------------------- hide / rename / order
  Store.custom = function (acc) {
    var c = Store.pd().custom[acc] || {};
    return { hidden: c.hidden || [], renamed: c.renamed || {}, order: c.order || {} };
  };
  function editCustom(acc, fn) {
    Store.editPd(function (p) { var c = Store.custom(acc); fn(c); p.custom[acc] = c; });
  }
  Store.isHidden = function (acc, key) { return Store.custom(acc).hidden.indexOf(key) >= 0; };
  Store.toggleHidden = function (acc, key) {
    editCustom(acc, function (c) {
      var i = c.hidden.indexOf(key);
      if (i >= 0) c.hidden.splice(i, 1); else c.hidden.push(key);
    });
  };
  Store.unhideAll = function (acc) { editCustom(acc, function (c) { c.hidden = []; }); };
  Store.nameOf = function (acc, key, def) { var n = Store.custom(acc).renamed[key]; return n && U.trim(n) ? n : def; };
  Store.rename = function (acc, key, name) {
    editCustom(acc, function (c) { if (!U.trim(name)) delete c.renamed[key]; else c.renamed[key] = U.trim(name); });
  };
  /** Applies the user's order for scope (unknown items keep their place after the ordered ones). */
  Store.ordered = function (acc, scope, items, key) {
    var order = Store.custom(acc).order[scope];
    if (!order || !order.length) return items;
    var pos = {};
    order.forEach(function (k, i) { pos[k] = i; });
    var idx = items.map(function (it, i) { return { it: it, i: i, p: pos[key(it)] }; });
    idx.sort(function (a, b) {
      var pa = a.p == null ? 1e9 : a.p, pb = b.p == null ? 1e9 : b.p;
      return pa - pb || a.i - b.i;
    });
    return idx.map(function (x) { return x.it; });
  };
  Store.move = function (acc, scope, current, k, delta) {
    editCustom(acc, function (c) { c.order[scope] = Store.moved(current, k, delta); });
  };
  Store.resetOrder = function (acc, scope) { editCustom(acc, function (c) { delete c.order[scope]; }); };

  // ---------------------------------------------------------------- kids whitelist
  Store.allowed = function (acc) { return Store.pd().allowed[acc] || []; };
  Store.allowedOf = function (profile, acc) { var p = Store.data.pdata[profile]; return (p && p.allowed && p.allowed[acc]) || []; };
  Store.toggleAllowed = function (profile, acc, key) {
    Store.edit(function (d) {
      var p = d.pdata[profile] || (d.pdata[profile] = emptyPd());
      p.allowed = p.allowed || {};
      var cur = p.allowed[acc] || [];
      var i = cur.indexOf(key);
      if (i >= 0) cur.splice(i, 1); else cur.push(key);
      p.allowed[acc] = cur;
      p.updated = U.now();
    });
  };

  // ---------------------------------------------------------------- history / resume
  Store.pushRecent = function (acc, liveId) {
    Store.editPd(function (p) {
      var cur = (p.recentLive[acc] || []).filter(function (x) { return x !== liveId; });
      cur.unshift(liveId);
      p.recentLive[acc] = cur.slice(0, 30);
    });
  };
  Store.recent = function (acc) { return Store.pd().recentLive[acc] || []; };
  Store.resume = function (key) { return Store.pd().resume[key] || null; };
  Store.saveResume = function (r) {
    r.updated = U.now();
    Store.editPd(function (p) {
      p.resume[r.key] = r;
      var keys = Object.keys(p.resume);
      if (keys.length > 300) {
        keys.sort(function (a, b) { return p.resume[b].updated - p.resume[a].updated; });
        keys.slice(300).forEach(function (k) { delete p.resume[k]; });
      }
    });
  };
  Store.clearResume = function (key) { Store.editPd(function (p) { delete p.resume[key]; }); };
  Store.isFinished = function (r) { return r && r.durMs > 0 && r.posMs > r.durMs * 0.95; };
  Store.clearHistory = function () { Store.editPd(function (p) { p.recentLive = {}; p.resume = {}; }); };

  // ---------------------------------------------------------------- parental lock
  Store.hash = function (pin) { return sha256('fa-iptv:' + pin); };
  Store.hasPin = function () { return !!Store.s.pinHash; };
  /** Servers protected with the PIN (Android Prefs.serversLocked): adding, editing and deleting ask for it. */
  Store.serversLocked = function () { return !!Store.s.srvLock && Store.hasPin(); };
  Store.checkPin = function (pin) {
    var ok = Store.hash(pin) === Store.s.pinHash;
    if (ok && Store.s.pinLen !== pin.length) Store.update({ pinLen: pin.length });   // PIN from before Tizen 1.15.0, or set on the page /m
    return ok;
  };
  Store.setPin = function (pin) { Store.update({ pinHash: pin ? Store.hash(pin) : '', pinLen: pin ? pin.length : 0 }); };
  Store.isLockedManually = function (acc, key) { var l = Store.pd().locked[acc]; return !!l && l.indexOf(key) >= 0; };
  Store.toggleLock = function (acc, key) {
    Store.editPd(function (p) {
      var cur = p.locked[acc] || [];
      var i = cur.indexOf(key);
      if (i >= 0) cur.splice(i, 1); else cur.push(key);
      p.locked[acc] = cur;
    });
  };
  var ADULT = ['xxx', 'adult', '18+', '+18', 'porn', 'للكبار', 'erwachsene', 'for adults', 'sex'];
  Store.looksAdult = function (name) {
    var n = String(name || '').toLowerCase();
    return ADULT.some(function (w) { return n.indexOf(w) >= 0; });
  };
  /** kind: live | movie | series */
  Store.isLocked = function (acc, kind, catId, catName) {
    return Store.isLockedManually(acc, kind + ':' + catId) || (Store.s.autoLockAdult && Store.looksAdult(catName));
  };

  // ---------------------------------------------------------------- big cache (IndexedDB)
  var DB_NAME = 'fa-iptv', DB_STORE = 'lib';
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve, reject) {
      if (!g.indexedDB) { reject(new Error('no indexedDB')); return; }
      var r = g.indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(DB_STORE); };
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error || new Error('idb open')); };
    });
    dbp.then(null, function () { dbp = null; });
    return dbp;
  }
  var memCache = {};
  FA.Cache = {
    get: function (key) {
      return db().then(function (d) {
        return new Promise(function (resolve, reject) {
          var r = d.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).get(key);
          r.onsuccess = function () { resolve(r.result || null); };
          r.onerror = function () { reject(r.error); };
        });
      }).then(null, function () { return memCache[key] || null; });
    },
    put: function (key, val) {
      memCache = {}; // keep only the newest list in RAM when IndexedDB is missing
      return db().then(function (d) {
        return new Promise(function (resolve, reject) {
          var tx = d.transaction(DB_STORE, 'readwrite');
          tx.objectStore(DB_STORE).put(val, key);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { reject(tx.error); };
        });
      }).then(null, function (e) { memCache[key] = val; FA.Log.w('cache', 'idb put failed', e && e.message); return false; });
    },
    del: function (key) {
      delete memCache[key];
      return db().then(function (d) {
        return new Promise(function (resolve) {
          var tx = d.transaction(DB_STORE, 'readwrite');
          tx.objectStore(DB_STORE).delete(key);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        });
      }).then(null, function () { return false; });
    },
    clear: function () {
      memCache = {};
      return db().then(function (d) {
        return new Promise(function (resolve) {
          var tx = d.transaction(DB_STORE, 'readwrite');
          tx.objectStore(DB_STORE).clear();
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        });
      }).then(null, function () { return false; });
    }
  };

  FA.Store = Store;
})(typeof window !== 'undefined' ? window : global);
