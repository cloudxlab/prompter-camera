// Store screenshots of the real page, at the sizes the stores ask for: node scripts/store-shots.mjs [photo]
// photo: a portrait picture to show as the camera. Without one, a plain drawn room is used, for drafts only.
import {readFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {serve} from './serve.mjs';

const photo = process.argv[2] ? `data:image/${/png$/i.test(process.argv[2]) ? 'png' : 'jpeg'};base64,` + readFileSync(process.argv[2]).toString('base64') : '';
const SIZES = {iphone: {width: 402, height: 874}, android: {width: 360, height: 720}};
const docs = {
  a: {title: 'Welcome to my channel', text: '# Opening\nHi, and welcome back. Today I want to show you the simplest way to look into the lens and still remember every word.\nYou read the script here, right beside the camera, so your eyes stay on the person watching.\n# Why it works\nThe words move as you speak. Slow down, and they slow down. Stop to think, and they wait for you.'},
  b: {title: 'Product launch, short version', text: 'After a year of work, it is finally here.'},
  c: {title: 'Course intro, lesson one', text: 'In this lesson we will build something small and useful.'},
  d: {title: 'Thank you message', text: 'I just wanted to say thank you.'}};
const server = await serve(8125), browser = await chromium.launch({args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']});
for (const [kind, viewport] of Object.entries(SIZES)) {
  const dir = fileURLToPath(new URL(`../store/${kind}/`, import.meta.url)); mkdirSync(dir, {recursive: true});
  const ctx = await browser.newContext({viewport, deviceScaleFactor: 3, isMobile: true, hasTouch: true, permissions: ['camera', 'microphone'], serviceWorkers: 'block'});
  const p = await ctx.newPage(); p.on('pageerror', e => console.error(kind, e.message));
  await p.addInitScript(({kind, docs, photo}) => {
    if (kind === 'iphone') window.webkit = {messageHandlers: {prompter: {postMessage() {}}}};
    else window.AndroidBridge = {begin() {}, chunk() {}, end() {}};
    localStorage.setItem('promptercam', JSON.stringify({S: {cur: 'a', mode: 'words', size: 34, boxh: 52, fill: true, cd: 0}, docs}));
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async c => {
      const s = await real(c); if (!c.video) return s;
      const k = document.createElement('canvas'), g = k.getContext('2d'); k.width = 1080; k.height = 1920;
      const img = new Image(); if (photo) { img.src = photo; await img.decode(); }
      const draw = () => {
        if (photo) { const z = Math.max(1080 / img.width, 1920 / img.height); g.drawImage(img, (1080 - img.width * z) / 2, (1920 - img.height * z) / 2, img.width * z, img.height * z); return; }
        const r = (f, x, y, w, h, b = 0) => { g.filter = `blur(${b}px)`; g.fillStyle = f; g.fillRect(x, y, w, h); };
        r('#8d7f74', 0, 0, 1080, 1920); r('#f4e3c4', 90, 240, 360, 620, 24); r('#6b5547', 620, 380, 400, 26, 8); r('#6b5547', 620, 640, 400, 26, 8);
        ['#b5523f', '#3f6d7a', '#d9a441', '#56704a'].forEach((f, i) => { r(f, 660 + i * 60, 250, 44, 130, 8); r(f, 900 - i * 60, 510, 44, 130, 8); });
        r('#54473f', 0, 1300, 1080, 620, 14); g.filter = 'none';
      };
      draw(); setInterval(draw, 100);
      const v = k.captureStream(15).getVideoTracks()[0]; s.getVideoTracks().forEach(t => { t.stop(); s.removeTrack(t); }); s.addTrack(v); return s;
    };
  }, {kind, docs, photo});
  const shot = async n => { await p.waitForFunction(() => document.getElementById('toast').hidden, null, {timeout: 15000}).catch(() => {}); await p.screenshot({path: dir + n + '.png'}); };
  await p.goto('http://localhost:8125/'); await p.evaluate(() => document.fonts.ready);
  await p.click('#open'); await p.waitForTimeout(6000);
  await shot('1-read-near-the-lens');
  await p.click('#rec'); await p.waitForTimeout(7000); await shot('2-recording');
  await p.click('#rec'); await p.waitForTimeout(2500);
  if (await p.isVisible('#shut')) await p.click('#shut');
  for (const [n, o] of [['3-scripts', 'Script'], ['4-voice', 'Pace'], ['5-remote', 'Remote'], ['6-look', 'Setup']]) { await p.click(`#menu [data-o=${o}]`); await p.waitForTimeout(400); await shot(n); }
  await ctx.close();
}
await browser.close(); server.close(); console.log('store/iphone and store/android');
