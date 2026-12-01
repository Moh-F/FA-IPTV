/*
 * HTTP with timeouts, progress and clear error kinds. Cross-origin requests to the IPTV panel are allowed
 * by <access origin="*"> in config.xml (the TV web runtime does not apply CORS to packaged apps).
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};

  function HttpError(code, kind) {
    this.name = 'HttpError';
    this.code = code;
    this.kind = kind || (code ? 'http' : 'net');
    this.message = code ? 'HTTP ' + code : (kind || 'network');
  }
  HttpError.prototype = Object.create(Error.prototype);

  var stats = { rx: 0, requests: 0 };

  /**
   * opts: { timeout ms, type: 'text'|'arraybuffer', onProgress(loaded,total), method, body, headers }
   * Returns a Promise with an extra .abort().
   */
  function request(url, opts) {
    opts = opts || {};
    var xhr = new XMLHttpRequest();
    var p = new Promise(function (resolve, reject) {
      xhr.open(opts.method || 'GET', url, true);
      xhr.timeout = opts.timeout || 30000;
      if (opts.type) xhr.responseType = opts.type;
      var h = opts.headers || {};
      for (var k in h) { try { xhr.setRequestHeader(k, h[k]); } catch (e) { /* forbidden header */ } }
      xhr.onload = function () {
        var len = opts.type === 'arraybuffer' ? (xhr.response ? xhr.response.byteLength : 0) : (xhr.responseText || '').length;
        stats.rx += len;
        stats.requests++;
        if (xhr.status >= 200 && xhr.status < 300) resolve(opts.type ? xhr.response : xhr.responseText);
        else if (xhr.status === 0) reject(new HttpError(0, 'net'));
        else { var err = new HttpError(xhr.status); if (!opts.type) err.body = xhr.responseText; reject(err); }
      };
      xhr.onerror = function () { reject(new HttpError(0, 'net')); };
      xhr.ontimeout = function () { reject(new HttpError(0, 'timeout')); };
      xhr.onabort = function () { reject(new HttpError(0, 'abort')); };
      if (opts.onProgress) xhr.onprogress = function (e) { opts.onProgress(e.loaded, e.lengthComputable ? e.total : 0); };
      xhr.send(opts.body || null);
    });
    p.abort = function () { try { xhr.abort(); } catch (e) { /* ignore */ } };
    return p;
  }

  /** Text that may be gzip compressed (XMLTV .gz). */
  function getMaybeGzip(url, opts) {
    opts = FA.U.extend({}, opts || {}, { type: 'arraybuffer' });
    return request(url, opts).then(function (buf) {
      var bytes = new Uint8Array(buf);
      if (bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = FA.Inflate.gunzip(bytes);
      return FA.Inflate.utf8(bytes);
    });
  }

  FA.Net = {
    HttpError: HttpError,
    stats: stats,
    get: function (url, opts) { return request(url, opts); },
    request: request,
    getMaybeGzip: getMaybeGzip,
    json: function (url, opts) { return request(url, opts).then(function (t) { return JSON.parse(t); }); }
  };
})(typeof window !== 'undefined' ? window : global);
