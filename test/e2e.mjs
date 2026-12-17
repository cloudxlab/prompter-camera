// End-to-end run in Chromium with a fake camera. test/talk.wav is the microphone:
//   5 s silence, the first section of the sample script, 2 s silence, an off-script sentence,
//   2 s silence, the start of section two, 2 s silence, "Prompter, cut", silence.
// If SAMPLE in index.html changes, talk.wav no longer matches it.
import {chromium} from 'playwright';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {serve} from '../scripts/serve.mjs';

const at = f => fileURLToPath(new URL(f, import.meta.url));
mkdirSync(at('out'), {recursive: true});
const server = await serve(8124), URL_ = 'http://localhost:8124/';
const browser = await chromium.launch({headless: !process.env.HEADED, args: [
  '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${at('talk.wav')}%noloop`]});
const errors = [];
let shots = 0;
try {
  const ctx = await browser.newContext({viewport: {width: 390, height: 844}, permissions: ['camera', 'microphone'], acceptDownloads: true, serviceWorkers: 'allow'});
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  const shot = name => page.screenshot({path: at(`out/${++shots}-${name}.png`)});
  // The app keeps its state in a block scope. The test injects a read-only window into it at the boot line.
  const BOOT = 'drawKeys();look();script();state();asr.ui();';
  await page.route(URL_, async r => {
    const res = await r.fetch(), body = await res.text();
    assert(body.includes(BOOT), 'boot line changed: update BOOT in test/e2e.mjs');
    await r.fulfill({response: res, body: body.replace(BOOT, BOOT + 'window.__t=()=>({pos,y,H,n:W.length,playing,rec:recOn(),ready:asr.ready,speed:S.speed,size:S.size});')});
  });
  const st = () => page.evaluate('__t()');
  const until = async (what, fn, ms) => { const end = Date.now() + ms; for (;;) { const s = await st(); if (await fn(s)) return s; if (Date.now() > end) throw Error(`timed out: ${what} ${JSON.stringify(s)}`); await page.waitForTimeout(200); } };
  const ok = m => console.log('ok  ' + m);

  await page.goto(URL_);
  await page.waitForTimeout(400);
  await shot('start');

  // remote: preset key, then assign a tap and a hold to the same button
  const before = await st();
  await page.keyboard.press('NumpadAdd');
  assert.equal((await st()).speed, before.speed + 10);
  await page.click('[data-o=Remote]');
  await page.click('[data-learn=slower]'); await page.keyboard.press('F7');
  await page.click('[data-learn=bigger]'); await page.keyboard.down('F7'); await page.waitForTimeout(750); await page.keyboard.up('F7');
  await page.click('#shut');
  await page.keyboard.press('F7');
  assert.equal((await st()).speed, before.speed);
  await page.keyboard.down('F7'); await page.waitForTimeout(750); await page.keyboard.up('F7');
  assert.equal((await st()).size, before.size + 2);
  ok('remote: preset, tap and hold');

  // remote: one key plays and pauses, and keys saved as separate play or pause by older versions still work
  await page.keyboard.press('Space'); assert.equal((await st()).playing, true);
  await page.keyboard.press('Space'); assert.equal((await st()).playing, false);
  assert.equal(await page.locator('[data-learn=play],[data-learn=pause]').count(), 0);
  const oldCtx = await browser.newContext({viewport: {width: 390, height: 844}}), old = await oldCtx.newPage();
  await old.addInitScript(() => localStorage.setItem('promptercam', JSON.stringify({S: {keys: {F8: 'play', F9: 'pause'}}, docs: {}})));
  await old.goto(URL_);
  const label = () => old.getAttribute('#play', 'aria-label');
  await old.keyboard.press('F9'); assert.equal(await label(), 'Stop scrolling');
  await old.keyboard.press('F8'); assert.equal(await label(), 'Scroll without recording');
  await old.click('[data-o=Remote]'); await old.screenshot({path: at('out/remote.png')});
  assert.equal(await old.locator('[data-k=toggle] [data-rm]').count(), 2);
  await oldCtx.close();
  ok('remote: one play or pause key');

  // remote: a game controller, with a stand-in for the browser's list of controllers
  const padCtx = await browser.newContext({viewport: {width: 360, height: 740}}), gp = await padCtx.newPage();
  gp.on('pageerror', e => errors.push(e.message));
  await gp.addInitScript(() => {
    const pad = window.__pad = {index: 0, connected: true, mapping: '', axes: [0, 0, -1, 0], buttons: Array.from({length: 17}, () => ({pressed: false, value: 0}))};
    navigator.getGamepads = () => [null, pad];
  });
  await gp.goto(URL_);
  await gp.evaluate(() => dispatchEvent(new Event('gamepadconnected')));
  const button = async (i, ms = 80) => { await gp.evaluate(i => { __pad.buttons[i].pressed = true; }, i); await gp.waitForTimeout(ms); await gp.evaluate(i => { __pad.buttons[i].pressed = false; }, i); await gp.waitForTimeout(80); };
  const axis = async (i, v) => { await gp.evaluate(([i, v]) => { __pad.axes[i] = v; }, [i, v]); await gp.waitForTimeout(80); };
  const text = s => gp.innerText(s), num = async s => +(await text(s));
  await gp.click('[data-o=Remote]');
  await button(6); assert.match(await text('#last'), /^Game 7 isn’t assigned yet/);
  await gp.click('[data-p=game]');
  await gp.click('[data-learn=fontnext]'); await button(6);
  await gp.click('[data-learn=smaller]'); await button(6, 750);
  assert.match(await text('#last'), /^Hold Game 7 is now Smaller text/);
  await axis(1, -1); assert.match(await text('#last'), /^Stick ↑: Faster/); await axis(1, 0);
  await gp.screenshot({path: at('out/remote-game.png')});
  await gp.click('#shut');
  const size = await num('#vf');
  await button(3); assert.equal(await num('#vf'), size + 2, 'one press is one step');
  await button(6, 750); assert.equal(await num('#vf'), size, 'hold action');
  await button(3, 1000); assert.ok(await num('#vf') > size + 4, 'holding repeats');
  await button(0); assert.equal(await gp.getAttribute('#play', 'aria-label'), 'Stop scrolling');
  await button(0); assert.equal(await gp.getAttribute('#play', 'aria-label'), 'Scroll without recording');
  await padCtx.close();
  ok('remote: game controller');

  // scripts: keep several, pick one to put on the screen
  const sCtx = await browser.newContext({viewport: {width: 360, height: 740}, permissions: ['camera', 'microphone'], serviceWorkers: 'block'}), sp = await sCtx.newPage();
  sp.on('pageerror', e => errors.push(e.message));
  await sp.addInitScript(() => { if (!localStorage.getItem('promptercam')) localStorage.setItem('promptercam', JSON.stringify({S: {mode: 'steady', cd: 0}, docs: {}})); });
  await sp.goto(URL_); await sp.click('#open'); await sp.waitForTimeout(800);
  const onScreen = () => sp.innerText('#text'), titles = () => sp.locator('#scripts .t').allInnerTexts();
  for (const [t, b] of [['First talk', 'Alpha words are here'], ['A <b>second</b> talk', '# Part\nBeta words [pause] are here now']]) {
    await sp.click('[data-o=Script]'); await sp.click('#neu'); await sp.fill('#title', t); await sp.fill('#body', b); await sp.click('#use');
    assert.ok(await sp.isHidden('#panel'));
  }
  assert.match(await onScreen(), /Beta/);
  await sp.click('[data-o=Script]');
  let l = await titles();
  assert.equal(l.length, 3); assert.match(l[0], /A <b>second<\/b> talk\s+5 words, about 0:02 · On the screen now/); assert.match(l[1], /^First talk/);
  await sp.waitForTimeout(2000); await sp.screenshot({path: at('out/scripts.png')});
  await sp.click('.s:nth-child(2) .t');
  assert.ok(await sp.isHidden('#panel')); assert.match(await onScreen(), /Alpha/);
  await sp.click('#rec'); await sp.waitForTimeout(1500); await sp.click('#rec'); await sp.waitForSelector('body:not(.rec)');
  await sp.click('[data-o=Takes]'); await sp.waitForSelector('#takes .t'); assert.match(await sp.innerText('#takes'), /First talk/);
  await sp.click('[data-o=Script]'); await sp.click('.s:nth-child(2) [data-edit]'); await sp.screenshot({path: at('out/script-edit.png')});
  await sp.click('#del'); l = await titles(); assert.equal(l.length, 2); assert.ok(!l.join().includes('First talk'));
  await sp.click('#toast button'); assert.equal((await titles()).length, 3);
  await sp.waitForTimeout(600); await sp.reload(); assert.match(await onScreen(), /Alpha/);
  await sp.click('[data-o=Script]'); assert.equal((await titles()).length, 3);

  // the support link goes to Stripe, in a new tab so the app stays open
  await sp.click('[data-o=Setup]'); await sp.locator('#give').scrollIntoViewIfNeeded();
  assert.ok(await sp.isVisible('#give'));
  assert.match(await sp.getAttribute('#give', 'href'), /^https:\/\/buy\.stripe\.com\/\w+$/);
  assert.equal(await sp.getAttribute('#give', 'target'), '_blank');
  assert.equal(await sp.getAttribute('#dev', 'href'), 'https://girisandeep.com/');
  await sp.waitForTimeout(300); await sp.screenshot({path: at('out/about.png')}); await sp.click('#shut');

  // Back closes a panel and stays in the app, however many panels were opened, and leaves no extra steps behind
  await sp.goto(URL_ + 'manifest.json'); await sp.goto(URL_);
  const inApp = () => sp.url() === URL_;
  await sp.click('[data-o=Setup]'); await sp.click('[data-o=Remote]'); await sp.goBack();
  assert.ok(await sp.isHidden('#panel') && inApp(), 'Back closes the panel');
  for (let i = 0; i < 3; i++) { await sp.click('[data-o=Takes]'); await sp.click('#shut'); }
  await sp.click('[data-o=Setup]'); await sp.waitForTimeout(200); assert.ok(await sp.isVisible('#panel'));
  await sp.goBack(); assert.ok(await sp.isHidden('#panel') && inApp());
  await sp.click('[data-o=Setup]'); await sp.reload(); await sp.waitForTimeout(300);
  await sp.goBack(); assert.equal(sp.url(), URL_ + 'manifest.json', 'one Back from the main screen leaves the app');
  await sCtx.close();
  ok('Back button closes panels');
  ok('scripts: list, choose, record, edit, delete and undo');

  // microphone: one plugged in later is picked up, a manual choice sticks, and unplugging falls back
  // (its own browser, because the recorded voice starts with silence; this one beeps)
  const beep = await chromium.launch({headless: !process.env.HEADED, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']});
  const micCtx = await beep.newContext({viewport: {width: 390, height: 844}, permissions: ['camera', 'microphone']}), mp = await micCtx.newPage();
  mp.on('pageerror', e => errors.push(e.message));
  await mp.addInitScript(() => {
    localStorage.setItem('promptercam', JSON.stringify({S: {mode: 'steady', cd: 0}, docs: {}}));
    const md = navigator.mediaDevices, real = md.enumerateDevices.bind(md), gum = md.getUserMedia.bind(md);
    window.__plugged = false; window.__name = 'DJI MIC MINI'; window.__asked = [];
    md.enumerateDevices = async () => (await real()).filter(d => __plugged || !d.label.includes('Input 2')).map(d => ({kind: d.kind, deviceId: d.deviceId, label: d.label.includes('Input 2') ? __name : d.label}));
    md.getUserMedia = async c => {
      __asked.push(c.audio?.deviceId?.exact || ''); const s = await gum(c); window.__lastMic = s.getAudioTracks()[0];
      const gains = window.__idsSilent ? (c.audio?.deviceId?.exact ? [0, 0] : null) : window.__gains;
      if (!gains) return s;
      // a stereo microphone with a set level on each side
      const x = new AudioContext(), m = x.createChannelMerger(2), d = x.createMediaStreamDestination(), t = s.getAudioTracks()[0]; d.channelCount = 2;
      gains.forEach((v, i) => { const o = x.createOscillator(), g = x.createGain(); g.gain.value = v; o.connect(g); g.connect(m, 0, i); o.start(); });
      m.connect(d); t.stop(); return new MediaStream([...s.getVideoTracks(), ...d.stream.getAudioTracks()]);
    };
    window.__plug = on => { __plugged = on; md.dispatchEvent(new Event('devicechange')); };
  });
  await mp.goto(URL_);
  await mp.click('#open');
  await mp.waitForFunction(() => document.getElementById('minfo').textContent.startsWith('Now using'));
  const using = () => mp.innerText('#minfo');
  await mp.click('[data-o=Setup]');
  assert.doesNotMatch(await using(), /Input 2/);
  await mp.evaluate(() => __plug(true));
  await mp.waitForFunction(() => /Input 2/.test(document.getElementById('minfo').textContent));
  assert.ok(await mp.evaluate(() => !!__asked.at(-1)), 'asked for the new microphone by id');
  await mp.locator('#minfo').scrollIntoViewIfNeeded(); await mp.screenshot({path: at('out/microphone.png')});
  await mp.selectOption('#mic', {label: 'Fake Audio Input 1'});
  await mp.waitForFunction(() => /Input 1/.test(document.getElementById('minfo').textContent));
  await mp.selectOption('#mic', {label: 'Automatic'});
  await mp.waitForFunction(() => /Input 2/.test(document.getElementById('minfo').textContent));
  // a chosen microphone that comes back under another name is still used, and one that is missing is reported
  const said = t => mp.waitForFunction(t => document.getElementById('toast').textContent.includes(t), t);
  await mp.selectOption('#mic', {label: 'DJI MIC MINI'}); await mp.waitForTimeout(800);
  await mp.evaluate(() => { __name = 'USB audio'; __plug(true); });
  await said('“DJI MIC MINI” isn’t connected. Using “USB audio” instead'); assert.match(await using(), /Input 2/);
  await mp.evaluate(() => __plug(false));
  await said('Using the phone’s microphone instead'); assert.doesNotMatch(await using(), /Input 2/);
  await mp.evaluate(() => { __name = 'DJI MIC MINI'; __plug(true); });
  await mp.waitForFunction(() => /Input 2/.test(document.getElementById('minfo').textContent));
  await mp.selectOption('#mic', {label: 'Automatic'}); await mp.waitForTimeout(800);
  await mp.evaluate(() => __plug(false));
  await mp.waitForFunction(() => !/Input 2/.test(document.getElementById('minfo').textContent));
  await mp.evaluate(() => __plug(true));
  await mp.waitForFunction(() => /Input 2/.test(document.getElementById('minfo').textContent));
  await mp.click('#shut'); await mp.click('#rec'); await mp.waitForTimeout(2500); await mp.click('#rec');
  await mp.waitForSelector('body:not(.rec)'); await mp.waitForTimeout(500);
  await mp.click('[data-o=Takes]'); await mp.click('#takes .t');
  const heard = await mp.evaluate(async () => {
    const v = document.getElementById('pv'), c = new AudioContext(), a = c.createAnalyser(), b = new Float32Array(2048); let max = 0;
    const m = c.createMediaElementSource(v); m.connect(a); a.connect(c.destination); await c.resume(); await v.play();
    for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 25)); a.getFloatTimeDomainData(b); for (const x of b) max = Math.max(max, Math.abs(x)); }
    return max;
  });
  assert.ok(heard > .01, `a take after changing microphone has sound: ${heard}`);

  const level = () => mp.evaluate(() => +(/[\d.]+/.exec(document.querySelector('#lev b').style.transform) || [0])[0]);
  await mp.click('[data-o=Setup]');
  await mp.evaluate(() => { __gains = [0, .5]; }); await mp.selectOption('#mic', {label: 'Fake Audio Input 1'}); await mp.waitForTimeout(1500);
  assert.ok(await level() > .3, `right channel is heard: ${await level()}`);
  await mp.evaluate(() => { __gains = [0, 0]; }); await mp.selectOption('#mic', {label: 'DJI MIC MINI'});
  await mp.waitForFunction(() => document.getElementById('toast').textContent.startsWith('No sound from the microphone'), null, {timeout: 10000});
  await mp.evaluate(() => { __gains = null; }); await mp.selectOption('#mic', {label: 'Fake Audio Input 1'}); await mp.waitForTimeout(1200);
  await mp.click('#shut'); await mp.click('#rec'); await mp.waitForTimeout(1500);
  await mp.evaluate(() => { __lastMic.dispatchEvent(new Event('ended')); });
  await mp.waitForSelector('body:not(.rec)');
  await mp.waitForTimeout(1500); await mp.click('[data-o=Takes]');
  await mp.waitForFunction(() => document.querySelectorAll('#takes .t').length === 2 && !document.getElementById('takes').textContent.includes('recovered'), null, {timeout: 5000}); // saved when the microphone went away
  // the microphone test finds the one way that has sound: here, only when the phone chooses
  await mp.click('[data-o=Setup]');
  await mp.evaluate(() => { __idsSilent = true; });
  await mp.click('#mtest');
  await mp.waitForSelector('#mres button:not([disabled])', {timeout: 60000});
  const rows = await mp.locator('#mres .k').allInnerTexts();
  assert.ok(/Phone’s choice/.test(rows[0]) && /on: working/.test(rows[0]), rows[0]);
  assert.ok(rows.slice(1).every(r => /on: no sound/.test(r) && /off: no sound/.test(r)), rows.join());
  await mp.locator('#mres').scrollIntoViewIfNeeded(); await mp.screenshot({path: at('out/microphone-test.png')});
  await mp.click('#mres button'); await mp.waitForTimeout(2500);
  assert.equal(await mp.inputValue('#mic'), '*'); let top = 0; for (let i = 0; i < 40; i++) { top = Math.max(top, await level()); await mp.waitForTimeout(80); } assert.ok(top > .3, `sound after choosing: ${top}`);
  await beep.close();
  ok('microphone: plugged in, chosen, unplugged, one-sided, silent, tested');

  // voice files, then a take controlled by voice
  await page.click('[data-o=Pace]');
  assert.equal(await page.isChecked('input[value=words]'), true, 'Follow my words is the default'); await page.check('#cmd');
  await page.waitForFunction(() => document.getElementById('vstate').textContent.includes('on this phone. '), null, {timeout: 120000});
  await page.click('#shut');
  await page.click('#open');
  await until('recogniser ready', s => s.ready, 10000);
  await page.click('#rec');
  await until('recording', s => s.rec, 8000);
  const one = await until('first section followed', s => s.pos >= 50, 30000);
  await shot('following');
  const recLayout = () => page.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(); return {w: innerWidth, h: innerHeight, stage: r('stage'), view: r('view'), rec: r('rec'), deck: r('deck'), off: [...document.querySelectorAll('#deck button, #rt')].filter(b => b.offsetParent && (b = b.getBoundingClientRect(), b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight)).map(b => b.id || b.textContent)}; });
  const tall = await recLayout();
  assert.equal(tall.stage.height, tall.view.height, 'the script fills the view while recording');
  assert.ok(tall.h - tall.rec.bottom <= 16, 'record button is at the bottom');
  assert.ok(tall.deck.height <= 100, `deck is ${tall.deck.height}px while recording`);
  await page.waitForTimeout(4500);
  assert.equal((await st()).pos, one.pos > 50 ? one.pos : 51, 'the off-script sentence moved the script');
  ok('voice follow: tracks the script, holds when off script');
  await until('second section followed', s => s.pos >= 68, 20000);
  await until('"prompter, cut" ended the take', s => !s.rec, 12000);
  ok('voice command: cut');

  await page.waitForTimeout(800);
  await page.click('[data-o=Takes]');
  await page.click('#takes .t');
  await page.waitForFunction(() => document.getElementById('pv').readyState >= 2);
  await shot('take');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#dl')]);
  assert.match(dl.suggestedFilename(), /^Sample script .*\.(mp4|webm)$/);
  ok('take saved, plays, downloads');

  // a killed page must not lose the take
  await page.click('#backT'); await page.click('#shut');
  await page.click('#rec'); await until('second recording', s => s.rec, 8000); await page.waitForTimeout(3500);
  await page.reload(); await page.waitForTimeout(500);
  await page.click('[data-o=Takes]');
  await page.waitForSelector('#takes .t');
  assert.match(await page.innerText('#takes'), /recovered/);
  ok('interrupted take recovered');

  for (const [w, h] of [[360, 740], [430, 932], [844, 390]]) {
    await page.setViewportSize({width: w, height: h});
    if (await page.isVisible('#shut')) await page.click('#shut');
    const off = await page.evaluate(() => [...document.querySelectorAll('#deck button')].filter(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight; }).map(b => b.id || b.textContent));
    assert.deepEqual(off, [], `controls off screen at ${w}x${h}`);
    await shot(`${w}x${h}`);
    // the menu stays in place, and on top, while its panels are open
    const menu = () => page.evaluate(() => [...document.querySelectorAll('#menu button')].map(b => { const r = b.getBoundingClientRect(); return [b.dataset.o, r.left, r.top, r.width, document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b]; }));
    const closed = await menu();
    for (const o of ['Script', 'Takes', 'Pace', 'Remote', 'Setup']) {
      await page.click(`[data-o=${o}]`);
      assert.deepEqual(await menu(), closed, `menu moved or was covered with ${o} open at ${w}x${h}`);
      assert.equal(await page.getAttribute(`[data-o=${o}]`, 'aria-pressed'), 'true');
      const gap = await page.evaluate(o => { const p = document.getElementById('p' + o).getBoundingClientRect(), m = document.getElementById('menu').getBoundingClientRect(); return p.bottom <= m.top || p.right <= m.left; }, o);
      assert.ok(gap, `${o} runs under the menu at ${w}x${h}`);
      if (o === 'Remote') await shot(`${w}x${h}-remote`);
    }
  }
  ok('controls fit at 360, 430 and landscape, and the menu stays put');

  // the same while recording, at each size
  await page.click('#shut');
  await page.click('#open'); await page.waitForTimeout(1000);
  await page.click('#rec'); await page.waitForFunction(() => document.getElementById('rt').textContent === '0:01');
  for (const [w, h] of [[360, 740], [430, 932], [844, 390], [667, 320]]) {
    await page.setViewportSize({width: w, height: h}); await page.waitForTimeout(300);
    const l = await recLayout();
    assert.deepEqual(l.off, [], `controls off screen while recording at ${w}x${h}`);
    assert.ok(l.h - l.rec.bottom <= 16, `record button is not at the bottom at ${w}x${h}`);
    await shot(`${w}x${h}-recording`);
  }
  await page.click('#rec'); await page.waitForSelector('body:not(.rec)');
  assert.ok(await page.isVisible('#menu'), 'the menu comes back after a take');
  ok('recording layout: script fills the view, record button at the bottom');
  assert.deepEqual(errors, []);
  console.log('all passed. Screenshots in test/out');
} finally { await browser.close(); server.close(); }
