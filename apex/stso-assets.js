/* STSO teachers' app: Instrument record. Everything STSO owns and what it is worth, to print
   for the files of the school and the club or to keep as Excel, and who paid for it
   (docs/INSTRUMENT_RECORD.md). stso-teachers.js loads this file only when a teacher opens it. */

const NOT_YET = 'The instrument record needs one more step on the database (20_instrument_record.sql). Ask the person who looks after the system.';

/* The families from the front of the stage to the back, each in its order there: Malay, English,
   sections (web/js/plan.js has the same). A section that is not here comes last. */
export const FAMILIES = [
  ['Alat tali', 'Strings', ['Violin', 'Viola', 'Cello', 'Double Bass']],
  ['Tiupan kayu', 'Woodwind', ['Piccolo', 'Flute', 'Oboe', 'Clarinet', 'Bass Clarinet', 'Bassoon', 'Alto Saxophone', 'Tenor Saxophone', 'Baritone Saxophone']],
  ['Tiupan loyang', 'Brass', ['French Horn', 'Double French Horn', 'Trumpet', 'Trombone', 'Bass Trombone', 'Euphonium', 'Tuba']],
  ['Perkusi', 'Percussion', ['Percussion']]
];
/* Who can have paid: what the database keeps, and the Malay word for the paper */
export const PAYERS = { STSO: 'STSO', PIBG: 'PIBG', School: 'Sekolah', Government: 'Kerajaan', Gift: 'Hadiah' };
const CONDITIONS = { Good: 'Baik', Fair: 'Sederhana', Damaged: 'Rosak', 'Written Off': 'Dihapus kira' };

const gone = item => item.condition === 'Written Off';
const count = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
/** RM963,150, with sen only when there are some. */
export const money = n => 'RM' + Number(n).toLocaleString('en-MY', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });

/** How many instruments count, and what they are worth together. What is written off does not count. */
export function sum(items) {
  const own = items.filter(item => !gone(item));
  return { n: own.length, worth: own.reduce((sen, item) => sen + Math.round(item.price_rm * 100), 0) / 100 };
}

/** The families that have instruments: { ms, en, sections: [{ name, items }] }. */
export function families(items) {
  const left = new Set(items.map(item => item.section));
  const take = name => (left.delete(name) ? [{ name, items: items.filter(item => item.section === name) }] : []);
  const all = FAMILIES.map(([ms, en, names]) => ({ ms, en, sections: names.flatMap(take) }));
  all.push({ ms: 'Lain-lain', en: 'Others', sections: [...left].sort().flatMap(take) });
  return all.filter(family => family.sections.length);
}

/** What an instrument is called, and what somebody wrote about it. A percussion instrument with only its maker
    as brand has its name in the remark: "Timpani 29 inch (Majestic)". */
function describe({ section, brand = '', remark = '' }) {
  return section === 'Percussion' && remark && !(brand || '').includes(' ') ? [remark + (brand ? ' (' + brand + ')' : ''), ''] : [brand || '', remark || ''];
}

/** The lines of the school's form: [what there is, how many]. Percussion goes by its own names, so
    LP Concert Conga 1 and 2 are two LP Concert Conga. */
export function stock(items) {
  const lines = [];
  const plain = name => name.replace(/ \d+$/, '');
  for (const { name, items: own } of families(items.filter(item => !gone(item))).flatMap(family => family.sections)) {
    if (name !== 'Percussion') { lines.push([name, own.length]); continue; }
    const kinds = new Map();
    for (const item of own) { const [full] = describe(item); kinds.set(plain(full), [...(kinds.get(plain(full)) || []), full]); }
    for (const [kind, names] of kinds) lines.push([names.length > 1 ? kind : names[0], names.length]);
  }
  return lines;
}

/** Who paid, for the instruments that count: [[payer, n, worth], …], with '' for what nobody wrote down. */
export function payers(items) {
  return [...Object.keys(PAYERS), ''].map(who => { const { n, worth } = sum(items.filter(item => (item.paid_by || '') === who)); return [who, n, worth]; })
    .filter(([, n]) => n);
}

