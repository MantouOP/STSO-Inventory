/* Starts the site: draws the frame, and shows the page named in the address
   (#/borrow, #/my-request, ...) once someone is signed in. Without a session
   every address shows Sign in and keeps the address, so the student lands
   where they meant to go afterwards. Only the privacy notice opens for everybody.
   Each page module exports { title, render(ctx), enter?, reset?, onAction?(name, el, e), onInput?, onChange?, onSubmit? }. */

import { mountShell, markCurrent, updateShell } from './shell.js';
import { store, session, onStore, onAuthChange, loadData, resume } from './api.js';
import { $, toast } from './ui.js';
import { startStage } from './stage.js';
import { setRedraw } from './redraw.js';
import home from './pages/home.js';
import instruments from './pages/instruments.js';
import borrow from './pages/borrow.js';
import status from './pages/status.js';
import committee from './pages/committee.js';
import { login, password } from './pages/login.js';
import instrument from './pages/instrument.js';
import privacy from './pages/privacy.js';
import { DEMO } from './demo-flag.js';
import { startApp } from './app.js';
import { watchIdle } from './idle.js';

const PAGES = { home, instruments, i: instrument, borrow, 'my-request': status, committee, password, privacy };
// Old addresses from the previous site keep working (and still ask for sign-in first).
const ALIAS = {
  '': 'home', overview: 'home', login: 'home', 'sign-in': 'home', stock: 'instruments', form: 'borrow', request: 'borrow',
  responses: 'my-request', status: 'my-request', record: 'committee', loans: 'committee', 'change-password': 'password',
};

function route() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [head, ...rest] = path.split('/').map(decodeURIComponent);
  const name = PAGES[head] ? head : ALIAS[head] || 'home';
  return { name, parts: rest, query: new URLSearchParams(query) };
}

const goHome = () => history.replaceState(null, '', `${location.pathname}${location.search}#/`);

/** The session gate: which page to show for this address right now. */
function pick() {
  const r = route();
  if (r.name === 'privacy') return { ...r, page: privacy, bare: !session.current || store.mustChange };
  if (!session.current) return { ...r, name: 'login', page: login, gate: true };
  if (store.mustChange) return { ...r, name: 'password', page: password, gate: true };
  if (r.name === 'committee' && !(store.me && store.me.committee)) {
    goHome();
    return { ...route(), page: home };
  }
  return { ...r, page: PAGES[r.name] };
}

const view = () => $('#view');
let current = null;

/** Drawing makes every control new. This remembers the one that has the keyboard, and gives a function that
    hands it over to its successor: by id, or to the one that looks the same. That says false when it can't. */
function handOver(el) {
  const { id, outerHTML: look, selectionStart: from, selectionEnd: to } = el;
  return () => {
    const now = id ? document.getElementById(id) : [...view().querySelectorAll(el.tagName)].find((x) => x.outerHTML === look);
    if (!now) return false;
    now.focus({ preventScroll: true });
    if (now.type === 'number') now.select(); // as after Tab, so typing replaces the number instead of adding to it
    else try { if (from != null) now.setSelectionRange(from, to); } catch { /* not a text field */ }
    return document.activeElement === now;
  };
}
let waiting = null; // a button that is off while the answer is on its way gets the keyboard back afterwards

/** Draws the current page. The keyboard, the typing position and opened boxes stay where they were. */
export function render({ scroll = false } = {}) {
  const r = pick();
  const page = r.page;
  const ctx = { ...r, store };
  const active = document.activeElement || document.body;
  const onHeading = active.tagName === 'H1' && view().contains(active);
  const giveBack = active === document.body ? waiting : view().contains(active) && !onHeading ? handOver(active) : null;
  const boxes = () => [...view().querySelectorAll('details')];
  const opened = boxes().map((d) => d.open && d.className);
  // A number that was typed, in a field that nobody has left yet: the page has to know it before it draws
  if (active.type === 'number' && active.value !== active.defaultValue) active.dispatchEvent(new Event('change', { bubbles: true }));

  view().innerHTML = page.render(ctx);
  view().dataset.page = r.name;
  document.body.classList.toggle('gate', !!r.gate);
  document.body.classList.toggle('bare', !!r.bare); // an ordinary page, but nobody is signed in
  if (page.mount) page.mount(view(), ctx);
  markCurrent(r.name === 'i' ? 'instruments' : r.name);
  document.title = `${page.title(ctx)} | STSO Instruments`;

  boxes().forEach((d, i) => { if (opened[i] && opened[i] === d.className) d.open = true; });
  waiting = giveBack && !scroll && !giveBack() && store.busy ? giveBack : null;
  if (onHeading) {
    const h = $('#view h1');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  if (scroll) window.scrollTo({ top: 0, behavior: 'instant' });
  current = page;
}

function navigate() {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close()); // a slip or a label that was open belongs to the page before
  const next = pick().page;
  if (next.enter) next.enter();
  const go = () => {
    render({ scroll: true });
    const h = $('#view h1');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  };
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const t = document.startViewTransition(go);
    t.ready.catch(() => {}); // a skipped animation is fine; the page is already drawn
    t.finished.catch(() => {});
  }
  else go();
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || !view().contains(el)) return;
  if (el.tagName === 'A' && el.getAttribute('href') === '#') e.preventDefault();
  if (el.dataset.action === 'retry') { loadData(); return; }
  if (current && current.onAction) current.onAction(el.dataset.action, el, e);
});
document.addEventListener('input', (e) => { if (current && current.onInput && view().contains(e.target)) current.onInput(e); });
document.addEventListener('change', (e) => { if (current && current.onChange && view().contains(e.target)) current.onChange(e); });
document.addEventListener('submit', (e) => {
  if (!current || !current.onSubmit || !view().contains(e.target)) return;
  e.preventDefault();
  current.onSubmit(e);
});

/* Signed in, signed out, 401, must change password, password changed. */
onAuthChange(({ reason, newMember }) => {
  if (reason === 'signed-out' || newMember) [login, ...Object.values(PAGES)].forEach((p) => p.reset && p.reset({ newMember: reason !== 'signed-out' }));
  if (reason === 'signed-out' || (reason === 'password-changed' && route().name === 'password')) goHome();
  updateShell(session.current ? store.me : null);
  navigate();
  if (reason === 'password-changed') toast('Your new password is saved');
});

setRedraw(() => render());
mountShell();
if (DEMO) {
  document.documentElement.classList.add('demo');
  import('./demo.js').then((d) => d.mountBanner());
}
watchIdle(); // before anything is shown: the browser may have brought back a tab from yesterday
if (resume()) loadData();
updateShell(session.current ? store.me : null);
onStore(() => { updateShell(session.current ? store.me : null); render(); });
window.addEventListener('hashchange', navigate);
const first = pick().page;
if (first.enter) first.enter();
render();
startStage();
startApp();
