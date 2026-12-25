/* "Keep me signed in" was not ticked, so this may be a shared computer. After 30
   minutes without a touch, a key or a scroll this browser signs out, also when the
   computer slept or the browser brought an old tab back. Every open tab counts: they
   note the time in localStorage "stso-seen". The database ends such a sign-in after
   12 hours in any case. */

import { session, signOut } from './api.js';
import { toast } from './ui.js';

export const IDLE_MINUTES = 30;
const SEEN = 'stso-seen';
let here = 0; // the last time somebody touched this tab
let warned = false;

function lastSeen(now) {
  let shared = 0;
  try { shared = Number(localStorage.getItem(SEEN)) || 0; } catch { /* blocked: this tab only */ }
  return Math.max(here, shared > now ? 0 : shared); // the clock of the computer was put back
}

function note(now) {
  here = now;
  warned = false;
  try { localStorage.setItem(SEEN, String(now)); } catch { /* blocked */ }
}

/** Signs out when nobody was here for too long, and says so a minute before. */
function look() {
  const s = session.current;
  if (!s || s.remember) return;
  const now = Date.now();
  const last = lastSeen(now);
  if (!last) { note(now); return; }
  const left = last + IDLE_MINUTES * 60e3 - now;
  if (left <= 0) {
    here = 0;
    signOut(`You were signed out because nobody used this page for ${IDLE_MINUTES} minutes.`);
  } else if (left <= 60e3 && !warned) {
    warned = true;
    toast('Are you still there? Touch the page to stay signed in.', 30e3);
  }
}

function used() {
  look(); // first: a touch after the computer slept comes too late
  const now = Date.now();
  if (now - here > 15e3) note(now); // a scroll sends hundreds of these
}

export function watchIdle() {
  look();
  for (const type of ['pointerdown', 'keydown', 'input', 'scroll']) window.addEventListener(type, used, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
  window.addEventListener('pageshow', look);
  setInterval(look, 20e3);
}
