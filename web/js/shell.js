/* The page frame shared by every page: header, navigation, footer and the
   phone tab bar. To grow this into the full STSO website later, add entries
   to NAV and a page module in js/pages/; nothing else needs to change. */

import { ICON, esc, $, $$, readPref, savePref, toast } from './ui.js';
import { TEACHER_APP } from './api.js';

export const NAV = [
  { route: 'home', href: '#/', label: 'Home', icon: ICON.home, tabOnly: true },
  { route: 'borrow', href: '#/borrow', label: 'Borrow', icon: ICON.borrow },
  { route: 'my-request', href: '#/my-request', label: 'My Request', icon: ICON.ticket },
  { route: 'instruments', href: '#/instruments', label: 'Instruments', icon: ICON.grid },
];

const TEXT_KEY = 'stso-text-lg';

function header() {
  return `<div class="bar">
    <a class="brand" href="#/" aria-label="STSO Instruments, home">
      <img class="brand-mark" src="assets/stso-mark.png" width="44" height="44" alt="">
      <span class="brand-words"><span class="brand-name">STSO Instruments</span><span class="brand-sub">Sam Tet Symphony Orchestra</span></span>
    </a>
    <nav class="top-nav" aria-label="Main">
      ${NAV.filter((n) => !n.tabOnly).map((n) => `<a href="${n.href}" data-route="${n.route}">${esc(n.label)}</a>`).join('')}
    </nav>
    <div class="display-menu">
      <button class="icon-btn" type="button" id="display-btn" aria-expanded="false" aria-controls="display-panel" aria-label="Display settings">${ICON.text}<span class="icon-btn-label">Display</span></button>
      <div class="display-panel" id="display-panel" hidden>
        <p class="panel-label">Colour</p>
        <div id="stso-theme-slot"></div>
        <p class="panel-label">Text size</p>
        <button class="switch" type="button" id="text-size-btn" aria-pressed="false"><span class="switch-track"><span class="switch-dot"></span></span>Larger text</button>
      </div>
    </div>
  </div>`;
}

function footer() {
  return `<div class="foot-inner">
    <div class="foot-brand">
      <img src="assets/stso-mark.png" width="52" height="52" alt="">
      <div><p class="foot-name">Sam Tet Symphony Orchestra</p><p class="foot-sub">SMJK Sam Tet, Ipoh, Perak</p></div>
    </div>
    <div class="foot-links">
      <a class="foot-card" href="${TEACHER_APP}" target="_blank" rel="noopener">${ICON.user}<span><b>Teachers</b>Open the Teachers' App</span>${ICON.out}</a>
      <a class="foot-card" href="#/committee">${ICON.key}<span><b>Committee</b>Sign in to see the records</span>${ICON.arrow}</a>
    </div>
    <p class="foot-note">${ICON.lock} Only the last 4 digits of an IC are ever checked. Full IC numbers, phone numbers and addresses never leave the school's database.</p>
  </div>`;
}

function tabs() {
  return NAV.map((n) => `<a class="tab" href="${n.href}" data-route="${n.route}">${n.icon}<span>${esc(n.label)}</span></a>`).join('');
}

function applyTextSize(large, announce) {
  document.documentElement.classList.toggle('text-lg', large);
  const b = $('#text-size-btn');
  if (b) b.setAttribute('aria-pressed', String(large));
  if (announce) toast(large ? 'Larger text is on' : 'Normal text size');
}

export function mountShell() {
  $('#site-header').innerHTML = header();
  $('#site-footer').innerHTML = footer();
  $('#tab-bar').innerHTML = tabs();

  applyTextSize(readPref(TEXT_KEY, '0') === '1', false);
  $('#text-size-btn').addEventListener('click', () => {
    const large = !document.documentElement.classList.contains('text-lg');
    savePref(TEXT_KEY, large ? '1' : '0');
    applyTextSize(large, true);
  });

  const btn = $('#display-btn');
  const panel = $('#display-panel');
  const close = () => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    panel.hidden = !panel.hidden;
    btn.setAttribute('aria-expanded', String(!panel.hidden));
  });
  document.addEventListener('click', (e) => { if (!panel.hidden && !panel.contains(e.target)) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { close(); btn.focus(); } });
}

export function markCurrent(route) {
  $$('[data-route]').forEach((a) => {
    if (a.dataset.route === route) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}
