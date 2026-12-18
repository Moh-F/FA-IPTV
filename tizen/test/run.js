#!/usr/bin/env node
/*
 * Unit tests for the pure modules, ported 1:1 from the Android tests (app/src/test) so both apps
 * produce the same urls, ids and parses. Run: node tizen/test/run.js
 */
'use strict';
var path = require('path');
var fs = require('fs');
var zlib = require('zlib');

global.window = undefined;
global.nacl = require(path.join(__dirname, '..', 'js', 'nacl.js'));
['util', 'i18n', 'log', 'store', 'inflate', 'net', 'xtream', 'm3u', 'catchup', 'xmltv', 'langfilter', 'saver', 'health', 'netcheck', 'subs', 'crypto', 'cloud', 'sync', 'theme', 'ota', 'license', 'applock'].forEach(function (m) {
  require(path.join(__dirname, '..', 'js', m + '.js'));
});
var FA = global.FA;

var failed = 0, passed = 0;
function eq(a, b, msg) {
  var ja = JSON.stringify(a), jb = JSON.stringify(b);
  if (ja !== jb) { failed++; console.error('FAIL ' + msg + '\n   got:      ' + ja + '\n   expected: ' + jb); } else passed++;
}
function ok(v, msg) { eq(!!v, true, msg); }
function test(name, fn) { try { fn(); } catch (e) { failed++; console.error('FAIL ' + name + ': ' + (e && e.stack || e)); } }

// ---------------------------------------------------------------- app lock (AppLockMathTest.kt)
test('app lock rules', function () {
  var A = FA.AppLock, M = A.M, S = FA.Store;
  var w = []; for (var i = 0; i <= 12; i++) w.push(M.waitSeconds(i));
  eq(w, [0, 0, 0, 0, 0, 30, 60, 120, 240, 480, 900, 900, 900], 'waiting after wrong tries');
  eq(M.graceMs(0), 10000, 'immediately = 10 s grace');
  eq(M.graceMs(5), 300000, '5 min');
  var keep = { pinHash: S.s.pinHash, appLock: S.s.appLock };
  S.update({ pinHash: '', appLock: 'pin' });
  ok(!A.enabled(), 'no PIN = no lock');
  S.setPin('2468');
  ok(A.enabled(), 'PIN + pin kind = lock');
  S.update({ appLockFails: 0, appLockUntil: 0 });
  for (var j = 0; j < 4; j++) ok(!A.check('0000'), 'wrong ' + j);
  eq(S.s.appLockUntil, 0, 'four wrong tries are free');
  ok(!A.check('0000'), 'fifth wrong');
  ok(S.s.appLockUntil > FA.U.now() + 25000, 'then a wait');
  ok(!A.check('2468'), 'right PIN refused while waiting');
  S.update({ appLockUntil: 0 });
  ok(A.check('2468'), 'right PIN after the wait');
  eq(S.s.appLockFails, 0, 'counter reset');
  ok(!FA.Sync.SHARED.appLock && !FA.Sync.SHARED.appLockAfter, 'never synced');
  S.update(keep);
});

// ---------------------------------------------------------------- app licence (LicenseTest.kt, dashboard/test/license.test.js)
test('licence token and rules', function () {
  var L = FA.Lic, U = FA.U, nc = require('crypto');
  var kp = nc.generateKeyPairSync('ed25519');
  var pub = kp.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64');
  var fp = L.hashId('duid:TEST-DUID');
  eq(fp, nc.createHash('sha256').update('fa-iptv-lic-v1:duid:TEST-DUID').digest('hex'), 'fingerprint = sha256(salt + id)');
  eq(L.pubId('a46e5d2b' + fp.slice(8)), 'FA-A46E-5D2B', 'public id');
  var now = 1765400000000, D = 86400000;
  // signed the way the server does it (WebCrypto Ed25519 over the JSON text)
  function tok(p) { var text = Buffer.from(JSON.stringify(p)); return text.toString('base64url') + '.' + nc.sign(null, text, kp.privateKey).toString('base64url'); }
  var p = { v: 1, app: 'fa-iptv', fp: fp, pub: L.pubId(fp), st: 'trial', exp: now + 7 * D, grace: 7 * D, iat: now, off: now + 14 * D, plan: null, feats: [], key: null };
  var got = L.verify(tok(p), fp, pub);
  eq(got && got.st, 'trial', 'valid token');
  eq(L.verify(tok(p), L.hashId('duid:OTHER'), pub), null, 'token of another TV');
  var parts = tok(p).split('.'), fake = JSON.parse(Buffer.from(parts[0], 'base64url')); fake.st = 'active';
  eq(L.verify(Buffer.from(JSON.stringify(fake)).toString('base64url') + '.' + parts[1], fp, pub), null, 'changed payload');
  eq(L.verify(tok(p), fp, ''), null, 'no public key');
  var dd = function (q, n, seen, first) { var r = L.decide(q, n, seen || 0, first || 0); return [r.st, r.canPlay, r.days]; };
  eq(dd(p, now + D), ['trial', true, 6], 'trial running');
  eq(dd(p, now + 8 * D), ['expired', false, 0], 'trial over');
  eq(dd(p, now - 30 * D), ['trial', true, 7], 'clock turned back: server time counts');
  eq(dd(p, now + 15 * D), ['needcheck', false, 0], 'offline too long');
  var a = U.extend({}, p, { st: 'active', exp: now + 30 * D, off: now + 60 * D });
  eq(dd(a, now + 31 * D), ['grace', true, 6], 'grace after the end');
  eq(dd(a, now + 38 * D), ['expired', false, 0], 'grace over');
  eq(dd(U.extend({}, p, { st: 'off' }), now + 100 * D), ['off', true, 0], 'system off');
  eq(dd(U.extend({}, p, { st: 'blocked' }), now), ['blocked', false, 0], 'blocked');
  eq(dd(null, now, 0, now - D), ['unknown', true, 0], 'never checked, new install');
  eq(dd(null, now, 0, now - 4 * D), ['needcheck', false, 0], 'never checked for days');
});

