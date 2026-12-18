/* Building blocks used by several pages. */

import { esc, ICON } from './ui.js';
import { TZ } from './rules.js';

const stampFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });

/** Page heading: small gold label, big title, one plain sentence. */
export function pageHead(eyebrow, title, lead = '') {
  return `<header class="page-head">
    ${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}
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
