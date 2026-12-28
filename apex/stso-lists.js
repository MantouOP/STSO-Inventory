/* STSO teachers' app: Add a list. A teacher copies the students or the instruments in Excel and
   pastes them here. This file finds the columns and shows what becomes of every line; what is new
   and what is not, the database says (sql/28_real_lists.sql, docs/REAL_LISTS.md). Only the columns
   that are needed are sent. An IC number, a phone number or an address on the list stays here.
   stso-teachers.js loads this file only when a teacher opens it. */
import { screen } from './stso-guard.js';

const NOT_YET = 'Adding a list needs one more step on the database (28_real_lists.sql). Ask the person who looks after the system.';
/** The database takes this many lines at once, in at most 4 pieces of 32767 bytes. */
export const MOST = 500;
const ROOM = 30000;

/* ---------- reading what was pasted ---------- */

/** A cell in one line, and nothing for "-", "n/a", "tiada" and an error of Excel. */
const tidy = cell => {
  const text = cell.replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 400);
  return /^([-\u2013\u2014]+|n\/?a|nil|none|null|tiada|#(n\/a|ref!|value!|name\?|div\/0!|null!|num!))$/i.test(text) ? '' : text;
};

/** What Excel and Google Sheets copy: a tab between two cells, and quotes around a cell with a line break in it.
    Word has no quotes, and copies what stands outside a table as a line of one cell: { alone: true }. The text of a
    .csv file works too. Gives [{ line, cells }] without the empty lines. */
export function readTable(text) {
  const top = text.split(/\r\n?|\n/).filter(line => line.trim()).slice(0, 20);
  const between = ['\t', ';', ','].find(sign => top.filter(line => line.includes(sign)).length > top.length / 2) || '\t';
  const next = new RegExp('"((?:[^"]|"")*)"(?=[' + between + '\\r\\n]|$)|[^' + between + '\\r\\n]*', 'y');
  const rows = [];
  let cells = [];
  let line = 1;
  let at = 0;
  while (at <= text.length) {
    next.lastIndex = at;
    const [all, quoted] = next.exec(text);
    cells.push(tidy(quoted === undefined ? all : quoted.replaceAll('""', '"')));
    at += all.length;
    if (text[at] === between) { at += 1; continue; }
    if (cells.some(Boolean)) rows.push({ line, cells, ...(between === '\t' && cells.length === 1 ? { alone: true } : {}) });
    cells = [];
    line += 1;
    at += text.startsWith('\r\n', at) ? 2 : 1;
  }
  return rows;
}

/** Only for comparing: "Double Bass", "double-bass" and "DOUBLE BASS " are one. */
const plain = text => text.toUpperCase().replace(/[^\p{L}\p{N}]+/gu, '');
const words = text => ' ' + text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';

/* What a section can be called on a list: in Malay, in Chinese, in short. It is only a guess, and the teacher sees it. */
const ALSO = {
  Violin: 'biola,vln,\u5c0f\u63d0\u7434', Viola: 'vla,\u4e2d\u63d0\u7434', Cello: 'selo,violoncello,vc,\u5927\u63d0\u7434', 'Double Bass': 'contrabass,contra bass,kontrabas,bass,\u4f4e\u97f3\u63d0\u7434',
  Piccolo: 'pikolo,\u77ed\u7b1b', Flute: 'flut,\u957f\u7b1b', Oboe: 'obo,\u53cc\u7c27\u7ba1', Clarinet: 'klarinet,\u5355\u7c27\u7ba1', 'Bass Clarinet': 'klarinet bass,\u4f4e\u97f3\u5355\u7c27\u7ba1', Bassoon: 'basun,\u5927\u7ba1,\u5df4\u677e',
  'Alto Saxophone': 'alto sax,sax alto,saxophone alto,saksofon alto,\u4e2d\u97f3\u8428\u514b\u65af', 'Tenor Saxophone': 'tenor sax,sax tenor,saxophone tenor,saksofon tenor,\u6b21\u4e2d\u97f3\u8428\u514b\u65af',
  'Baritone Saxophone': 'baritone sax,bari sax,sax baritone,saxophone baritone,saksofon bariton,\u4e0a\u4f4e\u97f3\u8428\u514b\u65af', 'Double French Horn': 'french horn,horn,f horn,\u5706\u53f7,\u6cd5\u56fd\u53f7',
  Trumpet: 'trompet,\u5c0f\u53f7', Trombone: 'trombon,\u957f\u53f7', 'Bass Trombone': 'trombon bass,\u4f4e\u97f3\u957f\u53f7', Euphonium: 'eufonium,\u4e0a\u4f4e\u97f3\u53f7', Tuba: '\u5927\u53f7', Percussion: 'perkusi,drum,timpani,\u6253\u51fb\u4e50'
};
/** The section that a word means: { name, sure }. "1st Violin" and "Violins 2" are the violins, but not for sure. */
export function sectionOf(word, sections) {
  const same = text => sections.find(name => plain(name) === plain(text));
  if (same(word)) return { name: same(word), sure: true };
  const short = words(word).replace(/ (\d+(st|nd|rd|th)?|i{1,3}|first|second|pertama|kedua|section|seksyen|bahagian) /g, ' ').replace(/ (\d+(st|nd|rd|th)?|i{1,3}) /g, ' ').trim();
  const tries = [short, short.replace(/s$/, '')];
  const name = short && (tries.map(same).find(Boolean) || sections.find(one => (ALSO[one] || '').split(',').some(other => other && tries.some(text => plain(text) === plain(other)))));
  return { name: name || '', sure: false };
}