// ---------------------------------------------------------------- connection check (NetMathTest.kt)
test('net check', function () {
  var M = FA.NetCheck.M;
  // months and days left: same vectors as NetMathTest.left (Android)
  var now = 1797163200000; // 2026-12-13 12:00 UTC
  eq(M.left(now, 1804507200000), [2, 23], 'left: 2 months 23 days');
  eq(M.left(1801353600000, 1803859200000), [1, 1], 'left: Jan 31 to Mar 1');
  eq(M.left(now, 1797181200000), [0, 0], 'left: 5 hours');
  eq(M.left(now, 1797246000000), [0, 0], 'left: 23 hours');
  eq(M.left(now, 1828699200000), [12, 0], 'left: one year');
  eq(M.left(now, now), null, 'left: over');
  eq(M.left(now, now - 1), null, 'left: over (past)');
  var s = M.stats([20, null, 40, 30]);
  eq([s.sent, s.ok, s.minMs, s.avgMs, s.jitterMs, s.lossPct], [4, 3, 20, 30, 15, 25], 'stats');
  var none = M.stats([null, null]);
  eq([none.ok, none.lossPct], [0, 100], 'stats none');
  eq(M.stats([55]).jitterMs, 0, 'jitter one');
  eq(M.level(M.stats([20, 25, 22])), 'ok', 'level ok');
  eq(M.level(M.stats([20, null, 22, 21, 20])), 'slow', 'level loss');
  eq(M.level(M.stats([320, 330])), 'slow', 'level avg');
  eq(M.level(M.stats([20, 300, 20])), 'slow', 'level jitter');
  eq(M.level(M.stats([20, null])), 'bad', 'level half lost');
  eq(M.level(M.stats([900, 950])), 'bad', 'level very slow');
  eq(M.level(M.stats([null, null, null])), 'down', 'level down');
  eq(M.mbps(10000000, 10000), 8, 'mbps');
  eq(M.mbps(5, 0), 0, 'mbps 0');
  eq([M.verdict(25), M.verdict(12), M.verdict(5), M.verdict(3), M.verdict(1)], ['4k', 'fhd', 'hd', 'sd', 'low'], 'verdict');
  eq([M.fmt(8), M.fmt(12.34), M.fmt(152.6)], ['8.0', '12.3', '153'], 'fmt');
  eq(M.cause(false, 'ok', 'ok'), 'offline', 'cause offline');
  eq(M.cause(true, 'down', ''), 'no_internet', 'cause no internet');
  eq(M.cause(true, 'ok', 'down'), 'server_down', 'cause server');
  eq(M.cause(true, '', 'down'), 'server_down', 'cause server unknown internet');
  eq(M.cause(true, 'ok', 'ok', 'auth'), 'server_login', 'cause login');
  eq(M.cause(true, 'slow', 'slow'), 'internet_slow', 'cause internet slow');
  eq(M.cause(true, 'ok', 'bad'), 'server_slow', 'cause server slow');
  eq([M.cause(true, 'ok', 'ok'), M.cause(true, '', '')], ['', ''], 'cause none');
  eq(M.origin('http://h.tv:8080/get.php?username=a'), 'http://h.tv:8080/', 'origin');
  eq(M.origin(' https://x.org'), 'https://x.org/', 'origin trim');
  eq(M.origin('file:list.m3u'), '', 'origin file');
});

// ---------------------------------------------------------------- catch-up / Xtream (CatchUpXtreamTest.kt)
var start = 1705348800000, end = start + 3600000, now = start + 7200000;

test('xtream timeshift url', function () {
  eq(FA.CatchUp.xtream('http://h:80', 'u', 'p', '42', start, end, 'Europe/Berlin'), 'http://h:80/timeshift/u/p/60/2024-01-15:21-00/42.ts', 'xtream url');
});
test('placeholders', function () {
  eq(FA.CatchUp.fill('?utc={utc}&end=${end}&d={duration}&m={duration:60}&t={Y}-{m}-{d}T{H}:{M}', start, end, now, 'UTC'),
    '?utc=1705348800&end=1705352400&d=3600&m=60&t=2024-01-15T20:00', 'fill');
  eq(FA.CatchUp.fill('{utc:YmdHMS}', start, end, now, 'UTC'), '20240115200000', 'fill fmt');
});
test('m3u flavours', function () {
  var ch = { id: '1', num: 1, name: 'x', url: 'http://h/ch/index.m3u8', catchup: 'flussonic', catchupSource: '' };
  eq(FA.CatchUp.m3u(ch, start, end, now), 'http://h/ch/index-1705348800-3600.m3u8', 'flussonic');
  eq(FA.CatchUp.m3u(FA.U.extend({}, ch, { url: 'http://h/live.ts', catchup: 'shift' }), start, end, now), 'http://h/live.ts?utc=1705348800&lutc=1705356000', 'shift');
  eq(FA.CatchUp.m3u(FA.U.extend({}, ch, { url: 'http://h/a.m3u8?x=1', catchup: 'append', catchupSource: '&start={utc}' }), start, end, now), 'http://h/a.m3u8?x=1&start=1705348800', 'append');
  eq(FA.CatchUp.m3u(FA.U.extend({}, ch, { url: 'http://h:8080/live/u/p/77.ts', catchup: '' }), start, end, now, 'UTC'), 'http://h:8080/timeshift/u/p/60/2024-01-15:20-00/77.ts', 'xc');
});
test('normalize server and get.php', function () {
  eq(FA.Xtream.normalizeServer('host:8080/'), 'http://host:8080', 'norm1');
  eq(FA.Xtream.normalizeServer('https://h.tv/player_api.php?username=a'), 'https://h.tv', 'norm2');
  var c = FA.Xtream.fromM3uLink('http://h.tv:8080/get.php?username=ab&password=c%40d&type=m3u_plus&output=ts');
  eq(c, { server: 'http://h.tv:8080', user: 'ab', pass: 'c@d' }, 'get.php');
  eq(FA.Xtream.fromM3uLink('http://h.tv/list.m3u'), null, 'not get.php');
});
test('lenient xtream json', function () {
  var live = FA.Xtream.Parse.live('[{"num":1,"name":" A ","stream_id":12,"stream_icon":null,"category_id":"3","tv_archive":1,"tv_archive_duration":"5"},{"name":"bad"}]');
  eq(live.length, 1, 'live size'); eq(live[0].name, 'A', 'name'); eq(live[0].id, '12', 'id'); eq(live[0].archiveDays, 5, 'archive'); eq(live[0].logo, '', 'logo');
  var login = FA.Xtream.Parse.login('{"user_info":{"auth":1,"status":"Active","exp_date":"1735689600","max_connections":"2"},"server_info":{"timezone":"Europe/Berlin"}}');
  ok(login.auth, 'auth'); eq(login.expires, 1735689600000, 'expires'); eq(login.maxConnections, 2, 'max');
});
test('series info object and array', function () {
  var o = FA.Xtream.Parse.seriesInfo('{"info":{"plot":"P","backdrop_path":["http://b.jpg"]},"episodes":{"1":[{"id":"5","episode_num":2,"title":"E2","container_extension":"mkv"},{"id":"4","episode_num":1,"title":"E1"}]}}');
  eq(o.backdrop, 'http://b.jpg', 'backdrop');
  eq(o.seasons[1].map(function (e) { return e.id; }), ['4', '5'], 'order');
  var a = FA.Xtream.Parse.seriesInfo('{"info":{},"episodes":[[{"id":"9","episode_num":1,"season":1}]]}');
  eq(a.seasons[1][0].id, '9', 'array form');
});
test('epg base64', function () {
  var t = FA.Xtream.Parse.epg('{"epg_listings":[{"title":"2KfZhNij2K7YqNin2LE=","description":"","start_timestamp":"100","stop_timestamp":"200","has_archive":1}]}');
  eq(t[0].title, 'الأخبار', 'arabic title');
  eq(t[0].start, 100000, 'start'); ok(t[0].hasArchive, 'archive');
  eq(FA.Xtream.Parse.b64('plain text!'), 'plain text!', 'plain');
  var z = FA.Xtream.Parse.epg('{"epg_listings":[{"title":"QQ==","start":"2024-01-15 21:00:00","end":"2024-01-15 22:00:00"}]}', 'Europe/Berlin');
  eq(z[0].start, start, 'zoned start (no timestamps)');
});

