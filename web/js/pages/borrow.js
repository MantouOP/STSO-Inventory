/* Borrow: a three-step wizard, one question per screen.
   1 Which instrument   2 Until when   3 Check, read the agreement and sign
   The name and class come from the signed-in account. Sends POST me/request
   (docs/LOGIN_API.md), which checks every rule again; nothing is lent until
   a teacher approves. A signature belongs to the slip it was made on, so
   changing the slip clears it. Most students are under 18, so a parent or
   guardian signs too: here on the same screen, or later (My Request).
   Only one request can wait for a teacher, so while one does, this page says so. */

import { esc, ICON, money, listJoin, $ } from '../ui.js';
import { LIMIT, dueOptions, fmtDate } from '../rules.js';
import { store, call, loadData } from '../api.js';
import { pageHead, dataNotice, skeleton, loading, openSlip, field, focusFirstProblem, slipCard, slipPrices, askedBy } from '../pieces.js';
import { redraw } from '../redraw.js';
import { TERMS, agreementBlock } from '../agreement.js';
import { signatureSvg } from '../sign.js';
import { staysText } from '../stagebox.js';
import { unsigned, studentForm, parentForm, choices, signPrivacy, checkSigned, studentFields, parentFields, startPads, signInput, signAction } from '../signform.js';

const STEPS = ['Instrument', 'Return date', 'Sign'];
const blank = () => ({ codes: [], due: '', remark: '' });

const W = { step: 1, v: blank(), sign: unsigned(), parent: { ...unsigned(), when: '' }, lang: 'en', bad: {}, error: null, errorFix: null, sending: false, sent: null, sec: 'all', usedCode: null };

/* ---------------------------------------------------------------- pieces */

function progress() {
  return `<ol class="progress" aria-label="Step ${W.step} of ${STEPS.length}">${STEPS.map((s, k) => {
    const n = k + 1;
    const st = n < W.step ? 'done' : n === W.step ? 'now' : '';
    return `<li class="${st}"${n === W.step ? ' aria-current="step"' : ''}><span class="p-dot">${n < W.step ? ICON.check : n}</span><span class="p-label">${s}</span></li>`;
  }).join('')}</ol>`;
}

/** Another instrument or date is another slip: whoever signed has to sign again. */
function newSlip() {
  W.sign = unsigned();
  W.parent = { ...W.parent, d: '', agree: false, bad: {} };
}

