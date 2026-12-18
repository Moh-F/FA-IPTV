/*
 * Colours (same 8 palettes as the Android app, dark + light), icons and the logo.
 * Colours are written into one <style> because the Tizen 3.0 engine has no CSS variables.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};

  // dark: bg, surface, container, high, outline, on, onVar, primary, onPrimary, secondary, tertiary
  // light: bg, surface, container, high, outline, on, onVar, primary, secondary, tertiary
  var P = {
    navy: [['080D18', '0F1727', '152036', '1E2C48', '3B4F73', 'FFFFFF', 'E2E8F0', '2EE6CF', '00211C', '60C8FF', 'FF7AB8'],
      ['EEF2F6', 'FFFFFF', 'E2E8F0', 'D3DCE7', '94A3B8', '050A14', '1E293B', '0B7A70', '0369A1', 'BE185D']],
    gold: [['0A0A0C', '141417', '1C1C21', '28282E', '4A4A52', 'FFFFFF', 'E8E8EC', 'D4AF37', '241B00', 'E9C46A', 'E76F51'],
      ['F1EEE7', 'FAF8F3', 'E9E4D9', 'DFD8CA', 'C2B8A3', '15120D', '3D372D', '7A5F14', '9C6644', 'A4161A']],
    contrast: [['000000', '0A0A0A', '141414', '1F1F1F', '737373', 'FFFFFF', 'F0F0F0', 'FFD60A', '000000', '7DD3FC', 'FF8FAB'],
      ['FFFFFF', 'FFFFFF', 'F0F0F0', 'E0E0E0', '404040', '000000', '1A1A1A', '0040B0', '6B21A8', '9F1239']],
    gray: [['17191C', '1F2226', '282C31', '33383E', '5B636D', 'FFFFFF', 'E3E6EA', '7CC4FF', '00243F', 'B7E1FF', 'FFB4A8'],
      ['F2F3F5', 'FFFFFF', 'E7E9EC', 'DADDE2', '8A919A', '101214', '2B3036', '075EA8', '374151', 'B42318']],
    ocean: [['001425', '021D33', '052842', '0A3555', '2F5F85', 'FFFFFF', 'DCEBFA', '4CC9F0', '00202E', '90E0EF', 'FFB703'],
      ['EAF4FB', 'FFFFFF', 'DCEAF5', 'CADDEC', '7C9CB8', '04131F', '1D3A52', '035E8A', '1B4965', 'B45309']],
    green: [['06120C', '0B1B13', '11261B', '183325', '3D6650', 'FFFFFF', 'DDF2E5', '4ADE80', '002812', 'A7F3D0', 'FCD34D'],
      ['EFF7F2', 'FFFFFF', 'E0EFE6', 'CFE4D7', '7FA58F', '07170E', '1F3A2B', '15803D', '0F766E', 'B45309']],
    purple: [['0C0818', '140F24', '1D1633', '281F44', '54477E', 'FFFFFF', 'E9E3FF', 'C4B5FD', '1E0B4B', 'F0ABFC', 'FDE68A'],
      ['F4F1FB', 'FFFFFF', 'EAE4F7', 'DDD4F0', '9488B5', '120A24', '33294D', '6D28D9', 'A21CAF', 'B45309']],
    red: [['0F0F0F', '181818', '212121', '2D2D2D', '4D4D4D', 'FFFFFF', 'E8E8E8', 'FF6B72', '000000', 'FF8A8A', 'FFB703'],
      ['EFEFEF', 'F9F9F9', 'E6E6E6', 'DBDBDB', 'BDBDBD', '0F0F0F', '333333', 'B20710', 'C1121F', 'B45309']]
  };

  function rgba(hex, a) {
    var n = parseInt(hex, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function colors(palette, dark) {
    var p = P[palette] || P.navy;
    if (dark) {
      var d = p[0];
      return { bg: d[0], surface: d[1], container: d[2], high: d[3], outline: d[4], on: d[5], onVar: d[6], primary: d[7], onPrimary: d[8], secondary: d[9], tertiary: d[10], dark: true };
    }
    var l = p[1];
    return { bg: l[0], surface: l[1], container: l[2], high: l[3], outline: l[4], on: l[5], onVar: l[6], primary: l[7], onPrimary: 'FFFFFF', secondary: l[8], tertiary: l[9], dark: false };
  }

  var TPL = [
    'body,.screen.solid{color:#@on}',
    '.screen.solid,.splash{background:#@bg}',
    '.splash{background:linear-gradient(160deg,#@bg,#@high)}',
    '.splash-bar{background:#@high}.splash-bar>div{background:linear-gradient(90deg,#@primary,#@secondary)}',
    '.muted,.splash-label,.splash-ver{color:#@onVar}',
    '.side{background:#@surface;box-shadow:0 0 40px rgba(0,0,0,.25)}',
    '.side-item{color:#@onVar}.side-item.sel{color:#@primary}.side-item.sel:before{background:#@primary}',
    '.side-item.focus,.set-topic.focus,.menu-item.focus,.set-row.focus,.grp-row.focus,.epg-row.focus,.ep-row.focus{background:#@primary;color:#@onPrimary}',
    '.content,.page{background:#@bg}',
    '.live-col.col-groups,.vod .col-groups,.set-topics{background:#@surface}',
    '.live-col.col-channels{background:#@bg}.pv-fill{background:#@surface}.content.see{background:transparent}',
    '.vod-grid-wrap,.set-body{background:#@bg}',
    '.vrow.ch-row{border-bottom:1px solid @line}.grp-row{border-bottom:1px solid @line}',
    '.vlist.active .vrow.focus.ch-row,.vlist.active .vrow.focus.grp-row{background:#@primary;color:#@onPrimary}',
    '.vlist:not(.active) .vrow.sel{background:@sel;color:#@primary}',
    '.vrow.sel .num{color:inherit}',
    '.preview-box{background:@shade;border:2px solid #@outline}',
    '.preview-box.playing{background:transparent}',
    '.epg-row .bar,.ep-row .bar{background:@track}.epg-row .bar>div,.ep-row .bar>div,.card .prog>div,.minibar>div{background:#@primary}',
    '.epg-row.now{background:@sel}.epg-row.now.focus{background:#@primary}',
    '.btn{background:#@high;color:#@on}.btn.primary{background:linear-gradient(90deg,#@primary,#@secondary);color:#@onPrimary}',
    '.btn.focus{background:#@primary;color:#@onPrimary;box-shadow:0 0 0 4px @ring,0 10px 30px rgba(0,0,0,.35)}',
    '.btn.sel{box-shadow:inset 0 0 0 3px #@primary}',
    '.chip{background:#@high;color:#@onVar}.chip.acc{background:#@primary;color:#@onPrimary}.chip.live{background:#EF4444;color:#fff}.chip.warn{background:#F59E0B;color:#111}',
    '.input{background:#@high;color:#@on}.input.focus{border-color:#@primary}.input.editing{background:#@container;border-color:#@secondary}',
    '.field label{color:#@onVar}',
    '.card{background:#@container;box-shadow:0 4px 14px rgba(0,0,0,.25)}',
    '.card.focus{box-shadow:0 0 0 5px #@primary,0 8px 18px rgba(0,0,0,.3)}.card.chan.focus .cap{background:#@primary;color:#@onPrimary}',
    '.card .cap{background:linear-gradient(transparent,rgba(0,0,0,.85));color:#fff}.card.chan .cap{background:#@high;color:#@on}',
    '.card .rate{background:rgba(0,0,0,.65);color:#FFD60A}.card .fav{color:#FFD60A}.card .prog{background:rgba(0,0,0,.5)}',
    '.img{background:#@high}.img-letter{color:#@onVar}.ch-row .logo,.pv-head .logo,.infobar .logo{background:@logo}',
    '.hero{background:linear-gradient(110deg,#@container,#@high);border:1px solid #@outline}',
    '.detail{background:#@bg}.detail .shade{background:linear-gradient(90deg,#@bg 30%,@fade)}[dir=rtl] .detail .shade{background:linear-gradient(270deg,#@bg 30%,@fade)}',
    '.dialog,.menu{background:#@container;color:#@on;box-shadow:0 30px 90px rgba(0,0,0,.6);border:1px solid #@outline}',
    '.scrim{background:rgba(0,0,0,.55)}',
    '.scrim.clear{background:transparent}.menu.glass{background:rgba(8,12,18,.62);color:#fff;border-color:rgba(255,255,255,.18)}',
    '.menu-item.chk-on .chk{color:#@primary}.menu-item.focus .chk{color:inherit}',
    '.pin-dots span{background:#@high}.pin-dots span.on{background:#@primary}.applock{background:#@bg}',
    '.toast{background:#@on;color:#@bg;box-shadow:0 10px 40px rgba(0,0,0,.5)}',
    '.ribbon{background:linear-gradient(90deg,#@primary,#@secondary);color:#@onPrimary;box-shadow:0 2px 10px rgba(0,0,0,.4)}',
    '.tip{background:#@on;color:#@bg}',
    '.spinner{border-color:#@high;border-top-color:#@primary}',
    '.set-row{background:#@surface}.set-row .val{color:#@primary}.set-row.focus .val{color:inherit}',
    '.switch{background:#@outline}.switch:after{background:#fff}.switch.on{background:#@primary}.focus .switch.on{background:#@onPrimary}.focus .switch.on:after{background:#@primary}',
    '.log-box{background:#@surface;color:#@onVar}',
    '.acc-card{background:#@surface;border:3px solid transparent}.acc-card.focus{border-color:#@on;background:#@container}.acc-card.sel{border:5px solid #@primary;background:#@sel}.acc-card.sel.focus{background:#@container;box-shadow:0 0 0 4px #@on}.acc-card.sel .t{color:#@primary;font-weight:800}.acc-card.sel .acc-ic{color:#@primary}.acc-sel{background:#@primary;color:#@onPrimary}.acc-card .acc-l{color:#@on}.acc-card .acc-l.bad{color:#EF4444;font-weight:700}',
    '.who{background:radial-gradient(circle at 50% 30%,#@high,#@bg 70%)}.who-p.focus{background:#@high;box-shadow:0 0 0 4px #@primary}',
    '.badge-refresh{background:#@primary;color:#@onPrimary}',
    '.phone-card{background:#@surface;border:2px solid #@outline;color:#@on}.link-code,.sync-code,.sync-note{color:#@primary}.sync-ic{color:#@onVar}.sync-ic.on{color:#@syncBlue}.set-row.focus .sync-ic{color:#@onPrimary}.set-row.focus .sync-ic.sel{background:#@onPrimary;color:#@primary}.set-legend{color:#@onVar}',
    '.pl-top{background:linear-gradient(rgba(0,0,0,@op),transparent)}.pl-top.ib-bottom{background:linear-gradient(transparent,rgba(0,0,0,@op))}.pl-bottom{background:linear-gradient(transparent,rgba(0,0,0,@op) 40%)}',
    '.player,.player .muted{color:#fff}',
    '.infobar .pbar,.seek{background:rgba(255,255,255,.25)}.infobar .pbar>div,.seek .done{background:#@primary}.seek .buf{background:rgba(255,255,255,.3)}',
    '.seek .knob{background:#fff;box-shadow:0 0 0 5px #@primary}.seek .knob-t{background:#@primary;color:#@onPrimary}',
    '.osd-num,.next-ep{background:rgba(0,0,0,.75);color:#fff}',
    '.pl-list{background:rgba(@listbg,@lop);color:#fff}',
    '.pl-center{color:#fff;text-shadow:0 2px 8px #000}',
    '.g-ch{background:#@surface}.g-row.cur .g-ch{background:@sel;color:#@primary}',
    '.g-p{background:#@high}.g-p.past{background:#@container;opacity:.8}.g-p.now{box-shadow:inset 0 0 0 3px #@primary}.g-p.focus{background:#@primary;color:#@onPrimary;opacity:1}',
    '.st-tile,.st-card{background:#@surface}.st-tile .v,.st-sec{color:#@primary}.st-card.focus{box-shadow:0 0 0 4px #@primary}',
    '.g-empty{background:#@container}.g-info{background:#@surface;border-radius:16px}',
    // Readability: secondary text gets its own full-strength colour (never a faded opacity), and inherits
    // the focus colour inside a focused row so it stays readable on the accent background as well.
    '.grp-row .cnt,.ch-row .num,.ch-row .now,.set-topic .h,.set-row .hint,.set-head,.menu-item .side-val,.empty,.g-desc,.g-tick,.g-ch .num,.g-p .tm,.g-none,.st-tile .k,.st-line .k,.epg-row.past{color:#@onVar}',
    '.focus .muted,.focus .cnt,.focus .num,.focus .now,.focus .h,.focus .hint,.focus .side-val,.g-p.focus .tm,.vrow.sel .num{color:inherit}.epg-row.past.focus{color:#@onPrimary}',
    '.player .infobar .next,.player .infobar .date,.player .pl-sub,.player .next-ep .h{color:#E8EDF3}',
    '.input::-webkit-input-placeholder{color:#@onVar;opacity:.85}.input::placeholder{color:#@onVar;opacity:.85}'
  ].join('\n');

  var styleEl = null;
  var current = null;

  var Theme = {
    palettes: ['navy', 'gold', 'contrast', 'gray', 'ocean', 'green', 'purple', 'red'],
    colors: function () { return current; },
    apply: function () {
      var s = FA.Store.s;
      var dark = s.theme === 'sun' && FA.Sun ? FA.Sun.isNight(Date.now(), FA.Sun.place()[0], FA.Sun.place()[1]) : s.theme !== 'light';
      var c = colors(s.palette, dark);
      current = c;
      var css = TPL
        .replace(/@syncBlue/g, c.dark ? '38BDF8' : '0369A1')
        .replace(/@line/g, c.dark ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.07)')
        .replace(/@sel/g, rgba(c.primary, c.dark ? 0.16 : 0.14))
        .replace(/@ring/g, rgba(c.primary, 0.35))
        .replace(/@track/g, c.dark ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.12)')
        .replace(/@shade/g, c.dark ? 'rgba(0,0,0,.35)' : 'rgba(0,0,0,.06)')
        .replace(/@logo/g, c.dark ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.05)')
        .replace(/@fade/g, rgba(c.bg, 0.2))
        .replace(/@listbg/g, '8,12,20')
        .replace(/@lop/g, String((s.overlayOpacity || 70) / 100))
        .replace(/@op/g, String((s.infoOpacity || 75) / 100))
        .replace(/@(bg|surface|container|high|outline|onVar|onPrimary|on|primary|secondary|tertiary)\b/g, function (_, k) { return c[k]; });
      if (!styleEl) { styleEl = document.createElement('style'); styleEl.id = 'theme'; document.head.appendChild(styleEl); }
      styleEl.textContent = css;
      document.body.className = document.body.className.replace(/\b(ts|fw|fwd)-\w+|\bdk\b/g, '').replace(/\s+/g, ' ') +
        ' ts-' + (s.textSize || 'm') + ' fw-' + (s.fontWeight || 'normal') + ' fwd-' + (s.fontWidth || 'normal') + (c.dark ? ' dk' : '');
    }
  };

  // ---------------------------------------------------------------- icons (Material Design icons, Apache 2.0)
  var I = {
    home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
    live: 'M21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h5v2h8v-2h5c1.1 0 1.99-.9 1.99-2L23 5c0-1.1-.9-2-2-2zm0 14H3V5h18v12z',
    movie: 'M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z',
    series: 'M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8 12.5v-9l6 4.5-6 4.5z',
    search: 'M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
    person: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
    people: 'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
    settings: 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z',
    star: 'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
    lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z',
    play: 'M8 5v14l11-7z',
    pause: 'M6 19h4V5H6v14zm8-14v14h4V5h-4z',
    prev: 'M6 6h2v12H6zm3.5 6l8.5 6V6z',
    next: 'M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z',
    rew: 'M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z',
    ff: 'M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z',
    speed: 'M20.38 8.57l-1.23 1.85a8 8 0 0 1-.22 7.58H5.07A8 8 0 0 1 15.58 6.85l1.85-1.23A10 10 0 0 0 3.35 19a2 2 0 0 0 1.72 1h13.85a2 2 0 0 0 1.74-1 10 10 0 0 0-.27-10.44zm-9.79 6.84a2 2 0 0 0 2.83 0l5.66-8.49-8.49 5.66a2 2 0 0 0 0 2.83z',
    audio: 'M12 3v9.28c-.47-.17-.97-.28-1.5-.28C8.01 12 6 14.01 6 16.5S8.01 21 10.5 21c2.31 0 4.2-1.75 4.45-4H15V6h4V3h-7z',
    cloudOff: 'M19.35 10.04C18.67 6.59 15.64 4 12 4c-1.48 0-2.85.43-4.01 1.17l1.46 1.46C10.21 6.23 11.08 6 12 6c3.04 0 5.5 2.46 5.5 5.5v.5H19c1.66 0 3 1.34 3 3 0 1.13-.64 2.11-1.56 2.62l1.45 1.45C23.16 18.16 24 16.68 24 15c0-2.64-2.05-4.78-4.65-4.96zM3 5.27l2.75 2.74C2.56 8.15 0 10.77 0 14c0 3.31 2.69 6 6 6h11.73l2 2L21 20.73 4.27 4 3 5.27zM7.73 10l8 8H6c-2.21 0-4-1.79-4-4s1.79-4 4-4h1.73z',
    deviceLock: 'M19 1H9c-1.1 0-2 .9-2 2v3h2V4h10v16H9v-2H7v3c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-2-2-2zm-8.2 10V9.5C10.8 8.1 9.4 7 8 7S5.2 8.1 5.2 9.5V11c-.6 0-1.2.6-1.2 1.2v3.5c0 .7.6 1.3 1.2 1.3h5.5c.7 0 1.3-.6 1.3-1.2v-3.5c0-.7-.6-1.3-1.2-1.3zm-1.3 0h-3V9.5c0-.8.7-1.3 1.5-1.3s1.5.5 1.5 1.3V11z',
    cloud: 'M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z',
    subs: 'M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zM4 12h4v2H4v-2zm10 6H4v-2h10v2zm6 0h-4v-2h4v2zm0-4H10v-2h10v2z',
    aspect: 'M19 12h-2v3h-3v2h5v-5zM7 9h3V7H5v5h2V9zm14-6H3c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16.01H3V4.99h18v14.02z',
    list: 'M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z',
    info: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z',
    refresh: 'M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
    add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
    check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    backspace: 'M22 3H7c-.69 0-1.23.35-1.59.88L0 12l5.41 8.11c.36.53.9.89 1.59.89h15c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-3 12.59L17.59 17 14 13.41 10.41 17 9 15.59 12.59 12 9 8.41 10.41 7 14 10.59 17.59 7 19 8.41 15.41 12 19 15.59z',
    history: 'M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z',
    guide: 'M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z',
    more: 'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
    close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    folder: 'M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z',
    server: 'M20 13H4c-.55 0-1 .45-1 1v6c0 .55.45 1 1 1h16c.55 0 1-.45 1-1v-6c0-.55-.45-1-1-1zM7 19c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zM20 3H4c-.55 0-1 .45-1 1v6c0 .55.45 1 1 1h16c.55 0 1-.45 1-1V4c0-.55-.45-1-1-1zM7 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z',
    eye: 'M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z'
  };

  Theme.icon = function (name, cls) {
    var d = I[name] || I.info;
    var el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.setAttribute('viewBox', '0 0 24 24');
    if (cls) el.setAttribute('class', cls);
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    p.setAttribute('fill', 'currentColor');
    el.appendChild(p);
    return el;
  };

  /** The FA IPTV mark as in buildSrc/IconGen.java: TV frame, play mark, signal arcs, optional version sash. */
  Theme.logo = function (version) {
    var NS = 'http://www.w3.org/2000/svg';
    var wrap = document.createElement('div');
    wrap.innerHTML = '<svg xmlns="' + NS + '" viewBox="0 0 100 100">' +
      '<defs><linearGradient id="lbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0B1220"/><stop offset="1" stop-color="#163A4F"/></linearGradient>' +
      '<linearGradient id="lmk" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#2DD4BF"/><stop offset=".55" stop-color="#38BDF8"/><stop offset="1" stop-color="#818CF8"/></linearGradient></defs>' +
      '<rect width="100" height="100" fill="url(#lbg)"/>' +
      '<rect x="12" y="24" width="76" height="54" rx="8" fill="rgba(255,255,255,.07)" stroke="url(#lmk)" stroke-width="7" stroke-linejoin="round"/>' +
      '<line x1="38" y1="88" x2="62" y2="88" stroke="url(#lmk)" stroke-width="7" stroke-linecap="round"/>' +
      '<path d="M40.25 36 L67.25 51 L40.25 66 Z" fill="url(#lmk)" stroke="url(#lmk)" stroke-width="3.5" stroke-linejoin="round"/>' +
      '<path d="M78.8 7 A9 9 0 0 1 87 16" fill="none" stroke="url(#lmk)" stroke-width="4.5" stroke-linecap="round"/>' +
      '<path d="M78.5 0.5 A16 16 0 0 1 93.5 16" fill="none" stroke="url(#lmk)" stroke-width="4.5" stroke-linecap="round" opacity=".7"/>' +
      (version ? '<g transform="rotate(-45 78 78)"><rect x="40" y="73" width="80" height="12" fill="#2DD4BF"/>' +
        '<text x="80" y="82" font-size="8" font-weight="700" text-anchor="middle" fill="#04211d" font-family="Arial">v' + version + '</text></g>' : '') +
      '</svg>';
    return wrap.firstChild;
  };

  /** Colours of a palette (used by the contrast test). */
  Theme.colorsOf = colors;
  Theme.PAL = P;

  FA.Theme = Theme;
})(typeof window !== 'undefined' ? window : global);