// ---------------------------------------------------------------- M3U (M3uParserTest.kt)
var sample = [
  '#EXTM3U url-tvg="http://epg.example/guide.xml.gz"',
  '#EXTINF:-1 tvg-id="aljazeera.qa" tvg-name="Al Jazeera" tvg-logo="http://l/aj.png" group-title="News" catchup="default" catchup-days="3" catchup-source="?utc={utc}&dur={duration}",Al Jazeera, HD',
  '#EXTVLCOPT:http-user-agent=MyUA/1.0',
  'http://s.example/live/u/p/1001.ts',
  '#EXTINF:-1 tvg-logo="http://l/m.jpg" group-title="Movies 2024",The Movie (2024)',
  'http://s.example/movie/u/p/55.mkv',
  '#EXTINF:-1 group-title="Drama",Big Show S01 E02',
  'http://s.example/series/u/p/900.mp4',
  '#EXTINF:-1 group-title="Drama",Big Show S01E01',
  'http://s.example/series/u/p/899.mp4',
  '#EXTINF:-1,No Group Channel',
  'http://other.example/stream.m3u8'
].join('\n');
var lib = FA.M3u.parse(sample, 'acc', 1000);

test('m3u', function () {
  eq(lib.epgUrl, 'http://epg.example/guide.xml.gz', 'epg url');
  eq(lib.live.length, 2, 'live count');
  var aj = lib.live[0];
  eq(aj.name, 'Al Jazeera, HD', 'name'); eq(aj.epgId, 'aljazeera.qa', 'epgId'); eq(aj.categoryId, 'News', 'cat');
  eq(aj.archiveDays, 3, 'archive'); eq(aj.userAgent, 'MyUA/1.0', 'ua'); eq(lib.live[1].categoryId, '—', 'no group');
  eq(lib.movies.length, 1, 'movies'); eq(lib.movies[0].ext, 'mkv', 'ext');
  eq(lib.series.length, 1, 'series'); eq(lib.series[0].name, 'Big Show', 'series name');
  eq(lib.m3uEpisodes[lib.series[0].id].map(function (e) { return e.episode; }), [1, 2], 'episode order');
  var again = FA.M3u.parse(sample, 'acc', 2000);
  eq(again.live.map(function (x) { return x.id; }), lib.live.map(function (x) { return x.id; }), 'stable ids');
  var e = FA.M3u.episodeName('Show Name - S02E10 - Title');
  eq([e.series, e.season, e.episode], ['Show Name', 2, 10], 'episode name');
  eq(FA.M3u.episodeName('Just a movie'), null, 'no episode');
  eq(FA.M3u.displayName('#EXTINF:-1 tvg-name="a,b" group-title="x,y",Name'), 'Name', 'display name');
  ok('tvg-id' in FA.M3u.attrs('#EXTINF:-1 TVG-ID="X"'), 'attr lower case');
  // Same id as the Android app: "l" + Integer.toHexString("News|Al Jazeera, HD|aljazeera.qa".hashCode())
  eq(FA.M3u.stableId('l', 'a'), 'l61', 'java hash');
});

// ---------------------------------------------------------------- language filter (LangFilterTest.kt)
test('lang filter', function () {
  eq(FA.LangFilter.code('AR | MBC 1 HD'), 'AR', 'ar');
  eq(FA.LangFilter.code('[DE] Das Erste'), 'DE', 'de');
  eq(FA.LangFilter.code('EN: BBC One'), 'EN', 'en');
  eq(FA.LangFilter.code('Arabic Movies'), 'AR', 'word');
  eq(FA.LangFilter.code('HD | Something'), null, 'stop');
  eq(FA.LangFilter.code('Sky Sport'), null, 'none');
});

// ---------------------------------------------------------------- XMLTV + gzip
test('xmltv', function () {
  eq(FA.Xmltv.time('20240115210000 +0100'), start, 'time');
  var xml = '<?xml version="1.0"?><tv><programme start="20240115200000 +0000" stop="20240115210000 +0000" channel="News.QA">' +
    '<title lang="ar">A &amp; B</title><desc>D</desc></programme>' +
    '<programme start="20240115200000 +0000" stop="20240115210000 +0000" channel="other"><title>X</title></programme></tv>';
  var r = FA.Xmltv.parse(xml, ['news.qa'], 0, 2e12);
  eq(Object.keys(r), ['news.qa'], 'only wanted');
  eq(r['news.qa'][0].title, 'A & B', 'title decoded');
  var gz = new Uint8Array(zlib.gzipSync(Buffer.from(xml + xml.repeat(50), 'utf8')));
  var back = FA.Inflate.utf8(FA.Inflate.gunzip(gz));
  eq(back.length, (xml + xml.repeat(50)).length, 'gunzip length');
  var big = Buffer.alloc(200000); for (var i = 0; i < big.length; i++) big[i] = (i * 7919) % 251;
  var raw = new Uint8Array(zlib.deflateRawSync(big, { level: 9 }));
  eq(Buffer.from(FA.Inflate.inflate(raw)).equals(big), true, 'inflate binary');
  var stored = new Uint8Array(zlib.deflateRawSync(Buffer.from('hello'), { level: 0 }));
  eq(FA.Inflate.utf8(FA.Inflate.inflate(stored)), 'hello', 'stored block');
});

