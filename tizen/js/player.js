/*
 * Playback engine: Samsung AVPlay (hardware decoder: HLS, MPEG-TS, MP4, MKV, H.264/H.265, AC3/E-AC3…)
 * with an HTML5 <video> fallback for testing in a desktop browser. One instance: the live preview turns into
 * the full-screen player without restarting the stream.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U;

  var av = null;          // webapis.avplay or null
  var video = null;       // HTML5 fallback
  var P = new U.Emitter();
  P.req = null;
  P.state = 'idle';       // idle | loading | buffering | playing | paused | ended | error
  P.rect = null;          // design px [x,y,w,h] or null = full screen
  P.aspect = 'fit';
  P.speed = 1;
  P.startedAt = 0;
  P.bufferPct = 0;
  var openToken = 0;
  var lastTime = 0;
  var timeTimer = null;

  function hasAv() {
    try { return !!(g.webapis && g.webapis.avplay && typeof g.webapis.avplay.open === 'function'); } catch (e) { return false; }
  }

  P.engine = function () { return av ? 'AVPlay' : 'HTML5'; };

  P.init = function () {
    if (hasAv()) {
      av = g.webapis.avplay;
      var obj = document.getElementById('av-player');
      if (!obj) { obj = U.h('object#av-player', { type: 'application/avplayer' }); document.body.insertBefore(obj, document.body.firstChild); }
    } else {
      U.remove(document.getElementById('av-player')); // desktop browser: the TV plugin object would draw "Couldn't load plugin"
      video = document.getElementById('html-video');
      if (!video) { video = U.h('video#html-video', { playsinline: true }); document.body.insertBefore(video, document.body.firstChild); }
      video.addEventListener('playing', function () { setState('playing'); });
      video.addEventListener('waiting', function () { setState('buffering'); });
      video.addEventListener('pause', function () { if (P.state !== 'idle' && !video.ended) setState('paused'); });
      video.addEventListener('ended', function () { setState('ended'); });
      video.addEventListener('error', function () { if (P.req) fail('MEDIA_ERR_' + (video.error ? video.error.code : '?')); });
      video.addEventListener('timeupdate', function () { lastTime = video.currentTime * 1000; P.emit('time', lastTime); });
    }
    document.addEventListener('visibilitychange', function () {
      if (!av) return;
      try {
        if (document.hidden) av.suspend();
        else av.restore();
      } catch (e) { FA.Log.w('player', 'suspend/restore', e.message); }
    });
  };

  function setState(s) {
    if (P.state === s) return;
    P.state = s;
    P.emit('state', s);
  }

  function fail(why) {
    FA.Log.e('player', 'error', why, P.req && P.req.url);
    setState('error');
    P.emit('error', why);
  }

  function scale() { return (g.innerWidth || 1920) / 1920; }

  var rectLogged = '';
  var fixF = 0;
  /** Origin factor for setDisplayRect: 0.5 on UHD panels (they double x/y), else 1. */
  function originFix() {
    if (fixF) return fixF;
    fixF = 1;
    try { if (g.webapis && g.webapis.productinfo && g.webapis.productinfo.isUdPanelSupported()) fixF = 0.5; } catch (e) { /* older firmware */ }
    return fixF;
  }
  P.originFix = originFix;
  function applyRect() {
    var r = P.rect || [0, 0, 1920, 1080];
    var k = scale();
    if (av) {
      // Samsung: setDisplayRect always counts in a 1920×1080 screen, whatever the viewport, and the <object> must
      // cover the same area (its style changed with the rect). The design px of the page are that space already.
      var x = Math.round(r[0]), y = Math.round(r[1]), w = Math.round(r[2]), hh = Math.round(r[3]);
      var obj = document.getElementById('av-player');
      if (obj) U.extend(obj.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: hh + 'px' });
      // UE50MU6170 (2017 UHD panel, Tizen 3.0) puts the picture at twice the given x/y (size is right): rect
      // 36,36 showed the video at 72,72, and a preview on the right side ran off the screen and turned to noise.
      var f = originFix();
      try { av.setDisplayRect(Math.round(x * f), Math.round(y * f), w, hh); } catch (e) { FA.Log.w('player', 'rect', e.message); }
      var info = [x, y, w, hh].join(',') + ' origin x' + f + ' view ' + g.innerWidth + 'x' + g.innerHeight + ' screen ' + (g.screen ? g.screen.width + 'x' + g.screen.height : '?') + ' dpr ' + (g.devicePixelRatio || 1);
      if (info !== rectLogged) { rectLogged = info; FA.Log.i('player', 'rect ' + info); }
    } else if (video) {
      U.extend(video.style, { left: r[0] * k + 'px', top: r[1] * k + 'px', width: r[2] * k + 'px', height: r[3] * k + 'px' });
    }
  }

  function applyAspect() {
    var m = P.aspect;
    if (av) {
      try {
        av.setDisplayMethod(m === 'fill' ? 'PLAYER_DISPLAY_MODE_FULL_SCREEN' : m === 'auto' ? 'PLAYER_DISPLAY_MODE_AUTO_ASPECT_RATIO' : 'PLAYER_DISPLAY_MODE_LETTER_BOX');
      } catch (e) { FA.Log.w('player', 'aspect', e.message); }
    } else if (video) {
      video.style.objectFit = m === 'fill' ? 'fill' : m === 'zoom' ? 'cover' : 'contain';
    }
  }

  P.setRect = function (rect) { P.rect = rect; applyRect(); };
  P.setAspect = function (m) { P.aspect = m; applyAspect(); };

  /** Same stream already open (preview → full screen without a restart). */
  P.isOpen = function (url) { return !!P.req && P.req.url === url && P.state !== 'error' && P.state !== 'idle' && P.state !== 'ended'; };

  /**
   * req: play request (url, kind, userAgent, startAtMs…). opts: { rect, aspect }
   */
  P.play = function (req, opts) {
    opts = opts || {};
    P.rect = opts.rect || null;
    if (opts.aspect) P.aspect = opts.aspect;
    if (P.isOpen(req.url)) { P.req = req; applyRect(); return; }
    P.stop(true);
    rectLogged = ''; // one rect line per opened stream (also after the log was cleared)
    P.req = req;
    // no licence (trial over, expired, blocked): nothing is opened, the player screen explains it (js/license.js)
    if (FA.Lic && !FA.Lic.canPlay()) { setState('error'); P.emit('error', 'LICENSE'); return; }
    P.speed = 1;
    P.bufferPct = 0;
    lastTime = 0;
    var token = ++openToken;
    P.startedAt = U.now();
    setState('loading');
    FA.Log.i('player', 'open ' + req.kind + ' ' + FA.Log.Redact.text(req.url));
    if (av) openAv(req, token); else openHtml(req);
  };

  function openAv(req, token) {
    try {
      av.open(req.url);
      av.setListener({
        onbufferingstart: function () { if (token === openToken) setState('buffering'); },
        onbufferingprogress: function (p) { if (token === openToken) { P.bufferPct = p; P.emit('buffer', p); } },
        onbufferingcomplete: function () { if (token === openToken && P.state === 'buffering') setState('playing'); },
        oncurrentplaytime: function (ms) { if (token === openToken) { lastTime = ms; P.emit('time', ms); } },
        onstreamcompleted: function () { if (token === openToken) { setState('ended'); } },
        onerror: function (type) { if (token === openToken) fail(type); },
        onevent: function (type, data) { if (token === openToken) P.emit('event', type, data); },
        onsubtitlechange: function (duration, text) { if (token === openToken) P.emit('subtitle', text || '', duration); },
        ondrmevent: function () { /* no DRM for IPTV */ }
      });
      applyRect();
      applyAspect();
      var ua = U.trim(req.userAgent) || U.trim(FA.Store.s.userAgent);
      if (ua) { try { av.setStreamingProperty('USER_AGENT', ua); } catch (e) { FA.Log.w('player', 'ua', e.message); } }
      // Live: start after 1-2 s of picture instead of 4 (much quicker zapping); films keep the bigger start buffer.
      var vod = req.kind !== 'LIVE' || req.isCatchup;
      // live starts after 1 s of picture (normal and small) so zapping is quick; the resume buffer below is larger
      var buf = (vod ? { small: 2, normal: 4, large: 8 } : { small: 1, normal: 1, large: 4 })[FA.Store.s.buffer] || (vod ? 4 : 1);
      try {
        av.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', buf);
        av.setBufferingParam('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_SECOND', vod ? buf + 2 : buf + 3);
      } catch (e) { /* older firmware */ }
      if (vod) {
        try { av.setTimeoutForBuffering(20); } catch (e) { /* optional */ }
      }
      av.prepareAsync(function () {
        if (token !== openToken) return;
        try {
          // a point at the very end: just before it, so the last second plays and "next episode" follows
          var at = req.startAtMs, dd = 0;
          try { dd = av.getDuration() || 0; } catch (e2) { /* unknown */ }
          if (dd > 3000 && at > dd - 1500) at = dd - 1500;
          if (at >= 1000) av.seekTo(at, function () {}, function () {});
          av.play();
          setState('playing');
          P.emit('ready');
          P.emit('tracks');
        } catch (e) { fail(e.name || e.message); }
      }, function (e) { if (token === openToken) fail((e && (e.name || e.message)) || 'prepare'); });
    } catch (e) {
      fail(e.name || e.message);
    }
  }

  function openHtml(req) {
    video.style.display = 'block';
    applyRect();
    applyAspect();
    video.src = req.url;
    var go = function () {
      video.removeEventListener('loadedmetadata', go);
      if (req.startAtMs >= 1000) { var at = req.startAtMs, dd = isFinite(video.duration) ? video.duration * 1000 : 0; if (dd > 3000 && at > dd - 1500) at = dd - 1500; try { video.currentTime = at / 1000; } catch (e) { /* ignore */ } }
      P.emit('ready');
      P.emit('tracks');
    };
    video.addEventListener('loadedmetadata', go);
    var pr = video.play();
    if (pr && pr.then) pr.then(null, function (e) { if (P.req === req) FA.Log.w('player', 'html play', e && e.message); });
  }

  /** keepVideo: switching streams, do not hide the fallback element. */
  P.stop = function (keepVideo) {
    openToken++;
    if (av) {
      try { var st = av.getState(); if (st !== 'NONE' && st !== 'IDLE') av.stop(); } catch (e) { /* ignore */ }
      try { av.close(); } catch (e) { /* ignore */ }
    } else if (video) {
      try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) { /* ignore */ }
      if (!keepVideo) video.style.display = 'none';
    }
    clearInterval(timeTimer);
    P.req = null;
    setState('idle');
  };

  P.pause = function () {
    try { if (av) av.pause(); else video.pause(); setState('paused'); } catch (e) { FA.Log.w('player', 'pause', e.message); }
  };
  P.resume = function () {
    try {
      if (av) av.play();
      else { var pr = video.play(); if (pr && pr.then) pr.then(null, function (e) { FA.Log.w('player', 'resume', e && e.message); }); }
      setState('playing');
    } catch (e) { FA.Log.w('player', 'resume', e.message); }
  };
  P.toggle = function () { if (P.state === 'paused') P.resume(); else P.pause(); };

  P.time = function () {
    if (av) { try { return av.getCurrentTime() || lastTime; } catch (e) { return lastTime; } }
    return video ? video.currentTime * 1000 : 0;
  };
  P.duration = function () {
    if (av) { try { return av.getDuration() || 0; } catch (e) { return 0; } }
    return video && isFinite(video.duration) ? video.duration * 1000 : 0;
  };

  P.seek = function (ms) {
    var d = P.duration();
    if (d > 0) ms = U.clamp(ms, 0, d - 1500);
    if (ms < 0) ms = 0;
    lastTime = ms;
    try {
      if (av) av.seekTo(Math.floor(ms), function () {}, function (e) { FA.Log.w('player', 'seek', e && e.name); });
      else video.currentTime = ms / 1000;
    } catch (e) { FA.Log.w('player', 'seek', e.message); }
  };

  P.setSpeed = function (s) {
    try {
      if (av) av.setSpeed(s); else video.playbackRate = s;
      P.speed = s;
    } catch (e) { FA.Log.w('player', 'speed', e.message); FA.UI && FA.UI.toast(FA.t('speed_unsupported')); }
  };

  function parseExtra(x) {
    if (!x) return {};
    if (typeof x === 'object') return x;
    try { return JSON.parse(x); } catch (e) { return {}; }
  }

  var LANG = { ar: 'العربية', ara: 'العربية', en: 'English', eng: 'English', de: 'Deutsch', deu: 'Deutsch', ger: 'Deutsch', fr: 'Français', fra: 'Français', fre: 'Français', tr: 'Türkçe', tur: 'Türkçe', es: 'Español', spa: 'Español', it: 'Italiano', ita: 'Italiano', ru: 'Русский', rus: 'Русский', fa: 'فارسی', per: 'فارسی', fas: 'فارسی', ku: 'Kurdî', kur: 'Kurdî', ur: 'اردو', urd: 'اردو', hi: 'हिन्दी', hin: 'हिन्दी', nl: 'Nederlands', dut: 'Nederlands', pl: 'Polski', pol: 'Polski', pt: 'Português', por: 'Português', und: '' };
  function langName(code) {
    code = String(code || '').toLowerCase();
    return LANG[code] != null ? LANG[code] : code.toUpperCase();
  }

  /** type: AUDIO | TEXT | VIDEO → [{ index, label, lang, selected }] */
  P.tracks = function (type) {
    var out = [];
    if (av) {
      var all = [], cur = [];
      try { all = av.getTotalTrackInfo() || []; } catch (e) { all = []; }
      try { cur = av.getCurrentStreamInfo() || []; } catch (e) { cur = []; }
      var sel = {};
      cur.forEach(function (c) { sel[c.type + ':' + c.index] = 1; });
      var n = 0;
      all.forEach(function (t) {
        if (t.type !== type) return;
        var x = parseExtra(t.extra_info);
        n++;
        var lang = x.language || x.track_lang || '';
        var label = langName(lang);
        if (type === 'AUDIO') label = (label || FA.t('player_audio') + ' ' + n) + (x.channels ? ' · ' + (x.channels > 2 ? x.channels === 6 ? '5.1' : x.channels + 'ch' : 'Stereo') : '') + (x.fourCC ? ' · ' + String(x.fourCC).toUpperCase() : '');
        else if (type === 'VIDEO') label = (x.Width && x.Height ? x.Width + '×' + x.Height : 'Video ' + n) + (x.fourCC ? ' · ' + x.fourCC : '');
        else label = label || (FA.t('player_subtitles') + ' ' + n);
        out.push({ index: t.index, label: label, lang: lang, selected: !!sel[type + ':' + t.index], extra: x });
      });
    } else if (video) {
      var at = video.audioTracks, tt = video.textTracks, i;
      if (type === 'AUDIO' && at) for (i = 0; i < at.length; i++) out.push({ index: i, label: langName(at[i].language) || at[i].label || 'Audio ' + (i + 1), lang: at[i].language, selected: at[i].enabled });
      if (type === 'TEXT' && tt) for (i = 0; i < tt.length; i++) out.push({ index: i, label: langName(tt[i].language) || tt[i].label || 'Sub ' + (i + 1), lang: tt[i].language, selected: tt[i].mode === 'showing' });
      if (type === 'VIDEO' && video.videoWidth) out.push({ index: 0, label: video.videoWidth + '×' + video.videoHeight, selected: true });
    }
    return out;
  };

  P.selectTrack = function (type, index) {
    try {
      if (av) {
        if (type === 'TEXT' && index < 0) { av.setSilentSubtitle(true); P.subsOff = true; P.emit('subtitle', ''); return; }
        if (type === 'TEXT') { av.setSilentSubtitle(false); P.subsOff = false; }
        av.setSelectTrack(type, index);
      } else if (video) {
        var i;
        if (type === 'AUDIO' && video.audioTracks) for (i = 0; i < video.audioTracks.length; i++) video.audioTracks[i].enabled = i === index;
        if (type === 'TEXT' && video.textTracks) for (i = 0; i < video.textTracks.length; i++) video.textTracks[i].mode = i === index ? 'showing' : 'disabled';
      }
    } catch (e) { FA.Log.w('player', 'track', e.message); }
  };

  /** Current stream bandwidth in bit/s (AVPlay, adaptive streams); 0 = unknown, -1 = not available here. */
  P.bandwidth = function () {
    if (!av) return -1;
    try { var v = +av.getStreamingProperty('CURRENT_BANDWIDTH'); return v > 0 ? v : 0; } catch (e) { return 0; }
  };

  /** Short technical info chips: resolution, codec, audio. */
  P.tech = function () {
    var out = [];
    var v = P.tracks('VIDEO').filter(function (t) { return t.selected; })[0] || P.tracks('VIDEO')[0];
    if (v && v.extra && v.extra.Width) {
      var h = +v.extra.Height;
      out.push(h >= 2000 ? '4K' : h >= 1000 ? 'FHD' : h >= 700 ? 'HD' : 'SD');
      out.push(v.extra.Width + '×' + v.extra.Height);
      if (v.extra.fourCC) out.push(String(v.extra.fourCC).toUpperCase());
      if (v.extra.framerate || v.extra.Framerate) out.push(Math.round(+(v.extra.framerate || v.extra.Framerate)) + 'fps');
    } else if (v) out.push(v.label);
    var a = P.tracks('AUDIO').filter(function (t) { return t.selected; })[0];
    if (a && a.extra && a.extra.fourCC) out.push(String(a.extra.fourCC).toUpperCase());
    return out;
  };

  FA.Player = P;
})(typeof window !== 'undefined' ? window : global);
