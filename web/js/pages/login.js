/* Sign in, and "Choose your password" (docs/LOGIN_API.md).
   Sign in is the only page anyone sees without an account. A first sign-in
   with a temporary password (must_change) goes straight to Choose your
   password; the Display menu's Change password opens the same screen. */

import { esc, ICON, $, sectionIcon } from '../ui.js';
import { pad, OFFICE } from '../rules.js';
import { store, session, signIn, signOut, changePassword, takeNotice } from '../api.js';
import { redraw } from '../redraw.js';
import { DEMO, DEMO_ACCOUNTS } from '../demo-flag.js';
import { houseSeats } from '../house.js';
import { IDLE_MINUTES } from '../idle.js';
import { PW_MIN, PW_MAX, pwLength, sameAsTemp, hasEmail, easyReason, passwordProblem } from '../password.js';

const EMAIL = /^[a-z0-9._%+-]+@moe-dl\.edu\.my$/;
const DOMAIN = '@moe-dl.edu.my';

const L = { email: '', password: '', remember: true, show: false, bad: {}, busy: false, error: null, resting: false, lockUntil: 0, unlocked: false, notice: null };
const P = { old: '', next: '', again: '', show: false, bad: {}, busy: false, error: null, resting: false, revealOld: false };
let typed = ''; // the password from the sign-in that needs changing, so first-timers type it only once

/* ---------------------------------------------------------------- shared pieces */

function field(id, name, label, input, { help = '', after = '', describe = '', bad } = {}) {
  const err = bad[name];
  const describedBy = [help && `${id}-help`, describe, err && `${id}-err`].filter(Boolean).join(' ');
  return `<div class="field${err ? ' bad' : ''}">
    <label for="${id}">${label}</label>
    ${help ? `<p class="help" id="${id}-help">${help}</p>` : ''}
    ${input.replace('<input', `<input id="${id}" name="${name}"${describedBy ? ` aria-describedby="${describedBy}"` : ''}${err ? ' aria-invalid="true"' : ''}`)}
    ${after}
    ${err ? `<p class="field-err" id="${id}-err">${ICON.alert}${esc(err)}</p>` : ''}
  </div>`;
}

/** A password box with a big Show / Hide button inside it. */
function pwInput(id, value, show, autocomplete, extra = '') {
  return `<div class="pw-wrap"><input type="${show ? 'text' : 'password'}" autocomplete="${autocomplete}" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="${PW_MAX}" value="${esc(value)}"${extra}>
    <button type="button" class="pw-toggle" id="${id}-show" data-action="show" aria-pressed="${show}" aria-controls="${id}">${show ? ICON.eyeOff : ICON.eye}<span>${show ? 'Hide' : 'Show'}</span><span class="sr-only"> password</span></button></div>`;
}

function focusFirstProblem() {
  const el = $('#view [aria-invalid="true"]') || $('#view .notice.bad [tabindex="-1"], #view .notice.bad');
  if (el) { if (!el.matches('input')) el.setAttribute('tabindex', '-1'); el.focus(); }
}

const restingNotice = (id) => `<div class="notice bad" role="alert">${ICON.alert}<p><b>We can't reach the school's system right now.</b> Nothing was sent. Try again in a few minutes, or ask an orchestra teacher.</p>
  <button class="btn small" type="button" id="${id}" data-action="retry-send">${ICON.refresh}Retry</button></div>`;

/* ---------------------------------------------------------------- sign in */

/** "m-1234" is enough: the part before the @ gets the one domain the school uses. */
export function tidyEmail(raw) {
  const e = String(raw || '').trim().toLowerCase();
  return e && !e.includes('@') && /^[a-z0-9._%+-]+$/.test(e) ? e + DOMAIN : e;
}

function emailProblem(raw) {
  const e = tidyEmail(raw);
  if (!e) return 'Type your MOE email.';
  if (!e.includes('@')) return 'Check your email for spaces or typing mistakes.';
  if (!e.endsWith(DOMAIN)) return `Use your MOE school email. It ends in ${DOMAIN}`;
  if (!EMAIL.test(e)) return 'Check your email for spaces or typing mistakes.';
  return null;
}

const secondsLeft = () => Math.max(0, Math.ceil((L.lockUntil - Date.now()) / 1000));
const mmss = (s) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
let ticker = null;

function lock(seconds) {
  L.lockUntil = Date.now() + seconds * 1000;
  L.unlocked = false;
  clearInterval(ticker);
  ticker = setInterval(() => {
    const s = secondsLeft();
    if (s > 0) { const el = document.getElementById('lock-time'); if (el) el.textContent = mmss(s); return; }
    clearInterval(ticker);
    ticker = null;
    L.lockUntil = 0;
    L.unlocked = true;
    redraw();
  }, 1000);
}