// ---------------------------------------------------------------- search normalisation, redaction, PIN hash
test('norm / redact / hash', function () {
  eq(FA.U.norm('أحمد المدرسة'), FA.U.norm('احمد المدرسه'), 'arabic norm');
  eq(FA.U.norm('Café'), 'cafe', 'latin accents');
  eq(FA.Log.Redact.text('http://h/live/user1/pass1/12.ts password=abc me@x.de 10.0.0.1'), 'http://h/live/<u>/<p>/12.ts password=<redacted> <email> <ip>', 'redact');
  eq(FA.Store.sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'sha256');
  eq(FA.Store.sha256('عربي'), require('crypto').createHash('sha256').update('عربي').digest('hex'), 'sha256 utf8');
});

test('sun, prayer page, hijri, dates', function () {
  // Berlin, 21 June 2024: sunrise ~02:43 UTC, sunset ~19:33 UTC (±3 min)
  var x = FA.Sun.times(Date.UTC(2024, 5, 21, 12), 52.52, 13.40);
  ok(Math.abs(x[0] - Date.UTC(2024, 5, 21, 2, 43)) < 4 * 60000, 'sunrise ' + new Date(x[0]).toISOString());
  ok(Math.abs(x[1] - Date.UTC(2024, 5, 21, 19, 33)) < 4 * 60000, 'sunset ' + new Date(x[1]).toISOString());
  ok(FA.Sun.isNight(Date.UTC(2024, 5, 21, 23), 52.52, 13.40), 'night');
  ok(!FA.Sun.isNight(Date.UTC(2024, 5, 21, 12), 52.52, 13.40), 'day');
  eq(FA.SaverData.parseMawaqit('x {"times":["05:40","12:31","14:50","16:40","18:20"],"shuruq":"07:51"} y'), ['05:40', '07:51', '12:31', '14:50', '16:40', '18:20'], 'mawaqit');
  eq(FA.SaverData.parseMawaqit('<html>no data</html>'), null, 'mawaqit none');
  FA.I18n.set('en');
  // tabular Hijri (Node may have Intl calendars; the fallback is checked through a day where both agree within a day)
  ok(/14\d\d/.test(FA.SaverData.hijri(Date.UTC(2026, 11, 1, 12))), 'hijri year ' + FA.SaverData.hijri(Date.UTC(2026, 11, 1, 12)));
  eq(FA.U.fmtDate(new Date(2026, 10, 30, 12).getTime(), 'short'), '30.11.2026', 'short date');
  eq(FA.U.fmtDate(new Date(2026, 10, 30, 12).getTime(), 'long'), 'Monday, 30. November 2026', 'long date');
  eq(FA.U.clock(new Date(2026, 10, 30, 9, 5, 7).getTime(), true, true), '09:05:07', 'clock secs');
  eq(FA.U.clock(new Date(2026, 10, 30, 21, 5, 7).getTime(), false, true), '9:05:07 PM', 'clock 12h secs');
});

test('sun place: chosen city, else internet address, else time zone', function () {
  var S = FA.Store.s, keep = [S.sunLat, S.sunLon, S.sunCity, S.sunIp];
  S.sunLat = 999; S.sunLon = 999; S.sunCity = ''; S.sunIp = null;
  ok(FA.Sun.auto(), 'auto by default');
  eq(FA.Sun.placeName(), '', 'no name from the time zone');
  S.sunIp = { lat: 49.234, lon: 6.997, city: 'Saarbrücken', at: 1 };
  eq(FA.Sun.place(), [49.234, 6.997], 'from the internet address');
  eq(FA.Sun.placeName(), 'Saarbrücken', 'its city');
  S.sunLat = 33.5138; S.sunLon = 36.2765; S.sunCity = 'Damascus';
  ok(!FA.Sun.auto(), 'chosen place');
  eq(FA.Sun.place(), [33.5138, 36.2765], 'chosen city wins');
  eq(FA.Sun.placeName(), 'Damascus', 'chosen name');
  S.sunCity = '';
  eq(FA.Sun.placeName(), '', 'coordinates have no name');
  S.sunLat = 999; S.sunIp = { lat: 999, lon: 6, city: 'x' };
  eq(FA.Sun.placeName(), '', 'broken cache ignored');
  eq(FA.Sun.parseSearch('{"results":[{"name":"Damascus","latitude":33.5102,"longitude":36.29128,"country":"Syria","admin1":"Damascus Governorate"},' +
    '{"name":"Damascus","latitude":39.16,"longitude":-77.2,"country":"United States","admin1":"Maryland"},{"name":"bad","latitude":200,"longitude":1}]}'),
    [{ name: 'Damascus', where: 'Damascus Governorate, Syria', lat: 33.5102, lon: 36.2913 }, { name: 'Damascus', where: 'Maryland, United States', lat: 39.16, lon: -77.2 }], 'geocoding');
  eq(FA.Sun.parseSearch('{"generationtime_ms":0.2}'), [], 'nothing found');
  S.sunLat = keep[0]; S.sunLon = keep[1]; S.sunCity = keep[2]; S.sunIp = keep[3];
});

test('subtitles: srt / vtt, cue at time, query', function () {
  var srt = '\uFEFF1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>Hello</i>\r\nworld\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,250\r\nمرحبا &amp; أهلاً\r\n';
  var c = FA.Subs.parse(srt);
  eq(c.length, 2, 'cues'); eq(c[0], { s: 1500, e: 3000, text: 'Hello\nworld' }, 'cue 1'); eq(c[1].text, 'مرحبا & أهلاً', 'entities');
  eq(FA.Subs.at(c, 2000), 'Hello\nworld', 'at'); eq(FA.Subs.at(c, 3500), '', 'gap'); eq(FA.Subs.at(c, 5000), 'مرحبا & أهلاً', 'at 2');
  var v = FA.Subs.parse('WEBVTT\n\n01:02.5 --> 01:04.000 align:start\nHi');
  eq(v, [{ s: 62500, e: 64000, text: 'Hi' }], 'vtt short');
  eq(FA.Subs.query('EN | The Matrix (1999) [FHD]', ''), { q: 'The Matrix', year: '1999', season: null, episode: null }, 'film query');
  eq(FA.Subs.query('Dark', 'S02 E05 · Episode'), { q: 'Dark', year: '', season: 2, episode: 5 }, 'episode query');
});

test('alternatives and quality score', function () {
  eq(FA.Alternatives.base('AR | MBC 1 FHD'), 'mbc 1', 'base');
  eq(FA.Alternatives.base('MBC 1 (Backup) HD'), 'mbc 1', 'base 2');
  var all = [{ id: '1', name: 'AR | MBC 1 FHD' }, { id: '2', name: 'MBC 1 SD' }, { id: '3', name: 'MBC 1 HD' }, { id: '4', name: 'MBC 2 HD' }];
  eq(FA.Alternatives.find(all, all[0]).map(function (x) { return x.id; }), ['3', '2'], 'find by rank');
  eq(FA.Quality.score('live:none'), 50, 'unknown score');
  FA.Quality.started('live:q', 1000); FA.Quality.started('live:q', 1000);
  ok(FA.Quality.score('live:q') > 90, 'good score');
  FA.Quality.failed('live:x'); eq(FA.Quality.score('live:x'), 40, 'failed score');
});