/* The price of each instrument on STSO's own borrowing form. Many lists of instruments have none. */
export const FORM_PRICES = {
  Violin: 700, Viola: 2500, Cello: 3500, 'Double Bass': 10000, Piccolo: 6000, Flute: 3450, Oboe: 8500, Clarinet: 3200, 'Bass Clarinet': 5000, Bassoon: 17000, Trumpet: 2000,
  'Double French Horn': 5000, Trombone: 2500, 'Bass Trombone': 5550, Euphonium: 5700, Tuba: 20000, 'Alto Saxophone': 4000, 'Tenor Saxophone': 4500, 'Baritone Saxophone': 6000
};
/** "RM 1,200.00" is 1200.00. What is no price stays as it is, and the database says so. */
export const price = cell => {
  const n = cell.replace(/^(rm|myr)|\/-$|\s/gi, '').replace(/,(?=\d{3}(\D|$))/g, '');
  return /^\d+(\.\d+)?$/.test(n) ? n : cell;
};
const CONDITIONS = {
  Good: 'good,good condition,very good,excellent,ok,new,baik,sangat baik,baru,elok,bagus,\u597d,\u826f\u597d,\u65b0', Fair: 'fair,average,used,sederhana,memuaskan,\u4e00\u822c,\u666e\u901a',
  Damaged: 'damaged,broken,needs repair,need repair,spoiled,spoilt,rosak,perlu dibaiki,\u574f,\u635f\u574f', 'Written Off': 'written off,write off,dihapus kira,hapus kira,lupus,dilupuskan,\u62a5\u5e9f'
};
/** "Baik" is Good. A word that is not here stays as it is. */
export const condition = cell => Object.keys(CONDITIONS).find(name => CONDITIONS[name].split(',').some(word => plain(word) === plain(cell))) || cell;

/* ---------- which column is what ---------- */

const CLASS = /^(t|f|ting|tingkatan|form)?[ .]*[1-6] ?-?[ \p{L}]*\p{L}|^(peralihan|remove)\b/iu;
const share = (cells, test) => (cells.length ? cells.filter(test).length / cells.length : 0);
const known = (cell, sections) => !!sectionOf(cell, sections).name;

/* For each kind of list, what the database keeps. heads: how the head of its column can read. looks: a test for one
   cell. strict: the head alone is not enough, because "Instrument" can stand over Violin and over Yamaha V5.
   byHead: only the head can tell. different: every line has another one. number: under a head that we don't know, numbers
   can be anything, for example the year when it was bought. */
export const FIELDS = {
  students: [
    { id: 'name', label: 'Name', needed: 'names', heads: 'name,full name,student,student name,name of student,member,nama,nama penuh,nama murid,nama pelajar,nama ahli,murid,pelajar,ahli,\u59d3\u540d,\u540d\u5b57,\u5b66\u751f\u59d3\u540d',
      looks: cell => !/\d/.test(cell) && !cell.includes('@m') && (/\p{L} \p{L}/u.test(cell) || /^\p{Script=Han}{2,5}$/u.test(cell)) },
    { id: 'class', label: 'Class', needed: 'classes', heads: 'class,class name,kelas,nama kelas,\u73ed\u7ea7,\u73ed', looks: cell => CLASS.test(cell) && cell.length <= 20 },
    { id: 'section', label: 'Section', needed: 'sections', heads: 'section,seksyen,bahagian,instrument,instrumen,jenis instrumen,alat muzik,alat,\u4e50\u5668,\u58f0\u90e8', looks: known, strict: true },
    { id: 'form', label: 'Form, if separate', heads: 'form,tingkatan,ting,\u5e74\u7ea7', looks: cell => /^(t|f|form|tingkatan)?[ .]*[1-6]$|^(peralihan|remove)$/i.test(cell), byHead: true, strict: true }
  ],
  instruments: [
    { id: 'code', label: 'Code', needed: 'codes', heads: 'code,instrument code,kod,kod instrumen,kod alat,no instrumen,no instrument,instrument no,label,\u7f16\u53f7',
      looks: cell => /^\p{L}[\p{L} ]*[ ._/-]*\d{1,4}[a-z]?$/iu.test(cell), different: true },
    { id: 'section', label: 'Section', needed: 'sections', heads: 'section,seksyen,bahagian,instrument type,type of instrument,type,jenis,jenis instrumen,jenis alat,instrument,instrumen,alat muzik,alat,\u4e50\u5668', looks: known, strict: true },
    { id: 'price', label: 'Price', needed: 'prices', heads: 'price,price rm,unit price,harga,harga rm,harga seunit,nilai,nilai rm,value,worth,cost,kos,rm,\u4ef7\u683c,\u5355\u4ef7',
      looks: cell => Number(price(cell)) >= 50, number: true },
    { id: 'brand', label: 'Brand', heads: 'brand,make,maker,brand and model,brand model,jenama,jenama model,jenama dan model,\u54c1\u724c,\u724c\u5b50', also: 'instrument,instrumen', byHead: true },
    { id: 'serial', label: 'Serial number', heads: 'serial number,serial no,serial,no siri,nombor siri,siri,\u5e8f\u5217\u53f7', byHead: true },
    { id: 'condition', label: 'Condition', heads: 'condition,keadaan,status,\u72b6\u51b5,\u72b6\u6001', looks: cell => condition(cell) in CONDITIONS, strict: true },
    { id: 'remark', label: 'Remark', heads: 'remark,remarks,note,notes,comment,comments,catatan,nota,ulasan,\u5907\u6ce8', byHead: true },
    { id: 'model', label: 'Model, if separate', heads: 'model,\u578b\u53f7', byHead: true }
  ]
};
/* Heads of columns that are never used, also when a word of the lists above is in them: "Nama ibu bapa". */
const NEVER = 'no,bil,nombor,ic,kp,k p,mykad,mykid,kad pengenalan,telefon,tel,phone,hp,h p,mobile,handphone,alamat,address,email,e mail,emel,e mel,ibu,bapa,penjaga,waris,parent,parents,guardian,mother,father,jantina,gender,sex,'
  + 'jawatan,post,position,saiz,size,baju,attire,tarikh,date,umur,age,kaum,race,agama,religion,tahun,year,paid,\u7535\u8bdd,\u5730\u5740,\u6027\u522b,\u5bb6\u957f,\u8eab\u4efd\u8bc1';
