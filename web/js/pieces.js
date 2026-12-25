/* Building blocks used by several pages. */

import { esc, ICON, money, plural, $ } from './ui.js';
import { TZ } from './rules.js';
import { call } from './api.js';
import { loanSlip, showPaper } from './slip.js';

const stampFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });

/** Page heading: a big title and one plain sentence (trusted HTML). */
export function pageHead(title, lead = '') {
  return `<header class="page-head">
    <h1 class="display">${esc(title)}</h1>
    ${lead ? `<p class="lead">${lead}</p>` : ''}
  </header>`;
}

/** Tells people when the database is not answering, or a refresh failed. */
export function dataNotice(store) {
  const busy = store.busy ? ' disabled aria-busy="true"' : '';
  if (store.status === 'error') {
    return `<div class="notice bad" role="alert">${ICON.alert}<p><b>We can't reach the school's system right now.</b> Anything you already sent is safe. Try again in a few minutes.</p>
      <button class="btn small" type="button" data-action="retry"${busy}>${ICON.refresh}${store.busy ? 'Trying…' : 'Retry'}</button></div>`;
  }
  if (store.refreshFailed) {
    return `<div class="notice" role="status">${ICON.clock}<p>Couldn't refresh just now. Showing what we had at ${esc(stampFmt.format(store.at))}.</p>
      <button class="btn small" type="button" data-action="retry"${busy}>${ICON.refresh}${store.busy ? 'Trying…' : 'Retry'}</button></div>`;
  }
  return '';
}

/** Shimmering placeholders while data loads. */
export const skeleton = (n = 3, cls = '') => `<div class="skeleton-row ${cls}" aria-hidden="true">${'<div class="skeleton"></div>'.repeat(n)}</div>`
  + '<p class="sr-only" role="status">Loading…</p>';

export const loading = (store) => !store.m && store.status !== 'error';

/** A labelled text field (label and help are trusted HTML), with its problem under it. */
export function field(id, name, label, help, input, err) {
  return `<div class="field${err ? ' bad' : ''}">
    <label for="${id}">${label}</label>
    ${help ? `<p class="help" id="${id}-help">${help}</p>` : ''}
    ${input.replace('<input', `<input type="text" id="${id}" name="${name}" aria-describedby="${help ? `${id}-help` : ''}${err ? ` ${id}-err` : ''}"${err ? ' aria-invalid="true"' : ''}`)}
    ${err ? `<p class="field-err" id="${id}-err">${ICON.alert}${esc(err)}</p>` : ''}
  </div>`;
}

/** Goes to the first problem on the page: its field, or the message when there is no field. */
export function focusFirstProblem() {
  const msg = $('#view .field-err');
  if (!msg) return;
  const at = msg.id && $(`#view [aria-describedby~="${msg.id}"]`);
  const input = at && at.matches('fieldset') ? $('input', at) : at;
  if (!input) msg.setAttribute('tabindex', '-1');
  (input || msg).focus();
}

/** The borrowing slip on the screen. rows: [[label, value, change button], ...] (trusted HTML) */
export const slipCard = (rows, fee) => `<div class="slip">
    <div class="slip-head"><p class="slip-title">Borrowing slip</p><p class="slip-sub">Sam Tet Symphony Orchestra</p></div>
    <dl>
      ${rows.filter(Boolean).map(([label, value, change = '']) => `<div class="slip-row"><dt>${label}</dt><dd>${value}</dd><dd class="slip-edit">${change}</dd></div>`).join('')}
    </dl>
    <div class="slip-fee"><span>Rental fee, paid once after approval</span><b>${fee}</b></div>
  </div>`;
/** What each instrument costs when it is lost or damaged. items: [{ code, price }, ...] */
export const slipPrices = (items) => ['If lost or damaged', items.map((i) => `<b>${money(i.price)}</b>${items.length > 1 ? ` <span class="quiet">${esc(i.code)}</span>` : ''}`).join('<br>')];

/** A parent or guardian still has to sign this slip (docs/LOGIN_API.md, me/signature). */
export const waitsForParent = (slip) => !!slip.signed_at && !slip.adult && !slip.parent_signed_at
  && ['Pending', 'Approved'].includes(slip.status) && slip.items.some((i) => !i.borrow_date && !i.not_collected);

/** Others who wait for an answer about the same instrument. Who they are is nobody's business here. */
export const askedBy = (n) => `${plural(n, 'student has', 'students have')} asked for it`;

/** Opens the printed slip of one of the student's own requests, with a Print button. */
export function openSlip(loanId) {
  return showPaper(`Loan slip STSO${loanId}`, async () => {
    const slip = await call('me/signature', { loan_id: loanId }).catch((err) => {
      throw err.auth ? err : new Error('Could not get your slip. Check your internet, then try again.');
    });
    if (!slip.ok) throw new Error(slip.message || 'Could not get your slip. Try again in a few minutes.');
    const note = !['Pending', 'Approved'].includes(slip.status) ? '' // over: nothing to sign any more
      : !slip.signed_at ? 'You did not sign this one on the website. Print it, sign it, and give it to a teacher.'
      : waitsForParent(slip) ? 'A parent or guardian still has to sign, here or in My Request.' : '';
    return { pages: loanSlip(slip), note };
  });
}
