/* One instrument (#/i/Violin-7): where the QR label on a case leads.
   Members see what it is and whether it is free. Committee members also see
   who has had it, from the loan register that already comes with their data. */

import { esc, ICON, sectionIcon } from '../ui.js';
import { fmtDate } from '../rules.js';
import { store as data } from '../api.js';
import { dataNotice, skeleton, loading, askedBy } from '../pieces.js';
import { sectionHref, pluralSection } from '../stagebox.js';
import { stateLine } from './instruments.js';
import { openLabel } from '../labels.js';

/** The instrument's past loans, newest first (only collected ones: a rejected request never left the store). */
export function story(loans, code) {
  return loans.filter((l) => l.code === code && l.borrow).sort((a, b) => b.borrow.localeCompare(a.borrow));
}

function history(m, i) {
  const list = story(m.loans, i.code);
  const club = i.club ? `<li class="is-now"><b>${esc(i.club)}, another club</b><span>Since ${fmtDate(i.borrow)}, due back ${fmtDate(i.due)}</span></li>` : '';
  return `<section aria-labelledby="story-h"><h2 class="section-title" id="story-h">Who has had it</h2>
    ${club || list.length ? `<ol class="story">${club}${list.map((l) => `<li${l.ret ? '' : ' class="is-now"'}><b>${esc(l.member)}, ${esc(l.cls)}</b>
      <span>${l.ret ? `${fmtDate(l.borrow)} to ${fmtDate(l.ret)}` : `Since ${fmtDate(l.borrow)}, due back ${fmtDate(l.due)}`}</span>
      ${l.remark ? `<span>Note: ${esc(l.remark)}</span>` : ''}</li>`).join('')}</ol>` : '<p class="quiet">Nobody has borrowed it on this system yet.</p>'}
  </section>`;
}

export default {
  title: ({ parts }) => parts[0] || 'Instrument',
  render({ store, parts }) {
    const m = store.m;
    const code = parts[0] || '';
    if (loading(store)) return skeleton(1, 'tall');
    if (!m) return dataNotice(store);
    const i = m.byCode[code] || m.instruments.find((x) => x.code.toLowerCase() === code.toLowerCase());
    if (!i) {
      return `<h1 class="display">We don't have “${esc(code)}”</h1><p class="lead">The label may be old or damaged. Look for the number on the case instead.</p>
        <p class="one-acts"><a class="btn primary lg" href="#/instruments">See all instruments</a></p>`;
    }
    const own = store.requests.filter((r) => r.instrument_code === i.code);
    const mine = own.find((r) => ['Approved', 'Out', 'Overdue'].includes(r.item_state));
    const waits = !mine && own.some((r) => r.item_state === 'Pending');
    const facts = [['Section', `<a href="${sectionHref(i.section)}">${esc(i.section)}</a>`], ['Make', esc(i.brand)], ['Condition', esc(i.condition)], ...(i.remark ? [['Note', esc(i.remark)]] : [])];
    return `<a class="back-link" href="${sectionHref(i.section)}">${ICON.back}${esc(pluralSection(i.section))}</a>
      ${dataNotice(store)}
      <div class="one">
        <div class="one-tag" aria-hidden="true"><p class="one-sec">${esc(i.section)}${sectionIcon(i.section)}</p><p class="one-no${String(i.no).length > 1 ? ' long' : ''}">${esc(i.no)}</p></div>
        <div>
          <h1 class="display">${esc(i.code)}</h1>
          <p class="lead">${mine ? `<b>You have this one.</b> Bring it back by ${fmtDate(mine.due_date)}.` : stateLine(i)}</p>
          ${i.stays && !mine ? '<p>Students play it at practice, but cannot borrow it.</p>' : ''}
          ${waits ? '<p>You have asked for it. A teacher has not answered yet.</p>' : ''}
          ${i.free && i.asked ? `<p>${askedBy(i.asked)}${waits ? ' too' : ''}. A teacher decides who gets it.</p>` : ''}
          <div class="one-acts">
            ${mine || waits ? '<a class="btn primary lg" href="#/my-request">Open my request</a>'
    : i.free ? `<a class="btn primary lg" href="#/borrow?code=${encodeURIComponent(i.code)}">Borrow this ${esc(i.section.toLowerCase())}</a>`
      : i.stays ? '<a class="btn lg" href="#/borrow">See what you can borrow</a>' : `<a class="btn lg" href="${sectionHref(i.section)}">See other ${esc(pluralSection(i.section).toLowerCase())}</a>`}
            ${store.me && store.me.committee && i.state !== 'Written off' ? `<button class="btn lg ghost" type="button" data-action="label" data-code="${esc(i.code)}">${ICON.tag}Print its label</button>` : ''}
          </div>
          <dl class="one-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
          ${m.full && data.me && data.me.committee ? history(m, i) : ''}
        </div>
      </div>`;
  },
  onAction(action, el) { if (action === 'label') openLabel(data.m.byCode[el.dataset.code]); },
};
