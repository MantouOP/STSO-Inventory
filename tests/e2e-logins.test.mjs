// Browser tests of the MOE emails that a teacher pastes into Student logins, on the practice page
// (tests/teachers/). The window is the one of Add a list (apex/stso-lists.js), the boxes are in
// apex/stso-teachers.js. tests/lists.test.mjs checks which student gets which email, and
// docs/REAL_LISTS.md says how it works. Made-up names and emails only.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve, REPO } from './support/serve.mjs';

const require = createRequire(import.meta.url);
let chromium = null;
let axePath = null;
try { ({ chromium } = require('playwright')); } catch { /* skipped below */ }
try { axePath = require.resolve('axe-core/axe.min.js'); } catch { /* scan skipped below */ }

/** A list as a school keeps it. Five emails on it can be used, and the rest is what goes wrong on such lists. */
const LIST = ['SENARAI ID DELIMA MURID ORKESTRA 2027', '', 'BIL\tNAMA MURID\tNO. KAD PENGENALAN\tKELAS\tID DELIMA\tKATA LALUAN DELIMA\tEMEL IBU BAPA', ...[
  ['CHONG MEI LING', '4 CEMERLANG', 'm-2000001@moe-dl.edu.my'], ['MUHAMMAD AIMAN', '4CEMERLANG', 'M-2000002'], ['YAP ZI HAO', '4 CEMERLANG', 'yapzihao@example.com'], ['GOH SHU FEN', '5 BESTARI', ''],
  ['KOH JUN WEI', '5 BESTARI', 'm-2000005'], ['ZULKIFLI HASSAN', '5 BESTARI', 'm-2000005'], ['ALICIA TAN', '5 DINAMIK', 'm-2000007'], ['BRYAN CHEW', '5 DINAMIK', 'm-2000008'], ['BRYAN CHEW', '5 DINAMIK', 'm-2000009'],
  ['CHLOE HO', '5 CEMERLANG', 'm-2000010'], ['ELAINE FOO', '5 DINAMIK', 'tanweiming'], ['GAVIN LOH', '5 DINAMIK', 'm-2000012'], ['ISAAC YEOH', '5 DINAMIK', 'm-2000013'], ['ISAAC YEOH', '5 DINAMIK', 'm-2000013'],
  ['JOANNE KOK', '5 DINAMIK', 'm-2000015'], ['SHAWN LEUNG', '5 DINAMIK', 'm-2000016'], ['AHMAD FARIS', '4 CEMERLANG', 'm-1000137'], ['DANIEL RAJ', '4 CEMERLANG', 'm-9999999'], ['LIM JIA HUI', '5 BESTARI', 'm-1001507']
].map(([name, cls, email], i) => [i + 1, name, '100101-08-1234', cls, email, 'Rahsia12', 'ibu@example.com'].join('\t')), '20\t\t\t\t\t\t'].join('\r\n');
const BOX = '.stso-lists textarea';
const BAR = '.stso-lists .stso-logins-bulk';
const PASTE = 'button:text-is("Paste emails from a list")';

