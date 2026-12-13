/* Committee: read-only records for STSO committee members (R8).
   Sign in with full name and a 6-digit PIN that a teacher sets
   (stso_portal.set_committee_pin). The session lasts 8 hours and is kept
   only in this browser tab. Nothing here can change the data. */

import { esc, ICON, money, num, plural, downloadCSV, $, sectionIcon } from '../ui.js';
import { fmtDate } from '../rules.js';
import { committee } from '../api.js';
import { redraw } from '../redraw.js';

const TABS = [['overview', 'Overview'], ['requests', 'Requests'], ['onloan', 'On loan'], ['register', 'Loan register'], ['instruments', 'Instruments']];
const C = { tab: 'overview', m: null, me: null, status: 'idle', error: null, q: '', filter: 'all', login: { name: '', pin: '', bad: {}, busy: false, error: null } };

const STATE_LABEL = { Pending: 'Waiting', Approved: 'To collect', Out: 'Out', Overdue: 'Overdue', Returned: 'Returned', Rejected: 'Rejected', Closed: 'Closed' };
const TONE = { Pending: 'wait', Waiting: 'wait', Approved: 'go', 'To collect': 'go', Out: 'have', 'On loan': 'have', Overdue: 'late', Returned: 'done', Rejected: 'no', Closed: 'done', Available: 'free', Damaged: 'fix', 'Written off': 'no' };
const pill = (label) => `<span class="pill tone-${TONE[label] || 'done'}">${esc(STATE_LABEL[label] || label)}</span>`;
const d = (iso) => (iso ? `<span class="nowrap">${fmtDate(iso)}</span>` : '<span class="quiet">–</span>');

/* ---------------------------------------------------------------- data */

async function load() {
  C.status = C.m ? 'refreshing' : 'loading';
  C.error = null;
  redraw();
  try {
    const { m, me } = await committee.data();
    C.m = m;
    C.me = me;
    C.status = 'ready';
  } catch (err) {
    if (err.message === 'signed-out') {
      Object.assign(C, { m: null, me: null, status: 'idle' });
      C.login.error = 'Your sign-in has ended. Please sign in again.';
    } else {
      console.warn('Committee data did not load:', err);
      C.status = C.m ? 'ready' : 'error';
      C.error = "The school database isn't answering right now.";
    }
  }
  redraw();
}

async function signIn() {
  const L = C.login;
  L.bad = {};
  if (!L.name.trim()) L.bad.name = 'Type your full name.';
  if (!/^\d{6}$/.test(L.pin)) L.bad.pin = 'Your PIN is 6 numbers.';
  if (Object.keys(L.bad).length) { redraw(); const el = $('#view [aria-invalid="true"]'); if (el) el.focus(); return; }
  L.busy = true;
  L.error = null;
  redraw();
  try {
    const j = await committee.login(L.name.trim(), L.pin);
    if (j.ok) { L.pin = ''; L.busy = false; load(); return; }
    L.error = j.message || 'That name and PIN do not match.';
  } catch (err) {
    console.warn('Sign-in failed:', err);
    L.error = "The school database isn't answering right now. Please try again later.";
  }
  L.busy = false;
  L.pin = '';
  redraw();
  const el = $('#login-error');
  if (el) el.focus();
}

/* ---------------------------------------------------------------- sign-in */

