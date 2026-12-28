// The stage (web/js/seating.js), the charts' sums, the QR maker and the
// app files (manifest, service worker). Plain Node, no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { seatPlan, byFamily, STAGE } from '../web/js/seating.js';
import { staysText } from '../web/js/stagebox.js';
import { perMonth } from '../web/js/chart.js';
import { qrMatrix } from '../web/js/qr.js';
import { labelUrl } from '../web/js/labels.js';
import { lateByClass } from '../web/js/pages/committee.js';
import { story } from '../web/js/pages/instrument.js';
import { scannedCode } from '../web/js/pages/login.js';

const web = (p) => new URL(`../web/${p}`, import.meta.url);
const make = (o) => Object.entries(o).map(([name, total]) => ({ name, total, free: total, items: Array.from({ length: total }, (_, k) => ({ code: `${name}-${k + 1}`, state: 'Available' })) }));
// The real store's sizes (sql/11_prod_seed_data.sql), a small store, and a section nobody planned for.
const STORES = [
  { Violin: 38, Viola: 17, Cello: 18, 'Double Bass': 6, Flute: 11, Piccolo: 1, Oboe: 5, Clarinet: 10, Bassoon: 4, 'Alto Saxophone': 4, 'Double French Horn': 7, Trumpet: 9, Trombone: 6, Euphonium: 4, Tuba: 4, Percussion: 42 },
  { Violin: 3, Tuba: 1 }, { Harp: 2, Violin: 5 }, { Violin: 200, Percussion: 150 },
];

test('every instrument gets one seat, on the stage, and no two overlap', () => {
  for (const store of STORES) {
    const plan = seatPlan(make(store));
    const seats = plan.wedges.flatMap((w) => w.seats);
    assert.equal(seats.length, Object.values(store).reduce((a, b) => a + b, 0));
    assert.equal(new Set(seats.map((s) => s.item.code)).size, seats.length, 'each seat is its own instrument');
    for (const s of seats) {
      const r = Math.hypot(s.x - STAGE.cx, s.y - STAGE.cy);
      assert.ok(r > STAGE.inner && r < STAGE.outer && s.y < STAGE.cy, `seat on the stage: ${s.x},${s.y}`);
    }
    for (let i = 0; i < seats.length; i += 1) for (let j = 0; j < i; j += 1) {
      assert.ok(Math.hypot(seats[i].x - seats[j].x, seats[i].y - seats[j].y) > plan.size * 0.72, 'seats do not touch');
    }
  }
  assert.deepEqual(byFamily(make(STORES[2])).map((g) => g.family), ['Strings', 'Percussion'], 'an unknown section still shows');
  assert.deepEqual(seatPlan([]).wedges, []);
});

test('what stays at school is said in one sentence', () => {
  const say = (...names) => staysText(names.map((name) => ({ name })));
  assert.equal(say('Double Bass', 'Percussion', 'Tuba'), 'Double basses, percussion and tubas stay at school');
  assert.equal(say('Tuba'), 'Tubas stay at school');
  assert.equal(say('Percussion'), 'Percussion stays at school');
  assert.equal(say(), '');
});

test('months are counted across a year end, and empty months stay in', () => {
  const rows = perMonth(['2026-12-01', '2026-12-31', '2027-02-28', '2025-01-01', null], '2026-12-14', 0, 3);
  assert.deepEqual(rows, [{ key: '2026-12', n: 2 }, { key: '2027-01', n: 0 }, { key: '2027-02', n: 1 }]);
  assert.equal(perMonth([], '2026-01-05', -11, 12)[0].key, '2025-02');
});

test('late loans are grouped by class, the biggest group first', () => {
  const g = lateByClass([{ holderClass: '5A', daysOver: 2 }, { holderClass: '3B', daysOver: 1 }, { holderClass: '3B', daysOver: 9 }]);
  assert.deepEqual(g.map((x) => [x.cls, x.items.map((i) => i.daysOver)]), [['3B', [9, 1]], ['5A', [2]]]);
});

test('an instrument\'s story leaves out requests that never left the store', () => {
  const l = [{ code: 'A-1', borrow: '2026-01-01' }, { code: 'A-1', borrow: null }, { code: 'A-1', borrow: '2026-05-01' }, { code: 'B-1', borrow: '2026-02-01' }];
  assert.deepEqual(story(l, 'A-1').map((x) => x.borrow), ['2026-05-01', '2026-01-01']);
});

test('QR codes have the standard\'s fixed parts and grow with the text', () => {
  // Reading the codes back with a separate reader was done by hand (DEVLOG); this guards the frame.
  const m = qrMatrix(labelUrl('BassTrombone-1'));
  const n = m.length;
  assert.equal((n - 17) % 4, 0);
  for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    assert.equal(m.slice(y, y + 7).map((r) => r.slice(x, x + 7).map(Number).join('')).join('/'), '1111111/1000001/1011101/1011101/1011101/1000001/1111111');
  }
  for (let i = 8; i < n - 8; i += 1) assert.equal(m[6][i], i % 2 === 0, 'timing row');
  assert.ok(qrMatrix('a'.repeat(100)).length > n);
  assert.throws(() => qrMatrix('a'.repeat(400)), /too long/);
});

test('a scanned label repeats back only a plain instrument code', () => {
  assert.equal(scannedCode('#/i/Violin-7'), 'Violin-7');
  assert.equal(scannedCode('#/i/DoubleBass-12'), 'DoubleBass-12');
  for (const own of ['V7', 'Fl 3', 'A.Sax 1', 'Basso. Proart 2']) assert.equal(scannedCode(`#/i/${encodeURIComponent(own)}`), own, 'as the school numbers them');
  for (const bad of ['#/i/<b>x</b>-1', '#/i/Violin-7/extra', '#/instruments/Violin', '#/i/', '', '#/i/call-0123456', '#/i/call 012 3456', '#/i/Piccolo']) assert.equal(scannedCode(bad), '');
});

test('the service worker keeps exactly the site\'s own files, and never the demo', () => {
  const sw = readFileSync(web('sw.js'), 'utf8');
  const files = [...sw.slice(sw.indexOf('FILES = ['), sw.indexOf('];')).matchAll(/'([^']+)'/g)].map((x) => x[1]);
  files.forEach((f) => assert.ok(existsSync(web(f === './' ? 'index.html' : f)), `${f} exists`));
  const js = [...readdirSync(web('js')).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`), ...readdirSync(web('js/pages')).map((f) => `js/pages/${f}`)];
  assert.deepEqual(js.filter((f) => !files.includes(f)).sort(), ['js/demo-data.js', 'js/demo.js'], 'every page works offline; the demo is not kept');
  readdirSync(web('css')).forEach((f) => assert.ok(files.includes(`css/${f}`), `css/${f}`));
  const man = JSON.parse(readFileSync(web('manifest.webmanifest'), 'utf8'));
  man.icons.forEach((i) => assert.ok(existsSync(web(i.src)), i.src));
});
