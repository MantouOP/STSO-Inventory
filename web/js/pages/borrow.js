/* Borrow: a three-step wizard, one question per screen.
   1 Which instrument   2 Until when   3 Check and send
   The name and class come from the signed-in account. Sends POST me/request
   (docs/LOGIN_API.md), which checks every rule again; nothing is lent until
   a teacher approves. */

import { esc, ICON, money, listJoin, sectionIcon, $ } from '../ui.js';
import { LIMIT, dueOptions, fmtDate } from '../rules.js';
import { store, call, loadData } from '../api.js';
import { pageHead, dataNotice, skeleton, loading } from '../pieces.js';
import { redraw } from '../redraw.js';

const STEPS = ['Instrument', 'Return date', 'Send'];
const blank = () => ({ codes: [], due: '', remark: '' });

const W = { step: 1, v: blank(), bad: {}, error: null, errorFix: null, sending: false, sent: null, sec: 'all', usedCode: null };

/* ---------------------------------------------------------------- pieces */

function progress() {
  return `<ol class="progress" aria-label="Step ${W.step} of ${STEPS.length}">${STEPS.map((s, k) => {
    const n = k + 1;
    const st = n < W.step ? 'done' : n === W.step ? 'now' : '';
    return `<li class="${st}"${n === W.step ? ' aria-current="step"' : ''}><span class="p-dot">${n < W.step ? ICON.check : n}</span><span class="p-label">${s}</span></li>`;
  }).join('')}</ol>`;
}

function field(id, name, label, help, input) {
  const err = W.bad[name];
  return `<div class="field${err ? ' bad' : ''}">
    <label for="${id}">${label}</label>
    ${help ? `<p class="help" id="${id}-help">${help}</p>` : ''}
    ${input.replace('<input', `<input id="${id}" name="${name}" aria-describedby="${help ? `${id}-help` : ''}${err ? ` ${id}-err` : ''}"${err ? ' aria-invalid="true"' : ''}`)}
    ${err ? `<p class="field-err" id="${id}-err">${ICON.alert}${esc(err)}</p>` : ''}
  </div>`;
}

function stepWhat(m) {
  const free = m.active.filter((i) => i.state === 'Available');
  const secs = m.sections.filter((s) => s.free);
  const shown = W.sec === 'all' ? free : free.filter((i) => i.section === W.sec);
  const full = W.v.codes.length >= LIMIT;
  return `<h2 class="q">Which instrument?</h2>
    <p class="q-help">Choose 1 or 2. Only free instruments are shown.</p>
    <div class="chips" role="group" aria-label="Show a section">
      <button type="button" class="chip" data-action="sec" data-sec="all" aria-pressed="${W.sec === 'all'}">All <span>${free.length}</span></button>
      ${secs.map((s) => `<button type="button" class="chip" data-action="sec" data-sec="${esc(s.name)}" aria-pressed="${W.sec === s.name}">${esc(s.name)} <span>${s.free}</span></button>`).join('')}
    </div>
    <p class="picked" aria-live="polite">${W.v.codes.length ? `Chosen: <b>${esc(listJoin(W.v.codes))}</b>${full ? ' (that\'s the most you can ask for)' : ''}` : 'Nothing chosen yet.'}</p>
    ${W.bad.codes ? `<p class="field-err" role="alert">${ICON.alert}${esc(W.bad.codes)}</p>` : ''}
    <div class="pick-grid">${shown.map((i) => {
      const on = W.v.codes.includes(i.code);
      const off = !on && full;
      return `<button type="button" class="pick${on ? ' on' : ''}" data-action="pick" data-code="${esc(i.code)}" aria-pressed="${on}"${off ? ' aria-disabled="true"' : ''}>
        <span class="pick-icon">${sectionIcon(i.section)}</span>
        <span class="pick-code">${esc(i.code)}</span>
        <span class="pick-meta">${esc(i.brand)} · ${esc(i.condition)}</span>
        ${i.remark ? `<span class="pick-note">${esc(i.remark)}</span>` : ''}
        <span class="pick-check" aria-hidden="true">${ICON.check}</span>
      </button>`;
    }).join('') || '<p class="empty">No free instruments in this section right now.</p>'}</div>`;
}

function stepWhen(m) {
  const opts = dueOptions(m.today);
  return `<h2 class="q">When will you bring it back?</h2>
    <p class="q-help">Loans end on the <b>last day</b> of the month you choose. You pay once: <b>RM10</b> for up to 2 months, <b>RM20</b> for longer.</p>
    ${W.bad.due ? `<p class="field-err" role="alert">${ICON.alert}${esc(W.bad.due)}</p>` : ''}
    <div class="month-grid" role="radiogroup" aria-label="Return month">${opts.map((o) => `<button type="button" role="radio" class="month${o.value === W.v.due ? ' on' : ''}" data-action="due" data-due="${o.value}" aria-checked="${o.value === W.v.due}">
        <span class="m-name">${o.month.slice(0, 3)}</span><span class="m-year">${o.year}</span>
        <span class="m-fee">${money(o.fee)}</span>
      </button>`).join('')}</div>
    ${field('b-remark', 'remark', 'Anything the teacher should know? <span class="opt">(optional)</span>', '', `<input maxlength="200" placeholder="e.g. For the year-end concert" value="${esc(W.v.remark)}">`)}`;
}

