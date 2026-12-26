/* My Request: the signed-in member's own requests (the "requests" of
   POST me/data, docs/LOGIN_API.md), each with a plain-language status and a
   four-stage tracker with dates. DuitNow receipts go to POST me/payment-proof.
   The receipt picture is shrunk as soon as it is chosen and kept here (S.pic),
   so a redraw never loses it; the student sees a thumbnail before sending.
   #/my-request/137/sign is where a parent or guardian signs request 137 later
   (POST me/parent-signature). A request that no teacher has answered yet can be
   withdrawn (POST me/withdraw), after a question in its own card. */

import { esc, ICON, money, listJoin, sectionIcon, plural, $, toast } from '../ui.js';
import { FEE, fmtDate, monthsBetween, todayMYT, daysBetween, returnEvent } from '../rules.js';
import { store, call, loadData } from '../api.js';
import { groupRequests } from '../model.js';
import { pageHead, dataNotice, skeleton, loading, openSlip, slipCard, slipPrices, waitsForParent, focusFirstProblem } from '../pieces.js';
import { redraw } from '../redraw.js';
import { agreementBlock } from '../agreement.js';
import { unsigned, parentForm, signPrivacy, checkSigned, parentFields, startPads, signInput, signAction } from '../signform.js';

const S = { uploading: null, uploadMsg: {}, seen: null, pic: {}, ref: {}, thanks: null };
/* Withdrawing: the request that the question is about, whether it is being sent, what went wrong
   ({ id, text }) and what is gone ({ id, codes }). */
const nothing = () => ({ ask: null, busy: false, problem: null, gone: null });
const Q = nothing();

const STAGES = ['Sent', 'Approved', 'Collected', 'Returned'];
const dayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const short = (iso) => (iso ? dayFmt.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)) : '');

/** The reference to type in the bank app: letters and digits only, which every bank accepts. */
export const payRef = (loanId) => `STSO${loanId}`;

/* ---------------------------------------------------------------- a parent or guardian signs later */

