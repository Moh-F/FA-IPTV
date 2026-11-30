/*
 * Small DEFLATE / gzip decoder for compressed XMLTV guides (.xml.gz). Chromium 47 has no DecompressionStream.
 * Canonical-Huffman decoder after RFC 1951. Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};

  var LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  var LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  var DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  var CLORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

  function Tree() { this.table = new Uint16Array(16); this.trans = new Uint16Array(288); }

  function build(t, lengths, off, num) {
    var i, offs = new Uint16Array(16), sum = 0;
    for (i = 0; i < 16; i++) t.table[i] = 0;
    for (i = 0; i < num; i++) t.table[lengths[off + i]]++;
    t.table[0] = 0;
    for (i = 0; i < 16; i++) { offs[i] = sum; sum += t.table[i]; }
    for (i = 0; i < num; i++) if (lengths[off + i]) t.trans[offs[lengths[off + i]]++] = i;
  }

  var fixedL = new Tree(), fixedD = new Tree();
  (function () {
    var l = new Uint8Array(288), i;
    for (i = 0; i < 144; i++) l[i] = 8;
    for (; i < 256; i++) l[i] = 9;
    for (; i < 280; i++) l[i] = 7;
    for (; i < 288; i++) l[i] = 8;
    build(fixedL, l, 0, 288);
    var d = new Uint8Array(30);
    for (i = 0; i < 30; i++) d[i] = 5;
    build(fixedD, d, 0, 30);
  })();

  function inflate(src, start) {
    var pos = start || 0, buf = 0, cnt = 0;
    var out = new Uint8Array(Math.max(1024, src.length * 4)), op = 0;

    function bit() {
      if (!cnt) { if (pos >= src.length) throw new Error('inflate: unexpected end'); buf = src[pos++]; cnt = 8; }
      var b = buf & 1; buf >>>= 1; cnt--; return b;
    }
    function bits(n) {
      var v = 0;
      for (var i = 0; i < n; i++) v |= bit() << i;
      return v;
    }
    function sym(t) {
      var sum = 0, cur = 0, len = 0;
      do { cur = 2 * cur + bit(); len++; sum += t.table[len]; cur -= t.table[len]; } while (cur >= 0 && len < 15);
      return t.trans[sum + cur];
    }
    function ensure(n) {
      if (op + n <= out.length) return;
      var size = out.length * 2;
      while (size < op + n) size *= 2;
      var o = new Uint8Array(size);
      o.set(out.subarray(0, op));
      out = o;
    }
    function block(lt, dt) {
      for (;;) {
        var s = sym(lt);
        if (s < 256) { ensure(1); out[op++] = s; continue; }
        if (s === 256) return;
        s -= 257;
        var len = LBASE[s] + bits(LEXT[s]);
        var ds = sym(dt);
        var dist = DBASE[ds] + bits(DEXT[ds]);
        ensure(len);
        for (var i = 0; i < len; i++) { out[op] = out[op - dist]; op++; }
      }
    }
    var lt = new Tree(), dt = new Tree();
    var lengths = new Uint8Array(288 + 32);
    var final;
    do {
      final = bit();
      var type = bits(2);
      if (type === 0) {
        cnt = 0; // align to byte
        var len = src[pos] | (src[pos + 1] << 8);
        pos += 4;
        ensure(len);
        out.set(src.subarray(pos, pos + len), op);
        op += len; pos += len;
      } else if (type === 1) {
        block(fixedL, fixedD);
      } else if (type === 2) {
        var hlit = bits(5) + 257, hdist = bits(5) + 1, hclen = bits(4) + 4, i;
        for (i = 0; i < 19; i++) lengths[i] = 0;
        for (i = 0; i < hclen; i++) lengths[CLORDER[i]] = bits(3);
        var ct = new Tree();
        build(ct, lengths, 0, 19);
        var n = 0, total = hlit + hdist;
        var ll = new Uint8Array(total);
        while (n < total) {
          var c = sym(ct);
          if (c < 16) ll[n++] = c;
          else {
            var rep, val = 0;
            if (c === 16) { val = ll[n - 1]; rep = 3 + bits(2); }
            else if (c === 17) rep = 3 + bits(3);
            else rep = 11 + bits(7);
            while (rep--) ll[n++] = val;
          }
        }
        build(lt, ll, 0, hlit);
        build(dt, ll, hlit, hdist);
        block(lt, dt);
      } else throw new Error('inflate: bad block type');
    } while (!final);
    return out.subarray(0, op);
  }

  function gunzip(b) {
    if (b[0] !== 0x1f || b[1] !== 0x8b || b[2] !== 8) throw new Error('not gzip');
    var flg = b[3], p = 10;
    if (flg & 4) p += 2 + (b[p] | (b[p + 1] << 8));
    if (flg & 8) { while (b[p]) p++; p++; }
    if (flg & 16) { while (b[p]) p++; p++; }
    if (flg & 2) p += 2;
    return inflate(b, p);
  }

  function utf8(bytes) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(bytes);
    var out = [], chunk = [], i = 0, n = bytes.length;
    while (i < n) {
      var c = bytes[i++];
      if (c >= 0xf0) { c = ((c & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63); c -= 0x10000; chunk.push(0xd800 + (c >> 10), 0xdc00 + (c & 1023)); }
      else if (c >= 0xe0) chunk.push(((c & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63));
      else if (c >= 0xc0) chunk.push(((c & 31) << 6) | (bytes[i++] & 63));
      else chunk.push(c);
      if (chunk.length > 8000) { out.push(String.fromCharCode.apply(null, chunk)); chunk = []; }
    }
    out.push(String.fromCharCode.apply(null, chunk));
    return out.join('');
  }

  FA.Inflate = { inflate: inflate, gunzip: gunzip, utf8: utf8 };
})(typeof window !== 'undefined' ? window : global);