function slip(m) {
  const v = W.v;
  const due = dueOptions(m.today).find((o) => o.value === v.due);
  const items = v.codes.map((c) => m.byCode[c]).filter(Boolean);
  const me = store.me || {};
  const row = (label, value, step) => `<div class="slip-row"><dt>${label}</dt><dd>${value}</dd><dd class="slip-edit">${step ? `<button type="button" class="link-btn" data-action="goto" data-step="${step}">Change<span class="sr-only"> ${label}</span></button>` : ''}</dd></div>`;
  return `<div class="slip">
    <div class="slip-head"><img src="assets/stso-mark.png" width="36" height="36" alt=""><div><p class="slip-title">Borrowing request</p><p class="slip-sub">Sam Tet Symphony Orchestra</p></div></div>
    <dl>
      ${row('Name', `<b>${esc(me.name)}</b>${me.class_name ? `, ${esc(me.class_name)}` : ''}`, 0)}
      ${row(items.length > 1 ? 'Instruments' : 'Instrument', items.map((i) => `<b>${esc(i.code)}</b> <span class="quiet">${esc(i.brand)}</span>`).join('<br>'), 1)}
      ${row('Return by', due ? `<b>${fmtDate(due.iso)}</b>` : '', 2)}
      ${v.remark ? row('Note', esc(v.remark), 2) : ''}
    </dl>
    <div class="slip-fee"><span>Rental fee, paid once after approval</span><b>${due ? money(due.fee) : ''}</b></div>
  </div>`;
}

function stepSend(m) {
  return `<h2 class="q">Check and send</h2>
    <p class="q-help">Is everything right? Tap <b>Change</b> to fix anything.</p>
    ${slip(m)}
    ${W.error ? `<div class="notice bad" role="alert" tabindex="-1" id="send-error">${ICON.alert}<p>${esc(W.error)}</p>${W.errorFix ? `<button class="btn small" type="button" data-action="goto" data-step="${W.errorFix}">Fix it</button>` : ''}</div>` : ''}`;
}

function nav() {
  const last = W.step === STEPS.length;
  return `<div class="wizard-nav">
    ${W.step > 1 ? `<button type="button" class="btn ghost lg" data-action="back">${ICON.back}Back</button>`
    : `<span class="nav-picked" aria-hidden="true">${W.v.codes.length ? `${W.v.codes.length} chosen` : ''}</span>`}
    ${last
      ? `<button type="submit" class="btn primary lg" ${W.sending ? 'disabled aria-busy="true"' : ''}>${W.sending ? '<span class="spinner" aria-hidden="true"></span>Sending…' : `Send request ${ICON.arrow}`}</button>`
      : `<button type="submit" class="btn primary lg">Next ${ICON.arrow}</button>`}
  </div>`;
}

function sentView() {
  const s = W.sent;
  return `<section class="sent" id="sent" tabindex="-1" aria-labelledby="sent-h">
    <div class="sent-mark" aria-hidden="true"><span class="ring"></span><span class="ring r2"></span>${ICON.check}</div>
    <p class="eyebrow">Request ${esc(s.id)}</p>
    <h1 class="display" id="sent-h"><span class="foil">Your request is in!</span></h1>
    <p class="lead">You asked for <b>${esc(listJoin(s.codes))}</b> until <b>${fmtDate(s.due)}</b>.</p>
    <ol class="next-steps">
      <li><span class="step-n">1</span><div><b>Wait for a teacher to approve it</b><span>Check <a href="#/my-request">My Request</a> any time.</span></div></li>
      <li><span class="step-n">2</span><div><b>Collect it from the instrument store</b><span>You'll sign for it there.</span></div></li>
      <li><span class="step-n">3</span><div><b>Pay ${money(s.fee)} once</b><span>No other charges.</span></div></li>
      <li><span class="step-n">4</span><div><b>Return it by ${fmtDate(s.due)}</b><span>You'll sign again when you bring it back.</span></div></li>
    </ol>
    <div class="sent-actions">
      <a class="btn primary lg" href="#/my-request" data-action="reset">Check my request ${ICON.arrow}</a>
      <a class="btn ghost lg" href="#/" data-action="reset">Back to home</a>
    </div>
  </section>`;
}

/* ---------------------------------------------------------------- checks */

function check(step, m) {
  const v = W.v;
  const bad = {};
  if (step === 1) {
    v.codes = v.codes.filter((c) => m.byCode[c] && m.byCode[c].state === 'Available');
    if (!v.codes.length) bad.codes = 'Tap an instrument to choose it.';
  }
  if (step === 2 && !dueOptions(m.today).some((o) => o.value === v.due)) bad.due = 'Tap a month.';
  return bad;
}

