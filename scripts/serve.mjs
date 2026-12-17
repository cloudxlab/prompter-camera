// Static server for local work: npm start, then open http://localhost:8123
// localhost counts as a secure context, so the camera works there. A phone needs https.
import http from 'node:http';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png', '.bin': 'application/octet-stream'};

export function serve(port = 8123) {
  const server = http.createServer(async (req, res) => {
    try {
      const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const file = path.join(ROOT, name.endsWith('/') ? name + 'index.html' : name);
      const rel = path.relative(ROOT, file);
      // Never the native folders: android/ holds the signing key on the owner's Mac
      if (/^(android|ios)(\/|$)/i.test(rel) || rel.startsWith('..') || rel.split(path.sep).some(p => p.startsWith('.'))) throw 0;
      const info = await stat(file);
      if (!info.isFile()) throw 0;
      res.writeHead(200, {'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'content-length': info.size, 'cache-control': 'no-cache'});
      createReadStream(file).pipe(res);
    } catch { res.writeHead(404).end('Not found'); }
  });
  return new Promise((ok, no) => server.once('error', no).listen(port, '127.0.0.1', () => ok(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await serve();
  console.log('http://localhost:8123');
}
