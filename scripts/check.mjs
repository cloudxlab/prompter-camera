// Fast checks that need no browser: the inline script parses, every id used exists, the published files are present.
import {readFileSync, statSync} from 'node:fs';
const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const js = html.match(/<script>\n([\s\S]*)<\/script>\s*<\/body>/)?.[1];
const bad = [];
if (!js) bad.push('inline script not found');
else {
  try { new Function(js); } catch (e) { bad.push('syntax: ' + e.message); }
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  for (const id of new Set([...js.matchAll(/\$\('([^']+)'\)(?!\+)/g)].map(m => m[1]))) if (!ids.has(id)) bad.push(`$('${id}') has no element`);
}
try { new Function(readFileSync(new URL('sw.js', root), 'utf8')); } catch (e) { bad.push('sw.js: ' + e.message); }
const fonts = [...readFileSync(new URL('fonts/fonts.css', root), 'utf8').matchAll(/url\(([^)]+)\)/g)].map(m => 'fonts/' + m[1]);
if (/fonts\.g(oogleapis|static)/.test(html)) bad.push('fonts must come from fonts/, not from Google');
for (const f of ['vosk.js', 'model.bin', 'manifest.json', 'icon-192.png', 'icon-512.png', 'privacy.html', 'support.html', 'fonts/fonts.css', ...fonts]) {
  try { if (statSync(new URL(f, root)).size > 100e6) bad.push(f + ' is over GitHub’s 100 MB limit'); } catch { bad.push(f + ' is missing'); }
}
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log('check passed');
