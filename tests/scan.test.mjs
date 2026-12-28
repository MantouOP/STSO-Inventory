// The QR reader of the teachers' label scanner (apex/stso-scan.js), without a camera
// or a browser: the squares, made-up photos (tests/support/photo.mjs), and the small
// functions behind the screen. The screen itself is tested in e2e-teachers.test.mjs.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readQr, readSquares, codeOf, matches, tally } from '../apex/stso-scan.js';
import { qrMatrix } from '../web/js/qr.js';
import { labelUrl } from '../web/js/labels.js';
import { photo, dice } from './support/photo.mjs';

describe('QR reader', () => {
  it('reads every length our label maker can write', () => {
    let n = 0;
    for (const [level, longest] of [['Q', 151], ['M', 213]]) {
      for (let len = 1; len <= longest; len += 1) {
        const text = Array.from({ length: len }, (_, i) => 'abcdefghijklmnopqrstuvwxyz0123456789-/#:.ABCXYZ'[(i * 7 + len) % 47]).join('');
        assert.equal(readSquares(qrMatrix(text, level)), text, `${level}, ${len} letters`);
        n += 1;
      }
    }
    assert.equal(n, 364);
  });

  it('reads codes made by another program, at every level and version', () => {
    const { codes } = JSON.parse(readFileSync(new URL('fixtures/qr-from-opencv.json', import.meta.url), 'utf8'));
    assert.equal(codes.length, 40);
    for (const { level, version, kind, text, squares } of codes) {
      const n = version * 4 + 17;
      const bits = [...squares].map((x) => parseInt(x, 16).toString(2).padStart(4, '0')).join('');
      const rows = Array.from({ length: n }, (_, y) => [...bits.slice(y * n, (y + 1) * n)].map((b) => b === '1'));
      assert.equal(readSquares(rows), text, `level ${level}, version ${version}, ${kind}`);
    }
  });

  it('mends dirt and scratches, and gives up rather than read something wrong', () => {
    const { next } = dice(7);
    let right = 0;
    for (let k = 0; k < 300; k += 1) {
      const text = labelUrl(`Violin-${k % 99}`);
      const rows = qrMatrix(text).map((r) => [...r]);
      const wrong = Math.floor(next() * 40);
      for (let i = 0; i < wrong; i += 1) { const [y, x] = [0, 0].map(() => Math.floor(next() * rows.length)); rows[y][x] = !rows[y][x]; }
      const got = readSquares(rows);
      assert.ok(got === null || got === text, `read "${got}" instead of "${text}"`);
      if (got) right += 1;
    }
    assert.ok(right >= 270, `${right} of 300`);
  });

  const { from } = dice(11);
  const turn = () => from(0, 360);
  const lean = (most) => ({ tiltX: from(-most, most), tiltY: from(-most, most) });
  const ways = {
    'turned any way': () => ({ spin: turn(), size: 0.55 }),
    'small, from further away': () => ({ spin: turn(), size: from(0.28, 0.36), blur: 0.5 }),
    'leaning up to 40 degrees': () => ({ spin: turn(), ...lean(40), size: 0.55, blur: 0.7, noise: 4 }),
    'out of focus': () => ({ spin: turn(), ...lean(20), size: 0.6, blur: from(1.6, 2.2), noise: 3 }),
    'grainy and dim, as in a store room': () => ({ spin: turn(), ...lean(20), size: 0.5, blur: 0.8, noise: from(6, 12), light: from(0.35, 0.5) }),
    'half in shadow, off centre': () => ({ spin: turn(), ...lean(20), size: 0.5, blur: 0.8, noise: 4, shadow: from(0.4, 0.6), x: from(0.42, 0.58), y: from(0.45, 0.55) }),
  };
  for (const [name, way] of Object.entries(ways)) {
    it(`reads a label ${name}`, () => {
      for (const code of ['Violin-9', 'DoubleBass-10', 'Percussion-53', 'AltoSax-1']) {
        const look = way();
        const got = readQr(photo(labelUrl(code), look), 640, 480);
        assert.equal(got?.text, labelUrl(code), JSON.stringify(look));
      }
    });
  }

  it('says where the label is in the picture', () => {
    const { corners } = readQr(photo(labelUrl('Violin-9'), { size: 0.5 }), 640, 480);
    const want = [[200, 120], [440, 120], [440, 360], [200, 360]];
    corners.forEach((c, i) => assert.ok(Math.hypot(c[0] - want[i][0], c[1] - want[i][1]) < 6, `corner ${i}: ${c}`));
  });

  it('reads nothing where there is no code', () => {
    const { next } = dice(3);
    const [w, h] = [480, 480];
    const pictures = {
      grain: () => next() * 255,
      stripes: (x) => (Math.floor(x / 7) % 2 ? 30 : 220),
      squares: (x, y) => ((Math.floor(x / 9) + Math.floor(y / 9)) % 2 ? 30 : 220),
      rings: (x, y) => (Math.floor(Math.hypot((x % 120) - 60, (y % 120) - 60) / 8) % 2 ? 30 : 220),
      black: () => 0,
    };
    for (const [name, at] of Object.entries(pictures)) {
      assert.equal(readQr(Uint8Array.from({ length: w * h }, (_, i) => at(i % w, Math.floor(i / w))), w, h), null, name);
    }
  });
});

