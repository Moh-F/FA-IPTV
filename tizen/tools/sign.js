#!/usr/bin/env node
/*
 * Signs the Tizen app with the owner's Samsung certificates and writes the installable package
 * dist/FA-IPTV-tizen-v<version>.wgt. Uses Samsung's own signer (@tizentv/webide-common-tizentv, the code
 * behind the Tizen VS Code extension), so Tizen Studio is not needed in CI.
 *
 * Environment (never printed):
 *   TIZEN_AUTHOR_P12, TIZEN_AUTHOR_PASSWORD             author certificate (.p12) and its password
 *   TIZEN_DISTRIBUTOR_P12, TIZEN_DISTRIBUTOR_PASSWORD   Samsung distributor certificate (.p12) and its password
 * Usage: node tizen/tools/sign.js
 */
'use strict';
var fs = require('fs');
var path = require('path');
var cp = require('child_process');

var dir = path.join(__dirname, '..');
var lib = '@tizentv/webide-common-tizentv/lib/';
var cryptUtil, PackageSigner;
try {
  cryptUtil = require(lib + 'cryptUtil');
  PackageSigner = require(lib + 'packageSigner');
} catch (e) {
  console.error('ERROR signer missing: npm install @tizentv/webide-common-tizentv@1.0.20');
  process.exit(1);
}

function need(name) {
  var v = process.env[name];
  if (!v) { console.error('ERROR missing ' + name); process.exit(1); }
  return v;
}
function load(what, file, pwd) {
  try { return cryptUtil.parseP12File(file, pwd); } catch (e) {
    console.error('ERROR ' + what + ' certificate: wrong file or password (' + (e && e.message ? e.message.split('\n')[0] : e) + ')');
    process.exit(1);
  }
}
var author = load('author', need('TIZEN_AUTHOR_P12'), need('TIZEN_AUTHOR_PASSWORD'));
var dist1 = load('distributor', need('TIZEN_DISTRIBUTOR_P12'), need('TIZEN_DISTRIBUTOR_PASSWORD'));
if (!author.privateKey || !author.certChain.length) { console.error('ERROR author certificate: wrong file or password'); process.exit(1); }
if (!dist1.privateKey || !dist1.certChain.length) { console.error('ERROR distributor certificate: wrong file or password'); process.exit(1); }

var version = /<widget[^>]*\sversion="([\d.]+)"/.exec(fs.readFileSync(path.join(dir, 'config.xml'), 'utf8'))[1];
var outDir = path.join(dir, '..', 'dist');
var stage = path.join(outDir, 'tizen-signed');
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
['config.xml', 'index.html', 'icon.png', 'css', 'js'].forEach(function (f) {
  fs.cpSync(path.join(dir, f), path.join(stage, f), { recursive: true });
});

var signer = new PackageSigner();
signer.profileInfo.author = author;
signer.profileInfo.distributor1 = dist1;
signer.signPackage(stage);

var out = path.join(outDir, 'FA-IPTV-tizen-v' + version + '.wgt');
if (fs.existsSync(out)) fs.unlinkSync(out);
cp.execFileSync('zip', ['-r', '-X', '-q', out, '.'], { cwd: stage, stdio: 'inherit' });
console.log('signed package: ' + path.relative(process.cwd(), out) + ' (' + Math.round(fs.statSync(out).size / 1024) + ' KB)');