describe("the teachers' screen Student logins, with emails from a list", () => {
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

  /** Student logins on a fresh page, with one class chosen or all of them. */
  async function open(t, cls = '', { width = 1280, height = 900, scheme = 'light', large = false, touch = false } = {}) {
    if (!browser) { if (process.env.CI) throw new Error(why); t.skip(why); return null; }
    const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce', hasTouch: touch, isMobile: touch });
    if (large) await ctx.addInitScript(() => { if (location.protocol !== 'about:') localStorage.setItem('stso-teachers-large', 'true'); });
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.problems = [];
    page.on('pageerror', (e) => page.problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') page.problems.push(m.text()); });
    t.after(() => ctx.close());
    await page.goto(url);
    await page.click('.stso-open-logins');
    await page.waitForSelector('.stso-login-card');
    if (cls) await choose(page, cls);
    return page;
  }
  const choose = (page, cls) => page.selectOption('.stso-logins-tools select', cls);
  const box = (page, name) => page.locator(`.stso-login-card:has(h3:text-is("${name}")) input`);
  /** Name: email of every box with something in it. */
  const boxes = (page) => page.locator('.stso-login-card:has(input)').evaluateAll((all) => Object.fromEntries(all.map((c) => [c.querySelector('h3').textContent, c.querySelector('input').value]).filter(([, email]) => email)));
  const jobs = (page) => page.evaluate(() => window.mockLog.length);
  const sum = (page, words) => page.waitForSelector(`${BAR} [role="status"]:text-is("${words}")`);
  const pick = (page, label, value) => page.selectOption(`.stso-lists-picks label:has(> span:first-child:text-is("${label}")) select`, value);
  const picked = (page) => page.locator('.stso-lists-picks select').evaluateAll((all) => all.map((s) => `${s.closest('label').firstChild.textContent}: ${s.selectedOptions[0].textContent}`));
  /** The lines of one group of the result, each cell. */
  const group = (page, words) => page.locator(`.stso-lists-group:has(> :is(h3, summary):text-is("${words}")) tbody tr`).evaluateAll((all) => all.map((tr) => [...tr.cells].map((td) => td.textContent)));
  /** Puts a list in the box and has it read. */
  async function look(page, text) {
    if (!await page.locator(BOX).count()) await page.click(PASTE);
    await page.fill(BOX, text);
    await page.click('text=Look at the list');
    await page.waitForSelector(BAR);
  }
  async function fill(page, words, said) {
    await page.click(`${BAR} button:text-is("${words}")`);
    await page.waitForSelector(`.stso-lists-done h3:text-is("${said}")`);
  }
  const leave = async (page) => {
    await page.click('text=Back to Student logins');
    await page.waitForSelector('dialog.stso-lists', { state: 'detached' });
  };

  it('takes a list that is pasted, shows what becomes of every line, and fills the boxes', async (t) => {
    const page = await open(t);
    if (!page) return;
    await box(page, 'Gavin Loh').fill('gavinloh');
    const before = await jobs(page);
    await page.click(PASTE);
    await page.waitForSelector(BOX);
    // Cut and paste with the keyboard: a paste goes on by itself
    await page.fill(BOX, LIST);
    await page.focus(BOX);
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+x');
    await page.keyboard.press('ControlOrMeta+v');
    await sum(page, '5 emails to fill in, 3 with a login already, 1 with nothing new, 10 lines left out. Nothing is filled in yet.');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Is this right?', 'a screen reader starts at the top of the new step');
    assert.deepEqual(await picked(page), ['Name: NAMA MURID', 'Class: KELAS', 'MOE email: ID DELIMA', 'Form, if separate: Not on my list']);
    await page.waitForSelector('text=Not used, and not sent anywhere: BIL, NO. KAD PENGENALAN, KATA LALUAN DELIMA, EMEL IBU BAPA.');
    const at = '@moe-dl.edu.my';
    assert.deepEqual(await group(page, '1 name is not in the app'), [['19', 'SHAWN LEUNG', '5 DINAMIK', `m-2000016${at}`]]);
    assert.deepEqual(await group(page, '1 student is in another class in the app'), [['13', 'CHLOE HO', 'In the app: 5 Dinamik.', '5 CEMERLANG', `m-2000010${at}`]]);
    assert.deepEqual((await group(page, '5 lines are not clear')).map((r) => [r[0], r[2]]), [['8', 'Line 9 has the same email.'], ['9', 'Line 8 has the same email.'],
      ['11', 'Line 12 has another email for this student.'], ['12', 'Line 11 has another email for this student.'], ['14', 'This is the email of Tan Wei Ming.']]);
    assert.deepEqual(await group(page, '2 lines cannot be used'), [['6', 'YAP ZI HAO', 'It does not end in @moe-dl.edu.my.', '4 CEMERLANG', 'yapzihao@example.com'], ['7', 'GOH SHU FEN', 'There is no email.', '5 BESTARI', '']]);
    assert.deepEqual((await group(page, '1 box keeps the email that somebody typed')).map((r) => r[2]), [`In the box: gavinloh${at}`]);
    assert.deepEqual((await group(page, '3 have a login already, 1 with another email')).map((r) => [r[1], r[2]]), [['DANIEL RAJ', `Signs in with m-1000411${at}`], ['AHMAD FARIS', ''], ['LIM JIA HUI', '']], 'first the one to look at');
    assert.deepEqual((await group(page, '1 line has nothing new')).map((r) => r[2]), ['This student is on line 16 too.']);
    assert.deepEqual(await page.locator('details.stso-lists-group').evaluateAll((all) => all.map((d) => d.open)), [false, false], 'what does not change is folded away');
    assert.deepEqual(await group(page, '5 emails to fill in'), [['4', 'CHONG MEI LING', '4 CEMERLANG', `m-2000001${at}`], ['5', 'MUHAMMAD AIMAN', '4CEMERLANG', `m-2000002${at}`], ['10', 'ALICIA TAN', '5 DINAMIK', `m-2000007${at}`],
      ['16', 'ISAAC YEOH', '5 DINAMIK', `m-2000013${at}`], ['18', 'JOANNE KOK', '5 DINAMIK', `m-2000015${at}`]]);
    assert.deepEqual(await boxes(page), { 'Gavin Loh': `gavinloh${at}` }, 'nothing is filled in before the button is pressed');

    await fill(page, 'Fill in 5 emails', '5 emails are in the boxes now.');
    await page.waitForSelector('text=The emails are in 4 Cemerlang (2), 5 Dinamik (3).');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), '5 emails are in the boxes now.');
    assert.equal((await group(page, '2 lines cannot be used')).length, 2, 'what stayed out is still there');
    await leave(page);
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Paste emails from a list', 'back where it started');
    assert.deepEqual(await boxes(page), { 'Chong Mei Ling': `m-2000001${at}`, 'Muhammad Aiman': `m-2000002${at}`, 'Alicia Tan': `m-2000007${at}`, 'Gavin Loh': `gavinloh${at}`, 'Isaac Yeoh': `m-2000013${at}`, 'Joanne Kok': `m-2000015${at}` });
    assert.equal(await jobs(page), before, 'nothing was sent');

    // From here on everything is as for emails that somebody typed
    await choose(page, '5 Dinamik');
    await page.click('button:text-is("Create logins for all filled rows (4)")');
    await page.waitForSelector('.stso-bulk-result h3:text-is("4 logins made for 5 Dinamik")');
    assert.deepEqual(await page.locator('.stso-bulk-slips li div span').allTextContents(), ['m-2000007', 'gavinloh', 'm-2000013', 'm-2000015'].map((name) => name + at));
    const log = await page.evaluate(() => JSON.stringify(window.mockLog));
    assert.doesNotMatch(log, /100101|Rahsia|example|m-2000001|m-2000016/, 'only the emails of these four were sent, and nothing else from the list');
    assert.deepEqual(page.problems, []);
  });

  it('keeps what somebody typed, and lets a better list correct the one before', async (t) => {
    const page = await open(t, '5 Dinamik');
    if (!page) return;
    // Two rows of the first list were mixed up, and one email is changed by hand afterwards
    await look(page, 'Name\tClass\tEmail\nAlicia Tan\t5 Dinamik\tm-2\nBryan Chew\t5 Dinamik\tm-1\nChloe Ho\t5 Dinamik\tm-3\nElaine Foo\t5 Dinamik\tm-4');
    await fill(page, 'Fill in 4 emails', '4 emails are in the boxes now.');
    await page.waitForSelector('text=Go back and look at the emails of 5 Dinamik. Then press Create logins for all filled rows.');
    await leave(page);
    await box(page, 'Chloe Ho').fill('chloe.ho');
    await box(page, 'Elaine Foo').fill('');
    await look(page, 'Name\tClass\tEmail\nAlicia Tan\t5 Dinamik\tm-1\nBryan Chew\t5 Dinamik\tm-2\nChloe Ho\t5 Dinamik\tm-3\nElaine Foo\t5 Dinamik\tm-4');
    await sum(page, '3 emails to fill in, 1 line left out. Nothing is filled in yet.');
    assert.deepEqual((await group(page, '1 box keeps the email that somebody typed')).map((r) => [r[1], r[2]]), [['Chloe Ho', 'In the box: chloe.ho@moe-dl.edu.my']]);
    await fill(page, 'Fill in 3 emails', '3 emails are in the boxes now.');
    // The same list once more, without leaving the window
    await page.click('text=Paste another list');
    assert.equal(await page.inputValue(BOX), '');
    await look(page, 'Name\tClass\tEmail\nAlicia Tan\t5 Dinamik\tm-1\nBryan Chew\t5 Dinamik\tm-2');
    await sum(page, 'No email to fill in, 2 with nothing new. Nothing is filled in yet.');
    assert.equal(await page.isDisabled(`${BAR} .is-hot`), true);
    await page.click('.stso-lists .stso-logins-back');
    assert.deepEqual(await boxes(page), { 'Alicia Tan': 'm-1@moe-dl.edu.my', 'Bryan Chew': 'm-2@moe-dl.edu.my', 'Chloe Ho': 'chloe.ho@moe-dl.edu.my', 'Elaine Foo': 'm-4@moe-dl.edu.my' });
    assert.deepEqual(page.problems, []);
  });

  it('takes a list of one class that does not say which', async (t) => {
    const page = await open(t);
    if (!page) return;
    const list = 'Nama\tEmel\nGoh Shu Fen\tm-1\nKoh Jun Wei\tm-2\nAlicia Tan\tm-3';
    await look(page, list);
    await sum(page, 'Choose the column with the classes.');
    assert.equal(await page.isDisabled(`${BAR} .is-hot`), true);
    await page.click('.stso-lists .stso-logins-back');
    // With a class chosen in Student logins, it is that one. It can be changed
    await choose(page, '5 Dinamik');
    await page.fill('.stso-logins input[type="search"]', 'alicia');
    await look(page, list);
    assert.equal((await picked(page))[1], 'Class: 5 Dinamik');
    await sum(page, '1 email to fill in, 2 lines left out. Nothing is filled in yet.');
    await pick(page, 'Class', '=5 Bestari');
    await sum(page, '2 emails to fill in, 1 line left out. Nothing is filled in yet.');
    assert.deepEqual(await group(page, '1 student is in another class in the app'), [['4', 'Alicia Tan', 'In the app: 5 Dinamik.', '5 Bestari', 'm-3@moe-dl.edu.my']]);
    await fill(page, 'Fill in 2 emails', '2 emails are in the boxes now.');
    await leave(page);
    // Student logins shows the class that got them, all of it, with the button for the logins
    assert.deepEqual(await page.locator('.stso-login-name').allTextContents(), ['Goh Shu Fen', 'Koh Jun Wei', 'Zulkifli Hassan']);
    assert.equal(await page.inputValue('.stso-logins-tools select'), '5 Bestari');
    await page.waitForSelector('button:text-is("Create logins for all filled rows (2)")');
    // Merged cells
    await look(page, 'Class\tName\tEmail\n5 Dinamik\tAlicia Tan\tm-3\n\tBryan Chew\tm-4\n\tChloe Ho\tm-5');
    await sum(page, '1 email to fill in, 2 lines left out. Nothing is filled in yet.');
    await page.click('text=An empty class is the same as in the line above');
    await sum(page, '3 emails to fill in. Nothing is filled in yet.');
    assert.deepEqual(page.problems, []);
  });

  it('takes the list of a whole school', async (t) => {
    const page = await open(t);
    if (!page) return;
    const others = Array.from({ length: 1500 }, (_, i) => `Murid ${'abcdefghij'[i % 10]}${'klmnopqrst'[Math.floor(i / 10) % 10]}${'uvwxyzabcdefghi'[Math.floor(i / 100)]}\t1 Amanah\tm-${3000000 + i}`);
    await page.click(PASTE);
    await page.locator(BOX).evaluate((b, text) => { b.value = text; }, ['Name\tClass\tEmail', ...others, 'Alicia Tan\t5 Dinamik\tm-1'].join('\n')); // fill() is slow with a text like this, a real paste is not
    await page.click('text=Look at the list');
    await sum(page, '1 email to fill in, 1500 lines left out. Nothing is filled in yet.');
    assert.equal((await group(page, '1500 names are not in the app')).length, 8, 'the first eight');
    await page.click('text=Show all 1500');
    assert.equal((await group(page, '1500 names are not in the app')).length, 1500);
    assert.deepEqual(page.problems, []);
  });

  it('goes one step back with Esc and with the Back button, and Student logins stays', async (t) => {
    const page = await open(t);
    if (!page) return;
    const list = 'Name\tClass\tEmail\nAlicia Tan\t5 Dinamik\tm-1';
    const gone = () => page.waitForSelector('dialog.stso-lists', { state: 'detached' });
    const here = () => page.evaluate(() => [location.hash, !!document.querySelector('dialog.stso-logins:not(.stso-lists)[open]'), document.documentElement.classList.contains('stso-modal-open')]);
    for (const goBack of [() => page.keyboard.press('Escape'), () => page.goBack()]) {
      await look(page, list);
      await goBack();
      await page.waitForSelector(BOX);
      assert.equal(await page.inputValue(BOX), list, 'the list is still in the box');
      await goBack();
      await gone();
      assert.deepEqual(await here(), ['#student-logins', true, true]);
      await look(page, list);
      await fill(page, 'Fill in 1 email', '1 email is in its box now.');
      await goBack();
      await gone();
      assert.deepEqual(await here(), ['#student-logins', true, true]);
      await box(page, 'Alicia Tan').fill('');
    }
    await page.goBack();
    await page.waitForFunction(() => location.hash === '' && !document.querySelector('dialog'));
    assert.deepEqual(page.problems, []);
  });

  it('has the button only where a box is empty, and says when the window cannot open', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.route(/stso-lists\.js/, (route) => route.abort());
    await page.click(PASTE);
    await page.waitForSelector('.stso-logins-status.is-error:text-is("Could not open the list. Check the connection and try again.")');
    assert.equal(await page.locator('dialog').count(), 1);
    await box(page, 'Alicia Tan').fill('alicia');
    await page.click('.stso-login-card:has-text("Alicia Tan") button:text-is("Create login")');
    await page.waitForSelector('.stso-slip-pass');
    // Everybody has a login
    await page.evaluate(async () => {
      const send = (more) => window.apex.server.process('TODO_ACTION', more);
      const { items } = await send({ x01: 'login_list' });
      await Promise.all(items.filter((s) => s.state === 'none').map((s) => send({ x01: 'login_create', x02: s.member_id, x03: `all.${s.member_id}@moe-dl.edu.my` })));
    });
    await page.click('text=Refresh list');
    await page.waitForSelector(PASTE, { state: 'hidden' });
  });

  /** Student logins and the window for a list, one step after another. see runs on each. */
  async function tour(page, see) {
    await see('Student logins');
    await choose(page, '5 Dinamik');
    await see('Student logins with a class');
    await box(page, 'Gavin Loh').fill('a.long.name.of.somebody.with.many.names.in.it');
    await page.click(PASTE);
    await page.click('text=Look at the list');
    await page.waitForSelector('.stso-lists .is-error');
    await see('the box for the list, with a message');
    await look(page, LIST);
    await page.click('.stso-lists-group summary');
    await see('what becomes of the emails');
    await page.click(`${BAR} .is-hot`);
    await page.waitForSelector('.stso-lists-done');
    await see('filled in');
    await leave(page);
    await see('Student logins with emails in the boxes');
  }
  for (const [width, large, scheme] of [[1280, false, 'light'], [390, false, 'dark'], [360, true, 'light']]) {
    it(`is easy to read and to press (${width}px, ${scheme}${large ? ', Bigger Text' : ''})`, async (t) => {
      const page = await open(t, '', { width, height: 800, large, scheme, touch: width < 640 });
      if (!page) return;
      await tour(page, async (where) => {
        const { small, tiny, wide, cut } = await page.evaluate(() => {
          const top = [...document.querySelectorAll('dialog[open]')].pop();
          const out = { small: [], tiny: [], cut: [], wide: top.scrollWidth > top.clientWidth };
          for (const el of top.querySelectorAll('*')) {
            if (!el.checkVisibility({ visibilityProperty: true })) continue;
            const name = `${el.className} ${el.textContent.trim().slice(0, 24)}`;
            const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
            if (text && parseFloat(getComputedStyle(el).fontSize) < 16) out.small.push(name);
            if (el.matches('button, summary, input:not([type="checkbox"]), select, textarea') && el.getBoundingClientRect().height < 43.9) out.tiny.push(name);
            if (el.matches('button, h3, th, label > span, .stso-lists-wide') && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.cut.push(name);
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
      const page = await open(t, '', { scheme });
      if (!page) return;
      await page.addScriptTag({ path: axePath });
      await tour(page, async (where) => {
        const found = await page.evaluate(async () => {
          await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
          const top = [...document.querySelectorAll('dialog[open]')].pop();
          const r = await window.axe.run(top, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
          return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`);
        });
        assert.deepEqual(found, [], where);
      });
    });
  }
});