describe('label scanner: what the screen works with', () => {
  it('takes the instrument from our labels only', () => {
    assert.equal(codeOf(labelUrl('Violin-9')), 'Violin-9');
    assert.equal(codeOf(labelUrl('Baritone Sax-1')), 'Baritone Sax-1');
    for (const own of ['V7', 'A.Sax 1', 'STSO/V/12']) assert.equal(codeOf(labelUrl(own)), own, 'as a school can number them');
    assert.equal(codeOf('https://an-older-address.example/#/i/Cello-2'), 'Cello-2', 'a label from before the address changed');
    assert.equal(codeOf(' Violin-9 '), 'Violin-9', 'a bare code');
    for (const other of ['', null, 'https://example.com/', 'WIFI:S:school;T:WPA;P:x;;', 'https://x.example/#/i/', 'https://x.example/#/i/%E0%A4%A',
      'https://x.example/#/i/a/b?c', `https://x.example/#/i/${'V'.repeat(30)}`]) assert.equal(codeOf(other), '', String(other));
  });

  it('finds an instrument by the way people type it', () => {
    const list = [['Violin-1', 'Violin'], ['Violin-9', 'Violin'], ['Violin-19', 'Violin'], ['Violin-90', 'Violin'], ['DoubleBass-9', 'Double Bass'], ['BassClarinet-1', 'Bass Clarinet']]
      .map(([code, section]) => ({ code, section }));
    const find = (q) => matches(q, list).map((i) => i.code);
    assert.deepEqual(find('violin 9'), ['Violin-9', 'Violin-90'], 'the exact number comes first');
    assert.deepEqual(find('VIOLIN-19'), ['Violin-19']);
    assert.deepEqual(find('violin9'), ['Violin-9', 'Violin-90']);
    assert.deepEqual(find('double bass'), ['DoubleBass-9']);
    assert.deepEqual(find('bass'), ['DoubleBass-9', 'BassClarinet-1']);
    assert.deepEqual(find('  '), []);
    assert.deepEqual(find('tuba'), []);
  });

  it('counts the store by section, without calling lent instruments missing', () => {
    const item = (section, condition, expected, seen) => ({ code: `${section}-1`, section, condition, expected, seen_at: seen ? '2026-12-23 10:11' : null });
    const { rows, all } = tally([item('Cello', 'Good', 'Store', true), item('Cello', 'Damaged', 'Store', false), item('Cello', 'Good', 'Loan', false), item('Tuba', 'Fair', 'Loan', true)]);
    assert.deepEqual(rows.map((r) => [r.section, r.total, r.store, r.seen, r.missing, r.lent, r.Good, r.Fair, r.Damaged]),
      [['Cello', 3, 2, 1, 1, 1, 2, 0, 1], ['Tuba', 1, 0, 0, 0, 1, 0, 1, 0]]);
    assert.deepEqual([all.total, all.store, all.seen, all.missing, all.lent], [4, 2, 1, 1, 2]);
  });
});
