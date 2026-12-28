// Add a list (docs/REAL_LISTS.md): how apex/stso-lists.js reads what a teacher copies in Excel,
// and the pretend database of the practice page (tests/teachers/mock-lists.js), which has to say
// the same as sql/28_real_lists.sql. tests/e2e-lists.test.mjs tests the screen, and
// tests/oracle/run.sh the script on a real Oracle. Made-up names only.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELDS, FORM_PRICES, MOST, asOne, condition, dataOf, findColumns, matchEmails, otherWords, pieces, price, readTable, sectionOf, takeRows } from '../apex/stso-lists.js';
import { sheets } from '../apex/stso-assets.js';
import { judge, lists, sections } from './teachers/mock-lists.js';
import { items } from './teachers/mock-store.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ALL = sections();
/** The list as the database gets it, with the line of every row. */
function take(kind, text, more) {
  const rows = readTable(text);
  const found = findColumns(rows, kind, ALL);
  return { rows, found, columns: found.columns, list: takeRows(rows, kind, found, ALL, more), odd: otherWords(rows, kind, found, ALL), loose: dataOf(rows, kind, found, ALL).loose };
}
const plainRows = (kind, text, more) => take(kind, text, more).list.map(({ line, row }) => [line, ...row]);

describe('reading a list', () => {
  it('knows the cells that Excel, Google Sheets and Word copy', () => {
    assert.deepEqual(readTable('a\tb\r\nc\td\r\n'), [{ line: 1, cells: ['a', 'b'] }, { line: 2, cells: ['c', 'd'] }]);
    assert.deepEqual(readTable('a\tb\n\n\nc\td'), [{ line: 1, cells: ['a', 'b'] }, { line: 4, cells: ['c', 'd'] }], 'empty lines count, but are not on the list');
    assert.deepEqual(readTable('"two\nlines"\tb\nc\t"say ""hi"" twice"'), [{ line: 1, cells: ['two lines', 'b'] }, { line: 2, cells: ['c', 'say "hi" twice'] }]);
    assert.deepEqual(readTable('Timpani 32"\tb\n"Adams" 32"\td\n"never closed\te')[1].cells, ['"Adams" 32"', 'd'], 'a sign for inches is not a quote around a cell');
    assert.equal(readTable('Timpani 32"\tb\n"Adams" 32"\td\n"never closed\te').length, 3, 'and a quote that is not closed swallows nothing');
    assert.deepEqual(readTable('a\u00a0 b\t\u200bc\ufeff\t#N/A\tn/a\t-\tTiada')[0].cells, ['a b', 'c', '', '', '', '']);
    assert.deepEqual(readTable('a,"b, c"\nd,e'), [{ line: 1, cells: ['a', 'b, c'] }, { line: 2, cells: ['d', 'e'] }], 'the text of a .csv file');
    assert.deepEqual(readTable('a;1,5\nd;2,5')[0].cells, ['a', '1,5'], 'with semicolons');
    assert.deepEqual(readTable('  \r\n\t\t\n'), []);
    assert.deepEqual(readTable(''), []);
  });

  it('finds name, class and section on a school list, and leaves the rest here', () => {
    const { found, list } = take('students', ['SENARAI AHLI ORKESTRA SIMFONI 2027', '', 'BIL\tNAMA MURID\tNO. KAD PENGENALAN\tKELAS\tINSTRUMEN\tNO. TELEFON\tNAMA IBU / BAPA\tALAMAT',
      '1\tLIM JIA HUI\t100101-08-1234\t5 BESTARI\tVIOLIN\t012-3456789\tLIM AH KOW\t1, Jalan Satu', '2\tSITI AISYAH BINTI KAMAL\t110101-08-1234\t3 DEDIKASI\tCELLO\t\t\t', '3\t\t\t\t\t\t\t', 'JUMLAH\t\t\t\t\t\t\t'].join('\r\n'));
    assert.deepEqual(found, { head: 1, columns: { name: 1, class: 3, section: 4 } });
    assert.deepEqual(list, [{ line: 4, row: ['LIM JIA HUI', '5 BESTARI', 'Violin'] }, { line: 5, row: ['SITI AISYAH BINTI KAMAL', '3 DEDIKASI', 'Cello'] }]);
    assert.doesNotMatch(JSON.stringify(list), /1234|012|Jalan|AH KOW/);
  });

  it('knows other heads, another order and no heads at all', () => {
    const lim = ['Lim Jia Hui', '5 Bestari', 'Violin'];
    for (const text of ['Section\tFull name\tForm / Class\nViolin\tLim Jia Hui\t5 Bestari', '\u4e50\u5668\t\u73ed\u7ea7\t\u59d3\u540d\nViolin\t5 Bestari\tLim Jia Hui', 'Nama / \u59d3\u540d\tKelas / \u73ed\u7ea7\tAlat Muzik\nLim Jia Hui\t5 Bestari\tViolin',
      'Nama\tTingkatan\tSeksyen\nLim Jia Hui\t5 Bestari\tViolin']) assert.deepEqual(plainRows('students', text), [[2, ...lim]], text.split('\n')[0]);
    assert.deepEqual(plainRows('students', '1\tLim Jia Hui\t5 Bestari\tViolin\n2\tDaniel Raj\t4 Cemerlang\tCello'), [[1, ...lim], [2, 'Daniel Raj', '4 Cemerlang', 'Cello']]);
    assert.deepEqual(plainRows('students', 'Lim Jia Hui, 5 Bestari, Violin'), [[1, ...lim]], 'one line that somebody types');
    assert.deepEqual(plainRows('instruments', 'Cello-1, Cello, 3500'), [[1, 'Cello-1', 'Cello', '', '', '3500', '', '']]);
    assert.deepEqual(plainRows('students', 'Nama\tKelas\tInstrumen\n1. Lim Jia Hui\t5 Bestari\tViolin\n(2) Daniel Raj\t4 Cemerlang\tCello').map((r) => r[1]), ['Lim Jia Hui', 'Daniel Raj'], 'a number in front of the name');
  });

  it('takes a title for a title, and one known head for the heads', () => {
    assert.deepEqual(plainRows('students', 'SENARAI AHLI ORKESTRA\t\nNama\tKelas\nLim Jia Hui\t5 Bestari'), [[3, 'Lim Jia Hui', '5 Bestari', '']]);
    assert.deepEqual(take('students', 'Murid\tA\tB\nLim Jia Hui\t5 Bestari\tBand 1').found, { head: 0, columns: { name: 0, class: 1 } });
    assert.deepEqual(take('students', 'Nama\t\nLim Jia Hui\t5 Bestari').found, { head: 0, columns: { name: 0, class: 1 } });
    assert.equal(take('students', 'Murid\t5 Bestari\tViolin\nLim Jia Hui\t5 Bestari\tCello').found.head, -1, 'a line with a class in it is not the heads');
    assert.equal(take('instruments', 'SENARAI INSTRUMEN\t\t\nKod\tJenis\tHarga\nVN-1\tViolin\t700').found.head, 1);
  });

  it('puts a class together that stands in two columns', () => {
    const { columns, list } = take('students', 'Nama\tTingkatan\tKelas\tSeksyen\nLim Jia Hui\t5\tBestari\tViolin\nTan Zi Xuan\tPeralihan\tAmanah\tCello');
    assert.deepEqual(columns, { name: 0, form: 1, class: 2, section: 3 });
    assert.deepEqual(list.map((r) => r.row[1]), ['5 Bestari', 'Peralihan Amanah']);
  });

  it('reads a section or a class that stands above its lines', () => {
    assert.deepEqual(plainRows('students', 'Nama\tKelas\nVIOLIN\t\nLim Jia Hui\t5 Bestari\nTan Zi Xuan\t3 Amanah\nCELLO\t\nNama\tKelas\nYap Jun Hao\t5 Dedikasi'),
      [[3, 'Lim Jia Hui', '5 Bestari', 'Violin'], [4, 'Tan Zi Xuan', '3 Amanah', 'Violin'], [7, 'Yap Jun Hao', '5 Dedikasi', 'Cello']]);
    assert.deepEqual(plainRows('students', 'Bil\tNama\tAlat muzik\n5 BESTARI\n1\tLim Jia Hui\tViolin\n4 AMANAH\n1\tYap Jun Hao\tCello'), [[3, 'Lim Jia Hui', '5 BESTARI', 'Violin'], [5, 'Yap Jun Hao', '4 AMANAH', 'Cello']]);
  });

  it('reads a stock check out of Word: for each section a title, the heads and the lines', () => {
    // A cell with two lines has no quotes there, and what stands outside a table is a line of one cell
    const word = '(String Stock Check)\nVIOLA\nInstrument No.\tCondition (Stock Check)\nVa1\tNo A string\nBroken bridge\nVa2\tGood condition\n*extra bow: 2\n'
      + 'Flute\nInstrument No.\tCondition (Stock Check)\nPiccolo\t\nFl 1\tGood\nFl 2\t\nSaxophone\nInstrument No.\tCondition (Stock Check)\nA.Sax 1\tNeed repair\n'
      + 'French Horn\nInstrument No.\tCondition (Stock Check)\nF.Horn 1\tmissing\nF.Horn 2\tGood\nBrass\nTuba\nInstrument No.\tCondition (Stock Check)\nTuba 1\t';
    const { columns, list, odd, loose } = take('instruments', word);
    assert.deepEqual(columns, { code: 0, condition: 1, section: 'above' });
    assert.deepEqual(loose, [{ line: 7, text: '*extra bow: 2' }], 'a note is no instrument, and the teacher hears about it');
    assert.deepEqual(list.map(({ line, row }) => [line, row[0], row[1], row[5]]), [
      [4, 'Va1', 'Viola', 'No A string Broken bridge'], [6, 'Va2', 'Viola', 'Good'], [10, 'Piccolo', 'Piccolo', ''], [11, 'Fl 1', 'Flute', 'Good'], [12, 'Fl 2', 'Flute', ''],
      [15, 'A.Sax 1', 'Saxophone', 'Damaged'], [18, 'F.Horn 1', 'Double French Horn', 'missing'], [19, 'F.Horn 2', 'Double French Horn', 'Good'], [23, 'Tuba 1', 'Tuba', '']],
    'nobody ends up in the section before, and the second line of a cell stays with its instrument');
    assert.deepEqual(odd, [{ word: 'Saxophone', n: 1, guess: '' }, { word: 'French Horn', n: 2, guess: 'Double French Horn' }], 'a title that is no section is asked about');
    // The same in Excel, where every line has all its cells
    const excel = word.replace('string\nBroken', 'string, broken').split('\n').map((l) => (l.includes('\t') ? l : l + '\t')).join('\n');
    const sorted = (text) => take('instruments', text).list.map(({ row }) => row.slice(0, 2).join(': ')).filter((one) => !one.startsWith('*'));
    assert.deepEqual(sorted(excel), sorted(word));
  });

  it('keeps the sections of a list that has its heads again on the next page', () => {
    const { list, odd } = take('students', 'SENARAI AHLI\t\t\nBIL\tNAMA\tKELAS\nVIOLIN\t\t\n1\tLim Jia Hui\t5 Bestari\n2\tTan Zi Xuan\t3 Amanah\n3\t\t\nBIL\tNAMA\tKELAS\nCELLO\t\t\n1\tYap Jun Hao\t5 Dedikasi');
    assert.deepEqual(list.map(({ row }) => row), [['Lim Jia Hui', '5 Bestari', 'Violin'], ['Tan Zi Xuan', '3 Amanah', 'Violin'], ['Yap Jun Hao', '5 Dedikasi', 'Cello']]);
    assert.deepEqual(odd, []);
  });

  it('loses nobody who stands outside the table, and puts nobody in the line of another one', () => {
    const { list, loose } = take('students', 'Senarai ahli\nNama\tKelas\tAlat muzik\nLim Jia Hui\t5 Bestari\tViolin\nTan Zi Xuan\nYap Jun Hao\t5 Dedikasi\tCello\nDisediakan oleh guru');
    assert.deepEqual(list.map(({ row }) => row), [['Lim Jia Hui', '5 Bestari', 'Violin'], ['Yap Jun Hao', '5 Dedikasi', 'Cello']]);
    assert.deepEqual(loose, [{ line: 4, text: 'Tan Zi Xuan' }, { line: 6, text: 'Disediakan oleh guru' }]);
    const under = take('instruments', 'Viola\nCode\tCondition\nVa1\tGood\nWoodwind\nSaxophone\nCode\tCondition\nA.Sax 1\tGood');
    assert.deepEqual([under.list.map(({ row }) => [row[0], row[1]]), under.odd, under.loose], [[['Va1', 'Viola'], ['A.Sax 1', 'Saxophone']], [{ word: 'Saxophone', n: 1, guess: '' }], []]);
    const words = take('instruments', 'VIOLA\n(as of May)\nCode\tCondition\nVa1\tGood\nVa2\tGood\nWoodwind\nFlute\n(as of June)\nCode\tCondition\nFl 1\tGood');
    assert.deepEqual(words.list.map(({ row }) => [row[0], row[1], row[5]]), [['Va1', 'Viola', 'Good'], ['Va2', 'Viola', 'Good'], ['Fl 1', 'Flute', 'Good']]);
    assert.deepEqual([words.loose, words.odd], [[{ line: 8, text: '(as of June)' }], []]);
  });

  it('does not put somebody under the title before, when a title is not known', () => {
    const sections = 'Violin\t\nNama\tKelas\nLim Jia Hui\t5 Bestari\nSaxophone\t\nNama\tKelas\nTan Zi Xuan\t3 Amanah';
    assert.deepEqual(plainRows('students', sections), [[3, 'Lim Jia Hui', '5 Bestari', 'Violin'], [6, 'Tan Zi Xuan', '3 Amanah', 'Saxophone']]);
    assert.deepEqual(take('students', sections).odd, [{ word: 'Saxophone', n: 1, guess: '' }]);
    const classes = '5 BESTARI\t\nNama\tAlat muzik\nLim Jia Hui\tViolin\nKumpulan B\t\nNama\tAlat muzik\nTan Zi Xuan\tCello';
    assert.deepEqual(plainRows('students', classes), [[3, 'Lim Jia Hui', '5 BESTARI', 'Violin'], [6, 'Tan Zi Xuan', '', 'Cello']], 'without a class, so the database says so');
    assert.equal(take('students', '2 Januari 2026\t\nNama\tSeksyen\nLim Jia Hui\tViolin').columns.class, undefined, 'a date is no class');
    assert.deepEqual(plainRows('students', 'Lim Jia Hui, 5 Bestari, Violin\nTan Zi Xuan\nYap Jun Hao, 5 Dedikasi, Cello'),
      [[1, 'Lim Jia Hui', '5 Bestari', 'Violin'], [2, 'Tan Zi Xuan', '', ''], [3, 'Yap Jun Hao', '5 Dedikasi', 'Cello']], 'a typed line that is not complete stays a line of its own');
  });

  it('fills merged cells only when the teacher says so', () => {
    const text = 'Section\tName\tClass\nViolin\tLim Jia Hui\t5 Bestari\n\tTan Zi Xuan\t3 Amanah\nCello\tYap Jun Hao\t5 Dedikasi\n\tDaniel Raj\t4 Cemerlang';
    assert.deepEqual(plainRows('students', text).map((r) => r[3]), ['Violin', '', 'Cello', '']);
    assert.deepEqual(plainRows('students', text, { same: true }).map((r) => r[3]), ['Violin', 'Violin', 'Cello', 'Cello']);
  });

  it('takes one section for the whole list, and the word of the teacher for a section', () => {
    const rows = readTable('Nama\tKelas\nLim Jia Hui\t5 Bestari');
    assert.deepEqual(takeRows(rows, 'students', { head: 0, columns: { name: 0, class: 1, section: '=Oboe' } }, ALL)[0].row, ['Lim Jia Hui', '5 Bestari', 'Oboe']);
    const text = 'Nama\tKelas\tSeksyen\nLim Jia Hui\t5 Bestari\t1st Violin\nTan Zi Xuan\t3 Amanah\t1ST VIOLIN\nYap Jun Hao\t5 Dedikasi\tKazoo\nDaniel Raj\t4 Cemerlang\tviolin';
    assert.deepEqual(take('students', text).odd, [{ word: '1st Violin', n: 2, guess: 'Violin' }, { word: 'Kazoo', n: 1, guess: '' }]);
    assert.deepEqual(plainRows('students', text, { means: new Map([['1STVIOLIN', 'Viola'], ['KAZOO', 'Piccolo']]) }).map((r) => r[3]), ['Viola', 'Viola', 'Piccolo', 'Violin']);
  });

  it('takes an IC number or a phone number out of the cell of a name before anything is sent', () => {
    const cells = ['Lim Jia Hui (100101-08-1234)', '(100101-08-1234) Tan Zi Xuan', 'Yap Jun Hao[100101 08 1234] - 012-3456789', 'Daniel Raj / +60123456789', '4. Siti Aisyah binti Kamal', '100101-08-1234'];
    const list = plainRows('students', `Nama\tKelas\tSeksyen\n${cells.map((cell) => `${cell}\t4 Amanah\tCello`).join('\n')}\nMuthu a/l Raman\t4 Amanah 0123456789\tCello`);
    assert.deepEqual(list.map((r) => r[1]), ['Lim Jia Hui', 'Tan Zi Xuan', 'Yap Jun Hao', 'Daniel Raj', 'Siti Aisyah binti Kamal', '', 'Muthu a/l Raman']);
    assert.deepEqual([...new Set(list.map((r) => r[2]))], ['4 Amanah']);
  });

  it('knows what a section can be called, and never guesses between two', () => {
    const is = { 'Violin 1': 'Violin', '1st Violin': 'Violin', 'VIOLIN II': 'Violin', Violins: 'Violin', 'Violin (24)': 'Violin', Biola: 'Violin', '\u5c0f\u63d0\u7434': 'Violin', 'Section Cello': 'Cello', 'French Horn': 'Double French Horn', Horn: 'Double French Horn',
      'Sax Alto': 'Alto Saxophone', 'Alto Sax 2': 'Alto Saxophone', Bass: 'Double Bass', Flut: 'Flute', Perkusi: 'Percussion', Trombon: 'Trombone', 'Trombon bass': 'Bass Trombone', Kazoo: '', Violinist: '', Sax: '', Saxophone: '', Strings: '' };
    for (const [word, name] of Object.entries(is)) assert.deepEqual(sectionOf(word, ALL), { name, sure: false }, word);
    for (const word of ['Violin', 'DOUBLE BASS', 'double-bass', ' Bass  Clarinet ']) assert.equal(sectionOf(word, ALL).sure, true, word);
    assert.equal(sectionOf('Horn', ['Violin']).name, '', 'only sections that are there');
  });

  it('finds the columns of a list of instruments', () => {
    const { columns, list } = take('instruments', ['BIL\tKOD INSTRUMEN\tJENIS INSTRUMEN\tJENAMA\tMODEL\tNO. SIRI\tHARGA SEUNIT (RM)\tKEADAAN\tTAHUN BELI\tCATATAN',
      '1\tVN-01\tVIOLIN\tYamaha\tV5\tYV5-1\tRM700.00\tBAIK\t2014\t-', '2\tVN-02\tVIOLIN\tSuzuki\t\t\tRM 1,200.00\tROSAK\t2015\tBridge cracked'].join('\n'));
    assert.deepEqual(columns, { code: 1, section: 2, brand: 3, model: 4, serial: 5, price: 6, condition: 7, remark: 9 });
    assert.deepEqual(list.map((r) => r.row), [['VN-01', 'Violin', 'Yamaha V5', 'YV5-1', '700.00', 'Good', ''], ['VN-02', 'Violin', 'Suzuki', '', '1200.00', 'Damaged', 'Bridge cracked']]);
  });

  it('goes by the name of a column, also while the column is empty, and takes no year for a price', () => {
    const lines = (...all) => all.map((cells) => cells.join('\t')).join('\n');
    const columns = (kind, ...all) => take(kind, lines(...all)).columns;
    assert.deepEqual(columns('instruments', ['Code', 'Section', 'Price (RM)', 'Last year (RM)'], ['VN-1', 'Violin', '', '650'], ['VL-1', 'Viola', '', '2400']), { code: 0, section: 1, price: 2 });
    assert.deepEqual(columns('instruments', ['Code', 'Section', 'Price', 'Harga'], ['VN-1', 'Violin', '', '700'], ['VL-1', 'Viola', '', '2500']), { code: 0, section: 1, price: 3 }, 'of two right names the one with something under it');
    assert.deepEqual(columns('instruments', ['Code', 'Section', 'Bought in', 'Condition (2025)', 'Condition'], ['VN-1', 'Violin', '2019', 'Good', ''], ['VL-1', 'Viola', '2021', 'Fair', '']), { code: 0, section: 1, condition: 4 });
    assert.deepEqual(columns('instruments', ['VN-1', 'Violin', '2019', '700'], ['VL-1', 'Viola', '2021', '2500']), { code: 0, section: 1, price: 3 }, 'without heads');
    assert.deepEqual(columns('instruments', ['TR-1', 'Trumpet', '2000'], ['TR-2', 'Trumpet', '2000'], ['VN-1', 'Violin', '700']), { code: 0, section: 1, price: 2 }, '2000 is also what a trumpet costs');
    assert.deepEqual(columns('students', ['Name', 'Class', 'Section', 'Class 2025'], ['Lim Jia Hui', '', 'Violin', '3 Bestari'], ['Tan Zi Xuan', '', 'Viola', '4 Amanah']), { name: 0, class: 1, section: 2 }, 'nobody gets the class of last year');
  });

  it("takes the price from the school's borrowing form when the list has none", () => {
    const rows = readTable('Kod\tInstrumen\nCello-7\tCello\nPercussion-9\tPercussion');
    const found = findColumns(rows, 'instruments', ALL);
    assert.deepEqual(found.columns, { code: 0, section: 1 });
    assert.deepEqual(takeRows(rows, 'instruments', { ...found, columns: { ...found.columns, price: 'form' } }, ALL).map((r) => r.row[4]), ['3500', '']);
    assert.deepEqual(ALL.filter((name) => !FORM_PRICES[name]), ['Percussion'], 'every section but percussion has its price there');
    // sql/11 was made from the same form.
    const seed = read('sql/11_prod_seed_data.sql');
    const named = new Map([...(read('sql/04_sample_data.sql') + seed).matchAll(/INTO section \(section_id, section_name\) VALUES \((\d+), +'([^']+)'\)/g)].map((m) => [m[1], m[2]]));
    const prices = new Map([...seed.matchAll(/INTO instrument .*? VALUES \('([^']+)', (\d+), .*?, (\d+\.\d+), '/g)].map((m) => [m[1], [named.get(m[2]) || m[2], Number(m[3])]]));
    assert.ok(prices.size > 100, `${prices.size} instruments in sql/11`);
    for (const [code, [section, is]] of prices) assert.equal(FORM_PRICES[section] ?? is, is, code);
  });

  it('reads back the Excel file of the Instrument record', () => {
    const sheet = sheets(items, { day: '28 Dec 2026', year: 2026 }).find((s) => s.name === 'Instruments');
    const quoted = (v) => { const s = String(v ?? ''); return /["\n\t]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
    const { columns, list, odd } = take('instruments', sheet.rows.map((r) => r.map(quoted).join('\t')).join('\r\n'));
    assert.deepEqual(columns, { code: 1, section: 2, brand: 3, serial: 4, condition: 5, price: 6, remark: 9 });
    assert.deepEqual(odd, []);
    const own = new Map(items.map((i) => [i.code, i]));
    assert.equal(list.length, items.length);
    for (const { row: [code, ...rest] } of list) {
      const i = own.get(code);
      assert.deepEqual(rest, [i.section, i.brand, i.serial_no, String(i.price_rm), i.condition, i.remark || ''], code);
    }
    const all = judge('instruments', JSON.stringify(list.map((l) => l.row)), list.length, { sections: ALL, students: [], instruments: items });
    assert.ok(all.every((one) => one.state === 'there' && !one.why), 'and nothing on it is new');
  });

  it('cleans prices and conditions, and leaves alone what it does not know', () => {
    const prices = { RM700: '700', 'RM 1,200.00': '1200.00', 'rm10,000': '10000', '700/-': '700', '1 200': '1200', '1,234,567.80': '1234567.80', '1200.5': '1200.5', '1,5': '1,5', 'about 700': 'about 700', '-700': '-700', '': '' };
    for (const [cell, is] of Object.entries(prices)) assert.equal(price(cell), is, cell);
    const states = { Baik: 'Good', BARU: 'Good', Sederhana: 'Fair', rosak: 'Damaged', 'Dihapus kira': 'Written Off', 'written-off': 'Written Off', Hilang: 'Hilang', '': '' };
    for (const [cell, is] of Object.entries(states)) assert.equal(condition(cell), is, cell);
  });

  it('cuts a long list into pieces that the database takes', () => {
    const bytes = (s) => Buffer.byteLength(s);
    const rows = Array.from({ length: MOST }, (_, i) => [`${'\u9648\u4f1f\u660e'.repeat(8)} ${i}`, '5 Bestari', 'Double French Horn']);
    const all = pieces(rows);
    assert.ok(all.length > 1 && all.length <= 4 && all.every((p) => bytes(p) < 32767), all.map(bytes).join(' '));
    assert.deepEqual(JSON.parse(`[${all.join(',')}]`), rows);
    assert.deepEqual(pieces([]), []);
    const longest = ['Violin-1234567890123', 'Double French Horn', '\u9648'.repeat(13), '\u9648'.repeat(13), '1234567.89', 'Written Off', '\u9648'.repeat(66)];
    assert.ok(pieces(Array(250).fill(longest)).length <= 4, 'half a list of the longest instruments fits too');
  });

  it('asks for nothing that the database does not keep', () => {
    const columns = read('sql/01_create_tables.sql');
    const [member, instrument] = ['member', 'instrument'].map((name) => columns.match(new RegExp(`CREATE TABLE ${name} \\(([\\s\\S]*?)\\n\\)`))[1]);
    const keeps = { name: 'full_name', class: 'class_name', section: 'section_id', code: 'instrument_code', brand: 'brand', serial: 'serial_no', price: 'price_rm', condition: 'condition_grade', remark: 'remark' };
    for (const { id } of FIELDS.students.filter((f) => f.id !== 'form')) assert.ok(member.includes(keeps[id]), id);
    for (const { id } of FIELDS.instruments.filter((f) => f.id !== 'model')) assert.ok(instrument.includes(keeps[id]), id);
    for (const word of ['ic_no', 'phone_no', 'address', 'committee_post']) assert.ok(!Object.values(keeps).includes(word));
  });
});

describe('the MOE emails for Student logins', () => {
  // The rule for an email stands once, in stso-teachers.js: a list may have what the box takes
  const teachers = read('apex/stso-teachers.js');
  const part = (from, to) => teachers.slice(teachers.indexOf(from), teachers.indexOf(to, teachers.indexOf(from)));
  const rule = new Function(`${part('const LOGIN_DOMAIN', 'const LOGIN_SITE')} ${part('function tidyEmail', '// Server dates')} return { tidyEmail, emailProblem };`)();
  const LIM = ['Lim Jia Hui', '5 Bestari'];

  it('finds them under many heads, and never takes those of the parents or a password', () => {
    for (const head of ['Email', 'E-mail', 'MOE email', 'Email address', 'Student email', 'MOE ID', 'DELIMa', 'DELIMa ID', 'Emel', 'E-MEL', 'Alamat emel', 'EMEL MURID', 'ID DELIMa', 'ID DELIMA (EMEL KPM)', '\u7535\u90ae', '\u5b66\u751f\u7535\u5b50\u90ae\u4ef6', 'DELIMa \u90ae\u7bb1']) {
      for (const email of ['m-1234567@moe-dl.edu.my', 'limjiahui']) {
        const { found, list } = take('logins', `Bil\tNama\tEmel ibu bapa\tKelas\tKata laluan DELIMa\t${head}\tAlamat\n1\tLim Jia Hui\tibu@example.com\t5 Bestari\tRahsia12\t${email}\t1, Jalan Satu`);
        assert.deepEqual(found, { head: 0, columns: { name: 1, class: 3, email: 5 } }, head);
        assert.deepEqual(list, [{ line: 2, row: [...LIM, email] }], head);
      }
    }
    assert.equal(take('logins', 'Nama\tKelas\tEmel ibu\nLim Jia Hui\t5 Bestari\tibu@example.com').columns.email, undefined);
    assert.equal(take('logins', 'Nama\tKelas\tEmel peribadi\tID DELIMa\nLim Jia Hui\t5 Bestari\tlim@example.com\tm-1234567').columns.email, 3, 'the MOE email comes first');
    assert.equal('email' in take('students', 'Nama\tKelas\tSeksyen\tEmel\nLim Jia Hui\t5 Bestari\tViolin\tm-1234567').columns, false, 'Add a list still leaves emails out');
  });

  it('finds them without heads, and a class that stands somewhere else', () => {
    const email = 'm-1234567';
    assert.deepEqual(plainRows('logins', `1\tLim Jia Hui\t5 Bestari\tibu@example.com\t${email}`), [[1, ...LIM, email]]);
    assert.deepEqual(plainRows('logins', `limjiahui@moe-dl.edu.my\tLim Jia Hui\t5 Bestari`), [[1, ...LIM, 'limjiahui@moe-dl.edu.my']]);
    assert.deepEqual(plainRows('logins', `Nama\tID DELIMa\n5 Bestari\nLim Jia Hui\t${email}`), [[3, ...LIM, email]], 'above its lines');
    assert.deepEqual(plainRows('logins', `Nama\tTingkatan\tKelas\tEmel\nLim Jia Hui\t5\tBestari\t${email}`), [[2, ...LIM, email]], 'in two columns');
    const rows = readTable(`Nama\tTingkatan\tEmel\nLim Jia Hui\t5\t${email}`);
    assert.deepEqual(takeRows(rows, 'logins', { head: 0, columns: { name: 0, form: 1, class: '=5 Bestari', email: 2 } }, ALL)[0].row, [...LIM, email], 'one class for the whole list');
    assert.deepEqual(plainRows('logins', `Nama\tKelas\tEmel\nLim Jia Hui (100101-08-1234)\t5 Bestari\tm-0123456789`), [[2, ...LIM, 'm-0123456789']], 'an IC number is cut off, an email is not');
    // Out of Word: for each class a title and a table
    const { found, list, loose } = take('logins', `ID DELIMa ahli 2027\n5 BESTARI\nNama\tID DELIMa\nLim Jia Hui\t${email}\nKoh Jun Wei\tm-2\n*seorang lagi belum ada\nKumpulan B\nNama\tID DELIMa\nAlicia Tan\tm-3`);
    assert.deepEqual(found.columns, { name: 0, email: 1, class: 'above' });
    assert.deepEqual(list.map(({ line, row }) => [line, ...row]), [[4, 'Lim Jia Hui', '5 BESTARI', email], [5, 'Koh Jun Wei', '5 BESTARI', 'm-2'], [9, 'Alicia Tan', '', 'm-3']], 'nobody ends up in the class before');
    assert.deepEqual(loose, [{ line: 6, text: '*seorang lagi belum ada' }]);
  });

  it('compares names and classes as sql/28 does', () => {
    const [signs] = plsql(read('sql/28_real_lists.sql').match(/c_signs CONSTANT VARCHAR2\(\d+\) := (.+);$/m)[1], {});
    assert.ok(signs.length > 20, signs);
    for (const sign of signs) assert.equal(asOne(`a${sign}b`), 'AB', sign);
    for (const other of ['1', '+', '&', '*', '!', '\u9648']) assert.equal(asOne(`a${other}b`), `A${other}B`, other);
    assert.equal(asOne('Kumaran a/l Muthu'), asOne('KUMARAN A L. MUTHU'));
    assert.equal(asOne(' - '), '?');
  });

  /** state, or state: why, of every line. students: [name, class, more]. */
  const say = (students, rows) => matchEmails(rows, students.map(([name, class_name, more], i) => ({ id: i + 1, name, class_name, login: false, email: '', box: '', typed: false, ...more })), rule)
    .map(({ state, why }) => state + (why ? `: ${why}` : ''));

  it('fills the box of a student who has no login, by name and class', () => {
    const students = [{ id: 7, name: 'Lim Jia Hui', class_name: '5 Bestari', login: false, email: '', box: '', typed: false }];
    for (const [cell, email] of [['m-1234567@moe-dl.edu.my', 'm-1234567@moe-dl.edu.my'], ['M-1234567', 'm-1234567@moe-dl.edu.my'], ['LimJiaHui@MOE-DL.edu.my', 'limjiahui@moe-dl.edu.my']]) {
      assert.deepEqual(matchEmails([['LIM JIA-HUI', '5BESTARI', cell]], students, rule), [{ state: 'fill', why: '', id: 7, email }]);
    }
  });

  it('says which names are not in the app, and which are in another class', () => {
    const students = [LIM, ['Daniel Raj', '4 Cemerlang'], ['Daniel Raj', '1 Amanah']];
    assert.deepEqual(say(students, [['Lim Jia Hwee', '5 Bestari', 'm-1'], ['Lim Jia Hui', '4 Bestari', 'm-2'], ['Daniel Raj', '', 'm-3'], ['', '5 Bestari', 'm-4']]),
      ['gone', 'look: In the app: 5 Bestari.', 'look: In the app: 4 Cemerlang, 1 Amanah.', 'bad: There is no name.']);
  });

  it('takes no other email, and no word that means there is none', () => {
    const cells = { '': 'There is no email.', belum: 'There is no email.', X: 'There is no email.', 'lim@gmail.com': 'It does not end in @moe-dl.edu.my.', 'lim@moe-dl.edu.my.com': 'It does not end in @moe-dl.edu.my.', 'lim jia@moe-dl.edu.my': 'This is not an email.', 'tiada emel': 'This is not an email.', '@moe-dl.edu.my': 'This is not an email.' };
    for (const [cell, why] of Object.entries(cells)) assert.deepEqual(say([LIM], [[...LIM, cell]]), [`bad: ${why}`], cell);
  });

  it('leaves two emails for one student, and one email for two, to a person', () => {
    const students = [LIM, ['Daniel Raj', '4 Cemerlang'], ['Tan Zi Xuan', '3 Amanah', { login: true, email: 'tan@moe-dl.edu.my' }], ['Yap Jun Hao', '3 Amanah', { box: 'yap@moe-dl.edu.my', typed: true }], ['Goh Kai Le', '1 Amanah'], ['Goh Kai Le', '1 Amanah']];
    assert.deepEqual(say(students, [[...LIM, 'm-1'], [...LIM, 'm-2'], [...LIM, 'm-1']]), ['twice: Line {2} has another email for this student.', 'twice: Line {1} has another email for this student.', 'twice: Line {2} has another email for this student.']);
    assert.deepEqual(say(students, [[...LIM, 'm-1'], ['Daniel Raj', '4 Cemerlang', 'M-1'], ['Nobody Here', '1 Amanah', 'm-1']]), ['twice: Line {2} has the same email.', 'twice: Line {1} has the same email.', 'gone']);
    assert.deepEqual(say(students, [[...LIM, 'm-1'], ['Nobody Here', '1 Amanah', 'm-1']]), ['twice: Line {2} has the same email.', 'gone'], 'also when the other one is not in the app');
    assert.deepEqual(say(students, [[...LIM, 'tan'], ['Daniel Raj', '4 Cemerlang', 'yap']]), ['twice: This is the email of Tan Zi Xuan.', 'twice: This is the email of Yap Jun Hao.']);
    assert.deepEqual(say(students, [['Goh Kai Le', '1 Amanah', 'm-5']]), ['twice: Two students in the app have this name and class.']);
  });

  it('takes a student who is there twice with the same email once', () => {
    assert.deepEqual(say([LIM], [[...LIM, 'm-1'], [...LIM, 'm-1@moe-dl.edu.my'], [...LIM, ''], ['Lim Jia Hui', '4 Bestari', 'm-1']]),
      ['fill', 'there: This student is on line {1} too.', 'there: This student is on line {1} too.', 'look: In the app: 5 Bestari.']);
  });

  it('never touches a login or an email that somebody typed', () => {
    const login = { login: true, email: 'lim@moe-dl.edu.my' };
    assert.deepEqual(say([[...LIM, login]], [[...LIM, 'lim'], [...LIM, 'm-1'], [...LIM, '']]), ['login', 'login: Signs in with lim@moe-dl.edu.my', 'login']);
    const typed = { box: 'lim@moe-dl.edu.my', typed: true };
    assert.deepEqual(say([[...LIM, typed]], [[...LIM, 'm-1'], [...LIM, 'lim'], [...LIM, '']]), ['kept', 'there', 'there'].map((state) => `${state}: In the box: lim@moe-dl.edu.my`));
  });

  it('lets a better list correct the one before it', () => {
    const before = [[...LIM, { box: 'm-1@moe-dl.edu.my' }], ['Daniel Raj', '4 Cemerlang', { box: 'm-2@moe-dl.edu.my' }]];
    assert.deepEqual(say(before, [[...LIM, 'm-2'], ['Daniel Raj', '4 Cemerlang', 'm-1']]), ['fill', 'fill'], 'two that were mixed up');
    assert.deepEqual(say(before, [[...LIM, 'm-1']]), ['there: In the box already.']);
    assert.deepEqual(say(before, [[...LIM, 'm-2']]), ['twice: This is the email of Daniel Raj.'], 'whose box this list does not change');
  });

  it('never puts an email into a second box, also when the first one stays because of this list', () => {
    const before = [['Goh Kai Le', '1 Amanah'], ['Daniel Raj', '4 Cemerlang', { box: 'm-2@moe-dl.edu.my' }], [...LIM, { box: 'm-1@moe-dl.edu.my' }]];
    // Lim keeps m-1, because the new list has two emails there. So Daniel cannot have m-1 and keeps m-2, and Goh cannot have that
    assert.deepEqual(say(before, [['Goh Kai Le', '1 Amanah', 'm-2'], ['Daniel Raj', '4 Cemerlang', 'm-1'], [...LIM, 'm-8'], [...LIM, 'm-9']]),
      ['twice: This is the email of Daniel Raj.', 'twice: This is the email of Lim Jia Hui.', 'twice: Line {4} has another email for this student.', 'twice: Line {3} has another email for this student.']);
  });
});

/** The small part of PL/SQL that the cases of sql/29 are written in: texts, ||, NULL, numbers, constants, RPAD, SUBSTR and UNISTR. */
function plsql(text, constants) {
  const tokens = text.match(/'(?:[^']|'')*'|\|\||\w+|[(),]/g);
  let at = 0;
  const calls = { RPAD: (s, n, fill) => s.padEnd(n, fill), SUBSTR: (s, from, n) => s.substr(from - 1, n), UNISTR: (s) => s.replace(/\\([0-9A-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))) };
  function one() {
    const token = tokens[at++];
    if (token[0] === "'") return token.slice(1, -1).replaceAll("''", "'");
    if (/^\d+$/.test(token)) return Number(token);
    if (token === 'NULL') return null;
    if (tokens[at] !== '(') { assert.ok(token in constants, `the constant ${token}`); return constants[token]; }
    at += 1;
    const args = [];
    while (tokens[at] !== ')') { args.push(whole()); if (tokens[at] === ',') at += 1; }
    at += 1;
    assert.ok(calls[token], `the function ${token}`);
    return calls[token](...args);
  }
  function whole() {
    let value = one();
    while (tokens[at] === '||') { at += 1; value = String(value ?? '') + String(one() ?? ''); }
    return value;
  }
  const all = [];
  while (at < tokens.length) { all.push(whole()); at += 1; }
  return all;
}

describe('the practice page says about a list what the database says', () => {
  const sql = read('sql/29_real_lists_tests.sql');
  // What sql/04 has, as far as the cases need it
  const here = { sections: ['Violin', 'Viola', 'Cello'], students: [{ name: 'Lim Jia Hui', class_name: '5 Bestari', section: 'Violin' }], instruments: [{ code: 'Violin-1', brand: 'Yamaha', serial_no: 'YV5-10231' }] };
  const constants = { c_two: plsql(sql.match(/c_two +CONSTANT VARCHAR2\(\d+\) := ([^;]+);/)[1], {})[0], v_long: Array.from({ length: 501 }, (_, i) => `["Test ${i}x","9 Test","Violin"]`).join(',') };
  const cases = [...sql.matchAll(/^ {4}same\(((?:'[^']*'|[^';])+)\);/gm)].map((m) => plsql(m[1], constants));
  const look = (kind, rows, count, about = here) => {
    try {
      return judge(kind, `[${rows ?? ''}]`, count, about).map(({ state, why }) => state + (why ? `: ${why}` : '')).join(', ');
    } catch (error) {
      if (!error.code) throw error;
      return String(error.code);
    }
  };

  it('in every case of sql/29', () => {
    assert.ok(cases.length > 25, `${cases.length} cases`);
    for (const [name, kind, rows, count, is] of cases) {
      // The cases after L17 were added in between
      const about = name.startsWith('L19') ? { ...here, students: [...here.students, { name: 'Test Pertama', class_name: '1 Test', section: 'Violin' }, { name: 'Test Kedua', class_name: '1 Test', section: 'Viola' }] } : here;
      assert.equal(look(kind, rows, count, about), is, name);
    }
  });

  it('in the same words, and there are no others', () => {
    const words = (text) => [...new Set([...text.matchAll(/["'`]((?:There|This|The|A code|Is here|Somebody|Something|Choose|That is)\b[^"'`]*)["'`]/g)].map((m) => m[1].split(/\$\{| \{/)[0].trim()))].sort();
    const body = read('sql/28_real_lists.sql').split('\n').filter((line) => !/^\s*--/.test(line)).join('\n');
    const own = words(body.slice(body.indexOf('PACKAGE BODY'), body.indexOf('PROCEDURE teacher_ajax IS')));
    assert.ok(own.length > 25, `${own.length} sentences`);
    assert.deepEqual(words(read('tests/teachers/mock-lists.js')), own);
  });

  it('adds what is new to the pretend students and instruments, once', () => {
    const students = [{ member_id: 4, name: 'Lim Jia Hui', class_name: '5 Bestari', section: 'Violin' }];
    const x03 = '["Test Satu","1 Test","violin"],["Lim Jia Hui","5 Bestari","Violin"]';
    const send = (more) => lists({ x02: 'students', x03, x06: '3', x07: '["Test Dua","1 Test","Cello"]', ...more }, students);
    assert.deepEqual(send({ x01: 'list_check' }), { ok: true, rows: [{ n: 2, state: 'there', why: null }], new: 2 });
    assert.equal(send({ x01: 'list_save', x04: '3' }).message, 'Something changed in the meantime, so nothing was added. Look at the list again.');
    assert.equal(students.length, 1);
    assert.deepEqual(send({ x01: 'list_save', x04: '2' }), { ok: true, message: '2 students added.', added: 2 });
    assert.deepEqual(students.slice(1).map((s) => [s.member_id, s.name, s.section, s.state]), [[5, 'Test Satu', 'Violin', 'none'], [6, 'Test Dua', 'Cello', 'none']]);
    assert.equal(send({ x01: 'list_save', x04: '0' }).message, 'There is nothing new on this list.');
    assert.equal(lists({ x01: 'list_nothing' }, students).message, 'Unknown job.');
    assert.equal(lists({ x01: 'login_list' }, students), undefined);
  });
});
