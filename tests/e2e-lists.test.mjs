// Browser tests of the teachers' screen Add a list (apex/stso-lists.js) on the practice page
// (tests/teachers/). mock-lists.js stands in for the database and follows its rules;
// tests/lists.test.mjs checks that it says the same as sql/28, and how a list is read.
// docs/REAL_LISTS.md says how it works. Made-up names and numbers only.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { serve, REPO } from './support/serve.mjs';

const require = createRequire(import.meta.url);
let chromium = null;
let axePath = null;
try { ({ chromium } = require('playwright')); } catch { /* skipped below */ }
try { axePath = require.resolve('axe-core/axe.min.js'); } catch { /* scan skipped below */ }

const NAMES = ['CHAN YI XUAN', 'FARAH ADLINA BINTI RAZAK', 'KUMARAN A/L MUTHU', 'OOI ZHI QIAN', 'WONG KAR MUN', 'NURUL IZZAH BINTI SAID', 'LEONG WEI JIE', 'TAN SOO HAN', 'YAP MEI YEE', 'AARON PEREIRA', 'CHEW JIN YANG', 'HANA SOFEA BINTI IDRIS', 'LOH ZI XIN', 'MOHAMAD DANIAL BIN AZMI'];
/** A list as a school keeps it: 14 new students, one who is there already, one of the same name in another class, two that cannot be read. */
const STUDENTS = ['SENARAI AHLI ORKESTRA SIMFONI 2027', '', 'BIL\tNAMA MURID\tNO. KAD PENGENALAN\tKELAS\tALAT MUZIK\tNO. TELEFON IBU BAPA',
  '1\tLIM JIA HUI\t100101-08-1234\t5 BESTARI\tVIOLIN\t012-3456789',
  ...NAMES.map((name, i) => `${i + 2}\t${name}\t110101-08-1234\t${(i % 5) + 1} ${['AMANAH', 'BESTARI', 'CEMERLANG'][i % 3]}\t${['1ST VIOLIN', '2ND VIOLIN', 'CELLO', 'FLUT', 'SAX ALTO'][i % 5]}\t012-3456789`),
  '16\tDANIEL RAJ\t100101-08-1234\t5 CEMERLANG\tVIOLIN\t', '17\tGOH KAI LE\t100101-08-1234\t\tTRUMPET\t', '18\tSIVA A/L RAMAN\t100101-08-1234\t2 AMANAH\tUKULELE\t', '19\t\t\t\t\t', '20\t\t\t\t\t'].join('\r\n');
const INSTRUMENTS = ['Kod\tInstrumen\tJenama\tModel\tNo. Siri\tKeadaan\tCatatan', 'VN-101\tViolin\tYamaha\tV5\tYV5-101\tBaik\t', 'VN-102\tViolin\tSuzuki\t220\tSZ-9\tRosak\tBridge cracked',
  'Violin-1\tViolin\tYamaha\t\tYV5-1\tBaik\t', 'PC-1\tPerkusi\tAdams\tTimpani 32"\t\tBaik\t', 'DB-9\tDouble Bass\tGewa\t\t\tBaik\t'].join('\n');
const BOX = '.stso-lists textarea';
const BAR = '.stso-lists .stso-logins-bulk';

