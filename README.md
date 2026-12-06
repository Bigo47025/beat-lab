<div align="center">

![Beat Lab: a 16-step drum grid, a synth note grid and a live scope](docs/lab.png)

[![Live](https://img.shields.io/badge/Live_app-GitHub_Pages-ff4fa8?style=flat-square&labelColor=0a0620)](https://bigo47025.github.io/beat-lab/)
[![No samples](https://img.shields.io/badge/Sounds-100%25_synthesized-4fe3ff?style=flat-square&labelColor=0a0620)](#how-the-sounds-are-made)
[![License](https://img.shields.io/badge/License-MIT-lightgrey?style=flat-square&labelColor=0a0620)](LICENSE)

</div>

# Beat Lab

A drum machine and synth that runs in your browser. Click in a beat, press play, and hear it. There are **no audio files anywhere in this project**: every kick, snare, hat and bass note is built from oscillators and filtered noise by the Web Audio API at the moment it plays.

**[Open the live app](https://bigo47025.github.io/beat-lab/)**

## What you can do

- **16-step sequencer** with 8 drum voices: kick, snare, clap, closed hat, open hat, tom, cowbell and a laser "zap"
- **Synth line**: a grid of 8 notes (a two-octave minor pentatonic scale, so everything sounds good together) with one note per step. Pick the wave (saw, square, triangle or sine), the key, the octave and the filter
- **Click or drag** across cells to paint a beat; hear each drum as you place it
- **Tempo** from 60 to 200 BPM and **swing** from 0 to 100%
- **Six presets**: Boom bap, Four on the floor, Trap, Space cowboy, Synthwave and Breakbeat. **Randomize** makes a new pattern that always keeps a backbeat
- **Mute** any drum with its **M** button; master volume slider
- A **live scope** shows the waveform and spectrum while you play
- **Download WAV**: renders 1, 2, 4 or 8 bars to a 44.1 kHz stereo `.wav` file you can drop into any editor
- **Space** plays and stops. Works with touch. Your last beat and settings are remembered in this browser

## Screenshots

| Trap preset | On a phone |
| :---: | :---: |
| <img src="docs/trap.png" width="460" alt="Trap preset playing"> | <img src="docs/mobile.png" width="200" alt="Beat Lab on a phone"> |

## How the sounds are made

Each voice is a few lines of Web Audio code. For example, the kick is a sine wave that sweeps quickly from 150 Hz down to 42 Hz, plus a tiny click at the start:

```js
// audio.js: the kick drum
kick: function (ctx, out, t, v) {
  var g = env(ctx, out, t, 1.0 * v, 0.5);          // loudness: jump up, then fade over half a second
  osc(ctx, "sine", 150, 42, t, 0.18, g);            // pitch: sweep 150 Hz down to 42 Hz in 0.18 s
  var c = env(ctx, out, t, 0.25 * v, 0.02);
  osc(ctx, "triangle", 900, 120, t, 0.02, c);       // a very short "click" on top
}
```

| Sound | Recipe |
| --- | --- |
| Kick, tom | Sine wave with a falling pitch |
| Snare | High-passed noise plus a short triangle "body" |
| Clap | Three quick noise bursts and a longer tail, band-passed |
| Hats | Very bright (high-passed) noise, short or long |
| Cowbell | Two square waves at 540 and 800 Hz through a band-pass filter |
| Zap | Sawtooth wave sweeping down through a closing resonant filter |
| Synth | One or two (slightly detuned) oscillators through a low-pass filter that closes as the note fades |

The noise comes from a tiny seeded random generator rather than from a recording, so every export of the same beat sounds identical.

## How timing stays tight

JavaScript timers wobble, so the app never plays a sound "when the timer fires". Instead a timer wakes every 25 ms and schedules every step that starts in the next 120 ms on the **audio clock**, which is sample-accurate:

```js
// app.js: the look-ahead scheduler
function schedule() {
  while (nextTime < ctx.currentTime + 0.12) {
    A.playStep(ctx, master.input, state, nextStep, nextTime);   // sound is told exactly when to start
    nextStep = (nextStep + 1) % P.STEPS;
    if (nextStep === 0) loopStart += P.STEPS * P.stepDur(state.bpm);
    nextTime = Math.max(nextTime + 0.01, loopStart + P.stepTime(nextStep, state.bpm, state.swing));
  }
}
```

Swing delays every second 16th note by up to a third of a step.

## WAV export

The export reuses the same voice code. It builds an `OfflineAudioContext` (an audio engine that runs faster than real time and plays to memory instead of speakers), schedules the pattern for the chosen number of bars plus a short tail, then `wav.js` writes a plain 16-bit PCM file, normalized to about -1 dB. Nothing is uploaded.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `styles.css` | The page and its space-cowboy look |
| `pattern.js` | The music data: presets, step timing, swing, notes, mute, randomize (no sound code, unit-tested) |
| `audio.js` | The synthesized voices, the synth, the master chain and the offline render |
| `wav.js` | Writes the `.wav` file |
| `app.js` | Buttons, grids, the scheduler, the scope, saving |
| `tests/` | Node unit tests, a headless-Chrome test that plays and exports, and the screenshot script |

## Privacy

Everything happens in your browser. No accounts, no cookies, no network requests after the page loads. The only thing stored is your last beat, in `localStorage` on your own device.

## Run it yourself

Plain HTML, CSS and JavaScript, so any static server works:

```sh
python3 -m http.server 8812       # then open http://localhost:8812
node tests/logic.test.js          # unit tests, no install needed
npm i puppeteer-core && node tests/browser.test.js   # plays the beat and exports a WAV; needs Chrome (set CHROME=/path)
```

## License

[MIT](LICENSE)
