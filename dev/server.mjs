// 本機開發伺服器：靜態檔＋api/*.js（用假 Blob）
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { put } = await import(pathToFileURL(path.join(ROOT, 'node_modules/@vercel/blob/index.js')).href); void put;
const S = globalThis.__blobStore;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1:8771');
  try {
    if (u.pathname.startsWith('/__blob/')) { const b = S.get(decodeURIComponent(u.pathname.slice(8))); if (!b) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': b.type, 'access-control-allow-origin': '*' }); return res.end(b.buf); }
    const m = u.pathname.match(/^\/api\/([a-z]+)$/);
    if (m) {
      const mod = await import(pathToFileURL(path.join(ROOT, 'api', m[1] + '.js')).href); const fn = mod[req.method];
      if (!fn) { res.writeHead(405); return res.end(); }
      const chunks = []; for await (const c of req) chunks.push(c);
      const r = await fn(new Request(u, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }));
      res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(Buffer.from(await r.arrayBuffer()));
    }
    let f = path.join(ROOT, decodeURIComponent(u.pathname)); if (u.pathname.endsWith('/')) f = path.join(f, 'index.html');
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  } catch (e) { console.error(e); res.writeHead(500); res.end(String(e)); }
}).listen(8771, () => console.log('dev on 8771'));
