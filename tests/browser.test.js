// Run: node tests/browser.test.js [baseUrl]   (needs puppeteer-core and Chrome; set CHROME to its path)
const puppeteer = require('puppeteer-core');
const base = process.argv[2] || 'http://localhost:8812/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.error('FAIL ' + m); } else console.log('ok   ' + m); };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars'] });
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 1000 });
  const errors = [], failed = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  p.on('requestfailed', r => failed.push(r.url()));
  await p.evaluateOnNewDocument(() => { if (!sessionStorage.getItem('fresh')) { localStorage.clear(); sessionStorage.setItem('fresh', '1'); } });
  const res = await p.goto(base, { waitUntil: 'networkidle0' });
  ok(res.status() === 200, 'page returns 200');
  ok(await p.$$eval('#seq .cell', c => c.length) === 8 * 16, 'drum grid has 8 tracks x 16 steps');
  ok(await p.$$eval('#roll .cell', c => c.length) === 8 * 16, 'synth grid has 8 rows x 16 steps');
  ok(await p.$$eval('#seq .cell.on', c => c.length) > 5, 'default preset lights some drum cells');
  // paint a cell by clicking
  const before = await p.$eval('#seq .cell[data-track="clap"][data-step="2"]', c => c.classList.contains('on'));
  await p.click('#seq .cell[data-track="clap"][data-step="2"]');
  ok((await p.$eval('#seq .cell[data-track="clap"][data-step="2"]', c => c.classList.contains('on'))) !== before, 'clicking a cell toggles it');
  // drag paint
  const a = await (await p.$('#seq .cell[data-track="tom"][data-step="0"]')).boundingBox(), z = await (await p.$('#seq .cell[data-track="tom"][data-step="5"]')).boundingBox();
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(z.x + z.width / 2, z.y + z.height / 2, { steps: 12 }); await p.mouse.up();
  ok(await p.$$eval('#seq .cell[data-track="tom"].on', c => c.length) >= 5, 'dragging across cells paints a run of steps');
  // preset changes tempo
  await p.select('#preset', 'Trap'); ok(await p.$eval('#bpm', e => +e.value) === 140, 'Trap preset sets 140 BPM');
  await p.select('#preset', 'Four on the floor'); ok(await p.$eval('#bpm', e => +e.value) === 124, 'Four on the floor preset sets 124 BPM');
  // play
  await p.click('#play'); await sleep(1500);
  ok(await p.evaluate(() => window.__beatlab.isPlaying() && window.__beatlab.ctx().state === 'running'), 'Play starts the audio context');
  const seen = new Set(); for (let i = 0; i < 25; i++) { seen.add(await p.$$eval('#seq .cell.now', c => c.length ? +c[0].dataset.step : -1)); await sleep(80); }
  ok(seen.size >= 6, 'playhead moves across steps (' + [...seen].join(',') + ')');
  const scopeInk = await p.$eval('#scope', c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 120 || d[i + 1] > 120) n++; return n; });
  ok(scopeInk > 300, 'scope draws live audio (' + scopeInk + ' bright pixels)');
  await p.keyboard.press('Space'); await sleep(200);
  ok(!(await p.evaluate(() => window.__beatlab.isPlaying())), 'Space stops playback');
  // WAV export
  const info = await p.evaluate(async () => {
    const bytes = await window.__beatlab.renderWav(2); const v = new DataView(bytes.buffer);
    let peak = 0, nonzero = 0; for (let o = 44; o < bytes.length; o += 2) { const s = Math.abs(v.getInt16(o, true)); if (s > peak) peak = s; if (s > 200) nonzero++; }
    return { len: bytes.length, riff: String.fromCharCode(...bytes.slice(0, 4)), peak, nonzero, rate: v.getUint32(24, true), ch: v.getUint16(22, true) };
  });
  ok(info.riff === 'RIFF' && info.rate === 44100 && info.ch === 2, 'WAV export has a valid header (44.1 kHz stereo)');
  const bpm = 124, expect = Math.ceil((2 * 16 * 60 / bpm / 4 + 1.2) * 44100) * 4 + 44;
  ok(Math.abs(info.len - expect) < 8, 'WAV length matches 2 bars plus tail (' + info.len + ' bytes)');
  ok(info.peak > 20000 && info.nonzero > 20000, 'WAV is not silent (peak ' + info.peak + ')');
  // download button really produces a file
  const client = await p.target().createCDPSession(); await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: '/tmp/beatlab-dl' });
  await p.click('#export'); await sleep(2500);
  const fs = require('fs'); const files = fs.existsSync('/tmp/beatlab-dl') ? fs.readdirSync('/tmp/beatlab-dl').filter(f => f.endsWith('.wav')) : [];
  ok(files.length >= 1, 'Download WAV saves a .wav file (' + files.join(',') + ')');
  // persistence
  await p.reload({ waitUntil: 'networkidle0' });
  ok(await p.$eval('#bpm', e => +e.value) === 124, 'settings are remembered after a reload');
  await p.setViewport({ width: 390, height: 800, isMobile: true, hasTouch: true }); await sleep(400);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 392), 'no sideways scroll on a phone');
  ok(errors.length === 0, 'no console or page errors ' + JSON.stringify(errors));
  ok(failed.length === 0, 'no failed requests ' + JSON.stringify(failed));
  await b.close(); process.exit(fail ? 1 : 0);
})();
