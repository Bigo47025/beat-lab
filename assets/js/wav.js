/* Beat Lab: turns audio into a .wav file. Plain 16-bit PCM, so any player or editor opens it. */
(function (root) {
  "use strict";

  // channels: array of Float32Array (one per channel, same length). Returns a Uint8Array holding the whole file.
  // normalize: scale so the loudest sample sits at about -1 dB (never makes it louder than needed).
  function encodeWAV(channels, sampleRate, normalize) {
    var nch = channels.length, len = channels[0].length, peak = 0, i, c;
    if (normalize) {
      for (c = 0; c < nch; c++) for (i = 0; i < len; i++) { var a = Math.abs(channels[c][i]); if (a > peak) peak = a; }
    }
    var gain = normalize && peak > 0 ? 0.89 / peak : 1;
    var bytes = len * nch * 2, buf = new ArrayBuffer(44 + bytes), v = new DataView(buf);
    function str(o, s) { for (var k = 0; k < s.length; k++) v.setUint8(o + k, s.charCodeAt(k)); }
    str(0, "RIFF"); v.setUint32(4, 36 + bytes, true); str(8, "WAVE"); str(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nch, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * nch * 2, true); v.setUint16(32, nch * 2, true); v.setUint16(34, 16, true);
    str(36, "data"); v.setUint32(40, bytes, true);
    var o = 44;
    for (i = 0; i < len; i++) for (c = 0; c < nch; c++) {
      var s = Math.max(-1, Math.min(1, channels[c][i] * gain));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2;
    }
    return new Uint8Array(buf);
  }

  // Reads the header back, so tests (and curious people) can check a file.
  function readHeader(bytes) {
    var v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    function str(o, n) { var s = ""; for (var k = 0; k < n; k++) s += String.fromCharCode(v.getUint8(o + k)); return s; }
    return { riff: str(0, 4), wave: str(8, 4), fmt: str(12, 4), format: v.getUint16(20, true), channels: v.getUint16(22, true), sampleRate: v.getUint32(24, true),
      bits: v.getUint16(34, true), data: str(36, 4), dataBytes: v.getUint32(40, true), frames: v.getUint32(40, true) / (v.getUint16(22, true) * 2) };
  }

  var api = { encodeWAV: encodeWAV, readHeader: readHeader };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.BeatWav = api;
})(typeof self !== "undefined" ? self : this);