const P = { id: null, slip: null, error: null, lang: 'en', parent: unsigned(), sending: false, failed: null };
const signingFor = () => (/^#\/my-request\/(\d+)\/sign$/.exec(location.hash) || [])[1] || null;

async function openParent(id) {
  Object.assign(P, { id, slip: null, error: null, parent: unsigned(), sending: false, failed: null });
  try {
    const slip = await call('me/signature', { loan_id: id });
    if (P.id !== id) return;
    if (slip.ok) P.slip = slip; else P.error = slip.message;
  } catch (err) {
    if (err.auth) return; // main.js shows Sign in
    P.error = 'Could not get this request. Check your internet, then try again.';
  }
  redraw();
}

function parentView() {
  const head = (lead) => `<a class="back-link" href="#/my-request">${ICON.back}My Request</a>${pageHead('A parent or guardian signs', lead)}`;
  if (P.error) return `${head('')}<div class="notice bad" role="alert">${ICON.alert}<p>${esc(P.error)}</p><button class="btn small" type="button" data-action="parent-again">${ICON.refresh}Try again</button></div>`;
  const { slip } = P;
  if (!slip) return head('') + skeleton(2, 'tall');
  if (!waitsForParent(slip)) return `${head('')}<div class="notice ok">${ICON.check}<p><b>Nothing to sign.</b> Request ${esc(slip.loan_id)} does not need a parent or guardian any more.</p></div>`;
  const cost = listJoin(slip.items.map((i) => `${money(i.price_rm)} for ${i.instrument_code}`));
  return `${head(`Please read this, then sign for <b>${esc(slip.name)}</b>.`)}
    <form class="wizard-card" novalidate autocomplete="off">
      <div class="wizard-body">
        ${slipCard([
          ['Name', `<b>${esc(slip.name)}</b>${slip.class_name ? `, ${esc(slip.class_name)}` : ''}`],
          [slip.items.length > 1 ? 'Instruments' : 'Instrument', slip.items.map((i) => `<b>${esc(i.instrument_code)}</b> <span class="quiet">${esc(i.brand)}</span>`).join('<br>')],
          ['Return by', `<b>${fmtDate(slip.due_date)}</b>`],
          slipPrices(slip.items.map((i) => ({ code: i.instrument_code, price: i.price_rm }))),
        ], money(slip.fee_rm))}
        ${agreementBlock(P.lang, slip.terms)}
        <section class="parent" aria-labelledby="parent-h"><h3 id="parent-h">Your signature</h3>${parentForm(P.parent, slip.name, cost)}</section>
        ${signPrivacy()}
        ${P.failed ? `<div class="notice bad" role="alert" tabindex="-1" id="send-error">${ICON.alert}<p>${esc(P.failed)}</p></div>` : ''}
      </div>
      <div class="wizard-nav"><a class="btn ghost lg" href="#/my-request">${ICON.back}Back</a>
        <button type="submit" class="btn primary lg"${P.sending ? ' disabled aria-busy="true"' : ''}>${P.sending ? '<span class="spinner" aria-hidden="true"></span>Sending…' : 'Sign'}</button></div>
    </form>`;
}

async function sendParent() {
  const { id, slip, parent } = P;
  if (!slip || P.sending) return;
  if (!checkSigned('parent', parent, slip.name)) { redraw(); focusFirstProblem(); return; }
  Object.assign(P, { sending: true, failed: null });
  redraw();
  try {
    const j = await call('me/parent-signature', { loan_id: id, terms: slip.terms.version, ...parentFields(parent) });
    if (j.ok) {
      S.thanks = id;
      Object.assign(P, { id: null, slip: null, parent: unsigned(), sending: false });
      location.hash = '#/my-request';
      return;
    }
    P.failed = j.message || 'The signature was not accepted.';
  } catch (err) {
    P.sending = false;
    if (err.auth) return;
    P.failed = "The school database didn't answer. Try again in a minute.";
  }
  P.sending = false;
  redraw();
  const el = $('#send-error');
  if (el) el.focus();
}

/* ---------------------------------------------------------------- the list */

/** What became of an instrument while its request waits: others want it too, or it is not free any more. */
function meanwhile(it) {
  const i = store.m && store.m.byCode[it.instrument_code];
  if (!i || it.item_state !== 'Pending') return '';
  if (i.state !== 'Available') return `<b>${esc(i.code)} is not free any more.</b> Withdraw this request to ask for another one.`;
  return i.asked ? `${plural(i.asked, 'other student')} asked for it too. A teacher decides who gets it.` : '';
}

/** What a loan item's state means for the student, in plain words. */
function explain(it, fee) {
  const due = fmtDate(it.due_date);
  switch (it.item_state) {
    case 'Pending': return { stage: 1, tone: 'wait', title: 'Waiting for a teacher', text: `A teacher will look at your request soon${store.me && store.me.emails ? ', and we email you the answer' : ''}.${it.needs_parent ? '' : " You don't need to do anything yet."}` };
    case 'Approved': return { stage: 2, tone: 'go', title: it.needs_parent ? 'Approved! One more signature' : 'Approved! Go and collect it',
      text: `${it.needs_parent ? 'When a parent or guardian has signed, collect it' : 'Collect it'} from the instrument store. The fee is ${money(fee)} per request.`,
      more: "Don't need it any more? Tell a teacher, so that somebody else can have it." };
    case 'Closed': return { stage: 0, tone: 'no', title: 'Not collected', text: `It was kept for you, but nobody collected it, so others can have it now. ${it.fee_paid_rm ? 'You have paid already: talk to a teacher about the fee.' : 'There is nothing to pay.'}` };
    case 'Out': return { stage: 3, tone: 'have', title: 'You have this instrument', text: `Please bring it back by <b>${due}</b>.` };
    case 'Overdue': {
      const late = Math.max(1, daysBetween(it.due_date, todayMYT()));
      return { stage: 3, tone: 'late', title: 'Please return it now', text: `It was due on <b>${due}</b>, ${plural(late, 'day')} ago. Bring it to the instrument store as soon as you can.` };
    }
    case 'Returned': return { stage: 4, tone: 'done', title: 'Returned. Thank you!', text: it.return_date ? `Returned on ${fmtDate(it.return_date)}.` : '' };
    case 'Rejected': return { stage: 0, tone: 'no', title: 'Not approved this time', text: it.remark ? `The teacher wrote: “${esc(it.remark)}”` : 'Ask a teacher if you would like to know why.' };
    default: return { stage: 4, tone: 'done', title: 'Finished', text: '' };
  }
}

function tracker(stage, tone, it) {
  if (!stage) return '';
  const when = [it.request_date, it.decision_date, it.borrow_date, it.return_date];
  return `<ol class="tracker ${tone}" aria-label="Progress: ${STAGES[stage - 1]}">${STAGES.map((s, k) => {
    const n = k + 1;
    const date = n <= stage ? short(when[k]) : '';
    return `<li class="${n < stage ? 'done' : n === stage ? 'now' : ''}"><span class="t-dot">${n <= stage ? ICON.check : ''}</span><span class="t-label">${s}</span>${date ? `<span class="t-date">${date}</span>` : ''}</li>`;
  }).join('')}</ol>`;
}

function compressReceipt(file) {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 12 * 1024 * 1024) {
      reject(new Error('Choose a JPG or PNG up to 12 MB.'));
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Cannot resize the image on this device.'));
      let maxW = 540;
      for (const q of [0.65, 0.5, 0.38, 0.28]) {
        const scale = Math.min(1, maxW / img.width, 1200 / img.height);
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', q);
        if (dataUrl.startsWith('data:image/jpeg;base64,') && dataUrl.length <= 28000) return resolve(dataUrl);
        maxW = 420;
      }
      reject(new Error('Image is still too large after compression. Try cropping just the receipt details.'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read this image file. Please pick a PNG or JPG screenshot.'));
    };
    img.src = url;
  });
}

