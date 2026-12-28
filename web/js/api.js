/* Talks to the ORDS API (docs/LOGIN_API.md, sql/13_student_login.sql).
   Every call is a plain form POST, so browsers send no CORS preflight.
   Every route except auth/login needs the session token. A 401 from any
   call signs the student out here; a 403 with must_change sends them to
   "Choose your password". */

import { build } from './model.js';
import { DEMO } from './demo-flag.js';

export const API = 'https://oracleapex.com/ords/stso-inventory/api/';
export const TEACHER_APP = 'https://oracleapex.com/ords/r/stso-inventory/stso-inventory/home';

/** POST a form and return the JSON answer, or throw if the database did not answer. */
export async function postForm(path, fields, ms = 20000) {
  if (DEMO) { // ?demo on a test copy: answered by the made-up data in demo.js
    const { demoPost } = await import('./demo.js');
    const { status, body } = await demoPost(path, fields);
    return { ...body, httpStatus: status };
  }
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(API + path, { method: 'POST', body: new URLSearchParams(fields), signal: ctl.signal, cache: 'no-store' });
    const json = (r.headers.get('content-type') || '').includes('application/json');
    if (!json) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    if (!r.ok && j.ok) throw new Error(`HTTP ${r.status}`);
    return { ...j, httpStatus: r.status };
  } finally {
    clearTimeout(t);
  }
}

/* The API sends one-row objects; older handlers sent them as a one-row list. */
const one = (x) => (Array.isArray(x) ? x[0] : x) || null;
const yes = (v) => v === true || v === 1 || v === 'true' || v === 'Y';
function cleanMe(me) {
  const m = one(me);
  return m ? { ...m, committee: yes(m.committee) } : null;
}

/* ---------------------------------------------------------------- session
   { token, expires, until, remember, me, last, others } in localStorage "stso-session" when
   "Keep me signed in" is ticked, otherwise in sessionStorage, so a shared
   computer forgets it when the tab closes. Kept in memory too, in case
   the browser blocks storage. `until` is measured on this device's own
   clock (30 days or 12 hours from sign-in), because many phones have the
   wrong time; the server's 401 is what really ends a session. `last` is the
   sign-in before this one, and `others` how many wrong passwords were typed
   for this login since then that were not typed on this page. idle.js signs
   out a browser that nobody uses. */

const LIFE = { true: 30 * 864e5, false: 12 * 36e5 };

const KEY = DEMO ? 'stso-demo-session' : 'stso-session'; // a demo token never meets the real API
let memory = null;
let lastMember = null; // whose page state is on screen; kept after a 401 so they can carry on

function stores() {
  const out = [];
  try { out.push(localStorage); } catch { /* blocked */ }
  try { out.push(sessionStorage); } catch { /* blocked */ }
  return out;
}

function readStored() {
  for (const s of stores()) {
    try { const v = JSON.parse(s.getItem(KEY)); if (v && v.token) return v; } catch { /* bad JSON or blocked */ }
  }
  return null;
}

function writeStored(v) {
  for (const s of stores()) { try { s.removeItem(KEY); } catch { /* blocked */ } }
  if (!v) return;
  try { (v.remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(v)); } catch { /* memory only */ }
}

export const session = {
  /** The current session, or null. An expired one clears itself. */
  get current() {
    if (!memory) memory = readStored();
    if (memory && memory.until && memory.until <= Date.now()) {
      session.lastEmail = (memory.me && memory.me.email) || null;
      memory = null;
      writeStored(null);
      notice = 'Please sign in again.';
    }
    return memory;
  },
  lastEmail: null, // prefills Sign in after "Please sign in again."
  save(v) { memory = v; writeStored(v); },
  clear() { memory = null; writeStored(null); },
};

/* ---------------------------------------------------------------- data store */

export const store = {
  status: 'idle', // idle | loading | ready | error
  m: null, // model.js build() of summary, stock, instruments (+ loans for committee)
  me: null, // { member_id, name, class_name, email, committee, post, browsers, emails }
  requests: [], // this member's loan items, newest first
  at: null, // when the data last loaded
  refreshFailed: null,
  busy: false,
  mustChange: false,
};

const listeners = new Set();
export const onStore = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => fn(store));

/* main.js redraws the whole page (header, gate) when the sign-in state changes. */
let authChanged = () => {};
export const onAuthChange = (fn) => { authChanged = fn; };

/* A one-off message for the sign-in screen, e.g. "Please sign in again." */
let notice = null;
export const takeNotice = () => { const n = notice; notice = null; return n; };

function forgetData() {
  Object.assign(store, { status: 'idle', m: null, me: null, requests: [], at: null, refreshFailed: null, mustChange: false });
}

/** Signs out on this device only (expired token, 401). The address is kept. */
function expire(msg) {
  const s = memory || readStored();
  session.lastEmail = (s && s.me && s.me.email) || session.lastEmail;
  session.clear();
  forgetData();
  notice = msg;
  authChanged({ reason: 'expired' });
}

class AuthError extends Error {
  constructor(msg) { super(msg); this.auth = true; }
}

/** POST with the session token. Throws AuthError after a 401 or a 403 must_change. */
export async function call(path, fields = {}, ms = 20000) {
  const s = session.current;
  if (!s) { expire('Please sign in again.'); throw new AuthError('signed-out'); }
  const j = await postForm(path, { token: s.token, ...fields }, ms);
  const now = session.current;
  if (!now) throw new AuthError('signed-out'); // signed out while waiting
  if (now.token !== s.token) throw new AuthError('session changed'); // new password while waiting: ignore this answer
  if (j.httpStatus === 401) { expire(j.message || 'Please sign in again.'); throw new AuthError('signed-out'); }
  if (j.httpStatus === 403 && yes(j.must_change)) {
    store.mustChange = true;
    authChanged({ reason: 'must-change' });
    throw new AuthError('must-change');
  }
  return j;
}