function loginView() {
  const L = C.login;
  const f = (id, name, label, input) => {
    const err = L.bad[name];
    return `<div class="field${err ? ' bad' : ''}"><label for="${id}">${label}</label>
      ${input.replace('<input', `<input id="${id}" name="${name}"${err ? ` aria-invalid="true" aria-describedby="${id}-err"` : ''}`)}
      ${err ? `<p class="field-err" id="${id}-err">${ICON.alert}${esc(err)}</p>` : ''}</div>`;
  };
  return `<section class="login" aria-labelledby="login-h">
    <div class="login-mark" aria-hidden="true">${ICON.key}</div>
    <p class="eyebrow">Committee only</p>
    <h1 class="display" id="login-h">Committee sign-in</h1>
    <p class="lead">See who has which instrument, every request and the full loan record.</p>
    <form class="login-card" novalidate>
      ${f('c-name', 'name', 'Full name', `<input autocomplete="username" maxlength="80" placeholder="As on your member form" value="${esc(L.name)}">`)}
      ${f('c-pin', 'pin', '6-digit PIN', '<input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="current-password" class="digits pin">')}
      ${L.error ? `<div class="notice bad" role="alert" id="login-error" tabindex="-1">${ICON.alert}<p>${esc(L.error)}</p></div>` : ''}
      <button class="btn primary lg wide" type="submit"${L.busy ? ' disabled aria-busy="true"' : ''}>${L.busy ? '<span class="spinner" aria-hidden="true"></span>Signing in…' : `Sign in ${ICON.arrow}`}</button>
      <p class="privacy">${ICON.lock}No PIN yet, or forgot it? Ask a teacher to set one for you. Signing in lasts 8 hours on this tab only.</p>
    </form>
  </section>`;
}

/* ---------------------------------------------------------------- tabs */

function stat(label, value, note, tone, tab) {
  return `<button type="button" class="stat tone-${tone}" data-action="tab" data-tab="${tab}"><span class="stat-label">${label}</span><span class="stat-value">${value}</span><span class="stat-note">${note}</span></button>`;
}

function overview(m) {
  const rows = (list, fmt) => (list.length ? `<ul class="attn-list">${list.map(fmt).join('')}</ul>` : '<p class="quiet">Nothing here.</p>');
  return `<div class="stats">
      ${stat('Free to borrow', `${m.c.free}<small> / ${m.c.active}</small>`, 'In the store now', 'free', 'instruments')}
      ${stat('Out on loan', m.out.length, m.toCollect.length ? `+ ${m.toCollect.length} approved, not yet collected` : 'All collected', 'have', 'onloan')}
      ${stat('Waiting for a teacher', m.waiting.length, m.waiting.length ? 'Needs a decision' : 'All decided', 'wait', 'requests')}
      ${stat('Overdue', m.c.overdue, m.c.overdue ? 'Past the return date' : 'All on time', m.c.overdue ? 'late' : 'done', 'onloan')}
    </div>
    <div class="money-row">
      <div class="money"><span>Value of instruments</span><b>${money(m.c.value)}</b></div>
      <div class="money"><span>Rental fees collected</span><b>${money(m.summary.fees_collected_rm)}</b></div>
      <div class="money"><span>Members</span><b>${num(m.summary.members)}</b></div>
    </div>
    <div class="attn">
      <section class="panel"><h2 class="panel-title tone-late">${ICON.alert}Overdue</h2>
        ${rows(m.overdue, (i) => `<li><div><b>${esc(i.holder)}</b> <span class="quiet">${esc(i.holderClass)}</span><br>${esc(i.code)} · due ${fmtDate(i.due)}</div>${pill('Overdue')}<span class="days late">${plural(i.daysOver, 'day')}</span></li>`)}</section>
      <section class="panel"><h2 class="panel-title tone-wait">${ICON.clock}Due in the next 60 days</h2>
        ${rows(m.dueSoon, (i) => `<li><div><b>${esc(i.holder)}</b> <span class="quiet">${esc(i.holderClass)}</span><br>${esc(i.code)} · due ${fmtDate(i.due)}</div><span class="days">in ${plural(i.daysLeft, 'day')}</span></li>`)}</section>
      <section class="panel"><h2 class="panel-title tone-go">${ICON.ticket}Waiting for a teacher</h2>
        ${rows(m.waiting, (r) => `<li><div><b>${esc(r.member)}</b> <span class="quiet">${esc(r.cls)}</span><br>${esc(r.items.map((l) => l.code).join(', '))} · asked ${fmtDate(r.request)}</div></li>`)}</section>
      <section class="panel"><h2 class="panel-title tone-fix">${ICON.alert}Damaged</h2>
        ${rows(m.damaged, (i) => `<li><div><b>${esc(i.code)}</b> <span class="quiet">${esc(i.brand)}</span><br>${esc(i.remark || 'No note')}</div></li>`)}</section>
    </div>`;
}