function statusBox() {
  const s = secondsLeft();
  if (s > 0) {
    return `<div class="notice bad lock-box" id="l-status" tabindex="-1">${ICON.clock}<p><span role="alert"><b>Too many wrong tries.</b></span>
      <span class="lock-line">Try again in <b class="lock-time" id="lock-time" role="timer">${mmss(s)}</b></span></p></div>`;
  }
  if (L.resting) return restingNotice('l-retry');
  if (L.error) return `<div class="notice bad" role="alert" id="l-status" tabindex="-1">${ICON.alert}<p>${esc(L.error)}</p></div>`;
  if (L.unlocked) return `<div class="notice ok" role="status" id="l-status">${ICON.check}<p>You can try again now.</p></div>`;
  return '';
}

function loginView() {
  const locked = secondsLeft() > 0;
  return `<section class="signin" aria-labelledby="login-h">
    ${houseSeats()}
    <div class="podium-card">
    ${scanned()}
    <div class="signin-head">
      <h1 class="display" id="login-h">Sign in</h1>
      <p class="lead">Use your MOE school email and password.</p>
    </div>
    ${L.notice ? `<div class="notice" role="status">${ICON.user}<p>${esc(L.notice)}</p></div>` : ''}
    <form class="login-card" novalidate>
      ${field('l-email', 'email', 'MOE email', `<input type="email" autocomplete="username" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="120" placeholder="name${DOMAIN}" value="${esc(L.email)}">`, { bad: L.bad, help: `The part before ${DOMAIN} is enough.` })}
      ${field('l-pw', 'password', 'Password', pwInput('l-pw', L.password, L.show, 'current-password'), { bad: L.bad })}
      <label class="check" for="l-remember">
        <input type="checkbox" id="l-remember" name="remember"${L.remember ? ' checked' : ''}>
        <span class="check-box" aria-hidden="true">${ICON.check}</span>
        <span class="check-text">Keep me signed in on this phone<small>Untick this on a shared computer. It then signs you out after ${IDLE_MINUTES} minutes without use.</small></span>
      </label>
      ${statusBox()}
      <button class="btn primary lg wide" id="l-submit" type="submit"${L.busy || locked ? ' disabled' : ''}${L.busy ? ' aria-busy="true"' : ''}>${L.busy ? '<span class="spinner" aria-hidden="true"></span>Signing in…' : locked ? `${ICON.lock}Sign in` : 'Sign in'}</button>
      <details class="forgot">
        <summary id="l-forgot">Forgot your password?</summary>
        <p>Ask an orchestra teacher to reset it. They will give you a new temporary password.</p>
      </details>
      <p class="privacy">${ICON.lock}After 5 wrong tries, your account locks for 15 minutes.</p>
      <p class="signin-alt"><a href="#/privacy">What we keep about you</a></p>
    </form>
    ${DEMO ? demoAccounts() : ''}
    </div>
  </section>`;
}

/* Someone scanned the QR label on a case (#/i/Violin-7) and is not signed in.
   It may be a member, or a stranger who found the instrument. The code is
   only repeated back when it reads like one (Violin-7, V7, A.Sax 1); nothing
   about the instrument is looked up. */
