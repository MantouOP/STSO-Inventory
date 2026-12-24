/* The stage with words around it: how many instruments are free on the
   conductor's podium, and one line under the stage. Point at a section (or
   tap it) and both change to that section. Used by Home and Instruments. */

import { esc, listJoin, $ } from './ui.js';
import { seatMap } from './seating.js';

export const sectionHref = (name) => `#/instruments/${encodeURIComponent(name)}`;
export const pluralSection = (name) => (name === 'Percussion' ? name : /s$/.test(name) ? `${name}es` : `${name}s`);

/** "Double basses, percussion and tubas stay at school", or nothing when students can ask for every section. */
export function staysText(sections) {
  if (!sections.length) return '';
  const all = listJoin(sections.map((s) => pluralSection(s.name).toLowerCase()));
  return `${all[0].toUpperCase()}${all.slice(1)} ${all === 'percussion' ? 'stays' : 'stay'} at school`;
}

const allText = (m) => `<span><b>free to borrow</b> out of ${m.c.active} instruments</span>`;
const oneText = (s) => `<span>${s.stays ? `<b>${esc(staysText([s]))}</b>` : `<b>${esc(s.name)}</b> ${s.free} of ${s.total} free`}</span><a class="btn small" href="${sectionHref(s.name)}">See ${esc(pluralSection(s.name).toLowerCase())}</a>`;

let played = false; // the seats light up once per visit, not on every redraw
let picked = '';

export function stageBox(m) {
  const enter = !played;
  played = true;
  picked = '';
  return `<div class="stagebox" id="stagebox">
    ${seatMap(m.sections, { enter })}
    <p class="podium" aria-hidden="true"><span class="podium-n">${m.c.free}</span></p>
  </div>
  <p class="stage-say" id="stage-say">${allText(m)}</p>`;
}

export const stageWaiting = () => '<div class="stagebox"><div class="skeleton stage-skeleton" aria-hidden="true"></div></div><p class="sr-only" role="status">Loading…</p>';

function show(m, name) {
  const box = $('#stagebox');
  if (!box || name === picked) return;
  picked = name;
  const s = m.sections.find((x) => x.name === name);
  box.querySelector('.seats').classList.toggle('has-on', !!s);
  box.querySelectorAll('.sec').forEach((g) => g.classList.toggle('on', !!s && g.dataset.sec === name));
  box.querySelector('.podium-n').textContent = s ? s.free : m.c.free;
  $('#stage-say').innerHTML = s ? oneText(s) : allText(m);
}

/** Hovering a section on the stage, or its row in the list (data-sec), picks it out. */
export function stageMount(view, m) {
  const box = $('#stagebox');
  if (!box || !m) return;
  const over = (e) => { if (e.pointerType === 'mouse') { const el = e.target.closest('[data-sec]'); if (el) show(m, el.dataset.sec); } };
  box.addEventListener('pointerover', over);
  const list = view.querySelector('.families');
  if (list) {
    list.addEventListener('pointerover', over);
    list.addEventListener('focusin', (e) => { const el = e.target.closest('[data-sec]'); if (el) show(m, el.dataset.sec); });
    list.addEventListener('pointerleave', () => show(m, ''));
  }
}

/** A mouse click opens the section; a tap picks it out first, and a second tap opens it. */
export function stageAction(m, el, e) {
  const name = el.dataset.sec;
  if ((e && e.pointerType === 'mouse') || name === picked) location.hash = sectionHref(name);
  else show(m, name);
}