// ---------------------------------------------------------------- sync (SyncTest.kt) + interop with the Android format
test('sync merge like Android', function () {
  var Y = FA.Sync;
  function acc(id, name, t) { return { id: id, name: name, type: 'XTREAM', updated: t }; }
  function res(k, pos, t) { return { key: k, accountId: 'a', kind: 'MOVIE', title: k, posMs: pos, durMs: 1000, updated: t }; }
  var m = Y.merge({ accounts: [acc('1', 'old', 1), acc('2', 'keep', 1)], at: 10 }, { accounts: [acc('1', 'new', 5)], tomb: { 'acc:2': 3 }, at: 11 });
  eq(m.accounts.map(function (a) { return a.name; }), ['new'], 'newer account wins, delete sticks');
  var p = { id: 'p', name: 'Me', updated: 1 };
  var x = { favLists: [{ id: 'l1', name: 'News', accountId: 'a', items: ['live:1'], updated: 5 }], resume: { m1: res('m1', 100, 5) }, updated: 5 };
  var y = { favLists: [{ id: 'l1', name: 'News', accountId: 'a', items: ['live:1', 'live:2'], updated: 9 }, { id: 'l2', name: 'Kids', accountId: 'a', items: [], updated: 2 }],
    resume: { m1: res('m1', 50, 2), m2: res('m2', 10, 3) }, updated: 3 };
  var pd = Y.merge({ profiles: [p], pdata: { p: x } }, { profiles: [p], pdata: { p: y } }).pdata.p;
  eq(pd.favLists.map(function (l) { return l.id; }), ['l1', 'l2'], 'lists by id');
  eq(pd.favLists[0].items, ['live:1', 'live:2'], 'newer list');
  eq(pd.resume.m1.posMs, 100, 'newer resume');
  eq(Object.keys(pd.resume).sort(), ['m1', 'm2'], 'resume keys');
  var del = Y.merge({ profiles: [{ id: 'p', name: 'Me' }], pdata: { p: { favLists: [{ id: 'l1', name: 'A', accountId: 'a', items: [], updated: 1 }] } } }, { profiles: [{ id: 'p', name: 'Me' }], tomb: { 'fav:l1': 2 } });
  eq(del.pdata.p.favLists.length, 0, 'deleted list removed');
  eq(Y.merge({ settings: 'A', settingsAt: 10 }, { settings: 'B', settingsAt: 20 }).settings, 'B', 'newer settings a,b');
  eq(Y.merge({ settings: 'B', settingsAt: 20 }, { settings: 'A', settingsAt: 10 }).settings, 'B', 'newer settings b,a');
  var old = Y.merge({ tomb: { 'acc:x': 1 }, at: 100 * 86400000 }, { at: 0 });
  eq(old.tomb, {}, 'tombstones older than 90 days dropped');
});
test('sync shape, colours, settings, key, encryption', function () {
  var Y = FA.Sync, C = require('crypto');
  var e = Y.exportDoc({ accounts: [{ id: 'a', name: 'n', type: 'M3U', maxConnections: '2', expires: '17', extra: 1 }], profiles: [{ id: 'p', name: 'x', color: 1 }], pdata: { p: { resume: { k: { key: 'k', posMs: 1.7 } } } } });
  eq([e.accounts[0].maxConnections, e.accounts[0].expires, e.accounts[0].server, e.accounts[0].extra], [2, 17, '', 1], 'account types');
  eq(e.profiles[0].color, 0xFF38BDF8 | 0, 'colour index → ARGB int');
  eq(Y.importProfile(e.profiles[0]).color, 1, 'ARGB int → colour index');
  eq([e.pdata.p.resume.k.posMs, e.pdata.p.resume.k.title, e.pdata.p.favLists], [1, '', []], 'resume fields');
  ok(Y.same({ at: 1, accounts: [{ id: 'a', type: 'XTREAM', tvOnly: 1 }] }, { at: 2, accounts: [{ id: 'a', type: 'XTREAM' }] }), 'extra TV fields do not count');
  var raw = '{"theme":"system","palette":"gold","vlcKeys":["a"],"sunLat":999.0,"infoTop":false}';
  var s = FA.U.extend({}, FA.Store.DEFAULTS, { palette: 'gold', theme: 'dark', infoTop: false });
  var out = JSON.parse(Y.settingsJson(s, raw));
  eq([out.vlcKeys, out.theme, out.syncPass, out.lang], [['a'], 'system', undefined, undefined], 'phone-only settings kept, device keys not sent');
  eq(Y.settingsJson(FA.U.extend({}, s, Y.settingsPatch(out ? JSON.stringify(out) : raw)), JSON.stringify(out)), JSON.stringify(out), 'same values → same text (no ping-pong)');
  eq(JSON.parse(Y.settingsJson(FA.U.extend({}, s, { subSize: 30 }), raw)).subSize, 30, 'changed value sent');
  var patch = Y.settingsPatch('{"theme":"system","palette":"pink","infoSize":"l","subSize":28,"ghToken":"x","textSize":"huge"}', ['navy', 'gold']);
  eq(patch, { theme: 'dark', subSize: 28, infoSize: 'l' }, 'patch: known keys and values only');
  var offS = FA.U.extend({}, s, { subSize: 30, syncOff: ['subSize'] });
  eq(JSON.parse(Y.settingsJson(offS, '{"subSize":24,"infoSize":"m"}')).subSize, 24, 'setting kept on this TV: the others keep their value');
  eq(Y.settingsPatch('{"subSize":28,"infoSize":"l"}', null, ['subSize']), { infoSize: 'l' }, 'setting kept on this TV: not taken from others');
  // the online page /m (and Android) switch the server protection on: same key on both apps
  eq(Y.settingsPatch('{"srvLock":true,"pinHash":"ab12"}'), { pinHash: 'ab12', srvLock: true }, 'server protection is synced');
  eq(JSON.parse(Y.settingsJson(FA.U.extend({}, s, { srvLock: true }), '')).srvLock, true, 'server protection goes out');
  eq(Y.repoName('https://github.com/Moh-F/sync.git'), 'Moh-F/sync', 'repo name from link');
  var key = Buffer.from('Moh-F/sync\ntok\npass phrase').toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  eq(Y.parseKey(key), { repo: 'Moh-F/sync', token: 'tok', pass: 'pass phrase' }, 'restore key of the Android app');
  eq(Y.parseKey(Y.restoreKeyOf('a/b', 't', 'pässwörd')).pass, 'pässwörd', 'restore key round trip');
  eq(Y.parseKey('nonsense'), null, 'bad key');
  eq(FA.Crypto.pbkdf2('password', 'salt', 1, 32).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''), '120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b', 'pbkdf2 vector (SyncTest.kt)');
  // a file written like the Android app (javax.crypto AES/GCM) opens here, and ours opens there
  var doc = { v: 1, accounts: [{ id: '1', name: 'عربي', type: 'XTREAM', updated: 1 }], at: 1 };
  var k = C.pbkdf2Sync('correct horse', 'fa-iptv-sync-v1', 60000, 32, 'sha256'), iv = C.randomBytes(12);
  var ci = C.createCipheriv('aes-256-gcm', k, iv), ct = Buffer.concat([ci.update(JSON.stringify(doc)), ci.final()]);
  var blob = Array.prototype.slice.call(Buffer.concat([Buffer.from([1]), iv, ct, ci.getAuthTag()]));
  eq(Y.open(blob, 'correct horse').accounts[0].name, 'عربي', 'opens an Android file');
  var mine = Buffer.from(Y.seal(doc, 'correct horse'));
  var de = C.createDecipheriv('aes-256-gcm', k, mine.slice(1, 13)); de.setAuthTag(mine.slice(mine.length - 16));
  eq(JSON.parse(Buffer.concat([de.update(mine.slice(13, mine.length - 16)), de.final()]).toString()).accounts[0].name, 'عربي', 'Android opens ours');
  var wrong = false; try { Y.open(blob, 'wrong pass!'); } catch (x) { wrong = true; }
  ok(wrong, 'wrong pass phrase fails');
});

