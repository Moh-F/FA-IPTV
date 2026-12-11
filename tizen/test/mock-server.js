#!/usr/bin/env node
/*
 * Development server: serves the Tizen app at http://localhost:8099/ and a fake Xtream Codes panel
 * (server http://localhost:8099, user "demo", password "demo") with Arabic/English/German groups, EPG with
 * catch-up, films and series. Streams return VIDEO (an .mp4 path) so the desktop browser can play them.
 * Run: node tizen/test/mock-server.js [/path/to/test.mp4]
 */
'use strict';
var http = require('http');
var fs = require('fs');
var path = require('path');
var url = require('url');

var root = process.env.APP_DIR ? path.resolve(process.env.APP_DIR) : path.join(__dirname, '..'); // APP_DIR=dist/tizen-stage tests the packaged app
var VIDEO = process.argv[2] || process.env.VIDEO || '';
var PORT = +(process.env.PORT || 8099);
var now = Math.floor(Date.now() / 1000);

var COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#64748b'];
var cats = [
  ['1', 'AR | الأخبار'], ['2', 'AR | رياضة'], ['3', 'AR | MBC'], ['4', 'DE | Nachrichten'], ['5', 'DE | Sport'],
  ['6', 'EN | News'], ['7', 'Kids | أطفال'], ['8', 'XXX Adult']
];
var names = {
  '1': ['الجزيرة', 'العربية', 'سكاي نيوز عربية - البث المباشر للأخبار العاجلة على مدار الساعة HD', 'الحدث', 'بي بي سي عربي', 'فرانس 24 عربي'],
  '2': ['beIN Sports 1 HD Premium – Live Football and the Champions League', 'beIN Sports 2 HD', 'SSC 1', 'AD Sports 1', 'الكأس 1'],
  '3': ['MBC 1', 'MBC 2', 'MBC 3', 'MBC 4', 'MBC Action', 'MBC Drama', 'MBC Masr'],
  '4': ['Das Erste HD', 'ZDF HD', 'tagesschau24', 'n-tv', 'WELT'],
  '5': ['Sky Sport Bundesliga 1', 'Sport1 HD', 'Eurosport 1 DE'],
  '6': ['BBC World News', 'CNN International', 'Al Jazeera English', 'Bloomberg TV'],
  '7': ['Spacetoon', 'Cartoon Network Arabic', 'KiKA'],
  '8': ['Hidden 1', 'Hidden 2']
};
var live = [], n = 0;
cats.forEach(function (c) {
  names[c[0]].forEach(function (nm) {
    n++;
    live.push({ num: n, name: nm, stream_id: 1000 + n, stream_icon: 'http://localhost:' + PORT + '/logo/' + n + '.svg', category_id: c[0], epg_channel_id: 'ch' + n, tv_archive: n % 3 === 0 ? 1 : 0, tv_archive_duration: n % 3 === 0 ? '3' : '0' });
  });
});
var vodCats = [['11', 'AR | أفلام عربية'], ['12', 'EN | Action'], ['13', 'DE | Komödie']];
var movies = [];
for (var i = 1; i <= 60; i++) {
  var vc = vodCats[i % 3];
  movies.push({ num: i, name: (vc[0] === '11' ? 'فيلم رقم ' : vc[0] === '12' ? 'Action Movie ' : 'Komödie ') + i + ' (20' + (10 + i % 15) + ')', stream_id: 5000 + i, stream_icon: 'http://localhost:' + PORT + '/poster/' + i + '.svg', rating: (5 + (i % 50) / 10).toFixed(1), category_id: vc[0], container_extension: 'mp4', added: String(now - i * 3600) });
}
var serCats = [['21', 'AR | مسلسلات'], ['22', 'EN | TV Shows']];
var series = [];
for (i = 1; i <= 24; i++) {
  var sc = serCats[i % 2];
  series.push({ num: i, name: (sc[0] === '21' ? 'مسلسل ' : 'Show ') + i, series_id: 7000 + i, cover: 'http://localhost:' + PORT + '/poster/' + (i + 100) + '.svg', plot: 'Plot of series ' + i, rating: '7.' + (i % 10), category_id: sc[0], releaseDate: '20' + (10 + i % 14) + '-01-01', last_modified: String(now - i * 7200) });
}

function b64(s) { return Buffer.from(s, 'utf8').toString('base64'); }
function epg(id, full) {
  var out = [], start = now - (now % 3600) - (full ? 3 * 86400 : 3600);
  var end = now + (full ? 86400 : 4 * 3600);
  var k = 0;
  for (var t = start; t < end; t += 3600) {
    k++;
    out.push({ id: String(k), title: b64((id % 2 ? 'برنامج ' : 'Programme ') + k + (k === 2 ? (id % 2 ? ' - نشرة الأخبار المسائية الطويلة مع آخر المستجدات' : ' – The long evening news bulletin with all the latest updates') : '')), description: b64('Description ' + k + ' of channel ' + id), start_timestamp: String(t), stop_timestamp: String(t + 3600), has_archive: t + 3600 < now && id % 3 === 0 ? 1 : 0 });
  }
  return { epg_listings: out };
}