export function scannedCode(hash) {
  const hit = /^#\/i\/([A-Za-z][A-Za-z ._-]{0,24}?\d{1,3})$/.exec(decodeURIComponent(hash || ''));
  return hit ? hit[1] : '';
}
function scanned() {
  if (!location.hash.startsWith('#/i/')) return '';
  let code = '';
  try { code = scannedCode(location.hash); } catch { /* a broken address */ }
  const section = code.replace(/-\d+$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
  return `<div class="scanned"><span class="tile-icon" aria-hidden="true">${sectionIcon(section)}</span>
    <div><b>${esc(code || 'STSO instrument')}</b><p>This instrument belongs to Sam Tet Symphony Orchestra. <strong>Found it?</strong> Please call the school office on <a class="nowrap" href="tel:+60${OFFICE.replace(/\D/g, '').slice(1)}">${OFFICE}</a>, or bring it to SMJK Sam Tet, Ipoh. Members, sign in to see it.</p></div></div>`;
}

/* Demo mode only (demo-flag.js): one-tap sample accounts. */
function demoAccounts() {
  return `<section class="demo-accounts" aria-labelledby="demo-acc-h">
    <h2 id="demo-acc-h">Try a demo account</h2>
    <p class="quiet">Tap one to fill in its email and password, then press Sign in. In the demo, 5 wrong tries lock an account for 1 minute.</p>
    <ul>${DEMO_ACCOUNTS.map((a, k) => `<li>
      <button class="btn small" type="button" data-action="demo-fill" data-i="${k}">${esc(a.label)}</button>
      <span>${esc(a.note)}</span></li>`).join('')}</ul>
  </section>`;
}

async function submitLogin() {
  if (L.busy || secondsLeft() > 0) return;
  L.bad = {};
  L.notice = null;
  L.unlocked = false;
  const e = emailProblem(L.email);
  if (e) L.bad.email = e;
  if (!L.password) L.bad.password = 'Type your password.';
  if (Object.keys(L.bad).length) { L.error = null; L.resting = false; redraw(); focusFirstProblem(); return; }
  L.email = tidyEmail(L.email);
  L.busy = true;
  L.error = null;
  L.resting = false;
  redraw();
  typed = L.password;
  let r;
  try {
    r = await signIn(L.email, L.password, L.remember);
  } catch (err) {
    console.warn('Sign-in did not reach the database:', err);
    typed = '';
    L.busy = false;
    L.resting = true;
    redraw();
    const b = $('#l-retry');
    if (b) b.focus();
    return;
  }
  L.busy = false;
  if (r.ok) {
    // The next page is already drawn (main.js). Forget the password here.
    if (!r.mustChange) typed = '';
    Object.assign(L, { password: '', show: false, error: null, notice: null });
    redraw();
    return;
  }
  typed = '';
  if (r.status === 423) lock(r.lockedSeconds || 15 * 60);
  else L.error = r.message;
  redraw();
  const el = $('#l-status');
  if (el) el.focus();
}

export const login = {
  title: () => 'Sign in',
  enter() {
    const n = takeNotice();
    if (n) L.notice = n;
    if (!L.email && session.lastEmail) L.email = session.lastEmail;
  },
  render: loginView,
  reset() { Object.assign(L, { email: '', password: '', show: false, bad: {}, error: null, resting: false, notice: null }); },
  onInput(e) {
    const { name, value } = e.target;
    if (name === 'email' || name === 'password') {
      L[name] = value;
      if (L.bad[name]) { delete L.bad[name]; redraw(); }
    }
  },
  onChange(e) { if (e.target.name === 'remember') L.remember = e.target.checked; },
  onAction(action, el) {
    if (action === 'show') { L.show = !L.show; redraw(); }
    if (action === 'retry-send') submitLogin();
    if (action === 'demo-fill' && DEMO) {
      const a = DEMO_ACCOUNTS[Number(el.dataset.i)];
      Object.assign(L, { email: a.email, password: a.password, bad: {}, error: null });
      redraw();
      const b = $('#l-submit');
      if (b) b.focus();
    }
  },
  onSubmit() { submitLogin(); },
};

/* ---------------------------------------------------------------- choose password */

function rules(forced) {
  const email = ((store.me && store.me.email) || '').toLowerCase();
  const n = P.next;
  const oldPw = forced && typed && !P.revealOld ? typed : P.old;
  const long = pwLength(n) >= PW_MIN;
  const list = [
    ['len', `At least ${PW_MIN} characters`, long],
    ...(forced ? [['temp', 'Not your temporary password', n && oldPw ? !sameAsTemp(n, oldPw) : null]] : []),
    ['email', 'Not your email', n ? !hasEmail(n, email) : null],
    ['easy', 'Not an easy guess', long ? !easyReason(n) : null],
    ['same', 'Both boxes match', P.again ? P.again === n : null],
  ];
  return list.map(([k, text, ok]) => {
    // Unfinished typing stays neutral; a red cross only for a real clash.
    const st = ok === true ? 'ok' : ok === false && (k !== 'len' || P.bad.next) && (k !== 'same' || P.again.length >= n.length) ? 'no' : '';
    return `<li class="${st}" data-rule="${k}"><span class="rule-dot" aria-hidden="true">${st === 'ok' ? ICON.check : st === 'no' ? ICON.close : ''}</span>${text}<span class="sr-only">${st === 'ok' ? ', done' : st === 'no' ? ', not yet' : ''}</span></li>`;
  }).join('');
}

function passwordView(forced) {
  const showOld = !forced || !typed || P.revealOld;
  const email = (store.me && store.me.email) || '';
  return `<section class="signin" aria-labelledby="pw-h">
    ${forced ? houseSeats() : ''}
    <div class="podium-card">
    <div class="signin-head">
      <h1 class="display" id="pw-h">${forced ? 'Choose your password' : 'Change your password'}</h1>
      <p class="lead">${forced ? 'Your temporary password worked. Now choose your own password that only you know.' : 'Choose a new password. You will be signed out on your other phones and computers.'}</p>
    </div>
    <form class="login-card" novalidate>
      <input class="sr-only" type="email" name="username" autocomplete="username" value="${esc(email)}" tabindex="-1" aria-hidden="true" readonly>
      ${showOld ? field('p-old', 'old', forced ? 'Temporary password' : 'Current password', pwInput('p-old', P.old, P.show, 'current-password'), { bad: P.bad, help: forced ? 'The one on the slip from your teacher.' : '' }) : ''}
      ${field('p-new', 'next', 'New password', pwInput('p-new', P.next, P.show, 'new-password'), { bad: P.bad, describe: 'p-rules', help: 'Tip: three or four words that only you would put together. Capitals and symbols are not needed.' })}
      ${field('p-again', 'again', 'Type it again', `<input type="${P.show ? 'text' : 'password'}" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="${PW_MAX}" value="${esc(P.again)}">`, { bad: P.bad })}
      <ul class="rules" id="p-rules" aria-label="Your new password must be">${rules(forced)}</ul>
      ${P.resting ? restingNotice('p-retry') : ''}
      ${P.error ? `<div class="notice bad" role="alert" id="p-status" tabindex="-1">${ICON.alert}<p>${esc(P.error)}</p></div>` : ''}
      <button class="btn primary lg wide" id="p-submit" type="submit"${P.busy ? ' disabled aria-busy="true"' : ''}>${P.busy ? '<span class="spinner" aria-hidden="true"></span>Saving…' : 'Save my password'}</button>
      ${forced
        ? `<p class="signin-alt">Not you? <button class="link-btn" type="button" id="p-signout" data-action="signout">Sign out</button></p>`
        : '<a class="btn ghost lg wide signin-cancel" href="#/">Cancel</a>'}
    </form>
    </div>
  </section>`;
}

async function submitPassword(forced) {
  if (P.busy) return;
  const showOld = !forced || !typed || P.revealOld;
  const old = showOld ? P.old : typed;
  const email = ((store.me && store.me.email) || '').toLowerCase();
  P.bad = {};
  P.error = null;
  P.resting = false;
  if (!old) P.bad.old = forced ? 'Type your temporary password.' : 'Type your current password.';
  const why = passwordProblem(P.next, { email, temp: forced ? old : '' });
  if (why) P.bad.next = why;
  if (!P.bad.next && P.again !== P.next) P.bad.again = 'The two passwords are not the same. Type it again.';
  if (Object.keys(P.bad).length) { redraw(); focusFirstProblem(); return; }
  P.busy = true;
  redraw();
  let j;
  try {
    j = await changePassword(old, P.next);
  } catch (err) {
    P.busy = false;
    if (err.auth) return; // main.js shows Sign in
    console.warn('Password change did not reach the database:', err);
    P.resting = true;
    redraw();
    const b = $('#p-retry');
    if (b) b.focus();
    return;
  }
  P.busy = false;
  if (j.ok) {
    typed = '';
    Object.assign(P, { old: '', next: '', again: '', show: false, bad: {}, error: null, revealOld: false });
    return; // main.js moves on
  }
  const msg = j.message || 'That password was not accepted. Please try another.';
  if (/\b(old|current)\b|wrong/i.test(msg)) {
    P.revealOld = true;
    P.old = '';
    P.bad.old = msg;
  } else {
    P.error = msg;
  }
  redraw();
  focusFirstProblem();
}

const isForced = () => store.mustChange;

export const password = {
  title: () => (isForced() ? 'Choose your password' : 'Change your password'),
  render: () => passwordView(isForced()),
  reset({ newMember } = {}) { if (!newMember) typed = ''; Object.assign(P, { old: '', next: '', again: '', show: false, bad: {}, busy: false, error: null, resting: false, revealOld: false }); },
  onInput(e) {
    const { name, value } = e.target;
    if (!['old', 'next', 'again'].includes(name)) return;
    P[name] = value;
    if (P.bad[name]) { delete P.bad[name]; redraw(); return; }
    const ul = $('#p-rules');
    if (ul) ul.innerHTML = rules(isForced());
  },
  onAction(action) {
    if (action === 'show') { P.show = !P.show; redraw(); }
    if (action === 'retry-send') submitPassword(isForced());
    if (action === 'signout') signOut();
  },
  onSubmit() { submitPassword(isForced()); },
};