// ---------------------------------------------------------------- symbols the TV can draw
test('every symbol in the TV texts is in the symbol fonts (no empty boxes on Tizen 3.0)', function () {
  var dir = path.join(__dirname, '..');
  var css = fs.readFileSync(path.join(dir, 'css', 'app.css'), 'utf8'), covered = {};
  (css.match(/unicode-range:[^;]+/g) || []).forEach(function (r) { r.replace(/U\+([0-9A-F]+)/g, function (m, x) { covered[parseInt(x, 16)] = 1; }); });
  ok(/body \{ font-family: 'FASym', 'FAEmoji'/.test(css), 'symbol fonts first in the body font');
  var missing = {};
  fs.readdirSync(path.join(dir, 'js')).forEach(function (f) {
    if (!/\.js$/.test(f) || /^(qrcode|nacl)\.js$/.test(f)) return;
    var text = fs.readFileSync(path.join(dir, 'js', f), 'utf8');
    for (var i = 0; i < text.length; i++) {
      var c = text.codePointAt(i);
      if (c > 0xFFFF) i++;
      // symbols (arrows, dingbats, shapes, emoji); punctuation such as · • … « » is in every font
      if (c >= 0x2190 && /\p{S}/u.test(String.fromCodePoint(c)) && !covered[c]) missing[String.fromCodePoint(c) + ' U+' + c.toString(16).toUpperCase() + ' (' + f + ')'] = 1;
    }
  });
  eq(Object.keys(missing), [], 'symbols without a glyph on the TV: add them in tools/symbol-font.py');
});

// ---------------------------------------------------------------- code fields (CodeMaskTest.kt, dashboard pages)
test('code mask: characters, length, dashes, shape', function () {
  var M = FA.CodeMask;
  eq(M.format(M.link, '12a3 4-56789'), '1234-5678', 'link: digits only, 8, dash');
  eq(M.format(M.link, '1234'), '1234', 'no dash before the next character');
  eq(M.format(M.link, '12345'), '1234-5', 'dash appears with the 5th digit');
  eq(M.rest(M.link, '1234'), '-____', 'the rest of the shape is shown');
  eq(M.rest(M.link, ''), '____-____', 'empty field shows the whole shape');
  eq(M.format(M.sync, 'abcd efgh jkmn pqrs tu'), 'ABCD-EFGH-JKMN-PQRS', 'sync: upper case, 16');
  eq(M.format(M.sync, 'a0b1o'), 'AB', 'sync: 0 / 1 / O never appear in a sync code');
  eq(M.format(M.voucher, 'ab12-cd34-ef56'), 'AB12-CD34-EF56', 'voucher');
  eq(M.format(M.voucher, 'iloU'), '110V', 'voucher: I/L → 1, O → 0, U → V like the server');
  eq(M.format(M.lickey, 'x'.repeat(20)), 'XXXX-XXXX-XXXX-XXXX', 'licence key: 16');
  eq(M.format(M.pin, '12a34567890'), '12345678', 'pin: digits, no dashes');
  eq(M.caret(M.link, 4), 4, 'caret after 4 digits stays before the dash');
  eq(M.caret(M.link, 5), 6, 'caret after 5 digits is behind the dash');
  ok(M.done(M.link, '1234-5678') && !M.done(M.link, '1234-567'), 'complete or not');
  eq(M.template(M.voucher), '____-____-____', 'template');
});

test('cloud: codes, ids, encryption like the Android app and the phone page', function () {
  var K = FA.Cloud, C = require('crypto');
  var code = K.newCode();
  ok(/^[2-9A-HJ-NP-Z]{4}(-[2-9A-HJ-NP-Z]{4}){3}$/.test(code), 'sync code format ' + code);
  ok(K.newCode() !== code, 'codes are random');
  eq(K.normCode(' abcd efgh-jkmn_pqrs '), 'ABCD-EFGH-JKMN-PQRS', 'typed code → one form');
  eq(K.normCode('my own pass phrase'), 'my own pass phrase', 'own pass phrase stays as typed');
  ok(K.isSyncCode('abcdefghjkmnpqrs') && !K.isSyncCode('abcd'), 'is a sync code');
  eq(K.normLink('k7p4 qx2z'), 'K7P4-QX2Z', 'link code of an older version (letters)');
  eq(K.normLink('K7P4-QX2'), '', 'short link code refused');
  eq(K.normLink(' 0123 4567 '), '0123-4567', 'link code: 8 digits');
  for (var li0 = 0; li0 < 200; li0++) { var lc = K.newLinkCode(); if (!/^[0-9]{4}-[0-9]{4}$/.test(lc)) { ok(false, 'link code format ' + lc); break; } }
  ok(true, 'link codes are 8 digits');
  eq(K.deviceLabel('3b9c2d7e'), 'FA-3B9C-2D7E', 'device number (same as Android)');
  eq(K.deviceLabel('3b9c-2d7e-ffff'), 'FA-3B9C-2D7E', 'device number: 8 characters');
  var key = C.pbkdf2Sync('ABCD-EFGH-JKMN-PQRS', 'fa-iptv-sync-v1', 60000, 32, 'sha256');
  eq(K.vaultId('ABCD-EFGH-JKMN-PQRS'), C.createHash('sha256').update(Buffer.concat([key, Buffer.from('|fa-iptv-vault-v1')])).digest('hex'), 'vault id (Cloud.kt)');
  var li = K.linkIds('k7p4-qx2z');
  eq(li.id, C.createHash('sha256').update('fa-link-v1:K7P4QX2Z').digest('hex'), 'link relay id');
  eq(K.hex(li.key), C.createHash('sha256').update('fa-link-key-v1:K7P4QX2Z').digest('hex'), 'link key');
  // what the phone page sends (WebCrypto AES-GCM, same layout) opens here
  var pk = C.randomBytes(32), iv = C.randomBytes(12);
  var ci = C.createCipheriv('aes-256-gcm', pk, iv), ct = Buffer.concat([ci.update(JSON.stringify({ t: 'xtream', server: 'http://h:8080', user: 'عربي' })), ci.final()]);
  var b64 = Buffer.concat([Buffer.from([1]), iv, ct, ci.getAuthTag()]).toString('base64');
  eq(K.open(b64, Array.prototype.slice.call(pk)).user, 'عربي', 'phone page message opens');
  eq(K.open(K.seal({ code: code }, li.key), li.key).code, code, 'link message round trip');
  var ses = K.phoneSession('ar');
  ok(/\/p#[0-9a-f]{32}\.[A-Za-z0-9_-]{43}\.ar$/.test(ses.url), 'phone link ' + ses.url);
});

test('cloud sync: two TVs, conflict, link', function () {
  // fake server: the same rules as dashboard/src/sync.js
  var vault = global.__vault = {}, relay = {}, calls = [];
  FA.DASH_URL = 'https://x.test';
  FA.Net.request = function (url, o) {
    var m = url.replace(/[?&]_=\d+/, '').match(/^https:\/\/x\.test(\/v1\/(vault|relay)\/([^/?]+))(\/days)?/);
    var method = (o && o.method) || 'GET', b = o && o.body ? JSON.parse(o.body) : null;
    calls.push(method + ' ' + (m ? m[2] : url));
    function err(code, body) { var e = new FA.Net.HttpError(code); e.body = body ? JSON.stringify(body) : ''; return Promise.reject(e); }
    if (m && m[2] === 'vault') {
      var v = vault[m[3]];
      if (method === 'GET') return v ? Promise.resolve(JSON.stringify(v)) : err(404);
      var race = global.__vaultRace;
      if (race && race.id === m[3]) { global.__vaultRace = null; v = vault[m[3]] = { rev: v.rev + 1, at: Date.now(), data: race.data }; calls.push('race'); }
      if ((v ? v.rev : 0) !== b.rev) return err(409, v);
      vault[m[3]] = { rev: b.rev + 1, at: Date.now(), data: b.data };
      return Promise.resolve(JSON.stringify({ rev: b.rev + 1 }));
    }
    if (m && m[2] === 'relay') {
      if (method === 'PUT') { if (relay[m[3]]) return err(409); relay[m[3]] = b.data; return Promise.resolve('{"ok":true}'); }
      var d = relay[m[3]]; delete relay[m[3]];
      return Promise.resolve(d ? JSON.stringify({ data: d }) : '');
    }
    return err(404);
  };
  return null;
});

test('silent update: newest TV release, update file check', function () {
  var O = FA.Ota;
  eq(O.versionBuild('1.10.3'), 11003, 'build number like tools/build.js');
  var rel = [
    { tag_name: 'v1.11.0', assets: [{ name: 'tizen-ota.json', browser_download_url: 'https://x/android' }] },
    { tag_name: 'tizen-v1.6.0', draft: true, assets: [{ name: 'tizen-ota.json', browser_download_url: 'https://x/draft' }] },
    { tag_name: 'tizen-v1.5.0', assets: [{ name: 'FA.wgt' }, { name: 'tizen-ota.json', browser_download_url: 'https://x/150' }] },
    { tag_name: 'tizen-v1.5.1', assets: [{ name: 'FA.wgt' }] },
    { tag_name: 'tizen-v1.4.0', assets: [{ name: 'tizen-ota.json', browser_download_url: 'https://x/140' }] }
  ];
  eq(O.pick(rel), { version: '1.5.0', build: 10500, url: 'https://x/150' }, 'newest with an update file, no drafts, no Android');
  eq(O.pick([]), null, 'nothing');
  var want = { version: '1.5.0', build: 10500 };
  var f = { version: '1.5.0', build: 10500, shell: 1, js: 'FA.VERSION=1', css: 'a{}', jsLen: 12, cssLen: 3 };
  eq(O.validate(f, want, 1).jsLen, 12, 'valid file');
  function bad(o, shell, msg) { var threw = false; try { O.validate(o, want, shell); } catch (e) { threw = true; } ok(threw, msg); }
  bad(FA.U.extend({}, f, { jsLen: 13 }), 1, 'cut off');
  bad(FA.U.extend({}, f, { shell: 2 }), 1, 'needs a new loader');
  bad(FA.U.extend({}, f, { build: 10600 }), 1, 'other version');
  bad(null, 1, 'empty');
  ok(!O.enabled(), 'off outside the installed package');
});
test('strings complete', function () {
  var file = path.join(__dirname, '..', 'js', 'strings.js');
  if (!fs.existsSync(file)) return;
  require(file);
  var S = global.FA.STRINGS;
  var extra = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'strings-extra.json'), 'utf8'));
  Object.keys(extra).forEach(function (k) { ['ar', 'en', 'de'].forEach(function (l) { ok(S[l][k], 'string ' + l + ':' + k); }); });
  // every key used in the code exists in English
  var used = {};
  fs.readdirSync(path.join(__dirname, '..', 'js')).forEach(function (f) {
    if (!/\.js$/.test(f) || f === 'strings.js') return;
    var src = fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
    var rx = /\bt\('([a-z0-9_]+)'\s*[,)]/g, m;
    while ((m = rx.exec(src))) used[m[1]] = f;
  });
  Object.keys(used).forEach(function (k) { ok(S.en[k] != null, 'missing string "' + k + '" used in ' + used[k]); });
});

