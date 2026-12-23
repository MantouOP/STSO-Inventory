/* Borrow: a three-step wizard, one question per screen.
   1 Which instrument   2 Until when   3 Check, promise and sign
   The name and class come from the signed-in account. Sends POST me/request
   (docs/LOGIN_API.md), which checks every rule again; nothing is lent until
   a teacher approves. The signature belongs to the slip it was made on, so
   changing the slip clears it. */

import { esc, ICON, money, listJoin, $ } from '../ui.js';
import { LIMIT, dueOptions, fmtDate } from '../rules.js';
import { store, call, loadData } from '../api.js';
import { pageHead, dataNotice, skeleton, loading } from '../pieces.js';
import { redraw } from '../redraw.js';
import { PROMISE, KEEP_DAYS, promiseBlock } from '../promise.js';
import { BOX, isSigned, signatureSvg, smooth, startPad } from '../sign.js';

const STEPS = ['Instrument', 'Return date', 'Sign'];
const blank = () => ({ codes: [], due: '', remark: '' });
const unsigned = () => ({ d: '', typing: false, name: '', agree: false });

const W = { step: 1, v: blank(), sign: unsigned(), lang: 'en', bad: {}, error: null, errorFix: null, sending: false, sent: null, sec: 'all', usedCode: null };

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
        <span class="inst-no" aria-hidden="true">${esc(i.no)}</span>
        <span class="pick-words"><span class="pick-code">${esc(i.code)}</span>
        <span class="pick-meta">${esc(i.brand)}, ${esc(String(i.condition).toLowerCase())}</span>
        ${i.remark ? `<span class="pick-note">${esc(i.remark)}</span>` : ''}</span>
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
  const row = (label, value, step) => `<div class="slip-row"><dt>${label}</dt><dd>${value}</dd><dd class="slip-edit">${step ? `<button type="button" class="link-btn" data-action="goto" data-step="${step}">Change<span class="sr-only"> ${label}</span></button>` : ''}</dd></div>`;
  return `<div class="slip">
    <div class="slip-head"><p class="slip-title">Borrowing slip</p><p class="slip-sub">Sam Tet Symphony Orchestra</p></div>
    <dl>
      ${row('Name', `<b>${esc(me.name)}</b>${me.class_name ? `, ${esc(me.class_name)}` : ''}`, 0)}
      ${row(items.length > 1 ? 'Instruments' : 'Instrument', items.map((i) => `<b>${esc(i.code)}</b> <span class="quiet">${esc(i.brand)}</span>`).join('<br>') || blankLine, draft ? 0 : 1)}
      ${row('Return by', due ? `<b>${fmtDate(due.iso)}</b>` : blankLine, draft ? 0 : 2)}
      ${v.remark && !draft ? row('Note', esc(v.remark), 2) : ''}
      ${items.length ? row('If lost or damaged', items.map((i) => `<b>${money(i.price)}</b>${items.length > 1 ? ` <span class="quiet">${esc(i.code)}</span>` : ''}`).join('<br>'), 0) : ''}
    </dl>
    <div class="slip-fee"><span>Rental fee, paid once after approval</span><b>${due ? money(due.fee) : '<span class="sr-only">not known yet</span>'}</b></div>
  </div>`;
}

function signBox() {
  const S = W.sign;
  const me = store.me || {};
  const err = W.bad.sign ? `<p class="field-err" id="sign-err" role="alert">${ICON.alert}${esc(W.bad.sign)}</p>` : '';
  if (S.typing) {
    return `<div class="sign">
      ${field('b-name', 'name', 'Type your full name to sign', `Exactly as on the slip: <b>${esc(me.name)}</b>`,
        `<input maxlength="80" autocomplete="off" autocapitalize="words" spellcheck="false" value="${esc(S.name)}">`)}
      <button type="button" class="link-btn" data-action="sign-how">Draw my signature instead</button>
    </div>`;
  }
  return `<div class="sign${W.bad.sign ? ' bad' : ''}">
    <div class="sign-head"><h3 id="sign-h">Sign here</h3>
      <button type="button" class="link-btn" id="sign-clear" data-action="sign-clear"${S.d ? '' : ' hidden'}>Clear</button></div>
    <div class="sign-pad${S.d ? ' has-ink' : ''}" id="sign-pad">
      <svg class="ink" viewBox="0 0 ${BOX.w} ${BOX.h}" role="img" aria-label="Signature box. Draw in it, or press the button below to type your name."><path class="ink-now" d="${smooth(S.d)}"/></svg>
      <span class="sign-hint" aria-hidden="true">Use your finger</span>
    </div>
    <p class="sign-name">${esc(me.name)}</p>
    ${err}
    <button type="button" class="link-btn" data-action="sign-how">Type my name instead</button>
  </div>`;
}