const says = (head, list) => list.split(',').some(word => (/\p{Script=Han}/u.test(word) ? head.includes(word) : words(head).includes(' ' + word + ' ')));
const is = (head, list) => list.split(',').some(word => plain(word) === plain(head));
/** How much the head of a column speaks for a field: 4 it is its name, 3 its name is in it, below 0 it is something else. */
const byHead = (head, field) => (!head ? 0 : is(head, field.heads) ? 4 : is(head, field.also || '-') ? 2 : says(head, NEVER) ? -9 : says(head, field.heads) ? 3 : 0);

/** Where the heads of the columns stand, and which column is what:
    { head: index of that row or -1, columns: { name: 1, class: 2, section: 'above' } }. A section or a class can
    also stand in a line of its own above the lines it is for: 'above'. */
export function findColumns(rows, kind, sections) {
  const fields = FIELDS[kind];
  const width = Math.max(0, ...rows.map(row => row.cells.length));
  const strength = cell => (cell.length < 40 && !/\d/.test(cell) ? Math.max(0, ...fields.map(field => byHead(cell, field))) : 0);
  const top = rows.slice(0, 15);
  let head = top.findIndex(row => row.cells.filter(cell => strength(cell) > 1).length > 1);
  // Only one head that we know: then it has to be the whole word, and nothing in that line can be data. "Senarai ahli" is a title.
  if (head < 0) head = top.findIndex(row => row.cells.some(cell => strength(cell) === 4) && !row.cells.some(cell => cell && strength(cell) < 2 && fields.some(field => field.looks?.(cell, sections))));
  const body = rows.slice(head + 1).filter(row => !titleOf(row, sections));
  const heads = head < 0 ? [] : rows[head].cells;
  const chances = [];
  for (let column = 0; column < width; column += 1) {
    const cells = body.map(row => row.cells[column] || '').filter(Boolean);
    if (!cells.length && !heads[column]) continue;
    for (const field of fields) {
      const fromHead = byHead(heads[column], field);
      let fromCells = field.looks ? share(cells, cell => field.looks(cell, sections)) : 0;
      if (field.different && new Set(cells.map(plain)).size < cells.length * 0.9) fromCells = 0;
      if (field.number && !cells.some(cell => field.looks(cell) && !/^(19|20)\d\d$/.test(cell))) fromCells = 0; // all of them can be years. A trumpet for 2000 among others is a price
      if (!fromHead && (field.byHead || (field.number && heads[column]))) continue;
      const sure = fromHead === 4 && (!field.strict || !cells.length); // "Class" comes before "Class 2025", also while it is empty
      const score = fromHead + fromCells * 2 + (sure ? 1.5 : 0) - (field.strict && fromHead && cells.length && fromCells < 0.2 ? 3 : 0);
      if (score >= 1.2) chances.push({ field: field.id, column, score });
    }
  }
  const columns = {};
  for (const { field, column } of chances.sort((a, b) => b.score - a.score)) {
    if (!(field in columns) && !Object.values(columns).includes(column)) columns[field] = column;
  }
  for (const field of ['section', 'class']) {
    if (!(field in columns) && fields.some(one => one.id === field) && rows.some(row => titleOf(row, sections)?.[field])) columns[field] = 'above';
  }
  return { head, columns };
}

/* What stands over several sections. It ends the section before it, and it is no instrument. */
const FAMILIES = 'string,strings,wind,winds,woodwind,woodwinds,brass,alat tali,alat tiupan,tiupan kayu,tiupan loyang,\u5f26\u4e50,\u6728\u7ba1,\u94dc\u7ba1';

