/* Committee: read-only records for STSO committee members (R8).
   Shown only when me.committee is true (a committee post on the member).
   The holders and the loan register come with POST me/data for committee
   members (docs/LOGIN_API.md). Of an instrument that another club has, only
   the club's name is known here. Nothing here can change the data. */

import { esc, ICON, money, num, plural, downloadCSV, toast, $ } from '../ui.js';
import { fmtDate } from '../rules.js';
import { store, loadData } from '../api.js';
import { dataNotice, skeleton } from '../pieces.js';
import { redraw } from '../redraw.js';
import { perMonth, columns, bars } from '../chart.js';
import { labels, labelInput, labelAction } from '../labels.js';
import { askToPrint, NO_PRINTER } from '../slip.js';

const TABS = [['overview', 'Overview'], ['requests', 'Requests'], ['onloan', 'On loan'], ['register', 'Loan register'], ['instruments', 'Instruments'], ['labels', 'Case labels']];
const C = { tab: 'overview', q: '', filter: 'all', from: '' };

const STATE_LABEL = { Pending: 'Waiting', Approved: 'To collect', Out: 'Out', Overdue: 'Overdue', Returned: 'Returned', Rejected: 'Rejected', Closed: 'Not collected' };
const TONE = { Pending: 'wait', Waiting: 'wait', Approved: 'go', 'To collect': 'go', Out: 'have', 'On loan': 'have', Overdue: 'late', Returned: 'done', Rejected: 'no', Closed: 'no', 'Not collected': 'no', Available: 'free', 'At school': 'done', Damaged: 'fix', 'Written off': 'no' };
const pill = (label) => `<span class="pill tone-${TONE[label] || 'done'}">${esc(STATE_LABEL[label] || label)}</span>`;
const d = (iso) => (iso ? `<span class="nowrap">${fmtDate(iso)}</span>` : '<span class="quiet">–</span>');
/** Available means free to borrow. What is in the store but not lent to students is At school. */
const shown = (i) => (i.state === 'Available' && i.stays ? 'At school' : i.state);
/** What another club has, in the shape of a student's loan. */
const clubLoan = (i) => ({ member: i.club, cls: 'Another club', code: i.code, section: i.section, brand: i.brand, borrow: i.borrow, bSign: '', due: i.due, state: i.state === 'Overdue' ? 'Overdue' : 'Out', daysOver: i.daysOver });

/* ---------------------------------------------------------------- tabs */

/** Late loans grouped by class, so someone can walk to one classroom and ask for all of them. */
export function lateByClass(overdue) {
  const by = new Map();
  overdue.forEach((i) => { const k = i.holderClass || 'No class'; by.set(k, [...(by.get(k) || []), i]); });
  return [...by].map(([cls, items]) => ({ cls, items: items.sort((a, b) => b.daysOver - a.daysOver) }))
    .sort((a, b) => b.items.length - a.items.length || a.cls.localeCompare(b.cls));
}

const jump = (tab, filter, big, text, tone) => `<button type="button" class="now-item${tone ? ` tone-${tone}` : ''}" data-action="tab" data-tab="${tab}"${filter ? ` data-filter-to="${filter}"` : ''}><b>${big}</b><span>${text}</span></button>`;

