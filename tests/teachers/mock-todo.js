/* What the practice page shows, drawn from the pretend data in mock-store.js.

   todoList() writes the same HTML as stso_todo.render in sql/10_teacher_todo.sql. Change
   the two together: tests/sql-rules.test.mjs compares their words, classes and buttons.
   The other pages of the menu are reports that APEX draws itself. Here they are plain
   tables, only so that the menu leads somewhere. */
import { LOANS, TEACHERS, clubWith, feeOf, held, items, late, openLoan, state, staysAtSchool, today, usable } from './mock-store.js';
import { LIMIT, MON, daysBetween } from '../../web/js/rules.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const d = (iso) => (iso ? `${Number(iso.slice(8))} ${MON[iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}` : '');
const monthOf = (iso) => d(iso).split(' ').slice(1).join(' ');
const itemOf = (code) => items.find((i) => i.code === code);
const byCode = (a, b) => (a.code < b.code ? -1 : 1);

/** The requests that have such instruments, each with those instruments, the oldest first. */
function requests(these, oldest) {
  const all = new Map();
  for (const l of LOANS.filter(these)) all.set(l.loan, [...(all.get(l.loan) || []), l]);
  return [...all.values()].map((own) => own.sort(byCode)).sort(([a], [b]) => a[oldest].localeCompare(b[oldest]) || a.loan - b.loan);
}

function feeLine(l) {
  if (l.paid) return `<div class="todo-fee is-paid" data-loan="${l.loan}">Fee paid</div>`;
  const fee = feeOf(l);
  return `<div class="todo-fee">Fee RM ${fee} not paid yet <button type="button" class="t-Button t-Button--small" data-todo="paid" data-loan="${l.loan}" data-what="the fee of RM ${fee} for request ${l.loan}">Paid</button></div>`;
}

function toDecide(own) {
  const [r] = own;
  const has = held(r.name);
  const warn = own.map(({ code }) => {
    const { condition } = itemOf(code);
    if (clubWith(code)) return `<li>${esc(code)} is with ${esc(clubWith(code).club)}.</li>`;
    if (openLoan(code)) return `<li>${esc(code)} is already lent to someone else.</li>`;
    if (staysAtSchool(code)) return `<li>${esc(code)} stays at school and is not lent to students. Reject this request.</li>`;
    return usable(code) ? '' : `<li>${esc(code)} is ${condition.toLowerCase()}.</li>`;
  }).join('')
    + (has + own.length > LIMIT ? `<li>${esc(r.name)} already has ${has}${has === 1 ? ' instrument' : ' instruments'}. Nobody may hold more than 2.</li>` : '')
    + (r.due < today() ? '<li>The return month has passed. Reject this request.</li>' : '');
  // who else waits for the same instrument, and who asked first
  const also = own.filter(({ code }) => !openLoan(code) && !clubWith(code))
    .flatMap(({ code, loan }) => LOANS.filter((o) => o.code === code && o.loan !== loan && o.status === 'Pending').sort((a, b) => a.request.localeCompare(b.request) || a.loan - b.loan))
    .map((o) => `<li>${esc(o.name)}, ${esc(o.class_name)}, asked for ${esc(o.code)}${o.request < r.request || (o.request === r.request && o.loan < r.loan) ? ' earlier' : ' later'}: request ${o.loan}, sent ${d(o.request)}.</li>`).join('');
  return `<article class="todo-card"><div class="todo-main"><h3 class="todo-name">${esc(r.name)}</h3>
    <p class="todo-meta">${esc(r.class_name)} &middot; ${esc(r.section)} &middot; request ${r.loan}, sent ${d(r.request)}</p>
    <ul class="todo-items">${own.map((l) => `<li><b>${esc(l.code)}</b> ${esc(itemOf(l.code).brand)}, ${itemOf(l.code).condition.toLowerCase()}${l.remark ? `<span class="todo-remark">&ldquo;${esc(l.remark)}&rdquo;</span>` : ''}</li>`).join('')}</ul>
    <p class="todo-meta">Until the end of <b>${monthOf(r.due)}</b></p>${warn && `<ul class="todo-warn">${warn}</ul>`}${also && `<ul class="todo-also">${also}</ul>`}</div>
    <div class="todo-acts"><button type="button" class="t-Button t-Button--hot" data-todo="approve" data-loan="${r.loan}" data-what="request ${r.loan} from ${esc(r.name)}">Approve</button><button type="button" class="t-Button" data-todo="open">Reject&hellip;</button></div>
    <div class="todo-panel" hidden><label class="todo-label" for="todo-r${r.loan}">Reason (shown in the loan record on the website)</label>
      <input type="text" class="todo-input" id="todo-r${r.loan}" maxlength="150" placeholder="e.g. Violin-3 is kept for the school concert">
      <div class="todo-panel-acts"><button type="button" class="t-Button t-Button--danger" data-todo="reject" data-loan="${r.loan}">Reject request</button><button type="button" class="t-Button t-Button--noUI" data-todo="close">Cancel</button></div></div></article>`;
}

