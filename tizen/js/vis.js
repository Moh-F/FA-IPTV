/*
 * What the current profile sees: hidden items removed, own names and order applied, kids profile limited
 * to the parents' whitelist, locked (adult) categories kept out of "All". Port of ui/Visibility.kt
 * (same keys, so lists and locks are shared with the Android app).
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var Store = FA.Store;

  function lockedCats(lib, acc, kind) {
    var out = {};
    if (Store.unlocked) return out;
    var cats = kind === 'live' ? lib.raw.liveCats : kind === 'movie' ? lib.raw.movieCats : lib.raw.seriesCats;
    cats.forEach(function (c) { if (Store.isLocked(acc, kind, c.id, c.name)) out[c.id] = 1; });
    return out;
  }
  function set(list) { var m = {}; list.forEach(function (k) { m[k] = 1; }); return m; }

  function Vis(lib, acc) {
    this.lib = lib;
    this.acc = acc;
    this.kids = Store.isKids();
    var c = Store.custom(acc);
    this.renamed = c.renamed;
    this.hidden = set(c.hidden);
    this.allow = this.kids ? set(Store.allowed(acc)) : {};
    this.lockedLive = this.kids ? {} : lockedCats(lib, acc, 'live');
    this.lockedMovie = this.kids ? {} : lockedCats(lib, acc, 'movie');
    this.lockedSeries = this.kids ? {} : lockedCats(lib, acc, 'series');
    var self = this, hid = this.hidden, al = this.allow, kids = this.kids;
    this.liveCats = Store.ordered(acc, 'cats:live', lib.raw.liveCats.filter(function (c) {
      return !hid['livecat:' + c.id] && (!kids || al['live:cat:' + c.id] || (lib.liveByCat[c.id] || []).some(function (x) { return al['live:ch:' + x.id]; }));
    }), function (c) { return c.id; });
    this.movieCats = Store.ordered(acc, 'cats:movie', lib.raw.movieCats.filter(function (c) {
      return !hid['moviecat:' + c.id] && (!kids || al['movie:cat:' + c.id]);
    }), function (c) { return c.id; });
    this.seriesCats = Store.ordered(acc, 'cats:series', lib.raw.seriesCats.filter(function (c) {
      return !hid['seriescat:' + c.id] && (!kids || al['series:cat:' + c.id]);
    }), function (c) { return c.id; });
    this._allLive = null; this._allMovies = null; this._allSeries = null;
    this.liveOk = function (ch) {
      return !hid['live:' + ch.id] && !hid['livecat:' + ch.categoryId] && (!kids || al['live:cat:' + ch.categoryId] || al['live:ch:' + ch.id]);
    };
    this.movieOk = function (m) { return !hid['movie:' + m.id] && !hid['moviecat:' + m.categoryId] && (!kids || al['movie:cat:' + m.categoryId]); };
    this.seriesOk = function (s) { return !hid['series:' + s.id] && !hid['seriescat:' + s.categoryId] && (!kids || al['series:cat:' + s.categoryId]); };
    void self;
  }
  Vis.prototype.name = function (key, def) { var n = this.renamed[key]; return n && String(n).replace(/\s/g, '') ? n : def; };
  Vis.prototype.liveName = function (ch) { return this.name('live:' + ch.id, ch.name); };
  Vis.prototype.catName = function (kind, c) { return this.name(kind + 'cat:' + c.id, c.name); };
  Vis.prototype.liveIn = function (catId) {
    return Store.ordered(this.acc, 'live:' + catId, (this.lib.liveByCat[catId] || []).filter(this.liveOk), function (c) { return c.id; });
  };
  Vis.prototype.allLive = function () {
    var lk = this.lockedLive;
    if (!this._allLive) this._allLive = this.lib.raw.live.filter(function (c) { return !lk[c.categoryId]; }).filter(this.liveOk);
    return this._allLive;
  };
  Vis.prototype.allMovies = function () {
    var lk = this.lockedMovie;
    if (!this._allMovies) this._allMovies = this.lib.raw.movies.filter(function (c) { return !lk[c.categoryId]; }).filter(this.movieOk);
    return this._allMovies;
  };
  Vis.prototype.allSeries = function () {
    var lk = this.lockedSeries;
    if (!this._allSeries) this._allSeries = this.lib.raw.series.filter(function (c) { return !lk[c.categoryId]; }).filter(this.seriesOk);
    return this._allSeries;
  };

  /** Cached per library + profile data version. */
  var cache = null;
  Vis.get = function () {
    var lib = FA.Repo.lib, a = Store.active();
    if (!lib || !a) return null;
    var stamp = Store.profileId + '|' + Store.pd().updated + '|' + Store.unlocked + '|' + Store.s.autoLockAdult;
    if (cache && cache.lib === lib && cache.stamp === stamp && cache.vis.acc === a.id) return cache.vis;
    cache = { lib: lib, stamp: stamp, vis: new Vis(lib, a.id) };
    return cache.vis;
  };

  FA.Vis = Vis;
})(typeof window !== 'undefined' ? window : global);