function receiptPicker(lid, msg) {
  const pic = S.pic[lid];
  const err = msg ? ` aria-invalid="true" aria-describedby="proof-err-${lid}"` : '';
  return `<div class="proof-pick">
    <p class="proof-label">Your receipt picture</p>
    ${pic && pic.data ? `<img class="proof-thumb" src="${pic.data}" alt="The receipt picture you chose">` : ''}
    <input class="proof-input" id="proof-file-${lid}" type="file" accept="image/jpeg,image/png" data-loan="${lid}"${err}${pic && pic.busy ? ' disabled' : ''}>
    <label class="btn proof-btn" for="proof-file-${lid}">${pic && pic.busy ? '<span class="spinner" aria-hidden="true"></span>Getting it ready…' : pic ? 'Choose a different picture' : 'Choose receipt picture'}</label>
    ${msg ? `<p class="field-err" id="proof-err-${lid}" role="alert">${ICON.alert}<span>${esc(msg)}</span></p>` : ''}
  </div>`;
}

function duitNowBox(first, fee) {
  if (first.fee_paid_rm) return '';
  if (!Number(first.fee_due_rm) || (first.status !== 'Approved' &&
      !(first.status === 'Closed' && first.proof_status))) return '';
  const lid = esc(first.loan_id);
  const ref = payRef(lid);
  const ps = first.proof_status;
  const msg = S.uploadMsg[first.loan_id];
  const busy = S.uploading === String(first.loan_id);
  const fixing = ps === 'Rejected';
  if (ps === 'Submitted') {
    return `<div class="notice ok">${ICON.check}<p><b>Receipt uploaded. Please don’t pay again.</b> Waiting for a teacher to verify your ${money(fee)} DuitNow payment.</p></div>`;
  }
  const rejected = fixing ? `<div class="notice bad">${ICON.alert}<p><b>Receipt not verified:</b> ${esc(first.proof_reject_reason || 'Please upload a clearer screenshot.')}</p></div>` : '';
  const qr = fixing ? '<p>Already paid? Send the corrected receipt. Check with a teacher before paying again.</p>'
    : `<figure class="duitnow-qr">
        <img src="assets/stso-duitnow-qr.png" alt="DuitNow QR code for SAM TET SYMPHONY" width="360" height="360" loading="lazy">
        <figcaption>
          <a class="btn small" href="assets/stso-duitnow-qr.png" download="STSO-DuitNow-QR.png">${ICON.download}Save QR to Photos</a>
          <a class="link-btn" href="assets/stso-duitnow-qr.png" target="_blank" rel="noopener">Open it bigger</a>
        </figcaption>
      </figure>`;
  return `<details class="duitnow-box"${ps || msg || busy || S.pic[lid] ? ' open' : ''}>
    <summary class="duitnow-sum">${fixing ? 'Upload a corrected receipt' : `Pay ${money(fee)} with DuitNow`}</summary>
    <div class="duitnow-body">
      ${rejected}
      <div class="duitnow-grid">
        ${qr}
        <div class="duitnow-steps">
          <p class="duitnow-amt">Rental fee: <b>${money(fee)}</b>, paid once for this request.</p>
          <ol>
            ${fixing ? '' : `<li>Paying on this phone? Tap <b>Save QR to Photos</b>, then in your bank app choose <b>Scan</b> and pick the QR from your photos.</li>
            <li>Check the name says <b>SAM TET SYMPHONY</b>. Pay only once.</li>
            <li>For the reference, type <span class="pay-ref"><code id="pay-ref-${lid}">${ref}</code><button class="link-btn" type="button" data-action="copy-ref" data-ref="${ref}" aria-label="Copy the reference ${ref}">Copy</button></span></li>`}
            <li>Take a screenshot of the receipt. Keep the amount, date and reference; crop out your balance.</li>
          </ol>
          <div class="duitnow-form">
            ${receiptPicker(lid, msg)}
            <label for="proof-ref-${lid}">Reference you typed in the bank app</label>
            <input id="proof-ref-${lid}" data-loan="${lid}" maxlength="120" value="${esc(S.ref[lid] ?? ref)}" autocomplete="off" spellcheck="false">
            <button class="btn primary" type="button" data-action="upload-proof" data-loan="${lid}" data-amount="${esc(fee)}"${busy || (S.pic[lid] && S.pic[lid].busy) ? ' disabled aria-busy="true"' : ''}>
              ${busy ? '<span class="spinner" aria-hidden="true"></span>Sending…' : 'Send receipt to the teacher'}
            </button>
            <p class="privacy">${ICON.lock}<span>Only you and the teachers can see this picture. STSO keeps it with your loan slip permanently.</span></p>
          </div>
        </div>
      </div>
    </div>
  </details>`;
}

