/* Case labels (a committee tab): a sheet of stickers, each with the big case
   number, a QR code that opens the instrument (#/i/Violin-7), and what to do
   if a stranger finds it. The two sizes are ordinary A4 sticker sheets sold
   in any stationery shop. The QR holds only the web address and the code:
   no names, no serial number. */

import { esc, ICON, plural, $ } from './ui.js';
import { redraw } from './redraw.js';
import { qrSvg } from './qr.js';

/** Where the labels point. Settle the final web address before printing: stickers can't be updated. */
export const LABEL_SITE = 'https://stso-inventory.vercel.app/';
export const labelUrl = (code) => `${LABEL_SITE}#/i/${encodeURIComponent(code)}`;

const SIZES = {
  small: { name: 'Small, 21 on a sheet', note: '63.5 × 38.1 mm (Avery L7160 or the same size)', per: 21 },
  big: { name: 'Big, 8 on a sheet', note: '99.1 × 67.7 mm (Avery L7165 or the same size)', per: 8 },
};
const L = { what: '', size: 'small', skip: 0 };

/** Opens the tab ready to print one instrument's label. */
export function labelFor(code) { L.what = `=${code}`; }

function pickItems(m) {
  if (L.what.startsWith('=')) return m.active.filter((i) => i.code === L.what.slice(1));
  return L.what ? m.active.filter((i) => i.section === L.what) : m.active;
}

const sticker = (i) => `<article class="sticker">
    ${qrSvg(labelUrl(i.code))}
    <div class="st-words"><p class="st-sec">${esc(i.section)}</p><p class="st-no">${esc(i.no)}</p>
    <p class="st-own"><b>Sam Tet Symphony Orchestra</b><br>Found it? Please hand it to the office, SMJK Sam Tet, Ipoh.</p></div>
  </article>`;

export function labels(m) {
  if (!L.what) L.what = m.sections[0] ? m.sections.find((s) => s.name === 'Violin')?.name || m.sections[0].name : '';
  const items = pickItems(m);
  const { per } = SIZES[L.size];
  const skip = Math.min(L.skip, per - 1);
  const cells = [...Array(skip).fill('<div class="sticker is-used" aria-hidden="true"></div>'), ...items.map(sticker)];
  const sheets = [];
  for (let k = 0; k < cells.length; k += per) sheets.push(cells.slice(k, k + per).join(''));
  const one = L.what.startsWith('=') ? L.what.slice(1) : '';
  return `<div class="labels-ask no-print">
      <div><h2 class="section-title">Labels for the cases</h2>
      <p class="quiet">Scan one with any phone camera and it opens that instrument. Stick it on the case, not on the instrument.</p></div>
      <div class="field"><label for="lb-what">Which instruments</label>
        <select id="lb-what" data-role="label">${one ? `<option value="=${esc(one)}" selected>Only ${esc(one)}</option>` : ''}${m.sections.filter((s) => s.total).map((s) => `<option value="${esc(s.name)}"${L.what === s.name ? ' selected' : ''}>${esc(s.name)} (${s.total})</option>`).join('')}</select></div>
      <div class="field"><label for="lb-size">Sticker sheet</label>
        <select id="lb-size" data-role="label">${Object.entries(SIZES).map(([k, s]) => `<option value="${k}"${L.size === k ? ' selected' : ''}>${s.name}</option>`).join('')}</select>
        <p class="help">${SIZES[L.size].note}</p></div>
      <div class="field"><label for="lb-skip">Stickers already used on the first sheet</label>
        <input id="lb-skip" type="number" inputmode="numeric" min="0" max="${per - 1}" value="${skip}" data-role="label"></div>
      <button class="btn primary lg" type="button" id="lb-print" data-action="print">${ICON.print}Print ${plural(items.length, 'label')}</button>
      <p class="quiet">In the print window choose A4, 100% size and no margins. Print one sheet on plain paper first and hold it against the stickers.</p>
    </div>
    <div class="sheets">${sheets.map((s) => `<div class="sheet is-${L.size}">${s}</div>`).join('')}</div>`;
}

export function labelInput(el) {
  if (el.dataset.role !== 'label') return;
  if (el.id === 'lb-what') L.what = el.value;
  if (el.id === 'lb-size') L.size = el.value;
  if (el.id === 'lb-skip') L.skip = Math.max(0, Math.floor(Number(el.value) || 0));
  // The browser says "changed" while it is still leaving the field, and the
  // field can't be replaced until it has left. Then keep the focus where it went.
  setTimeout(() => {
    const at = document.activeElement && document.activeElement.id;
    redraw();
    const again = at && document.getElementById(at);
    if (again) again.focus();
  });
}
