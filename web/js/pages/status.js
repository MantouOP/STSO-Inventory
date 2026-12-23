/* My Request: the signed-in member's own requests (the "requests" of
   POST me/data, docs/LOGIN_API.md), each with a plain-language status and a
   four-stage tracker with dates. DuitNow receipts go to POST me/payment-proof.
   The receipt picture is shrunk as soon as it is chosen and kept here (S.pic),
   so a redraw never loses it; the student sees a thumbnail before sending. */

import { esc, ICON, money, sectionIcon, plural, $, toast } from '../ui.js';
import { FEE, fmtDate, monthsBetween, todayMYT, daysBetween, returnEvent } from '../rules.js';
import { store, call, loadData } from '../api.js';
import { groupRequests } from '../model.js';
import { pageHead, dataNotice, skeleton, loading } from '../pieces.js';
import { redraw } from '../redraw.js';
import { promiseBlock } from '../promise.js';
import { signatureSvg } from '../sign.js';

const S = { uploading: null, uploadMsg: {}, seen: null, pic: {}, ref: {}, signed: {}, lang: 'en' };

const STAGES = ['Sent', 'Approved', 'Collected', 'Returned'];
const dayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const short = (iso) => (iso ? dayFmt.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)) : '');

/** The reference to type in the bank app: letters and digits only, which every bank accepts. */
export const payRef = (loanId) => `STSO${loanId}`;