describe("the teachers' screen Add a list", () => {
  let server;
  let url;
  let browser = null;
  let why = chromium ? null : 'Playwright is not installed';
  before(async () => {
    server = await serve(0, '127.0.0.1', REPO);
    url = `http://127.0.0.1:${server.address().port}/tests/teachers/`;
    if (!chromium) return;
    try { browser = await chromium.launch(); } catch (err) { why = `Chromium did not start: ${err.message.split('\n')[0]}`; }
  });
  after(async () => {
    if (browser) await browser.close();
    if (server) server.close();
  });

  async function open(t, at = '#add-list', { width = 1280, height = 900, scheme = 'light', large = false, touch = false } = {}) {
    if (!browser) { if (process.env.CI) throw new Error(why); t.skip(why); return null; }
    const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce', hasTouch: touch, isMobile: touch });
    await ctx.addInitScript((big) => {
      window.mockYes = true;
      if (big && location.protocol !== 'about:') localStorage.setItem('stso-teachers-large', 'true');
    }, large);
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.problems = [];
    page.on('pageerror', (e) => page.problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') page.problems.push(m.text()); });
    t.after(() => ctx.close());
    await page.goto(url + at);
    if (at === '#add-list') await page.waitForSelector(BOX);
    return page;
  }
  const asked = (page, job) => page.evaluate((j) => window.mockLog.filter((l) => l.x01 === j), job);
  const says = (page, words) => page.waitForSelector(`.stso-logins-status:has-text("${words}")`);
  const sum = (page, words) => page.waitForSelector(`${BAR} [role="status"]:text-is("${words}")`);
  const pick = (page, label, value) => page.selectOption(`.stso-lists-picks label:has(> span:first-child:text-is("${label}")) select`, value);
  const picked = (page) => page.locator('.stso-lists-picks select').evaluateAll((all) => all.map((s) => `${s.closest('label').firstChild.textContent}: ${s.selectedOptions[0].textContent}`));
  /** Puts a list in the box and has it read. */
  async function look(page, text, kind) {
    if (kind) await page.click(`.stso-lists-paste .stso-choice label:has-text("${kind}")`);
    await page.fill(BOX, text);
    await page.click('text=Look at the list');
    await page.waitForSelector(`${BAR}`);
    await page.waitForFunction((bar) => !document.querySelector(`${bar} [role="status"]`).textContent.startsWith('Looking'), BAR);
  }
  /** The lines of one group of the result, each cell. */
  const group = (page, words) => page.locator(`.stso-lists-group:has(> :is(h3, summary):text-is("${words}")) tbody tr`).evaluateAll((all) => all.map((tr) => [...tr.cells].map((td) => td.textContent)));

  it('takes a list that is pasted, shows what becomes of every line, and adds it once', async (t) => {
    const page = await open(t, '');
    if (!page) return;
    await page.click('.stso-menu summary:has-text("All Records")');
    await page.click('.stso-page-link:has-text("Add a list")');
    await page.waitForSelector(BOX);
    assert.equal(await page.evaluate(() => location.hash), '#add-list');
    await page.waitForSelector('text=In the app now: 30 students.');
    // Cut and paste with the keyboard: a paste goes on by itself
    await page.fill(BOX, STUDENTS);
    await page.focus(BOX);
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+x');
    assert.equal(await page.inputValue(BOX), '');
    await page.keyboard.press('ControlOrMeta+v');
    await sum(page, '14 new, 1 in the app already, 3 lines left out. Nothing is saved yet.');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Is this right?', 'a screen reader starts at the top of the new step');
    assert.deepEqual(await picked(page), ['Name: NAMA MURID', 'Class: KELAS', 'Section: ALAT MUZIK', 'Form, if separate: Not on my list',
      '\u201c1ST VIOLIN\u201d, 3 lines: Violin', '\u201c2ND VIOLIN\u201d, 3 lines: Violin', '\u201cFLUT\u201d, 3 lines: Flute', '\u201cSAX ALTO\u201d, 2 lines: Alto Saxophone', '\u201cUKULELE\u201d, 1 line: Leave these lines out']);
    await page.waitForSelector('text=Not used, and not sent anywhere: BIL, NO. KAD PENGENALAN, NO. TELEFON IBU BAPA.');
    assert.deepEqual(await group(page, '2 lines cannot be read'), [['20', 'GOH KAI LE', 'There is no class.', '', 'Trumpet'], ['21', 'SIVA A/L RAMAN', 'There is no section UKULELE.', '2 AMANAH', 'UKULELE']]);
    assert.deepEqual(await group(page, 'Is this somebody new?'), [['19', 'DANIEL RAJ', 'Somebody with this name is in 4 Cemerlang already.', '5 CEMERLANG', 'Violin']]);
    assert.equal((await group(page, '1 is in the app already')).length, 1);
    assert.equal(await page.locator('.stso-lists-group details, details.stso-lists-group').evaluate((d) => d.open), false, 'what does not change is folded away');
    assert.deepEqual((await group(page, '14 new students')).map((r) => r[0]), ['5', '6', '7', '8', '9', '10', '11', '12'], 'the lines of the list, the first eight');
    await page.click('text=Show all 14');
    assert.deepEqual((await group(page, '14 new students')).at(-1), ['18', 'MOHAMAD DANIAL BIN AZMI', '4 BESTARI', 'Flute']);
    assert.equal((await asked(page, 'list_save')).length, 0, 'nothing is saved before the button is pressed');

    await page.evaluate(() => { document.querySelector('.todo').dataset.old = 'yes'; });
    await page.click(`${BAR} button:text-is("Add 14 students")`);
    await page.waitForSelector('.stso-lists-done h3:text-is("14 students added.")');
    assert.equal((await group(page, '2 lines cannot be read')).length, 2, 'what stayed out is still there');
    const sent = [...await asked(page, 'list_check'), ...await asked(page, 'list_save')];
    assert.deepEqual(sent.map((s) => [s.x01, s.x02, s.x06, s.x04]), [['list_check', 'students', '18', undefined], ['list_save', 'students', '18', '14']]);
    assert.deepEqual(JSON.parse(`[${sent[1].x03}]`)[1], ['CHAN YI XUAN', '1 AMANAH', 'Violin']);
    assert.equal(sent[0].x03, sent[1].x03, 'what is saved is what was shown');
    assert.doesNotMatch(JSON.stringify(sent), /1234|012-|PENGENALAN|TELEFON/, 'no IC number and no phone number leaves the computer');

    // The same list again
    await page.click('.stso-lists-done >> text=Paste another list');
    await page.waitForSelector('text=In the app now: 44 students.');
    await look(page, STUDENTS);
    await sum(page, 'Nothing new, 15 in the app already, 3 lines left out. Nothing is saved yet.');
    assert.equal(await page.isDisabled(`${BAR} .is-hot`), true);

    // Home has the new numbers, Student logins the new names, Activity the line
    await page.click('.stso-lists .stso-logins-back');
    await page.waitForFunction(() => location.hash === '' && !document.querySelector('dialog.stso-lists') && !document.querySelector('.todo').dataset.old);
    await page.click('.stso-open-logins');
    await page.fill('.stso-logins input[type="search"]', 'kumaran');
    await page.waitForSelector('.stso-login-card:has-text("KUMARAN A/L MUTHU"):has-text("3 CEMERLANG")');
    await page.keyboard.press('Escape');
    await page.evaluate(() => { location.hash = '#activity'; });
    await page.waitForSelector('.stso-log-row:has-text("added 14 students from a list")');
    assert.deepEqual(page.problems, []);
  });

  it('adds instruments with the price of the borrowing form', async (t) => {
    const page = await open(t);
    if (!page) return;
    await look(page, INSTRUMENTS, 'Instruments');
    await sum(page, '3 new, 1 in the app already, 1 line left out. Nothing is saved yet.');
    assert.deepEqual(await picked(page), ['Code: Kod', 'Section: Instrumen', 'Price: From the borrowing form', 'Brand: Jenama', 'Serial number: No. Siri', 'Condition: Keadaan', 'Remark: Catatan', 'Model, if separate: Model', '\u201cPerkusi\u201d, 1 line: Percussion']);
    assert.deepEqual(await group(page, '1 line cannot be read'), [['5', 'PC-1', 'There is no price.', 'Percussion', 'Adams Timpani 32"', '', '', 'Good', '']]);
    assert.deepEqual(await group(page, '3 new instruments'), [['2', 'VN-101', 'Violin', 'Yamaha V5', 'YV5-101', '700.00', 'Good', ''], ['3', 'VN-102', 'Violin', 'Suzuki 220', 'SZ-9', '700.00', 'Damaged', 'Bridge cracked'], ['6', 'DB-9', 'Double Bass', 'Gewa', '', '10,000.00', 'Good', '']]);
    assert.match((await group(page, '1 is in the app already'))[0][2], /^Is here as /, 'the app says how it has it');
    await page.click(`${BAR} button:text-is("Add 3 instruments")`);
    await page.waitForSelector('.stso-lists-done h3:text-is("3 instruments added.")');
    const [saved] = await asked(page, 'list_save');
    assert.deepEqual([saved.x02, saved.x04, saved.x06, JSON.parse(`[${saved.x03}]`)[4]], ['instruments', '3', '5', ['DB-9', 'Double Bass', 'Gewa', '', '10000', 'Good', '']]);
    // They can be scanned at once
    await page.click('text=Back to Home');
    await page.waitForFunction(() => location.hash === '');
    const found = await page.evaluate(() => window.apex.server.process('TODO_ACTION', { x01: 'store_find', x03: 'vn-101' }));
    assert.equal(found.ok, true, found.message);
    assert.deepEqual(page.problems, []);
  });

  it('does not take another column for the prices when theirs is empty', async (t) => {
    const page = await open(t);
    if (!page) return;
    await look(page, 'Code\tSection\tPrice (RM)\tLast year (RM)\nVN-301\tViolin\t\t650\nCL-301\tCello\t\t3100', 'Instruments');
    await sum(page, '2 new. Nothing is saved yet.');
    assert.equal((await picked(page))[2], 'Price: From the borrowing form');
    assert.deepEqual((await group(page, '2 new instruments')).map((r) => r[5]), ['700.00', '3,500.00']);
    await pick(page, 'Price', { label: 'Price (RM)' });
    await sum(page, 'Nothing new, 2 lines left out. Nothing is saved yet.');
    assert.deepEqual((await group(page, '2 lines cannot be read')).map((r) => r[2]), ['There is no price.', 'There is no price.']);
    await pick(page, 'Price', { label: 'Last year (RM)' });
    await sum(page, '2 new. Nothing is saved yet.');
    assert.deepEqual((await group(page, '2 new instruments')).map((r) => r[5]), ['650.00', '3,100.00']);
    assert.deepEqual(page.problems, []);
  });

  it('reads a stock check out of Word, and says what stands outside its tables', async (t) => {
    const page = await open(t);
    if (!page) return;
    await look(page, '(String Stock Check)\nViolin\nInstrument No.\tCondition (Stock Check)\nV301\tGood\nV302\tNo string\nBroken soundpost\n*4 violins no label\nWoodwind\nSaxophone\n'
      + 'Instrument No.\tCondition (Stock Check)\nA.Sax 301\tNeed repair', 'Instruments');
    await sum(page, '1 new, 2 lines left out. Nothing is saved yet.');
    assert.deepEqual((await picked(page)).filter((one) => !one.endsWith('Not on my list')),
      ['Code: Instrument No.', 'Section: In the lines between the names', 'Price: From the borrowing form', 'Condition: Condition (Stock Check)', '\u201cSaxophone\u201d, 1 line: Leave these lines out']);
    await page.waitForSelector('text=Outside the table, and not used either: \u201c*4 violins no label\u201d (line 7).');
    assert.deepEqual((await group(page, '2 lines cannot be read')).map((r) => r.slice(0, 4)), [
      ['5', 'V302', 'The condition is not Good, Fair, Damaged or Written Off.', 'Violin'], ['11', 'A.Sax 301', 'There is no section Saxophone.', 'Saxophone']]);
    await pick(page, '\u201cSaxophone\u201d, 1 line', 'Alto Saxophone');
    await sum(page, '2 new, 1 line left out. Nothing is saved yet.');
    assert.deepEqual((await group(page, '2 new instruments')).map((r) => [r[1], r[2], r[5], r[6]]), [['V301', 'Violin', '700.00', 'Good'], ['A.Sax 301', 'Alto Saxophone', '4,000.00', 'Damaged']]);
    assert.deepEqual(page.problems, []);
  });

  it('asks again when a column or a word for a section is changed', async (t) => {
    const page = await open(t);
    if (!page) return;
    await look(page, 'Murid\tA\tB\nLim Siew Ling\t5 Bestari\tBand 1\nOng Zi Kang\t4 Amanah\tBand 1\nTan Yu Xin\t3 Amanah\tviola');
    await sum(page, 'Choose the column with the sections.');
    assert.equal(await page.isDisabled(`${BAR} .is-hot`), true);
    assert.equal(await page.locator('.stso-lists-picks .is-missing').count(), 1);
    await pick(page, 'Section', { label: 'B' });
    await sum(page, '1 new, 2 lines left out. Nothing is saved yet.');
    await pick(page, '\u201cBand 1\u201d, 2 lines', 'Trumpet');
    await sum(page, '3 new. Nothing is saved yet.');
    assert.deepEqual((await group(page, '3 new students')).map((r) => r[3]), ['Trumpet', 'Trumpet', 'Viola']);
    await pick(page, 'Section', '=Cello');
    await page.waitForFunction(() => [...document.querySelectorAll('.stso-lists-group tbody td:last-child')].every((td) => td.textContent === 'Cello'));
    assert.equal(await page.locator('h3:has-text("Which section is meant?")').isVisible(), false);
    await pick(page, 'Name', '');
    await sum(page, 'Choose the column with the names.');
    assert.equal(await page.locator('.stso-lists-group').count(), 0, 'no old result stays on the screen');
    assert.deepEqual(page.problems, []);
  });

  it('fills merged cells when somebody ticks the box', async (t) => {
    const page = await open(t);
    if (!page) return;
    await look(page, 'Section\tName\tClass\nViolin\tLim Siew Ling\t5 Bestari\n\tOng Zi Kang\t4 Amanah\nCello\tTan Yu Xin\t3 Amanah\n\tYeoh Jun Kit\t3 Amanah');
    await sum(page, '2 new, 2 lines left out. Nothing is saved yet.');
    await page.click('.stso-lists .stso-tick');
    await sum(page, '4 new. Nothing is saved yet.');
    assert.deepEqual((await group(page, '4 new students')).map((r) => r[3]), ['Violin', 'Violin', 'Cello', 'Cello']);
  });

  it('says what is wrong with a paste that is no list', async (t) => {
    const page = await open(t);
    if (!page) return;
    const wrong = (words) => page.waitForSelector(`.stso-lists .is-error:has-text("${words}")`);
    await page.click('text=Look at the list');
    await wrong('Paste your list here first.');
    await page.fill(BOX, 'Lim Siew Ling\nOng Zi Kang');
    await page.click('text=Look at the list');
    await wrong('There is only one column in it.');
    assert.equal(await page.getAttribute(BOX, 'aria-invalid'), 'true');
    assert.equal((await asked(page, 'list_check')).length, 0);
    await look(page, `Name\tClass\tSection\n${Array.from({ length: 501 }, (_, i) => `Murid ${'abcdefghij'[i % 10]}${'klmnopqrst'[Math.floor(i / 10) % 10]}${'uvwxyz'[Math.floor(i / 100)]}\t1 Amanah\tViolin`).join('\n')}`);
    await sum(page, 'These are 501 lines. That is too much at once: paste at most 500, and the rest afterwards.');
    await page.keyboard.press('Escape');
    await look(page, 'Name\tClass\tSection\n\t\t');
    await sum(page, 'There is no line with a student in it.');
    assert.equal((await asked(page, 'list_check')).length, 0);
    assert.deepEqual(page.problems, []);
  });

  it('goes one step back with Esc and with the Back button, and keeps the list', async (t) => {
    const page = await open(t, '');
    if (!page) return;
    await page.waitForSelector('.stso-open-logins');
    await page.evaluate(() => { location.hash = '#add-list'; });
    await page.waitForSelector(BOX);
    const list = 'Name\tClass\tSection\nLim Siew Ling\t5 Bestari\tViolin';
    for (const goBack of [() => page.keyboard.press('Escape'), () => page.goBack(), () => page.click(`${BAR} >> text=Paste another list`)]) {
      await look(page, list);
      await goBack();
      await page.waitForSelector(BOX);
      assert.equal(await page.inputValue(BOX), list);
      assert.equal(await page.evaluate(() => location.hash), '#add-list');
      assert.deepEqual(await page.evaluate((box) => { const b = document.querySelector(box); return [document.activeElement === b, b.selectionStart, b.selectionEnd === b.value.length]; }, BOX), [true, 0, true], 'the next paste takes its place');
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => location.hash === '' && !document.querySelector('dialog.stso-lists'));
    assert.deepEqual(page.problems, []);
  });

  it('loses nothing and adds nothing twice when the connection breaks', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.evaluate(() => { window.mockNext = 'network'; });
    await page.fill(BOX, 'Name\tClass\tSection\nLim Siew Ling\t5 Bestari\tViolin\nOng Zi Kang\t4 Amanah\tViola');
    await page.click('text=Look at the list');
    await sum(page, 'Nothing is saved.');
    await page.click('.stso-lists button:text-is("Try again")');
    await sum(page, '2 new. Nothing is saved yet.');
    // The answer to the saving never comes: not saved
    await page.evaluate(() => { window.mockNext = 'network'; });
    await page.click(`${BAR} .is-hot`);
    await page.waitForSelector('.stso-logins-status.is-error');
    await sum(page, '2 new. Nothing is saved yet.');
    // Saved, but the answer gets lost: the screen looks again, and sees it
    await page.evaluate(() => {
      window.mockNext = (d) => {
        if (d.x01 !== 'list_save') return null;
        window.mockNext = null;
        window.apex.server.process('TODO_ACTION', d);
        return 'network';
      };
    });
    await page.click(`${BAR} .is-hot`);
    await sum(page, 'Nothing new, 2 in the app already. Nothing is saved yet.');
    assert.equal(await page.isDisabled(`${BAR} .is-hot`), true);
    // Somebody else was quicker
    await page.keyboard.press('Escape');
    await look(page, 'Name\tClass\tSection\nTan Yu Xin\t3 Amanah\tCello\nYeoh Jun Kit\t3 Amanah\tCello');
    await page.evaluate(() => window.apex.server.process('TODO_ACTION', { x01: 'list_save', x02: 'students', x03: '["Tan Yu Xin","3 Amanah","Cello"]', x04: '1', x06: '1' }));
    await page.click(`${BAR} button:text-is("Add 2 students")`);
    await says(page, 'Something changed in the meantime, so nothing was added. Look at the list again.');
    await sum(page, '1 new, 1 in the app already. Nothing is saved yet.');
    await page.click(`${BAR} button:text-is("Add 1 student")`);
    await page.waitForSelector('.stso-lists-done h3:text-is("1 student added.")');
    await page.click('text=Back to Home');
    await page.waitForFunction(() => location.hash === '');
    await page.evaluate(() => { location.hash = '#activity'; });
    await page.waitForSelector('.stso-log-row:has-text("added 1 student from a list")');
    assert.deepEqual(page.problems, []);
  });

  it('gives an empty list for Excel, with the words the app knows', async (t) => {
    const page = await open(t);
    if (!page) return;
    for (const [kind, heads, second] of [['Students', ['Name', 'Class', 'Section'], ['Section', 'Alto Saxophone']], ['Instruments', ['Code', 'Section', 'Brand', 'Serial number', 'Price (RM)', 'Condition', 'Remark'], ['Section', 'Condition', 'Written Off']]]) {
      await page.click(`.stso-lists-paste .stso-choice label:has-text("${kind}")`);
      // The button says so for 4 seconds only. On a busy computer, reading the file can take longer
      const [file] = await Promise.all([page.waitForEvent('download'), page.waitForSelector('.stso-lists-acts button:text-is("Saved in your downloads")'), page.click('.stso-lists-acts button:nth-child(2)')]);
      assert.equal(file.suggestedFilename(), `STSO-${kind.toLowerCase()}.xlsx`);
      const text = readFileSync(await file.path()).toString('utf8'); // our files are not compressed
      for (const word of [...heads, ...second]) assert.ok(text.includes(`>${word}<`), `${kind}: ${word}`);
    }
    assert.deepEqual(page.problems, []);
  });

  it('says what is missing when the script did not run yet', async (t) => {
    const page = await open(t, '');
    if (!page) return;
    await page.waitForSelector('.stso-open-logins');
    await page.evaluate(() => { window.mockNext = (d) => (d.x01.startsWith('list_') ? { ok: false, message: 'Unknown job.' } : null); location.hash = '#add-list'; });
    await says(page, 'Adding a list needs one more step on the database (28_real_lists.sql)');
    assert.equal(await page.locator(BOX).count(), 0);
  });

  /** The screen in its different states, one after another. see runs on each. */
  async function tour(page, see) {
    await page.click('text=Look at the list');
    await page.waitForSelector('.stso-lists .is-error');
    await see('the first step with a message');
    await look(page, STUDENTS);
    await page.click('.stso-lists-group summary');
    await see('what becomes of a list of students');
    await page.click(`${BAR} .is-hot`);
    await page.waitForSelector('.stso-lists-done');
    await see('added');
    await page.click('.stso-lists-done >> text=Paste another list');
    await look(page, INSTRUMENTS, 'Instruments');
    await pick(page, 'Code', '');
    await sum(page, 'Choose the column with the codes.');
    await see('a column is missing');
    await pick(page, 'Code', { label: 'Kod' });
    await sum(page, '3 new, 1 in the app already, 1 line left out. Nothing is saved yet.');
    await see('what becomes of a list of instruments');
  }
  for (const [width, large, scheme] of [[1280, false, 'light'], [390, false, 'dark'], [360, true, 'light']]) {
    it(`is easy to read and to press (${width}px, ${scheme}${large ? ', Bigger Text' : ''})`, async (t) => {
      const page = await open(t, '#add-list', { width, height: 800, large, scheme, touch: width < 640 });
      if (!page) return;
      await tour(page, async (where) => {
        const { small, tiny, wide, cut } = await page.evaluate(() => {
          const top = document.querySelector('dialog.stso-lists');
          const out = { small: [], tiny: [], cut: [], wide: top.scrollWidth > top.clientWidth };
          for (const el of top.querySelectorAll('*')) {
            if (!el.checkVisibility({ visibilityProperty: true })) continue;
            const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
            if (text && parseFloat(getComputedStyle(el).fontSize) < 16) out.small.push(`${el.className} ${el.textContent.trim().slice(0, 24)}`);
            if (el.matches('button, summary, input:not([type="radio"], [type="checkbox"]), select, textarea, .stso-tick') && el.getBoundingClientRect().height < 43.9) out.tiny.push(`${el.className} ${el.textContent.trim().slice(0, 24)}`);
            if (el.matches('button, h3, th, label > span') && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.cut.push(`${el.className} ${el.textContent.trim().slice(0, 24)}`);
          }
          return out;
        });
        assert.deepEqual(small, [], `text under 16px: ${where}`);
        assert.deepEqual(tiny, [], `controls under 44px tall: ${where}`);
        assert.deepEqual(cut, [], `words that are cut off: ${where}`);
        assert.equal(wide, false, `nothing sticks out sideways: ${where}`);
      });
      assert.deepEqual(page.problems, []);
    });
  }

  for (const scheme of ['light', 'dark']) {
    it(`passes an axe WCAG 2.2 AA scan (${scheme})`, async (t) => {
      if (!axePath) { if (process.env.CI) throw new Error('axe-core is not installed'); t.skip('axe-core is not installed'); return; }
      const page = await open(t, '#add-list', { scheme });
      if (!page) return;
      await page.addScriptTag({ path: axePath });
      await tour(page, async (where) => {
        const found = await page.evaluate(async () => {
          await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
          const r = await window.axe.run('dialog.stso-lists', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
          return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`);
        });
        assert.deepEqual(found, [], where);
      });
    });
  }
});
