#!/usr/bin/env node
/*
 * Draws tizen/icon.png (the config.xml launcher icon) from the same logo as the app (js/theme.js).
 *
 * The 2017 TV (UE50MU6170) stretches the ONE config.xml icon to 245x138 for the home bar and to 250x250
 * for the apps list, ignoring the aspect ratio (it takes only the first <icon>). Moh chose the home bar:
 * the icon is 490x276 (16:9, 2x 245x138), full-bleed, no transparency, no version sash.
 * Run: node tizen/tools/icon.js
 */
'use strict';
var path = require('path');
var chromium = require('playwright').chromium;

var dir = path.join(__dirname, '..');
var W = 490, H = 276;

(async function () {
  var browser = await chromium.launch();
  var page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.setContent('<html><body style="margin:0;background:#0B1220"><div id="x"></div></body></html>');
  await page.addScriptTag({ path: path.join(dir, 'js', 'util.js') });
  await page.addScriptTag({ path: path.join(dir, 'js', 'theme.js') });
  await page.evaluate(function (wh) {
    var w = wh[0], h = wh[1];
    var box = document.getElementById('x');
    box.style.cssText = 'width:' + w + 'px;height:' + h + 'px;overflow:hidden';
    var logo = window.FA.Theme.logo();
    // Inset the mark (~14 % margin) so a rounded/squircle tile mask never cuts the signal arcs:
    // widen the view box and let the background rect fill the larger box.
    var pad = 4, vh = 100 + 2 * pad, vw = vh * w / h, px = (vw - 100) / 2;
    logo.setAttribute('viewBox', -px + ' ' + -pad + ' ' + vw + ' ' + vh);
    var bg = logo.querySelector('rect');
    bg.setAttribute('x', -px); bg.setAttribute('y', -pad);
    bg.setAttribute('width', vw); bg.setAttribute('height', vh);
    logo.setAttribute('width', w);
    logo.setAttribute('height', h);
    logo.style.display = 'block';
    box.appendChild(logo);
  }, [W, H]);
  await page.locator('#x').screenshot({ path: path.join(dir, 'icon.png') });
  await browser.close();
  console.log('icon.png ' + W + 'x' + H);
})();
