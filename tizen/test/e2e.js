#!/usr/bin/env node
/*
 * Drives the app in desktop Chromium with remote-control keys against test/mock-server.js and saves screenshots.
 * Run: node tizen/test/mock-server.js video.mp4 &  then  node tizen/test/e2e.js [outDir]
 * Fails on any JavaScript error.
 */
'use strict';
var path = require('path');
var fs = require('fs');
var chromium = require('playwright').chromium;

var OUT = process.argv[2] || path.join(__dirname, '..', '..', 'dist', 'screens');
var BASE = process.env.BASE || 'http://localhost:8099/';
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

(async function () {
  var browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  var page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  var errors = [];
  // never ping the real developer dashboard from tests
  await page.route(/\/v1\//, function (route) { route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: '{}' }); });
  // screen saver data: fixed answers instead of the real services
  await page.route(/open-meteo\.com/, function (route) { route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ current: { temperature_2m: 7.4, weather_code: 3 }, daily: { weather_code: [3, 61], temperature_2m_max: [9.1, 8], temperature_2m_min: [2.2, 3] } }) }); });
  await page.route(/aladhan\.com/, function (route) { route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ data: { timings: { Fajr: '06:01', Sunrise: '07:52', Dhuhr: '12:10', Asr: '14:10', Maghrib: '16:22', Isha: '18:05' } } }) }); });
  // OpenSubtitles: one hit, one download
  await page.route(/api\.opensubtitles\.com\/api\/v1\/subtitles/, function (route) { route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ data: [{ attributes: { language: 'ar', release: 'Test.Movie.2020.1080p', download_count: 1234, files: [{ file_id: 77, file_name: 'x.srt' }] } }] }) }); });
  await page.route(/api\.opensubtitles\.com\/api\/v1\/download/, function (route) { route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: JSON.stringify({ link: 'https://dl.opensubtitles.test/77.srt', remaining: 19 }) }); });
  await page.route(/dl\.opensubtitles\.test/, function (route) { route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: '1\n00:00:00,000 --> 01:00:00,000\nترجمة من الإنترنت\nSubtitle from the internet\n' }); });
  // connection check: the app pings the internet from the start; never the real services from tests
  // place for the sun times: the app's server answers with the city of the internet address, Open-Meteo finds cities by name
  await page.route(/\/v1\/geo/, function (route) { route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ city: 'Saarbrücken', region: 'Saarland', country: 'DE', lat: 49.234, lon: 6.997, tz: 'Europe/Berlin' }) }); });
  await page.route(/geocoding-api\.open-meteo\.com/, function (route) { route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ results: [{ name: 'Damascus', latitude: 33.5102, longitude: 36.2913, country: 'Syria', admin1: 'Damascus Governorate' }, { name: 'Damascus', latitude: 39.16, longitude: -77.2, country: 'United States', admin1: 'Maryland' }] }) }); });
  await page.route(/generate_204/, function (route) { route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' }); });
  page.on('pageerror', function (e) { errors.push(e.message); console.error('PAGE ERROR', e.message); });
  page.on('console', function (m) { if (m.type() === 'error' && !/webapis|Failed to load resource/.test(m.text())) { errors.push(m.text()); console.error('CONSOLE', m.text()); } });
  async function key(k, times, wait) {
    for (var i = 0; i < (times || 1); i++) { await page.keyboard.press(k); await page.waitForTimeout(wait || 140); }
  }
  async function shot(name, wait) {
    await page.waitForTimeout(wait || 500);
    await page.screenshot({ path: path.join(OUT, name + '.png') });
    console.log('shot ' + name);
  }
  async function type(text) { await key('Enter'); await page.keyboard.type(text, { delay: 5 }); await key('Enter'); }

  await page.goto(BASE);
  await page.evaluate(function () { localStorage.clear(); });
  await page.goto(BASE);
  await page.waitForTimeout(300);
  await shot('01-splash', 100);
  await page.waitForTimeout(1500);
  await shot('02-welcome');

  // add Xtream account
  await key('Enter');
  await page.waitForTimeout(400);
  await type('localhost:8099');
  await key('ArrowDown'); await type('demo');
  await key('ArrowDown'); await type('demo');
  await shot('03-account');
  // to the "Sign in" button
  for (var i = 0; i < 6; i++) {
    var isSave = await page.evaluate(function () { var sc = document.getElementById('screens'); var top = sc.lastElementChild; var f = top && top.querySelector('.focus'); return !!f && f.classList.contains('primary'); });
    if (isSave) break;
    await key('ArrowDown');
  }
  await key('Enter');
  await page.waitForTimeout(2500);
  await shot('04-home');

  // live tab (side bar in the Android order: Home, Search, Live, …)
  await key('ArrowLeft');
  await key('ArrowDown', 2);
  await shot('05-sidebar', 300);
  await key('Enter');
  await page.waitForTimeout(700);
  await key('ArrowDown', 2);
  await page.waitForTimeout(1500);
  await shot('06-live');
  // long names scroll while focused, in their own reading direction: Arabic to the right, Latin to the left
  async function marqueeOf() {
    return page.evaluate(function () {
      var r = document.querySelector('.ch-row.focus .name > span');
      var m = r && /translateX\((-?[\d.]+)px\)/.exec(r.style.transform || '');
      return { text: r ? r.textContent : '', x: m ? +m[1] : 0, clipped: r ? r.scrollWidth > r.parentNode.clientWidth : false };
    });
  }
  var mqAr = await marqueeOf();
  if (!(mqAr.x > 0)) throw new Error('Arabic name does not scroll to the right: ' + JSON.stringify(mqAr));
  await shot('06b-live-marquee-ar', 2500);
  await key('ArrowDown', 4);
  await page.waitForTimeout(1300);
  var mqEn = await marqueeOf();
  if (!(mqEn.x < 0) || mqEn.text.indexOf('beIN') !== 0) throw new Error('Latin name does not scroll to the left: ' + JSON.stringify(mqEn));
  await shot('06c-live-marquee-en', 2500);
  await key('ArrowUp', 4);
  await page.waitForTimeout(600);
  await key('ArrowRight');
  await page.waitForTimeout(800);
  await shot('07-live-epg');
  await key('Escape');
  // long press = menu
  await page.keyboard.down('Enter'); await page.waitForTimeout(700); await page.keyboard.up('Enter');
  await shot('08-channel-menu');
  await key('Escape');
  await key('Enter');
  await page.waitForTimeout(1800);
  await shot('09-player-live');
  await key('Enter');
  await shot('10-player-live-buttons');
  await key('Escape'); await key('ArrowRight');
  await shot('11-player-channel-list');
  await key('Escape');
  await key('Escape');
  await page.waitForTimeout(800);
  await shot('12-back-to-live');
  // programme guide grid (Guide / green key), move through time and channels, programme actions
  await page.evaluate(function () { FA.UI.key('guide'); });
  await page.waitForTimeout(1500);
  await shot('12b-guide-grid');
  await key('ArrowDown', 2); await key('ArrowRight', 2);
  await page.waitForTimeout(600);
  await shot('12c-guide-moved');
  await page.evaluate(function () { FA.UI.key('longok'); });
  await shot('12d-programme-actions');
  await key('Escape');
  await key('Escape');
  await page.waitForTimeout(600);

  // Back on a page goes straight to Home (like the Android app)
  await key('Escape');
  await page.waitForTimeout(300);
  var backHome = await page.evaluate(function () { return FA.Screens.current.tab(); });
  if (backHome !== 'home') throw new Error('Back did not go to Home: ' + backHome);

  // movies
  await page.evaluate(function () { FA.Screens.current.go('movies', true); });
  await page.waitForTimeout(800);
  await shot('13-movies');
  await key('Enter');
  await page.waitForTimeout(800);
  await shot('14-movie-detail');
  await key('Enter');
  await page.waitForTimeout(2500);
  // subtitles from OpenSubtitles (blue key → "from the internet" → first hit)
  await page.evaluate(function () { FA.Store.update({ osApiKey: 'test-key' }); FA.UI.key('blue'); });
  await page.waitForTimeout(400);
  await key('ArrowDown'); await key('Enter');
  await page.waitForTimeout(900);
  await shot('15b-subtitles-online');
  await key('Enter');
  await page.waitForTimeout(1200);
  await shot('15c-subtitle-shown');
  if (!(await page.evaluate(function () { return /الإنترنت/.test(document.querySelector('.subs').textContent); }))) throw new Error('downloaded subtitle not shown');
  await key('ArrowRight', 3, 60);
  await shot('15-player-vod', 300);
  await page.waitForTimeout(1200);

  // Back while paused leaves the player (did nothing before)
  await page.evaluate(function () { FA.UI.key('pause'); });
  await page.waitForTimeout(400);
  await key('Escape');
  await page.waitForTimeout(500);
  if (await page.evaluate(function () { return !!FA.UI.top().isPlayer; })) throw new Error('Back while paused did not close the player');
  await key('Escape');
  await page.waitForTimeout(400);

  // series
  await page.evaluate(function () { FA.Screens.current.go('series', true); });
  await page.waitForTimeout(800);
  // ▲ from the first poster row reaches the sort button (was hidden under the clock / profile)
  await key('ArrowUp');
  var onSort = await page.evaluate(function () { var f = document.querySelector('.vod-sort.focus'); if (!f) return 'no focus'; var r = f.getBoundingClientRect(), tb = document.querySelector('.topbar').getBoundingClientRect(); return r.right <= tb.left || r.left >= tb.right ? 'ok' : 'covered'; });
  if (onSort !== 'ok') throw new Error('sort button: ' + onSort);
  await key('ArrowDown');
  await key('Enter');
  await page.waitForTimeout(1200);
  await shot('16-series-detail');
  // watch position between episodes: ◀ previous episode keeps where this one was, and both continue where they were left
  await page.evaluate(function () {
    var a = FA.Store.active(), s = FA.Repo.lib.raw.series[0];
    return FA.Repo.seriesInfo(a, s).then(function (si) {
      var all = [];
      Object.keys(si.seasons).sort(function (x, y) { return x - y; }).forEach(function (k) { all = all.concat(si.seasons[k]); });
      window.__eps = all.map(function (e) { return 'ep:' + e.id; });
      window.__all = all; window.__ser = s;
      FA.Screens.playEpisode(a, s, all, all[1]);
    });
  });
  var pl = function () { return page.evaluate(function () { return { key: FA.Player.req && FA.Player.req.key, t: FA.Player.time(), eps: window.__eps, r0: FA.Store.resume(window.__eps[0]), r1: FA.Store.resume(window.__eps[1]) }; }); };
  await page.waitForTimeout(2500);
  await page.evaluate(function () { FA.Player.seek(20000); });
  await page.waitForTimeout(1500);
  await page.evaluate(function () { FA.UI.key('prevtrack'); });
  await page.waitForTimeout(2500);
  var w = await pl();
  if (w.key !== w.eps[0]) throw new Error('previous episode not playing: ' + w.key);
  if (!w.r1 || w.r1.posMs < 19000) throw new Error('position of the episode left not saved: ' + JSON.stringify(w.r1));
  await page.evaluate(function () { FA.Player.seek(12000); });
  await page.waitForTimeout(1500);
  await page.evaluate(function () { FA.UI.key('nexttrack'); });
  await page.waitForTimeout(3000);
  w = await pl();
  if (w.key !== w.eps[1] || w.t < 19000) throw new Error('back to the episode: did not continue at its position: ' + JSON.stringify([w.key, w.t]));
  if (!w.r0 || w.r0.posMs < 11000) throw new Error('position of the previous episode not saved: ' + JSON.stringify(w.r0));
  await page.evaluate(function () { FA.UI.key('prevtrack'); });
  await page.waitForTimeout(3000);
  w = await pl();
  if (w.key !== w.eps[0] || w.t < 11000) throw new Error('previous episode started from the beginning: ' + JSON.stringify([w.key, w.t]));
  await shot('16b-episode-resume');
  // simple film / series buttons: previous, pause, +30 s, next, speed, "⋯" (the rest in a see-through menu)
  await page.evaluate(function () { FA.UI.key('ok'); });
  await page.waitForTimeout(400);
  var nb = await page.evaluate(function () { return document.querySelectorAll('.pl-bottom .ctrls .btn').length; });
  if (nb !== 6) throw new Error('film/series player should show 6 buttons, shows ' + nb);
  await shot('16c-player-simple-buttons');
  await page.evaluate(function () { var b = document.querySelectorAll('.pl-bottom .ctrls .btn'); b[b.length - 1]._ok(); });
  await page.waitForTimeout(400);
  var menu = await page.evaluate(function () { var m = document.querySelector('.menu.glass'); return m ? m.querySelectorAll('.menu-item').length : 0; });
  if (menu < 5) throw new Error('"more" menu missing or empty: ' + menu);
  await shot('16d-player-more-menu');
  await key('Escape');
  await page.waitForTimeout(300);
  // a position is saved at once, also in the first seconds of a new episode
  await page.evaluate(function () { FA.Store.clearResume(window.__eps[1]); FA.UI.key('nexttrack'); });
  await page.waitForTimeout(5000);
  w = await pl();
  if (!w.r1 || w.r1.posMs < 1000 || w.r1.posMs > 9000) throw new Error('early position not saved at once: ' + JSON.stringify(w.r1));
  await page.evaluate(function () { FA.UI.key('prevtrack'); });
  await page.waitForTimeout(2500);
  await page.evaluate(function () { FA.UI.key('stop'); });
  await page.waitForTimeout(500);
  w = await pl();
  if (!w.r0 || w.r0.posMs < 11000) throw new Error('position not kept on Stop: ' + JSON.stringify(w.r0));
  // a point a second before the end is kept and continued there (no "finished → from the start"), then the next episode follows
  await page.evaluate(function () {
    var a = FA.Store.active();
    FA.Store.saveResume({ key: window.__eps[2], accountId: a.id, kind: 'SERIES', title: 'x', posMs: 39000, durMs: 40000, seriesId: window.__ser.id, episodeId: window.__all[2].id });
    FA.Screens.playEpisode(a, window.__ser, window.__all, window.__all[2]);
  });
  await page.waitForTimeout(2500);
  var endW = await page.evaluate(function () { return { key: FA.Player.req && FA.Player.req.key, t: FA.Player.time(), st: FA.Player.state, next: !!document.querySelector('.next-ep'), e2: window.__eps[2], e3: window.__eps[3] }; });
  if (!(endW.next || endW.st === 'ended' || (endW.key === endW.e2 && endW.t >= 37000) || endW.key === endW.e3)) throw new Error('end point not continued: ' + JSON.stringify(endW));
  await page.evaluate(function () { FA.UI.key('stop'); });
  await page.waitForTimeout(400);
  await key('Escape');
  await page.waitForTimeout(300);

  // search
  await page.evaluate(function () { FA.Screens.current.go('search', true); });
  await page.waitForTimeout(300);
  await type('mbc');
  await page.waitForTimeout(800);
  await shot('17-search');

  // settings
  await key('Escape');
  await page.evaluate(function () { FA.Screens.current.go('settings', true); });
  await page.waitForTimeout(500);
  await shot('18-settings');
  await key('Enter');
  await page.waitForTimeout(400);
  await shot('18b-settings-general');
  // the cloud after a synced setting is a button: → reaches it, OK keeps that setting for this TV only, OK again syncs it
  for (var si = 0; si < 12 && !(await page.evaluate(function () { var c = document.querySelector('.set-row.focus'); return !!(c && c._tg); })); si++) await key('ArrowDown');
  await key('ArrowRight');
  await key('Enter');
  var offKey = await page.evaluate(function () { return (FA.Store.s.syncOff || [])[0] || ''; });
  if (!offKey) throw new Error('cloud button did not stop syncing');
  await shot('18f-settings-sync-off');
  await key('Enter');
  if (await page.evaluate(function () { return (FA.Store.s.syncOff || []).length; })) throw new Error('cloud button did not sync again');
  await key('ArrowLeft');
  // up / down must leave a row with a cloud (focus used to stay stuck on it: row._key held the setting's name)
  var rowIdx = function () { return page.evaluate(function () { var r = [].slice.call(document.querySelectorAll('.set-body .f')); return r.indexOf(document.querySelector('.set-body .f.focus')); }); };
  var before = await rowIdx();
  await key('ArrowDown');
  var after = await rowIdx();
  if (before < 0 || after <= before) throw new Error('down did not leave the synced row: ' + before + ' -> ' + after);
  await key('ArrowUp');
  if (await rowIdx() !== before) throw new Error('up did not come back to the synced row');
  await key('ArrowRight');
  await key('ArrowDown');
  if (await rowIdx() <= before) throw new Error('down did not leave the synced row with its cloud selected');
  await key('ArrowUp');
  // settings that can never sync show a device with a lock, not the struck cloud of a setting switched off by hand
  var marks = await page.evaluate(function () { return { never: document.querySelectorAll('.set-body .sync-ic.never').length, paused: document.querySelectorAll('.set-body .sync-ic.paused').length }; });
  if (!marks.never || marks.paused) throw new Error('device-only marks wrong: ' + JSON.stringify(marks));

  // error log: ▲ ▼ and CH+ / CH- move it (it was a fixed box with the last 60 lines that could not scroll)
  await page.evaluate(function () { for (var i = 0; i < 250; i++) FA.Log.i('test', 'line ' + i); FA.Screens.current.go('home', true); });
  await page.waitForTimeout(300);
  await page.evaluate(function () { FA.Screens.current.go('settings', true); });
  await page.waitForTimeout(400);
  for (var ti = 0; ti < 20 && !(await page.evaluate(function () { var c = document.querySelector('.set-topic.focus'); return !!(c && c.textContent.indexOf(FA.t('set_about')) >= 0); })); ti++) await key('ArrowDown');
  await key('Enter');
  for (var li = 0; li < 20 && !(await page.evaluate(function () { var c = document.querySelector('.set-row.focus'); return !!(c && c.textContent.indexOf(FA.t('set_log')) >= 0); })); li++) await key('ArrowDown');
  await key('Enter');
  await page.waitForTimeout(400);
  var logTop = function () { return page.evaluate(function () { var b = document.querySelector('.log-box'); return b ? [b.scrollTop, b.scrollHeight - b.clientHeight, b.textContent.split('\n').length] : null; }); };
  var lg0 = await logTop();
  if (!lg0 || lg0[1] <= 0 || lg0[0] < lg0[1] - 2 || lg0[2] < 250) throw new Error('error log does not open at the newest line with all lines: ' + JSON.stringify(lg0));
  await key('ArrowUp', 2);
  var lg1 = await logTop();
  if (!(lg1[0] < lg0[0])) throw new Error('up does not scroll the error log: ' + JSON.stringify([lg0, lg1]));
  await key('PageUp');
  var lg2 = await logTop();
  if (!(lg2[0] < lg1[0] - 300)) throw new Error('CH+ does not page the error log: ' + JSON.stringify([lg1, lg2]));
  await shot('18e-error-log');
  await key('PageDown', 3);
  if ((await logTop())[0] < lg0[1] - 2) throw new Error('CH- does not reach the end of the error log');
  await key('Escape');
  await page.waitForTimeout(300);
  // back to the first topic for the next steps
  await page.evaluate(function () { FA.Screens.current.go('home', true); });
  await page.waitForTimeout(300);
  await page.evaluate(function () { FA.Screens.current.go('settings', true); });
  await page.waitForTimeout(400);
  await key('ArrowUp', 20, 60);

  // place for sunrise / sunset: automatic from the internet address, or a city found by its name
  await page.evaluate(function () { FA.Store.update({ theme: 'sun' }); return FA.Sun.refreshIp(true); });
  var ipPlace = await page.evaluate(function () { return [FA.Sun.auto(), FA.Sun.placeName(), FA.Sun.place()]; });
  if (!ipPlace[0] || ipPlace[1] !== 'Saarbrücken' || ipPlace[2][0] !== 49.234) throw new Error('place from the internet address: ' + JSON.stringify(ipPlace));
  await page.evaluate(function () { FA.Screens.current.go('home', true); });
  await page.waitForTimeout(400);
  await page.evaluate(function () { FA.Screens.current.go('settings', true); });
  await page.waitForTimeout(400);
  await key('Enter');
  for (var pi = 0; pi < 8 && !(await page.evaluate(function () { var c = document.querySelector('.set-row.focus'); return !!(c && c.textContent.indexOf(FA.t('sun_place')) >= 0); })); pi++) await key('ArrowDown');
  await shot('18g-settings-sun-place-ip');
  await key('Enter');
  await page.waitForTimeout(300);
  if ((await page.evaluate(function () { return document.querySelectorAll('.menu .menu-item').length; })) !== 3) throw new Error('place menu should offer automatic / city / coordinates');
  await key('ArrowDown');
  await key('Enter');
  await page.waitForTimeout(300);
  await page.keyboard.type('Damascus', { delay: 5 });   // the prompt opens with the field already in typing mode
  await key('Enter');
  await key('ArrowDown');
  await key('Enter');
  await page.waitForTimeout(800);
  await shot('18h-settings-sun-city-results');
  await key('Enter');
  await page.waitForTimeout(300);
  var cityPlace = await page.evaluate(function () { var s = FA.Store.s; return [s.sunLat, s.sunLon, s.sunCity, FA.Sun.auto()]; });
  if (cityPlace[0] !== 33.5102 || cityPlace[2] !== 'Damascus' || cityPlace[3]) throw new Error('chosen city not saved: ' + JSON.stringify(cityPlace));
  await shot('18i-settings-sun-city');
  await page.evaluate(function () { FA.Store.update({ theme: 'dark', sunLat: 999, sunLon: 999, sunCity: '' }); });
  await key('Escape');

  // statistics (watch time of the plays above)
  await page.evaluate(function () { FA.UI.push(FA.Screens.stats()); });
  await shot('18d-statistics', 700);
  await key('Escape');
  // connection check: ping to the internet and the server, login state, speed tests, notice when the network drops
  await page.route(/speed\.cloudflare\.com/, function (route) { route.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'Access-Control-Allow-Origin': '*' }, body: Buffer.alloc(3000000, 7) }); });
  await page.evaluate(function () { FA.UI.push(FA.Screens.netCheck()); });
  await page.waitForFunction(function () { var a = FA.Store.active(); return !FA.NetCheck.checking && FA.NetCheck.internet && FA.NetCheck.servers[a.id]; }, null, { timeout: 30000 });
  var nc = await page.evaluate(function () { var a = FA.Store.active(), s = FA.NetCheck.servers[a.id]; return { internet: FA.NetCheck.internet, level: s.level, login: s.login, max: s.max, active: s.active }; });
  if (nc.internet !== 'ok' || nc.level === 'down' || nc.login || nc.max !== 2 || nc.active !== 0) throw new Error('connection check: ' + JSON.stringify(nc));
  await page.evaluate(function () { FA.NetCheck.speedInternet(); FA.NetCheck.speedServer(FA.Store.active()); });
  await page.waitForFunction(function () { var a = FA.Store.active(), sp = FA.NetCheck.speeds; return sp.internet && !sp.internet.running && sp[a.id] && !sp[a.id].running; }, null, { timeout: 40000 });
  var sp = await page.evaluate(function () { var a = FA.Store.active(); return [FA.NetCheck.speeds.internet, FA.NetCheck.speeds[a.id]]; });
  if (!(sp[0].mbps > 0) || sp[0].error || !(sp[1].mbps > 0) || sp[1].error) throw new Error('speed test: ' + JSON.stringify(sp));
  await key('ArrowDown', 2);
  await shot('18g-connection-check', 500);
  await key('Escape');
  // servers page: every card shows reachability, account state, connections, expiry (months and days) and list sizes; the selected one is framed
  await page.evaluate(function () {
    var a = FA.Store.active();
    FA.Store.saveAccount({ id: 'second', name: 'Second server', type: 'XTREAM', server: 'http://127.0.0.1:1', username: 'x', password: 'y', expires: 0 });
    if (FA.Store.s.activeAccount !== a.id) FA.Store.update({ activeAccount: a.id });
    FA.Screens.current.go('accounts', true);
  });
  await page.waitForFunction(function () { return FA.NetCheck.servers.second && !FA.NetCheck.checking; }, null, { timeout: 30000 });
  await page.waitForTimeout(500);
  var cards = await page.evaluate(function () { return [].map.call(document.querySelectorAll('.acc-card'), function (c) { return { sel: c.classList.contains('sel'), text: c.textContent }; }); });
  var T = await page.evaluate(function () { return { sel: FA.t('srv_selected'), on: FA.t('srv_online'), off: FA.t('srv_offline'), conns: FA.t('srv_conns', 0, 2), nl: FA.t('srv_not_loaded') }; });
  if (cards.length !== 2 || !cards[0].sel || cards[1].sel || cards[0].text.indexOf(T.sel) < 0 || cards[0].text.indexOf(T.on) < 0 || cards[0].text.indexOf(T.conns) < 0
    || cards[1].text.indexOf(T.off) < 0 || cards[1].text.indexOf(T.nl) < 0) throw new Error('servers page: ' + JSON.stringify(cards));
  await shot('18g2-servers', 300);
  await page.evaluate(function () { FA.Store.deleteAccount('second'); FA.Screens.current.go('home', true); });
  await page.context().setOffline(true);
  await page.waitForTimeout(4600);
  var banner = await page.evaluate(function () { var b = document.querySelector('.net-banner'); return b && b.style.display !== 'none' ? b.textContent : ''; });
  if (banner.indexOf(await page.evaluate(function () { return FA.t('net_offline'); })) < 0) throw new Error('no notice when the network drops: ' + banner);
  await shot('18h-network-lost', 300);
  await page.context().setOffline(false);
  await page.waitForTimeout(4600);
  if (await page.evaluate(function () { return FA.NetCheck.link.connected; }) !== true) throw new Error('network back not seen');
  // screen saver (any key closes it)
  await page.evaluate(function () { FA.Saver.open(); });
  await page.waitForTimeout(1200);
  await shot('18c-screen-saver');
  await key('ArrowDown');
  if (await page.evaluate(function () { return FA.Saver.isOpen(); })) throw new Error('screen saver did not close');

  // sync with the phone app: a GitHub file written like Android (profile "Phone", newer settings) is merged in,
  // and the upload opens with Node's AES-GCM (= javax.crypto on the phone)
  var C = require('crypto');
  var KEY = C.pbkdf2Sync('correct horse', 'fa-iptv-sync-v1', 60000, 32, 'sha256');
  function sealDoc(doc) { var iv = C.randomBytes(12), ci = C.createCipheriv('aes-256-gcm', KEY, iv); var ct = Buffer.concat([ci.update(JSON.stringify(doc)), ci.final()]); return Buffer.concat([Buffer.from([1]), iv, ct, ci.getAuthTag()]).toString('base64'); }
  function openDoc(b64) { var b = Buffer.from(b64, 'base64'), de = C.createDecipheriv('aes-256-gcm', KEY, b.slice(1, 13)); de.setAuthTag(b.slice(b.length - 16)); return JSON.parse(Buffer.concat([de.update(b.slice(13, b.length - 16)), de.final()]).toString()); }
  var future = Date.now() + 3600000;
  var phoneSettings = JSON.stringify({ theme: 'system', palette: 'navy', subSize: 34, vlcKeys: ['x'], sunLat: 999.0 });
  var remote = { v: 1, accounts: [], profiles: [{ id: 'phone', name: 'Phone', color: 0xFFF472B6 | 0, kids: false, pinHash: '', updated: future }],
    pdata: { phone: { favLists: [{ id: 'pl', name: 'Phone list', accountId: 'x', items: ['live:1'], updated: future }], recentLive: {}, resume: {}, locked: {}, custom: {}, allowed: {}, updated: future } },
    tomb: {}, at: future, settings: phoneSettings, settingsAt: future };
  var uploaded = null;
  var GH = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept', 'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS' };
  await page.route(/api\.github\.com\/repos\/o\/r/, function (route) {
    var r = route.request();
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: GH, body: '' });
    if (r.method() === 'PUT') { uploaded = JSON.parse(r.postData()); return route.fulfill({ status: 200, contentType: 'application/json', headers: GH, body: '{"content":{"sha":"s2"}}' }); }
    if (/\/commits/.test(r.url())) return route.fulfill({ status: 200, contentType: 'application/json', headers: GH, body: JSON.stringify([{ sha: 's1', commit: { committer: { date: '2026-11-30T20:00:00Z' } } }, { sha: 's0', commit: { committer: { date: '2026-11-28T08:00:00Z' } } }]) });
    return route.fulfill({ status: 200, contentType: 'application/json', headers: GH, body: JSON.stringify({ sha: 's1', content: sealDoc(remote) }) });
  });
  var synced = await page.evaluate(function () { FA.Store.update({ syncPass: 'correct horse', ghRepo: 'https://github.com/o/r', ghToken: 't' }); return FA.Sync.now(true).then(function (ok) { return { ok: ok, status: FA.Sync.status, profiles: FA.Store.profiles().map(function (p) { return p.name + ':' + p.color; }), subSize: FA.Store.s.subSize }; }); });
  if (!synced.ok) throw new Error('sync failed: ' + synced.status);
  if (synced.profiles.indexOf('Phone:2') < 0 || synced.subSize !== 34) throw new Error('remote data not merged: ' + JSON.stringify(synced));
  if (!uploaded || uploaded.sha !== 's1') throw new Error('no upload after the merge');
  var up = openDoc(uploaded.content);
  if (up.accounts.length !== 1 || up.profiles.length !== 2 || JSON.parse(up.settings).vlcKeys[0] !== 'x' || up.pdata.phone.favLists[0].name !== 'Phone list') throw new Error('upload does not hold both devices: ' + JSON.stringify(up).substring(0, 300));
  var backups = await page.evaluate(function () { return FA.Sync.backups().then(function (l) { return l.length; }); });
  if (backups !== 2) throw new Error('backups: ' + backups);
  await page.evaluate(function () { FA.Screens.current.go('settings', true); });
  await page.waitForTimeout(400);
  await key('ArrowDown', 7);
  await page.waitForTimeout(300);
  await shot('18e-settings-sync');
  await page.evaluate(function () { FA.Store.update({ subSize: 24 }); });

  // Arabic + light theme
  await page.evaluate(function () {
    FA.Store.update({ lang: 'ar' }); FA.I18n.set('ar'); FA.Theme.apply(); FA.Screens.current.reload();
  });
  await page.waitForTimeout(600);
  await shot('19-settings-ar');
  // a settings row with a hint longer than the row: one line, and it scrolls while focused
  await key('ArrowDown', 7); await key('ArrowLeft');
  async function hintState() {
    return page.evaluate(function () {
      var s = document.querySelector('.set-row.focus .hint > span');
      return s ? { over: s.scrollWidth - s.parentNode.clientWidth, tf: s.style.transform || '' } : { over: 0, tf: '' };
    });
  }
  var hs = await hintState();
  for (var hi = 0; hi < 20 && hs.over <= 4; hi++) { await key('ArrowUp'); hs = await hintState(); }
  if (hs.over > 4) {
    await page.waitForTimeout(1200);
    hs = await hintState();
    if (!/translateX\([\d.]+px\)/.test(hs.tf)) throw new Error('long Arabic hint does not scroll: ' + JSON.stringify(hs));
    await shot('19b-settings-hint-marquee-ar', 1800);
  } else console.log('no settings hint longer than its row (nothing to scroll)');
  await page.evaluate(function () { FA.Screens.current.go('live', true); });
  await page.waitForTimeout(1500);
  await shot('20-live-ar');
  // Arabic menus, Latin name: it starts at its own reading start (left) and moves to the left, never cut at the start
  await key('ArrowDown', 6);
  await page.waitForTimeout(300);
  var startGap = await page.evaluate(function () {
    var s = document.querySelector('.ch-row.focus .name > span');
    return s ? Math.round(s.getBoundingClientRect().left - s.parentNode.getBoundingClientRect().left) : 99;
  });
  if (Math.abs(startGap) > 2) throw new Error('Latin name in the Arabic list does not start at its left edge: ' + startGap);
  await page.waitForTimeout(1000);
  var mqEnAr = await marqueeOf();
  if (!(mqEnAr.x < 0) || mqEnAr.text.indexOf('beIN') !== 0) throw new Error('Latin name in the Arabic list does not scroll to the left: ' + JSON.stringify(mqEnAr));
  await shot('20b-live-ar-marquee-en', 2500);
  await key('ArrowUp', 6);
  await page.evaluate(function () { FA.Store.update({ theme: 'light', palette: 'ocean' }); });
  await page.evaluate(function () { FA.Screens.current.go('home', true); });
  await page.waitForTimeout(800);
  await shot('21-home-ar-light');
  // side bar in one press: the key towards the side bar at the start of any home row goes straight to the side bar
  // (it used to step down to the next row first when that row's first card was narrower), on the item of this page
  async function sideAfterKey(setup) {
    await page.evaluate(setup);
    await page.waitForTimeout(150);
    await key('ArrowRight'); // Arabic UI: the side bar is on the right
    return page.evaluate(function () { var f = document.querySelector('.side .side-item.focus'); return f ? (f._tab || 'profile') : null; });
  }
  var homeRows = await page.evaluate(function () { return document.querySelectorAll('.home .hrow').length; });
  if (homeRows < 2) throw new Error('home needs 2+ rows for the side bar test, has ' + homeRows);
  for (var hr = 0; hr < homeRows; hr++) {
    var sideTab = await sideAfterKey(new Function('FA.Screens.current.go("home", true); var g = FA.Screens.current.page().zones.cur; g.set(document.querySelectorAll(".home .hrow")[' + hr + '].querySelector(".f"));'));
    if (sideTab !== 'home') throw new Error('home row ' + hr + ': one key towards the side bar gave ' + sideTab);
  }
  // search: from the search field and from the first filter button
  var sideSearch = await sideAfterKey(function () { FA.Screens.current.go('search', true); });
  if (sideSearch !== 'search') throw new Error('search field: one key towards the side bar gave ' + sideSearch);
  sideSearch = await sideAfterKey(function () { FA.Screens.current.go('search', true); var z = FA.Screens.current.page().zones; z.cur.set(document.querySelector('.search-tabs .btn')); });
  if (sideSearch !== 'search') throw new Error('search tabs: one key towards the side bar gave ' + sideSearch);
  // inside a row the same key still moves card by card
  var stays = await page.evaluate(function () {
    FA.Screens.current.go('home', true);
    var row = [].filter.call(document.querySelectorAll('.home .hrow'), function (r) { return r.querySelectorAll('.f').length > 1; })[0];
    if (!row) return 'no row with 2 cards';
    var g = FA.Screens.current.page().zones.cur; g.set(row.querySelectorAll('.f')[1]);
    FA.UI.key('right');
    return g.cur === row.querySelectorAll('.f')[0] ? 'ok' : 'moved elsewhere';
  });
  if (stays !== 'ok') throw new Error('home row: right from the 2nd card: ' + stays);
  console.log('side bar in one key: ' + homeRows + ' home rows + search ok');
  // side bar never scrolls sideways: its hidden names were wider than the closed bar, so the focus code scrolled it
  // (Arabic: logo cut at the screen edge, icons moved towards it, the mark of the page hidden); on the page and on every item
  function sideOff(when) {
    return page.evaluate(function (when) {
      var side = document.querySelector('.side'), bad = [];
      if (side.scrollLeft !== 0 || side.scrollWidth > side.clientWidth) bad.push(when + ' scroll ' + side.scrollLeft + ' ' + side.scrollWidth + '/' + side.clientWidth);
      var s = side.getBoundingClientRect(), l = side.querySelector('.side-logo svg').getBoundingClientRect();
      if (l.right > s.right + 0.5 || l.left < s.left - 0.5) bad.push(when + ' logo ' + Math.round(l.left) + '-' + Math.round(l.right) + ' outside ' + Math.round(s.left) + '-' + Math.round(s.right));
      return bad.join('; ');
    }, when);
  }
  await page.evaluate(function () { FA.Screens.current.go('home', true); });
  await page.waitForTimeout(300);
  var sideScroll = await sideOff('page');
  await page.evaluate(function () { FA.Screens.current.focusSide(); });
  for (var si = 0; si < 9; si++) { await page.waitForTimeout(250); sideScroll += await sideOff('item ' + si); await key('ArrowDown'); }
  await key('ArrowLeft'); // Arabic: back to the page
  await page.waitForTimeout(300);
  sideScroll += await sideOff('back');
  if (sideScroll) throw new Error('side bar moved sideways: ' + sideScroll);
  console.log('side bar does not scroll sideways ok');
  await page.evaluate(function () { FA.Screens.current.go('home', true); });
  // info bar at the bottom, large, with seconds and the long date
  await page.evaluate(function () {
    FA.Store.update({ infoTop: false, infoSize: 'l', clockSeconds: true, dateFormat: 'long', theme: 'dark', palette: 'navy' });
    var ch = FA.Repo.lib.raw.live[0];
    FA.Screens.playLive(ch, FA.Repo.lib.raw.live.slice(0, 5), '');
  });
  await page.waitForTimeout(1500);
  await page.evaluate(function () { FA.UI.key('ok'); });
  await page.waitForTimeout(900);
  await shot('22-player-infobar-bottom-ar');
  if (await page.evaluate(function () { return getComputedStyle(document.querySelector('.ribbon')).visibility; }) !== 'hidden') throw new Error('version ribbon shown over the full-screen picture');
  // the clock keeps its place while zapping (programme lines come and go)
  var c1 = await page.evaluate(function () { var r = document.querySelector('.infobar .clock').getBoundingClientRect(); return Math.round(r.right) + ',' + Math.round(r.top); });
  await page.evaluate(function () { FA.UI.key('down'); });
  await page.waitForTimeout(150);
  await shot('23-zapping-cover');
  var c2 = await page.evaluate(function () { var r = document.querySelector('.infobar .clock').getBoundingClientRect(); return Math.round(r.right) + ',' + Math.round(r.top); });
  if (c1 !== c2) throw new Error('clock moved while zapping: ' + c1 + ' → ' + c2);

  await browser.close();
  if (errors.length) { console.error(errors.length + ' JavaScript errors'); process.exit(1); }
  console.log('e2e ok, screenshots in ' + OUT);
})().catch(function (e) { console.error(e); process.exit(1); });
