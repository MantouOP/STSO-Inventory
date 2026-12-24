// The slip that students and teachers print (web/js/slip.js, apex/stso-slip.js): the
// letterhead, the words, and the two A4 pages it must fit on, or three with the payment
// receipt. The second half needs Playwright with Chromium, as in e2e-demo.test.mjs.
import { describe, it, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from './support/serve.mjs';
import { clausesOf, when } from '../web/js/slip.js';
import { store } from './teachers/mock-store.js';
import { TERMS } from '../web/js/agreement.js';
import { CREST } from '../web/js/crest.js';
import { OFFICE } from '../web/js/rules.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const SLIP = read('web/js/slip.js');

test('the website and the teachers\' app print the same slip', () => {
  assert.equal(read('apex/stso-slip.js'), SLIP, 'copy web/js/slip.js to apex/stso-slip.js after every change');
  assert.doesNotMatch(SLIP, /^\s*import\b/m, 'APEX has only this one file, so it can import nothing');
});

test('the letterhead has our crest and the school\'s phone number', () => {
  assert.ok(SLIP.includes(`const CREST = '${CREST.d}'`), 'the outline of web/js/crest.js');
  assert.ok(SLIP.includes(`phone: '${OFFICE}'`), 'the number on the case labels');
});

test('clauses and dates are read the way the database writes them', () => {
  const [intro, clauses] = clausesOf('This agreement is short.\nCare: Look after it: always.\nNo heading');
  assert.equal(intro, 'This agreement is short.');
  assert.deepEqual(clauses, [['Care', 'Look after it: always.'], ['', 'No heading']]);
  assert.equal(when('2026-12-02T16:20:05+08:00'), '2 Dec 2026, 16:20');
  assert.equal(when('2026-12-02 08:05'), '2 Dec 2026, 08:05');
  assert.equal(when('2026-12-02'), '2 Dec 2026');
  assert.equal(when(null), '');
});

const require = createRequire(import.meta.url);
let chromium = null;
try { ({ chromium } = require('playwright')); } catch { /* skipped below */ }

/** A request as me/signature and sign_view answer it, with everything as long as the database lets it be. */
const INK = 'M40 120L80 60L120 190L170 50L220 180L280 70L330 170L400 90L470 150L560 110';
const LONG = 'Muhammad Khairul Hafizuddin Syahmi bin Megat Abdul Rahman Nasution Al-Haj @ Ahmad Kamaruzzaman';
const FULL = {
  loan_id: 1042, name: LONG, class_name: '5 Cemerlang', status: 'Approved', changed: true,
  request_date: '2026-12-22', decided_by: LONG, decision_date: '2026-12-23', paid_date: '2026-12-24', due_date: '2027-12-31', fee_rm: 20,
  signed_name: LONG, signed_at: '2026-12-22T16:20:05+08:00', how: 'Drawn', signature: INK,
  parent_name: LONG, parent_relation: 'Guardian', parent_signed_at: '2026-12-22T16:24:40+08:00', parent_how: 'Drawn', parent_signature: INK, adult: false,
  teacher_name: LONG, teacher_signed_at: '2026-12-23T10:05:12+08:00', teacher_how: 'Drawn', teacher_signature: INK,
  terms: { version: TERMS.version, en: TERMS.en.join('\n'), ms: TERMS.ms.join('\n') },
  items: ['BaritoneSaxophone-108', 'DoubleFrenchHorn-12'].map((code) => ({ instrument_code: code, section_name: 'Double French Horn', brand: 'Yamaha Custom YHR-871D Triumph', serial_no: 'YHR-2026-0004711-B', condition: 'Damaged', price_rm: 12345.67, borrow_date: '2026-12-24', return_date: '2027-12-30', returned_to: LONG })),
};
/** A request that nobody has signed yet: lines to write on. */
const EMPTY = { ...FULL, name: 'Ong Kai Jie', changed: false, status: 'Pending', decided_by: null, decision_date: null, paid_date: null,
  signed_name: null, signed_at: null, how: null, signature: null, parent_name: null, parent_relation: null, parent_signed_at: null, parent_how: null, parent_signature: null,
  teacher_name: null, teacher_signed_at: null, teacher_how: null, teacher_signature: null,
  items: [{ instrument_code: 'Violin-7', section_name: 'Violin', brand: 'Eastman', serial_no: null, condition: 'Good', price_rm: 700, borrow_date: null, return_date: null, returned_to: null }] };

/** A loan to another club as club_slip answers it, with everything as long as the database lets it be. */
const clubLoan = (n, name = LONG) => ({
  club_loan_id: 107, club: 'Persatuan Kebudayaan Cina '.repeat(3).slice(0, 80), person: LONG.slice(0, 80), purpose: 'Merdeka parade and the year-end concert '.repeat(3).slice(0, 120),
  lent_on: '2026-12-21', due_date: '2027-01-08', first_due: '2026-12-30', moved_on: '2026-12-25', moved_by: name, lent_by: name, person_signature: INK, signed_at: '2026-12-21T14:10:32+08:00', how: 'Drawn', signature: INK,
  terms: store({ x01: 'club_list' }).terms,
  items: Array.from({ length: n }, (_, i) => ({ code: `BaritoneSaxophone-${100 + i}`, section: 'Baritone Saxophone', brand: 'Adams Concert Bass Drum', serial_no: 'YHR-2026-0004711-B', remark: 'Two scratches on the rim', price_rm: 40000, condition_out: 'Good',
    returned_on: '2027-01-08', returned_to: name, condition_in: 'Damaged', note: 'Head is torn' })),
});

/** Paid with DuitNow. The page below draws the picture: the tallest that the website sends. */
const PAID = { ...FULL, receipt: { status: 'Verified', amount_rm: 20, reference: 'W'.repeat(120), sent_at: '2026-12-23 19:26', checked_by: LONG, checked_at: '2026-12-24 08:47', image: 'tall' } };

describe('the slip on paper', () => {
  let server;
  let base;
  let browser = null;
  before(async () => {
    server = await serve();
    base = `http://127.0.0.1:${server.address().port}`;
    if (chromium) { try { browser = await chromium.launch(); } catch (err) { if (process.env.CI) throw err; } }
    if (!browser && process.env.CI) throw new Error('Chromium is not installed');
  });
  after(async () => { if (browser) await browser.close(); server.close(); });

  /** The slip in its window, laid out for the printer, on a page of the website. Gives { page, seen, sheets, size }. */
  async function lay(t, slip, options = {}) {
    if (!browser) { t.skip('Playwright or its Chromium is not installed'); return null; }
    const page = await browser.newPage(options);
    t.after(() => page.close());
    await page.goto(`${base}/?demo`);
    await page.waitForSelector('#login-h');
    await page.evaluate(async (s) => {
      const { loanSlip, clubSlip, showPaper } = await import('/js/slip.js');
      if (s.receipt && s.receipt.image === 'tall') s.receipt.image = Object.assign(document.createElement('canvas'), { width: 540, height: 1200 }).toDataURL('image/jpeg');
      await Promise.all(['400', '700', '800'].map((w) => document.fonts.load(`${w} 20px Archivo`)));
      await showPaper('Slip', async () => ({ pages: s.club ? clubSlip(s) : loanSlip(s) }));
    }, slip);
    await page.emulateMedia({ media: 'print' });
    const seen = await page.evaluate(() => [...document.querySelectorAll('.paper-copy .paper')].map((p) => {
      const sizes = [...p.querySelectorAll('*')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((e) => (parseFloat(getComputedStyle(e).fontSize) * 72) / 96);
      const edge = p.getBoundingClientRect();
      const out = [...p.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > edge.right + 1 || r.left < edge.left - 1 || r.bottom > edge.bottom + 1); }).map((e) => `${e.className || e.tagName}: ${e.textContent.slice(0, 40)}`);
      return { smallest: Math.min(...sizes), height: (edge.height * 25.4) / 96, out };
    }));
    const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    return { page, seen, sheets: (pdf.match(/\/Type\s*\/Page\b/g) || []).length, size: pdf.match(/\/MediaBox\s*\[0 0 (\S+) (\S+?)\]/).slice(1).map((pt) => Math.round((pt * 25.4) / 72)) };
  }

  const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  for (const [name, slip, options, least, sheets] of [['names of 95 letters and two instruments', FULL, {}, 6.3, 2], ['nothing signed yet, printed from a phone', EMPTY, PHONE, 7, 2],
    ['with a tall receipt', PAID, {}, 6.1, 3], ['with a tall receipt, printed from a phone', PAID, PHONE, 6.1, 3],
    ['a club with two instruments and long names', clubLoan(2), {}, 6.3, 2], ['a club with 40 instruments', clubLoan(40, 'Tan Mei Ling'), {}, 6.3, 7],
    ['a club with 40 instruments and long names', clubLoan(40), {}, 6.3, 12]]) {
    it(`is exactly ${sheets} A4 pages with letters big enough to read: ${name}`, async (t) => {
      const got = await lay(t, slip, options);
      if (!got) return;
      assert.equal(got.sheets, sheets);
      assert.deepEqual(got.size, [210, 297]);
      for (const [k, side] of got.seen.entries()) {
        assert.ok(side.height <= 297.1, `page ${k + 1} is ${side.height.toFixed(1)} mm tall`);
        assert.ok(side.smallest >= least, `the smallest letters on page ${k + 1} are ${side.smallest.toFixed(1)} pt`);
        assert.deepEqual(side.out, [], `sticks out of page ${k + 1}`);
      }
    });
  }

  it('prints only what was made ready last', async (t) => {
    const got = await lay(t, EMPTY);
    if (!got) return;
    const seen = await got.page.evaluate(async () => {
      const { layOut } = await import('/js/slip.js');
      const paper = (text) => [Object.assign(document.createElement('article'), { className: 'paper', textContent: text })];
      const now = () => [[...document.querySelectorAll('.paper-copy')].map((c) => c.textContent), document.body.classList.contains('is-paper')];
      const labels = layOut(paper('labels'), { flowing: true });
      const report = layOut(paper('report'), { flowing: true });
      const both = now();
      labels();
      const one = now();
      report();
      return { both, one, none: now() };
    });
    assert.deepEqual(seen, { both: [['report'], true], one: [['report'], true], none: [[], false] });
  });

  it('knows whether a print window opened, also in Firefox', async (t) => {
    const got = await lay(t, EMPTY);
    if (!got) return;
    const opened = (ms) => got.page.evaluate(async (open) => {
      const { askToPrint } = await import('/js/slip.js');
      window.print = () => { // Firefox sends both events at once, and comes back when its window is closed
        for (const e of ['beforeprint', 'afterprint']) window.dispatchEvent(new Event(e));
        for (const end = performance.now() + open; performance.now() < end;);
      };
      return askToPrint();
    }, ms);
    assert.equal(await opened(400), true);
    assert.equal(await opened(0), false, 'no window came');
  });

  it('says who borrows what, for how long, at what price, and leaves lines for what is missing', async (t) => {
    const full = await lay(t, FULL);
    if (!full) return;
    const words = (page, n) => page.locator('.paper-copy .paper').nth(n).evaluate((p) => p.textContent.replace(/\s+/g, ' '));
    const front = await words(full.page, 0);
    for (const part of ['Sam Tet Symphony Orchestra', 'Orkestra Simfoni SMJK Sam Tet, Ipoh', '怡保三德国民型中学交响乐团', '5, Jalan Gereja, 30300 Ipoh', OFFICE, 'STSO1042', LONG, '5 Cemerlang', '31 Dec 2027', 'RM20', 'BaritoneSaxophone-108', 'RM12,345.67', 'RM24,691.34', 'The request was changed after it was signed']) assert.ok(front.includes(part), part);
    assert.equal(await full.page.locator('.paper-copy .paper-signs svg').count(), 3, 'all three drawings');
    const back = await words(full.page, 1);
    for (const text of [...TERMS.ms, ...TERMS.en]) assert.ok(back.includes(text.split(': ').pop().replace(/\s+/g, ' ')), text.slice(0, 40));

    const empty = await lay(t, EMPTY);
    assert.ok(await empty.page.locator('.paper-copy .paper-signs .paper-line').count() >= 4, 'names and dates to write by hand');
    assert.equal(await empty.page.locator('.paper-copy .paper-signs svg').count(), 0);
  });

  it('says what another club has, on which conditions, and what came back', async (t) => {
    const got = await lay(t, clubLoan(9, 'Tan Mei Ling'));
    if (!got) return;
    const words = (n) => got.page.locator('.paper-copy .paper').nth(n).evaluate((p) => p.textContent.replace(/\s+/g, ' '));
    const front = await words(0);
    for (const part of ['Sam Tet Symphony Orchestra', 'Club Loan Slip', 'CLUB107', '21 Dec 2026', '8 Jan 2027, asalnya / first 30 Dec 2026', 'RM360,000', '(9 instrumen / instruments)', 'conditions on page 3', 'BaritoneSaxophone-102', 'page 1 of 3']) assert.ok(front.includes(part), part);
    assert.equal(front.includes('BaritoneSaxophone-103'), false);
    assert.match(await words(1), /continued.*BaritoneSaxophone-103.*Damaged.*BaritoneSaxophone-108.*Damaged/);
    const { terms } = clubLoan(1);
    const back = await words(2);
    for (const text of [...terms.ms.split('\n'), ...terms.en.split('\n')]) assert.ok(back.includes(text.split(': ').pop()), text.slice(0, 40));

    const blank = await lay(t, { ...clubLoan(1), person_signature: null, how: 'Typed', signature: null });
    assert.equal(await blank.page.locator('.paper-copy .paper-signs svg').count(), 0);
    assert.equal(await blank.page.locator('.paper-copy .paper-signs .paper-line').count(), 1, 'the club writes the date');
    assert.equal(await blank.page.locator('.paper-copy .paper-typed').textContent(), LONG);
  });

  it('has the DuitNow receipt on its last page, once a teacher has checked it', async (t) => {
    const paid = await lay(t, PAID);
    if (!paid) return;
    const words = (page, n) => page.locator('.paper-copy .paper').nth(n).evaluate((p) => p.textContent.replace(/\s+/g, ' '));
    assert.match(await words(paid.page, 0), /Diterima pada\s*Received on 24 Dec 2026 DuitNow, muka surat \/ page 3/);
    const last = await words(paid.page, 2);
    for (const part of ['Payment Receipt', 'STSO1042', LONG, 'RM20', '24 Dec 2026', 'W'.repeat(120), `${LONG}, 24 Dec 2026, 08:47`, 'sent on 23 Dec 2026, 19:26', 'page 3 of 3']) assert.ok(last.includes(part), part);
    const shape = await paid.page.locator('.paper-copy .paper-picture').evaluate((i) => ({ ratio: i.offsetHeight / i.offsetWidth, share: i.offsetHeight / i.closest('.paper').offsetHeight }));
    assert.ok(Math.abs(shape.ratio - 1200 / 540) < 0.03 && shape.share > 0.45, `not squeezed, and big enough to read: ${JSON.stringify(shape)}`);

    // One that still waits is only mentioned, and what is no picture is not shown
    const waits = await lay(t, { ...FULL, paid_date: null, receipt: { ...PAID.receipt, status: 'Submitted', checked_by: null, checked_at: null, image: null } });
    assert.equal(waits.sheets, 2);
    assert.match(await words(waits.page, 0), /resit sedang disemak \/ receipt being checked/);
    for (const image of ['javascript:window.hacked=1', 'data:image/svg+xml;base64,PHN2Zz4=', 'https://example.com/a.jpg', 'data:image/jpeg;base64,AA"onerror="x']) {
      const odd = await lay(t, { ...PAID, receipt: { ...PAID.receipt, image } });
      assert.equal(odd.sheets, 2, image);
      assert.equal(await odd.page.locator('.paper-copy img').count(), 0);
    }
    const broken = await lay(t, { ...PAID, receipt: { ...PAID.receipt, image: 'data:image/jpeg;base64,/9j/' } });
    assert.match(await words(broken.page, 2), /the picture cannot be shown/);
  });

  it('tells a student that the teacher signed, without the drawing', async (t) => {
    const got = await lay(t, { ...FULL, teacher_signature: null });
    if (!got) return;
    assert.equal(await got.page.locator('.paper-copy .paper-signs svg').count(), 2);
    assert.match(await got.page.locator('.paper-copy .paper-signs > *').nth(2).textContent(), /Signed\. STSO keeps the signature\..*23 Dec 2026, 10:05.*STSO teachers' app/s);
  });

  it('keeps text from the database as text', async (t) => {
    const got = await lay(t, { ...EMPTY, name: '<img src=x onerror="window.hacked=1">', class_name: '<b>5</b>' });
    if (!got) return;
    assert.equal(await got.page.locator('.paper-copy img').count(), 0);
    assert.equal(await got.page.evaluate(() => window.hacked), undefined);
    assert.ok((await got.page.textContent('.paper-copy')).includes('<img src=x'));
  });
});