function focusFirstProblem() {
  const input = $('#view [aria-invalid="true"]');
  if (input) { input.focus(); return; }
  const msg = $('#view .field-err');
  if (msg) { msg.setAttribute('tabindex', '-1'); msg.focus(); }
}

function focusQuestion() {
  const q = $('#view .q');
  if (q) { q.setAttribute('tabindex', '-1'); q.focus({ preventScroll: true }); }
  const top = $('#view .wizard');
  if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: 'start' });
}

function go(step) {
  W.step = step;
  W.bad = {};
  redraw();
  focusQuestion();
}

async function send(m) {
  W.sending = true;
  W.error = null;
  W.errorFix = null;
  redraw();
  const v = W.v;
  const due = dueOptions(m.today).find((o) => o.value === v.due);
  try {
    const j = await call('me/request', { codes: v.codes.join(','), due_month: v.due, remark: v.remark.trim() });
    if (j.ok) {
      W.sent = { id: j.loan_id, due: j.due_date || due.iso, codes: [...v.codes], fee: due.fee };
      loadData();
    } else {
      W.error = j.message || 'The request was not accepted.';
      W.errorFix = /instrument|out on loan|cannot be lent|hold/i.test(W.error) ? 1 : /month/i.test(W.error) ? 2 : null;
    }
  } catch (err) {
    W.sending = false;
    if (err.auth) return; // main.js shows Sign in or Choose your password; the wizard keeps its answers
    console.warn('The request did not go through:', err);
    W.error = "The school database didn't answer, so your request may not have arrived. Check My Request before you try again.";
  }
  W.sending = false;
  redraw();
  if (W.sent) { const el = $('#sent'); if (el) el.focus(); } else { const el = $('#send-error'); if (el) el.focus(); }
}

function reset() {
  Object.assign(W, { step: 1, v: blank(), bad: {}, error: null, errorFix: null, sent: null, sec: 'all', usedCode: null });
}

/* ---------------------------------------------------------------- page */

export default {
  title: () => (W.sent ? 'Request sent' : 'Borrow an instrument'),
  render({ store, query }) {
    const m = store.m;
    if (W.sent) return sentView();
    // "Borrow this" on the Instruments page lands here with ?code=...
    const code = query.get('code');
    if (m && code && code !== W.usedCode) {
      W.usedCode = code;
      const i = m.byCode[code];
      if (i && i.state === 'Available' && !W.v.codes.includes(code) && W.v.codes.length < LIMIT) W.v.codes.push(code);
      if (i) W.sec = i.section;
    }
    if (loading(store)) return pageHead('Borrow', 'Borrow an instrument') + skeleton(1, 'tall');
    if (!m) return pageHead('Borrow', 'Borrow an instrument') + dataNotice(store);
    const body = [stepWhat, stepWhen, stepSend][W.step - 1](m);
    return `<div class="wizard">
      <p class="eyebrow">Borrow an instrument</p>
      <h1 class="sr-only">Borrow an instrument, step ${W.step} of ${STEPS.length}: ${STEPS[W.step - 1]}</h1>
      ${progress()}
      ${dataNotice(store)}
      <form class="wizard-card" novalidate autocomplete="on">
        <div class="wizard-body">${body}</div>
        ${nav()}
      </form>
    </div>`;
  },
  onInput(e) {
    const { name, value } = e.target;
    if (name !== 'remark') return;
    W.v.remark = value;
  },
  reset,
  enter() {
    // Coming back to Borrow after a request was sent starts a fresh one.
    if (W.sent) reset();
  },
  onAction(action, el) {
    if (action === 'back') go(Math.max(1, W.step - 1));
    if (action === 'goto') go(Number(el.dataset.step));
    if (action === 'sec') { W.sec = el.dataset.sec; redraw(); }
    if (action === 'pick') {
      const c = el.dataset.code;
      const k = W.v.codes.indexOf(c);
      if (k >= 0) W.v.codes.splice(k, 1);
      else if (W.v.codes.length < LIMIT) W.v.codes.push(c);
      delete W.bad.codes;
      redraw();
      const again = $(`#view [data-code="${CSS.escape(c)}"]`);
      if (again) again.focus();
    }
    if (action === 'due') {
      W.v.due = el.dataset.due;
      delete W.bad.due;
      redraw();
      const again = $(`#view [data-due="${el.dataset.due}"]`);
      if (again) again.focus();
    }
    if (action === 'reset') reset();
  },
  onSubmit() {
    const m = store.m;
    if (!m || W.sending) return;
    W.bad = check(W.step, m);
    if (Object.keys(W.bad).length) { redraw(); focusFirstProblem(); return; }
    if (W.step < STEPS.length) go(W.step + 1);
    else send(m);
  },
};
