/* What makes the site behave like an app on a phone: it can be installed,
   it opens without a signal (sw.js keeps the pages, never anyone's data),
   and it says plainly when there is no internet. */

import { $, ICON, toast } from './ui.js';
import { DEMO } from './demo-flag.js';
import { session, loadData } from './api.js';

const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const onApple = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
let ask = null; // Chrome and Edge hand us their install question to show when the person wants it

function installSlot() {
  const slot = $('#install-slot');
  if (!slot) return;
  if (installed() || (!ask && !onApple())) { slot.innerHTML = ''; return; }
  slot.innerHTML = ask
    ? `<button class="btn wide" type="button" id="install-btn">${ICON.download}Put STSO on this device</button>`
    : '<p class="panel-label">Keep STSO on your home screen</p><p class="panel-hint">In Safari, tap Share, then “Add to Home Screen”.</p>';
}

function offline() {
  const bar = $('#offline-bar');
  if (!bar) return;
  const off = navigator.onLine === false;
  bar.hidden = !off;
  bar.textContent = off ? 'No internet. You can look around, but nothing will be sent until it is back.' : '';
}

export function startApp() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; installSlot(); });
  window.addEventListener('appinstalled', () => { ask = null; installSlot(); toast('STSO is on this device now'); });
  document.addEventListener('click', async (e) => {
    if (!ask || !e.target.closest('#install-btn')) return;
    const q = ask;
    ask = null; // the browser lets us ask once
    await q.prompt();
    installSlot();
  });
  installSlot();
  offline();
  window.addEventListener('offline', offline);
  window.addEventListener('online', () => { offline(); if (session.current) loadData(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !DEMO) {
    navigator.serviceWorker.register('sw.js').catch((err) => console.info('The site works, but not without internet:', err.message));
  }
}
