/* Starts the site: draws the frame, loads the public data and shows the
   page named in the address (#/borrow, #/my-request, ...).
   Each page module exports { title, render(ctx), mount?(root, ctx), onAction?(name, el, e) }. */

import { mountShell, markCurrent } from './shell.js';
import { store, onStore, loadPublic } from './api.js';
import { $ } from './ui.js';
import { startStage } from './stage.js';
import { setRedraw } from './redraw.js';
import home from './pages/home.js';
import instruments from './pages/instruments.js';
import borrow from './pages/borrow.js';
import status from './pages/status.js';
import committee from './pages/committee.js';

const PAGES = { home, instruments, borrow, 'my-request': status, committee };
// Old addresses from the previous site keep working.
const ALIAS = { '': 'home', overview: 'home', stock: 'instruments', form: 'borrow', request: 'borrow', responses: 'my-request', status: 'my-request', record: 'committee', loans: 'committee' };

function route() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [head, ...rest] = path.split('/').map(decodeURIComponent);
  const name = PAGES[head] ? head : ALIAS[head] || 'home';
  return { name, parts: rest, query: new URLSearchParams(query) };
}

const view = () => $('#view');
let current = null;

/** Draws the current page. Keeps keyboard focus and typing position where they were. */
export function render({ scroll = false } = {}) {
  const r = route();
  const page = PAGES[r.name];
  const ctx = { ...r, store };
  const active = document.activeElement;
  const keep = active && active.id && view().contains(active)
    ? { id: active.id, start: active.selectionStart, end: active.selectionEnd } : null;

  view().innerHTML = page.render(ctx);
  view().dataset.page = r.name;
  if (page.mount) page.mount(view(), ctx);
  markCurrent(r.name);
  document.title = `${page.title(ctx)} · STSO Instruments`;

  if (keep) {
    const el = document.getElementById(keep.id);
    if (el) { el.focus({ preventScroll: true }); try { if (keep.start != null) el.setSelectionRange(keep.start, keep.end); } catch { /* not a text field */ } }
  }
  if (scroll) window.scrollTo({ top: 0, behavior: 'instant' });
  current = page;
}

function navigate() {
  const next = PAGES[route().name];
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
  if (el.dataset.action === 'retry') { loadPublic(); return; }
  if (current && current.onAction) current.onAction(el.dataset.action, el, e);
});
document.addEventListener('input', (e) => { if (current && current.onInput && view().contains(e.target)) current.onInput(e); });
document.addEventListener('change', (e) => { if (current && current.onChange && view().contains(e.target)) current.onChange(e); });
document.addEventListener('submit', (e) => {
  if (!current || !current.onSubmit || !view().contains(e.target)) return;
  e.preventDefault();
  current.onSubmit(e);
});

setRedraw(() => render());
mountShell();
onStore(() => render());
window.addEventListener('hashchange', navigate);
const first = PAGES[route().name];
if (first.enter) first.enter();
render();
loadPublic();
startStage();