// ---------------------------------------------------------------- readability (same palettes as Android Theme.kt)
function lum(h) {
  return [0, 2, 4].map(function (i) { var x = parseInt(h.substr(i, 2), 16) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); })
    .reduce(function (s, x, i) { return s + x * [0.2126, 0.7152, 0.0722][i]; }, 0);
}
function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
test('every palette is readable (WCAG AAA text, AA accents)', function () {
  FA.Theme.palettes.forEach(function (p) {
    [true, false].forEach(function (dark) {
      var c = FA.Theme.colorsOf(p, dark), m = p + (dark ? ' dark' : ' light');
      ['bg', 'surface', 'container', 'high'].forEach(function (b) {
        ok(contrast(c.on, c[b]) >= 7, m + ': text on ' + b + ' ' + contrast(c.on, c[b]).toFixed(1));
        ok(contrast(c.onVar, c[b]) >= 7, m + ': secondary text on ' + b + ' ' + contrast(c.onVar, c[b]).toFixed(1));
      });
      ok(contrast(c.onPrimary, c.primary) >= 4.5, m + ': text on focus colour ' + contrast(c.onPrimary, c.primary).toFixed(1));
      if (dark) ok(contrast(c.primary, c.high) >= 4.5, m + ': accent text ' + contrast(c.primary, c.high).toFixed(1));
    });
  });
});
test('secondary text is never faded with opacity', function () {
  var css = fs.readFileSync(path.join(__dirname, '..', 'css', 'app.css'), 'utf8');
  ['.muted', '.ch-row .now', '.set-row .hint', '.g-p .tm', '.st-tile .k'].forEach(function (sel) {
    var rx = new RegExp(sel.replace(/\./g, '\\.') + '\\s*\\{[^}]*opacity', 'm');
    ok(!rx.test(css), sel + ' has no opacity');
  });
});