function toHandOver(own) {
  const [r] = own;
  const days = daysBetween(r.decided, today());
  const taken = LOANS.some((l) => l.loan === r.loan && l.borrow);
  const two = own.length > 1;
  return `<article class="todo-card"><div class="todo-main"><h3 class="todo-name">${esc(r.name)}</h3>
    <p class="todo-meta">${esc(r.class_name)} &middot; request ${r.loan}, approved ${d(r.decided)} &middot; until the end of ${monthOf(r.due)}</p>${days >= 14 ? `<p class="todo-wait">Waiting to be collected for ${days} days.</p>` : ''}${feeLine(r)}</div>
    <ul class="todo-rows">${own.map((l) => `<li><span><b>${esc(l.code)}</b> ${esc(itemOf(l.code).brand)}${usable(l.code) ? '' : `, ${itemOf(l.code).condition.toLowerCase()}`}</span><button type="button" class="t-Button t-Button--hot" data-todo="handover" data-loan="${l.loan}" data-code="${esc(l.code)}" data-what="${esc(l.code)} to ${esc(l.name)}">Handed over</button></li>`).join('')}</ul>
    <div class="todo-acts is-last"><button type="button" class="t-Button" data-todo="open">Not collected&hellip;</button></div>
    <div class="todo-panel" tabindex="-1" hidden><p class="todo-ask">Did nobody come for <b>${own.map((l) => esc(l.code)).join(' and ')}</b>, or ${two ? 'are they not needed any more? They become' : 'is it not needed any more? It becomes'} free for others${
  taken ? ` and ${two ? 'come' : 'comes'} off request ${r.loan}.` : `, and request ${r.loan} ends as not collected.`}${r.paid ? ' The fee is already paid. That stays in the records.' : ''}</p>
      <div class="todo-panel-acts"><button type="button" class="t-Button t-Button--danger" data-todo="uncollected" data-loan="${r.loan}">Not collected</button><button type="button" class="t-Button t-Button--noUI" data-todo="close">Cancel</button></div></div></article>`;
}

function out(own) {
  const [r] = own;
  const days = late(r.due);
  return `<article class="todo-card${days ? ' is-late' : ''}"><div class="todo-main"><h3 class="todo-name">${esc(r.name)}</h3>
    <p class="todo-meta">${esc(r.class_name)} &middot; request ${r.loan} &middot; due ${days ? `<b class="todo-late">${d(r.due)}, ${days}${days === 1 ? ' day' : ' days'} late</b>` : d(r.due)}</p>${feeLine(r)}</div>
    <ul class="todo-rows">${own.map((l, i) => `<li class="todo-row"><span><b>${esc(l.code)}</b> ${esc(itemOf(l.code).brand)} &middot; since ${d(l.borrow)}</span><button type="button" class="t-Button" data-todo="open">Returned&hellip;</button>
      <div class="todo-panel" hidden><label class="todo-label" for="todo-c${l.loan}${i + 1}">Condition now</label>
        <select class="todo-select todo-cond" id="todo-c${l.loan}${i + 1}"><option value="">As before</option><option>Good</option><option>Fair</option><option>Damaged</option></select>
        <label class="todo-label" for="todo-n${l.loan}${i + 1}">Note (optional). Students can see it, so leave names out.</label>
        <input type="text" class="todo-input" id="todo-n${l.loan}${i + 1}" maxlength="150" placeholder="e.g. one string missing">
        <div class="todo-panel-acts"><button type="button" class="t-Button t-Button--hot" data-todo="return" data-loan="${l.loan}" data-code="${esc(l.code)}">Record return</button><button type="button" class="t-Button t-Button--noUI" data-todo="close">Cancel</button></div></div></li>`).join('')}</ul></article>`;
}

/** What 22_teacher_sign_in.sql leaves of the list until the second sign-in step is done. */
export function lockedList(state) {
  return `<div class="todo is-locked" data-guard="${esc(state)}" data-out="./"><p class="todo-empty">One more step before the list opens. If nothing else appears here, refresh the page.</p></div>`;
}

