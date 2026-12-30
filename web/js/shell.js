/* The page frame shared by every page: header, navigation, footer and the
   phone tab bar. To grow this into the full STSO website later, add entries
   to NAV and a page module in js/pages/; nothing else needs to change.
   The Display menu also holds the signed-in name, Change password and Sign out,
   and the Stage effects switch (js/stage.js), which is off unless turned on. */

import { ICON, esc, $, $$, readPref, savePref, toast } from './ui.js';
import { TEACHER_APP, session, signOut, signOutEverywhere } from './api.js';
import { fmtStamp, todayMYT } from './rules.js';
import { setStage, stageOn } from './stage.js';

export const NAV = [
  { route: 'home', href: '#/', label: 'Home', icon: ICON.home, tabOnly: true },
  { route: 'borrow', href: '#/borrow', label: 'Borrow', icon: ICON.borrow },
  { route: 'my-request', href: '#/my-request', label: 'My Request', icon: ICON.ticket },
  { route: 'instruments', href: '#/instruments', label: 'Instruments', icon: ICON.grid },
  { route: 'committee', href: '#/committee', label: 'Committee', icon: ICON.key, committee: true },
];

const shown = (me) => NAV.filter((n) => !n.committee || (me && me.committee));

const TEXT_KEY = 'stso-text-lg';
const LOGIN_THEME_KEY = 'stso-login-theme';
const LOGIN_THEMES = [
  { id: 'gold', label: 'Gold' },
  { id: 'velvet', label: 'Velvet' },
  { id: 'emerald', label: 'Emerald' },
];

function header() {
  return `<div class="bar">
    <a class="brand" href="#/">
      <img class="brand-mark" src="assets/stso-mark.png" width="44" height="44" alt="">
      <span class="brand-words"><span class="brand-name">STSO Instruments</span><span class="brand-sub">Sam Tet Symphony Orchestra</span></span><span class="sr-only">, home</span>
    </a>
    <nav class="top-nav" id="top-nav" aria-label="Main"></nav>
    <div class="display-menu">
      <button class="icon-btn" type="button" id="display-btn" aria-expanded="false" aria-controls="display-panel" aria-label="Display settings">${ICON.text}<span class="icon-btn-label">Display</span></button>
      <div class="display-panel" id="display-panel" hidden>
        <div id="account-slot"></div>
        <p class="panel-label">Colour</p>
        <div id="stso-theme-slot"></div>
        <div class="login-theme-group">
          <p class="panel-label" id="login-theme-label">Sign-in theme</p>
          <div class="login-theme-picker" id="login-theme-picker" role="radiogroup" aria-labelledby="login-theme-label">
            ${LOGIN_THEMES.map((t) => `<label title="${t.label}">
              <input type="radio" name="stso-login-theme" value="${t.id}">
              <span><i class="swatch swatch-${t.id}" aria-hidden="true"></i>${t.label}</span>
            </label>`).join('')}
          </div>
        </div>
        <p class="panel-label">Text size</p>
        <button class="switch" type="button" id="text-size-btn" aria-pressed="false"><span class="switch-track"><span class="switch-dot"></span></span>Larger text</button>
        <p class="panel-label">Effects</p>
        <button class="switch" type="button" id="stage-btn" aria-pressed="false" aria-describedby="stage-hint"><span class="switch-track"><span class="switch-dot"></span></span>Stage effects</button>
        <p class="panel-hint" id="stage-hint">Moving lights, gold dust and a curtain. Off keeps pages calm and quick.</p>
        <div id="install-slot"></div>
      </div>
    </div>
  </div>`;
}

function footer() {
  return `<div class="foot-inner">
    <div class="foot-brand">
      <img src="assets/stso-mark.png" width="72" height="72" alt="">
      <div><p class="foot-name">Sam Tet<br>Symphony Orchestra</p><p class="foot-sub">SMJK Sam Tet, Ipoh, Perak</p></div>
    </div>
    <p class="foot-note">Your signature, receipts and personal details are only for you and the orchestra's teachers.</p>
    <div class="foot-links"><a href="#/privacy">Privacy notice</a><a href="${TEACHER_APP}" target="_blank" rel="noopener">Teachers' App ${ICON.out}</a></div>
    <div class="foot-end">
      <p>Built free of charge by a team of Universiti Malaya undergraduates: <b>Chew Wei Jian</b>, a former member of the orchestra who started the project, and <b>Emmanuel Heng Zi Teng</b>.</p>
      <p>&copy; ${Math.max(2026, Number(todayMYT().slice(0, 4)))} Sam Tet Symphony Orchestra. All rights reserved.</p>
    </div>
  </div>`;
}

