#!/usr/bin/env node
/*
 * Draws tizen/icon.png (512×423, Samsung TV launcher size) from the same logo as the app (js/theme.js),
 * with the version sash. Needs Playwright + Chromium (dev machine / CI). Run: node tizen/tools/icon.js
 */
'use strict';
var path = require('path');
var fs = require('fs');
var chromium = require('playwright').chromium;

var dir = path.join(__dirname, '..');
var version = /<widget[^>]*\sversion="([\d.]+)"/.exec(fs.readFileSync(path.join(dir, 'config.xml'), 'utf8'))[1];

(async function () {
  var browser = await chromium.launch();
  var page = await browser.newPage({ viewport: { width: 512, height: 423 }, deviceScaleFactor: 1 });
  await page.setContent('<html><body style="margin:0;background:transparent"><div id="x"></div></body></html>');
  await page.addScriptTag({ path: path.join(dir, 'js', 'util.js') });
  await page.addScriptTag({ path: path.join(dir, 'js', 'theme.js') });
  await page.evaluate(function (v) {
    var box = document.getElementById('x');
    box.style.cssText = 'width:512px;height:423px;overflow:hidden;position:relative;background:linear-gradient(135deg,#0B1220,#163A4F)';
    var logo = window.FA.Theme.logo(v);
    logo.setAttribute('width', '423');
    logo.setAttribute('height', '423');
    logo.style.cssText = 'position:absolute;left:44px;top:0;width:423px;height:423px';
    box.appendChild(logo);
  }, version);
  await page.locator('#x').screenshot({ path: path.join(dir, 'icon.png'), omitBackground: true });
  await browser.close();
  console.log('icon.png v' + version);
})();