/** The Excel file, for workbook() in stso-files.js. The totals are formulas, so they follow what is changed. */
export function sheets(items, { day, year }) {
  const list = families(items).flatMap(family => family.sections).flatMap(section => section.items);
  const last = list.length + 1;
  const column = c => 'Instruments!$' + c + '$2:$' + c + '$' + last;
  const counts = ',' + column('F') + ',"<>Written Off"';
  /** One line of the summary: its name, and the instruments that have this value in a column. */
  const line = (name, c, value, own, row) => {
    const { n, worth } = sum(own);
    const which = column(c) + ',' + (value === '' ? '""' : '$A' + row) + counts;
    return [name, { f: 'COUNTIFS(' + which + ')', v: n }, { f: 'SUMIFS(' + column('G') + ',' + which + ')', v: worth }];
  };
  const rows = [['Sam Tet Symphony Orchestra, SMJK Sam Tet, Ipoh'], ['Instrument record, ' + day], [], ['Section', 'Instruments', 'Worth (RM)']];
  const bold = [0, 1, 3];
  const all = sum(items);
  for (const { name, items: own } of families(items).flatMap(family => family.sections)) rows.push(line(name, 'C', name, own, rows.length + 1));
  rows.push(['Total', { f: 'SUM(B5:B' + rows.length + ')', v: all.n }, { f: 'SUM(C5:C' + rows.length + ')', v: all.worth }]);
  bold.push(rows.length - 1);
  if (items.some(item => item.paid_by)) {
    rows.push([], ['Paid for by', 'Instruments', 'Worth (RM)']);
    bold.push(rows.length - 1);
    for (const [who] of payers(items)) rows.push(line(who || 'Not noted', 'H', who, items.filter(item => (item.paid_by || '') === who), rows.length + 1));
  }
  rows.push([], ["Worth is the price in STSO's own list. Age and wear are not taken off."], ['Written off instruments are on the list, but not counted.']);
  return [
    { name: 'Summary', rows, bold, money: [2], page: 'portrait' },
    { name: 'Instruments', bold: [0], money: [6], freeze: 1, page: 'landscape', rows: [['No.', 'Code', 'Section', 'Instrument', 'Serial number', 'Condition', 'Price (RM)', 'Paid for by', 'Year received', 'Note'],
      ...list.map((item, k) => [k + 1, item.code, item.section, item.brand, item.serial_no, item.condition, Number(item.price_rm), item.paid_by, item.came_in, item.remark])] },
    { name: 'Lampiran 19', bold: [0, 2], page: 'portrait', rows: [['SENARAI STOK & INVENTORI TAHUN ' + year], [], ['BIL', 'KETERANGAN ASET', 'KUANTITI'], ...stock(items).map(([name, n], k) => [k + 1, name, n])] }
  ];
}

/* ---------- on paper. file: what stso-slip.js has. Sizes are in em, as there. ---------- */
const PAPER = `
.is-totals .paper-sign p.paper-sign-who { min-height: 4.4em; }
.is-list { padding: 2.2em 2.9em 1.8em; gap: .8em; }
.is-list .paper-crest { width: 4.2em; height: 4.2em; }
.is-list .paper-crest svg { height: 3.1em; }
.paper-families { display: grid; grid-template-columns: 1fr 1fr; align-items: start; gap: 1em 1.6em; }
.paper-families > div { display: grid; gap: 1em; }
.is-family :is(th, td) { padding: .27em .55em; }
.is-family thead th:nth-child(2) { width: 17%; }
.is-family thead th:nth-child(3) { width: 31%; }
.paper-all { display: flex; justify-content: space-between; align-items: baseline; gap: 1.4em; padding: .5em .9em; border: .13em solid #000; font-size: 1.15em; font-weight: 800; }
.paper-all b { font-size: 1.3em; font-weight: 800; }
.is-payers :is(th, td) { padding: .3em .55em; }
.is-record { font-size: .92em; }
.is-record :is(th, td) { padding: .2em .5em; }
.is-record thead th:nth-child(1) { width: 5%; }
.is-record thead th:nth-child(2) { width: 16.4%; }
.is-record th.is-serial { width: 14%; }
.is-record th.is-state { width: 10.6%; }
.is-record th.is-payer { width: 11.4%; }
.is-record th.is-year { width: 6.9%; }
.is-record thead th:last-child { width: 10.8%; }
.is-record .paper-gloss { display: block; }
.is-record tbody .paper-ms + .paper-gloss { display: inline; }
.is-record .is-section :is(th, td) { background: #eee; font-weight: 800; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.is-record .is-sum :is(th, td) { font-size: 1.1em; font-weight: 800; }
.is-form { gap: .95em; }
.paper-lampiran { align-self: flex-end; margin-bottom: -.6em; font-weight: 700; text-decoration: underline; }
.paper-form-title { font-size: 1.35em; font-weight: 800; line-height: 1.3; text-align: center; }
.paper-where { display: grid; gap: .5em; width: 60%; }
.paper-where p { display: grid; grid-template-columns: 6.6em .6em minmax(0, 1fr); align-items: end; }
.is-stock th { text-align: center; }
.is-stock td { height: 1.86em; padding: .2em .6em; }
.is-stock :is(th, td):nth-child(3n + 1) { width: 7%; text-align: center; }
.is-stock :is(th, td):nth-child(3n) { width: 12.5%; text-align: center; }
.paper-three { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2em; margin-top: .6em; }
.paper-three p { min-height: 1.35em; }
.paper-three .paper-dots { display: flex; align-items: flex-end; height: 4.6em; border-bottom: .08em solid #000; }
.paper-three .paper-name { display: flex; justify-content: space-between; padding-bottom: .3em; }
@media screen and (max-width: 760px) {
  .paper-view :is(.paper-families, .paper-three) { grid-template-columns: 1fr; }
  .paper-view .paper-all { flex-wrap: wrap; gap: 0 1em; }
  .paper-view .paper-where { width: auto; }
}`;

