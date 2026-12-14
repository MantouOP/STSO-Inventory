/* Instruments: first the sections (Violin, Cello, ...), then the instruments
   in one section. Free ones can be borrowed straight away. No borrower names. */

import { esc, ICON, sectionIcon, plural } from '../ui.js';
import { fmtDate } from '../rules.js';
import { pageHead, dataNotice, skeleton, loading } from '../pieces.js';

const sectionHref = (name) => `#/instruments/${encodeURIComponent(name)}`;
const pluralSection = (name) => (/s$/.test(name) || name === 'Percussion' ? name : `${name}s`);

function dots(s) {
  return `<span class="dots" aria-hidden="true">${s.items.map((i) => `<span class="dot ${i.state === 'Available' ? 'free' : i.state === 'Damaged' ? 'fix' : 'out'}"></span>`).join('')}</span>`;
}

function sections(m) {
  return `<div class="section-grid">${m.sections.map((s) => `<a class="section-tile${s.free ? '' : ' none'}" href="${sectionHref(s.name)}">
      <span class="tile-icon">${sectionIcon(s.name)}</span>
      <span class="tile-name">${esc(s.name)}</span>
      <span class="tile-count"><b>${s.free}</b> of ${s.total} free</span>
      ${dots(s)}
    </a>`).join('')}</div>
    <p class="legend" aria-hidden="true"><span class="dot free"></span>Free <span class="dot out"></span>On loan <span class="dot fix"></span>Being repaired</p>`;
}

function stateLine(i) {
  if (i.state === 'Available') return `<span class="state free">${ICON.check}Free to borrow</span>`;
  if (i.state === 'Damaged') return '<span class="state fix">Being repaired</span>';
  if (i.state === 'Overdue') return '<span class="state out">On loan, should be back soon</span>';
  return `<span class="state out">On loan${i.due ? `, back by ${fmtDate(i.due)}` : ''}</span>`;
}

function card(i) {
  const free = i.state === 'Available';
  return `<article class="inst-card${free ? ' is-free' : ''}">
    <div class="inst-top">
      <span class="inst-no" aria-hidden="true">${esc(i.no)}</span>
      <div><h3 class="inst-code">${esc(i.code)}</h3><p class="inst-meta">${esc(i.brand)} · ${esc(i.condition)} condition</p></div>
    </div>
    ${i.remark ? `<p class="inst-remark">${esc(i.remark)}</p>` : ''}
    <div class="inst-foot">${stateLine(i)}
      ${free ? `<a class="btn primary" href="#/borrow?code=${encodeURIComponent(i.code)}">Borrow this ${ICON.arrow}</a>` : ''}
    </div>
  </article>`;
}

function section(m, name) {
  const s = m.sections.find((x) => x.name === name);
  if (!s) return `<p class="empty">There is no section called ${esc(name)}. <a href="#/instruments">See all sections</a></p>`;
  return `<div class="inst-grid">${s.items.map(card).join('')}</div>`;
}

export default {
  title: ({ parts }) => (parts[0] ? pluralSection(parts[0]) : 'Instruments'),
  render({ store, parts }) {
    const name = parts[0];
    const m = store.m;
    if (name) {
      const s = m && m.sections.find((x) => x.name === name);
      return `<a class="back-link" href="#/instruments">${ICON.back}All sections</a>
        <div class="section-hero"><span class="tile-icon big">${sectionIcon(name)}</span>
        ${pageHead('Instruments', pluralSection(name), s ? `${plural(s.free, 'instrument')} free out of ${s.total}.` : '')}</div>
        ${dataNotice(store)}
        ${loading(store) ? skeleton(3, 'tall') : m ? section(m, name) : ''}`;
    }
    return `${pageHead('Instruments', 'Everything the orchestra owns', m ? `<b>${m.c.free}</b> of ${m.c.active} instruments are free right now. Tap a section to see each one.` : 'Tap a section to see each instrument.')}
      ${dataNotice(store)}
      ${loading(store) ? skeleton(4) : m ? sections(m) : ''}`;
  },
};