function svg(n, w, hh, label) {
  var c = COLORS[n % COLORS.length];
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + hh + '"><rect width="100%" height="100%" fill="' + c + '"/>' +
    '<text x="50%" y="55%" font-family="Arial" font-size="' + Math.round(hh / 3) + '" font-weight="700" fill="#fff" text-anchor="middle">' + label + '</text></svg>';
}

function send(res, code, type, body) {
  res.writeHead(code, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
  res.end(body);
}

function stream(req, res) {
  if (!VIDEO || !fs.existsSync(VIDEO)) { send(res, 404, 'text/plain', 'no video'); return; }
  var stat = fs.statSync(VIDEO);
  var type = /\.webm$/i.test(VIDEO) ? 'video/webm' : 'video/mp4';
  var range = req.headers.range;
  if (range) {
    var m = /bytes=(\d*)-(\d*)/.exec(range);
    var s = m[1] ? +m[1] : 0, e = m[2] ? +m[2] : stat.size - 1;
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': 'bytes ' + s + '-' + e + '/' + stat.size, 'Accept-Ranges': 'bytes', 'Content-Length': e - s + 1 });
    fs.createReadStream(VIDEO, { start: s, end: e }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(VIDEO).pipe(res);
  }
}

var TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.xml': 'application/xml' };

http.createServer(function (req, res) {
  var u = url.parse(req.url, true);
  var p = u.pathname;
  if (p === '/player_api.php') {
    var q = u.query;
    if (q.username !== 'demo' || q.password !== 'demo') { send(res, 200, 'application/json', JSON.stringify({ user_info: { auth: 0 } })); return; }
    var a = q.action || '';
    var body;
    if (!a) body = { user_info: { auth: 1, status: 'Active', exp_date: String(now + 20 * 86400), max_connections: '2', active_cons: '0' }, server_info: { timezone: 'Europe/Berlin' } };
    else if (a === 'get_live_categories') body = cats.map(function (c) { return { category_id: c[0], category_name: c[1] }; });
    else if (a === 'get_live_streams') body = live;
    else if (a === 'get_vod_categories') body = vodCats.map(function (c) { return { category_id: c[0], category_name: c[1] }; });
    else if (a === 'get_vod_streams') body = movies;
    else if (a === 'get_series_categories') body = serCats.map(function (c) { return { category_id: c[0], category_name: c[1] }; });
    else if (a === 'get_series') body = series;
    else if (a === 'get_short_epg') body = epg(+q.stream_id, false);
    else if (a === 'get_simple_data_table') body = epg(+q.stream_id, true);
    else if (a === 'get_vod_info') body = { info: { plot: 'A long plot of the film, told in a few sentences so the detail page has something to show.', cast: 'Actor One, Actor Two', director: 'Director', genre: 'Drama', duration: '01:45:00', releasedate: '2021-05-01', backdrop_path: ['http://localhost:' + PORT + '/poster/999.svg'] }, movie_data: { container_extension: 'mp4' } };
    else if (a === 'get_series_info') {
      var eps = {};
      [1, 2].forEach(function (s) { eps[s] = []; for (var e = 1; e <= 8; e++) eps[s].push({ id: String(s * 100 + e + +q.series_id * 1000), episode_num: e, title: 'Episode ' + e, container_extension: 'mp4', season: s, info: { duration: '00:4' + e + ':00', plot: 'Episode plot' } }); });
      body = { info: { plot: 'Series plot from the panel.', genre: 'Drama', cast: 'Cast', backdrop_path: [] }, episodes: eps };
    } else body = [];
    send(res, 200, 'application/json', JSON.stringify(body));
    return;
  }
  var lm = /^\/logo\/(\d+)\.svg$/.exec(p);
  if (lm) { send(res, 200, 'image/svg+xml', svg(+lm[1], 160, 100, String(lm[1]))); return; }
  var pm = /^\/poster\/(\d+)\.svg$/.exec(p);
  if (pm) { send(res, 200, 'image/svg+xml', svg(+pm[1], 300, 450, '#' + pm[1])); return; }
  if (/^\/(live|movie|series|timeshift)\//.test(p)) { stream(req, res); return; }
  var f = path.join(root, p === '/' ? 'index.html' : p.replace(/\.\./g, ''));
  if (fs.existsSync(f) && fs.statSync(f).isFile()) { send(res, 200, TYPES[path.extname(f)] || 'application/octet-stream', fs.readFileSync(f)); return; }
  send(res, 404, 'text/plain', 'not found');
}).listen(PORT, function () { console.log('FA IPTV dev server: http://localhost:' + PORT + '/  (Xtream: http://localhost:' + PORT + ' demo/demo)'); });
