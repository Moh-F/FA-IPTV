/*
 * Start-up loader of the installed package (copied to js/boot.js by tools/stage.js; not used in the source folder).
 * Silent update: js/ota.js downloads a newer version of the app code (all scripts + CSS) in the background and keeps it
 * in localStorage. This loader starts that newer code instead of the code in the package, so the app updates itself
 * without a reinstall. Falls back to the packaged code when there is none, when it is older than the package (after a
 * manual install), when it needs a newer loader (SHELL), or when it failed to start 3 times in a row.
 * Raise SHELL when index.html, config.xml (privileges), this file or the files outside js/ and css/ change: such a
 * version is then only installed as a new package.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var SHELL = 1;
  var BUILD = 0; /* packaged build, filled in by tools/stage.js */
  var boot = g.FA_BOOT = { shell: SHELL, build: BUILD, ota: false };
  var LS = null;
  try { LS = g.localStorage; } catch (e) { LS = null; }

  function packaged() { document.write('<script src="js/fa.js"><\/script>'); }

  function useOta() {
    var meta = JSON.parse(LS.getItem('fa.ota.meta') || 'null');
    if (!meta || !(meta.build > BUILD) || !(meta.shell <= SHELL) || LS.getItem('fa.ota.bad') === String(meta.build)) return false;
    var tries = +(LS.getItem('fa.ota.try') || 0);
    if (tries >= 3) { LS.setItem('fa.ota.bad', String(meta.build)); return false; }
    var js = LS.getItem('fa.ota.js'), css = LS.getItem('fa.ota.css');
    if (!js || js.length !== meta.jsLen || css === null || css.length !== meta.cssLen) return false;
    // counted as a failed start until js/ota.js confirms that the app runs
    LS.setItem('fa.ota.try', String(tries + 1));
    var failed = false;
    function onErr() { failed = true; }
    g.addEventListener('error', onErr);
    var link = document.getElementById('app-css');
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
    if (link) link.parentNode.removeChild(link);
    var s = document.createElement('script');
    s.text = js;
    document.body.appendChild(s); // runs at once
    g.removeEventListener('error', onErr);
    if (failed) {
      LS.setItem('fa.ota.bad', String(meta.build));
      g.location.reload();
      return true;
    }
    boot.ota = meta.version;
    return true;
  }

  var ok = false;
  try { ok = !!LS && useOta(); } catch (e) { ok = false; }
  if (!ok) packaged();
})(window);
