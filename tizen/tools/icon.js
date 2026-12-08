#!/usr/bin/env node
/*
 * Draws tizen/icon.png (the config.xml launcher icon) from the same logo as the app (js/theme.js).
 *
 * The TV launcher shows this icon in a SQUARE tile and scales it to fit, ignoring the aspect ratio:
 * a 512x423 image (Samsung's size for the Seller Office store listing, not for config.xml) comes out
 * stretched. So the launcher icon is 512x512, full-bleed, no transparency, and without the version
 * sash (unreadable at tile size; the version is shown inside the app). Run: node tizen/tools/icon.js
 */
'use strict';
var path = require('path');
var chromium = require('playwright').chromium;

var dir = path.join(__dirname, '..');
var SIZE = 512;

(async function () {
  var browser = await chromium.launch();
  var page = await browser.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: 1 });
  await page.setContent('<html><body style="margin:0;background:#0B1220"><div id="x"></div></body></html>');
  await page.addScriptTag({ path: path.join(dir, 'js', 'util.js') });
  await page.addScriptTag({ path: path.join(dir, 'js', 'theme.js') });
  await page.evaluate(function (s) {
    var box = document.getElementById('x');
    box.style.cssText = 'width:' + s + 'px;height:' + s + 'px;overflow:hidden';
    var logo = window.FA.Theme.logo();
    // Inset the mark (~14 % margin) so a rounded/squircle tile mask never cuts the signal arcs:
    // widen the view box and let the background rect fill the larger box.
    var pad = 8;
    logo.setAttribute('viewBox', -pad + ' ' + -pad + ' ' + (100 + 2 * pad) + ' ' + (100 + 2 * pad));
    var bg = logo.querySelector('rect');
    bg.setAttribute('x', -pad); bg.setAttribute('y', -pad);
    bg.setAttribute('width', 100 + 2 * pad); bg.setAttribute('height', 100 + 2 * pad);
    logo.setAttribute('width', s);
    logo.setAttribute('height', s);
    logo.style.display = 'block';
    box.appendChild(logo);
  }, SIZE);
  await page.locator('#x').screenshot({ path: path.join(dir, 'icon.png') });
  await browser.close();
  console.log('icon.png ' + SIZE + 'x' + SIZE);
})();
