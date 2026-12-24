// The instrument record without a browser: the sums, the lists and the Excel file behind the
// screen (apex/stso-assets.js), and the practice database, which must refuse with the words
// of sql/20_instrument_record.sql. The screen and the paper are tested in
// e2e-teachers.test.mjs, the real database in tests/oracle/.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { FAMILIES, families, money, payers, share, sheets, stock, sum } from '../apex/stso-assets.js';
import { workbook } from '../web/js/files.js';
import { FAMILIES as PLAN } from '../web/js/plan.js';
import { store } from './teachers/mock-store.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const list = () => store({ x01: 'asset_list' }).items;
const one = (code, section, price, more = {}) => ({ code, section, brand: 'Yamaha V5', price_rm: price, condition: 'Good', ...more });

describe('Instrument record', () => {
  it('is loaded from copies that are the same everywhere', () => {
    assert.equal(read('apex/stso-files.js'), read('web/js/files.js'), 'copy web/js/files.js to apex/stso-files.js after every change');
    assert.deepEqual(FAMILIES.map(([, en, names]) => [en, names]), PLAN, 'the same families and order as the stage of the student website');
  });

  it('adds up what counts, to the sen', () => {
    const items = [one('Violin-1', 'Violin', 0.1), one('Violin-2', 'Violin', 0.2), one('Tuba-1', 'Tuba', 20000, { condition: 'Damaged' }), one('Tuba-2', 'Tuba', 99999, { condition: 'Written Off' })];
    assert.deepEqual(sum(items), { n: 3, worth: 20000.3 }, 'damaged counts, written off does not');
    assert.deepEqual(sum([]), { n: 0, worth: 0 });
    assert.deepEqual([money(963150), money(20000.3), money(0)], ['RM963,150', 'RM20,000.30', 'RM0']);
  });

  it('sorts the sections as on the stage, and forgets none', () => {
    const items = ['Tuba', 'Violin', 'Harp', 'Celesta', 'Flute', 'Violin'].map((section, k) => one(`X-${k}`, section, 1));
    assert.deepEqual(families(items).map(({ en, sections }) => [en, sections.map((s) => `${s.name} ${s.items.length}`)]),
      [['Strings', ['Violin 2']], ['Woodwind', ['Flute 1']], ['Brass', ['Tuba 1']], ['Others', ['Celesta 1', 'Harp 1']]]);
    assert.deepEqual(families([]), []);
  });

  it("counts for the school's form: sections, and percussion by its own names", () => {
    const drum = (code, brand, remark, more) => one(code, 'Percussion', 1, { brand, remark, ...more });
    const items = [one('Violin-1', 'Violin', 1), one('Violin-2', 'Violin', 1), one('Violin-3', 'Violin', 1, { condition: 'Written Off' }),
      drum('Percussion-9', 'LP Cabasa 1', '', { condition: 'Written Off' }), drum('Percussion-1', 'Majestic', 'Timpani 29 inch'),
      drum('Percussion-2', 'LP Concert Conga 1'), drum('Percussion-3', 'LP Concert Conga 2', 'Small dent'), drum('Percussion-4', 'Yamaha YG 250')];
    assert.deepEqual(stock(items), [['Violin', 2], ['Timpani 29 inch (Majestic)', 1], ['LP Concert Conga', 2], ['Yamaha YG 250', 1]]);
    assert.equal(stock(list()).reduce((n, [, own]) => n + own, 0), sum(list()).n, 'the form and the record count the same');
  });

  it('says who paid, and how much nobody wrote down', () => {
    const items = [one('A-1', 'Violin', 700, { paid_by: 'PIBG' }), one('A-2', 'Violin', 700), one('A-3', 'Violin', 50, { paid_by: 'STSO' }),
      one('A-4', 'Violin', 1, { paid_by: 'Gift', condition: 'Written Off' })];
    assert.deepEqual(payers(items), [['STSO', 1, 50], ['PIBG', 1, 700], ['', 1, 700]]);
  });

  it('shares the list out over pages without losing a line', () => {
    const rows = Array.from({ length: 200 }, (_, k) => (k % 20 ? { high: 1 + (k % 3), item: k } : { high: 1.7, heading: true }));
    const pages = share(rows, 30);
    assert.deepEqual(pages.flat(), rows);
    for (const page of pages) {
      const high = page.reduce((n, row) => n + row.high, page[0].item ? 1.7 : 0);
      assert.ok(high <= 30.0001, 'also with a line that says which section goes on');
      assert.ok(!page.at(-1).heading, 'no heading is left behind alone');
    }
    assert.equal(share([{ high: 99, item: 1 }], 30).length, 1, 'no empty page before one that is too high');
  });

  it('the Excel file opens with numbers, formulas that agree, and every instrument', () => {
    const items = list();
    items[3].remark = 'Bell & "neck" <old>\u0007';
    const file = Buffer.from(workbook(sheets(items, { day: '25 Dec 2026', year: '2026' })));
    const parts = {};
    let at = 0;
    while (file.readUInt32LE(at) === 0x04034b50) {
      const [check, size, long] = [file.readUInt32LE(at + 14), file.readUInt32LE(at + 22), file.readUInt16LE(at + 26)];
      const name = file.subarray(at + 30, at + 30 + long).toString();
      const data = file.subarray(at + 30 + long, at + 30 + long + size);
      assert.equal(crc32(data), check, name);
      parts[name] = data.toString();
      at += 30 + long + size;
    }
    for (const [name, text] of Object.entries(parts)) {
      const open = [];
      for (const [, end, tag, alone] of text.replace(/^<\?[^>]*\?>/, '').matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) {
        if (end) assert.equal(open.pop(), tag, name);
        else if (!alone) open.push(tag);
      }
      assert.deepEqual(open, [], `${name} is whole`);
      assert.doesNotMatch(text, /[\u0000-\u0008\u000b\u000c\u000e-\u001f]|undefined|NaN/, name);
    }
    assert.deepEqual([...parts['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]), ['Summary', 'Instruments', 'Lampiran 19']);
    assert.match(parts['xl/sharedStrings.xml'], /Bell &amp; &quot;neck&quot; &lt;old&gt;</);

    const [summary, all] = [parts['xl/worksheets/sheet1.xml'], parts['xl/worksheets/sheet2.xml']];
    const own = sum(items);
    const last = items.length + 1;
    assert.equal(all.match(/<row /g).length, last);
    assert.equal(all.match(/<c r="G\d+" s="2"><v>[\d.]+<\/v>/g).length, items.length, 'every price is a number');
    // What a formula shows must be right before Excel works it out again, and the total must cover every section
    const rows = [...summary.matchAll(/<row r="(\d+)">(.*?)<\/row>/g)]
      .map(([, r, cells]) => ({ r: Number(r), f: [...cells.matchAll(/<f>(.*?)<\/f><v>([\d.]+)<\/v>/g)].map(([, f, v]) => [f, Number(v)]) }))
      .filter(({ f }) => f.length);
    const total = rows.find(({ f }) => f[0][0].startsWith('SUM('));
    const adds = (some) => [0, 1].map((k) => some.reduce((n, { f }) => n + f[k][1], 0));
    const sections = rows.filter(({ r }) => r < total.r);
    assert.equal(sections.length, new Set(items.map((i) => i.section)).size);
    assert.deepEqual(total.f, [[`SUM(B5:B${total.r - 1})`, own.n], [`SUM(C5:C${total.r - 1})`, own.worth]]);
    assert.deepEqual(adds(sections), [own.n, own.worth]);
    assert.deepEqual(adds(rows.filter(({ r }) => r > total.r)), [own.n, own.worth], 'who paid adds up to the same');
    for (const { r, f: [[many], [worth]] } of sections) {
      assert.equal(many, `COUNTIFS(Instruments!$C$2:$C$${last},$A${r},Instruments!$F$2:$F$${last},&quot;&lt;&gt;Written Off&quot;)`);
      assert.ok(worth.startsWith(`SUMIFS(Instruments!$G$2:$G$${last},Instruments!$C$2:`));
    }
  });

  it('the practice database refuses with the words of the real one', () => {
    const sql = read('sql/20_instrument_record.sql').replaceAll("''", "'");
    const year = new Date(Date.now() + 8 * 36e5).getUTCFullYear();
    const no = (fields, words, known = words) => {
      const answer = store({ x01: 'asset_note', ...fields });
      assert.deepEqual([answer.ok, answer.message], [false, words]);
      assert.ok(sql.includes(known), `sql/20 does not say: ${known}`);
    };
    no({ x03: 'Violin-1' }, 'Choose who paid, or type the year.');
    no({ x03: 'Violin-1', x04: 'Father Christmas' }, 'Choose who paid from the list.');
    for (const x06 of ['19', '1949', String(year + 1), '20I4']) {
      no({ x03: 'Violin-1', x06 }, `Type the year with four digits, from 1950 to ${year}.`, 'Type the year with four digits, from 1950 to ');
    }
    no({ x03: ' , ', x04: 'STSO' }, 'Tick the instruments first.');
    const before = JSON.stringify(list());
    no({ x03: 'Viola-1,Violin-999', x04: 'STSO' }, 'Violin-999 is not in the instrument list. Nothing was saved.', ' is not in the instrument list. Nothing was saved.');
    assert.equal(JSON.stringify(list()), before, 'all of them, or none');

    const viola = () => { const { paid_by: who, came_in: when } = list().find((i) => i.code === 'Viola-1'); return [who, when]; };
    assert.equal(store({ x01: 'asset_note', x03: 'viola-1, Viola-2', x04: 'PIBG', x06: '2016' }).message, 'Saved for 2 instruments.');
    assert.deepEqual(viola(), ['PIBG', 2016]);
    store({ x01: 'asset_note', x03: 'Viola-1', x04: 'STSO' });
    assert.deepEqual(viola(), ['STSO', 2016], 'the year stays when only the payer is sent');
    assert.equal(store({ x01: 'asset_note', x03: 'Viola-1', x04: 'None', x06: 'None' }).message, 'Saved for Viola-1.');
    assert.deepEqual(viola(), [undefined, undefined]);
  });
});