/** A line with only the name of a section or of a class in it stands above the lines it is for. */
function titleOf(row, sections) {
  const filled = row.cells.filter(Boolean);
  if (filled.length !== 1) return null;
  if (is(filled[0], FAMILIES)) return { section: '' };
  if (known(filled[0], sections)) return { section: filled[0] };
  return CLASS.test(filled[0]) && filled[0].length <= 20 && !/ \p{L}+ \p{L}|\d{4}/u.test(filled[0]) ? { class: filled[0] } : null; // "2 Januari 2026" is no class
}

/** What is on the list: { lines: [{ line, cells, title }], loose: [{ line, text }] }. title is the section or the class
    above a line, loose is what stands outside the table and belongs to no line.
    A title is known by its words, or by its place. STSO's own lists are tables in Word: for each section a title, the
    heads and the lines. There "Saxophone", which is no section here, still ends the section before it, and the teacher
    is asked about it; and "Piccolo" in the table of the flutes is an instrument. */
export function dataOf(rows, kind, { head, columns }, sections) {
  const top = head < 0 ? null : rows[head].cells.join('\t');
  const heads = i => !!rows[i] && rows[i].cells.join('\t') === top;
  const only = ({ cells }) => (cells.filter(Boolean).length === 1 ? cells.find(Boolean) : '');
  const own = FIELDS[kind].map(field => columns[field.id]).filter(column => typeof column === 'number');
  const wide = rows.some(({ cells }) => cells.length > 1);
  const tops = [...rows.keys()].filter(heads);
  // Every table has its title right above its heads. Not so when the heads only come again on the next page: then most of what stands there is no title
  const each = tops.length > 1 && tops.every(i => i > 0 && only(rows[i - 1])) && share(tops, i => titleOf(rows[i - 1], sections)) >= 0.5;
  const outside = wide && rows.some(row => row.alone && titleOf(row, sections)); // the titles are lines of their own, outside the tables
  const lines = [];
  const loose = [];
  let above = {};
  let titled = -2;
  rows.forEach((row, i) => {
    if (heads(i)) return; // also again, for each section or on every page
    const alone = wide && row.alone;
    const placed = alone || (each && heads(i + 1));
    const title = placed || !(each || outside) || is(only(row), FAMILIES) ? titleOf(row, sections) : null;
    const before = lines[lines.length - 1];
    if (title) {
      above = { ...above, ...title };
      titled = title.section === '' ? titled : i; // under "Woodwind" stands another title
    } else if (placed && titled !== i - 1 && (heads(i + 1) || i < head)) above = columns.section === 'above' ? { ...above, section: only(row) } : {};
    else if (i < head) return;
    else if (alone) { // a cell with several lines goes on here. "*4 violins no label" is a note about none of them
      const end = before ? before.cells.length - 1 : -1;
      if (titled !== i - 1 && end > 0 && [columns.condition, columns.remark].includes(end) && !row.cells[0].startsWith('*')) before.cells = [...before.cells.slice(0, end), (before.cells[end] + ' ' + row.cells[0]).trim()];
      else loose.push({ line: row.line, text: row.cells[0] });
    } else if (own.some(column => row.cells[column])) lines.push({ line: row.line, cells: row.cells, title: above }); // not only a number, or the total at the end
  });
  return { lines, loose };
}

/** An IC number or a phone number in the same cell as a name or a class stays here too. */
const PRIVATE = /(^|\D)[([]?(\d{6}[- ]?\d{2}[- ]?\d{4}|\+?6?01\d[- ]?\d{3,4}[- ]?\d{4})(?!\d)[)\]]?/g;
const without = cell => (cell.search(PRIVATE) < 0 ? cell : cell.replace(PRIVATE, '$1 ').replace(/\s+/g, ' ').replace(/^[ ,;:/.-]+|[ ,;:/-]+$/g, ''));

/** The lines of the list as the database wants them: [{ line, row }].
    means: Map of a section as the list writes it -> the section it is. same: true when an empty section or class is
    the one of the line above, as in a table with merged cells. */
export function takeRows(rows, kind, found, sections, { means = new Map(), same = false } = {}) {
  const { columns } = found;
  const last = {};
  const out = [];
  for (const { line, cells, title } of dataOf(rows, kind, found, sections).lines) {
    const get = id => {
      const column = columns[id];
      if (column === 'above') return title[id] || '';
      if (typeof column === 'string') return column.slice(1); // '=Violin': the same for every line
      const cell = cells[column] || '';
      if (same && (id === 'section' || id === 'class' || id === 'form')) { last[id] = cell || last[id]; return last[id] || ''; }
      return cell;
    };
    const word = columns.section === 'above' && sectionOf(get('code'), sections).sure ? get('code') : get('section'); // "Piccolo" among the flutes
    const section = means.has(plain(word)) ? means.get(plain(word)) || word : sectionOf(word, sections).name || word;
    const both = (first, second) => [get(first), get(second)].filter(Boolean).join(' ');
    out.push({ line, row: kind === 'students' ? [get('name').replace(/^[([]?\d{1,3} ?[.)\]:] ?(?=\D)/, ''), both('form', 'class'), section].map(without)
      : [get('code'), section, both('brand', 'model'), get('serial'), columns.price === 'form' ? String(FORM_PRICES[section] || '') : price(get('price')), condition(get('condition')), get('remark')] });
  }
  return out;
}