const HEADING = 1.7; // how high a heading is in the list, in em
/** Shares rows out over pages. rows: [{ high, … }] in em, room: what fits on a page. A heading never stays behind
    alone, and a page that begins in the middle of a section keeps room to say so. */
export function share(rows, room) {
  const pages = [[]];
  let left = room;
  rows.forEach((row, k) => {
    const needs = row.high + (row.heading && rows[k + 1] ? rows[k + 1].high : 0);
    if (needs > left && pages.at(-1).length) { pages.push([]); left = room - (row.item ? HEADING : 0); }
    pages.at(-1).push(row);
    left -= row.high;
  });
  return pages;
}

/** The full record: a page with the totals and the signatures, then every instrument. */
function recordPages({ pieces, letterhead, when }, items, check, today) {
  const { el, both, inLang, crest, facts, table, signature, topOf, wide, now } = pieces;
  const day = when(today);
  const top = topOf(day, ['Setakat', 'As of']);
  const own = items.filter(item => !gone(item));
  const off = items.filter(gone);
  const all = sum(items);
  const amount = n => money(n).slice(2); // the columns say RM
  const number = n => [String(n), 'num'];
  const total = n => [amount(n), 'num'];

  // the families side by side, the shorter side first in line for the next one
  const sides = [[], []];
  const long = side => side.reduce((n, family) => n + family.sections.length + 2.6, 0);
  for (const family of families(own)) sides[long(sides[1]) < long(sides[0]) ? 1 : 0].push(family);
  const familyTable = ({ ms, en, sections }) => {
    const { n, worth } = sum(sections.flatMap(section => section.items));
    return table('is-family', [[ms, en], ['Bil.', 'No.', 'num'], ['Nilai (RM)', 'Worth', 'num']],
      sections.map(section => { const one = sum(section.items); return [section.name, number(one.n), total(one.worth)]; }),
      sections.length > 1 && el('tfoot', el('tr', el('th', both('Jumlah kecil', 'Subtotal')), el('td.num', String(n)), el('td.num', amount(worth)))));
  };
  const paid = payers(own);
  const some = own.some(item => item.paid_by);
  const state = name => own.filter(item => item.condition === name).length;

  const front = el('article.paper.is-totals', letterhead(), top('Rekod Alat Muzik', 'Instrument Record'),
    facts([
      ['Jumlah alat muzik', 'Instruments', String(all.n)],
      ['Jumlah nilai', 'Total worth', money(all.worth)],
      ['Baik atau sederhana', 'Good or fair', String(state('Good') + state('Fair'))],
      ['Rosak', 'Damaged', String(state('Damaged'))],
      ['Dihapus kira, tidak dikira', 'Written off, not counted', String(off.length)],
      check && ['Semakan stok terakhir', 'Last stock check', when(check.finished_at.slice(0, 10)) + (check.missing ? ', ' + check.missing + ' tidak dijumpai / not found' : ', semua dijumpai / all found')],
    ].filter(Boolean)),
    el('div.paper-families', sides.filter(side => side.length).map(side => el('div', side.map(familyTable)))),
    el('p.paper-all', el('span', both('Jumlah semua, ' + all.n + ' alat muzik', 'Total, ' + count(all.n, 'instrument'))), el('b', money(all.worth))),
    some && table('is-payers', [['Dibayar oleh', 'Paid for by'], ...paid.map(([who]) => (who ? [PAYERS[who], who === PAYERS[who] ? '\u00a0' : who, 'num'] : ['Belum dicatat', 'Not noted', 'num']))],
      [[el('b', both('Bilangan', 'Number')), ...paid.map(([, n]) => number(n))], [el('b', both('Nilai (RM)', 'Worth')), ...paid.map(([, , worth]) => total(worth))]]),
    el('p.paper-agree', inLang('ms', el('span', 'Nilai ialah harga dalam senarai STSO sendiri. Susut nilai tidak ditolak.')), el('span.paper-gloss', "Worth is the price in STSO's own list. Age and wear are not taken off.")),
    el('div.paper-signs',
      signature('Disediakan oleh Setiausaha', 'Prepared by the secretary'),
      signature('Disemak oleh Ketua Guru Penasihat', 'Checked by the head teacher advisor'),
      signature('Disahkan oleh Penolong Kanan Kokurikulum', 'Confirmed by the senior assistant')));

  // Every instrument. A column that nobody filled in is left out.
  const [serial, payer, year] = ['serial_no', 'paid_by', 'came_in'].map(key => items.some(item => item[key]));
  const heads = [['Bil.', 'No.', 'num'], ['Kod', 'Code'], ['Alat muzik', 'Instrument'], serial && ['No. siri', 'Serial no.', 'is-serial'], ['Keadaan', 'Condition', 'is-state'],
    payer && ['Dibayar oleh', 'Paid for by', 'is-payer'], year && ['Tahun', 'Year', 'is-year'], ['Harga (RM)', 'Price', 'num']].filter(Boolean);
  const across = heads.length;
  // How high a row is depends on its longest cell: a letter is about half an em wide, the table 59 em
  const width = 59 * (0.572 - (serial ? 0.14 : 0) - (payer ? 0.114 : 0) - (year ? 0.069 : 0)) - 1;
  const lines = (text, em) => (text ? Math.ceil(text.length * 0.53 / em) : 0);
  const high = item => { const [name, note] = describe(item); return (0.46 + 1.35 * Math.max(1, lines(name, width) + lines(note, width) * 0.9, lines(item.code, 8.6), lines(item.serial_no, 7.2), gone(item) ? 2 : 1)) * 0.92; };
  let bil = 0;
  const rows = [];
  for (const section of families(own).flatMap(family => family.sections)) {
    const { n, worth } = sum(section.items);
    rows.push({ heading: true, high: HEADING, section: section.name, n, worth });
    for (const item of section.items) rows.push({ high: high(item), item, no: bil += 1, section: section.name });
  }
  rows.push({ high: 1.9, total: true });
  if (off.length) {
    rows.push({ heading: true, high: HEADING, off: true });
    for (const item of off) rows.push({ high: high(item), item, off: true });
  }
  const named = item => { const [name, note] = describe(item); return el('td', name, note && el('span.paper-gloss', note)); };
  const line = (item, no) => el('tr', el('td.num', no ? String(no) : ''), el('td', el('b', item.code)), named(item), serial && el('td', item.serial_no), el('td', CONDITIONS[item.condition] || item.condition),
    payer && el('td', PAYERS[item.paid_by]), year && el('td', item.came_in ? String(item.came_in) : ''), el('td.num', amount(item.price_rm)));
  const heading = (words, worth) => { const th = wide(across - 1, el('th', words)); th.scope = 'rowgroup'; return el('tr.is-section', th, el('td.num', worth)); };
  const draw = row => (row.item ? line(row.item, row.no)
    : row.total ? el('tr.is-sum', wide(across - 1, el('th', both('Jumlah semua, ' + all.n + ' alat muzik', 'Total, ' + count(all.n, 'instrument')))), el('td.num', amount(all.worth)))
      : row.off ? heading(both('Dihapus kira, tidak dikira dalam jumlah', 'Written off, not counted in the total'), '')
        : heading(both(row.section + ', ' + row.n + ' alat muzik', count(row.n, 'instrument')), amount(row.worth)));
  const parts = share(rows, 68);
  const foot = page => el('footer.paper-foot', el('span', 'Rekod alat muzik STSO / STSO instrument record, ' + day + ', muka surat / page ' + page + ' of ' + (parts.length + 1)), el('span', 'Dicetak / printed ' + now()));
  front.append(foot(1));
  return [front, ...parts.map((part, k) => {
    const list = table('is-record', heads, []);
    const first = part[0];
    if (first.item) list.tBodies[0].append(heading(first.off ? both('Dihapus kira, sambungan', 'Written off, continued') : both(first.section + ', sambungan', 'continued'), ''));
    list.tBodies[0].append(...part.map(draw));
    return el('article.paper.is-list', top('Senarai Alat Muzik', 'List of Instruments', crest()), list, foot(k + 2));
  })];
}