const match = (q, ...vals) => !q || vals.join(' ').toLowerCase().includes(q.toLowerCase());

function tools(id, placeholder, filters, csvName) {
  return `<div class="tools no-print">
    <label class="search">${ICON.search}<span class="sr-only">Search</span><input id="${id}" type="search" placeholder="${placeholder}" value="${esc(C.q)}" autocomplete="off" data-role="q"></label>
    ${filters ? `<div class="chips" role="group" aria-label="Filter">${filters.map(([v, l]) => `<button type="button" class="chip" data-action="filter" data-filter="${v}" aria-pressed="${C.filter === v}">${l}</button>`).join('')}</div>` : ''}
    <div class="tool-btns">
      <button class="btn small" type="button" data-action="csv" data-csv="${csvName}">${ICON.download}CSV</button>
      <button class="btn small" type="button" data-action="print">${ICON.print}Print</button>
    </div>
  </div>`;
}

function table(head, rows, empty) {
  if (!rows.length) return `<p class="empty">${empty}</p>`;
  return `<div class="table-wrap"><table class="data"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((c, k) => `<td data-label="${head[k]}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function requestsRows(m) {
  return m.reqs.filter((r) => (C.filter === 'all' || r.kind === C.filter || (C.filter === 'Approved' && ['Approved', 'Out', 'Overdue'].includes(r.kind)))
    && match(C.q, r.member, r.cls, r.id, ...r.items.map((l) => l.code)));
}
function requests(m) {
  const list = requestsRows(m);
  return tools('q-req', 'Search name, class or instrument', [['all', 'All'], ['Waiting', 'Waiting'], ['Approved', 'Approved'], ['Rejected', 'Rejected'], ['Returned', 'Returned']], 'requests')
    + table(['Request', 'Member', 'Instruments', 'Asked', 'Return by', 'Status', 'Decided by'], list.map((r) => [
      `<b>${esc(r.id)}</b>`, `<b>${esc(r.member)}</b><br><span class="quiet">${esc(r.cls)}</span>`, esc(r.items.map((l) => l.code).join(', ')),
      d(r.request), d(r.due), pill(r.kind === 'Waiting' ? 'Pending' : r.kind), r.decidedBy ? `${esc(r.decidedBy)}<br><span class="quiet">${d(r.decided)}</span>` : '<span class="quiet">–</span>',
    ]), 'No requests match.');
}

function onloanRows(m) {
  return [...m.out, ...m.toCollect].filter((l) => match(C.q, l.member, l.cls, l.code, l.section))
    .sort((a, b) => (b.daysOver || 0) - (a.daysOver || 0) || a.due.localeCompare(b.due));
}
function onloan(m) {
  return tools('q-out', 'Search name, class or instrument', null, 'on-loan')
    + table(['Instrument', 'Member', 'Collected', 'Return by', 'Status'], onloanRows(m).map((l) => [
      `<b>${esc(l.code)}</b><br><span class="quiet">${esc(l.brand)}</span>`, `<b>${esc(l.member)}</b><br><span class="quiet">${esc(l.cls)}</span>`,
      l.borrow ? `${d(l.borrow)}<br><span class="quiet">signed ${esc(l.bSign)}</span>` : '<span class="quiet">Not yet</span>', d(l.due),
      `${pill(l.state)}${l.daysOver ? ` <span class="days late">${plural(l.daysOver, 'day')} late</span>` : ''}`,
    ]), 'Nothing is out on loan.');
}