function account(me) {
  if (!me) return '';
  const last = session.current && session.current.last;
  const more = me.browsers > 1;
  return `<div class="account">
      <p class="panel-label">Signed in as</p>
      <p class="account-name">${esc(me.name)}</p>
      <p class="account-sub">${esc([me.class_name, me.post].filter(Boolean).join(', '))}</p>
      ${last ? `<p class="account-sub">Last sign-in: ${esc(fmtStamp(last))}</p>` : ''}
      ${more ? `<p class="account-sub">Signed in on ${Number(me.browsers)} devices now</p>` : ''}
    </div>
    <div class="account-actions">
      <a class="btn wide" href="#/password" id="change-pw">${ICON.key}Change password</a>
      <button class="btn ghost wide" type="button" id="sign-out">${ICON.logout}Sign out</button>
      ${more ? `<button class="btn ghost wide" type="button" id="sign-out-all">${ICON.logout}Sign out on every device</button>` : ''}
    </div>`;
}

/** Draws the parts of the frame that depend on who is signed in. */
let drawnFor;
export function updateShell(me) {
  const key = me ? JSON.stringify([me.member_id, me.name, me.class_name, me.post, me.committee, me.browsers > 1 && me.browsers, session.current && session.current.last]) : '';
  if (key === drawnFor) return;
  drawnFor = key;
  $('#top-nav').innerHTML = shown(me).filter((n) => !n.tabOnly).map((n) => `<a href="${n.href}" data-route="${n.route}">${esc(n.label)}</a>`).join('');
  const tabs = shown(me);
  $('#tab-bar').innerHTML = tabs.map((n) => `<a class="tab" href="${n.href}" data-route="${n.route}"><span class="tab-ico">${n.icon}</span><span class="tab-word">${esc(n.label)}</span></a>`).join('');
  $('#tab-bar').style.setProperty('--tabs', tabs.length);
  $('#account-slot').innerHTML = account(me);
  $('#display-btn').setAttribute('aria-label', me ? 'Display, account and sign out' : 'Display settings');
  document.body.classList.toggle('signed-in', !!me);
}

function applyLoginTheme(value, announce) {
  const chosen = LOGIN_THEMES.find((t) => t.id === value) || LOGIN_THEMES[0];
  document.documentElement.dataset.stsoLoginTheme = chosen.id;
  const input = $(`#login-theme-picker input[value="${chosen.id}"]`);
  if (input) input.checked = true;
  if (announce) toast(`${chosen.label} sign-in theme`);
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

  applyLoginTheme(readPref(LOGIN_THEME_KEY, 'gold'), false);
  $('#login-theme-picker').addEventListener('change', (e) => {
    const value = e.target.value;
    savePref(LOGIN_THEME_KEY, value);
    applyLoginTheme(value, true);
  });
  window.addEventListener('storage', (e) => {
    if (e.key === LOGIN_THEME_KEY || e.key === null) applyLoginTheme(e.newValue, false);
  });

  applyTextSize(readPref(TEXT_KEY, '0') === '1', false);
  $('#text-size-btn').addEventListener('click', () => {
    const large = !document.documentElement.classList.contains('text-lg');
    savePref(TEXT_KEY, large ? '1' : '0');
    applyTextSize(large, true);
  });

  const stageBtn = $('#stage-btn');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const showStage = () => {
    stageBtn.setAttribute('aria-pressed', String(stageOn()));
    stageBtn.disabled = still.matches;
    $('#stage-hint').textContent = still.matches
      ? 'Off, because this device asks for less motion.'
      : 'Moving lights, gold dust and a curtain. Off keeps pages calm and quick.';
  };
  showStage();
  still.addEventListener('change', showStage);
  stageBtn.addEventListener('click', () => {
    const on = !stageOn();
    setStage(on);
    showStage();
    toast(on ? 'Stage effects are on' : 'Stage effects are off');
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
  panel.addEventListener('click', (e) => {
    if (e.target.closest('#change-pw')) close();
    if (e.target.closest('#sign-out')) { close(); signOut(); }
    const all = e.target.closest('#sign-out-all');
    if (all && !all.disabled) {
      all.disabled = true;
      signOutEverywhere().then(close, (err) => {
        all.disabled = false;
        if (!err.auth) toast('We can’t reach the school’s system right now. You are still signed in everywhere.');
      });
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { close(); btn.focus(); } });
}

export function markCurrent(route) {
  $$('[data-route]').forEach((a) => {
    if (a.dataset.route === route) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}