/** The school's own form, Lampiran 19 of its co-curriculum file, with empty lines for other things in the room. */
function formPages({ pieces, letterhead }, items, year) {
  const { el, inLang } = pieces;
  const lines = stock(items).map(([name, n], k) => [k + 1 + '.', name, String(n)]);
  const most = 60; // on one page, in two halves
  const pages = [];
  for (let at = 0; at < lines.length || !pages.length; at += most) pages.push(lines.slice(at, at + most));
  const last = pages.at(-1);
  const empty = Math.min(most - last.length, Math.max(4 + (last.length % 2), 20 - last.length));
  last.push(...Array.from({ length: empty }, () => ['', '', '']));
  if (last.length % 2) last.push(['', '', '']);
  const table = own => {
    const half = own.length / 2;
    const head = ['BIL', 'KETERANGAN ASET', 'KUANTITI'].map(words => { const th = el('th', words); th.scope = 'col'; return th; });
    return el('table.paper-table.is-stock', el('thead', el('tr', head, head.map(th => th.cloneNode(true)))),
      el('tbody', own.slice(0, half).map((left, k) => el('tr', [...left, ...own[half + k]].map(words => el('td', words))))));
  };
  const signs = [['Disediakan oleh,', 'Setiausaha,', 'Orkestra Simfoni', 'SMJK Sam Tet, Ipoh'], ['Disemak oleh,', 'Ketua Guru Penasihat,', 'Orkestra Simfoni', 'SMJK Sam Tet, Ipoh'],
    ['Disahkan oleh,', 'Penolong Kanan Kokurikulum,', 'SMJK Sam Tet, Ipoh']];
  return pages.map((own, k) => inLang('ms', el('article.paper.is-form', letterhead(), el('p.paper-lampiran', 'Lampiran 19'),
    el('h2.paper-form-title', 'SENARAI STOK & INVENTORI', el('br'), 'TAHUN ' + year),
    el('div.paper-where', el('p', el('span', 'BAHAGIAN'), el('span', ':'), el('span.paper-line', 'BILIK')), el('p', el('span', 'LOKASI'), el('span', ':'), el('span.paper-line', '\u00a0'))),
    table(own),
    k === pages.length - 1 && el('div.paper-three', signs.map(([how, ...who]) => el('div', el('p', how), el('p.paper-dots'), el('p.paper-name', el('span', '('), el('span', ')')), who.map(words => el('p', words))))))));
}

