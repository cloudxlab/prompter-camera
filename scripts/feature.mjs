// Google Play's 1024 x 500 banner: node scripts/feature.mjs
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const at = f => fileURLToPath(new URL(f, import.meta.url));
const font = n => `url(data:font/woff2;base64,${readFileSync(at('../fonts/' + n)).toString('base64')})`;
const svg = readFileSync(at('icon.svg'), 'utf8').replace(/<path fill="#1d1c20"[^>]*>/, '').replace('0 0 512 512', '66 106 330 300');
const b = await chromium.launch(), p = await b.newPage({viewport: {width: 1024, height: 500}});
await p.setContent(`<style>@font-face{font-family:B;font-weight:700;src:${font('barlow-semi-condensed-700-latin.woff2')}}@font-face{font-family:B;font-weight:500;src:${font('barlow-semi-condensed-500-latin.woff2')}}
body{margin:0;height:500px;background:#1d1c20;color:#fff;font:500 34px/1.3 B;display:flex;align-items:center;justify-content:center;gap:64px}svg{width:310px}h1{font-size:76px;line-height:1;margin:0 0 18px}p{margin:0;color:#b3afbb}</style>${svg}<div><h1>Prompter Camera</h1><p>Read your script beside the lens.<br>It follows your voice.</p></div>`);
await p.evaluate(() => document.fonts.ready);
await p.screenshot({path: at('../store/feature.png')});
await b.close();
