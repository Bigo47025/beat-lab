/* Beat Lab: every sound is built from oscillators and filtered noise at play time. There are no audio files.
 * The same voice code plays live (AudioContext) and renders the WAV export (OfflineAudioContext). */
(function (root) {
  "use strict";
  var P = root.BeatPattern || (typeof require !== "undefined" ? require("./pattern.js") : null);

  // A second of white noise from a tiny seeded generator, so a render always sounds the same.
  var noiseCache = new WeakMap();
  function noise(ctx) {
    if (noiseCache.has(ctx)) return noiseCache.get(ctx);
    var buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0), x = 22222;
    for (var i = 0; i < d.length; i++) { x = (x * 1664525 + 1013904223) >>> 0; d[i] = x / 2147483648 - 1; }
    noiseCache.set(ctx, buf); return buf;
  }

  function env(ctx, out, t, peak, decay) {
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    g.connect(out); return g;
  }
  function osc(ctx, type, f0, f1, t, dur, dest) {
    var o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(dest); o.start(t); o.stop(t + dur + 0.05); return o;
  }
  function burst(ctx, type, freq, q, t, dur, dest, offset) {
    var s = ctx.createBufferSource(); s.buffer = noise(ctx);
    var f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    s.connect(f); f.connect(dest); s.start(t, offset || 0, dur + 0.05); return s;
  }

  var VOICES = {
    kick: function (ctx, out, t, v) {
      var g = env(ctx, out, t, 1.0 * v, 0.5); osc(ctx, "sine", 150, 42, t, 0.18, g);
      var c = env(ctx, out, t, 0.25 * v, 0.02); osc(ctx, "triangle", 900, 120, t, 0.02, c);
    },
    snare: function (ctx, out, t, v) {
      burst(ctx, "highpass", 1500, 0.7, t, 0.22, env(ctx, out, t, 0.55 * v, 0.2), 0.1);
      osc(ctx, "triangle", 210, 120, t, 0.12, env(ctx, out, t, 0.5 * v, 0.12));
    },
    clap: function (ctx, out, t, v) {
      [0, 0.011, 0.024].forEach(function (d, i) { burst(ctx, "bandpass", 1300, 1.2, t + d, 0.02, env(ctx, out, t + d, 0.5 * v, 0.03), 0.2 + i * 0.1); });
      burst(ctx, "bandpass", 1300, 1.0, t + 0.03, 0.18, env(ctx, out, t + 0.03, 0.45 * v, 0.17), 0.5);
    },
    hat: function (ctx, out, t, v) { burst(ctx, "highpass", 7500, 0.8, t, 0.05, env(ctx, out, t, 0.3 * v, 0.05), 0.3); },
    open: function (ctx, out, t, v) { burst(ctx, "highpass", 6500, 0.8, t, 0.3, env(ctx, out, t, 0.3 * v, 0.3), 0.6); },
    tom: function (ctx, out, t, v) { osc(ctx, "sine", 220, 85, t, 0.28, env(ctx, out, t, 0.8 * v, 0.3)); },
    bell: function (ctx, out, t, v) {
      var f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 820; f.Q.value = 1.4; f.connect(env(ctx, out, t, 0.45 * v, 0.28));
      osc(ctx, "square", 540, 540, t, 0.28, f); osc(ctx, "square", 800, 800, t, 0.28, f);
    },
    zap: function (ctx, out, t, v) {
      var f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.2); f.Q.value = 6;
      f.connect(env(ctx, out, t, 0.35 * v, 0.22)); osc(ctx, "sawtooth", 1900, 90, t, 0.2, f);
    }
  };

  // The synth: one oscillator through a low-pass filter that closes as the note fades.
  function playNote(ctx, out, t, freq, vel, dur, wave, cutoff) {
    var f = ctx.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 5;
    f.frequency.setValueAtTime(Math.min(12000, cutoff * 2.5), t); f.frequency.exponentialRampToValueAtTime(Math.max(150, cutoff * 0.35), t + dur);
    var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.32 * vel), t + 0.01);
    g.gain.setValueAtTime(Math.max(0.0002, 0.28 * vel), t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    f.connect(g); g.connect(out);
    osc(ctx, wave, freq, freq, t, dur + 0.08, f);
    if (wave === "sawtooth" || wave === "square") { var o2 = osc(ctx, wave, freq, freq, t, dur + 0.08, f); o2.detune.value = 9; }
  }

  // Master chain: gain -> gentle compressor -> analyser (for the scope) -> speakers (or the offline render).
  function master(ctx, level) {
    var m = ctx.createGain(); m.gain.value = level;
    var c = ctx.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 4; c.attack.value = 0.004; c.release.value = 0.12;
    var a = ctx.createAnalyser(); a.fftSize = 1024; a.smoothingTimeConstant = 0.6;
    m.connect(c); c.connect(a); a.connect(ctx.destination);
    return { input: m, gain: m, analyser: a };
  }

  // Plays whatever is on one step at time t.
  function playStep(ctx, out, st, step, t) {
    var ev = P.eventsAt(st, step);
    ev.drums.forEach(function (d) { VOICES[d.track](ctx, out, t, d.vel); });
    if (ev.note) playNote(ctx, out, t, ev.note.freq, ev.note.vel, P.stepDur(st.bpm) * 0.9, st.wave, st.cutoff);
  }

  // Draws the pattern into an OfflineAudioContext and resolves with an AudioBuffer (loops x 16 steps, plus a tail for ringing sounds).
  function renderOffline(st, loops, sampleRate) {
    sampleRate = sampleRate || 44100; loops = loops || 2;
    var total = loops * P.STEPS * P.stepDur(st.bpm) + 1.2;
    var Off = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    var ctx = new Off(2, Math.ceil(total * sampleRate), sampleRate);
    var m = master(ctx, st.master);
    for (var i = 0; i < loops * P.STEPS; i++) playStep(ctx, m.input, st, i % P.STEPS, 0.05 + Math.floor(i / P.STEPS) * P.STEPS * P.stepDur(st.bpm) + P.stepTime(i % P.STEPS, st.bpm, st.swing));
    return ctx.startRendering();
  }

  var api = { VOICES: VOICES, playNote: playNote, playStep: playStep, master: master, renderOffline: renderOffline };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.BeatAudio = api;
})(typeof self !== "undefined" ? self : this);
