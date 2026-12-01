/*
 * Copies the app into a package folder for the .wgt with all scripts joined into one file (js/fa.js), in the
 * order of index.html. One file instead of ~40 means one read and one parse at start: noticeably quicker
 * start-up on older TVs (Tizen 3.0 / 4.0). The source folder keeps the separate files for development.
 * The package starts through js/boot.js (from shell/boot.js), which runs a newer app version that js/ota.js downloaded
 * in the background (silent update) or else js/fa.js. stage() also returns that update file's content (tizen-ota.json):
 * the same joined scripts + the CSS, published with every TV release.
 * Used by build.js (unsigned package) and sign.js (signed package).
 */
'use strict';
var fs = require('fs');
var path = require('path');

var SCRIPT = /^[ \t]*<script src="js\/([\w.-]+\.js)"><\/script>[ \t]*\r?\n/gm;

function stage(dir, out) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'js'), { recursive: true });
  ['config.xml', 'icon.png', 'css'].forEach(function (f) {
    fs.cpSync(path.join(dir, f), path.join(out, f), { recursive: true });
  });
  var html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  var names = [];
  var m;
  SCRIPT.lastIndex = 0;
  while ((m = SCRIPT.exec(html))) names.push(m[1]);
  if (!names.length) throw new Error('index.html: no app scripts found');
  var bundle = names.map(function (n) {
    var src = fs.readFileSync(path.join(dir, 'js', n), 'utf8');
    return '/* ---- js/' + n + ' */\n' + src.replace(/\s+$/, '') + '\n;\n';
  }).join('');
  fs.writeFileSync(path.join(out, 'js', 'fa.js'), bundle);
  var config = fs.readFileSync(path.join(dir, 'config.xml'), 'utf8');
  var version = /<widget[^>]*\sversion="([\d.]+)"/.exec(config)[1];
  var p = version.split('.').map(Number);
  var build = p[0] * 10000 + p[1] * 100 + p[2];
  var boot = fs.readFileSync(path.join(dir, 'shell', 'boot.js'), 'utf8');
  var shell = +(/var SHELL = (\d+);/.exec(boot) || [])[1];
  if (!shell || boot.indexOf('var BUILD = 0;') < 0) throw new Error('shell/boot.js: SHELL / BUILD markers missing');
  fs.writeFileSync(path.join(out, 'js', 'boot.js'), boot.replace('var BUILD = 0;', 'var BUILD = ' + build + ';'));
  var first = true;
  var outHtml = html.replace(SCRIPT, function () {
    if (!first) return '';
    first = false;
    return '  <script src="js/boot.js"></script>\n';
  });
  fs.writeFileSync(path.join(out, 'index.html'), outHtml);
  var css = fs.readFileSync(path.join(dir, 'css', 'app.css'), 'utf8');
  var ota = { version: version, build: build, shell: shell, jsLen: bundle.length, cssLen: css.length, js: bundle, css: css };
  return { scripts: names.length, bytes: Buffer.byteLength(bundle), ota: ota };
}

module.exports = stage;

if (require.main === module) {
  var dir = path.join(__dirname, '..');
  var out = process.argv[2] || path.join(dir, '..', 'dist', 'tizen-stage');
  var r = stage(dir, out);
  console.log('staged ' + r.scripts + ' scripts as js/fa.js (' + Math.round(r.bytes / 1024) + ' KB) in ' + out);
}