function registerRows(m) {
  return m.loans.filter((l) => (C.filter === 'all' || l.state === C.filter) && match(C.q, l.id, l.member, l.cls, l.code, l.section, l.brand, l.remark, l.bSign, l.rSign));
}
function register(m) {
  return tools('q-reg', 'Search anything in the register', [['all', 'All'], ['Pending', 'Waiting'], ['Approved', 'To collect'], ['Out', 'Out'], ['Overdue', 'Overdue'], ['Returned', 'Returned'], ['Rejected', 'Rejected']], 'loan-register')
    + table(['Loan', 'Member', 'Instrument', 'Asked', 'Handed over', 'Return by', 'Returned', 'Status', 'Remark'], registerRows(m).map((l) => [
      esc(l.id), `<b>${esc(l.member)}</b><br><span class="quiet">${esc(l.cls)}</span>`, `<b>${esc(l.code)}</b><br><span class="quiet">${esc(l.brand)}</span>`,
      d(l.request), l.borrow ? `${d(l.borrow)}<br><span class="quiet">${esc(l.bSign)}</span>` : '<span class="quiet">–</span>', d(l.due),
      l.ret ? `${d(l.ret)}<br><span class="quiet">${esc(l.rSign)}</span>` : '<span class="quiet">–</span>', pill(l.state), esc(l.remark),
    ]), 'No loans match.');
}

function instrumentRows(m) {
  return m.instruments.filter((i) => (C.filter === 'all' || i.state === C.filter) && match(C.q, i.code, i.section, i.brand, i.condition, i.remark, i.holder, i.holderClass));
}
function instruments(m) {
  return tools('q-inst', 'Search code, brand, holder or remark', [['all', 'All'], ['Available', 'Free'], ['On loan', 'On loan'], ['Overdue', 'Overdue'], ['Damaged', 'Damaged'], ['Written off', 'Written off']], 'instruments')
    + table(['Instrument', 'Brand', 'Condition', 'Value', 'Status', 'Held by', 'Return by', 'Remark'], instrumentRows(m).map((i) => [
      `<span class="cell-icon">${sectionIcon(i.section)}</span><b>${esc(i.code)}</b>`, esc(i.brand), esc(i.condition), money(i.price), pill(i.state),
      i.holder ? `<b>${esc(i.holder)}</b><br><span class="quiet">${esc(i.holderClass)}</span>` : '<span class="quiet">–</span>', d(i.due), esc(i.remark),
    ]), 'No instruments match.');
}

const VIEWS = { overview, requests, onloan, register, instruments };

function csv(kind) {
  const m = C.m;
  const stamp = m.today;
  if (kind === 'requests') {
    downloadCSV(`stso-requests-${stamp}.csv`, ['Request', 'Member', 'Class', 'Instruments', 'Asked', 'Return by', 'Status', 'Decided by', 'Decided on'],
      requestsRows(m).map((r) => [r.id, r.member, r.cls, r.items.map((l) => l.code).join(' + '), r.request, r.due, r.kind, r.decidedBy, r.decided]));
  } else if (kind === 'on-loan') {
    downloadCSV(`stso-on-loan-${stamp}.csv`, ['Instrument', 'Brand', 'Member', 'Class', 'Handed over', 'Signed', 'Return by', 'Status', 'Days late'],
      onloanRows(m).map((l) => [l.code, l.brand, l.member, l.cls, l.borrow, l.bSign, l.due, STATE_LABEL[l.state], l.daysOver || '']));
  } else if (kind === 'loan-register') {
    downloadCSV(`stso-loan-register-${stamp}.csv`, ['Loan', 'Member', 'Class', 'Instrument', 'Section', 'Brand', 'Status', 'Item state', 'Asked', 'Decided by', 'Decided on', 'Handed over', 'Hand-over signed', 'Return by', 'Returned', 'Return signed', 'Remark'],
      registerRows(m).map((l) => [l.id, l.member, l.cls, l.code, l.section, l.brand, l.status, l.state, l.request, l.decidedBy, l.decided, l.borrow, l.bSign, l.due, l.ret, l.rSign, l.remark]));
  } else {
    downloadCSV(`stso-instruments-${stamp}.csv`, ['Instrument', 'Section', 'Brand', 'Condition', 'Value (RM)', 'Status', 'Held by', 'Class', 'Return by', 'Remark'],
      instrumentRows(m).map((i) => [i.code, i.section, i.brand, i.condition, i.price, i.state, i.holder, i.holderClass, i.due, i.remark]));
  }
}