/** What a loan item's state means for the student, in plain words. */
function explain(it, fee) {
  const due = fmtDate(it.due_date);
  switch (it.item_state) {
    case 'Pending': return { stage: 1, tone: 'wait', title: 'Waiting for a teacher', text: "A teacher will look at your request soon. You don't need to do anything yet." };
    case 'Approved': return { stage: 2, tone: 'go', title: 'Approved! Go and collect it', text: `Collect it from the instrument store. The fee is ${money(fee)} per request.` };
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
          </div>
        </div>
      </div>
    </div>
  </details>`;
}

/** What the student signed for this request. Fetched from me/signature only when they ask to see it. */
function signedBox(lid) {
  const s = S.signed[lid];
  const open = !!(s && s.open);
  const button = `<button class="link-btn" type="button" data-action="signed" data-loan="${esc(lid)}" aria-expanded="${open}" aria-controls="signed-${esc(lid)}">${open ? 'Hide what you signed' : 'What you signed'}</button>`;
  if (!open) return button;
  let body = '<p class="quiet" role="status"><span class="spinner" aria-hidden="true"></span> Getting it…</p>';
  if (s.error) body = `<p class="req-text">${esc(s.error)}</p>`;
  if (s.data) {
    const a = s.data;
    const lines = { en: a.terms.en.split('\n'), ms: a.terms.ms.split('\n') };
    const drawn = a.signature ? signatureSvg(a.signature, { label: 'Your signature' })
      : a.how === 'Typed' ? `<p class="sent-typed">${esc(a.signed_name)}</p>`
        : `<p class="req-text">Your drawing was deleted on ${fmtDate(a.erased_on)}, as promised. The rest is kept with the loan.</p>`;
    body = `<ul class="signed-items">${a.items.map((i) => `<li><b>${esc(i.instrument_code)}</b> ${money(i.price_rm)} if lost or damaged</li>`).join('')}
        <li>Return by <b>${fmtDate(a.due_date)}</b>. Rental fee <b>${money(a.fee_rm)}</b>.</li></ul>
      ${promiseBlock(S.lang, { lines, id: `promise-${lid}`, title: ['What you promised', 'Janji anda'], data: ` data-loan="${esc(lid)}"` })}
      <div class="sent-sign">${drawn}<p>Signed by ${esc(a.signed_name)}, ${fmtDate(a.signed_at.slice(0, 10))}</p></div>`;
  }
  return `${button}<div class="signed-box" id="signed-${esc(lid)}">${body}</div>`;
}

function loanCard(items) {
  const first = items[0];
  const months = Math.floor(monthsBetween(first.due_date, first.decision_date || first.request_date));
  const fee = first.fee_paid_rm || first.fee_due_rm || FEE(months);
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
        ${e.text ? `<p class="req-text">${e.text}</p>` : ''}
        ${tracker(e.stage, e.tone, it)}
        ${['Approved', 'Out'].includes(it.item_state) ? `<button class="btn small cal-btn" type="button" data-action="calendar" data-loan="${esc(it.loan_id)}" data-code="${esc(it.instrument_code)}" data-due="${esc(it.due_date)}">${ICON.clock}Add return date to calendar</button>` : ''}
      </div>`;
    }).join('')}
    ${first.fee_paid_rm ? `<p class="req-paid">${ICON.check}Rental fee of ${money(first.fee_paid_rm)} paid</p>` : duitNowBox(first, fee)}
    <div class="req-signed">${signedBox(first.loan_id)}</div>
  </article>`;
}

function results() {
  // Upload problems belong to the answer they were about: a fresh load clears them.
  if (store.at !== S.seen) { S.seen = store.at; S.uploadMsg = {}; }
  const { open, past } = groupRequests(store.requests);
  const busy = store.busy || S.uploading;
  // Straight after sending a request the list is still the old one: never say "none" while asking.
  const asking = store.busy && !open.length;
  return `<section class="results" id="results" tabindex="-1" aria-labelledby="res-h">
    <div class="results-head">
      <h2 class="section-title" id="res-h">${open.length ? 'Open now' : asking ? 'Checking your requests' : past.length ? 'Nothing open' : 'No requests yet'}</h2>
      <button class="link-btn" type="button" id="refresh-status" data-action="refresh-status"${busy ? ' disabled' : ''}>${store.busy ? 'Checking…' : 'Refresh status'}</button>
    </div>
    ${asking ? skeleton(1, 'tall') : !open.length && !past.length ? `<div class="empty-state">${ICON.note}<p>You haven't sent any requests yet.</p><a class="btn primary lg" href="#/borrow">Borrow an instrument</a></div>` : ''}
    ${open.map(loanCard).join('')}
    ${past.length ? `<details class="past"><summary>Earlier requests (${past.length})</summary>${past.map(loanCard).join('')}</details>` : ''}
  </section>`;
}

export default {
  title: () => 'My Request',
  enter() {
    if (store.m) loadData(); // show the latest status each visit
  },
  reset() { Object.assign(S, { uploading: null, uploadMsg: {}, seen: null, pic: {}, ref: {}, signed: {}, lang: 'en' }); },
  /* Choosing a picture: shrink it now and keep it, so redraws can't lose it. */
  async onChange(e) {
    const input = e.target;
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
    if (e.target.id && e.target.id.startsWith('proof-ref-')) S.ref[e.target.dataset.loan] = e.target.value;
  },
  render() {
    const head = pageHead('My Request', 'Everything you have asked to borrow, newest first.');
    if (loading(store)) return head + skeleton(1, 'tall');
    return `${head}${dataNotice(store)}${store.m ? results() : ''}`;
  },
  async onAction(action, el) {
    if (S.uploading) return;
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
    if (action === 'signed' && el) {
      const lid = el.dataset.loan;
      const s = S.signed[lid] || (S.signed[lid] = {});
      s.open = !s.open;
      const load = s.open && !s.data;
      if (load) s.error = null;
      const show = () => { redraw(); const b = $(`[data-action="signed"][data-loan="${lid}"]`); if (b) b.focus({ preventScroll: true }); };
      show();
      if (!load) return;
      try {
        const j = await call('me/signature', { loan_id: lid });
        if (j.ok) s.data = j;
        else s.error = j.httpStatus === 404 ? 'You did not sign this one on the website. Ask a teacher if you signed a paper form.' : j.message;
      } catch (err) {
        if (err.auth) return; // main.js shows Sign in
        s.error = 'Could not get it. Check your internet, then try again.';
      }
      show();
      return;
    }
    if (action === 'lang' && el) {
      S.lang = el.dataset.lang;
      redraw();
      const b = $(`.promise [data-lang="${S.lang}"][data-loan="${el.dataset.loan}"]`);
      if (b) b.focus({ preventScroll: true });
      return;
    }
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