function loanCard(items) {
  const first = items[0];
  const months = Math.floor(monthsBetween(first.due_date, first.decision_date || first.request_date));
  const fee = first.fee_paid_rm || first.fee_due_rm || FEE(months);
  const lid = esc(first.loan_id);
  const parent = items.some((it) => it.needs_parent)
    ? `<div class="notice">${ICON.user}<p><b>A parent or guardian still has to sign.</b> They can sign here, or on the printed slip.</p><a class="btn" href="#/my-request/${lid}/sign">Sign here</a></div>`
    : S.thanks === String(first.loan_id) ? `<div class="notice ok" role="status">${ICON.check}<p><b>Signed. Thank you!</b> The teachers can see it too.</p></div>` : '';
  return `<article class="req-card">
    <header class="req-head">
      <p class="req-id">Request ${esc(first.loan_id)}</p>
      <p class="req-when">Sent ${fmtDate(first.request_date)}, return by ${fmtDate(first.due_date)}</p>
    </header>
    ${items.map((it) => {
      const e = explain(it, fee);
      return `<div class="req-item tone-${e.tone}">
        <div class="req-inst"><span class="tile-icon">${sectionIcon(it.section_name)}</span><div><p class="req-code">${esc(it.instrument_code)}</p><p class="quiet">${esc(it.brand)}</p></div></div>
        <p class="req-state">${e.title}</p>
        ${[e.text, e.more, meanwhile(it)].filter(Boolean).map((words) => `<p class="req-text">${words}</p>`).join('')}
        ${tracker(e.stage, e.tone, it)}
        ${['Approved', 'Out'].includes(it.item_state) ? `<button class="btn small cal-btn" type="button" data-action="calendar" data-loan="${esc(it.loan_id)}" data-code="${esc(it.instrument_code)}" data-due="${esc(it.due_date)}">${ICON.clock}Add return date to calendar</button>` : ''}
      </div>`;
    }).join('')}
    ${parent}
    ${first.fee_paid_rm ? `<p class="req-paid">${ICON.check}<span>Rental fee of ${money(first.fee_paid_rm)} paid${first.proof_status === 'Verified' ? '. Your receipt is on the slip.' : ''}</span></p>` : duitNowBox(first, fee)}
    ${withdrawal(first, items)}
    <div class="req-slip"><button class="btn small" type="button" data-action="slip" data-loan="${lid}">${ICON.print}See or print the slip</button>
      ${first.status === 'Pending' && Q.ask !== String(first.loan_id) ? `<button class="btn small" type="button" data-action="withdraw" data-loan="${lid}">Withdraw this request</button>` : ''}</div>
  </article>`;
}