// ---------------------------------------------------------------- async: cloud sync against the fake server above
function later(name, fn) { return fn().then(null, function (e) { failed++; console.error('FAIL ' + name + ': ' + (e && e.stack || e)); }); }
var Y = FA.Sync, K = FA.Cloud, Store = FA.Store;
function vaultDoc(id, pass) { return Y.open(FA.Crypto.fromBase64(global.__vault[id].data), pass); }
later('cloud sync flow', function () {
  Store.init();
  Y.init();
  var code = Store.s.syncPass;
  ok(K.isSyncCode(code), 'first start creates a sync code');
  ok(Y.cloudOn(), 'cloud sync on by default');
  var id = K.vaultId(code);
  return Y.now(false).then(function (r) {
    ok(r, 'pristine sync ok');
    ok(!global.__vault[id], 'nothing uploaded while there is nothing of the user');
    Store.saveAccount({ id: 'a1', name: 'Living room', type: 'XTREAM', server: 'http://h', username: 'u', password: 'p' });
    return Y.now(false);
  }).then(function () {
    eq(vaultDoc(id, code).accounts.map(function (a) { return a.id; }), ['a1'], 'first server uploaded');
    // another device wrote in between: our write gets 409, we merge and write again
    var other = Y.merge(vaultDoc(id, code), { accounts: [{ id: 'b1', name: 'Bedroom', type: 'M3U', m3uUrl: 'http://m', updated: Date.now() + 5 }], at: Date.now() });
    global.__vaultRace = { id: id, data: FA.Crypto.toBase64(Y.seal(other, code)) };  // lands between our read and our write
    Store.saveAccount({ id: 'a2', name: 'Second', type: 'XTREAM', server: 'http://h2', username: 'u', password: 'p' });
    return Y.now(false);
  }).then(function (r) {
    ok(r, 'sync after a conflict: ' + Y.status);
    ok(global.__vaultRace === null, 'the conflict happened');
    eq(vaultDoc(id, code).accounts.map(function (a) { return a.id; }).sort(), ['a1', 'a2', 'b1'], 'nothing lost: both devices in the cloud');
    eq(Store.data.accounts.map(function (a) { return a.id; }).sort(), ['a1', 'a2', 'b1'], 'and here');
    // link a new device: it shows a code, this one sends the sync code
    return Y.sendLink('k7p4 qx2z');
  }).then(function (err) {
    eq(err, null, 'link sent');
    var ids = K.linkIds('K7P4-QX2Z');
    return K.relayGet(ids.id).then(function (data) {
      eq(K.open(data, ids.key), { t: 'sync', code: code }, 'new device reads the sync code');
      return K.relayGet(ids.id);
    });
  }).then(function (again) {
    eq(again, null, 'read once');
    // this device joins another code that has its own data: both are merged into that one
    var code2 = K.newCode(), id2 = K.vaultId(code2);
    global.__vault[id2] = { rev: 4, data: FA.Crypto.toBase64(Y.seal(Y.exportDoc({ accounts: [{ id: 'c1', name: 'Office', type: 'XTREAM', updated: 1 }], at: 1 }), code2)) };
    return Y.link(code2.toLowerCase().replace(/-/g, ' ')).then(function (err) {
      eq(err, null, 'joined: ' + err);
      eq(Store.s.syncPass, code2, 'code taken in its written form');
      eq(vaultDoc(id2, code2).accounts.map(function (a) { return a.id; }).sort(), ['a1', 'a2', 'b1', 'c1'], 'merged into the joined code');
    });
  }).then(function () {
    // upgrade from an own pass phrase: the old vault points to the new code, and a second device on the phrase follows
    var old = 'our family phrase', oid = K.vaultId(old);
    global.__vault[oid] = { rev: 2, data: FA.Crypto.toBase64(Y.seal(Y.exportDoc({ accounts: [{ id: 'd1', name: 'Kitchen', type: 'XTREAM', updated: 2 }], at: 2 }), old)) };
    Store.update({ syncPass: old });
    return Y.newCode().then(function (err) {
      eq(err, null, 'upgraded: ' + err);
      var code3 = Store.s.syncPass;
      ok(K.isSyncCode(code3), 'now a sync code');
      eq(vaultDoc(oid, old).moved, code3, 'old vault points to the new code');
      ok(vaultDoc(K.vaultId(code3), code3).accounts.some(function (a) { return a.id === 'd1'; }), 'data of the phrase in the new code');
      Store.update({ syncPass: old }); // a second device, still on the phrase
      return Y.now(true).then(function () {
        eq(Store.s.syncPass, code3, 'second device follows the same code');
        Store.update({ syncPass: old });
        return Y.newCode();
      }).then(function (err2) {
        eq(err2, null, 'upgrade on a device whose phrase was already upgraded');
        eq(Store.s.syncPass, code3, 'takes the same code, no second one');
        var before = global.__vault[K.vaultId(code3)].data;
        return Y.newCode().then(function () {
          ok(Store.s.syncPass !== code3, 'change code: a new one');
          eq(vaultDoc(K.vaultId(code3), code3).moved, '', 'change code does not tell the old vault the new code');
          ok(before, 'old code vault existed');
        });
      });
    });
  });
}).then(function () {
  console.log(passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
});

