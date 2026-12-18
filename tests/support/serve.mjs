// Serves web/ on this computer, the way Vercel serves it.
//
//   npm run demo          (or: node tests/support/serve.mjs [port])
//
// Then open http://localhost:8080/?demo to try the whole site on made-up
// data (web/js/demo.js), with no database. Without ?demo the pages call the
// real Oracle API. The browser tests (e2e-demo.test.mjs) use serve() too.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = fileURLToPath(new URL('../../web/', import.meta.url));
const ROOT = WEB.endsWith(sep) ? WEB : WEB + sep;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.pdf': 'application/pdf',
};

/** Starts the server; resolves with it once it listens. Port 0 picks a free one. */
export function serve(port = 0, host = '127.0.0.1') {
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = normalize(join(ROOT, path.endsWith('/') ? `${path}index.html` : path));
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  return new Promise((resolve) => { server.listen(port, host, () => resolve(server)); });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.argv[2]) || 8080;
  await serve(port, 'localhost');
  console.log(`STSO website: http://localhost:${port}/?demo  (demo, made-up data)`);
  console.log(`              http://localhost:${port}/       (real database)`);
  console.log('Press Ctrl+C to stop.');
}
