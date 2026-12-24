/* Case labels (a committee tab): each has a black plate with the crest and STSO
   (so our cases stand out among other orchestras'), the big case number, a QR
   code that opens the instrument (#/i/Violin-7), and the school's phone number
   for whoever finds it. There is also one with only STSO, for stands and boxes.
   They go on a roll of stickers or on A4 sticker sheets from a stationery shop.
   The orchestra's small label printer prints only pictures, from its own phone
   app (roll.js draws them); any other printer prints straight from here.
   The QR holds only the web address and the code: no names, no serial number. */

import { esc, ICON, plural, toast, readPref, savePref, $ } from './ui.js';
import { redraw } from './redraw.js';
import { qrSvg } from './qr.js';
import { CREST } from './crest.js';
import { OFFICE } from './rules.js';
import { drawLabel, letters, bits, DOT } from './roll.js';
import { sizedPng, pdf, xlsx, save } from './files.js';
import { layOut, askToPrint, NO_PRINTER } from './slip.js';

/** Where the labels point. Settle the final web address before printing: stickers can't be updated. */
export const LABEL_SITE = 'https://stso-inventory.vercel.app/';
export const labelUrl = (code) => `${LABEL_SITE}#/i/${encodeURIComponent(code)}`;

const SIZES = {
  small: { name: 'Small, 21 on a sheet', note: '63.5 × 38.1 mm (Avery L7160 or the same size)', per: 21 },
  big: { name: 'Big, 8 on a sheet', note: '99.1 × 67.7 mm (Avery L7165 or the same size)', per: 8 },
};
/** Sizes of rolls, in millimetres: across the roll, then along it. */
export const ROLLS = ['40x30', '50x30', '50x50', '50x60', '50x80'];
const LIMIT = { w: [30, 50], h: [30, 100] }; // the printer takes nothing wider; a smaller code doesn't scan
const AT_ONCE = 10; // phones hand over at most ten pictures at a time

const L = { what: '', way: 'roll', roll: '40x30', w: 40, h: 40, from: 0, size: 'small', skip: 0 };
try { // the choice of printer and roll stays on this device
  const kept = JSON.parse(readPref('stso-labels', '{}'));
  for (const k of ['way', 'roll', 'w', 'h', 'size']) if (typeof kept[k] === typeof L[k]) L[k] = kept[k];
} catch { /* start with the usual */ }
const keep = () => savePref('stso-labels', JSON.stringify({ way: L.way, roll: L.roll, w: L.w, h: L.h, size: L.size }));

const PLAIN = { code: 'STSO', plain: true }; // only the crest and STSO
let model = null; // the instruments the page was last drawn with
function pickItems(m) {
  if (L.what === '*') return [PLAIN];
  if (L.what.startsWith('=')) return m.active.filter((i) => i.code === L.what.slice(1));
  return L.what ? m.active.filter((i) => i.section === L.what) : m.active;
}
const whichName = () => L.what.replace('=', '').replace(/[^\w-]+/g, '-');

/* ------------------------------------------------- the small label printer */

