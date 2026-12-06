/* Beat Lab: the page. pattern.js holds the music data, audio.js makes the sound, this file connects them to buttons. */
(function () {
  "use strict";
  var P = window.BeatPattern, A = window.BeatAudio, W = window.BeatWav;
  var KEY = "beat-lab-v1";
  var NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

  var state = load() || P.fromPreset("Boom bap");
  var ctx = null, master = null, playing = false, nextStep = 0, nextTime = 0, timer = null, uiStep = -1, queue = [];

  function el(id) { return document.getElementById(id); }
  function load() { try { return P.sanitize(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode: fine */ } }
  function toast(t) { el("toast").textContent = t; clearTimeout(toast.t); toast.t = setTimeout(function () { el("toast").textContent = ""; }, 4000); }

  // ---- build the grids ----
  var cells = {}, synthCells = [];
  var seq = el("seq"), roll = el("roll");

  function ruler(parent) {
    var r = document.createElement("div"); r.className = "ruler"; r.appendChild(document.createElement("span"));
    for (var i = 0; i < P.STEPS; i++) { var s = document.createElement("span"); s.textContent = i % 4 === 0 ? String(i / 4 + 1) : "·"; if (i % 4 === 0) s.className = "beat"; r.appendChild(s); }
    parent.appendChild(r);
  }
  ruler(seq);
  P.TRACKS.forEach(function (t) {
    var line = document.createElement("div"); line.className = "line";
    var label = document.createElement("div"); label.className = "label";
    var mute = document.createElement("button"); mute.type = "button"; mute.textContent = "M"; mute.title = "Mute " + t.name; mute.setAttribute("aria-label", "Mute " + t.name); mute.setAttribute("aria-pressed", "false");
    mute.addEventListener("click", function () { state.mute[t.id] = !state.mute[t.id]; mute.setAttribute("aria-pressed", String(state.mute[t.id])); save(); });
    var nm = document.createElement("span"); nm.textContent = t.name; nm.style.color = t.color;
    label.appendChild(mute); label.appendChild(nm); line.appendChild(label); cells[t.id] = [];
    for (var i = 0; i < P.STEPS; i++) {
      var c = document.createElement("button"); c.type = "button"; c.className = "cell"; c.style.setProperty("--c", t.color);
      c.dataset.track = t.id; c.dataset.step = i; c.setAttribute("aria-label", t.name + " step " + (i + 1)); c.setAttribute("aria-pressed", "false");
      line.appendChild(c); cells[t.id].push(c);
    }
    seq.appendChild(line);
  });

  ruler(roll);
  var rowLabels = [];
  P.SCALE.forEach(function (_, r) {
    var line = document.createElement("div"); line.className = "line";
    var label = document.createElement("div"); label.className = "label"; rowLabels.push(label); line.appendChild(label);
    synthCells[r] = [];
    for (var i = 0; i < P.STEPS; i++) {
      var c = document.createElement("button"); c.type = "button"; c.className = "cell"; c.dataset.row = r; c.dataset.step = i;
      c.setAttribute("aria-label", "Synth row " + (r + 1) + " step " + (i + 1)); c.setAttribute("aria-pressed", "false");
      line.appendChild(c); synthCells[r].push(c);
    }
    roll.appendChild(line);
  });

  // Click or drag across cells to paint them on or off.
  var painting = null;
  function applyCell(c) {
    if (c.dataset.track) {
      var t = c.dataset.track, i = +c.dataset.step;
      if (painting === null) painting = state.tracks[t][i] ? 0 : 1;
      P.toggleStep(state, t, i, painting);
      if (painting && ctx && !playing) preview(t);
    } else if (c.dataset.row != null) {
      var r = +c.dataset.row, s = +c.dataset.step;
      if (painting === null) painting = state.notes[s] === r ? 0 : 1;
      if (painting) { state.notes[s] = r; if (ctx && !playing) previewNote(r); } else if (state.notes[s] === r) state.notes[s] = -1;
    } else return;
    renderGrid(); save();
  }
  document.addEventListener("pointerdown", function (e) { var c = e.target.closest && e.target.closest(".cell"); if (!c) return; painting = null; ensureAudio(); applyCell(c); e.preventDefault(); });
  document.addEventListener("pointerover", function (e) { if (painting === null || !(e.buttons & 1)) return; var c = e.target.closest && e.target.closest(".cell"); if (c) applyCell(c); });
  document.addEventListener("pointerup", function () { painting = null; });
  document.addEventListener("pointercancel", function () { painting = null; });
  document.addEventListener("keydown", function (e) {
    if (e.target && e.target.type === "range") return;
    if (e.code === "Space" && !(e.target && e.target.tagName === "SELECT")) { e.preventDefault(); togglePlay(); }
  });
  // Keyboard users: Enter or Space on a focused cell toggles it (pointer events do not fire for keys).
  document.addEventListener("keydown", function (e) {
    var c = e.target.closest && e.target.closest(".cell");
    if (c && e.key === "Enter") { e.preventDefault(); painting = null; ensureAudio(); applyCell(c); painting = null; }
  });

  // ---- render state to the page ----
  function renderGrid() {
    P.TRACKS.forEach(function (t) {
      state.tracks[t.id].forEach(function (v, i) { var c = cells[t.id][i]; c.classList.toggle("on", !!v); c.setAttribute("aria-pressed", String(!!v)); });
    });
    synthCells.forEach(function (rowCells, r) { rowCells.forEach(function (c, i) { var on = state.notes[i] === r; c.classList.toggle("on", on); c.setAttribute("aria-pressed", String(on)); }); });
    rowLabels.forEach(function (l, r) { l.textContent = P.noteName(P.rowToMidi(state, r)); });
    el("synthName").textContent = "(" + NOTES[state.root] + " minor pentatonic)";
  }
  function renderControls() {
    el("bpm").value = state.bpm; el("bpmOut").textContent = state.bpm;
    el("swing").value = state.swing; el("swingOut").textContent = state.swing + "%";
    el("master").value = Math.round(state.master * 100);
    el("wave").value = state.wave; el("root").value = state.root; el("octave").value = state.octave;
    el("cutoff").value = state.cutoff; el("cutoffOut").textContent = state.cutoff + " Hz";
    el("preset").value = state.preset in P.PRESETS ? state.preset : "";
    P.TRACKS.forEach(function (t) { var b = cells[t.id][0].parentNode.querySelector("button"); b.setAttribute("aria-pressed", String(!!state.mute[t.id])); });
    renderGrid();
  }

  Object.keys(P.PRESETS).forEach(function (n) { var o = document.createElement("option"); o.value = n; o.textContent = n; el("preset").appendChild(o); });
  NOTES.forEach(function (n, i) { var o = document.createElement("option"); o.value = i; o.textContent = n; el("root").appendChild(o); });

  el("preset").addEventListener("change", function (e) { if (!e.target.value) return; var m = state.master; state = P.fromPreset(e.target.value); state.master = m; applyMaster(); renderControls(); save(); });
  el("rand").addEventListener("click", function () { P.randomize(state, Math.random); state.preset = ""; renderControls(); save(); toast("New random pattern."); });
  el("clear").addEventListener("click", function () { P.clear(state); renderGrid(); save(); });
  el("bpm").addEventListener("input", function (e) { state.bpm = +e.target.value; el("bpmOut").textContent = state.bpm; save(); });
  el("swing").addEventListener("input", function (e) { state.swing = +e.target.value; el("swingOut").textContent = state.swing + "%"; save(); });
  el("master").addEventListener("input", function (e) { state.master = e.target.value / 100; applyMaster(); save(); });
  el("wave").addEventListener("change", function (e) { state.wave = e.target.value; save(); });
  el("root").addEventListener("change", function (e) { state.root = +e.target.value; renderGrid(); renderControls(); save(); });
  el("octave").addEventListener("change", function (e) { state.octave = +e.target.value; renderGrid(); save(); });
  el("cutoff").addEventListener("input", function (e) { state.cutoff = +e.target.value; el("cutoffOut").textContent = state.cutoff + " Hz"; save(); });
  el("play").addEventListener("click", togglePlay);

  // ---- audio and the look-ahead scheduler ----
  function ensureAudio() {
    if (!ctx) { var AC = window.AudioContext || window.webkitAudioContext; ctx = new AC(); master = A.master(ctx, state.master); }
    if (ctx.state === "suspended") ctx.resume();
  }
  function applyMaster() { if (master) master.gain.gain.setTargetAtTime(state.master, ctx.currentTime, 0.02); }
  function preview(track) { A.VOICES[track](ctx, master.input, ctx.currentTime + 0.01, state.vol[track]); }
  function previewNote(r) { A.playNote(ctx, master.input, ctx.currentTime + 0.01, P.midiToFreq(P.rowToMidi(state, r)), state.synthVol, 0.25, state.wave, state.cutoff); }

  // Every 25 ms, schedule any steps that start within the next 120 ms. Timing comes from the audio clock, so it stays tight.
  // Step times are counted from the start of the current bar, so a tempo change takes effect on the next bar.
  var loopStart = 0;
  function schedule() {
    while (nextTime < ctx.currentTime + 0.12) {
      A.playStep(ctx, master.input, state, nextStep, nextTime);
      queue.push({ step: nextStep, time: nextTime });
      nextStep = (nextStep + 1) % P.STEPS;
      if (nextStep === 0) loopStart += P.STEPS * P.stepDur(state.bpm);
      nextTime = Math.max(nextTime + 0.01, loopStart + P.stepTime(nextStep, state.bpm, state.swing));
    }
  }
  function start() {
    ensureAudio(); playing = true; nextStep = 0; loopStart = ctx.currentTime + 0.06; nextTime = loopStart; queue = [];
    clearInterval(timer); timer = setInterval(schedule, 25); schedule();
    el("play").setAttribute("aria-pressed", "true"); el("play").innerHTML = "&#9632; Stop <kbd>Space</kbd>";
  }
  function stop() {
    playing = false; clearInterval(timer); queue = [];
    el("play").setAttribute("aria-pressed", "false"); el("play").innerHTML = "&#9654; Play <kbd>Space</kbd>";
    setNow(-1);
  }
  function togglePlay() { if (playing) stop(); else start(); }

  // ---- playhead and scope ----
  function setNow(step) {
    if (step === uiStep) return;
    P.TRACKS.forEach(function (t) { if (uiStep >= 0) cells[t.id][uiStep].classList.remove("now"); if (step >= 0) cells[t.id][step].classList.add("now"); });
    synthCells.forEach(function (r) { if (uiStep >= 0) r[uiStep].classList.remove("now"); if (step >= 0) r[step].classList.add("now"); });
    uiStep = step;
  }
  var scope = el("scope"), sc = scope.getContext("2d");
  function draw() {
    requestAnimationFrame(draw);
    if (playing && ctx) { while (queue.length && queue[0].time <= ctx.currentTime) setNow(queue.shift().step); }
    sc.fillStyle = "#0d0a26"; sc.fillRect(0, 0, scope.width, scope.height);
    var w = scope.width, h = scope.height;
    if (!master) { sc.fillStyle = "#4b3a8c"; sc.font = "14px system-ui"; sc.fillText("Press Play to see the sound", 16, h / 2 + 5); return; }
    var an = master.analyser, f = new Uint8Array(an.frequencyBinCount), t = new Uint8Array(an.fftSize);
    an.getByteFrequencyData(f); an.getByteTimeDomainData(t);
    var bars = 64, bw = w / bars;
    for (var i = 0; i < bars; i++) {
      var v = f[Math.floor(i * 2.2)] / 255, bh = v * h;
      sc.fillStyle = "hsl(" + (320 - i * 2.2) + ",90%," + (35 + v * 30) + "%)"; sc.fillRect(i * bw + 1, h - bh, bw - 2, bh);
    }
    sc.strokeStyle = "#fff"; sc.lineWidth = 1.6; sc.beginPath();
    for (var x = 0; x < w; x++) { var y = (t[Math.floor(x / w * t.length)] / 255) * h; if (x) sc.lineTo(x, y); else sc.moveTo(x, y); }
    sc.stroke();
  }
  requestAnimationFrame(draw);

  // ---- WAV export ----
  function renderWav(loops) {
    return A.renderOffline(state, loops || 2, 44100).then(function (buf) {
      var ch = []; for (var c = 0; c < buf.numberOfChannels; c++) ch.push(buf.getChannelData(c));
      return W.encodeWAV(ch, buf.sampleRate, true);
    });
  }
  el("export").addEventListener("click", function () {
    var btn = el("export"); btn.disabled = true; btn.textContent = "Rendering...";
    renderWav(+el("loops").value).then(function (bytes) {
      var url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" })), a = document.createElement("a");
      a.href = url; a.download = "beat-lab-" + state.bpm + "bpm.wav"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast("Saved beat-lab-" + state.bpm + "bpm.wav (" + (bytes.length / 1048576).toFixed(1) + " MB).");
    }).catch(function (e) { toast("Export failed: " + e.message); }).then(function () { btn.disabled = false; btn.textContent = "Download WAV"; });
  });

  renderControls();
  window.__beatlab = { state: function () { return state; }, renderWav: renderWav, isPlaying: function () { return playing; }, ctx: function () { return ctx; } };
})();
