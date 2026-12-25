/* Instruments: the stage and the sections (Violin, Cello, ...), then the
   instruments in one section. Free ones can be borrowed straight away.
   No borrower names. */

import { esc, ICON, sectionIcon, plural } from '../ui.js';
import { fmtDate } from '../rules.js';
import { pageHead, dataNotice, skeleton, loading, askedBy } from '../pieces.js';
import { redraw } from '../redraw.js';
import { store as data } from '../api.js';
import { byFamily, seatKind, seatMap } from '../seating.js';
import { stageBox, stageWaiting, stageMount, stageAction, sectionHref, pluralSection } from '../stagebox.js';

const F = { q: '' }; // what is typed in the search box

const dots = (s) => `<span class="dots" aria-hidden="true">${s.items.map((i) => `<span class="dot ${seatKind(i)}"></span>`).join('')}</span>`;

const legend = (m) => `<p class="legend" aria-hidden="true">${[['free', 'Free'], ['out', 'Out on loan'], ['fix', 'In repair'], ...(m.stays.length ? [['home', 'Stays at school']] : [])]
  .map(([kind, words]) => `<span><span class="dot ${kind}"></span>${words}</span>`).join('')}</p>`;

function sections(m) {
  return `<div class="families">${byFamily(m.sections).map((g) => `<section class="family">
      <h2 class="family-name">${g.family}</h2>
      ${g.sections.map((s) => `<a class="section-tile${s.free ? '' : ' none'}" href="${sectionHref(s.name)}" data-sec="${esc(s.name)}">
        <span class="tile-icon">${sectionIcon(s.name)}</span>
        <span class="tile-name">${esc(s.name)}</span>
        <span class="tile-count">${s.stays ? 'Stays at school' : `<b>${s.free}</b> of ${s.total} free`}</span>
        ${dots(s)}
      </a>`).join('')}
    </section>`).join('')}</div>`;
}

export function stateLine(i) {
  if (i.state === 'Available') return i.free ? `<span class="state free">${ICON.check}Free to borrow</span>` : '<span class="state out">Stays at school</span>';
  if (i.state === 'Damaged') return '<span class="state fix">Being repaired</span>';
  if (i.state === 'Written off') return '<span class="state out">No longer used</span>';
  if (i.state === 'Overdue') return '<span class="state out">On loan, should be back soon</span>';
  return `<span class="state out">On loan${i.due ? `, back by ${fmtDate(i.due)}` : ''}</span>`;
}

/** A tag like the one on the instrument's case: the big number is what you look for on the shelf. */
function card(i, said = false) { // said: the page has already told that the whole section stays at school
  const { free } = i;
  return `<article class="inst-card${free ? ' is-free' : ''}">
    <span class="inst-no" aria-hidden="true">${esc(i.no)}</span>
    <div class="inst-body">
      <h3 class="inst-code"><a href="#/i/${encodeURIComponent(i.code)}">${esc(i.code)}</a></h3>
      <p class="inst-meta">${esc(i.brand)}, ${esc(String(i.condition).toLowerCase())}</p>
      ${i.remark ? `<p class="inst-meta">${esc(i.remark)}</p>` : ''}
      ${free && i.asked ? `<p class="inst-meta">${askedBy(i.asked)}</p>` : ''}
      ${free || (said && i.state === 'Available') ? '' : stateLine(i)}
    </div>
    ${free ? `<a class="btn primary" href="#/borrow?code=${encodeURIComponent(i.code)}">Borrow<span class="sr-only"> ${esc(i.code)}</span></a>` : ''}
  </article>`;
}

function section(m, name) {
  const s = m.sections.find((x) => x.name === name);
  if (!s) return `<p class="empty">There is no section called ${esc(name)}. <a href="#/instruments">See all sections</a></p>`;
  const here = s.items.filter((i) => i.state === 'Available');
  const rest = s.items.filter((i) => i.state !== 'Available');
  return `${here.length ? `<h2 class="group-title">${s.stays ? 'In the store' : 'Free now'}</h2><div class="inst-grid">${here.map((i) => card(i, s.stays)).join('')}</div>` : ''}
    ${rest.length ? `<h2 class="group-title">Not in the store</h2><div class="inst-grid">${rest.map((i) => card(i)).join('')}</div>` : ''}`;
}

/** Every word typed must appear somewhere in the instrument's details. Free ones come first. */
export function findInstruments(list, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return list.filter((i) => {
    const text = [i.code, i.section, i.brand, i.condition, i.remark, i.free ? 'free' : ''].join(' ').toLowerCase();
    return words.every((x) => text.includes(x));
  }).sort((a, b) => b.free - a.free);
}

function searchBox() {
  return `<label class="search inst-search">${ICON.search}<span class="sr-only">Search all instruments</span><input id="inst-q" type="search" placeholder="Search, e.g. free violin" value="${esc(F.q)}" autocomplete="off" data-role="inst-q"></label>`;
}

function found(m) {
  const hits = findInstruments(m.active, F.q);
  return `<p class="found-count" role="status">${hits.length ? `${plural(hits.length, 'instrument')} found` : `Nothing matches “${esc(F.q.trim())}”. Try a section or a brand.`}</p>
    ${hits.length ? `<div class="inst-grid">${hits.map((i) => card(i)).join('')}</div>` : ''}`;
}

function everything(store, m) {
  const head = `${pageHead('Instruments', 'Every seat is one instrument. Pick a section to see what is free.')}${dataNotice(store)}`;
  if (!m) return head + (loading(store) ? stageWaiting() : '');
  if (F.q.trim()) return head + searchBox() + found(m);
  return `<div class="onstage">
    <div class="onstage-map">${head}${stageBox(m)}${legend(m)}</div>
    <div class="onstage-list">${searchBox()}${sections(m)}</div>
  </div>`;
}

export default {
  reset() { F.q = ''; },
  onInput(e) { if (e.target.dataset.role === 'inst-q') { F.q = e.target.value; redraw(); } },
  title: ({ parts }) => (parts[0] ? pluralSection(parts[0]) : 'Instruments'),
  render({ store, parts }) {
    const name = parts[0];
    const m = store.m;
    if (!name) return everything(store, m);
    const s = m && m.sections.find((x) => x.name === name);
    return `<a class="back-link" href="#/instruments">${ICON.back}All sections</a>
      <div class="section-hero">
        ${pageHead(pluralSection(name), !s ? '' : s.stays ? 'These stay at school. Students play them at practice, but cannot borrow them.' : `<b>${s.free}</b> of ${s.total} free right now.`)}
        ${s ? `<div class="section-map" aria-hidden="true">${seatMap(m.sections, { on: name })}</div>` : ''}
      </div>
      ${dataNotice(store)}
      ${loading(store) ? skeleton(3) : m ? section(m, name) : ''}`;
  },
  mount(view, { store }) { stageMount(view, store.m); },
  onAction(action, el, e) {
    if (action === 'seat' && data.m) {
      if (el.closest('.section-map')) location.hash = sectionHref(el.dataset.sec);
      else stageAction(data.m, el, e);
    }
  },
};