/** The whole list. known: false draws it for an account that is not one of the teachers. */
export function todoList(known = true) {
  const decide = requests((l) => l.status === 'Pending', 'request');
  const collect = requests((l) => l.status === 'Approved' && !l.borrow, 'decided');
  const lent = requests((l) => l.status === 'Approved' && l.borrow && !l.ret, 'due');
  const count = (list) => list.flat().length;
  const overdue = lent.flat().filter((l) => late(l.due)).length;
  return `<div class="todo" data-teacher="${known ? 1 : ''}">
    ${known ? `<p class="todo-who">Signed in as <strong>${esc(TEACHERS[1])}</strong>. Your name goes on every decision and return you record.</p>`
    : `<div class="todo-who is-choose"><label for="todo-teacher">PRACTICE is not on the Teachers list. Record jobs as:</label> <select id="todo-teacher" class="todo-select"><option value="">Choose a teacher</option>${Object.entries(TEACHERS).map(([id, name]) => `<option value="${id}">${esc(name)}</option>`).join('')}</select></div>`}
    <section class="todo-sec" id="todo-decide"><h2 class="todo-h">Requests to decide <span class="todo-n${decide.length ? ' is-due' : ''}">${decide.length}</span></h2>
      <p class="todo-hint">Sent from the borrowing form on the website. Approve when the instruments are free and in good order.</p>
      ${decide.map(toDecide).join('') || '<p class="todo-empty">Nothing to decide. New requests from the borrowing form appear here.</p>'}</section>
    <section class="todo-sec" id="todo-handover"><h2 class="todo-h">Instruments to hand over <span class="todo-n${collect.length ? ' is-due' : ''}">${count(collect)}</span></h2>
      <p class="todo-hint">Approved and waiting to be collected. Press Handed over when the member takes the instrument. If a signature is missing, have them sign the printed slip first.</p>
      ${collect.map(toHandOver).join('') || '<p class="todo-empty">Nothing to hand over.</p>'}</section>
    <section class="todo-sec" id="todo-out"><h2 class="todo-h">Out on loan <span class="todo-n">${count(lent)}</span>${overdue ? ` <span class="todo-n is-late">${overdue} overdue</span>` : ''}</h2>
      <p class="todo-hint">Press Returned when an instrument comes back. The loan closes by itself when everything on it is back.</p>
      ${lent.map(out).join('') || '<p class="todo-empty">No instruments are out.</p>'}</section></div>`;
}

function table(heads, rows) {
  return `<table class="a-IRR-table"><thead><tr>${heads.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${heads.length}">Nothing here yet.</td></tr>`}</tbody></table>`;
}
const newest = (a, b) => b.request.localeCompare(a.request) || b.loan - a.loan;
const WORDS = { free: 'Free', waiting: 'Asked for', collect: 'To collect', out: 'On loan', late: 'Overdue', club: 'With a club', damaged: 'Damaged', gone: 'Written off' };

/** The stock report under the list. */
export function stockReport() {
  const own = items.filter((i) => i.condition !== 'Written Off');
  return table(['Section', 'Total', 'Free', 'On loan', 'Damaged'], [...new Set(own.map((i) => i.section))].sort().map((section) => {
    const n = (...states) => own.filter((i) => i.section === section && states.includes(state(i))).length;
    return [section, own.filter((i) => i.section === section).length, n('free', 'waiting'), n('collect', 'out', 'late', 'club'), n('damaged')];
  }));
}

/** The other pages of the menu: their address, name, and table. members comes from mock-apex.js. */
export const PAGES = {
  requests: ['Loan Requests', () => table(['Request', 'Student', 'Class', 'Instrument', 'Sent', 'Return by', 'Status'],
    [...LOANS].sort(newest).map((l) => [l.loan, l.name, l.class_name, l.code, d(l.request), d(l.due), l.status]))],
  handover: ['Hand-over and Returns', () => table(['Request', 'Student', 'Instrument', 'Handed over', 'Returned'],
    LOANS.filter((l) => l.decided && l.status !== 'Rejected').sort(newest).map((l) => [l.loan, l.name, l.code, d(l.borrow), d(l.ret)]))],
  register: ['Loan Register', () => table(['Request', 'Student', 'Class', 'Instrument', 'Status', 'Decided by', 'Handed over', 'Return by', 'Returned', 'Note'],
    [...LOANS].sort(newest).map((l) => [l.loan, l.name, l.class_name, l.code, l.status, l.by, d(l.borrow), d(l.due), d(l.ret), l.remark]))],
  payments: ['Payments', () => table(['Request', 'Student', 'Fee', 'Paid on'],
    requests((l) => l.paid, 'request').map(([l]) => [l.loan, l.name, `RM ${feeOf(l)}`, d(l.paid)]))],
  members: ['Members', (members) => table(['Student', 'Class', 'Post'], members.map((m) => [m.name, m.class_name, m.post]))],
  instruments: ['Instruments', () => table(['Code', 'Section', 'Brand', 'Condition', 'Price', 'Now'],
    items.map((i) => [i.code, i.section, i.brand, i.condition, `RM ${i.price_rm.toLocaleString('en-MY')}`, WORDS[state(i)]]))],
};
