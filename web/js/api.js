/* Talks to the ORDS API (sql/09_rest_api.sql).
   Public data falls back to snapshot.json when the database does not answer.
   Every POST is a plain form post, so browsers send no CORS preflight. */

import { build } from './model.js';
import { readSession, saveSession } from './ui.js';

export const API = 'https://oracleapex.com/ords/stso-inventory/api/';
export const TEACHER_APP = 'https://oracleapex.com/ords/r/stso-inventory/stso-inventory/home';

/* ---------------------------------------------------------------- public data store */

export const store = { status: 'loading', m: null, source: null, at: null, refreshFailed: null, busy: false };
const listeners = new Set();
export const onStore = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => fn(store));

async function getJSON(url, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status} from ${url}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

const stamp = (raw) => new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(raw || '') ? raw : `${raw}Z`);

export async function loadPublic() {
  if (store.busy) return;
  store.busy = true;
  if (!store.m) store.status = 'loading';
  emit();
  try {
    const [summary, stock, instruments] = await Promise.all(
      ['summary', 'stock', 'instruments'].map((k) => getJSON(API + k, 12000).then((j) => j.items)));
    store.m = build({ summary: summary[0], stock, instruments });
    store.source = 'live';
    store.at = new Date();
    store.refreshFailed = null;
  } catch (err) {
    console.warn('The live database did not answer:', err);
    if (store.source === 'live') {
      store.refreshFailed = new Date();
    } else {
      try {
        const snap = await getJSON('snapshot.json', 8000);
        store.m = build(snap);
        store.source = 'snapshot';
        store.at = stamp(snap.summary.as_of);
      } catch (err2) {
        console.error('The saved copy could not be read either:', err2);
      }
    }
  }
  store.status = store.m ? 'ready' : 'error';
  store.busy = false;
  emit();
}

/* ---------------------------------------------------------------- form posts */

/** POST a form and return the JSON answer, or throw if the database did not answer. */
export async function postForm(path, fields, ms = 20000) {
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

/* ---------------------------------------------------------------- remembered details
   Kept only for this browser tab (sessionStorage), so a shared school
   computer forgets them when the tab is closed. */

const ME = 'stso-me';
export const rememberMe = (v) => saveSession(ME, { name: v.name, cls: v.cls, ic4: v.ic4 });
export const recallMe = () => readSession(ME) || { name: '', cls: '', ic4: '' };

/* ---------------------------------------------------------------- committee session */

const SESSION = 'stso-committee';
export const committee = {
  get session() {
    const s = readSession(SESSION);
    if (s && s.expires && Date.parse(s.expires) <= Date.now()) { saveSession(SESSION, null); return null; }
    return s;
  },
  async login(name, pin) {
    const j = await postForm('committee/login', { full_name: name, pin });
    if (j.ok) saveSession(SESSION, { token: j.token, name: j.name, post: j.post, expires: j.expires });
    return j;
  },
  async logout() {
    const s = readSession(SESSION);
    saveSession(SESSION, null);
    if (s) { try { await postForm('committee/logout', { token: s.token }, 8000); } catch { /* signed out here anyway */ } }
  },
  /** Returns { m, me } or throws; an ended session clears itself and throws 'signed-out'. */
  async data() {
    const s = readSession(SESSION);
    if (!s) throw new Error('signed-out');
    const j = await postForm('committee/data', { token: s.token }, 20000);
    if (!j.ok) { saveSession(SESSION, null); throw new Error('signed-out'); }
    return { m: build({ summary: j.summary[0], stock: j.stock, instruments: j.instruments, loans: j.loans }), me: j.me[0] };
  },
};
