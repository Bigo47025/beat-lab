/* Beat Lab: the pattern logic. No audio and no DOM in here, so the browser and the Node tests share it. */
(function (root) {
  "use strict";

  var STEPS = 16;
  var TRACKS = [
    { id: "kick",  name: "Kick",     color: "#ff4fa8" },
    { id: "snare", name: "Snare",    color: "#ff9e3d" },
    { id: "clap",  name: "Clap",     color: "#ffd36b" },
    { id: "hat",   name: "Hat",      color: "#5dffa8" },
    { id: "open",  name: "Open hat", color: "#4fe3ff" },
    { id: "tom",   name: "Tom",      color: "#8f7bff" },
    { id: "bell",  name: "Cowbell",  color: "#ffb0d8" },
    { id: "zap",   name: "Zap",      color: "#b6ff6b" }
  ];
  // Minor pentatonic, two octaves: semitones above the root, top row first.
  var SCALE = [17, 15, 12, 10, 7, 5, 3, 0];
  var NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

  function row(str) { var a = []; for (var i = 0; i < STEPS; i++) a.push(str.charAt(i) === "x" ? 1 : 0); return a; }
  // Synth line: one character per step; "." is a rest, 0-7 is the row (0 = top, 7 = root note).
  function line(str) { var a = []; for (var i = 0; i < STEPS; i++) { var c = str.charAt(i); a.push(c === "." ? -1 : +c); } return a; }

  var PRESETS = {
    "Boom bap": { bpm: 90, swing: 30, wave: "sawtooth", root: 9, octave: 2,
      drums: { kick: "x.....x...x.....", snare: "....x.......x...", clap: "................", hat: "x.x.x.x.x.x.x.x.", open: "..............x.", tom: "................", bell: "................", zap: "................" },
      synth: ".......7.......5." },
    "Four on the floor": { bpm: 124, swing: 0, wave: "square", root: 9, octave: 2,
      drums: { kick: "x...x...x...x...", snare: "................", clap: "....x.......x...", hat: "..x...x...x...x.", open: "..x...x...x...x.", tom: "................", bell: "................", zap: "...............x" },
      synth: "7.7.7.7.7.7.7.7." },
    "Trap": { bpm: 140, swing: 0, wave: "sine", root: 6, octave: 2,
      drums: { kick: "x.....x..x......", snare: "........x.......", clap: "........x.......", hat: "xxxxxxxxxxxxxxxx", open: "......x.......x.", tom: "..............x.", bell: "................", zap: "................" },
      synth: "7.......7.5....." },
    "Space cowboy": { bpm: 104, swing: 45, wave: "triangle", root: 4, octave: 2,
      drums: { kick: "x..x..x...x..x..", snare: "....x.......x...", clap: "................", hat: "x.xxx.xxx.xxx.xx", open: "...........x....", tom: ".....x..........", bell: "..x...x...x...x.", zap: "............x..." },
      synth: "7..5..3..5..7.2." },
    "Synthwave": { bpm: 110, swing: 0, wave: "sawtooth", root: 4, octave: 2,
      drums: { kick: "x...x...x...x...", snare: "....x.......x...", clap: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", open: "..x...x...x...x.", tom: "..............xx", bell: "................", zap: "................" },
      synth: "7.77.7.7.5.55.5." },
    "Breakbeat": { bpm: 134, swing: 10, wave: "square", root: 2, octave: 2,
      drums: { kick: "x.....x...x....x", snare: "....x..x.x..x...", clap: "................", hat: "x.xxx.xxx.x.x.xx", open: "......x.......x.", tom: ".........x......", bell: "................", zap: "...............x" },
      synth: "7.....7...5....." },
    "Empty": { bpm: 100, swing: 0, wave: "sawtooth", root: 9, octave: 2,
      drums: { kick: "................", snare: "................", clap: "................", hat: "................", open: "................", tom: "................", bell: "................", zap: "................" },
      synth: "................" }
  };

  function fromPreset(name) {
    var p = PRESETS[name]; if (!p) throw new Error("Unknown preset " + name);
    var st = { preset: name, bpm: p.bpm, swing: p.swing, wave: p.wave, root: p.root, octave: p.octave, cutoff: 2400, master: 0.8,
      tracks: {}, vol: {}, mute: {}, notes: line(p.synth), synthVol: 0.7, synthMute: false };
    TRACKS.forEach(function (t) { st.tracks[t.id] = row(p.drums[t.id]); st.vol[t.id] = 0.85; st.mute[t.id] = false; });
    return st;
  }
  function clone(st) { return JSON.parse(JSON.stringify(st)); }

  // Seconds per 16th note, and how late an off-beat 16th lands when swing is on (0 to 100).
  function stepDur(bpm) { return 60 / bpm / 4; }
  function swingOffset(step, bpm, swing) { return step % 2 === 1 ? (swing / 100) * (stepDur(bpm) / 3) : 0; }
  function stepTime(step, bpm, swing) { return step * stepDur(bpm) + swingOffset(step, bpm, swing); }

  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  // MIDI note for a synth row: octave 2 and root A gives A2 (110 Hz) on the bottom row.
  function rowToMidi(st, r) { return 12 * (st.octave + 1) + st.root + SCALE[r]; }
  function noteName(midi) { return NOTE_NAMES[midi % 12] + (Math.floor(midi / 12) - 1); }

  // Everything that should sound on one step. Muted tracks stay silent; the synth has one note per step.
  function eventsAt(st, step) {
    var drums = [];
    TRACKS.forEach(function (t) {
      if (st.tracks[t.id][step] && !st.mute[t.id]) drums.push({ track: t.id, vel: st.vol[t.id] });
    });
    var r = st.notes[step], note = null;
    if (r >= 0 && !st.synthMute) { var m = rowToMidi(st, r); note = { row: r, midi: m, freq: midiToFreq(m), vel: st.synthVol }; }
    return { drums: drums, note: note };
  }

  function toggleStep(st, track, step, value) { st.tracks[track][step] = value == null ? (st.tracks[track][step] ? 0 : 1) : (value ? 1 : 0); return st.tracks[track][step]; }
  // Clicking the lit cell in a synth column switches it off; clicking another cell moves the note.
  function setNote(st, step, r) { st.notes[step] = st.notes[step] === r ? -1 : r; return st.notes[step]; }

  // A fresh pattern from a random generator you pass in (so tests can make it repeatable).
  function randomize(st, rnd) {
    var chance = { kick: 0.22, snare: 0.12, clap: 0.1, hat: 0.5, open: 0.12, tom: 0.1, bell: 0.1, zap: 0.05 };
    TRACKS.forEach(function (t) { for (var i = 0; i < STEPS; i++) st.tracks[t.id][i] = rnd() < chance[t.id] ? 1 : 0; });
    for (var k = 0; k < STEPS; k += 4) st.tracks.kick[k] = k % 8 === 0 ? 1 : st.tracks.kick[k];
    st.tracks.snare[4] = 1; st.tracks.snare[12] = 1;
    for (var j = 0; j < STEPS; j++) st.notes[j] = rnd() < 0.45 ? (rnd() < 0.5 ? 7 : Math.floor(rnd() * 8)) : -1;
    return st;
  }

  function clear(st) { TRACKS.forEach(function (t) { st.tracks[t.id] = row("................"); }); st.notes = line("................"); return st; }
  function isEmpty(st) { return TRACKS.every(function (t) { return st.tracks[t.id].every(function (v) { return !v; }); }) && st.notes.every(function (n) { return n < 0; }); }

  // Bring a saved state (from localStorage) back to a safe shape; returns null if it is not usable.
  function sanitize(x) {
    try {
      if (!x || typeof x !== "object") return null;
      var base = fromPreset("Boom bap"), out = clone(base);
      ["bpm", "swing", "cutoff", "master", "synthVol", "root", "octave"].forEach(function (k) { if (typeof x[k] === "number" && isFinite(x[k])) out[k] = x[k]; });
      out.bpm = Math.min(200, Math.max(60, Math.round(out.bpm))); out.swing = Math.min(100, Math.max(0, out.swing));
      out.cutoff = Math.min(8000, Math.max(200, out.cutoff)); out.master = Math.min(1, Math.max(0, out.master));
      out.synthVol = Math.min(1, Math.max(0, out.synthVol));
      out.root = Math.min(11, Math.max(0, Math.round(out.root))); out.octave = Math.min(4, Math.max(1, Math.round(out.octave)));
      if (["sine", "triangle", "sawtooth", "square"].indexOf(x.wave) >= 0) out.wave = x.wave;
      if (typeof x.preset === "string") out.preset = x.preset;
      TRACKS.forEach(function (t) {
        var a = x.tracks && x.tracks[t.id];
        if (Array.isArray(a) && a.length === STEPS) out.tracks[t.id] = a.map(function (v) { return v ? 1 : 0; });
        if (x.vol && typeof x.vol[t.id] === "number") out.vol[t.id] = Math.min(1, Math.max(0, x.vol[t.id]));
        if (x.mute && x.mute[t.id]) out.mute[t.id] = true;
      });
      if (Array.isArray(x.notes) && x.notes.length === STEPS) out.notes = x.notes.map(function (n) { n = Math.round(+n); return n >= 0 && n < SCALE.length ? n : -1; });
      out.synthMute = !!x.synthMute;
      return out;
    } catch (e) { return null; }
  }

  var api = { STEPS: STEPS, TRACKS: TRACKS, SCALE: SCALE, PRESETS: PRESETS, fromPreset: fromPreset, clone: clone, stepDur: stepDur, swingOffset: swingOffset, stepTime: stepTime,
    midiToFreq: midiToFreq, rowToMidi: rowToMidi, noteName: noteName, eventsAt: eventsAt, toggleStep: toggleStep, setNote: setNote, randomize: randomize, clear: clear, isEmpty: isEmpty, sanitize: sanitize };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.BeatPattern = api;
})(typeof self !== "undefined" ? self : this);
