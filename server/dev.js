// Essai en local : npm run dev, puis http://localhost:8114/#code=repetition
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { handle } from './api.js';
import { fileStore } from './stores.js';
import { work } from './voix.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const pub = join(root, 'public');
const csp = /Content-Security-Policy = "([^"]+)"/.exec(await readFile(join(root, 'netlify.toml'), 'utf8'))[1];
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip'
};

export function createDevServer({ store, code, enqueue }) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://localhost:${req.socket.localPort}`);
      if (url.pathname.startsWith('/api/')) {
        const stream = ['GET', 'HEAD'].includes(req.method) ? undefined : req;
        const r = await handle(new Request(url, { method: req.method, headers: req.headers, body: stream, duplex: 'half' }), { store, code, enqueue });
        res.writeHead(r.status, Object.fromEntries(r.headers));
        return res.end(Buffer.from(await r.arrayBuffer()));
      }
      const file = normalize(join(pub, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname)));
      if (!file.startsWith(pub)) throw new Error('hors dossier');
      const data = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'content-security-policy': csp, 'cache-control': 'no-cache' });
      res.end(data);
    } catch { res.writeHead(404); res.end('Introuvable'); }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = +process.env.PORT || 8114;
  const code = process.env.TROUPE_CODE || 'repetition';
  const store = fileStore(join(root, '.data'));
  // En local, la génération tourne dans ce même programme, si le modèle est présent.
  let ready;
  const enqueue = async job => {
    ready ||= import('./tts.js').then(async t => ({ toMp3: t.toMp3, tts: await t.loadTts(join(root, '.data/modele'), { threads: 2 }) }));
    ready.then(t => work({ ...job, store, ...t })).catch(e => console.error('voix', e.message));
  };
  createDevServer({ store, code, enqueue }).listen(port, '127.0.0.1', () =>
    console.log(`Répliques : http://localhost:${port}/#code=${code}`));
}