const problemNote = () => `<div class="notice bad" id="req-problem" role="alert" tabindex="-1">${ICON.alert}<p>${esc(Q.problem.text)}</p></div>`;

/** The question before a request is withdrawn, and what went wrong. */
function withdrawal(first, items) {
  const id = String(first.loan_id);
  const problem = Q.problem && Q.problem.id === id ? problemNote() : '';
  if (Q.ask !== id || first.status !== 'Pending') return problem;
  const them = items.length > 1 ? 'them' : 'it';
  return `<div class="notice req-ask" id="req-ask" role="group" aria-labelledby="req-ask-q" tabindex="-1">${ICON.alert}
    <p id="req-ask-q"><b>Withdraw request ${esc(id)}?</b> No teacher answers it then, and it is deleted with its signatures. If you want ${them} after all, you send and sign a new request.</p>
    <div class="req-ask-acts">
      <button class="btn small primary" type="button" data-action="withdraw-yes" data-loan="${esc(id)}"${Q.busy ? ' disabled aria-busy="true"' : ''}>${Q.busy ? '<span class="spinner" aria-hidden="true"></span>Withdrawing…' : 'Withdraw it'}</button>
      <button class="btn small ghost" type="button" data-action="withdraw-no"${Q.busy ? ' disabled' : ''}>Keep it</button>
    </div></div>${problem}`;
}

async function withdraw(id) {
  if (Q.busy) return;
  Object.assign(Q, { busy: true, problem: null });
  redraw();
  const codes = store.requests.filter((r) => String(r.loan_id) === id).map((r) => r.instrument_code);
  try {
    const j = await call('me/withdraw', { loan_id: id });
    // Our own 404: it is not there any more, because it was withdrawn a moment ago (in another tab, or the
    // answer got lost). A 404 without `ok` comes from a database that does not know this route yet.
    const ours = j.ok === false;
    if (j.ok || (ours && j.httpStatus === 404)) {
      Object.assign(Q, nothing(), { gone: { id, codes } });
      store.requests = store.requests.filter((r) => String(r.loan_id) !== id);
    } else {
      Object.assign(Q, nothing(), { problem: { id, text: (ours && j.message) || 'The request could not be withdrawn. Ask an orchestra teacher to turn it down.' } });
    }
    loadData(true); // the answer of a teacher, or that the instrument is free for others again
  } catch (err) {
    Q.busy = false;
    if (err.auth) return; // main.js shows Sign in
    Q.problem = { id, text: "The school database didn't answer. Try again in a minute." };
  }
  redraw();
  const el = Q.ask ? $('[data-action="withdraw-yes"]') : $(Q.gone ? '#req-gone' : '#req-problem'); // still asking: they can try again
  if (el) el.focus();
}