let old = false; // what is on its way was asked for before something changed

/** POST me/data and map it into the store the pages read. changed: this student just changed something,
    so an answer that is still on its way is asked for once more. */
export async function loadData(changed = false) {
  if (store.busy) { old ||= changed; return; }
  if (!session.current) return;
  store.busy = true;
  old = false;
  if (!store.m) store.status = 'loading';
  emit();
  try {
    const j = await call('me/data');
    if (old) { store.busy = false; return loadData(); } // it says how things were before the change
    if (!j.ok) throw new Error(j.message || `HTTP ${j.httpStatus}`);
    store.me = cleanMe(j.me) || store.me;
    store.m = build({ ...j, summary: one(j.summary), stock: j.stock || [], instruments: j.instruments || [], loans: store.me && store.me.committee ? j.loans || [] : [] });
    store.requests = j.requests || [];
    store.at = new Date();
    store.refreshFailed = null;
    store.mustChange = false;
    const s = session.current;
    if (s && store.me) session.save({ ...s, me: store.me });
  } catch (err) {
    store.busy = false;
    if (err.message === 'session changed') return loadData();
    if (err.auth) return;
    console.warn('The database did not answer:', err);
    if (store.m) store.refreshFailed = new Date();
  }
  store.status = store.m ? 'ready' : 'error';
  store.busy = false;
  if (old) return loadData();
  emit();
}

/* ---------------------------------------------------------------- sign in, out, change password */

const LOGIN_FAIL = {
  401: 'Email or password is wrong.',
  410: 'Your temporary password has expired. Ask an orchestra teacher for a new one.',
};

let slips = { email: '', n: 0, wait: false }; // wrong passwords typed on this page

/** Returns { ok } or { ok: false, status, message, lockedSeconds }. Throws if the database did not answer. */
export async function signIn(email, password, remember) {
  const j = await postForm('auth/login', { email, password, remember: remember ? '1' : '0' });
  if (slips.email !== email) slips = { email, n: 0, wait: false };
  if (!j.ok || !j.token) {
    const wait = j.httpStatus === 423;
    if (j.httpStatus === 401 || (wait && !slips.wait)) slips.n += 1; // a try during the wait is not checked
    slips.wait = wait;
    return { ok: false, status: j.httpStatus, message: j.message || LOGIN_FAIL[j.httpStatus] || 'Sign-in did not work. Please try again.', lockedSeconds: Number(j.locked_seconds) || 0 };
  }
  const me = cleanMe(j.me);
  const newMember = !me || me.member_id !== lastMember;
  lastMember = me && me.member_id;
  session.save({ token: j.token, expires: j.expires || null, until: Date.now() + LIFE[!!remember], remember: !!remember, me,
    last: j.last_login || null, others: Math.max(0, (Number(j.wrong_tries) || 0) - slips.n) });
  slips = { email: '', n: 0, wait: false };
  forgetData();
  store.me = me;
  store.mustChange = yes(j.must_change);
  authChanged({ reason: 'signed-in', newMember });
  if (!store.mustChange) loadData();
  return { ok: true, mustChange: store.mustChange };
}

/** Returns the answer of auth/change-password. Throws AuthError after a 401, or if the database did not answer. */
export async function changePassword(oldPw, newPw) {
  const s = session.current;
  const j = await call('auth/change-password', { old: oldPw, new: newPw });
  if (j.ok && j.token) {
    const me = cleanMe(j.me) || s.me;
    session.save({ token: j.token, expires: j.expires || null, until: s.until, remember: s.remember, me, last: s.last || null, others: 0 });
    store.me = me;
    store.mustChange = false;
    authChanged({ reason: 'password-changed' });
    loadData();
  }
  return j;
}

function leave(words) {
  session.clear();
  forgetData();
  notice = words;
  lastMember = null;
  session.lastEmail = null;
  authChanged({ reason: 'signed-out' });
}

/** Signs out here at once, then ends the session on the server. */
export async function signOut(words = 'You are signed out.') {
  const s = session.current;
  leave(words);
  if (s) { try { await postForm('auth/logout', { token: s.token }, 8000); } catch { /* signed out here anyway */ } }
}

/** Ends every session of this member, for example on a lost phone. Throws when the database did not answer: then nothing changed. */
export async function signOutEverywhere() {
  const j = await call('auth/logout', { everywhere: '1' }, 12000);
  if (!j.ok) throw new Error(j.message || `HTTP ${j.httpStatus}`);
  leave('You are signed out on every device.');
}

/** "It was me": the first page stops asking about the wrong passwords. */
export function forgetOthers() {
  const s = session.current;
  if (s) session.save({ ...s, others: 0 });
}

/** At start-up: picks up a saved session. Returns true when someone is signed in. */
export function resume() {
  const s = session.current;
  if (!s) return false;
  store.me = s.me || null;
  lastMember = s.me && s.me.member_id;
  return true;
}

/* Another tab signed out or changed the password: follow it. */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY && e.key !== null) return;
    const had = memory;
    memory = readStored();
    if (had && !memory) { forgetData(); lastMember = null; authChanged({ reason: 'signed-out' }); }
    else if (memory && (!had || had.token !== memory.token)) {
      const newMember = !memory.me || memory.me.member_id !== lastMember;
      lastMember = memory.me && memory.me.member_id;
      store.me = memory.me;
      store.mustChange = false;
      authChanged({ reason: 'signed-in', newMember });
      loadData();
    }
  });
}
