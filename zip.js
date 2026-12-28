/* Minimal ZIP reader for the browser — no libraries, uses DecompressionStream('deflate-raw') */
window.HaidarZip = (function () {
  'use strict';

  var MAX_FILE = 50 * 1024 * 1024;     // GitHub's practical per-file limit through the API
  var MAX_TOTAL = 300 * 1024 * 1024;   // memory guard

  function u16(dv, o) { return dv.getUint16(o, true); }
  function u32(dv, o) { return dv.getUint32(o, true); }
  function u64(dv, o) { return Number(dv.getBigUint64(o, true)); }

  async function inflateRaw(comp) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('This browser cannot unzip in the page (DecompressionStream is missing). Use a recent Chrome, Edge or Safari.');
    }
    var stream = new Blob([comp]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    var buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  function isJunk(name) {
    return name.indexOf('__MACOSX/') === 0 ||
      /(^|\/)\.DS_Store$/.test(name) ||
      /(^|\/)Thumbs\.db$/i.test(name) ||
      /(^|\/)desktop\.ini$/i.test(name);
  }

  function cleanPath(p) {
    var parts = String(p).replace(/\\/g, '/').split('/');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var s = parts[i];
      if (!s || s === '.') continue;
      if (s === '..') { out.pop(); continue; }
      out.push(s);
    }
    return out.join('/');
  }

  function commonRoot(paths) {
    if (!paths.length) return '';
    var first = paths[0].split('/');
    if (first.length < 2) return '';
    var root = first[0] + '/';
    for (var i = 1; i < paths.length; i++) {
      if (paths[i].indexOf(root) !== 0) return '';
    }
    return root;
  }

  /** Reads a ZIP and returns { files: [{path, bytes, size}], skipped: [reason] } */
  async function read(arrayBuffer) {
    var bytes = new Uint8Array(arrayBuffer);
    var dv = new DataView(arrayBuffer);
    if (bytes.length < 22) throw new Error('This file is too small to be a ZIP archive.');

    var eocd = -1;
    var floor = Math.max(0, bytes.length - 66000);
    for (var i = bytes.length - 22; i >= floor; i--) {
      if (u32(dv, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('This is not a valid ZIP archive. Make sure it is ZIP and not RAR or 7z.');

    var count = u16(dv, eocd + 10);
    var cdSize = u32(dv, eocd + 12);
    var cdOffset = u32(dv, eocd + 16);

    if (count === 0xffff || cdOffset === 0xffffffff || cdSize === 0xffffffff) {
      var loc = eocd - 20;
      if (loc >= 0 && u32(dv, loc) === 0x07064b50) {
        var z64 = u64(dv, loc + 8);
        if (z64 + 56 <= bytes.length && u32(dv, z64) === 0x06064b50) {
          count = u64(dv, z64 + 32);
          cdSize = u64(dv, z64 + 40);
          cdOffset = u64(dv, z64 + 48);
        }
      }
    }
    if (cdOffset + cdSize > bytes.length + 1) throw new Error('Damaged ZIP: the central directory is outside the file.');

    var decoder = new TextDecoder('utf-8');
    var files = [];
    var skipped = [];
    var total = 0;
    var p = cdOffset;
    var end = Math.min(cdOffset + cdSize, bytes.length);
    var seen = {};

    for (var n = 0; n < count && p + 46 <= end; n++) {
      if (u32(dv, p) !== 0x02014b50) break;
      var flags = u16(dv, p + 8);
      var method = u16(dv, p + 10);
      var compSize = u32(dv, p + 20);
      var uncompSize = u32(dv, p + 24);
      var nameLen = u16(dv, p + 28);
      var extraLen = u16(dv, p + 30);
      var commentLen = u16(dv, p + 32);
      var extAttr = u32(dv, p + 38);
      var localOffset = u32(dv, p + 42);

      var name = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen));

      if (compSize === 0xffffffff || uncompSize === 0xffffffff || localOffset === 0xffffffff) {
        var e = p + 46 + nameLen;
        var exEnd = e + extraLen;
        while (e + 4 <= exEnd) {
          var id = u16(dv, e), sz = u16(dv, e + 2);
          if (id === 0x0001) {
            var q = e + 4;
            if (uncompSize === 0xffffffff) { uncompSize = u64(dv, q); q += 8; }
            if (compSize === 0xffffffff) { compSize = u64(dv, q); q += 8; }
            if (localOffset === 0xffffffff) { localOffset = u64(dv, q); q += 8; }
            break;
          }
          e += 4 + sz;
        }
      }

      p += 46 + nameLen + extraLen + commentLen;

      var mode = (extAttr >>> 16) & 0xFFFF;
      var isDir = name.charAt(name.length - 1) === '/' || (mode & 0xF000) === 0x4000 || (extAttr & 0x10) !== 0;
      if (isDir) continue;

      var path = cleanPath(name);
      if (!path) continue;
      if (isJunk(path)) { skipped.push(path); continue; }
      if (flags & 0x0001) { skipped.push(path + ' (password protected)'); continue; }
      if (seen[path]) { skipped.push(path + ' (duplicate)'); continue; }

      if (localOffset + 30 > bytes.length || u32(dv, localOffset) !== 0x04034b50) {
        skipped.push(path + ' (bad header)');
        continue;
      }
      var lNameLen = u16(dv, localOffset + 26);
      var lExtraLen = u16(dv, localOffset + 28);
      var dataStart = localOffset + 30 + lNameLen + lExtraLen;
      var comp = bytes.subarray(dataStart, dataStart + compSize);

      var out;
      try {
        if (method === 0) out = comp;
        else if (method === 8) out = await inflateRaw(comp);
        else { skipped.push(path + ' (unsupported compression)'); continue; }
      } catch (err) {
        skipped.push(path + ' (could not inflate)');
        continue;
      }

      if (out.length > MAX_FILE) { skipped.push(path + ' (larger than 50 MB)'); continue; }
      total += out.length;
      if (total > MAX_TOTAL) throw new Error('The archive is over 300 MB once extracted. Split it into smaller parts.');

      seen[path] = true;
      files.push({ path: path, bytes: out, size: out.length });
    }

    if (!files.length) throw new Error('No uploadable files were found inside the archive.');
    return { files: files, skipped: skipped };
  }

  /* ---------- writing ---------- */

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  async function deflateRaw(bytes) {
    if (typeof CompressionStream === 'undefined') return null;
    try {
      var stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      var buf = await new Response(stream).arrayBuffer();
      var out = new Uint8Array(buf);
      return out.length < bytes.length ? out : null;
    } catch (err) {
      return null;
    }
  }

  /**
   * Build a ZIP archive in the page.
   * entries: [{ path, bytes }]  ->  Promise<Uint8Array>
   */
  async function create(entries, onProgress) {
    var list = (entries || []).filter(function (e) { return e && e.path; });
    if (!list.length) throw new Error('There is nothing to put in the archive.');
    var now = new Date();
    var dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() / 2) & 31);
    var dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);

    var parts = [];
    var central = [];
    var offset = 0;
    var enc = new TextEncoder();

    for (var i = 0; i < list.length; i++) {
      var name = enc.encode(String(list[i].path).replace(/^\/+/, ''));
      var data = list[i].bytes instanceof Uint8Array ? list[i].bytes : new Uint8Array(list[i].bytes);
      var comp = await deflateRaw(data);
      var method = comp ? 8 : 0;
      var body = comp || data;
      var crc = crc32(data);

      var local = new Uint8Array(30 + name.length);
      var lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, method, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, body.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, name.length, true);
      lv.setUint16(28, 0, true);
      local.set(name, 30);
      parts.push(local, body);

      var cd = new Uint8Array(46 + name.length);
      var cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, method, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, body.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint32(42, offset, true);
      cd.set(name, 46);
      central.push(cd);

      offset += local.length + body.length;
      if (onProgress) onProgress(i + 1, list.length, list[i].path);
    }

    var cdSize = central.reduce(function (a, c) { return a + c.length; }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, list.length, true);
    ev.setUint16(10, list.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);

    var all = parts.concat(central, [end]);
    var total = all.reduce(function (a, p) { return a + p.length; }, 0);
    var out = new Uint8Array(total);
    var pos = 0;
    for (var j = 0; j < all.length; j++) { out.set(all[j], pos); pos += all[j].length; }
    return out;
  }

  return { read: read, create: create, commonRoot: commonRoot, cleanPath: cleanPath, MAX_FILE: MAX_FILE };
})();
