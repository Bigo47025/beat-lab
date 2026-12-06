// Run: node tests/logic.test.js   (no dependencies)
const assert = require('assert');
global.self = global;
const P = require('../assets/js/pattern.js'); const W = require('../assets/js/wav.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('ok   ' + m); };

Object.keys(P.PRESETS).forEach(name => {
  const s = P.fromPreset(name);
  ok(P.TRACKS.every(t => s.tracks[t.id].length === 16) && s.notes.length === 16, 'preset "' + name + '" has 16 steps on every line');
  ok(s.bpm >= 60 && s.bpm <= 200, 'preset "' + name + '" tempo is in range (' + s.bpm + ')');
});
ok(P.isEmpty(P.fromPreset('Empty')) && !P.isEmpty(P.fromPreset('Trap')), 'Empty preset is empty, others are not');

// timing
ok(Math.abs(P.stepDur(120) - 0.125) < 1e-9, 'a 16th note at 120 BPM lasts 0.125 s');
ok(P.stepTime(2, 120, 50) === 0.25 && P.stepTime(1, 120, 0) === 0.125, 'even steps never move; zero swing is straight');
ok(P.stepTime(1, 120, 100) > P.stepTime(1, 120, 0) && P.stepTime(1, 120, 100) < P.stepTime(2, 120, 0), 'swing delays off-beats but keeps them before the next step');

// notes
ok(Math.abs(P.midiToFreq(69) - 440) < 1e-9, 'MIDI 69 is 440 Hz');
const s0 = P.fromPreset('Boom bap');
ok(P.noteName(P.rowToMidi(s0, 7)) === 'A2' && Math.abs(P.midiToFreq(P.rowToMidi(s0, 7)) - 110) < 1e-9, 'Boom bap bottom synth row is A2 = 110 Hz');
ok(P.rowToMidi(s0, 0) - P.rowToMidi(s0, 7) === 17, 'top row is 17 semitones above the root');

// events and mute
const s1 = P.fromPreset('Four on the floor');
ok(P.eventsAt(s1, 0).drums.some(d => d.track === 'kick') && P.eventsAt(s1, 0).note, 'step 0 of Four on the floor has a kick and a bass note');
s1.mute.kick = true; ok(!P.eventsAt(s1, 0).drums.some(d => d.track === 'kick'), 'muting a track silences it');
s1.synthMute = true; ok(P.eventsAt(s1, 0).note === null, 'muting the synth silences the note');

// editing
const s2 = P.fromPreset('Empty');
ok(P.toggleStep(s2, 'snare', 4) === 1 && P.toggleStep(s2, 'snare', 4) === 0, 'toggleStep flips a cell on and off');
ok(P.setNote(s2, 3, 5) === 5 && P.setNote(s2, 3, 5) === -1 && P.setNote(s2, 3, 2) === 2, 'setNote adds, removes and moves a note');
const seeded = (() => { let x = 7; return () => (x = (x * 16807) % 2147483647) / 2147483647; })();
P.randomize(s2, seeded); ok(s2.tracks.snare[4] === 1 && s2.tracks.snare[12] === 1 && s2.tracks.kick[0] === 1, 'randomize always keeps a backbeat');
P.clear(s2); ok(P.isEmpty(s2), 'clear empties the pattern');

// saved-state safety
ok(P.sanitize(null) === null && P.sanitize('x') === null, 'garbage saved state is rejected');
const dirty = P.sanitize({ bpm: 9999, swing: -5, wave: 'evil', tracks: { kick: [1, 1] }, notes: [99] });
ok(dirty.bpm === 200 && dirty.swing === 0 && dirty.wave === 'sawtooth' && dirty.tracks.kick.length === 16 && dirty.notes.length === 16, 'out-of-range saved values are clamped to safe ones');

// WAV
const ch = [new Float32Array([0, 0.5, -0.5, 1]), new Float32Array([0, 0.25, -0.25, -1])];
const wav = W.encodeWAV(ch, 44100, false), h = W.readHeader(wav);
ok(h.riff === 'RIFF' && h.wave === 'WAVE' && h.fmt === 'fmt ' && h.data === 'data' && h.format === 1 && h.bits === 16, 'WAV header is valid PCM 16-bit');
ok(h.channels === 2 && h.sampleRate === 44100 && h.frames === 4 && wav.length === 44 + 16, 'WAV size matches the samples');
const dv = new DataView(wav.buffer); ok(Math.abs(dv.getInt16(48, true) - 16383) <= 1 && dv.getInt16(52, true) < -16000, 'samples are encoded correctly');
const norm = W.encodeWAV([new Float32Array([0.1, -0.2])], 8000, true), peak = Math.max(...[0, 1].map(i => Math.abs(new DataView(norm.buffer).getInt16(44 + i * 2, true))));
ok(peak > 28000 && peak < 30000, 'normalize lifts the peak to about -1 dB');
console.log('\n' + n + ' checks passed');
