/* My Request: a member types their name, class and IC last 4 digits and sees
   only their own requests (POST status in sql/09_rest_api.sql), each with a
   plain-language status and a four-stage tracker. */

import { esc, ICON, money, sectionIcon, plural, $ } from '../ui.js';
import { FEE, fmtDate, monthsBetween, todayMYT, daysBetween } from '../rules.js';
import { postForm, rememberMe, recallMe } from '../api.js';
import { saveSession } from '../ui.js';
import { pageHead } from '../pieces.js';
import { redraw } from '../redraw.js';

const S = { v: recallMe(), bad: {}, busy: false, result: null, error: null, autoTried: false, uploading: null, uploadMsg: {} };

const STAGES = ['Sent', 'Approved', 'Collected', 'Returned'];

/** What a loan item's state means for the student, in plain words. */
function explain(it, fee) {
  const due = fmtDate(it.due_date);
  switch (it.item_state) {
    case 'Pending': return { stage: 1, tone: 'wait', title: 'Waiting for a teacher', text: "A teacher will look at your request soon. You don't need to do anything yet." };
    case 'Approved': return { stage: 2, tone: 'go', title: 'Approved! Go and collect it', text: `Collect it from the instrument store and sign for it. The fee is ${money(fee)} per request.` };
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

function tracker(stage, tone) {
  if (!stage) return '';
  return `<ol class="tracker ${tone}" aria-label="Progress: ${STAGES[stage - 1]}">${STAGES.map((s, k) => {
    const n = k + 1;
    return `<li class="${n < stage ? 'done' : n === stage ? 'now' : ''}"><span class="t-dot">${n <= stage ? ICON.check : ''}</span><span class="t-label">${s}</span></li>`;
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

function duitNowBox(first, fee) {
  if (first.fee_paid_rm) return '';
  if (!Number(first.fee_due_rm) || (first.status !== 'Approved' &&
      !(first.status === 'Closed' && first.proof_status))) return '';
  const lid = esc(first.loan_id);
  const ps = first.proof_status;
  const msg = S.uploadMsg[first.loan_id];
  const busy = S.uploading === String(first.loan_id);
  let statusBadge = '';
  if (ps === 'Submitted') {
    return `<div class="notice ok">${ICON.check}<p><b>Receipt uploaded. Please don’t pay again.</b> Waiting for a teacher to verify your ${money(fee)} DuitNow payment.</p></div>`;
  } else if (ps === 'Rejected') {
    statusBadge = `<div class="notice bad">${ICON.alert}<p><b>Receipt not verified:</b> ${esc(first.proof_reject_reason || 'Please upload a clearer screenshot.')}</p></div>`;
  }
  return `<details class="duitnow-box"${ps || msg || busy ? ' open' : ''}>
    <summary class="duitnow-sum">${ps === 'Rejected' ? 'Upload a corrected receipt' : `Pay ${money(fee)} via STSO DuitNow QR`}</summary>
    <div class="duitnow-body">
      ${statusBadge}
      <div class="duitnow-grid">
        ${ps === 'Rejected' ? '<p>Already paid? Send the corrected receipt. Check with a teacher before paying again.</p>' : `<a class="duitnow-qr-wrap" href="assets/stso-duitnow-qr.png" target="_blank" rel="noopener" title="Open full-size DuitNow QR">
          <img src="assets/stso-duitnow-qr.png" alt="STSO Sam Tet Symphony DuitNow QR" loading="lazy">
          <span>Tap QR to enlarge</span>
        </a>`}
        <div class="duitnow-steps">
          <p class="duitnow-amt">Rental fee: <b>${money(fee)}</b></p>
          <ol>
            ${ps === 'Rejected' ? '' : `<li>Confirm the recipient is <b>SAM TET SYMPHONY</b> in your bank app. Pay only once.</li>
            <li>Enter <b>[Your Name] [Instrument] [Date]</b> as the transfer reference, for example <code>Haziq Trumpet-1 14/12</code>.</li>`}
            <li>Keep the amount, date and reference visible. Crop out account numbers and balances.</li>
            <li>Upload the receipt below so a teacher can verify and mark it paid.</li>
          </ol>
          <div class="duitnow-form">
            <label for="proof-file-${lid}">Receipt screenshot (JPG / PNG)</label>
            <input id="proof-file-${lid}" type="file" accept="image/jpeg,image/png">
            <label for="proof-ref-${lid}">Transfer reference (optional)</label>
            <input id="proof-ref-${lid}" maxlength="120" placeholder="e.g. Haziq Trumpet-1 14/12" autocomplete="off">
            ${msg ? `<p class="field-${msg.ok ? 'ok' : 'err'}">${esc(msg.text)}</p>` : ''}
            <button class="btn primary" type="button" data-action="upload-proof" data-loan="${lid}" data-amount="${esc(fee)}"${busy ? ' disabled aria-busy="true"' : ''}>
              ${busy ? '<span class="spinner" aria-hidden="true"></span>Uploading…' : `Upload receipt ${ICON.arrow}`}
            </button>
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
  return `<article class="req-card">
    <header class="req-head">
      <p class="req-id">Request ${esc(first.loan_id)}</p>
      <p class="req-when">Sent ${fmtDate(first.request_date)} · return by ${fmtDate(first.due_date)}</p>
    </header>
    ${items.map((it) => {
      const e = explain(it, fee);
      return `<div class="req-item tone-${e.tone}">
        <div class="req-inst"><span class="tile-icon">${sectionIcon(it.section_name)}</span><div><p class="req-code">${esc(it.instrument_code)}</p><p class="quiet">${esc(it.brand)}</p></div></div>
        <p class="req-state">${e.title}</p>
        ${e.text ? `<p class="req-text">${e.text}</p>` : ''}
        ${tracker(e.stage, e.tone)}
      </div>`;
    }).join('')}
    ${first.fee_paid_rm ? `<p class="req-paid">${ICON.check}Rental fee of ${money(first.fee_paid_rm)} paid</p>` : duitNowBox(first, fee)}
  </article>`;
}

function results() {
  const r = S.result;
  if (!r) return '';
  const groups = [];
  const by = new Map();
  r.items.forEach((it) => {
    if (!by.has(it.loan_id)) { by.set(it.loan_id, []); groups.push(by.get(it.loan_id)); }
    by.get(it.loan_id).push(it);
  });
  const open = groups.filter((g) => g.some((it) => !['Returned', 'Rejected'].includes(it.item_state)));
  const past = groups.filter((g) => !open.includes(g));
  return `<section class="results" id="results" tabindex="-1" aria-labelledby="res-h">
    <div class="results-head">
      <h2 class="section-title" id="res-h">Hello, ${esc(r.name)}</h2>
      <button class="link-btn" type="button" data-action="refresh-status"${S.busy || S.uploading ? ' disabled' : ''}>${S.busy ? 'Checking…' : 'Refresh status'}</button>
      <button class="link-btn" type="button" data-action="forget"${S.busy || S.uploading ? ' disabled' : ''}>Not you? Clear</button>
    </div>
    ${S.error ? `<div class="notice bad" role="alert"><p>${esc(S.error)}</p></div>` : ''}
    ${!groups.length ? `<div class="empty-state">${ICON.note}<p>You haven't sent any requests yet.</p><a class="btn primary lg" href="#/borrow">Borrow an instrument ${ICON.arrow}</a></div>` : ''}
    ${open.map(loanCard).join('')}
    ${past.length ? `<details class="past"><summary>Earlier requests (${past.length})</summary>${past.map(loanCard).join('')}</details>` : ''}
  </section>`;
}

function form() {
  const v = S.v;
  const f = (id, name, label, input) => {
    const err = S.bad[name];
    return `<div class="field${err ? ' bad' : ''}"><label for="${id}">${label}</label>
      ${input.replace('<input', `<input id="${id}" name="${name}"${err ? ` aria-invalid="true" aria-describedby="${id}-err"` : ''}`)}
      ${err ? `<p class="field-err" id="${id}-err">${ICON.alert}${esc(err)}</p>` : ''}</div>`;
  };
  return `<form class="lookup" novalidate>
    ${f('s-name', 'name', 'Full name', `<input autocomplete="name" maxlength="80" placeholder="e.g. Lim Jia Hui" value="${esc(v.name)}">`)}
    <div class="field-pair">
      ${f('s-cls', 'cls', 'Class', `<input maxlength="20" autocomplete="off" placeholder="e.g. 4 Dedikasi" value="${esc(v.cls)}">`)}
      ${f('s-ic4', 'ic4', 'Last 4 digits of your IC', `<input inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="e.g. 0001" value="${esc(v.ic4)}" class="digits">`)}
    </div>
    ${S.error ? `<div class="notice bad" role="alert" id="lookup-error" tabindex="-1">${ICON.alert}<p>${esc(S.error)}</p></div>` : ''}
    <button class="btn primary lg wide" type="submit"${S.busy ? ' disabled aria-busy="true"' : ''}>${S.busy ? '<span class="spinner" aria-hidden="true"></span>Looking…' : `Show my requests ${ICON.arrow}`}</button>
    <p class="privacy">${ICON.lock}You'll only ever see your own requests.</p>
  </form>`;
}

async function lookup() {
  const v = S.v;
  S.bad = {};
  if (!v.name.trim()) S.bad.name = 'Type your full name.';
  if (!v.cls.trim()) S.bad.cls = 'Type your class.';
  if (!/^\d{4}$/.test(v.ic4)) S.bad.ic4 = 'Type exactly 4 numbers.';
  if (Object.keys(S.bad).length) { redraw(); const el = $('#view [aria-invalid="true"]'); if (el) el.focus(); return; }
  S.busy = true;
  S.error = null;
  redraw();
  try {
    const j = await postForm('status', { full_name: v.name.trim(), class_name: v.cls.trim(), ic4: v.ic4 });
    if (j.ok) {
      rememberMe(v);
      S.result = { name: v.name.trim(), items: j.items || [] };
    } else {
      S.result = null;
      S.error = j.message || 'No member matches those details.';
    }
  } catch (err) {
    console.warn('Status lookup failed:', err);
    S.error = "The school database isn't answering right now. Please try again in a few minutes.";
  }
  S.busy = false;
  redraw();
  const el = S.result ? $('#results') : $('#lookup-error');
  if (el) el.focus();
}

export default {
  title: () => 'My Request',
  enter() {
    // Details remembered from Borrow (this tab only) look up straight away.
    S.v = { ...recallMe(), ...(S.result ? S.v : {}) };
    if (!S.result && !S.autoTried && S.v.name && S.v.cls && /^\d{4}$/.test(S.v.ic4)) { S.autoTried = true; lookup(); }
  },
  render() {
    return `${pageHead('My Request', 'Check my request', S.result ? '' : 'Type the same details you used on the borrowing form.')}
      ${S.result ? results() : form()}`;
  },
  onInput(e) {
    const { name, value } = e.target;
    if (!(name in S.v)) return;
    S.v[name] = name === 'ic4' ? value.replace(/\D/g, '').slice(0, 4) : value;
    if (name === 'ic4' && e.target.value !== S.v.ic4) e.target.value = S.v.ic4;
    if (S.bad[name]) { delete S.bad[name]; redraw(); }
  },
  async onAction(action, el) {
    if (S.uploading || S.busy) return;
    if (action === 'refresh-status') return lookup();
    if (action === 'forget') {
      saveSession('stso-me', null);
      Object.assign(S, { v: { name: '', cls: '', ic4: '' }, result: null, error: null, bad: {}, uploadMsg: {} });
      redraw();
      const nameEl = $('#s-name');
      if (nameEl) nameEl.focus();
      return;
    }
    if (action === 'upload-proof' && el) {
      const loanId = el.dataset.loan;
      const amount = el.dataset.amount;
      const fileInput = $(`#proof-file-${loanId}`);
      const refInput = $(`#proof-ref-${loanId}`);
      const file = fileInput?.files?.[0];
      if (!file) {
        S.uploadMsg[loanId] = { ok: false, text: 'Please choose your receipt screenshot first.' };
        redraw();
        return;
      }
      S.uploading = loanId;
      S.uploadMsg[loanId] = null;
      redraw();
      try {
        const receiptData = await compressReceipt(file);
        const j = await postForm('payment-proof', {
          full_name: S.v.name.trim(),
          class_name: S.v.cls.trim(),
          ic4: S.v.ic4,
          loan_id: loanId,
          amount_rm: amount,
          reference_note: refInput?.value?.trim() || '',
          receipt_data: receiptData,
        });
        if (j.ok) {
          for (const item of S.result.items) {
            if (String(item.loan_id) === loanId) item.proof_status = 'Submitted';
          }
          S.uploadMsg[loanId] = { ok: true, text: j.message || 'Receipt uploaded!' };
          S.uploading = null;
          await lookup();
          return;
        }
        S.uploadMsg[loanId] = { ok: false, text: j.message || 'Upload failed. Please try again.' };
      } catch (err) {
        S.uploadMsg[loanId] = { ok: false, text: (err.message || 'Upload interrupted.') + ' Check My Request before trying again.' };
      }
      S.uploading = null;
      redraw();
    }
  },
  onSubmit() { if (!S.busy) lookup(); },
};
