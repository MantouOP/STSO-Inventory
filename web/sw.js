/* Service worker: lets the site open with a weak signal or none.

   Always asks the network first, so an update on Vercel shows at once; the
   kept copy is used only when the network fails or takes over 4 seconds.
   It keeps this site's own files only. Answers from the school's database
   (oracleapex.com) are never touched or kept, so no names, requests or
   passwords are stored by it. */

const CACHE = 'stso-pages-2';
const FILES = [
  './', 'stso-theme.js', 'manifest.webmanifest',
  'css/tokens.css', 'css/base.css', 'css/components.css', 'css/pages.css', 'css/committee.css', 'css/print.css',
  'js/main.js', 'js/shell.js', 'js/api.js', 'js/idle.js', 'js/ui.js', 'js/stage.js', 'js/redraw.js', 'js/rules.js', 'js/model.js', 'js/pieces.js', 'js/password.js',
  'js/plan.js', 'js/seating.js', 'js/stagebox.js', 'js/house.js', 'js/chart.js', 'js/qr.js', 'js/labels.js', 'js/roll.js', 'js/crest.js', 'js/files.js', 'js/app.js', 'js/demo-flag.js',
  'js/agreement.js', 'js/slip.js', 'js/sign.js', 'js/signform.js',
  'js/pages/home.js', 'js/pages/instruments.js', 'js/pages/instrument.js', 'js/pages/borrow.js', 'js/pages/status.js', 'js/pages/committee.js', 'js/pages/login.js', 'js/pages/privacy.js',
  'assets/fonts/archivo.woff2', 'assets/stso-mark.png', 'assets/favicon.png', 'assets/icon-192.png', 'assets/stso-duitnow-qr.png', 'assets/stso-crest-mono.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith('stso-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const kept = () => cache.match(req, { ignoreSearch: req.mode === 'navigate' });
  const fresh = fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') cache.put(req, res.clone());
    return res;
  });
  fresh.catch(() => {}); // a late failure after the kept copy was used
  const slow = new Promise((resolve) => { setTimeout(resolve, 4000); }).then(kept);
  try {
    return (await Promise.race([fresh, slow])) || await fresh;
  } catch (err) {
    const copy = (await kept()) || (req.mode === 'navigate' && await cache.match('./'));
    if (copy) return copy;
    throw err;
  }
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(networkFirst(e.request));
});