function stepSign(m) {
  const items = W.v.codes.map((c) => m.byCode[c]).filter(Boolean);
  const cost = listJoin(items.map((i) => `${i.code} costs ${money(i.price)}`));
  return `<h2 class="q">Check it, then sign</h2>
    <p class="q-help">Tap <b>Change</b> to fix anything on the slip.</p>
    ${slip(m)}
    ${promiseBlock(W.lang)}
    ${signBox()}
    <label class="check agree" for="b-agree">
      <input type="checkbox" id="b-agree" name="agree"${W.sign.agree ? ' checked' : ''}${W.bad.agree ? ' aria-invalid="true" aria-describedby="agree-err"' : ''}>
      <span class="check-box" aria-hidden="true">${ICON.check}</span>
      <span class="check-text">I have read this promise and I agree to it.<small>${esc(cost)} to replace.</small></span>
    </label>
    ${W.bad.agree ? `<p class="field-err" id="agree-err" role="alert">${ICON.alert}${esc(W.bad.agree)}</p>` : ''}
    <p class="privacy">${ICON.lock}<span>Only you and the teachers can see your signature. The drawing is deleted ${KEEP_DAYS} days after you return everything.</span></p>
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

function sentView() {
  const s = W.sent;
  return `<section class="sent" id="sent" tabindex="-1" aria-labelledby="sent-h">
    ${s.signed ? `<div class="sent-sign">${s.signed.d ? signatureSvg(s.signed.d, { label: 'Your signature', write: true }) : `<p class="sent-typed">${esc(s.signed.name)}</p>`}
      <p>Signed by ${esc(s.signed.name)}, ${fmtDate(s.signed.on)}</p></div>` : `<div class="sent-mark" aria-hidden="true">${ICON.check}</div>`}
    <h1 class="display" id="sent-h">Your request is in!</h1>
    <p class="lead">Request ${esc(s.id)}: you asked for <b>${esc(listJoin(s.codes))}</b> until <b>${fmtDate(s.due)}</b>.</p>
    <ol class="journey-steps">
      <li><b>Wait for a teacher to approve it</b><span>Look in <a href="#/my-request">My Request</a> any time.</span></li>
      <li><b>Collect it from the instrument store</b><span>${s.signed ? 'The teacher already has your signature.' : "You'll sign for it there."}</span></li>
      <li><b>Pay ${money(s.fee)} once</b><span>No other charges.</span></li>
      <li><b>Return it by ${fmtDate(s.due)}</b><span>A teacher checks it and signs it in.</span></li>
    </ol>
    <div class="sent-actions">
      <a class="btn primary lg" href="#/my-request" data-action="reset">Check my request</a>
      <a class="btn ghost lg" href="#/" data-action="reset">Back to home</a>
    </div>
  </section>`;
}

/* ---------------------------------------------------------------- checks */

const plain = (name) => String(name || '').trim().replace(/\s+/g, ' ').toUpperCase();

function check(step, m) {
  const v = W.v;
  const bad = {};
  if (step === 1) {
    v.codes = v.codes.filter((c) => m.byCode[c] && m.byCode[c].state === 'Available');
    if (!v.codes.length) bad.codes = 'Tap an instrument to choose it.';
  }
  if (step === 2 && !dueOptions(m.today).some((o) => o.value === v.due)) bad.due = 'Tap a month.';
  if (step === 3) {
    const S = W.sign;
    if (S.typing) { if (plain(S.name) !== plain(store.me && store.me.name)) bad.name = 'Type your full name exactly as it is on the slip.'; }
    else if (!isSigned(S.d)) bad.sign = S.d ? 'That is very short. Please sign your full signature.' : 'Sign in the box first.';
    if (!S.agree) bad.agree = 'Tick this to agree to the promise.';
  }
  return bad;
}

/** Goes to the first problem on the page: its field, or the message when there is no field. */
function focusFirstProblem() {
  const msg = $('#view .field-err');
  if (!msg) return;
  const input = msg.id && $(`#view [aria-describedby~="${msg.id}"]`);
  if (!input) msg.setAttribute('tabindex', '-1');
  (input || msg).focus();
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
  const S = W.sign;
  const due = dueOptions(m.today).find((o) => o.value === v.due);
  try {
    const j = await call('me/request', {
      codes: v.codes.join(','), due_month: v.due, remark: v.remark.trim(),
      terms: PROMISE.version, agree: S.agree ? '1' : '0', signature: S.typing ? '' : S.d, typed_name: S.typing ? S.name.trim() : '',
    });
    if (j.ok) {
      // Say "signed" only when the database says it kept the signature.
      W.sent = {
        id: j.loan_id, due: j.due_date || due.iso, codes: [...v.codes], fee: due.fee,
        signed: j.signed ? { d: S.typing ? '' : S.d, name: store.me.name, on: m.today } : null,
      };
      loadData();
    } else {
      W.error = j.message || 'The request was not accepted.';
      W.errorFix = /promise|signature|tick/i.test(W.error) ? null : /instrument|out on loan|cannot be lent|hold/i.test(W.error) ? 1 : /month/i.test(W.error) ? 2 : null;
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
  Object.assign(W, { step: 1, v: blank(), sign: unsigned(), bad: {}, error: null, errorFix: null, sent: null, sec: 'all', usedCode: null });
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
    if (loading(store)) return pageHead('Borrow an instrument') + skeleton(3);
    if (!m) return pageHead('Borrow an instrument') + dataNotice(store);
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
  mount(view) {
    const pad = $('#sign-pad', view);
    if (!pad) return;
    startPad(pad, W.sign.d, (d) => {
      W.sign.d = d;
      $('#sign-clear').hidden = false;
      const err = $('#sign-err');
      if (W.bad.sign && isSigned(d)) { delete W.bad.sign; if (err) err.remove(); pad.parentElement.classList.remove('bad'); }
    });
  },
  onInput(e) {
    const { name, value } = e.target;
    if (name === 'remark') W.v.remark = value;
    if (name === 'name') W.sign.name = value;
  },
  onChange(e) {
    if (e.target.name !== 'agree') return;
    W.sign.agree = e.target.checked;
    if (!W.bad.agree || !e.target.checked) return;
    delete W.bad.agree;
    e.target.removeAttribute('aria-invalid');
    e.target.removeAttribute('aria-describedby');
    $('#agree-err').remove();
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
    if (action === 'sign-clear') { W.sign.d = ''; delete W.bad.sign; redraw(); const pad = $('#sign-pad'); if (pad) pad.scrollIntoView({ block: 'nearest' }); }
    if (action === 'sign-how') {
      W.sign = { ...W.sign, typing: !W.sign.typing };
      delete W.bad.sign;
      delete W.bad.name;
      redraw();
      const to = W.sign.typing ? $('#b-name') : $('[data-action="sign-how"]');
      if (to) to.focus();
    }
    if (action === 'pick') {
      const c = el.dataset.code;
      const k = W.v.codes.indexOf(c);
      if (k >= 0) W.v.codes.splice(k, 1);
      else if (W.v.codes.length < LIMIT) W.v.codes.push(c);
      delete W.bad.codes;
      W.sign = unsigned();
      redraw();
      const again = $(`#view [data-code="${CSS.escape(c)}"]`);
      if (again) again.focus();
    }
    if (action === 'due') {
      W.v.due = el.dataset.due;
      W.sign = unsigned();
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