/* ---------------------------------------------------------------- page */

function dashboard() {
  const m = C.m;
  const s = committee.session;
  return `<div class="committee">
    <header class="dash-head">
      <div>
        <p class="eyebrow">Committee records · read only</p>
        <h1 class="display">Hello, ${esc((C.me && C.me.name) || (s && s.name) || '')}</h1>
        <p class="quiet">${esc((C.me && C.me.post) || (s && s.post) || '')}${m ? ` · updated ${fmtDate(m.today)}` : ''}</p>
      </div>
      <div class="dash-actions no-print">
        <button class="btn" type="button" data-action="refresh"${C.status === 'refreshing' || C.status === 'loading' ? ' disabled aria-busy="true"' : ''}>${ICON.refresh}Refresh</button>
        <button class="btn ghost" type="button" data-action="signout">${ICON.logout}Sign out</button>
      </div>
    </header>
    ${C.error ? `<div class="notice bad" role="alert">${ICON.alert}<p>${esc(C.error)}</p><button class="btn small" type="button" data-action="refresh">Try again</button></div>` : ''}
    <nav class="tabs no-print" aria-label="Committee records">${TABS.map(([k, l]) => `<button type="button" class="tab-btn" data-action="tab" data-tab="${k}" aria-pressed="${C.tab === k}">${l}</button>`).join('')}</nav>
    <div class="print-area">
      <div class="print-head"><img src="assets/stso-crest-mono.png" width="22" height="40" alt=""><div><b>Sam Tet Symphony Orchestra</b><br>${esc(TABS.find((t) => t[0] === C.tab)[1])}${m ? ` · ${fmtDate(m.today)}` : ''}</div></div>
      ${m ? VIEWS[C.tab](m) : '<div class="skeleton-row" aria-hidden="true"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div><p class="sr-only" role="status">Loading…</p>'}
    </div>
  </div>`;
}

export default {
  title: () => (committee.session ? 'Committee records' : 'Committee sign-in'),
  enter() {
    if (committee.session && C.status !== 'loading') load();
  },
  render() {
    return committee.session ? dashboard() : loginView();
  },
  onInput(e) {
    const t = e.target;
    if (t.dataset.role === 'q') { C.q = t.value; redraw(); return; }
    if (t.name === 'name') C.login.name = t.value;
    if (t.name === 'pin') { C.login.pin = t.value.replace(/\D/g, '').slice(0, 6); if (t.value !== C.login.pin) t.value = C.login.pin; }
    if (C.login.bad[t.name]) { delete C.login.bad[t.name]; }
  },
  onAction(action, el) {
    if (action === 'tab') { C.tab = el.dataset.tab; C.q = ''; C.filter = 'all'; redraw(); const b = $(`#view .tab-btn[data-tab="${C.tab}"]`); if (b) b.focus(); window.scrollTo({ top: 0 }); }
    if (action === 'filter') { C.filter = el.dataset.filter; redraw(); const b = $(`#view [data-filter="${C.filter}"]`); if (b) b.focus(); }
    if (action === 'refresh') load();
    if (action === 'csv') csv(el.dataset.csv);
    if (action === 'print') window.print();
    if (action === 'signout') {
      committee.logout();
      Object.assign(C, { m: null, me: null, status: 'idle', tab: 'overview', error: null });
      C.login = { name: '', pin: '', bad: {}, busy: false, error: null };
      redraw();
    }
  },
  onSubmit() { if (!C.login.busy) signIn(); },
};