/* ---------- on the screen ---------- */
/** Opens the screen over the page. t: tools from stso-teachers.js. onClosed runs once, after it closes. */
export function openRecord(t, onClosed) {
  const { element: el, button, ask, choice, field, problem } = t;
  const lbtn = (text, kind, action) => button('stso-lbtn' + (kind ? ' ' + kind : ''), text, action);
  const line = (cls, ...bits) => { const p = el('p', cls); p.append(...bits); return p; };
  const strong = text => el('b', '', text);
  const who = t.acting();
  const job = (name, fields) => ask(name, { x05: who.id(), ...fields }, NOT_YET);

  let items = null;
  let check = null; // the last stock check that was finished
  let year = t.today().slice(0, 4); // on the school's form
  let open = true;
  let busy = false;
  let back = null; // where Back goes from inside: a function, or nothing on the first page

  const dlg = el('dialog', 'stso-logins stso-assets');
  dlg.setAttribute('aria-labelledby', 'stso-assets-title');
  const head = el('header', 'stso-logins-head');
  const titles = el('div', 'stso-logins-titles');
  const title = el('h2', '', 'Instrument record');
  title.id = 'stso-assets-title';
  title.tabIndex = -1;
  const under = el('p', '');
  titles.append(title, under);
  const backButton = lbtn('', 'stso-logins-back', () => { if (!stepBack()) close(); });
  const arrow = el('span', '', '\u2190 ');
  arrow.setAttribute('aria-hidden', 'true');
  head.append(backButton, titles);
  const main = el('div', 'stso-logins-main');
  const body = el('div', 'stso-assets-body');
  main.append(body);
  dlg.append(head, main);

  function heading(text, note, backTo) {
    title.textContent = text;
    under.textContent = note;
    backButton.replaceChildren(arrow, backTo);
    dlg.scrollTop = 0;
    title.focus({ preventScroll: true });
  }
  /** A message at the top: what was saved, or why not. */
  function say(text, kind) {
    body.querySelector('.stso-found-say')?.remove();
    const p = el('p', 'stso-login-msg stso-found-say is-' + kind, text);
    p.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    p.tabIndex = -1;
    body.prepend(p);
    p.scrollIntoView({ block: 'center' });
    p.focus({ preventScroll: true });
  }

  /** Reads the list, then shows it: the first page, or another one. */
  async function load(note, show = showAll) {
    if (!items) {
      heading('Instrument record', 'What STSO owns, and what it is worth', 'Back to Home');
      body.replaceChildren(line('stso-logins-status', 'Loading\u2026'));
    }
    try {
      const [list, checks] = await Promise.all([job('asset_list'), check ? null : ask('store_check').catch(() => null)]); // without 16 there are no stock checks
      items = list.items;
      if (checks) check = checks.past[0] || null;
    } catch (error) {
      if (!open) return;
      body.replaceChildren(line('stso-logins-status is-error', error.message), ...(error.missing ? [] : [lbtn('Try again', '', () => load())]));
      if (note) say(note, 'ok'); // it was saved, only the list did not come
      return;
    }
    if (!open) return;
    show();
    if (note) say(note, 'ok');
  }

  /* ---------- the first page: the total, the papers, the sections ---------- */
  function showAll() {
    back = null;
    heading('Instrument record', 'What STSO owns, and what it is worth', 'Back to Home');
    const { n, worth } = sum(items);
    const off = items.length - n;
    const top = el('section', 'stso-assets-top');
    top.append(line('stso-assets-worth', strong(money(worth)), ' ', el('span', '', 'for ' + count(n, 'instrument'))),
      line('stso-assets-note', "The prices are the ones in STSO's own list. Age and wear are not taken off." + (off ? ' ' + (off === 1 ? '1 more is written off: it is' : off + ' more are written off: they are') + ' on the list, but not counted.' : '')));

    const papers = el('section', 'stso-assets-papers');
    const one = (words, about, ...acts) => { const box = el('div', ''); box.append(el('h3', '', words), el('p', '', about), ...acts); return box; };
    const pick = el('select', '');
    pick.setAttribute('aria-label', 'Year on the form');
    const now = Number(t.today().slice(0, 4));
    for (const y of [now - 1, now, now + 1]) { const option = el('option', '', String(y)); option.selected = String(y) === year; pick.append(option); }
    pick.addEventListener('change', () => { year = pick.value; });
    const form = el('div', 'stso-login-acts');
    form.append(lbtn('Print the form', '', printForm), pick);
    const excel = lbtn('Save as Excel', '', () => saveExcel(excel));
    papers.append(one('Full record', 'The totals with room for three signatures, then every instrument with its price.', lbtn('Print the record', 'is-hot', printRecord)),
      one("The school's form", 'Lampiran 19 of the co-curriculum file: what there is and how many, without prices.', form),
      one('Excel', 'The same lists, to change or send on. The totals follow your changes.', excel));

    const paid = payers(items);
    const missing = paid.find(([name]) => !name)?.[1] || 0;
    const noted = el('section', 'stso-assets-paid');
    const known = paid.filter(([name]) => name).map(([name, own]) => name + ' ' + own).join(', ');
    noted.append(el('h3', '', 'Who paid for them'),
      line('', known ? known + (missing ? ', not noted ' + missing : '') + '.' : 'Nobody has written this down yet. The record works without it.'));
    if (missing) noted.append(lbtn(known ? 'Fill in the rest' : 'Fill it in', '', () => showItems('Not noted yet', item => !gone(item) && !item.paid_by)));
    if (paid.some(([name]) => name === 'Government' || name === 'Gift')) {
      noted.append(line('stso-assets-note', "Ask the school's asset officer about the ones that the government paid for or that were a gift: they may belong in the school's own asset register (KEW.PA) too."));
    }

    const most = Math.max(...families(items).flatMap(family => family.sections.map(section => sum(section.items).worth)), 1);
    const lists = families(items).map(({ en, sections }) => {
      const box = el('section', 'stso-assets-family');
      const own = sum(sections.flatMap(section => section.items));
      const name = el('h3', '', en);
      name.append(' ', el('small', '', count(own.n, 'instrument') + ', ' + money(own.worth)));
      box.append(name, ...sections.map(section => {
        const each = sum(section.items);
        const row = button('stso-assets-row', null, () => showItems(section.name, item => item.section === section.name));
        const bar = el('span', 'stso-assets-bar');
        bar.style.setProperty('--long', (each.worth / most * 100).toFixed(1) + '%');
        const n = el('span', 'stso-assets-n', String(each.n));
        n.append(el('span', 'stso-sr', each.n === 1 ? ' instrument' : ' instruments')); // said, not shown
        row.append(strong(section.name), ' ', n, ' ', bar, el('span', 'stso-assets-rm', money(each.worth)));
        return row;
      }));
      return box;
    });
    body.replaceChildren(top, papers, noted, ...lists, line('stso-assets-note', 'A price or a name is wrong? Change it on Home, under All Records, Instruments. The record follows at once.'));
  }

  /* ---------- the instruments of one section, or all that miss something ---------- */
  /** which: says of an instrument whether it belongs on this page. */
  function showItems(name, which) {
    const own = items.filter(which);
    if (!own.length) { showAll(); return; } // everything has been filled in
    back = showAll;
    const { n, worth } = sum(own);
    heading(name, count(n, 'instrument') + ', ' + money(worth), 'Back to the record');
    const picked = new Set();
    const boxes = [];
    const bar = el('div', 'stso-logins-bulk is-idle');
    const words = line('stso-bulk-note', '');
    words.setAttribute('role', 'status');
    const go = lbtn('Write who paid', 'is-hot', () => showForm(name, which, own.filter(item => picked.has(item.code))));
    bar.append(words, go);
    const draw = () => {
      words.textContent = picked.size ? count(picked.size, 'instrument') + ' ticked' : 'Tick the instruments that were paid for in the same way.';
      go.disabled = !picked.size;
      bar.classList.toggle('is-idle', !picked.size);
      for (const { box, codes } of boxes) {
        const on = codes.filter(code => picked.has(code)).length;
        box.checked = on === codes.length;
        box.indeterminate = on > 0 && on < codes.length;
      }
    };
    /** A box to tick for one instrument, or for many at once. */
    const tick = (codes, cls, ...inside) => {
      const label = el('label', 'stso-tick ' + cls);
      const box = el('input', '');
      box.type = 'checkbox';
      box.addEventListener('change', () => { for (const code of codes) { if (box.checked) picked.add(code); else picked.delete(code); } draw(); });
      boxes.push({ box, codes });
      label.append(box, ...inside);
      return label;
    };
    const sections = families(own).flatMap(family => family.sections);
    const lists = sections.map(section => {
      const box = el('section', 'stso-assets-list');
      const rows = el('ul', '');
      for (const item of section.items) {
        const li = el('li', '');
        const about = el('span', 'stso-assets-item');
        const origin = [item.paid_by, item.came_in].filter(Boolean).join(', ');
        const [called, note] = describe(item);
        about.append(strong(item.code), el('span', '', called), el('span', 'stso-assets-rm', gone(item) ? 'Written off' : money(item.price_rm)),
          el('small', '', [note, item.condition === 'Damaged' && 'Damaged', origin && (item.paid_by ? 'Paid for by ' : 'Came in ') + origin].filter(Boolean).join('. ')));
        li.append(tick([item.code], '', about));
        rows.append(li);
      }
      if (section.items.length > 1) box.append(tick(section.items.map(item => item.code), 'is-all', strong('All ' + section.items.length + (section.name === name ? '' : ', ' + section.name))));
      box.append(rows);
      return box;
    });
    if (sections.length > 1) {
      const every = el('section', 'stso-assets-list');
      every.append(tick(own.map(item => item.code), 'is-all', strong('All ' + own.length + ' instruments')));
      lists.unshift(every);
    }
    body.replaceChildren(...lists, bar);
    draw();
  }

  /** Who paid for the ticked ones, and the year they came. */
  function showForm(name, which, chosen) {
    back = () => showItems(name, which);
    heading('Who paid for ' + (chosen.length === 1 ? chosen[0].code : 'these ' + chosen.length) + '?', '', 'Back to the list');
    const same = key => (chosen.every(item => (item[key] || '') === (chosen[0][key] || '')) ? chosen[0][key] || '' : null);
    const box = el('section', 'stso-found stso-assets-form');
    const payer = choice('Paid for by', [...Object.keys(PAYERS), 'Not known'], same('paid_by'));
    const came = field(chosen.length === 1 ? 'Year it came' : 'Year they came', { hint: same('came_in') === null ? 'They do not have the same year now. Leave this empty to keep it so.' : 'For example 2014. Leave it empty if nobody knows.', max: 4 });
    came.input.inputMode = 'numeric';
    came.input.value = same('came_in') || '';
    const go = lbtn('Save for ' + (chosen.length === 1 ? chosen[0].code : chosen.length + ' instruments'), 'is-hot is-wide', async () => {
      const typed = came.input.value.trim();
      problem(came.input, '');
      const x04 = payer.value === 'Not known' ? 'None' : payer.value;
      const x06 = typed || (same('came_in') ? 'None' : '');
      if (typed && !(/^\d{4}$/.test(typed) && typed >= '1950' && typed <= t.today().slice(0, 4))) { problem(came.input, 'Type the year with four digits, from 1950 to ' + t.today().slice(0, 4) + '.'); return; }
      if (!x04 && !x06) { problem(came.input, 'Choose who paid, or type the year.'); return; }
      if (busy || !who.named()) return;
      busy = true;
      go.disabled = true;
      go.textContent = 'Saving\u2026';
      try {
        const { message } = await job('asset_note', { x03: chosen.map(item => item.code).join(','), x04, x06 });
        if (open) await load(message, back || showAll);
      } catch (error) {
        if (!open) return;
        go.disabled = false;
        go.textContent = 'Try again';
        say(error.message, 'error');
      } finally {
        busy = false;
      }
    });
    if (chosen.length > 1) box.append(line('stso-assets-note', ...chosen.flatMap((item, k) => [el('span', '', item.code + (k < chosen.length - 1 ? ',' : '')), ' '])));
    box.append(...(who.field ? [who.field] : []), payer.set, came.wrap, go);
    body.replaceChildren(box);
  }

  /* ---------- paper and Excel ---------- */
  const printRecord = () => t.printPages('Instrument record', file => ({ pages: recordPages(file, items, check, t.today()),
    note: 'The secretary, the head teacher advisor and the senior assistant for co-curriculum sign the first page.' }), { css: PAPER });
  const printForm = () => t.printPages("The school's form, " + year, file => ({ pages: formPages(file, items, year),
    note: 'Write the room and the place by hand. The empty lines are for other things in the room, such as music stands.' }), { css: PAPER });
  async function saveExcel(from) {
    if (busy) return;
    busy = true;
    try {
      const { workbook, save } = await t.files();
      save('STSO-instrument-record-' + t.today() + '.xlsx', workbook(sheets(items, { day: t.dateTime(t.today()), year })), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      from.textContent = 'Saved in your downloads';
      setTimeout(() => { from.textContent = 'Save as Excel'; }, 4000);
    } catch (error) {
      say(error.message, 'error');
    }
    busy = false;
  }

  /* ---------- opening and closing ---------- */
  function stepBack() {
    if (!back) return false;
    back();
    return true;
  }
  function close() {
    if (!open) return;
    open = false;
    dlg.close();
    dlg.remove();
    onClosed();
  }
  dlg.addEventListener('cancel', event => { event.preventDefault(); if (!stepBack()) close(); });
  document.body.append(dlg);
  dlg.showModal();
  load();
  return { close, back: stepBack };
}