function overview(m) {
  const asked = perMonth(m.reqs.map((r) => r.request), m.today, -11, 12);
  const back = perMonth([...m.out, ...m.withClubs].map((l) => l.due), m.today, 0, 12);
  const used = m.sections.map((s) => ({ name: s.name, of: s.total, n: s.items.filter((i) => ['On loan', 'Overdue'].includes(i.state)).length, href: `#/instruments/${encodeURIComponent(s.name)}` }))
    .filter((r) => r.n).sort((x, y) => y.n / y.of - x.n / x.of || y.n - x.n);
  const late = lateByClass(m.overdue);
  const idle = m.sections.length - used.length;
  const month = m.today.slice(0, 7);
  return `<div class="dash">
    <div class="right-now" role="group" aria-label="Right now">
      ${jump('onloan', '', m.c.overdue, m.c.overdue === 1 ? 'is overdue' : 'are overdue', m.c.overdue ? 'late' : '')}
      ${jump('requests', 'Waiting', m.waiting.length, 'waiting for a teacher', m.waiting.length ? 'wait' : '')}
      ${jump('onloan', '', m.toCollect.length, 'waiting to be collected', '')}
      ${jump('onloan', '', m.out.length, 'out with members', '')}
      ${m.withClubs.length ? jump('onloan', '', m.withClubs.length, 'with other clubs', '') : ''}
      ${jump('instruments', 'Available', m.c.free, `free of ${m.c.active}`, '')}
    </div>

    <section class="dash-late" aria-labelledby="d-late">
      <h2 class="section-title" id="d-late">Overdue, by class</h2>
      ${late.length ? late.map((g) => `<div class="late-class"><h3>${esc(g.cls)}</h3><ul>${g.items.map((i) => `<li><span><b>${esc(i.holder)}</b> ${esc(i.code)}</span><span class="days late">${plural(i.daysOver, 'day')} late</span></li>`).join('')}</ul></div>`).join('')
    : '<p class="quiet">Nothing is overdue. Every loan is within its return date.</p>'}
    </section>

    <section class="dash-used" aria-labelledby="d-used">
      <h2 class="section-title" id="d-used">How much of each section is out</h2>
      ${used.length ? bars(used, { label: 'Instruments out on loan in each section' }) : '<p class="quiet">Everything is in the store.</p>'}
      ${idle && used.length ? `<p class="quiet">Nothing is out from the other ${plural(idle, 'section')}.</p>` : ''}
    </section>

    <section class="dash-chart" aria-labelledby="d-asked">
      <h2 class="section-title" id="d-asked">Requests in the last 12 months</h2>
      ${columns(asked, { label: 'Requests sent each month', unit: 'request', mark: month })}
    </section>
    <section class="dash-chart" aria-labelledby="d-back">
      <h2 class="section-title" id="d-back">Due back in the next 12 months</h2>
      ${columns(back, { label: 'Instruments due back each month', unit: 'instrument', mark: month })}
    </section>

    ${m.damaged.length ? `<section class="dash-fix" aria-labelledby="d-fix"><h2 class="section-title" id="d-fix">In repair</h2>
      <ul class="plain">${m.damaged.map((i) => `<li><a href="#/i/${encodeURIComponent(i.code)}"><b>${esc(i.code)}</b></a> ${esc(i.remark || 'No note')}</li>`).join('')}</ul></section>` : ''}
    <section class="dash-money" aria-labelledby="d-money"><h2 class="section-title" id="d-money">The store on paper</h2>
      <dl class="sums"><div><dt>Value of the instruments</dt><dd>${money(m.c.value)}</dd></div><div><dt>Rental fees collected</dt><dd>${money(m.summary.fees_collected_rm)}</dd></div><div><dt>Members</dt><dd>${num(m.summary.members)}</dd></div></dl></section>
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
/** Who else waits for the same instrument. */
function alsoAsked(m, r) {
  if (r.kind !== 'Waiting') return '';
  const codes = r.items.map((l) => l.code).filter((code) => m.waiting.some((o) => o !== r && o.items.some((l) => l.code === code)));
  const what = codes.length < r.items.length ? codes.join(' and ') : codes.length > 1 ? 'them' : 'it';
  return codes.length ? `<br><span class="quiet">others asked for ${esc(what)} too</span>` : '';
}
function requests(m) {
  const list = requestsRows(m);
  return tools('q-req', 'Search name, class or instrument', [['all', 'All'], ['Waiting', 'Waiting'], ['Approved', 'Approved'], ['Rejected', 'Rejected'], ['Returned', 'Returned'], ['Not collected', 'Not collected']], 'requests')
    + table(['Request', 'Member', 'Instruments', 'Asked', 'Return by', 'Status', 'Decided by'], list.map((r) => [
      `<b>${esc(r.id)}</b>`, `<b>${esc(r.member)}</b><br><span class="quiet">${esc(r.cls)}</span>`, `${esc(r.items.map((l) => l.code).join(', '))}${alsoAsked(m, r)}`,
      d(r.request), d(r.due), pill(r.kind === 'Waiting' ? 'Pending' : r.kind), r.decidedBy ? `${esc(r.decidedBy)}<br><span class="quiet">${d(r.decided)}</span>` : '<span class="quiet">–</span>',
    ]), 'No requests match.');
}

function onloanRows(m) {
  return [...m.out, ...m.toCollect, ...m.withClubs.map(clubLoan)].filter((l) => match(C.q, l.member, l.cls, l.code, l.section))
    .sort((a, b) => (b.daysOver || 0) - (a.daysOver || 0) || a.due.localeCompare(b.due));
}
function onloan(m) {
  return tools('q-out', 'Search name, class or instrument', null, 'on-loan')
    + table(['Instrument', m.withClubs.length ? 'Member or club' : 'Member', 'Collected', 'Return by', 'Status'], onloanRows(m).map((l) => [
      `<b>${esc(l.code)}</b><br><span class="quiet">${esc(l.brand)}</span>`, `<b>${esc(l.member)}</b><br><span class="quiet">${esc(l.cls)}</span>`,
      l.borrow ? `${d(l.borrow)}${l.bSign ? `<br><span class="quiet">signed ${esc(l.bSign)}</span>` : ''}` : '<span class="quiet">Not yet</span>', d(l.due),
      `${pill(l.state)}${l.daysOver ? ` <span class="days late">${plural(l.daysOver, 'day')} late</span>` : ''}`,
    ]), 'Nothing is out on loan.');
}

function registerRows(m) {
  return m.loans.filter((l) => (C.filter === 'all' || l.state === C.filter) && match(C.q, l.id, l.member, l.cls, l.code, l.section, l.brand, l.remark, l.bSign, l.rSign));
}
function register(m) {
  return tools('q-reg', 'Search the register', [['all', 'All'], ['Pending', 'Waiting'], ['Approved', 'To collect'], ['Out', 'Out'], ['Overdue', 'Overdue'], ['Returned', 'Returned'], ['Rejected', 'Rejected'], ['Closed', 'Not collected']], 'loan-register')
    + table(['Loan', 'Member', 'Instrument', 'Asked', 'Handed over', 'Return by', 'Returned', 'Status', 'Remark'], registerRows(m).map((l) => [
      esc(l.id), `<b>${esc(l.member)}</b><br><span class="quiet">${esc(l.cls)}</span>`, `<b>${esc(l.code)}</b><br><span class="quiet">${esc(l.brand)}</span>`,
      d(l.request), l.borrow ? `${d(l.borrow)}<br><span class="quiet">${esc(l.bSign)}</span>` : '<span class="quiet">–</span>', d(l.due),
      l.ret ? `${d(l.ret)}<br><span class="quiet">${esc(l.rSign)}</span>` : '<span class="quiet">–</span>', pill(l.state), esc(l.remark),
    ]), 'No loans match.');
}

function instrumentRows(m) {
  return m.instruments.filter((i) => (C.filter === 'all' || shown(i) === C.filter) && match(C.q, i.code, i.section, i.brand, i.condition, i.remark, i.holder, i.holderClass));
}
function instruments(m) {
  return tools('q-inst', 'Search code, brand, holder or remark', [['all', 'All'], ['Available', 'Free'], ...(m.stays.length ? [['At school', 'At school']] : []), ['On loan', 'On loan'], ['Overdue', 'Overdue'], ['Damaged', 'Damaged'], ['Written off', 'Written off']], 'instruments')
    + table(['Instrument', 'Brand', 'Condition', 'Value', 'Status', 'Held by', 'Return by', 'Remark'], instrumentRows(m).map((i) => [
      `<a href="#/i/${encodeURIComponent(i.code)}"><b>${esc(i.code)}</b></a>`, esc(i.brand), esc(i.condition), money(i.price), pill(shown(i)),
      i.holder ? `<b>${esc(i.holder)}</b><br><span class="quiet">${i.club ? 'Another club' : esc(i.holderClass)}</span>` : '<span class="quiet">–</span>', d(i.due), esc(i.remark),
    ]), 'No instruments match.');
}

const VIEWS = { overview, requests, onloan, register, instruments, labels };

function csv(kind) {
  const m = store.m;
  const stamp = m.today;
  if (kind === 'requests') {
    downloadCSV(`stso-requests-${stamp}.csv`, ['Request', 'Member', 'Class', 'Instruments', 'Asked', 'Return by', 'Status', 'Decided by', 'Decided on'],
      requestsRows(m).map((r) => [r.id, r.member, r.cls, r.items.map((l) => l.code).join(' + '), r.request, r.due, r.kind, r.decidedBy, r.decided]));
  } else if (kind === 'on-loan') {
    downloadCSV(`stso-on-loan-${stamp}.csv`, ['Instrument', 'Brand', 'Member or club', 'Class', 'Handed over', 'Signed', 'Return by', 'Status', 'Days late'],
      onloanRows(m).map((l) => [l.code, l.brand, l.member, l.cls, l.borrow, l.bSign, l.due, STATE_LABEL[l.state], l.daysOver || '']));
  } else if (kind === 'loan-register') {
    downloadCSV(`stso-loan-register-${stamp}.csv`, ['Loan', 'Member', 'Class', 'Instrument', 'Section', 'Brand', 'Status', 'Item state', 'Asked', 'Decided by', 'Decided on', 'Handed over', 'Hand-over signed', 'Return by', 'Returned', 'Return signed', 'Remark'],
      registerRows(m).map((l) => [l.id, l.member, l.cls, l.code, l.section, l.brand, l.status, l.state === 'Closed' ? STATE_LABEL.Closed : l.state, l.request, l.decidedBy, l.decided, l.borrow, l.bSign, l.due, l.ret, l.rSign, l.remark]));
  } else {
    downloadCSV(`stso-instruments-${stamp}.csv`, ['Instrument', 'Section', 'Brand', 'Condition', 'Value (RM)', 'Status', 'Held by', 'Class', 'Return by', 'Remark'],
      instrumentRows(m).map((i) => [i.code, i.section, i.brand, i.condition, i.price, shown(i), i.holder, i.club ? 'Another club' : i.holderClass, i.due, i.remark]));
  }
}

/* ---------------------------------------------------------------- page */

function dashboard() {
  const m = store.m;
  const me = store.me || {};
  return `<div class="committee">
    <header class="dash-head">
      <div>
        <h1 class="display">Committee</h1>
        <p class="lead">${me.post ? `Records for the ${esc(me.post)}. ` : ''}You can look and print here; teachers make the changes.</p>
      </div>
      <div class="dash-actions no-print">
        ${m ? `<span class="quiet">As of ${fmtDate(m.today)}</span>` : ''}
        <button class="btn" type="button" id="c-refresh" data-action="refresh"${store.busy ? ' disabled aria-busy="true"' : ''}>${ICON.refresh}${store.busy ? 'Refreshing…' : 'Refresh'}</button>
      </div>
    </header>
    ${dataNotice(store)}
    <nav class="tabs no-print" aria-label="Committee records">${TABS.map(([k, l]) => `<button type="button" class="tab-btn" data-action="tab" data-tab="${k}" aria-pressed="${C.tab === k}">${l}</button>`).join('')}</nav>
    <div class="print-area">
      <div class="print-head"><img src="assets/stso-crest-mono.png" width="22" height="40" alt=""><div><b>Sam Tet Symphony Orchestra</b><br>${esc(TABS.find((t) => t[0] === C.tab)[1])}${m ? `, ${fmtDate(m.today)}` : ''}</div></div>
      ${m ? VIEWS[C.tab](m) : store.status === 'error' ? '' : skeleton(3)}
    </div>
  </div>`;
}

export default {
  title: () => 'Committee records',
  enter() {
    if (store.m) loadData(); // the register changes often: fetch it fresh
  },
  reset() { Object.assign(C, { tab: 'overview', q: '', filter: 'all' }); },
  render: ({ parts }) => {
    // An address can name the tab, for example #/committee/labels.
    if (parts[0] && parts[0] !== C.from) { C.from = parts[0]; if (TABS.some(([k]) => k === parts[0])) Object.assign(C, { tab: parts[0], q: '', filter: 'all' }); }
    if (!parts[0]) C.from = '';
    return dashboard();
  },
  mount(view) { // on a phone the row of tabs scrolls: keep the chosen one in sight
    const row = view.querySelector('.tabs');
    const on = row && row.querySelector('[aria-pressed="true"]');
    if (on) row.scrollLeft = Math.max(0, on.offsetLeft - row.offsetLeft - 40);
  },
  onInput(e) {
    const t = e.target;
    if (t.dataset.role === 'q') { C.q = t.value; redraw(); }
  },
  onChange(e) { labelInput(e.target); },
  onAction(action, el) {
    if (action === 'tab') { C.tab = el.dataset.tab; C.q = ''; C.filter = el.dataset.filterTo || 'all'; redraw(); const b = $(`#view .tab-btn[data-tab="${C.tab}"]`); if (b) b.focus(); window.scrollTo({ top: 0 }); }
    if (action === 'filter') { C.filter = el.dataset.filter; redraw(); const b = $(`#view [data-filter="${C.filter}"]`); if (b) b.focus(); }
    if (action === 'refresh') loadData().then(() => { if (store.m && !store.refreshFailed) toast('These records are up to date'); });
    if (action === 'csv') csv(el.dataset.csv);
    if (action === 'print') askToPrint().then((opened) => { if (!opened) toast(NO_PRINTER, 9000); });
    labelAction(action, el);
  },
};
