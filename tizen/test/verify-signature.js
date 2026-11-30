#!/usr/bin/env node
/*
 * Checks a signed package from tools/sign.js: both signatures verify against their certificate and every
 * file digest matches. Usage: node tizen/test/verify-signature.js dist/FA-IPTV-tizen-v1.0.0.wgt
 */
'use strict';
var fs = require('fs');
var os = require('os');
var path = require('path');
var crypto = require('crypto');
var cp = require('child_process');
var Dom = require('xmldom').DOMParser;
var C14n = require('@tizentv/webide-common-tizentv/lib/exclusive-canonicalization').ExclusiveCanonicalization;

var wgt = process.argv[2];
var root = fs.mkdtempSync(path.join(os.tmpdir(), 'wgt-'));
cp.execFileSync('unzip', ['-q', wgt, '-d', root]);
var fail = 0;
['author-signature.xml', 'signature1.xml'].forEach(function (f) {
  var d = new Dom().parseFromString(fs.readFileSync(path.join(root, f), 'utf8'));
  var signed = new C14n().process(d.getElementsByTagName('SignedInfo')[0], {});
  var value = d.getElementsByTagName('SignatureValue')[0].textContent;
  var der = d.getElementsByTagName('X509Certificate')[0].textContent.replace(/\s/g, '');
  var pem = '-----BEGIN CERTIFICATE-----\n' + der.match(/.{1,64}/g).join('\n') + '\n-----END CERTIFICATE-----\n';
  var ok = crypto.createVerify('RSA-SHA256').update(signed).verify(pem, value, 'base64');
  var refs = d.getElementsByTagName('Reference'), bad = 0;
  for (var i = 0; i < refs.length; i++) {
    var uri = refs[i].getAttribute('URI');
    if (uri === '#prop') continue;
    var dg = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, decodeURIComponent(uri)))).digest('base64');
    if (dg !== refs[i].getElementsByTagName('DigestValue')[0].textContent) bad++;
  }
  console.log(f + ': signature ' + (ok ? 'ok' : 'WRONG') + ', ' + refs.length + ' references, ' + bad + ' wrong digests');
  if (!ok || bad) fail++;
});
if (fail) process.exit(1);
