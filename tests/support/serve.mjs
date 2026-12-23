// Serves web/ on this computer, the way Vercel serves it.
//
//   npm run demo          (or: node tests/support/serve.mjs [port])
//
// Then open http://localhost:8080/?demo to try the whole site on made-up
// data (web/js/demo.js), with no database. Without ?demo the pages call the
// real Oracle API. http://localhost:8081/tests/teachers/ is a test copy of the
// teachers' APEX home page. The browser tests use serve() too.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = fileURLToPath(new URL('../../web/', import.meta.url));
/** The orchestra's official website (website/), a separate site. */
export const WEBSITE = fileURLToPath(new URL('../../website/', import.meta.url));
/** The whole repository: the teachers' test page (tests/teachers/) uses apex/ and web/. */
export const REPO = fileURLToPath(new URL('../../', import.meta.url));
/** The headers Vercel adds to every file (vercel.json), so tests run under the same rules. */
async function headersOf(root) {
  try {
    const { headers } = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8'));
    return Object.fromEntries(headers.find((h) => h.source === '/(.*)').headers.map((h) => [h.key.toLowerCase(), h.value]));
  } catch { return {}; }
}
const dir = (d) => (d.endsWith(sep) ? d : d + sep);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.pdf': 'application/pdf',
};

/** Starts the server; resolves with it once it listens. Port 0 picks a free one. */
export async function serve(port = 0, host = '127.0.0.1', root = WEB) {
  const ROOT = dir(root);
  const HEADERS = await headersOf(root);
  const server = createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    // For the teachers' test page: in APEX the crest and the font are static files next to
    // stso.css, and the stock counts come from ORDS on the same site.
    if (root === REPO && path === '/apex/stso-mark.png') path = '/web/assets/stso-mark.png';
    if (root === REPO && path === '/apex/archivo.woff2') path = '/web/assets/fonts/archivo.woff2';
    if (root === REPO && path === '/ords/stso-inventory/api/summary') path = '/tests/teachers/summary.json';
    const file = normalize(join(ROOT, path.endsWith('/') ? `${path}index.html` : path));
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { ...HEADERS, 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      const lost = await readFile(join(ROOT, '404.html')).catch(() => null); // Vercel shows this page too
      res.writeHead(404, lost ? { ...HEADERS, 'content-type': TYPES['.html'] } : {});
      res.end(lost || 'not found');
    }
  });
  return new Promise((resolve) => { server.listen(port, host, () => resolve(server)); });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.argv[2]) || 8080;
  await serve(port, 'localhost');
  await serve(port + 1, 'localhost', REPO);
  await serve(port + 2, 'localhost', WEBSITE);
  console.log(`STSO website:  http://localhost:${port}/?demo  (demo, made-up data)`);
  console.log(`               http://localhost:${port}/       (real database)`);
  console.log(`Teachers' app: http://localhost:${port + 1}/tests/teachers/  (test page, made-up data)`);
  console.log(`Official site: http://localhost:${port + 2}/  (add ?draft to list what is still missing)`);
  console.log('Press Ctrl+C to stop.');
}
