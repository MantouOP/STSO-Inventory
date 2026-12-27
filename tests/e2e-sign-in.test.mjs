// Browser tests of the teachers' second sign-in step (apex/stso-guard.js): the window
// that asks for a code, Teachers' sign-in and Activity, on the practice page
// (tests/teachers/). tests/teachers/mock-guard.js stands in for the database and follows
// its rules; sql/23 and tests/oracle/guard_tests.sql test those on a real Oracle.
// docs/TEACHER_SIGN_IN.md says how it works. Made-up names only.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { serve, REPO } from './support/serve.mjs';
import { totp, stepNow, PRACTICE } from './teachers/mock-guard.js';
import { phoneAddress, deviceName, sentence } from '../apex/stso-guard.js';
import { qrMatrix } from '../web/js/qr.js';

const require = createRequire(import.meta.url);
let chromium = null;
let axePath = null;
try { ({ chromium } = require('playwright')); } catch { /* skipped below */ }
try { axePath = require.resolve('axe-core/axe.min.js'); } catch { /* scan skipped below */ }

describe('the numbers of a phone app, and the words of the log', () => {
  it('gives the numbers of RFC 6238, appendix B', () => {
    const key = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // 12345678901234567890
    for (const [at, six] of [[59, '287082'], [1111111109, '081804'], [1111111111, '050471'], [1234567890, '005924'], [2000000000, '279037'], [20000000000, '353130']]) {
      assert.equal(totp(key, Math.floor(at / 30)), six, `at ${at}`);
    }
  });

  it('draws the square with the same file as the labels', () => {
    const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
    assert.equal(read('apex/stso-qr.js'), read('web/js/qr.js'), 'copy web/js/qr.js to apex/stso-qr.js after every change');
    assert.doesNotMatch(read('apex/stso-qr.js'), /^\s*import\b/m, 'APEX has only this one file, so it can import nothing');
  });

  it('the square carries the key and the name, and fits on a label printer\'s kind of square', () => {
    const to = phoneAddress('Siti Nurhaliza binti Abdullah Rahman', PRACTICE.key);
    assert.equal(to, `otpauth://totp/STSO:Siti%20Nurhaliza%20binti%20Abdullah%20Rahman?secret=${PRACTICE.key}&issuer=STSO`);
    assert.ok(qrMatrix(to, 'M').length <= 57, 'version 10 at most');
  });

  it('names a computer by its browser and its system', () => {
    const ua = (rest) => `Mozilla/5.0 ${rest}`;
    for (const [agent, name] of [
      ['(Windows NT 10.0; Win64; x64; rv:162.0) Gecko/20100101 Firefox/162.0', 'Firefox on Windows'],
      ['(Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0', 'Edge on Windows'],
      ['(Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36', 'Chrome on Android'],
      ['(iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', 'Safari on iPhone'],
      ['(Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', 'Safari on Mac'],
    ]) assert.equal(deviceName(ua(agent)), name);
  });

  it('says every line of the log in words', () => {
    const say = (what, more) => sentence({ what, ...more });
    assert.equal(say('handover', { codes: 'Flute-2', person: 'Lee Wen Xin' }), 'handed over Flute-2 to Lee Wen Xin');
    assert.equal(say('row_change', { detail: 'member 9: class_name, phone_no', person: 'Lee Wen Xin' }), 'changed the record of Lee Wen Xin: class, phone number');
    assert.equal(say('row_change', { detail: 'instrument Violin-7: price_rm' }), 'changed instrument Violin-7: price');
    assert.equal(say('row_remove', { detail: 'section 99' }), 'deleted section 99');
    assert.equal(say('uncollected', { codes: 'Cello-2,Violin-7', loan_id: 7, person: 'Lee Wen Xin' }), 'freed Cello-2 and Violin-7, not collected, from request 7 of Lee Wen Xin');
    assert.equal(say('withdraw', { codes: 'Violin-7', loan_id: 7, person: 'Lee Wen Xin' }), 'Lee Wen Xin withdrew request 7 for Violin-7');
    // Every job of the app and every word that the database writes down has its sentence.
    const sql = readFileSync(new URL('../sql/22_teacher_sign_in.sql', import.meta.url), 'utf8') + readFileSync(new URL('../sql/13_student_login.sql', import.meta.url), 'utf8');
    const words = new Set([...sql.matchAll(/(?:stso_log|stso_todo)\.note\((?:p_what *=> *)?'([a-z_]+)'/g)].map((m) => m[1]));
    assert.ok(words.has('withdraw'));
    const jobs = ['approve', 'reject', 'handover', 'uncollected', 'paid', 'return', 'sign_approve', 'proof_verify', 'proof_reject', 'login_create', 'login_reset', 'login_email', 'login_unlock', 'login_off',
      'store_damage', 'store_fixed', 'store_check_start', 'store_check_finish', 'store_check_cancel', 'club_lend', 'club_back', 'club_until', 'club_sections', 'asset_note', 'mail_on', 'mail_off', 'mail_save', 'mail_test', 'mail_again', 'list_save', 'samples_out'];
    assert.ok(words.size > 8, 'the words of the database were found');
    for (const what of [...words, ...jobs]) assert.notEqual(say(what, { loan_id: 7, codes: 'Violin-1', person: 'Lee Wen Xin', detail: 'x' }), what.replaceAll('_', ' '), what);
  });
});

describe('the second sign-in step', () => {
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

  async function open(t, at, { width = 1280, height = 900, scheme = 'light', large = false, touch = false } = {}) {
    if (!browser) { if (process.env.CI) throw new Error(why); t.skip(why); return null; }
    const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce', hasTouch: touch, isMobile: touch });
    await ctx.addInitScript((big) => {
      window.mockYes = true;
      window.print = () => {
        window.printed = (window.printed || []).concat([...document.querySelectorAll('.stso-slip-sheet > *')].map((p) => p.innerText || p.textContent));
        setTimeout(() => window.dispatchEvent(new Event('afterprint')), 100);
      };
      if (big && location.protocol !== 'about:') localStorage.setItem('stso-teachers-large', 'true');
    }, large);
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.problems = [];
    page.on('pageerror', (e) => page.problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') page.problems.push(m.text()); });
    t.after(() => ctx.close());
    await page.goto(url + at);
    return page;
  }
  const title = (page, words) => page.waitForSelector(`.stso-step[open] h2:text-is("${words}")`);
  const type = async (page, code, press = 'Sign in', where = '.stso-step') => {
    await page.fill(`${where} .stso-code >> nth=0`, code);
    await page.click(`${where} button:text-is("${press}")`);
  };
  const inside = (page) => page.waitForSelector('.stso-open-logins');
  const wrong = (page, words) => page.waitForSelector(`.stso-step .is-error:has-text("${words}")`);
  /** What the database would find: who is in, how many wrong codes, … */
  const kept = (page) => page.evaluate(async () => (await import('/tests/teachers/mock-guard.js')).keepGuard().now);
  /** Changes it, for example to a sign-in that is over. Also after opening the page again. */
  const change = (page, how) => page.evaluate(async (f) => {
    const g = await import('/tests/teachers/mock-guard.js');
    const k = g.keepGuard();
    new Function('now', f)(k.now);
    g.bringGuardBack(k);
    const at = Object.keys(sessionStorage).find((x) => x.startsWith('stso-practice'));
    if (at) sessionStorage.setItem(at, JSON.stringify({ ...JSON.parse(sessionStorage.getItem(at)), guard: g.keepGuard() }));
  }, how);
  const handOver = async (page) => {
    await page.click('.stso-tasks button:has-text("Hand Over")');
    await page.click('.todo-card [data-todo="handover"]:visible >> nth=0');
  };
  const asked = (page, job) => page.evaluate((j) => window.mockLog.filter((l) => l.x01 === j).length, job);
  /** APEX starts a new session: the same browser, another day. */
  async function nextDay(page) {
    await change(page, "now.state = 'code'");
    await page.reload();
  }

  it('sends nothing about anybody before the code', async (t) => {
    const page = await open(t, '?guard=code');
    if (!page) return;
    await title(page, 'Type your sign-in code');
    assert.equal(await page.locator('.todo-card, .stso-tasks').count(), 0, 'the list is not there, also not behind the window');
    assert.deepEqual(await page.evaluate(() => window.mockLog.map((l) => l.x01)), ['guard_state'], 'and nothing else was asked');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.stso-step[open]').count(), 1, 'Escape does not close it');
    // Somebody who takes the window away finds an empty list, and every button is refused.
    await page.evaluate(() => document.querySelector('.stso-step').remove());
    const answer = await page.evaluate(() => window.apex.server.process('TODO_ACTION', { x01: 'login_list' }));
    assert.deepEqual(answer, { ok: false, guard: 'code', message: 'Type your sign-in code first.' });
    assert.match(await page.textContent('.todo'), /^One more step before the list opens/);
  });

  it('a teacher connects a phone: start code, square, six numbers, ten spare codes', async (t) => {
    const page = await open(t, '?guard=start');
    if (!page) return;
    await title(page, 'Set up your sign-in');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'stso-code', 'ready to type');
    await page.click('.stso-step button:text-is("Go on")');
    await wrong(page, 'Type the code first.');
    await type(page, 'abcd 2345', 'Go on');
    await wrong(page, 'That code is not right. Check it and try again.');
    assert.equal(await page.inputValue('.stso-code'), '');
    await type(page, 'star t234', 'Go on'); // small letters and a space are fine
    await title(page, 'How do you want to get your codes?');
    assert.equal(await page.textContent('.stso-step-who'), 'Tan Mei Ling');
    await page.click('.stso-way:has-text("With an app on my phone")');
    await title(page, 'Connect your phone');
    await page.waitForSelector('.stso-qr svg');
    await page.click('summary:has-text("Cannot scan it?")');
    const key = (await page.textContent('.stso-key code')).replaceAll(' ', '');
    assert.match(key, /^[A-Z2-7]{32}$/);
    assert.equal(await page.locator('text=It is this phone: open the app').isVisible(), false, 'only on a phone');
    await type(page, '000 000', 'Connect this phone');
    await wrong(page, 'Those 6 numbers do not match.');
    const now = totp(key, stepNow());
    await type(page, `${now.slice(0, 3)} ${now.slice(3)}`, 'Connect this phone');
    await title(page, 'Your phone is connected');
    const codes = await page.locator('.stso-codes li').allTextContents();
    assert.equal(codes.length, 10);
    assert.ok(codes.every((c) => /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/.test(c)), 'no letter that looks like a number');
    await page.click('text=Print this page');
    const [paper] = await page.evaluate(() => window.printed);
    assert.match(paper, /Spare codes for signing in\s*Tan Mei Ling, /);
    for (const c of codes) assert.ok(paper.includes(c), `${c} is on paper`);
    await page.click('text=I have them, open the app');
    await inside(page);
    assert.equal(await page.locator('.stso-step').count(), 0);
    assert.deepEqual(page.problems, []);
  });

  it('the first page says when the account was used before, and warns when it matters', async (t) => {
    const page = await open(t, '?guard=code');
    if (!page) return;
    await title(page, 'Type your sign-in code');
    await type(page, 'WRONG-111');
    await wrong(page, 'That code is not right.');
    await type(page, PRACTICE.page[0]);
    await inside(page);
    assert.match(await page.textContent('.stso-welcome.is-warning'), /^One wrong code was typed for your account since you were last here\. If that was not you, change your password today/);
    assert.match(await page.textContent('.stso-welcome:not(.is-warning)'), /^Last here: \d+ \w{3} \d{4}, 08:15, Firefox on Windows\.$/);
    // It stays there after a job, and the same code does not work twice.
    await handOver(page);
    await page.waitForSelector('.t-Alert--success');
    await page.waitForFunction(() => document.querySelectorAll('.stso-welcome').length === 2);
    await nextDay(page);
    await type(page, PRACTICE.page[0]);
    await wrong(page, 'That code was used already. Take the next one.');
    for (const c of PRACTICE.page.slice(1, 3)) { await type(page, c); await inside(page); await nextDay(page); await title(page, 'Type your sign-in code'); }
    await type(page, PRACTICE.page[3]);
    await inside(page);
    assert.match(await page.textContent('.stso-welcome.is-warning'), /^Only 2 codes are left on your printed page\. Make a new page/);
  });

  it('a printed page: twenty codes, the first one to try it, and a computer that is remembered', async (t) => {
    const page = await open(t, '?guard=start', { width: 390 });
    if (!page) return;
    await title(page, 'Set up your sign-in');
    await type(page, PRACTICE.start, 'Go on');
    await page.click('.stso-way:has-text("From a printed page")');
    await title(page, 'Print your codes');
    const codes = await page.locator('.stso-codes li').allTextContents();
    assert.equal(codes.length, 20);
    await page.check('.stso-step .stso-tick input');
    await type(page, codes[0]);
    await inside(page);
    const place = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('stso-computer-')));
    assert.equal(place.length, 1);
    const first = await page.evaluate((k) => localStorage.getItem(k), place[0]);
    assert.match(first, /^[0-9A-F]{64}$/);
    await nextDay(page);
    await inside(page); // without typing anything
    const second = await page.evaluate((k) => localStorage.getItem(k), place[0]);
    assert.notEqual(second, first, 'the key is a new one every time');
    // Somebody who copied the key earlier brings an old one: this computer is forgotten.
    await page.evaluate(([k, old]) => localStorage.setItem(k, old), [place[0], first]);
    await change(page, 'now.me.devices[0].swapped -= 120000');
    await nextDay(page);
    await title(page, 'Type your sign-in code');
    await wrong(page, 'This computer is not remembered any more. Type a code.');
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), place[0]), null);
    assert.deepEqual((await kept(page)).me.devices, []);
    assert.deepEqual(page.problems, []);
  });

  it('five wrong codes wait, fifteen in a row need another teacher', async (t) => {
    const page = await open(t, '?guard=phone');
    if (!page) return;
    await title(page, 'Type your sign-in code');
    for (let i = 1; i <= 5; i += 1) {
      await type(page, `00000${i}`);
      await wrong(page, i < 4 ? 'That code is not right. Check it' : i === 4 ? 'One more wrong code, and you have to wait 15 minutes.' : 'Too many wrong tries. Try again in 15 minutes.');
    }
    assert.equal(await page.isDisabled('.stso-step button:text-is("Sign in")'), true);
    await page.reload();
    await wrong(page, 'Too many wrong tries. Try again in 15 minutes.');
    assert.equal(await page.isDisabled('.stso-step button:text-is("Sign in")'), true, 'also after opening the page again');
    await change(page, 'now.me.until = 0; now.me.failed = 0; now.me.row = 14;');
    await page.reload();
    await type(page, '000009');
    await title(page, 'Your account is blocked');
    assert.match(await page.textContent('.stso-step'), /Ask another teacher for a new start code\..*If it was not you who typed them, change your password too\./);
    await change(page, "now.starts[1] = { code: 'NEWS-T234', until: Date.now() + 1e9 };");
    await type(page, 'NEWS-T234', 'Go on');
    await title(page, 'How do you want to get your codes?');
  });

  it('a sign-in that ends while the app is open: the code first, then the same job', async (t) => {
    const page = await open(t, '');
    if (!page) return;
    await inside(page);
    await page.click('.stso-open-slips');
    await page.waitForSelector('.stso-slip-row');
    await page.click('.stso-logins-back');
    await page.waitForFunction(() => !document.querySelector('dialog.stso-records'));
    await change(page, "now.state = 'code'");
    // A screen that asks the database itself
    await page.click('.stso-open-clubs');
    await title(page, 'Type your sign-in code');
    await type(page, PRACTICE.page[0]);
    await page.waitForSelector('.stso-club');
    assert.equal(await asked(page, 'club_list'), 2, 'the job was sent again');
    await page.click('.stso-logins-back');
    await page.waitForFunction(() => !document.querySelector('dialog.stso-clubs'));
    // A button of the list
    await change(page, "now.state = 'code'");
    await handOver(page);
    await page.waitForSelector('.t-Alert--danger:has-text("Type your sign-in code first.")');
    await title(page, 'Type your sign-in code');
    await type(page, PRACTICE.page[1]);
    await page.waitForSelector('.todo-card:visible');
    assert.equal(await page.locator('.stso-step').count(), 0);
  });

  it('asks only once when several jobs come at the same time', async (t) => {
    const page = await open(t, '');
    if (!page) return;
    await inside(page);
    await page.waitForFunction(() => window.mockLog.some((l) => l.x01 === 'todo_summary'));
    await change(page, "now.state = 'code'");
    await page.evaluate(() => { document.querySelector('.stso-refresh').click(); window.apex.region('todo').refresh(); });
    await title(page, 'Type your sign-in code');
    await page.waitForTimeout(400);
    assert.equal(await page.locator('.stso-step').count(), 1);
    await type(page, PRACTICE.page[0]);
    await page.waitForSelector('.todo-card:visible');
    assert.equal(await page.locator('.stso-step').count(), 0);
  });

  it('says so without a connection, and when the database does not have it yet', async (t) => {
    const page = await open(t, '?guard=code');
    if (!page) return;
    await title(page, 'Type your sign-in code');
    await page.evaluate(() => { window.mockNext = 'network'; });
    await type(page, PRACTICE.page[0]);
    await wrong(page, 'Could not reach the database. Check the connection and try again.');
    await type(page, PRACTICE.page[0]);
    await inside(page);
    await page.evaluate(() => { window.mockNext = () => ({ ok: false, message: 'Unknown job.' }); location.hash = '#sign-in'; });
    await page.waitForSelector('.stso-signin .is-error:has-text("22_teacher_sign_in.sql")');
  });

  it("Teachers' sign-in: new codes, a phone, a start code for a colleague", async (t) => {
    const page = await open(t, '?guard=code');
    if (!page) return;
    await title(page, 'Type your sign-in code');
    await type(page, PRACTICE.page[0]);
    await inside(page);
    await page.click('.stso-menu summary:has-text("All Records")');
    await page.click('.stso-page-link:has-text("Teachers\u2019 sign-in")');
    await page.waitForSelector('.stso-signin-list');
    assert.match(await page.textContent('.stso-facts'), /PhoneNot connectedCodes on paper5 leftAccountTAN\.MEILING@STSO\.EXAMPLE\.COM/);
    const small = '.stso-small';

    // A start code: only with a code of one's own, shown once, printed on a slip.
    const row = page.locator('.stso-signin-list li', { hasText: 'Nurul Aina binti Hassan' });
    await row.locator('button:text-is("Give a start code")').click();
    await page.waitForSelector(small);
    await type(page, PRACTICE.page[0], 'Make the start code', small);
    await page.waitForSelector(`${small} .is-error:has-text("That code was used already. Take the next one.")`);
    await type(page, PRACTICE.page[1], 'Make the start code', small);
    await page.waitForSelector(`${small} h2:text-is("Start code for Nurul Aina binti Hassan")`);
    const code = await page.textContent('.stso-slip-pass');
    await page.click(`${small} >> text=Print a slip`);
    assert.match((await page.evaluate(() => window.printed))[0], new RegExp(`Your start code\\s*Nurul Aina binti Hassan\\s*${code}`));
    await page.click(`${small} >> text=Done`);
    await row.locator('text=Start code works until').waitFor();
    assert.equal((await page.content()).includes(code), false, 'it is not kept on the page');

    // Turning off somebody who left
    await page.locator('.stso-signin-list li', { hasText: 'Wong Kah Hoe' }).locator('button:text-is("Turn off")').click();
    await type(page, PRACTICE.page[2], 'Turn it off', small);
    await page.waitForSelector('.stso-logins-status:has-text("Wong Kah Hoe is signed out and needs a new start code to come back.")');

    // A new page: the old one stops working.
    await page.click('text=New page of codes');
    await type(page, PRACTICE.page[3], 'Make the page', small);
    await page.waitForSelector(`${small} .stso-codes li`);
    const codes = await page.locator(`${small} .stso-codes li`).allTextContents();
    assert.equal(codes.length, 20);
    await page.click(`${small} >> text=I have them`);
    await page.waitForSelector('.stso-facts dd:text-is("20 left")');
    await page.click('text=Connect a phone');
    await type(page, PRACTICE.page[4], 'Go on', small);
    await page.waitForSelector(`${small} .is-error:has-text("That code is not right.")`);
    await type(page, codes[0], 'Go on', small);
    await page.waitForSelector(`${small} .stso-qr svg`);
    await page.click(`${small} summary:has-text("Cannot scan it?")`);
    const key = (await page.textContent(`${small} .stso-key code`)).replaceAll(' ', '');
    await type(page, totp(key, stepNow()), 'Connect this phone', small);
    await page.waitForSelector('.stso-facts dd:text-is("Connected")');

    await page.click('text=Forget them all');
    await page.waitForSelector('text=None. Every sign-in asks for a code.');
    await page.click('.stso-logins-back');
    await page.waitForFunction(() => location.hash === '' && !document.querySelector('dialog.stso-signin'));
    assert.deepEqual(page.problems, []);
  });

  it('Activity says who did what, by kind, and further back', async (t) => {
    const page = await open(t, '');
    if (!page) return;
    await inside(page);
    await handOver(page);
    await page.waitForSelector('.t-Alert--success');
    await page.click('.stso-menu summary:has-text("All Records")');
    await page.click('.stso-page-link:has-text("Activity")');
    await page.waitForSelector('.stso-log-row');
    assert.equal(await page.textContent('.stso-log h3 >> nth=0'), 'Today');
    assert.match(await page.textContent('.stso-log-row >> nth=0'), /^\d\d:\d\dTan Mei Ling handed over \S+ to /);
    await page.click('.stso-pill:text-is("Record pages")');
    await page.waitForFunction(() => document.querySelectorAll('.stso-log-row').length === 1);
    assert.match(await page.textContent('.stso-log-row'), /Tan Mei Ling changed the record of Koh Jun Wei: class, phone number$/);
    await page.click('.stso-pill:text-is("Signing in")');
    await page.waitForSelector('.stso-log-row.is-look:has-text("Wong Kah Hoe typed 5 wrong codes and had to wait")');
    await page.waitForSelector('.stso-log-row.is-look:has-text("The login of Koh Jun Wei was locked after wrong passwords")');
    assert.equal(await page.isVisible('text=Show older'), false);
    await change(page, "for (let i = 0; i < 60; i += 1) now.log.push({ id: 1000 + i, at: '2027-01-02 09:' + String(i).padStart(2, '0'), kind: 'job', what: 'paid', who: 'Wong Kah Hoe', loan_id: i });");
    await page.click('.stso-pill:text-is("Loans and instruments")');
    await page.waitForSelector('text=Show older');
    assert.equal(await page.locator('.stso-log-row').count(), 50);
    await page.click('text=Show older');
    await page.waitForFunction(() => document.querySelectorAll('.stso-log-row').length > 60);
    assert.equal(await page.isVisible('text=Show older'), false);
    await page.click('summary:has-text("Errors, for the person who looks after the system")');
    await page.waitForSelector('.stso-errors .stso-log-row:has-text("deadlock detected")');
    assert.deepEqual(page.problems, []);
  });

  /** Every view of the step and of the two screens, one after another. look runs on each. */
  async function tour(page, look) {
    await page.waitForSelector('.stso-step .stso-code');
    await look('start code');
    await type(page, PRACTICE.start, 'Go on');
    await page.waitForSelector('.stso-way');
    await look('phone or paper');
    await page.click('.stso-way >> nth=0');
    await page.waitForSelector('.stso-qr svg');
    await page.click('.stso-key summary');
    await type(page, '111111', 'Connect this phone');
    await page.waitForSelector('.stso-step .is-error');
    await look('connecting a phone');
    await page.click('text=Choose the other way');
    await page.click('.stso-way >> nth=1');
    await page.waitForSelector('.stso-codes li');
    await look('printed codes');
    const codes = await page.locator('.stso-codes li').allTextContents();
    await type(page, codes[0]);
    await inside(page);
    await nextDay(page);
    await title(page, 'Type your sign-in code');
    await page.click('text=I have no code with me');
    await type(page, 'WRONG-111');
    await page.waitForSelector('.stso-step .is-error');
    await look('sign-in code');
    await type(page, codes[1]);
    await page.waitForSelector('.stso-welcome.is-warning');
    await look('home after signing in');
    await page.evaluate(() => { location.hash = '#sign-in'; });
    await page.waitForSelector('.stso-signin-list');
    await look('Teachers\u2019 sign-in');
    await page.click('button:text-is("Give a start code") >> nth=0');
    await page.waitForSelector('.stso-small .stso-code');
    await look('asking for a code');
    await type(page, codes[2], 'Make the start code', '.stso-small');
    await page.waitForSelector('.stso-slip-pass');
    await look('a start code');
    await page.click('.stso-small >> text=Done');
    await page.click('.stso-logins-back');
    await page.waitForFunction(() => location.hash === '' && !document.querySelector('dialog.stso-signin'));
    await page.evaluate(() => { location.hash = '#activity'; });
    await page.waitForSelector('.stso-log-row');
    await page.click('.stso-errors summary');
    await page.waitForSelector('.stso-errors .stso-log-row');
    await look('Activity');
  }

  for (const [width, large, scheme] of [[1280, false, 'light'], [390, false, 'dark'], [360, true, 'light']]) {
    it(`is easy to read and to press (${width}px, ${scheme}${large ? ', Bigger Text' : ''})`, async (t) => {
      const page = await open(t, '?guard=start', { width, height: 800, large, scheme, touch: width < 640 });
      if (!page) return;
      await tour(page, async (where) => {
        const { small, tiny, wide } = await page.evaluate(() => {
          const top = [...document.querySelectorAll('dialog[open]')].pop() || document.documentElement;
          const seen = (el) => el.checkVisibility({ visibilityProperty: true }) && !el.closest('[aria-hidden="true"]');
          const out = { small: [], tiny: [], wide: top.scrollWidth > top.clientWidth };
          for (const el of top.querySelectorAll('*')) {
            if (!seen(el)) continue;
            const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
            if (text && parseFloat(getComputedStyle(el).fontSize) < 16) out.small.push(`${el.className} ${el.textContent.trim().slice(0, 24)}`);
            if (el.matches('button, summary, input:not([type="checkbox"])') && !el.closest('.practice') && el.getBoundingClientRect().height < 43.9) out.tiny.push(`${el.className} ${el.textContent.trim().slice(0, 24)}`);
          }
          return out;
        });
        assert.deepEqual(small, [], `text under 16px: ${where}`);
        assert.deepEqual(tiny, [], `controls under 44px tall: ${where}`);
        assert.equal(wide, false, `nothing sticks out sideways: ${where}`);
      });
      if (width === 390) { // a phone cannot scan itself
        const other = await open(t, '?guard=start', { width, touch: true });
        await type(other, PRACTICE.start, 'Go on');
        await other.click('.stso-way >> nth=0');
        assert.match(await other.getAttribute('a:has-text("It is this phone: open the app")', 'href'), /^otpauth:\/\/totp\/STSO:Tan%20Mei%20Ling\?secret=[A-Z2-7]{32}&issuer=STSO$/);
      }
      assert.deepEqual(page.problems, []);
    });
  }

  for (const scheme of ['light', 'dark']) {
    it(`passes an axe WCAG 2.2 AA scan (${scheme})`, async (t) => {
      if (!axePath) { if (process.env.CI) throw new Error('axe-core is not installed'); t.skip('axe-core is not installed'); return; }
      const page = await open(t, '?guard=start', { scheme });
      if (!page) return;
      await tour(page, async (where) => {
        if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ path: axePath });
        const found = await page.evaluate(async () => {
          await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
          const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
          return r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`);
        });
        assert.deepEqual(found, [], where);
      });
    });
  }
});