function results() {
  // Upload problems belong to the answer they were about: a fresh load clears them.
  if (store.at !== S.seen) { S.seen = store.at; S.uploadMsg = {}; }
  const { open, past } = groupRequests(store.requests);
  const busy = store.busy || S.uploading || Q.busy;
  const { gone } = Q;
  // Straight after sending a request the list is still the old one: never say "none" while asking.
  const asking = store.busy && !open.length && !gone;
  const answered = Q.problem && !open.some(([it]) => String(it.loan_id) === Q.problem.id); // its card is under "Earlier requests" now
  return `<section class="results" id="results" tabindex="-1" aria-labelledby="res-h">
    <div class="results-head">
      <h2 class="section-title" id="res-h">${open.length ? 'Open now' : asking ? 'Checking your requests' : past.length || gone ? 'Nothing open' : 'No requests yet'}</h2>
      <button class="link-btn" type="button" id="refresh-status" data-action="refresh-status"${busy ? ' disabled' : ''}>${store.busy ? 'Checking…' : 'Refresh status'}</button>
    </div>
    ${gone ? `<div class="notice ok" id="req-gone" role="status" tabindex="-1">${ICON.check}<p><b>Request ${esc(gone.id)} for ${esc(listJoin(gone.codes))} is withdrawn.</b> You can send a new one whenever you like.</p><a class="btn small" href="#/borrow">Borrow something else</a></div>` : ''}
    ${answered ? problemNote() : ''}
    ${asking ? skeleton(1, 'tall') : !open.length && !past.length && !gone ? `<div class="empty-state">${ICON.note}<p>You haven't sent any requests yet.</p><a class="btn primary lg" href="#/borrow">Borrow an instrument</a></div>` : ''}
    ${open.map(loanCard).join('')}
    ${past.length ? `<details class="past"><summary>Earlier requests (${past.length})</summary>${past.map(loanCard).join('')}</details>` : ''}
    ${mailNote(open.length)}
  </section>`;
}

/** Where the emails go, so that somebody who misses one knows where to look. */
function mailNote(any) {
  const { emails, email } = store.me || {};
  const [name, school] = String(email || '').split('@');
  return any && emails && school
    ? `<p class="mail-note">Emails about your requests go to <b><span class="${name.length < 24 ? 'nowrap' : ''}">${esc(name)}</span><wbr><span class="nowrap">@${esc(school)}</span></b>. If one does not come, look under Spam, or ask a teacher to check the address.</p>` : '';
}

export default {
  title: () => (signingFor() ? 'A parent or guardian signs' : 'My Request'),
  enter() {
    const id = signingFor();
    if (id) { S.thanks = null; openParent(id); return; }
    P.id = null;
    if (!Q.busy) Object.assign(Q, nothing());
    if (store.m) loadData(); // show the latest status each visit
  },
  reset() {
    Object.assign(S, { uploading: null, uploadMsg: {}, seen: null, pic: {}, ref: {}, thanks: null });
    Object.assign(Q, nothing());
    Object.assign(P, { id: null, slip: null, error: null, parent: unsigned(), sending: false, failed: null });
  },
  mount() { startPads(P); },
  onSubmit() { sendParent(); },
  /* Choosing a picture: shrink it now and keep it, so redraws can't lose it. */
  async onChange(e) {
    const input = e.target;
    if (signInput(input, P)) return;
    if (!input.matches('.proof-input')) return;
    const lid = input.dataset.loan;
    const file = input.files && input.files[0];
    if (!file) return;
    S.uploadMsg[lid] = null;
    S.pic[lid] = { busy: true };
    redraw();
    try {
      S.pic[lid] = { data: await compressReceipt(file) };
    } catch (err) {
      delete S.pic[lid];
      S.uploadMsg[lid] = err.message;
    }
    redraw();
    const next = S.pic[lid] ? $(`[data-action="upload-proof"][data-loan="${lid}"]`) : $(`#proof-file-${lid}`);
    if (next) next.focus();
  },
  onInput(e) {
    if (signInput(e.target, P)) return;
    if (e.target.id && e.target.id.startsWith('proof-ref-')) S.ref[e.target.dataset.loan] = e.target.value;
  },
  render() {
    if (signingFor()) return parentView();
    const head = pageHead('My Request', 'Everything you have asked to borrow, newest first.');
    if (loading(store)) return head + skeleton(1, 'tall');
    return `${head}${dataNotice(store)}${store.m ? results() : ''}`;
  },
  async onAction(action, el) {
    if (S.uploading || Q.busy) return;
    signAction(action, el, P);
    if (action === 'withdraw') { Object.assign(Q, nothing(), { ask: el.dataset.loan }); redraw(); $('#req-ask').focus(); return; }
    if (action === 'withdraw-no') { const id = Q.ask; Object.assign(Q, nothing()); redraw(); $(`[data-action="withdraw"][data-loan="${id}"]`).focus(); return; }
    if (action === 'withdraw-yes') return withdraw(el.dataset.loan);
    if (action === 'lang') { P.lang = el.dataset.lang; redraw(); $(`#view [data-lang="${P.lang}"]`).focus(); return; }
    if (action === 'parent-again') { openParent(P.id); redraw(); return; }
    if (action === 'refresh-status') { if (store.busy) return; await loadData(); const b = $('#refresh-status'); if (b) b.focus(); return; }
    if (action === 'calendar' && el) {
      const { loan, code, due } = el.dataset;
      const url = URL.createObjectURL(new Blob([returnEvent({ loanId: loan, code, due })], { type: 'text/calendar;charset=utf-8' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: `return-${code}.ics` });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      toast('Open the file to add it to your calendar');
      return;
    }
    if (action === 'slip' && el) { openSlip(el.dataset.loan); return; }
    if (action === 'copy-ref' && el) {
      const ref = el.dataset.ref;
      try { await navigator.clipboard.writeText(ref); toast(`Copied ${ref}`); }
      catch { const code = el.previousElementSibling; if (code) getSelection().selectAllChildren(code); toast(`Type ${ref} as the reference`); }
      return;
    }
    if (action === 'upload-proof' && el) {
      const loanId = el.dataset.loan;
      const amount = el.dataset.amount;
      const pic = S.pic[loanId];
      if (!pic || !pic.data) {
        S.uploadMsg[loanId] = 'Choose your receipt picture first.';
        redraw();
        const f = $(`#proof-file-${loanId}`);
        if (f) f.focus();
        return;
      }
      S.uploading = loanId;
      S.uploadMsg[loanId] = null;
      redraw();
      try {
        const j = await call('me/payment-proof', {
          loan_id: loanId,
          amount_rm: amount,
          reference_note: String(S.ref[loanId] ?? payRef(loanId)).trim(),
          receipt_data: pic.data,
        });
        if (j.ok) {
          for (const item of store.requests) {
            if (String(item.loan_id) === loanId) item.proof_status = 'Submitted';
          }
          S.uploading = null;
          delete S.pic[loanId];
          delete S.ref[loanId];
          await loadData();
          return;
        }
        S.uploadMsg[loanId] = j.message || 'Upload failed. Please try again.';
      } catch (err) {
        S.uploading = null;
        if (err.auth) return; // main.js shows Sign in
        S.uploadMsg[loanId] = (err.message || 'Upload interrupted.') + ' Check My Request before trying again.';
      }
      S.uploading = null;
      redraw();
    }
  },
};
