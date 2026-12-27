// Club loans without a browser: the small functions behind the screen (apex/stso-clubs.js),
// and the practice database, which must refuse with the words of sql/18_club_loans.sql.
// The screen itself is tested in e2e-teachers.test.mjs, the real database in tests/oracle/.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dueWords, later, search } from '../apex/stso-clubs.js';
import { items, store, today } from './teachers/mock-store.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const INK = 'M40 120L80 60L120 190L170 50L220 180L280 70L330 170';
const lend = (codes, form = {}, more = {}) => store({ x01: 'club_lend', x03: codes, x04: INK, ...more,
  x08: JSON.stringify({ club: 'Scouts', person: 'Lee Chee Keong', purpose: 'Camp fire', from: today(), until: later(today(), 7), ...form }) });

describe('Club loans', () => {
  it('finds an instrument by what people call it', () => {
    const codes = (words) => search(words, items).map((i) => i.code);
    assert.deepEqual(codes('bass drum'), ['Percussion-5']);
    assert.equal(codes('percussion 5')[0], 'Percussion-5', 'the exact number before 50 and the like');
    assert.ok(codes('timp').length > 3 && codes('TIMP').length === codes('timp').length);
    assert.deepEqual(codes('kazoo'), []);
    assert.deepEqual(codes('  '), []);
  });

  it('counts days and months on the calendar', () => {
    assert.equal(later('2026-12-25', 7), '2027-01-01');
    assert.equal(later('2027-01-31', 0, 1), '2027-02-28', 'a short month gives its last day');
    assert.equal(later('2028-02-29', 0, 12), '2029-02-28');
    assert.equal(later('2026-12-25', 0, -12), '2025-12-25');
  });

  it('says in words how long there is left', () => {
    const words = (due_date, days_late = 0) => dueWords({ due_date, days_late }, '2026-12-25');
    assert.deepEqual(words('2026-12-24', 1), ['1 day late', 'locked']);
    assert.deepEqual(words('2026-12-20', 5), ['5 days late', 'locked']);
    assert.deepEqual(words('2026-12-25'), ['Due today', 'temp']);
    assert.deepEqual(words('2026-12-26'), ['Due tomorrow', 'temp']);
    assert.deepEqual(words('2027-01-04'), ['Due in 10 days', 'plain']);
  });

  it('the practice database refuses with the words of the real one', () => {
    const sql = read('sql/18_club_loans.sql').replaceAll("''", "'");
    const said = new Set();
    const no = (answer, words) => {
      assert.deepEqual([answer.ok, answer.message], [false, words]);
      said.add(words);
    };
    no(lend('Cello-1', { club: 'X' }), 'Type the name of the club, with at most 80 letters.');
    no(lend('Cello-1', { person: 'Call 012 345' }), 'Type the name of the person who collects them.');
    no(lend('Cello-1', { purpose: '' }), 'Write what the club needs them for, with at most 120 letters.');
    no(lend('Cello-1', { from: later(today(), 1) }), 'Choose the day the club got them: today, or a day in the past year.');
    // Two days, because for Oracle a year from 28 February 2027 is 29 February 2028
    no(lend('Cello-1', { until: later(today(), 2, 12) }), 'Choose a return date between today and a year from now.');
    no(lend(''), 'Choose at least one instrument.');
    no(lend('Cello-1', {}, { x04: '' }), 'Sign in the box first.');
    no(lend('Cello-1', {}, { x04: 'M1 1L2 2' }), 'That does not look like a signature. Clear it and sign again.');
    no(store({ x01: 'club_back', x02: 4, x08: '[]' }), 'Tick the instruments that are back.');
    no(store({ x01: 'club_until', x02: 1, x06: today() }), 'Everything on this slip is back. The list has been refreshed.');
    no(store({ x01: 'club_slip', x02: 99 }), 'That club loan is not there. Refresh the list.');
    no(store({ x01: 'club_sections', x03: 'Tuba' }), 'This page is out of date. Refresh it and try again.');
    for (const words of said) assert.ok(sql.includes(words), `sql/18 does not say: ${words}`);

    // These have a name in them, so sql/18 has only the pieces
    const parts = (answer, words, ...pieces) => {
      assert.deepEqual([answer.ok, answer.message], [false, words]);
      for (const piece of pieces) assert.ok(sql.includes(piece), piece);
    };
    parts(lend('Cello-1', {}, { x04: '', x07: 'Somebody' }), 'Type your full name exactly like this: Tan Mei Ling', 'Type your full name exactly like this: ');
    parts(lend(items.slice(0, 41).map((i) => i.code).join(',')), 'One slip holds at most 40 instruments. Record the others on a second one.', 'One slip holds at most ', ' instruments. Record the others on a second one.');
    parts(lend('Percussion-5'), 'Percussion-5 is already with Brass Band.', ' is already with ');
    parts(lend('Viola-2'), 'Viola-2 is on loan to a student.', ' is on loan to a student.');
    parts(store({ x01: 'club_back', x02: 4, x08: '[{"code":"Percussion-5","condition":"Damaged"}]' }), 'Write what is wrong with Percussion-5.', 'Write what is wrong with ');
    parts(store({ x01: 'club_back', x02: 4, x08: '[{"code":"Percussion-26","condition":"Good"}]' }), 'Percussion-26 is not out with this club any more. The list has been refreshed.', ' is not out with this club any more. The list has been refreshed.');
  });

  it('a loan goes out, and comes back in parts', () => {
    const { club_loan_id: id, message } = lend('cello-1, Tuba-2,CELLO-1', {}, { x09: INK });
    assert.match(message, /^Lent to Scouts until \d+ \w{3} \d{4}\.$/);
    const of = () => store({ x01: 'club_list' }).open.find((c) => c.club_loan_id === id);
    assert.deepEqual([of().out_now, of().person_signed, of().items.map((i) => i.code)], [2, true, ['Cello-1', 'Tuba-2']]);
    assert.equal('signature' in of(), false, 'the list has no drawings');
    assert.equal(store({ x01: 'club_free' }).items.some((i) => ['Cello-1', 'Tuba-2'].includes(i.code)), false);
    const back = (code, condition = 'Good', note = '') => store({ x01: 'club_back', x02: id, x08: JSON.stringify([{ code, condition, note }]) });
    assert.equal(back('Tuba-2').message, 'Tuba-2 is back from Scouts. Still out: 1.');
    assert.equal(back('Cello-1', 'Damaged', 'Bridge fell').message, 'Cello-1 is back from Scouts. That was everything.');
    assert.equal(of(), undefined);
    assert.equal(store({ x01: 'store_find', x03: 'Cello-1' }).item.damage[0].what, 'Bridge fell (came back from Scouts)');
  });
});
