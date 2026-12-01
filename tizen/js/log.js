/*
 * Error log: in-memory ring + last 300 lines in localStorage, always redacted
 * (no e-mails, IPTV credentials, tokens or IP addresses). Viewable in Settings → Updates & log.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};

  var Redact = {
    text: function (s) {
      return String(s)
        .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<email>')
        .replace(/(bearer|token|authorization|password|passwd|secret|apikey|api_key|username|user)(["\s:=]+)[^\s",}&]+/gi, '$1$2<redacted>')
        .replace(/\/(live|movie|series|timeshift)\/[^\/\s]+\/[^\/\s]+\//g, '/$1/<u>/<p>/')
        .replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, '<ip>');
    }
  };

  var KEY = 'fa.log';
  var MAX = 300;
  var lines = [];
  try { lines = JSON.parse(g.localStorage && g.localStorage.getItem(KEY) || '[]') || []; } catch (e) { lines = []; }
  var dirty = false;
  var errorCount = 0;

  function fmt(x) {
    if (x == null) return '';
    if (x instanceof Error) return (x.name || 'Error') + ': ' + x.message;
    if (typeof x === 'object') { try { return JSON.stringify(x); } catch (e) { return String(x); } }
    return String(x);
  }

  function add(level, tag, args) {
    var msg = [];
    for (var i = 0; i < args.length; i++) msg.push(fmt(args[i]));
    var d = new Date();
    var line = FA.U ? (FA.U.pad(d.getHours()) + ':' + FA.U.pad(d.getMinutes()) + ':' + FA.U.pad(d.getSeconds())) : '';
    line += ' ' + level + ' [' + tag + '] ' + Redact.text(msg.join(' '));
    lines.push(line);
    if (lines.length > MAX) lines.splice(0, lines.length - MAX);
    if (level === 'E') errorCount++;
    dirty = true;
    // called on console itself: the Tizen 3.0 browser throws "Illegal invocation" for a detached console.log
    try { if (g.console) { if (level === 'E') g.console.error(line); else g.console.log(line); } } catch (e) { /* no console */ }
  }

  setInterval(function () {
    if (!dirty || !g.localStorage) return;
    dirty = false;
    try { g.localStorage.setItem(KEY, JSON.stringify(lines)); } catch (e) { /* storage full: keep memory only */ }
  }, 5000);

  var Log = {
    Redact: Redact,
    i: function (tag) { add('I', tag, Array.prototype.slice.call(arguments, 1)); },
    w: function (tag) { add('W', tag, Array.prototype.slice.call(arguments, 1)); },
    e: function (tag) { add('E', tag, Array.prototype.slice.call(arguments, 1)); },
    lines: function () { return lines.slice(); },
    clear: function () { lines = []; dirty = true; },
    get errorCount() { return errorCount; },
    set errorCount(v) { errorCount = v; }
  };

  if (g.addEventListener) {
    g.addEventListener('error', function (ev) { Log.e('js', (ev.message || 'error') + ' @' + (ev.filename || '').split('/').pop() + ':' + ev.lineno); });
  }

  FA.Log = Log;
})(typeof window !== 'undefined' ? window : global);