const rollSize = () => (L.roll === 'other' ? [L.w, L.h] : L.roll.split('x').map(Number));
const mmText = () => rollSize().join(' × ');
const drawn = new Map();
const keyOf = (i) => `${i.code} ${rollSize()}`;
function picture(i) {
  const key = keyOf(i);
  if (!drawn.has(key)) { const c = drawLabel(i, i.plain ? '' : labelUrl(i.code), rollSize()); drawn.set(key, { canvas: c, src: c.toDataURL('image/png') }); }
  return drawn.get(key);
}
/** Draws the labels a few at a time after the page is up, so a long list never freezes it. */
let filling = 0;
function fillIn(items) {
  filling += 1;
  const mine = filling;
  let k = 0;
  const some = () => {
    if (mine !== filling) return;
    const imgs = document.querySelectorAll('.roll-label img');
    const stop = performance.now() + 30;
    while (k < items.length && performance.now() < stop) { if (imgs[k] && !imgs[k].src) imgs[k].src = picture(items[k]).src; k += 1; }
    if (k < items.length && imgs.length) setTimeout(some);
  };
  setTimeout(some);
}
/** On a phone the pictures come first, for the label printer's app. On a computer, printing. */
const onPhone = () => matchMedia('(pointer: coarse)').matches;
const isApple = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (/mac/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** The next group of pictures the button saves. */
function group(items) {
  const from = L.from < items.length ? L.from : 0;
  return { from, list: items.slice(from, from + AT_ONCE) };
}

function rollView(items) {
  const [w, h] = rollSize();
  const { from, list } = group(items);
  const saves = items.length === 1 ? 'Save the picture' : items.length <= AT_ONCE ? `Save ${items.length} pictures` : `Save pictures ${from + 1} to ${from + list.length}`;
  if (letters(redraw)) fillIn(items);
  const phone = onPhone();
  const print = `<button class="btn ${phone ? '' : 'primary '}lg" type="button" id="lb-now" data-action="label-now">${ICON.print}Print ${plural(items.length, 'label')}</button>
      <p class="label-say" id="lb-say" role="status"></p>
      <p class="quiet">${items.length > 1 ? `One label on each page, at its true size. That is ${items.length} sheets of ordinary paper, so for those choose A4 sticker sheets above.` : 'At its true size. On ordinary paper, cut it out.'}</p>`;
  const app = `<button class="btn ${phone ? 'primary ' : ''}lg" type="button" id="lb-save" data-action="label-save">${ICON.download}${saves}</button>
      <ol class="steps">
        <li>In the printer’s app, start a new label and set it to ${mmText()} mm, the same as the roll.</li>
        <li>Tap Picture and choose the label${isApple() ? ' (in the share window here, pick Save Image first)' : ''}. Stretch it to the edges.</li>
        <li>${items[0].plain ? 'Print as many copies as you need.' : 'Print one and scan it with your phone before you print the rest.'}</li>
      </ol>
      <p class="quiet">${items[0].plain ? '' : 'If a code won’t scan, print a little darker. '}These prints fade in sun and heat${items[0].plain ? '.' : ', so put a second one inside the lid.'}</p>`;
  return {
    fields: `<div class="field"><label for="lb-roll">Size of one sticker on the roll</label>
        <select id="lb-roll" data-role="label">${rollOptions()}<option value="other"${L.roll === 'other' ? ' selected' : ''}>Another size</option></select>
        <p class="help">It’s printed on the roll’s box, or measure one: across, then along. Bigger ones are easier to spot at a competition.</p></div>
      ${L.roll === 'other' ? `<div class="field two"><div><label for="lb-w">Across (mm)</label><input id="lb-w" type="number" inputmode="numeric" min="${LIMIT.w[0]}" max="${LIMIT.w[1]}" value="${w}" data-role="label"></div>
        <div><label for="lb-h">Along (mm)</label><input id="lb-h" type="number" inputmode="numeric" min="${LIMIT.h[0]}" max="${LIMIT.h[1]}" value="${h}" data-role="label"></div>
        <p class="help">${LIMIT.w.join(' to ')} mm across, ${LIMIT.h.join(' to ')} mm along.</p></div>` : ''}
      ${phone ? `${app}<h3>With another printer</h3>${print}` : `${print}<h3>With our small label printer</h3><p class="quiet">It prints only from its own app on a phone, so save the pictures there.</p>${app}`}
      ${items.length > 1 ? `<h3>All ${items.length} as one file</h3>
      <p class="quiet">Some apps can open a PDF, or fill one label again and again from an Excel list (use the Link column for the QR code).</p>
      <div class="label-files"><button class="btn small" type="button" id="lb-pdf" data-action="label-pdf">${ICON.download}PDF</button><button class="btn small" type="button" id="lb-xlsx" data-action="label-xlsx">${ICON.download}Excel list</button></div>` : ''}`,
    preview: `<div class="rolls${items.length === 1 ? ' is-one' : ''}" style="--w:${w};--h:${h}">${items.length > 1 ? '<p class="quiet">Tap a label to print or save just that one.</p>' : ''}${items.map((i) => `<button type="button" class="roll-label" data-action="label-one" data-code="${esc(i.code)}" aria-label="${i.plain ? 'The STSO label' : `The label for ${esc(i.section)} ${esc(i.no)}`}: print or save it"><img${drawn.has(keyOf(i)) ? ` src="${picture(i).src}"` : ''} width="${w * DOT}" height="${h * DOT}" alt=""></button>`).join('')}</div>`,
  };
}

/** The sizes to choose from. */
const rollOptions = () => ROLLS.map((r) => `<option value="${r}"${L.roll === r ? ' selected' : ''}>${r.replace('x', ' × ')} mm</option>`).join('');

let laid = null; // the labels that are ready to print, until the print window is closed
const putAway = () => { if (laid) laid(); laid = null; };
/** Prints labels, one on each page of the roll's own size. Gives false when no print window opened. */
async function printRoll(items) {
  const [w, h] = rollSize();
  putAway();
  laid = layOut(items.map((i) => {
    const page = document.createElement('div');
    page.className = 'label-page';
    page.append(Object.assign(new Image(), { src: picture(i).src, alt: '' }));
    return page;
  }), { flowing: true, page: `size: ${w}mm ${h}mm; margin: 0`,
    css: `.label-page { width: ${w}mm; height: ${h}mm; overflow: hidden; break-after: page; } .label-page:last-child { break-after: auto; } .label-page img { display: block; width: 100%; height: 100%; }` });
  await Promise.all([...document.querySelectorAll('.label-page img')].map((img) => img.decode().catch(() => {})));
  const opened = await askToPrint();
  if (!onPhone()) putAway(); // a phone reads the page again while its print window is open
  return opened;
}
const pdfName = (name) => `${name}-${rollSize().join('x')}mm.pdf`;
function savePdf(items, name) {
  const pages = items.map((i) => { const { canvas } = picture(i); return { mm: rollSize(), cols: canvas.width, rows: canvas.height, bits: bits(canvas) }; });
  save(pdfName(name), pdf(pages), 'application/pdf');
}

async function pngOf(i) {
  const blob = await new Promise((done) => { picture(i).canvas.toBlob(done, 'image/png'); });
  return new File([sizedPng(new Uint8Array(await blob.arrayBuffer()), DOT * 1000)], i.plain ? 'STSO-label.png' : `STSO-${i.code}.png`, { type: 'image/png' });
}
/** Saves pictures and gives the words to show, or null when the person changed their mind.
    On an iPhone they go through the share window, because only that can put them in Photos. */
async function savePictures(items) {
  const files = await Promise.all(items.map(pngOf));
  if (isApple() && navigator.canShare && navigator.canShare({ files })) {
    try { await navigator.share({ files }); } catch (err) { if (err.name === 'AbortError') return null; throw err; }
    return '';
  }
  for (const [k, f] of files.entries()) {
    if (k) await new Promise((r) => { setTimeout(r, 250); }); // browsers drop downloads that come all at once
    save(f.name, f, f.type);
  }
  return files.length === 1 ? `Saved ${files[0].name}` : `Saved ${files.length} pictures`;
}
const FAILED = 'The label couldn’t be saved. Try again, or try another browser.';

/** One label over the page, at once ready to print. item: an instrument, or PLAIN. */
export function openLabel(item) {
  const view = document.createElement('dialog');
  view.className = 'label-view';
  view.setAttribute('aria-labelledby', 'label-h');
  const act = (name, icon, text, main) => `<button class="btn lg${main ? ' primary' : ''}" type="button" data-do="${name}">${icon}${text}</button>`;
  const phone = onPhone();
  view.innerHTML = `<div class="label-view-head"><h2 id="label-h" tabindex="-1">${item.plain ? 'STSO label' : `Label for ${esc(item.code)}`}</h2>
      <button class="btn small" type="button" data-do="close">Close</button></div>
    <div class="label-view-pic"><img alt="${item.plain ? 'STSO' : esc(item.code)}, with the crest and our phone number"></div>
    <div class="field"><label for="lv-roll">Size of the sticker</label>
      <select id="lv-roll">${rollOptions()}${L.roll === 'other' ? `<option value="other" selected>${mmText()} mm</option>` : ''}</select></div>
    <div class="label-view-acts">${phone ? act('save', ICON.download, 'Save the picture', true) + act('print', ICON.print, 'Print') : act('print', ICON.print, 'Print', true) + act('save', ICON.download, 'Save the picture')}</div>
    <p class="label-say" role="status"></p>
    <p class="quiet">Our small label printer prints only from its own phone app: save the picture on the phone and open it there. Any other printer: press Print.</p>
    <p class="label-view-more"><button class="link-btn" type="button" data-do="pdf">Save as PDF</button> <a href="#/committee/labels" data-do="all">All labels and A4 sticker sheets</a></p>`;
  const say = (text) => { $('.label-say', view).textContent = text; };
  const show = () => {
    const [w, h] = rollSize();
    const img = $('img', view);
    Object.assign(img, { width: w * DOT, height: h * DOT, src: picture(item).src });
    img.parentElement.style.cssText = `--w:${w};--h:${h}`;
  };
  const jobs = {
    close: () => view.close(),
    print: async () => { say((await printRoll([item])) ? '' : `${NO_PRINTER} Or save it as a PDF.`); },
    save: async () => { say((await savePictures([item])) || ''); },
    pdf: () => { const name = item.plain ? 'STSO-label' : `STSO-${item.code}`; savePdf([item], name); say(`Saved ${pdfName(name)}`); },
    all: () => { L.what = item.plain ? '*' : `=${item.code}`; L.from = 0; view.close(); },
  };
  view.addEventListener('click', async (e) => {
    if (e.target === view) { view.close(); return; } // beside it
    const b = e.target.closest('[data-do]');
    if (!b) return;
    try { await jobs[b.dataset.do](); } catch (err) { console.error(err); say(FAILED); }
  });
  $('#lv-roll', view).addEventListener('change', (e) => { L.roll = e.target.value; drawn.clear(); keep(); say(''); show(); });
  view.addEventListener('close', () => { putAway(); view.remove(); if ($('#lb-roll')) redraw(); }, { once: true });
  document.body.append(view);
  view.showModal();
  $('#label-h', view).focus();
  if (letters(show)) show();
}

export async function labelAction(action, el) {
  if (!action.startsWith('label-') || !model) return;
  const items = pickItems(model);
  const name = `STSO-labels-${whichName()}`;
  const say = (opened) => { const p = $('#lb-say'); if (p) p.textContent = opened ? '' : NO_PRINTER; };
  try {
    if (action === 'label-one') openLabel(items.find((i) => i.code === el.dataset.code));
    if (action === 'label-now') say(await printRoll(items));
    if (action === 'label-sheet') say(await askToPrint());
    if (action === 'label-save') {
      const { from, list } = group(items);
      const words = await savePictures(list);
      if (words) toast(words);
      if (words === null || items.length <= AT_ONCE) return;
      L.from = from + list.length < items.length ? from + list.length : 0;
      redraw();
      const again = $('#lb-save');
      if (again) again.focus();
    }
    if (action === 'label-pdf') {
      savePdf(items, name);
      toast(`Saved a PDF with ${plural(items.length, 'label')}`);
    }
    if (action === 'label-xlsx') {
      save(`${name}.xlsx`, xlsx('Labels', [['Section', 'Number', 'Code', 'Link'], ...items.map((i) => [i.section, i.no, i.code, labelUrl(i.code)])]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      toast(`Saved a list of ${plural(items.length, 'instrument')}`);
    }
  } catch (err) {
    console.error(err);
    toast(FAILED);
  }
}

/* -------------------------------------------------------- A4 sticker sheets */

/* The plate is a drawing, not a background, because browsers leave backgrounds
   out when they print. textLength keeps the words inside it in any typeface. */
const crest = (x, y, scale) => `<path class="st-crest" transform="translate(${x} ${y}) scale(${scale})" d="${CREST.d}"/>`;
const line = (x, y, size, width, text, cls = '') => `<text x="${x}" y="${y}" font-size="${size}" textLength="${width}" lengthAdjust="spacingAndGlyphs"${cls && ` class="${cls}"`}>${text}</text>`;
const PLATE = `<svg class="st-plate" viewBox="0 0 585 140" aria-hidden="true"><rect width="585" height="140" rx="14"/>${crest(24, 15, 0.55)}${line(106, 91, 112, 409, 'STSO', 'st-wide')}${line(110, 124, 32.4, 408, 'Sam Tet Symphony Orchestra')}</svg>`;
const ONLY = `<svg class="st-only" viewBox="0 0 585 331" role="img" aria-label="STSO, Sam Tet Symphony Orchestra. Found it? Call ${OFFICE}"><rect width="585" height="236" rx="14"/>${crest(26, 18, 1)}${line(168, 163, 130, 390, 'STSO', 'st-big')}<g class="st-under">${line(3, 280, 45.9, 577, 'Sam Tet Symphony Orchestra')}${line(2, 327, 51, 577, `Found it? Call ${OFFICE}`)}</g></svg>`;

const sticker = (i) => (i.plain ? `<article class="sticker is-only">${ONLY}</article>` : `<article class="sticker">
    ${PLATE}
    ${qrSvg(labelUrl(i.code))}
    <div class="st-words"><p class="st-sec">${esc(i.section)}</p><p class="st-no">${esc(i.no)}</p>
    <p class="st-own"><b>Found it? Call ${OFFICE}</b><br>SMJK Sam Tet, Ipoh</p></div>
  </article>`);

function sheetView(items) {
  const { per } = SIZES[L.size] || SIZES.small;
  const skip = Math.min(L.skip, per - 1);
  if (items[0] && items[0].plain) items = Array(per - skip).fill(PLAIN); // a sheet of them
  const cells = [...Array(skip).fill('<div class="sticker is-used" aria-hidden="true"></div>'), ...items.map(sticker)];
  const sheets = [];
  for (let k = 0; k < cells.length; k += per) sheets.push(cells.slice(k, k + per).join(''));
  return {
    fields: `<div class="field"><label for="lb-size">Sticker sheet</label>
        <select id="lb-size" data-role="label">${Object.entries(SIZES).map(([k, s]) => `<option value="${k}"${L.size === k ? ' selected' : ''}>${s.name}</option>`).join('')}</select>
        <p class="help">${SIZES[L.size].note}</p></div>
      <div class="field"><label for="lb-skip">Stickers already used on the first sheet</label>
        <input id="lb-skip" type="number" inputmode="numeric" min="0" max="${per - 1}" value="${skip}" data-role="label"></div>
      <button class="btn primary lg" type="button" id="lb-print" data-action="label-sheet">${ICON.print}Print ${plural(items.length, 'label')}</button>
      <p class="label-say" id="lb-say" role="status"></p>
      <p class="quiet">In the print window choose A4, 100% size and no margins. Print one sheet on plain paper first and hold it against the stickers.</p>`,
    preview: `<div class="sheets">${sheets.map((s) => `<div class="sheet is-${L.size}">${s}</div>`).join('')}</div>`,
  };
}

/* ------------------------------------------------------------------ the tab */

export function labels(m) {
  model = m;
  if (!L.what) L.what = m.sections[0] ? m.sections.find((s) => s.name === 'Violin')?.name || m.sections[0].name : '';
  const items = pickItems(m);
  const { fields, preview } = L.way === 'sheet' ? sheetView(items) : rollView(items);
  const one = L.what.startsWith('=') ? L.what.slice(1) : '';
  return `<div class="labels-ask no-print">
      <div><h2 class="section-title">Labels for the cases</h2>
      <p class="quiet">${L.what === '*' ? 'For music stands, boxes and bags, so nobody takes ours by mistake.' : 'Scan one with any phone camera and it opens that instrument. Put one on the lid and one on the end of the case, so STSO shows when cases are stacked.'}</p></div>
      <div class="field"><label for="lb-what">Which instruments</label>
        <select id="lb-what" data-role="label">${one ? `<option value="=${esc(one)}" selected>Only ${esc(one)}</option>` : ''}${m.sections.filter((s) => s.total).map((s) => `<option value="${esc(s.name)}"${L.what === s.name ? ' selected' : ''}>${esc(s.name)} (${s.total})</option>`).join('')}<option value="*"${L.what === '*' ? ' selected' : ''}>Only STSO, for stands and boxes</option></select></div>
      <div class="field"><label for="lb-way">Print them on</label>
        <select id="lb-way" data-role="label"><option value="roll"${L.way === 'roll' ? ' selected' : ''}>A roll of stickers</option><option value="sheet"${L.way === 'sheet' ? ' selected' : ''}>A4 sticker sheets</option></select></div>
      ${fields}
    </div>
    ${preview}`;
}

const within = ([lo, hi], v, was) => { const n = Math.round(Number(v)); return n ? Math.min(hi, Math.max(lo, n)) : was; };

export function labelInput(el) {
  if (el.dataset.role !== 'label') return;
  if (el.id === 'lb-what') { L.what = el.value; L.from = 0; }
  if (el.id === 'lb-way') L.way = el.value;
  if (el.id === 'lb-roll') L.roll = el.value;
  if (el.id === 'lb-w') L.w = within(LIMIT.w, el.value, L.w);
  if (el.id === 'lb-h') L.h = within(LIMIT.h, el.value, L.h);
  if (el.id === 'lb-size') L.size = el.value;
  if (el.id === 'lb-skip') L.skip = Math.max(0, Math.floor(Number(el.value) || 0));
  drawn.clear();
  keep();
  // The browser says "changed" while it is still leaving the field, and the
  // field can't be replaced until it has left. Then keep the focus where it went.
  setTimeout(() => {
    const at = document.activeElement && document.activeElement.id;
    redraw();
    const again = at && document.getElementById(at);
    if (again) again.focus();
  });
}
