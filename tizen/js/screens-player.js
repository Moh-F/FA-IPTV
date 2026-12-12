/*
 * Full-screen player.
 *  Live:  ↑/↓ and CH± zap (also with the buttons visible), digits jump to a channel number, ◀/▶ open the
 *         see-through channel list, OK shows info bar + buttons, PRE-CH = last channel, auto reconnect.
 *  Films/series: ◀/▶ seek (held = faster), resume points, audio/subtitle choice remembered per series,
 *         "skip intro", "next episode in N s", speed, picture size.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U, h = U.h, t = FA.t, UI = FA.UI, Store = FA.Store, P = FA.Player;
  var S = FA.Screens = FA.Screens || {};

  // per series: intro end, audio and subtitle language (device-local)
  var SM_KEY = 'fa.series';
  function sm() { try { return JSON.parse(localStorage.getItem(SM_KEY) || '{}'); } catch (e) { return {}; } }
  function smSet(id, patch) {
    var m = sm();
    m[id] = U.extend(m[id] || {}, patch, { at: U.now() });
    var keys = Object.keys(m);
    if (keys.length > 400) { keys.sort(function (a, b) { return m[a].at - m[b].at; }); keys.slice(0, keys.length - 400).forEach(function (k) { delete m[k]; }); }
    try { localStorage.setItem(SM_KEY, JSON.stringify(m)); } catch (e) { /* full */ }
  }
  var DEFAULT_INTRO = 90000;

  S.player = function (req, opts) {
    opts = opts || {};
    var a = Store.active();
    var isLive = req.kind === 'LIVE' && !req.isCatchup;
    var queue = opts.queue || [];
    var qi = 0;
    if (isLive) for (var i0 = 0; i0 < queue.length; i0++) if (queue[i0].id === req.liveId) qi = i0;
    var lastLive = null;
    var vis = FA.Vis.get();

    var el = h('div.screen.player');
    var top = h('div.pl-top');
    var bottom = h('div.pl-bottom');
    var center = h('div.pl-center');
    // subtitles drawn by the app: size, distance from the bottom (% of the height) and background from the settings
    var subs = h('div.subs', { style: { bottom: Math.round((Store.s.subBottom == null ? 8 : Store.s.subBottom) * 10.8) + 'px', fontSize: Math.round((Store.s.subSize || 24) * 1.6) + 'px' } });
    if (Store.s.subBg) subs.classList.add('bg');
    var ext = null;      // subtitle from OpenSubtitles: { cues, lang }
    var subText = '';
    function setSub(text) {
      text = String(text || '');
      if (text === subText) return;
      subText = text;
      U.clear(subs);
      text.split('\n').forEach(function (line) { if (U.trim(line)) { subs.appendChild(h('span', { text: line, dir: 'auto' })); subs.appendChild(h('br')); } });
    }
    var osd = h('div.osd-num', { style: { display: 'none' } });
    var minibar = h('div.minibar', h('div'));
    // live: while a channel opens, its logo + name over a dark background instead of a black picture
    var cover = h('div.zap-cover', { style: { display: 'none' } });
    function showCover(ch) {
      if (!isLive || !ch) return;
      U.clear(cover);
      var im = U.img(ch.logo, 'logo', ch.name);
      cover.appendChild(im);
      cover.appendChild(h('div.nm', { text: vis ? vis.liveName(ch) : ch.name, dir: 'auto' }));
      if (ch.num) cover.appendChild(h('div.no', { text: String(ch.num) }));
      cover.style.display = '';
    }
    function hideCover() { cover.style.display = 'none'; }
    el.appendChild(cover);
    el.appendChild(subs);
    el.appendChild(top);
    el.appendChild(bottom);
    el.appendChild(center);
    el.appendChild(osd);
    if (!isLive) el.appendChild(minibar);

    // ------------------------------------------------------------ info bar (top)
    var ib = {};
    function buildTop() {
      U.clear(top);
      if (isLive) {
        ib.logo = h('div.logo');
        ib.num = h('div.n');
        ib.name = h('div.chname.nowrap');
        ib.prog = h('div.prog.nowrap');
        ib.bar = h('div', { style: { width: '0' } });
        ib.next = h('div.next.nowrap');
        ib.clock = h('div.clock');
        ib.date = h('div.date');
        ib.tech = h('div.techs');
        top.appendChild(h('div.infobar',
          h('div.numbox', ib.logo, ib.num),
          h('div.mid', ib.name, ib.prog, h('div.pbar', ib.bar), ib.next, ib.tech),
          h('div.right', ib.clock, ib.date)));
        ib.prog.setAttribute('dir', FA.I18n.rtl() ? 'rtl' : 'ltr');
        ib.next.setAttribute('dir', FA.I18n.rtl() ? 'rtl' : 'ltr');
      } else {
        ib.title = h('div.pl-title.nowrap', { dir: 'auto' });
        ib.sub = h('div.pl-sub.nowrap', { dir: 'auto' });
        ib.clock = h('div.clock', { style: { fontSize: '34px', fontWeight: '700' } });
        ib.tech = h('div.techs');
        top.appendChild(h('div.flex', h('div.grow', ib.title, ib.sub, ib.tech), ib.clock));
      }
    }
    buildTop();
    // info bar options (same as Android): size, top or bottom, clock / date / seconds, technical chips, speed
    top.classList.add('is-' + (Store.s.infoSize || 'm'));
    if (!Store.s.infoTop) top.classList.add('ib-bottom');
    if (ib.clock && !Store.s.showClock) ib.clock.style.display = 'none';
    if (ib.date && !Store.s.showDate) ib.date.style.display = 'none';
    if (ib.tech && !Store.s.infoTech) ib.tech.style.display = 'none';
    var speedChip = null;

    function tickClock() {
      var now = U.now();
      if (ib.clock) ib.clock.textContent = U.clock(now, Store.s.clock24, Store.s.clockSeconds);
      if (ib.date) ib.date.textContent = U.fmtDate(now, Store.s.dateFormat || 'day');
      if (speedChip) { var bw = P.bandwidth(); speedChip.textContent = bw > 0 ? (bw / 1e6).toFixed(1) + ' Mbit/s' : '—'; }
    }
    function placeTop() {
      if (Store.s.infoTop) return;
      top.style.top = 'auto';
      top.style.bottom = (bottom.classList.contains('pl-hide') ? 0 : Math.max(0, bottom.offsetHeight - 30)) + 'px';
    }

    var epgNow = null, epgToken = 0;
    function drawInfo() {
      tickClock();
      if (isLive) {
        var ch = queue[qi];
        if (!ch) return;
        U.clear(ib.logo);
        var im = U.img(ch.logo, '', ch.name); im.style.width = '100%'; im.style.height = '100%';
        ib.logo.appendChild(im);
        ib.num.textContent = String(ch.num || qi + 1);
        ib.name.textContent = vis ? vis.liveName(ch) : ch.name;
        ib.name.setAttribute('dir', 'auto');
        ib.prog.textContent = ''; ib.next.textContent = ''; ib.bar.style.width = '0';
        var token = ++epgToken;
        // the stream gets the connection first; the programme follows a moment later (quicker zapping)
        var wait = P.req && P.req.liveId === ch.id && P.state === 'playing' ? 0 : 500;
        setTimeout(function () {
          if (token !== epgToken) return;
          FA.Repo.epg(a, ch, false).then(function (l) { showEpg(l, token); });
        }, wait);
      } else {
        ib.title.textContent = req.title;
        ib.sub.textContent = req.subtitle || '';
      }
      drawTech();
    }
    function showEpg(l, token) {
      if (token !== epgToken) return;
      var now = U.now(), cur = null, nxt = null;
      for (var i = 0; i < l.length; i++) { if (l[i].start <= now && now < l[i].end) { cur = l[i]; nxt = l[i + 1]; break; } if (l[i].start > now) { nxt = l[i]; break; } }
      epgNow = cur;
      if (cur) {
        // times and the title are isolated: an Arabic title must not flip "16:00–17:00" in an English bar
        U.clear(ib.prog);
        U.append(ib.prog, [U.iso(U.hhmm(cur.start, Store.s.clock24) + '–' + U.hhmm(cur.end, Store.s.clock24), 'ltr'), '  ', U.iso(cur.title), '  · ' + t('epg_left', Math.max(0, Math.round((cur.end - now) / 60000)))]);
        ib.bar.style.width = Math.round((now - cur.start) / (cur.end - cur.start) * 100) + '%';
      }
      if (nxt) { U.clear(ib.next); U.append(ib.next, [t('epg_next') + ': ', U.iso(U.hhmm(nxt.start, Store.s.clock24), 'ltr'), '  ', U.iso(nxt.title)]); }
    }
    function drawTech() {
      if (!ib.tech) return;
      U.clear(ib.tech);
      if (isLive && FA.Repo.lib && queue[qi] && queue[qi].archiveDays > 0) ib.tech.appendChild(h('span.chip.acc', { text: t('epg_catchup') }));
      if (isLive) ib.tech.appendChild(h('span.chip.live', { text: t('player_live') }));
      P.tech().forEach(function (x) { ib.tech.appendChild(h('span.chip', { text: x })); });
      speedChip = null;
      if (Store.s.showSpeeds && P.bandwidth() >= 0) { speedChip = h('span.chip.iso', { dir: 'ltr' }); ib.tech.appendChild(speedChip); tickClock(); }
    }

    // ------------------------------------------------------------ controls (bottom)
    var seek = null, times = null, ctrls = h('div.ctrls');
    var ctrlGroup = new FA.F.Group({ el: ctrls });
    function btn(icon, tip, fn) {
      var b = h('div.btn.f.icon', { 'data-tip': tip }, FA.Theme.icon(icon));
      b._ok = fn;
      return b;
    }
    var playBtn = null;
    function buildBottom() {
      U.clear(bottom);
      U.clear(ctrls);
      if (!isLive) {
        seek = { el: h('div.seek'), done: h('div.done'), knob: h('div.knob'), kt: h('div.knob-t') };
        seek.el.appendChild(seek.done); seek.el.appendChild(seek.knob); seek.el.appendChild(seek.kt);
        times = { el: h('div.times'), cur: h('span'), left: h('span') };
        times.el.appendChild(times.cur); times.el.appendChild(times.left);
        bottom.appendChild(seek.el);
        bottom.appendChild(times.el);
        // films / series: only the main buttons; everything else is in the see-through "⋯" menu
        if (opts.episodes) ctrls.appendChild(btn('prev', t('player_prev_ep'), function () { episode(-1); }));
        playBtn = btn('pause', t('player_pause'), function () { P.toggle(); });
        ctrls.appendChild(playBtn);
        ctrls.appendChild(btn('ff', '+30 s', function () { jump(30000); }));
        if (opts.episodes) ctrls.appendChild(btn('next', t('player_next_ep'), function () { episode(1); }));
        ctrls.appendChild(btn('speed', t('player_speed'), function () { speedMenu(); }));
        ctrls.appendChild(btn('more', t('player_more'), function () { moreMenu(); }));
        bottom.appendChild(ctrls);
        return;
      } else {
        ctrls.appendChild(btn('list', t('player_channels'), function () { openList(); }));
        ctrls.appendChild(btn('star', t('action_fav'), function () { toggleFav(); }));
        ctrls.appendChild(btn('guide', t('guide'), function () { openGuide(); }));
        if (lastLive) ctrls.appendChild(btn('history', t('player_last'), function () { zapTo(lastLive); }));
      }
      ctrls.appendChild(btn('audio', t('player_audio'), function () { trackMenu('AUDIO'); }));
      ctrls.appendChild(btn('subs', t('player_subtitles'), function () { trackMenu('TEXT'); }));
      ctrls.appendChild(btn('aspect', t('player_aspect'), function () { aspectMenu(); }));
      ctrls.appendChild(btn('info', t('player_info'), function () { techInfo(); }));
      bottom.appendChild(ctrls);
    }
    buildBottom();

    // ------------------------------------------------------------ overlay visibility
    var overlay = false, hideT = null;
    function showOverlay(withButtons) {
      overlay = true;
      top.classList.remove('pl-hide');
      bottom.classList.toggle('pl-hide', isLive && !withButtons);
      minibar.style.display = 'none';
      drawInfo();
      placeTop();
      if (withButtons) ctrlGroup.focus(null, ctrlGroup.cur || (playBtn || ctrls.firstChild));
      armHide();
    }
    function armHide() {
      clearTimeout(hideT);
      var secs = Store.s.infoSeconds;
      if (secs > 0) hideT = setTimeout(hideOverlay, Math.max(secs, isLive ? 3 : 5) * 1000 + (ctrlGroup.active ? 3000 : 0));
    }
    function hideOverlay() {
      if (!isLive && P.state === 'paused') return;
      overlay = false;
      top.classList.add('pl-hide');
      bottom.classList.add('pl-hide');
      ctrlGroup.blur();
      minibar.style.display = Store.s.vodMiniBar === false ? 'none' : 'block';
    }
    top.classList.add('pl-hide');
    bottom.classList.add('pl-hide');

    // ------------------------------------------------------------ playback + reconnect
    var retries = 0, retryT = null, started = false, saveT = null, loadAt = 0, triedAlt = {};
    function setCenter(text) { center.textContent = text || ''; }

    function start(r) {
      req = r;
      started = false;
      loadAt = U.now();
      resumeArm(r);
      setCenter('');
      setSub('');
      P.play(r, { rect: null, aspect: Store.s.aspect });
      if (P.state === 'playing') { started = true; hideCover(); } else showCover(queue[qi]);
    }

    var onState = function (s) {
      if (s === 'loading' || s === 'buffering') {
        if (!started || s === 'buffering') setCenter(retries ? t('player_reconnecting') : started ? '…' : '');
        if (started && s === 'buffering' && FA.Quality) FA.Quality.rebuffer(req.key);
      }
      else if (s === 'playing') {
        setCenter('');
        hideCover();
        if (!started) { started = true; onReady(); }
        retries = 0;
        if (playBtn) { U.clear(playBtn); playBtn.appendChild(FA.Theme.icon('pause')); }
      } else if (s === 'paused') {
        saveResume(true);
        if (playBtn) { U.clear(playBtn); playBtn.appendChild(FA.Theme.icon('play')); }
        showOverlay(true);
      } else if (s === 'ended') onEnded();
    };
    /** Checks the connection and tells at once why it does not play (no network, no internet, server down …). */
    function netCause() {
      if (!FA.NetCheck) return;
      FA.NetCheck.quick().then(function (c) { if (c) UI.toast(t('net_cause', FA.NetCheck.causeText(c)), 7000); });
    }
    var onError = function (why) {
      if (why === 'LICENSE') { hideCover(); setCenter(t('lic_play_blocked')); S.licDialog(true); return; }
      if (!(isLive && Store.s.reconnect)) hideCover();
      // live: after 3 failed tries the same channel from another source (FHD → HD → SD / backup feed)
      if (isLive && Store.s.altSource && retries >= 3 && FA.Alternatives && vis) {
        var cur = queue[qi];
        triedAlt[cur ? cur.id : ''] = 1;
        var alt = cur ? FA.Alternatives.find(vis.allLive(), cur).filter(function (x) { return !triedAlt[x.id]; })[0] : null;
        if (alt) {
          FA.Quality.failed(req.key);
          triedAlt[alt.id] = 1;
          UI.toast(t('player_alt_source', vis.liveName(alt)));
          retries = 0;
          zapTo(alt);
          return;
        }
      }
      if ((isLive || req.isCatchup) && Store.s.reconnect && retries < 6) {
        retries++;
        if (retries === 2) netCause();
        setCenter(t('player_reconnecting') + ' (' + retries + ')');
        clearTimeout(retryT);
        retryT = setTimeout(function () { start(req); }, 1200 * retries);
        return;
      }
      setCenter(t('player_error', why || ''));
      netCause();
      if (a) FA.Usage.failed(a.id);
      if (FA.Quality) FA.Quality.failed(req.key);
      UI.dialog({
        title: req.title, msg: t('player_error', why || ''),
        buttons: [{ label: t('retry'), primary: true, ok: function () { retries = 0; start(req); } }, { label: t('action_close'), ok: close }]
      });
    };
    var onTime = function (ms) {
      if (ext) setSub(FA.Subs.at(ext.cues, ms));
      if (isLive) return;
      resumeCheck(ms);
      if (U.now() - lastSave >= 3000) saveResume(false);
      var d = P.duration();
      if (d > 0) {
        var pct = ms / d * 100;
        minibar.firstChild.style.width = pct + '%';
        if (overlay && !seekPending) drawSeek(ms, d);
        nextCheck(ms, d);
        introCheck(ms);
      }
    };
    var onSub = function (text) { if (!P.subsOff && !ext) setSub(String(text || '').replace(/<[^>]+>/g, '')); };

    function onReady() {
      drawTech();
      if (FA.Quality) FA.Quality.started(req.key, U.now() - loadAt);
      if (FA.Broken && a && req.liveId) FA.Broken.ok(a.id, req.liveId);
      if (a) { FA.Usage.started(a.id, U.now() - loadAt); FA.Usage.watch(Store.profileId, a.id, req, 0, true); }
      if (opts.series) {
        var m = sm()[opts.series.id] || {};
        if (m.audio) { var at = P.tracks('AUDIO').filter(function (x) { return x.lang === m.audio; })[0]; if (at && !at.selected) P.selectTrack('AUDIO', at.index); }
        if (m.text) { var tt = P.tracks('TEXT').filter(function (x) { return x.lang === m.text; })[0]; if (tt) P.selectTrack('TEXT', tt.index); }
      }
    }

    // ------------------------------------------------------------ resume points
    // The watch position is saved at any point (from the first second to the very end): every 3 s while it plays,
    // on every seek, on pause, on every episode switch, on Back / Stop and when the app goes to the background.
    // Until the player has really reached the saved point (the seek at the start can be
    // slow or ignored), nothing is written, so a resume point is never overwritten with "a few seconds in".
    var resumeWant = 0, resumeOk = true, resumeTry = 0, resumeFrom = 0;
    function resumeArm(r) {
      resumeWant = !isLive && r.startAtMs >= 1000 ? r.startAtMs : 0;
      resumeOk = !resumeWant;
      resumeTry = 0;
      resumeFrom = U.now();
    }
    /** Called with every time update: notices when the saved point is reached, seeks again if it was not. */
    function resumeCheck(ms) {
      if (resumeOk) return;
      if (ms >= resumeWant - 20000) { resumeOk = true; return; }
      if (P.state !== 'playing' || U.now() - resumeFrom < 2500) return;
      if (resumeTry < 3) {
        resumeTry++;
        resumeFrom = U.now();
        FA.Log.i('player', 'resume seek again ' + resumeTry + ' → ' + Math.round(resumeWant / 1000) + ' s');
        P.seek(resumeWant);
      } else resumeOk = true; // the stream cannot seek: from here on the real position counts
    }
    var lastSave = 0;
    function saveResume(flush) {
      if (isLive || !a || !req || !resumeOk) return;
      var d = P.duration(), pos = seekPending != null ? seekPending : P.time();
      if (!(pos >= 1000)) return;
      lastSave = U.now();
      if (!(d > 0)) d = 0; // some streams report no duration: the point is still kept
      Store.saveResume({
        key: req.key, accountId: a.id, kind: req.kind, title: req.title, subtitle: req.subtitle || '', poster: req.poster || '',
        posMs: Math.floor(pos), durMs: Math.floor(d), seriesId: req.seriesId || '', episodeId: req.episodeId || '', itemId: req.itemId || ''
      });
      if (flush) Store.flush();
    }

    // ------------------------------------------------------------ seeking with preview (◀ ▶, held = faster)
    var seekPending = null, seekT = null, seekStep = 10000, lastSeekKey = 0;
    function drawSeek(ms, d) {
      if (!seek || !(d > 0)) return;
      var pct = U.clamp(ms / d * 100, 0, 100);
      seek.done.style.width = pct + '%';
      seek.knob.style.left = pct + '%';
      seek.kt.style.left = pct + '%';
      seek.kt.textContent = U.dur(ms) + '  ' + Math.round(pct) + '%';
      times.cur.textContent = U.dur(ms);
      times.left.textContent = '-' + U.dur(d - ms) + '  ·  ' + U.dur(d);
    }
    function jump(delta) {
      var d = P.duration();
      var now = U.now();
      seekStep = now - lastSeekKey < 400 ? Math.min(seekStep * 1.25, 120000) : Math.abs(delta);
      lastSeekKey = now;
      var base = seekPending != null ? seekPending : P.time();
      seekPending = U.clamp(base + (delta > 0 ? seekStep : -seekStep), 0, d > 0 ? d - 2000 : 1e12);
      if (!overlay) showOverlay(false);
      top.classList.remove('pl-hide'); bottom.classList.remove('pl-hide');
      drawSeek(seekPending, d);
      armHide();
      clearTimeout(seekT);
      seekT = setTimeout(function () {
        var from = P.time(), to = seekPending;
        seekPending = null;
        resumeOk = true; // the user chose the position
        P.seek(to);
        learnIntro(from, to);
        saveResume();
      }, 650);
    }

    // ------------------------------------------------------------ series helpers
    var introShown = false, introBtn = null;
    function introEnd() { var m = opts.series && sm()[opts.series.id]; return m && m.intro > 10000 ? m.intro : DEFAULT_INTRO; }
    function introCheck(ms) {
      if (!opts.series || !Store.s.introSkip || introShown) return;
      if (ms > 5000 && ms < Math.min(120000, introEnd() - 5000)) {
        introShown = true;
        introBtn = h('div.btn.primary.skip-intro.f', FA.Theme.icon('ff'), ' ' + t('skip_intro'));
        el.appendChild(introBtn);
        setTimeout(function () { U.remove(introBtn); introBtn = null; }, 12000);
      }
    }
    function learnIntro(from, to) {
      if (!opts.series) return;
      if (from < 60000 && to > from + 15000 && to < 240000) smSet(opts.series.id, { intro: to });
    }

    var nextBox = null, nextT = null, nextLeft = 0, nextDone = false;
    function hasNext() { return opts.episodes && opts.index + 1 < opts.episodes.length; }
    function nextCheck(ms, d) {
      if (!hasNext() || nextBox || nextDone || !Store.s.autoNext) return;
      var cd = (Store.s.nextCountdown || 10) * 1000;
      if (d - ms <= cd + 1000 && d > 120000) startCountdown(Math.round((d - ms) / 1000));
    }
    function startCountdown(secs) {
      nextLeft = Math.max(3, secs);
      var ep = opts.episodes[opts.index + 1];
      nextBox = h('div.next-ep', h('div', { text: t('next_in', nextLeft) }), h('div.h', { text: 'S' + U.pad(ep.season) + 'E' + U.pad(ep.episode) + ' · ' + t('next_hint') }));
      el.appendChild(nextBox);
      nextT = setInterval(function () {
        nextLeft--;
        if (nextBox) nextBox.firstChild.textContent = t('next_in', Math.max(0, nextLeft));
        if (nextLeft <= 0) { clearInterval(nextT); episode(1); }
      }, 1000);
    }
    function cancelNext() { clearInterval(nextT); U.remove(nextBox); nextBox = null; nextDone = true; }

    function episode(delta) {
      if (!opts.episodes) return;
      var j = opts.index + delta;
      if (j < 0 || j >= opts.episodes.length) return;
      saveResume(true);
      clearTimeout(seekT); seekPending = null;
      cancelNext();
      nextDone = false;
      introShown = false;
      opts.index = j;
      // both ways (previous and next) continue where that episode was left (a finished one starts again)
      var r = FA.Repo.playEpisode(a, opts.series, opts.episodes[j]);
      start(r);
      drawInfo();
      showOverlay(false);
    }

    function onEnded() {
      saveResume(true);
      if (hasNext() && Store.s.autoNext) { if (!nextBox) startCountdown(Store.s.nextCountdown || 10); return; }
      if (!isLive) close();
      else onError('ended');
    }

    // ------------------------------------------------------------ live: zapping, numbers, list
    var zapT = null;
    function zap(delta) {
      if (!queue.length) return;
      var n = queue.length, j = qi;
      // channels marked as not working are skipped while zapping
      for (var k = 0; k < n; k++) {
        j = (j + delta + n) % n;
        if (Store.s.brokenMode !== 'mark' || !FA.Broken || !FA.Broken.isBroken(a.id, queue[j].id)) break;
      }
      zapIndex(j);
    }
    var lastZapKey = 0, zapFrom = null;
    function zapIndex(j) {
      if (!zapT) zapFrom = queue[qi];
      qi = j;
      var now = U.now();
      // one press opens the channel at once (with the chosen pause); while the user flips through several
      // channels quickly only the info bar follows, and the stream opens when the flipping stops. Opening and
      // closing every channel on the way made fast zapping slow and black.
      var delay = Math.max(0, Store.s.zapDelayMs == null ? 250 : Store.s.zapDelayMs);
      if (now - lastZapKey < 450) delay = Math.max(delay, 380);
      lastZapKey = now;
      clearTimeout(zapT);
      showCover(queue[qi]);
      zapT = setTimeout(function () {
        zapT = null;
        var ch = queue[qi], prev = zapFrom;
        zapFrom = null;
        if (!ch || (P.req && P.req.liveId === ch.id && P.state !== 'error')) { hideCover(); return; }
        if (prev && prev.id !== ch.id) lastLive = prev;
        retries = 0;
        start(FA.Repo.playLive(a, ch));
        Store.pushRecent(a.id, ch.id);
        if (!triedAlt[ch.id]) triedAlt = {};
      }, delay);
      showOverlay(ctrlGroup.active);
    }
    function zapTo(ch) {
      var i = -1;
      for (var k = 0; k < queue.length; k++) if (queue[k].id === ch.id) i = k;
      if (i < 0) { queue = queue.concat([ch]); i = queue.length - 1; }
      zapIndex(i);
    }

    var numBuf = '', numT = null;
    function typeNumber(d) {
      numBuf = (numBuf + d).substring(0, 5);
      osd.textContent = numBuf;
      osd.style.display = 'block';
      clearTimeout(numT);
      numT = setTimeout(function () {
        var n = parseInt(numBuf, 10);
        numBuf = '';
        osd.style.display = 'none';
        var hit = null;
        queue.forEach(function (c) { if (!hit && c.num === n) hit = c; });
        if (!hit && vis) vis.allLive().forEach(function (c) { if (!hit && c.num === n) hit = c; });
        if (hit) zapTo(hit); else UI.toast('#' + n + ' ?');
      }, 1500);
    }

    function openList() {
      hideOverlay();
      var side = FA.I18n.rtl() ? 'right' : 'left';
      var panel = h('div.pl-list.' + side, h('h3', { text: opts.group || t('player_channels') }));
      var lEl = h('div');
      panel.appendChild(lEl);
      var layer;
      var list = new FA.F.List({
        el: lEl, rowH: 76,
        count: function () { return queue.length; },
        render: function (i) {
          var c = queue[i];
          var now = FA.Repo.nowTitle(c);
          return h('div.ch-row' + (i === qi ? '.playing' : ''), S.chLogo(c, i),
            h('div.txt', U.mq(vis ? vis.liveName(c) : c.name, 'name'), now ? U.mq(now, 'now') : null));
        },
        onOk: function (i) { UI.closeLayer(layer); zapIndex(i); }
      });
      layer = {
        el: panel,
        focus: function () { list.focus(null, qi); list.reset(qi); list.focus(null, qi); },
        key: function (k) {
          if (k === 'left' || k === 'right' || k === 'back') { UI.closeLayer(layer); return true; }
          if (/^\d$/.test(k)) { UI.closeLayer(layer); typeNumber(k); return true; }
          return list.key(k) || FA.F.isDir(k);
        }
      };
      UI.openLayer(layer);
    }

    function openGuide() {
      var ch = queue[qi];
      if (!ch) return;
      FA.Repo.epg(a, ch, ch.archiveDays > 0).then(function (l) {
        var now = U.now();
        var items = l.filter(function (p) { return p.end > now - (ch.archiveDays || 0) * 86400000; }).map(function (p) {
          var arch = p.end <= now && (p.hasArchive || ch.archiveDays > 0);
          var isNow = p.start <= now && now < p.end;
          return {
            label: U.hhmm(p.start, Store.s.clock24) + '  ' + (p.title || '—'), value: isNow ? t('epg_now') : arch ? t('epg_catchup') : U.dayLabel(p.start),
            checked: isNow, disabled: p.end <= now && !arch,
            ok: function () { if (arch) UI.push(S.player(FA.Repo.playCatchup(a, ch, p), { queue: [ch], catchup: true })); }
          };
        });
        if (!items.length) { UI.toast(t('epg_none')); return; }
        UI.menu({ title: t('guide') + ' · ' + (vis ? vis.liveName(ch) : ch.name), items: items, width: 1000 });
      });
    }

    function toggleFav() {
      var ch = queue[qi];
      if (!ch) return;
      var on = Store.toggleFav(a.id, 'live:' + ch.id);
      UI.toast(on ? t('action_fav_add') + ' ★' : t('action_fav_remove'));
    }

    // ------------------------------------------------------------ menus
    function trackMenu(type) {
      var tr = P.tracks(type);
      var items = tr.map(function (x) {
        return {
          label: x.label, checked: type === 'TEXT' ? (!ext && !P.subsOff && x.selected) : x.selected, ok: function () {
            if (type === 'TEXT') { ext = null; setSub(''); }
            P.selectTrack(type, x.index);
            if (opts.series) smSet(opts.series.id, type === 'AUDIO' ? { audio: x.lang } : { text: x.lang });
          }
        };
      });
      if (type === 'TEXT') {
        items.unshift({ label: t('player_off'), checked: !ext && (!!P.subsOff || !tr.some(function (x) { return x.selected; })), ok: function () { ext = null; P.selectTrack('TEXT', -1); setSub(''); if (opts.series) smSet(opts.series.id, { text: '' }); } });
        if (ext) items.push({ label: '⬇ ' + ext.lang.toUpperCase() + ' · OpenSubtitles', checked: true });
        if (!isLive) items.push({ label: t('subs_online') + ' …', icon: 'search', ok: onlineSubs });
      }
      if (!items.length) items.push({ label: t('tracks_none'), disabled: true });
      UI.menu({ title: type === 'AUDIO' ? t('player_audio') : t('player_subtitles'), items: items, side: 'end' });
    }
    /** Subtitles from OpenSubtitles for this film / episode. */
    function onlineSubs() {
      if (!FA.Subs.ready()) { UI.alert(t('subs_online'), t('subs_need_key')); return; }
      var wait = UI.dialog({ title: t('subs_online'), content: UI.spinner(req.title + (req.subtitle ? ' · ' + req.subtitle : '')), buttons: [{ label: t('action_close') }] });
      FA.Subs.search(req.title, req.subtitle).then(function (hits) {
        UI.closeLayer(wait);
        if (!hits.length) { UI.alert(t('subs_online'), t('subs_none')); return; }
        UI.menu({
          title: t('subs_online'), width: 1300, side: 'end',
          items: hits.slice(0, 40).map(function (x) {
            return {
              label: x.release, value: x.lang.toUpperCase() + (x.hearing ? ' · HI' : '') + ' · ⬇' + x.downloads,
              ok: function () {
                UI.toast('…');
                FA.Subs.download(x).then(function (txt) {
                  var cues = FA.Subs.parse(txt);
                  if (!cues.length) { UI.alert(t('subs_online'), t('subs_none')); return; }
                  ext = { cues: cues, lang: x.lang };
                  try { P.selectTrack('TEXT', -1); } catch (e) { /* none */ }
                  setSub(FA.Subs.at(cues, P.time()));
                  UI.toast('✓ ' + x.lang.toUpperCase());
                }, function (e) { UI.alert(t('subs_online'), e.message); });
              }
            };
          })
        });
      }, function (e) { UI.closeLayer(wait); UI.alert(t('subs_online'), e.message); });
    }
    /** "⋯" of the film / series player: the other options in a see-through menu at the side. */
    function moreMenu() {
      var au = P.tracks('AUDIO').filter(function (x) { return x.selected; })[0];
      var tx = P.tracks('TEXT').filter(function (x) { return x.selected; })[0];
      var subVal = ext ? ext.lang.toUpperCase() : (!P.subsOff && tx) ? tx.label : t('player_off');
      var aspVal = { fit: t('aspect_fit'), fill: t('aspect_fill'), auto: t('aspect_auto') }[P.aspect] || '';
      UI.menu({
        title: t('player_more'), side: 'end', glass: true,
        items: [
          { label: t('player_audio'), icon: 'audio', value: au ? au.label : '', ok: function () { trackMenu('AUDIO'); } },
          { label: t('player_subtitles'), icon: 'subs', value: subVal, ok: function () { trackMenu('TEXT'); } },
          { label: t('subs_online'), icon: 'search', ok: onlineSubs },
          { label: t('player_aspect'), icon: 'aspect', value: aspVal, ok: aspectMenu },
          { label: t('rew_30'), icon: 'rew', ok: function () { jump(-30000); } },
          { label: t('player_info'), icon: 'info', ok: techInfo }
        ]
      });
    }
    function aspectMenu() {
      UI.choose(t('player_aspect'), [['fit', t('aspect_fit')], ['fill', t('aspect_fill')], ['auto', t('aspect_auto')]], P.aspect, function (v) { P.setAspect(v); Store.update({ aspect: v }); });
    }
    function speedMenu() {
      UI.menu({
        title: t('player_speed'), side: 'end', glass: true,
        items: [[1, '1×'], [2, '2×'], [4, '4×']].map(function (o) { return { label: o[1], checked: o[0] === P.speed, ok: function () { P.setSpeed(o[0]); } }; })
      });
    }
    function techInfo() {
      var lines = [req.title + (req.subtitle ? ' · ' + req.subtitle : '')];
      lines.push(P.engine() + ' · ' + P.tech().join(' · '));
      P.tracks('AUDIO').forEach(function (x) { lines.push((x.selected ? '● ' : '○ ') + t('player_audio') + ': ' + x.label); });
      lines.push(FA.Log.Redact.text(req.url));
      UI.alert(t('player_info'), lines.join('\n'));
    }

    // ------------------------------------------------------------ keys
    function close() {
      saveResume(true);
      clearTimeout(retryT); clearTimeout(zapT); clearInterval(nextT); clearInterval(saveT);
      var st = UI.stack();
      var below = st[st.indexOf(screen) - 1];
      var toLive = below && below === S.current && S.current.tab() === 'live';
      var keepPreview = isLive && Store.s.livePreview && toLive;
      if (isLive && toLive && queue[qi] && S.liveReturn) S.liveReturn(queue[qi].id);
      if (!keepPreview) P.stop();
      UI.drop(screen);
    }

    function key(k) {
      if (nextBox) {
        if (k === 'ok') { clearInterval(nextT); episode(1); return true; }
        if (k === 'back') { cancelNext(); return true; }
      }
      if (introBtn && k === 'ok' && !overlay) { P.seek(introEnd()); U.remove(introBtn); introBtn = null; return true; }
      if (k === 'yellow') { trackMenu('AUDIO'); return true; }
      if (k === 'blue') { trackMenu('TEXT'); return true; }
      if (isLive) {
        if (k === 'up' || k === 'chdown') { zap(-1); return true; }
        if (k === 'down' || k === 'chup') { zap(1); return true; }
        if (/^\d$/.test(k)) { typeNumber(k); return true; }
        if (k === 'prech') { if (lastLive) zapTo(lastLive); return true; }
        if (k === 'red') { toggleFav(); return true; }
        if (k === 'guide' || k === 'green') { openGuide(); return true; }
        if (k === 'chlist') { openList(); return true; }
        if (ctrlGroup.active) {
          if (k === 'back') { hideOverlay(); return true; }
          armHide();
          if (ctrlGroup.key(k)) return true;
          return true;
        }
        if (k === 'left' || k === 'right') { openList(); return true; }
        if (k === 'ok' || k === 'longok' || k === 'menu') { showOverlay(true); return true; }
        if (k === 'info') { if (overlay) hideOverlay(); else showOverlay(false); return true; }
        if (k === 'back') { if (overlay) { hideOverlay(); return true; } close(); return true; }
        return false;
      }
      // films, series, catch-up
      if (k === 'play') { P.resume(); return true; }
      if (k === 'pause') { P.pause(); return true; }
      if (k === 'playpause') { P.toggle(); return true; }
      if (k === 'stop') { close(); return true; }
      if (k === 'ff') { jump(30000); return true; }
      if (k === 'rw') { jump(-30000); return true; }
      if (k === 'nexttrack' || k === 'chup') { episode(1); return true; }
      if (k === 'prevtrack' || k === 'chdown') { episode(-1); return true; }
      if (ctrlGroup.active) {
        // paused: the buttons stay on screen, so Back leaves the player (it did nothing before)
        if (k === 'back') { if (P.state === 'paused') close(); else hideOverlay(); return true; }
        armHide();
        if (k === 'up') { ctrlGroup.blur(); return true; }
        ctrlGroup.key(k);
        return true;
      }
      if (k === 'left') { jump(-10000); return true; }
      if (k === 'right') { jump(10000); return true; }
      if (k === 'ok' || k === 'down' || k === 'longok' || k === 'menu') { showOverlay(true); return true; }
      if (k === 'up' || k === 'info') { if (overlay) hideOverlay(); else showOverlay(false); return true; }
      if (k === 'back') { if (overlay && P.state !== 'paused') { hideOverlay(); return true; } close(); return true; }
      return false;
    }

    // watch time for the statistics and the home row "for this time of day"
    var watchT = setInterval(function () { if (a && started && P.state === 'playing') FA.Usage.watch(Store.profileId, a.id, req, 30000, false); }, 30000);
    var clockT = setInterval(function () { if (overlay) { tickClock(); if (!isLive && !seekPending) drawSeek(P.time(), P.duration()); } }, 1000);
    // the app goes to the background (Home, Source, TV off): the position first, the player suspends after
    function onVis() { if (document.hidden) saveResume(true); }
    var screen = {
      el: el, isPlayer: true,
      show: function () {
        S.keepPlayback = false;
        document.body.classList.add('playing');
        P.on('state', onState); P.on('error', onError); P.on('time', onTime); P.on('subtitle', onSub); P.on('ready', drawTech);
        // a channel marked as not working: another version of it instead (setting "alternative")
        if (isLive && a && vis && Store.s.brokenMode === 'alt' && FA.Broken.isBroken(a.id, req.liveId) && queue[qi]) {
          var alt = FA.Alternatives.find(vis.allLive(), queue[qi]).filter(function (x) { return !FA.Broken.isBroken(a.id, x.id); })[0];
          if (alt) { var i2 = queue.indexOf(alt); if (i2 < 0) { queue = queue.concat([alt]); i2 = queue.length - 1; } qi = i2; req = FA.Repo.playLive(a, alt); }
        }
        start(req);
        showOverlay(false);
        saveT = setInterval(function () { saveResume(false); }, 10000);
        document.addEventListener('visibilitychange', onVis);
      },
      hide: function () {
        document.body.classList.remove('playing');
        P.off('state', onState); P.off('error', onError); P.off('time', onTime); P.off('subtitle', onSub); P.off('ready', drawTech);
        document.removeEventListener('visibilitychange', onVis);
        clearInterval(saveT);
        saveResume(true);
      },
      destroy: function () { clearInterval(watchT); clearInterval(clockT); clearInterval(saveT); clearTimeout(hideT); document.removeEventListener('visibilitychange', onVis); },
      refocus: function () { if (ctrlGroup.active) ctrlGroup.focus(); },
      key: key
    };
    return screen;
  };
})(typeof window !== 'undefined' ? window : global);