function stepWhat(m) {
  const free = m.active.filter((i) => i.free);
  const secs = m.sections.filter((s) => s.free);
  const shown = W.sec === 'all' ? free : free.filter((i) => i.section === W.sec);
  const full = W.v.codes.length >= LIMIT;
  const wanted = W.v.codes.filter((c) => m.byCode[c] && m.byCode[c].asked);
  return `<h2 class="q">Which instrument?</h2>
    <p class="q-help">Choose 1 or 2. Only free instruments are shown.${m.stays.length ? ` ${esc(staysText(m.stays))}.` : ''}</p>
    <div class="chips" role="group" aria-label="Show a section">
      <button type="button" class="chip" data-action="sec" data-sec="all" aria-pressed="${W.sec === 'all'}">All <span>${free.length}</span></button>
      ${secs.map((s) => `<button type="button" class="chip" data-action="sec" data-sec="${esc(s.name)}" aria-pressed="${W.sec === s.name}">${esc(s.name)} <span>${s.free}</span></button>`).join('')}
    </div>
    <p class="picked" aria-live="polite">${W.v.codes.length ? `Chosen: <b>${esc(listJoin(W.v.codes))}</b>${full ? ' (that\'s the most you can ask for)' : ''}${wanted.length ? `. Somebody else asked for ${esc(listJoin(wanted))} before you. A teacher decides who gets ${wanted.length > 1 ? 'them' : 'it'}.` : ''}` : 'Nothing chosen yet.'}</p>
    ${W.bad.codes ? `<p class="field-err" role="alert">${ICON.alert}${esc(W.bad.codes)}</p>` : ''}
    <div class="pick-grid">${shown.map((i) => {
      const on = W.v.codes.includes(i.code);
      const off = !on && full;
      return `<button type="button" class="pick${on ? ' on' : ''}" data-action="pick" data-code="${esc(i.code)}" aria-pressed="${on}"${off ? ' aria-disabled="true"' : ''}>
        <span class="inst-no" aria-hidden="true">${esc(i.no)}</span>
        <span class="pick-words"><span class="pick-code">${esc(i.code)}</span>
        <span class="pick-meta">${esc(i.brand)}, ${esc(String(i.condition).toLowerCase())}</span>
        ${i.remark ? `<span class="pick-note">${esc(i.remark)}</span>` : ''}
        ${i.asked ? `<span class="pick-asked">${askedBy(i.asked)}</span>` : ''}</span>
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

function slip(m, draft = false) {
  const v = W.v;
  const due = dueOptions(m.today).find((o) => o.value === v.due);
  const items = v.codes.map((c) => m.byCode[c]).filter(Boolean);
  const me = store.me || {};
  const blankLine = '<span class="slip-blank">Not chosen yet</span>';
  const change = (label, step) => (draft ? '' : `<button type="button" class="link-btn" data-action="goto" data-step="${step}">Change<span class="sr-only"> ${label}</span></button>`);
  const what = items.length > 1 ? 'Instruments' : 'Instrument';
  return slipCard([
    ['Name', `<b>${esc(me.name)}</b>${me.class_name ? `, ${esc(me.class_name)}` : ''}`],
    [what, items.map((i) => `<b>${esc(i.code)}</b> <span class="quiet">${esc(i.brand)}</span>`).join('<br>') || blankLine, change(what, 1)],
    ['Return by', due ? `<b>${fmtDate(due.iso)}</b>` : blankLine, change('Return by', 2)],
    v.remark && !draft && ['Note', esc(v.remark), change('Note', 2)],
    items.length && slipPrices(items),
  ], due ? money(due.fee) : '<span class="sr-only">not known yet</span>');
}

const WHEN = [
  ['now', 'They sign now', 'Hand them this screen.'],
  ['later', 'They sign later', 'In My Request, or on the printed slip.'],
  ['adult', 'I am 18 or older', 'Then only you sign.'],
];

function stepSign(m) {
  const items = W.v.codes.map((c) => m.byCode[c]).filter(Boolean);
  const cost = listJoin(items.map((i) => `${money(i.price)} for ${i.code}`));
  const student = (store.me || {}).name;
  return `<h2 class="q">Check it, then sign</h2>
    <p class="q-help">Tap <b>Change</b> to fix anything on the slip.</p>
    ${slip(m)}
    ${agreementBlock(W.lang)}
    ${studentForm(W.sign, student, cost)}
    <section class="parent" aria-labelledby="parent-h">
      <h3 id="parent-h">Parent or guardian</h3>
      <p>If you are under 18, one of them has to sign too before you collect the instrument.</p>
      ${choices('parent', 'when', W.parent, '<span class="sr-only">When does a parent or guardian sign?</span>', WHEN)}
      ${W.parent.when === 'now' ? parentForm(W.parent, student, cost) : ''}
    </section>
    ${signPrivacy()}
    ${W.error ? `<div class="notice bad" role="alert" tabindex="-1" id="send-error">${ICON.alert}<p>${esc(W.error)}</p>${W.errorFix ? `<button class="btn small" type="button" data-action="goto" data-step="${W.errorFix}">Fix it</button>` : ''}</div>` : ''}`;
}

function nav() {
  const last = W.step === STEPS.length;
  return `<div class="wizard-nav">
    ${W.step > 1 ? `<button type="button" class="btn ghost lg" data-action="back">${ICON.back}Back</button>`
    : `<span class="nav-picked" aria-hidden="true">${W.v.codes.length ? `${W.v.codes.length} chosen` : ''}</span>`}
    ${last
      ? `<button type="submit" class="btn primary lg" ${W.sending ? 'disabled aria-busy="true"' : ''}>${W.sending ? '<span class="spinner" aria-hidden="true"></span>Sending…' : 'Sign and send'}</button>`
      : `<button type="submit" class="btn primary lg">Next</button>`}
  </div>`;
}

/** With a request that waits for a teacher, the database takes no second one: say so before anybody fills it in. */
function waitingView(waits) {
  const id = esc(waits[0].loan_id);
  return `<section class="has-waiting">
    ${pageHead('One request at a time', `Your request ${id} for <b>${esc(listJoin(waits.map((r) => r.instrument_code)))}</b> is still waiting for a teacher. When it is answered, you can send the next one.`)}
    <p>You want something else instead? Withdraw it in My Request, then choose again.</p>
    <p class="one-acts"><a class="btn primary lg" href="#/my-request">Open my request</a><a class="btn lg ghost" href="#/instruments">See all instruments</a></p>
  </section>`;
}

function sentView() {
  const s = W.sent;
  const ink = (by, label) => `<div class="sent-sign">${by.d ? signatureSvg(by.d, { label, write: true }) : `<p class="sent-typed">${esc(by.name)}</p>`}
      <p>Signed by ${esc(by.name)}, ${fmtDate(s.on)}</p></div>`;
  return `<section class="sent" id="sent" tabindex="-1" aria-labelledby="sent-h">
    ${s.signed ? `<div class="sent-signs">${ink(s.signed, 'Your signature')}${s.parent ? ink(s.parent, 'Signature of your parent or guardian') : ''}</div>` : `<div class="sent-mark" aria-hidden="true">${ICON.check}</div>`}
    <h1 class="display" id="sent-h">Your request is in!</h1>
    <p class="lead">Request ${esc(s.id)}: you asked for <b>${esc(listJoin(s.codes))}</b> until <b>${fmtDate(s.due)}</b>.</p>
    <ol class="journey-steps">
      ${s.later ? `<li><b>Let a parent or guardian sign</b><span><a href="#/my-request/${esc(s.id)}/sign">They can sign here</a>, or on the printed slip.</span></li>` : ''}
      <li><b>Wait for a teacher to approve it</b><span>${store.me && store.me.emails ? 'We email you the answer. Or look' : 'Look'} in <a href="#/my-request">My Request</a> any time. Until then you can also withdraw it there.</span></li>
      <li><b>Collect it from the instrument store</b><span>${s.signed ? 'The teacher already has your signature.' : "You'll sign for it there."}</span></li>
      <li><b>Pay ${money(s.fee)} once</b><span>No other charges.</span></li>
      <li><b>Return it by ${fmtDate(s.due)}</b><span>A teacher checks it and signs it in.</span></li>
    </ol>
    <div class="sent-actions">
      <a class="btn primary lg" href="#/my-request" data-action="reset">Check my request</a>
      ${s.signed ? `<button class="btn lg" type="button" data-action="slip" data-loan="${esc(s.id)}">${ICON.print}See or print your slip</button>` : ''}
      <a class="btn ghost lg" href="#/" data-action="reset">Back to home</a>
    </div>
  </section>`;
}

/* ---------------------------------------------------------------- checks */

function check(step, m) {
  const v = W.v;
  const bad = {};
  if (step === 1) {
    v.codes = v.codes.filter((c) => m.byCode[c] && m.byCode[c].free);
    if (!v.codes.length) bad.codes = 'Tap an instrument to choose it.';
  }
  if (step === 2 && !dueOptions(m.today).some((o) => o.value === v.due)) bad.due = 'Tap a month.';
  if (step === 3) {
    const student = store.me && store.me.name;
    if (!checkSigned('sign', W.sign, student)) bad.sign = true;
    if (W.parent.when === 'now') { if (!checkSigned('parent', W.parent, student)) bad.parent = true; }
    else W.parent.bad = W.parent.when ? {} : { when: 'Choose one of these.' };
    if (!W.parent.when) bad.parent = true;
  }
  return bad;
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
  const { sign: S, parent: P } = W;
  const due = dueOptions(m.today).find((o) => o.value === v.due);
  try {
    const j = await call('me/request', {
      codes: v.codes.join(','), due_month: v.due, remark: v.remark.trim(),
      terms: TERMS.version, ...studentFields(S), parent: P.when, ...(P.when === 'now' && parentFields(P)),
    });
    if (j.ok) {
      // Say "signed" only when the database says it kept the signature.
      W.sent = {
        id: j.loan_id, due: j.due_date || due.iso, codes: [...v.codes], fee: due.fee, on: m.today,
        signed: j.signed ? { d: S.typing ? '' : S.d, name: store.me.name } : null,
        parent: j.signed && P.when === 'now' ? { d: P.typing ? '' : P.d, name: P.name } : null,
        later: j.signed && P.when === 'later',
      };
      loadData(true);
    } else {
      if (/still waiting/i.test(j.message)) loadData(true); // sent from another device: this page then says so
      W.error = j.message || 'The request was not accepted.';
      W.errorFix = /agree|sign|tick|parent/i.test(W.error) ? null : /instrument|out on loan|cannot be lent|hold|stays at school/i.test(W.error) ? 1 : /month/i.test(W.error) ? 2 : null;
    }
  } catch (err) {
    W.sending = false;
    if (err.auth) return; // main.js shows Sign in or Choose your password; the wizard keeps its answers
    console.warn('The request did not go through:', err);
    W.error = "The school database didn't answer, so your request may not have arrived. Check My Request before you try again.";
  }
  W.sending = false;
  redraw();
  if (W.sent) {
    window.scrollTo({ top: 0, behavior: 'instant' }); // the signature is at the top
    const el = $('#sent');
    if (el) el.focus({ preventScroll: true });
  } else { const el = $('#send-error'); if (el) el.focus(); }
}

function reset() {
  Object.assign(W, { step: 1, v: blank(), sign: unsigned(), parent: { ...unsigned(), when: '' }, bad: {}, error: null, errorFix: null, sent: null, sec: 'all', usedCode: null });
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
      if (i && i.free && !W.v.codes.includes(code) && W.v.codes.length < LIMIT) W.v.codes.push(code);
      if (i && !i.stays) W.sec = i.section;
    }
    if (loading(store)) return pageHead('Borrow an instrument') + skeleton(3);
    if (!m) return pageHead('Borrow an instrument') + dataNotice(store);
    const waits = store.requests.filter((r) => r.item_state === 'Pending');
    if (waits.length && !W.sending) return dataNotice(store) + waitingView(waits.filter((r) => r.loan_id === waits[0].loan_id));
    const body = [stepWhat, stepWhen, stepSign][W.step - 1](m);
    return `<div class="wizard${W.step < STEPS.length ? ' with-slip' : ''}">
      <div class="wizard-main">
      <h1 class="sr-only">Borrow an instrument, step ${W.step} of ${STEPS.length}: ${STEPS[W.step - 1]}</h1>
      ${progress()}
      ${dataNotice(store)}
      <form class="wizard-card" novalidate autocomplete="on">
        <div class="wizard-body">${body}</div>
        ${nav()}
      </form>
      </div>
      ${W.step < STEPS.length ? `<aside class="wizard-aside" aria-label="Your slip so far">${slip(m, true)}</aside>` : ''}
    </div>`;
  },
  mount() { startPads(W); },
  onInput(e) {
    if (e.target.name === 'remark') W.v.remark = e.target.value;
    else signInput(e.target, W);
  },
  onChange(e) {
    if (signInput(e.target, W) !== 'when') return;
    redraw(); // the form for the parent comes or goes
    const form = $('.parent-form');
    if (form) form.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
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
    if (action === 'lang') { W.lang = el.dataset.lang; redraw(); const b = $(`#view [data-lang="${W.lang}"]`); if (b) b.focus(); }
    signAction(action, el, W);
    if (action === 'pick') {
      const c = el.dataset.code;
      const k = W.v.codes.indexOf(c);
      if (k >= 0) W.v.codes.splice(k, 1);
      else if (W.v.codes.length < LIMIT) W.v.codes.push(c);
      delete W.bad.codes;
      newSlip();
      redraw();
      const again = $(`#view [data-code="${CSS.escape(c)}"]`);
      if (again) again.focus();
    }
    if (action === 'due') {
      W.v.due = el.dataset.due;
      newSlip();
      delete W.bad.due;
      redraw();
      const again = $(`#view [data-due="${el.dataset.due}"]`);
      if (again) again.focus();
    }
    if (action === 'slip') openSlip(el.dataset.loan);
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