/** The sections that the list calls something else: [{ word, n, guess }], n is for how many lines. */
export function otherWords(rows, kind, found, sections) {
  const all = new Map();
  const { columns } = found;
  if (typeof columns.section === 'string' && columns.section !== 'above') return [];
  const count = word => {
    if (!word || sectionOf(word, sections).sure) return;
    const one = all.get(plain(word)) || { word, n: 0, guess: sectionOf(word, sections).name };
    one.n += 1;
    all.set(plain(word), one);
  };
  for (const { cells, title } of dataOf(rows, kind, found, sections).lines) count(columns.section === 'above' ? title.section : cells[columns.section]);
  return [...all.values()];
}

/** The rows as text for the database, each piece cut between two rows. More than 4 pieces do not fit. */
export function pieces(rows) {
  const out = [];
  let used = Infinity;
  for (const row of rows) {
    const text = JSON.stringify(row);
    const size = new TextEncoder().encode(text).length + 1;
    if (used + size > ROOM) { out.push(text); used = size; } else { out[out.length - 1] += ',' + text; used += size; }
  }
  return out;
}

/* ---------- the screen ---------- */

const KINDS = { Students: 'students', Instruments: 'instruments' };
const count = (n, kind) => n + ' ' + (n === 1 ? kind.slice(0, -1) : kind);
const lines = n => n + (n === 1 ? ' line' : ' lines');
/* The columns of the tables on the screen, in the order of the rows */
const SHOWN = { students: ['Name', 'Class', 'Section'], instruments: ['Code', 'Section', 'Brand', 'Serial number', 'Price (RM)', 'Condition', 'Remark'] };
const NEEDS = {
  students: 'Every student needs a name, a class and a section. Nothing else is read: IC numbers, phone numbers and addresses on your list stay on this computer.',
  instruments: 'Every instrument needs a code and a section. The price can come from your list or from the borrowing form. Brand, serial number, condition and remark are kept when your list has them.'
};
/* A list as it can look, with made-up names */
const EXAMPLE = {
  students: [['Name', 'Class', 'Section'], ['Lim Jia Hui', '5 Bestari', 'Violin'], ['Daniel Raj', '4 Cemerlang', 'Cello'], ['Siti Aisyah', '3 Dedikasi', 'Flute']],
  instruments: [['Code', 'Section', 'Price'], ['Violin-1', 'Violin', '700'], ['Violin-2', 'Violin', '700'], ['Cello-1', 'Cello', '3500']]
};
const ONE = { students: 'Only one student? Type a line: Lim Jia Hui, 5 Bestari, Violin', instruments: 'Only one instrument? Type a line: Cello-1, Cello, 3500' };
/** An amount as people read it, and what is no amount as it is. */
const amount = text => (/^\d+(\.\d+)?$/.test(text) ? Number(text).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : text);

