/* My Request: a member types their name, class and IC last 4 digits and sees
   only their own requests (POST status in sql/09_rest_api.sql), each with a
   plain-language status and a four-stage tracker. */

import { esc, ICON, money, sectionIcon, plural, $ } from '../ui.js';
import { FEE, fmtDate, monthsBetween, todayMYT, daysBetween } from '../rules.js';
import { postForm, rememberMe, recallMe } from '../api.js';
import { saveSession } from '../ui.js';
import { pageHead } from '../pieces.js';
import { redraw } from '../redraw.js';

const S = { v: recallMe(), bad: {}, busy: false, result: null, error: null, autoTried: false };

const STAGES = ['Sent', 'Approved', 'Collected', 'Returned'];

/** What a loan item's state means for the student, in plain words. */
function explain(it, fee) {
  const due = fmtDate(it.due_date);
  switch (it.item_state) {
    case 'Pending': return { stage: 1, tone: 'wait', title: 'Waiting for a teacher', text: "A teacher will look at your request soon. You don't need to do anything yet." };
    case 'Approved': return { stage: 2, tone: 'go', title: 'Approved! Go and collect it', text: `Collect it from the instrument store and sign for it. Pay ${money(fee)} once.` };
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

function loanCard(items) {
  const first = items[0];
  const months = Math.floor(monthsBetween(first.due_date, first.decision_date || first.request_date));
  const fee = first.fee_paid_rm || FEE(months);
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
    ${first.fee_paid_rm ? `<p class="req-paid">${ICON.check}Rental fee of ${money(first.fee_paid_rm)} paid</p>` : ''}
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
      <button class="link-btn" type="button" data-action="forget">Not you? Clear</button>
    </div>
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
  onAction(action) {
    if (action === 'forget') {
      saveSession('stso-me', null);
      Object.assign(S, { v: { name: '', cls: '', ic4: '' }, result: null, error: null, bad: {} });
      redraw();
      const el = $('#s-name');
      if (el) el.focus();
    }
  },
  onSubmit() { if (!S.busy) lookup(); },
};
