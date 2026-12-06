// Takes the README screenshots with headless Chrome: node tests/shots.js [baseUrl]
const puppeteer = require('puppeteer-core');
const base = process.argv[2] || 'http://localhost:8812/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars'] });
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 1180, deviceScaleFactor: 1 });
  await p.evaluateOnNewDocument(() => { if (!sessionStorage.getItem('fresh')) { localStorage.clear(); sessionStorage.setItem('fresh', '1'); } });
  await p.goto(base, { waitUntil: 'networkidle0' });
  await p.select('#preset', 'Space cowboy'); await p.click('#play'); await sleep(2200);
  await p.screenshot({ path: 'docs/screenshots/lab.png' });
  await p.click('#play'); await p.select('#preset', 'Trap'); await p.click('#play'); await sleep(1700);
  await p.screenshot({ path: 'docs/screenshots/trap.png' });
  await p.click('#play');
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.select('#preset', 'Synthwave'); await sleep(500);
  await p.screenshot({ path: 'docs/screenshots/mobile.png' });
  await b.close();
})();