export function openLists(t, onClosed) {
  const { element: el, button, ask, choice } = t;
  let changed = false;
  const page = screen(t, 'stso-lists', 'Add a list', 'Many students or instruments at once, copied from Excel', () => {
    if (changed) window.apex?.region('todo').refresh(); // the numbers on Home
    onClosed();
  });
  const lbtn = (words, variant, action) => button('stso-lbtn' + (variant ? ' ' + variant : ''), words, action);
  /** A table. rows: the heads first. The roles keep it a table for a screen reader when a phone shows its lines as blocks. */
  const tableOf = (rows, look = '') => {
    const part = (tag, role, inside, name = '') => { const it = el(tag, name); it.setAttribute('role', role); it.append(...inside); return it; };
    const line = (cells, tag, role) => part('tr', 'row', cells.map(cell => part(tag, role, cell ? [cell] : [])));
    return part('table', 'table', [part('thead', 'rowgroup', [line(rows[0], 'th', 'columnheader')]), part('tbody', 'rowgroup', rows.slice(1).map(cells => line(cells, 'td', 'cell')))], look);
  };
  const body = el('div', 'stso-lists-body');
  page.main.append(body);
  page.dlg.addEventListener('cancel', event => { if (back) { event.preventDefault(); back(); } }); // Esc is one step back

  let kind = 'students';
  let here = null;   // what the database has: { students, instruments, sections }
  let pasted = '';
  let back = null;   // one step back inside this screen
  let turn = 0;      // answers that come too late are not shown

  async function start(said = '') {
    const mine = ++turn;
    try {
      here = await ask('list_start', {}, NOT_YET);
      if (mine !== turn || !page.dlg.isConnected) return;
      paste();
      page.say(said);
    } catch (error) {
      if (mine !== turn) return;
      page.say(error.message, true);
      body.replaceChildren(...(error.missing ? [] : [lbtn('Try again', 'is-hot', () => start())]));
    }
  }

  // ---------- 1. what is on the list, and the box to paste it in ----------
  function paste() {
    back = null;
    turn += 1;
    const form = el('form', 'stso-lists-paste');
    const what = choice('What is on your list?', Object.keys(KINDS), Object.keys(KINDS).find(name => KINDS[name] === kind));
    const needs = el('p', 'stso-lists-note');
    const now = el('p', 'stso-lists-note');
    const aside = el('div', 'stso-lists-example-list');
    const wrap = el('label', 'stso-logins-field');
    const box = el('textarea', '');
    Object.assign(box, { rows: 9, spellcheck: false, autocomplete: 'off', value: pasted });
    box.setAttribute('wrap', 'off');
    wrap.append(el('span', '', 'Your list'), el('small', 'stso-login-note', 'In Excel or Word, mark the whole list with the names of its columns and press Ctrl + C. Click in this box and press Ctrl + V.'), box);
    const go = lbtn('Look at the list', 'is-hot');
    go.type = 'submit';
    const empty = lbtn('Get an empty list for Excel', '', () => emptyList(empty));
    const acts = el('div', 'stso-lists-acts');
    acts.append(go, empty);
    const words = () => {
      needs.textContent = NEEDS[kind];
      now.textContent = 'In the app now: ' + count(here[kind], kind) + '. Nothing is saved before you have seen what becomes of every line.';
      aside.replaceChildren(el('h3', '', 'It can look like this'), tableOf(EXAMPLE[kind]), el('p', 'stso-lists-note', 'More columns, other names for them in English, Malay or Chinese, and another order are fine.'), el('p', 'stso-lists-note', ONE[kind]));
    };
    what.set.addEventListener('change', () => { kind = KINDS[what.value]; words(); });
    words();
    form.append(what.set, needs, wrap, acts, now);
    form.addEventListener('submit', event => { event.preventDefault(); read(box); });
    box.addEventListener('input', event => { if (event.inputType === 'insertFromPaste') read(box); });
    const both = el('div', 'stso-lists-first');
    both.append(form, aside);
    body.replaceChildren(both);
    if (pasted) { box.focus(); box.select(); } // the next paste takes its place
  }

  /** A list with the right columns, for somebody who starts with paper. */
  async function emptyList(from) {
    try {
      const { workbook, save } = await t.files();
      const students = kind === 'students';
      save('STSO-' + kind + '.xlsx', workbook([
        { name: students ? 'Students' : 'Instruments', bold: [0], freeze: 1, page: students ? 'portrait' : 'landscape', wide: students ? [36, 16, 22] : [14, 22, 26, 18, 10, 14, 34], rows: [SHOWN[kind]] },
        { name: 'Words to use', bold: [0], page: 'portrait', wide: [26, 14], rows: [['Section', ...(students ? [] : ['Condition'])],
          ...here.sections.map((name, i) => [name, ...(students || i > 3 ? [] : [Object.keys(CONDITIONS)[i]])])] }]),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      from.textContent = 'Saved in your downloads';
      setTimeout(() => { from.textContent = 'Get an empty list for Excel'; }, 4000);
    } catch (error) {
      page.say(error.message, true);
    }
  }

  function read(box) {
    pasted = box.value;
    t.problem(box, '');
    const rows = readTable(pasted);
    const width = Math.max(0, ...rows.map(row => row.cells.length));
    if (!rows.length) { t.problem(box, 'Paste your list here first.'); return; }
    if (width < 2) { t.problem(box, 'There is only one column in it. Copy the list from Excel, with all its columns. From a PDF or a picture the columns get lost.'); return; }
    page.say('');
    look(rows, width);
  }

  // ---------- 2. which column is what, and what becomes of every line ----------
  function look(rows, width) {
    const { sections } = here;
    const found = findColumns(rows, kind, sections);
    const { columns } = found;
    const heads = found.head < 0 ? [] : rows[found.head].cells;
    const means = new Map();
    let same = false;
    let list = [];       // what goes to the database
    let sent = null;     // the same, as the fields of the job
    let fresh = 0;       // how many of them are new
    let stays = [];      // on the screen: the lines that stay out and need somebody
    if (kind === 'instruments' && !rows.slice(found.head + 1).some(row => row.cells[columns.price])) columns.price = 'form'; // the list has no prices
    back = () => { paste(); page.say(''); };

    const first = column => rows.slice(found.head + 1).find(row => !titleOf(row, sections) && row.cells[column])?.cells[column] || '';
    const nameOf = column => heads[column] || 'Column ' + (column + 1);

    const title = el('h3', '', '');
    title.tabIndex = -1;
    const top = el('section', 'stso-lists-part');
    const picks = el('div', 'stso-lists-picks');
    const unused = el('p', 'stso-lists-note');
    const other = el('section', 'stso-lists-part');
    const result = el('div', 'stso-lists-body');
    const bar = el('div', 'stso-logins-bulk');
    const sum = el('p', 'stso-bulk-note');
    sum.setAttribute('role', 'status');
    const add = lbtn('', 'is-hot', save);
    bar.append(sum, lbtn('Paste another list', '', () => back()), add);

    title.textContent = 'Is this right?';
    top.append(title, el('p', 'stso-lists-note', 'These are the columns of your list. Under each one stands what its first line says.'), picks, unused);

    /** One of the things that the database keeps, and the column of the list that it comes from. */
    for (const field of FIELDS[kind]) {
      const wrap = el('label', 'stso-logins-field');
      const select = el('select', '');
      const example = el('span', 'stso-lists-example');
      select.append(new Option(field.needed ? 'Choose the column' : 'Not on my list', ''));
      for (let column = 0; column < width; column += 1) if (heads[column] || first(column)) select.append(new Option(nameOf(column), String(column)));
      if (rows.some(row => titleOf(row, sections)?.[field.id])) select.append(new Option('In the lines between the names', 'above'));
      if (field.id === 'price') select.append(new Option('From the borrowing form', 'form'));
      if (field.id === 'section') {
        const group = el('optgroup', '');
        group.label = 'The whole list is one section';
        for (const name of sections) group.append(new Option(name, '=' + name));
        select.append(group);
      }
      select.value = String(columns[field.id] ?? '');
      const tell = () => {
        const chosen = columns[field.id];
        example.textContent = typeof chosen === 'number' ? first(chosen) || 'Empty' : chosen === 'form' ? 'Violin RM700, Cello RM3,500' : '';
        wrap.classList.toggle('is-missing', !!field.needed && chosen === undefined);
      };
      select.addEventListener('change', () => {
        if (select.value === '') delete columns[field.id];
        else columns[field.id] = /^\d+$/.test(select.value) ? Number(select.value) : select.value;
        tell();
        if (field.id === 'section') drawOther();
        check();
      });
      tell();
      wrap.append(el('span', '', field.label), select, example);
      picks.append(wrap);
    }

    /** Sections that the list calls something else, and empty cells that mean the same as above. */
    function drawOther() {
      means.clear();
      const odd = otherWords(rows, kind, found, sections);
      const box = el('div', 'stso-lists-picks');
      for (const { word, n, guess } of odd) {
        means.set(plain(word), guess);
        const wrap = el('label', 'stso-logins-field');
        const select = el('select', '');
        select.append(new Option('Leave these lines out', ''), ...sections.map(name => new Option(name, name)));
        select.value = guess;
        select.addEventListener('change', () => { means.set(plain(word), select.value); check(); });
        wrap.append(el('span', '', '\u201c' + word + '\u201d, ' + lines(n)), select);
        box.append(wrap);
      }
      const mixed = ['section', 'class', 'form'].filter(id => typeof columns[id] === 'number').some(id => {
        const cells = rows.slice(found.head + 1).filter(row => !titleOf(row, sections)).map(row => row.cells[columns[id]] || '');
        return cells[0] && cells.filter(cell => !cell).length > cells.length / 4;
      });
      const tick = el('label', 'stso-tick');
      const mark = el('input', '');
      mark.type = 'checkbox';
      mark.checked = same = mixed && same;
      mark.addEventListener('change', () => { same = mark.checked; check(); });
      tick.append(mark, el('span', '', 'An empty ' + (kind === 'students' ? 'class or section' : 'section') + ' is the same as in the line above'));
      other.replaceChildren(...(odd.length ? [el('h3', '', 'Which section is meant?'), el('p', 'stso-lists-note', 'Your list has other names for these than the app.'), box] : []), ...(mixed ? [tick] : []));
      other.hidden = !odd.length && !mixed;
    }

    /** A table of lines. marks: number of the line in the list -> what to say about it. */
    function table(numbers, marks) {
      const wide = el('div', 'stso-lists-wide');
      wide.tabIndex = 0;
      wide.setAttribute('role', 'group');
      const more = lbtn('Show all ' + numbers.length, '', () => { fill(numbers.length); wide.focus(); });
      const cells = (line, [first, ...others], reason) => [line, first, ...(marks ? [reason] : []), ...others]; // who, why, and the rest
      const fill = n => {
        wide.replaceChildren(tableOf([cells('Line', SHOWN[kind], 'Why'), ...numbers.slice(0, n).map(i =>
          cells(String(list[i].line), list[i].row.map((cell, k) => (SHOWN[kind][k] === 'Price (RM)' ? amount(cell) : cell)), marks?.get(i)))], 'is-' + kind + (marks ? ' has-why' : '')));
        more.hidden = n >= numbers.length;
      };
      fill(numbers.length > 12 ? 8 : 12);
      return { wide, more };
    }
    function group(words, note, numbers, marks, closed) {
      const { wide, more } = table(numbers, marks);
      const box = el(closed ? 'details' : 'section', 'stso-lists-group');
      box.append(el(closed ? 'summary' : 'h3', '', words));
      wide.setAttribute('aria-label', words);
      if (note) box.append(el('p', 'stso-lists-note', note));
      box.append(wide, more);
      return box;
    }

    function idle(words) {
      fresh = 0;
      stays = [];
      result.replaceChildren();
      sum.textContent = words;
      add.textContent = 'Add';
      add.disabled = true;
    }

    async function check() {
      const mine = ++turn;
      const left = [...Array(width).keys()].filter(column => !Object.values(columns).includes(column) && heads[column]);
      const { loose } = dataOf(rows, kind, found, sections);
      unused.textContent = [left.length ? 'Not used, and not sent anywhere: ' + left.map(nameOf).join(', ') + '.' : '',
        loose.length ? 'Outside the table, and not used either: ' + loose.slice(0, 5).map(({ line, text }) => '\u201c' + text.slice(0, 60) + '\u201d (line ' + line + ')').join(', ')
          + (loose.length > 5 ? ' and ' + lines(loose.length - 5) + ' more' : '') + '.' : ''].filter(Boolean).join(' ');
      unused.hidden = !unused.textContent;
      const missing = FIELDS[kind].filter(field => field.needed && columns[field.id] === undefined);
      if (missing.length) { idle('Choose the column with the ' + missing.map(field => field.needed).join(' and the one with the ') + '.'); return; }
      list = takeRows(rows, kind, found, sections, { means, same });
      if (!list.length) { idle('There is no line with ' + (kind === 'students' ? 'a student' : 'an instrument') + ' in it.'); return; }
      const parts = pieces(list.map(one => one.row));
      if (list.length > MOST || parts.length > 4) { idle('These are ' + lines(list.length) + '. That is too much at once: paste at most ' + MOST + ', and the rest afterwards.'); return; }
      sent = { x02: kind, x06: String(list.length) };
      ['x03', 'x07', 'x08', 'x09'].forEach((name, i) => { if (parts[i]) sent[name] = parts[i]; });
      add.disabled = true;
      sum.textContent = 'Looking at ' + lines(list.length) + '\u2026';
      result.setAttribute('aria-busy', 'true');
      try {
        const answer = await ask('list_check', sent, NOT_YET);
        if (mine !== turn || !page.dlg.isConnected) return;
        page.say('');
        draw(answer);
      } catch (error) {
        if (mine !== turn) return;
        idle('Nothing is saved.');
        page.say(error.message, true);
        result.replaceChildren(lbtn('Try again', '', check));
      } finally {
        if (mine === turn) result.removeAttribute('aria-busy');
      }
    }

    /** What the database says about the lines. It names only those that are not added. */
    function draw(answer) {
      const by = { bad: [], look: [], there: [] };
      const marks = new Map();
      for (const { n, state, why } of answer.rows) {
        by[state].push(n - 1);
        marks.set(n - 1, (why || 'Is here already.').replace(/\{(\d+)\}/g, (all, other) => String(list[other - 1].line)));
      }
      fresh = answer.new;
      stays = [];
      if (by.bad.length) stays.push(group(lines(by.bad.length) + ' cannot be read', 'Not added. Correct your list in Excel and paste all of it again. What is in the app already is not added twice.', by.bad, marks));
      if (by.look.length) {
        stays.push(group(by.look.length === 1 ? 'Is this somebody new?' : 'Are these ' + by.look.length + ' new?', 'Not added. Is it the same student in another class? Then change the class under All Records, Members. Is it somebody else with the same name? Then add them there by hand.', by.look, marks));
      }
      const parts = [...stays];
      if (by.there.length) parts.push(group(by.there.length + (by.there.length === 1 ? ' is' : ' are') + ' in the app already', 'Nothing changes for them.', by.there, marks, true));
      if (fresh) parts.push(group(count(fresh, kind).replace(' ', ' new '), '', list.map((one, i) => i).filter(i => !marks.has(i))));
      result.replaceChildren(...parts);
      const out = by.bad.length + by.look.length;
      sum.textContent = [fresh ? fresh + ' new' : 'Nothing new', ...(by.there.length ? [by.there.length + ' in the app already'] : []), ...(out ? [lines(out) + ' left out'] : [])].join(', ') + '. Nothing is saved yet.';
      add.textContent = fresh ? 'Add ' + count(fresh, kind) : 'Add';
      add.disabled = !fresh;
    }

    async function save() {
      const mine = ++turn;
      add.disabled = true;
      sum.textContent = 'Saving\u2026';
      try {
        const answer = await ask('list_save', { ...sent, x04: String(fresh) }, NOT_YET);
        changed = true;
        if (mine !== turn || !page.dlg.isConnected) return;
        done(answer, stays);
      } catch (error) {
        if (mine !== turn) return;
        await check(); // perhaps somebody else added them, or they were saved and only the answer got lost
        page.say(error.message, true);
      }
    }

    body.replaceChildren(top, other, result, bar);
    drawOther();
    check();
    title.focus();
    page.dlg.scrollTop = 0;
  }

  // ---------- 3. added ----------
  function done(answer, stays) {
    here[kind] += answer.added;
    pasted = '';
    back = () => { paste(); page.say(''); };
    const box = el('section', 'stso-lists-part stso-lists-done');
    const title = el('h3', '', answer.message);
    title.tabIndex = -1;
    const acts = el('div', 'stso-lists-acts');
    acts.append(lbtn('Paste another list', 'is-hot', () => back()), lbtn('Back to Home', '', () => page.dlg.close()));
    box.append(title, el('p', '', kind === 'students'
      ? 'To let them use the website, open Student logins under All Records: type their MOE email there and print a slip for each.'
      : 'Each of them can have a label with its own code. Committee members print the labels on the website, under Committee, Case labels.'), acts);
    body.replaceChildren(box, ...stays);
    title.focus();
    page.dlg.scrollTop = 0;
  }

  start();
  return { close: () => page.dlg.close(), back: () => { if (!back) return false; back(); return true; } };
}
