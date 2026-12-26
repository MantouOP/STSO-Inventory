// Browser tests of the teachers' app styling and scripts (apex/stso.css,
// apex/stso-teachers.js and the files it loads) and of the To do
// list's own buttons (the script in sql/10) on a test copy of APEX page 1
// (tests/teachers/), with a pretend database that really changes and, for the
// label scanner, a fake camera. No Oracle, no APEX, made-up names.
//
//   node --test tests/*.mjs
//
// Checks what matters to teachers around 60: no text under 16px, buttons at
// least 44px tall, Approve readable in every state, Student logins as a
// full-screen view that the Back button closes, errors above their field,
// every job on the list really done, the slip on STSO's letterhead, and an
// axe WCAG 2.2 AA scan. Skipped with a note without Playwright.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve, REPO } from './support/serve.mjs';
import { photo, cameraFile } from './support/photo.mjs';
import { labelUrl } from '../web/js/labels.js';
import { when } from '../web/js/slip.js';
import { isSigned } from '../web/js/sign.js';
import { LOANS, items, today } from './teachers/mock-store.js';
import { money } from '../apex/stso-assets.js';
import { later } from '../apex/stso-clubs.js';

const require = createRequire(import.meta.url);
let chromium = null;
let axePath = null;
try { ({ chromium } = require('playwright')); } catch { /* skipped below */ }
try { axePath = require.resolve('axe-core/axe.min.js'); } catch { /* scan skipped below */ }

/** Text this script and stso.css draw, plus the to-do list from sql/10. */
const OURS = '.stso-jobs, .todo, .stso-theme-picker, .stso-size, .stso-logins, .stso-sign, .t-Header-logo-link';

/** A request of the pretend data. Its dates move along with today. */
const request = (id) => LOANS.find((l) => l.loan === id);

describe("teachers' app (test page)", () => {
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

  /** sees: the text of a QR code to hold in front of the camera. Without it there is no camera.
      yes: false leaves the questions with Cancel and OK on the screen. */
  async function open(t, { width = 1280, height = 900, scheme = 'light', large = false, sees = '', at = '', yes = true } = {}) {
    if (!browser) { if (process.env.CI) throw new Error(why); t.skip(why); return null; }
    let from = browser;
    if (sees) {
      const dir = mkdtempSync(join(tmpdir(), 'stso-camera-'));
      cameraFile(join(dir, 'label.y4m'), photo(sees, { spin: 14, tiltX: 18, tiltY: -14, size: 0.5, blur: 0.7, noise: 3 }));
      from = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${join(dir, 'label.y4m')}`] });
      t.after(async () => { await from.close(); rmSync(dir, { recursive: true, force: true }); });
    }
    const ctx = await from.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' });
    await ctx.addInitScript((answer) => {
      window.mockYes = answer;
      window.print = () => { // a print window that is closed again a little later
        window.dispatchEvent(new Event('beforeprint'));
        window.printed = [...document.querySelectorAll('.paper-copy > *, .stso-paper')].map((p) => p.textContent);
        setTimeout(() => window.dispatchEvent(new Event('afterprint')), 300);
      };
      window.streams = []; // every camera stream that was opened, to see that it is closed again
      if (!navigator.mediaDevices) return; // about:blank has no camera
      const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (want) => { const got = await ask(want); window.streams.push(got); return got; };
    }, yes);
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.problems = [];
    page.on('pageerror', (e) => page.problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') page.problems.push(m.text()); });
    if (large) await page.addInitScript(() => { if (location.protocol !== 'about:') localStorage.setItem('stso-teachers-large', 'true'); });
    t.after(() => ctx.close());
    await page.goto(url + at);
    await page.waitForSelector('.stso-open-logins');
    return page;
  }

  /** Types a code in the scanner and picks it from the list. */
  async function type(page, words, code) {
    await page.fill('.stso-type input', words);
    await page.click(`.stso-type-list button:text-is("${code}")`);
  }
  const card = (page, code) => page.waitForSelector(`.stso-found h3:text-is("${code}")`);
  /** Waits until the line at the top of the card says this. */
  const said = (page, words) => page.waitForSelector(`.stso-found-say:has-text("${words}")`);
  const hot = (page) => page.locator('.stso-scan .is-hot:visible').allInnerTexts();

  /** The window to sign in, which opens with Approve. */
  const signing = (page) => page.locator('dialog.stso-sign');
  const signIt = (page) => signing(page).locator('button:text-is("Sign and approve")').click();
  async function draw(page, box = signing(page).locator('.stso-pad svg')) {
    await box.scrollIntoViewIfNeeded();
    const pad = await box.boundingBox();
    const at = (t) => [pad.x + pad.width * (0.12 + t * 0.6), pad.y + pad.height * (0.5 - Math.sin(t * 22) * 0.24 * (1 - t * 0.5))];
    await page.mouse.move(...at(0));
    await page.mouse.down();
    for (let i = 1; i <= 40; i += 1) await page.mouse.move(...at(i / 40));
    await page.mouse.up();
  }

  /** Visible elements with their own text under 16px, and controls under 44px tall. */
  const measure = (page) => page.evaluate((ours) => {
    const seen = (el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
    const name = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`;
    const small = new Set();
    const tiny = new Set();
    for (const box of document.querySelectorAll(ours)) {
      for (const el of [box, ...box.querySelectorAll('*')]) {
        if (!seen(el) || el.closest('.stso-sr, [aria-hidden="true"]')) continue;
        const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        const px = parseFloat(getComputedStyle(el).fontSize);
        if (text && px < 16) small.add(`${name(el)} ${px.toFixed(1)}px "${el.textContent.trim().slice(0, 24)}"`);
        if (el.matches('button, summary, select, input:not([type="radio"]):not([type="checkbox"]), .stso-theme-picker label')) {
          const h = el.getBoundingClientRect().height;
          if (h < 44) tiny.add(`${name(el)} ${Math.round(h)}px "${el.textContent.trim().slice(0, 24)}"`);
        }
      }
    }
    return { small: [...small], tiny: [...tiny] };
  }, OURS);

  for (const [width, scheme, large] of [[1280, 'light', false], [390, 'light', false], [390, 'dark', false], [390, 'light', true]]) {
    it(`no text under 16px and no button under 44px (${width}px, ${scheme}${large ? ', Bigger Text' : ''})`, async (t) => {
      const page = await open(t, { width, scheme, large });
      if (!page) return;
      await page.click('.todo-card [data-todo="open"]'); // a Reject… panel open too
      const look = async (where) => {
        const { small, tiny } = await measure(page);
        assert.deepEqual(small, [], `text under 16px: ${where}`);
        assert.deepEqual(tiny, [], `controls under 44px tall: ${where}`);
        assert.ok(await page.evaluate(() => { const d = document.querySelector('dialog[open]') || document.documentElement; return d.scrollWidth <= d.clientWidth; }), `nothing sticks out sideways: ${where}`);
      };
      await look('home');
      await cardOf(page, 'decide', 41).locator('[data-todo="approve"]').click();
      await signing(page).waitFor();
      await signIt(page); // with its problem in words
      await look('signing');
      const [box, go] = [await signing(page).boundingBox(), await signing(page).locator('button:text-is("Sign and approve")').boundingBox()];
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= 900 && go.y + go.height <= 900, 'the whole window is in view');
      await signing(page).locator('button:text-is("Type my name instead")').click();
      await look('signing by typing');
      await signing(page).locator('button:text-is("Cancel")').click();
      await tab(page, 'Hand Over');
      await cardOf(page, 'handover', 38).locator('[data-todo="open"]').click();
      await look('nobody came for it');
      await page.click('.stso-open-slips');
      await page.waitForSelector('.stso-slip-row');
      await look('loan slips');
      await page.click('.stso-logins-back');
      await page.waitForFunction(() => location.hash === '' && !document.querySelector('dialog.stso-records'));
      await clubTour(page, look);
      await recordTour(page, look);
      assert.deepEqual(page.problems, []);
    });
  }

  /** Every part of Club loans, one after another. look runs on each. */
  async function clubTour(page, look) {
    await page.click('.stso-open-clubs');
    await page.waitForSelector('.stso-club');
    await look('club loans');
    await clubCard(page, 'Brass Band').locator('button:text-is("Take back")').click();
    await clubCard(page, 'Brass Band').locator('input[value="Damaged"]').first().check();
    await clubCard(page, 'Brass Band').locator('button:text-is("Take back 2 instruments")').click(); // with its problem in words
    await clubCard(page, 'Chinese Orchestra').locator('button:text-is("Change the date")').click();
    await page.click('text=Change this list');
    await page.click('summary:has-text("Earlier club loans")');
    await look('club loans, with every form open');
    await page.click('text=Lend to a club');
    await page.waitForSelector('.stso-club-lend');
    await page.fill('.stso-club-lend input[type="search"]', 'violin');
    await page.click('.stso-club-pick >> nth=0');
    await page.fill('.stso-club-lend input[type="search"]', 'violin');
    await page.click('summary:has-text("signs here")');
    await page.click('summary:text-is("Read the conditions")');
    await page.click('text=Next: your signature');
    await look('lending to a club');
  }
  /** Every part of Instrument record, one after another. */
  async function recordTour(page, look) {
    await page.goto('about:blank');
    await page.goto(`${url}#instrument-record`);
    await page.waitForSelector('.stso-assets-row');
    await look('instrument record');
    await page.click('text=Fill in the rest');
    await page.click('.stso-tick:has-text("All 18, Cello") >> nth=0').catch(() => page.click('.stso-tick:has-text(", Cello")'));
    await look('instruments that nobody noted');
    await page.click('text=Write who paid');
    await page.click('.stso-assets-form .is-wide'); // with its problem in words
    await look('who paid');
  }
  const clubCard = (page, name) => page.locator('.stso-club', { has: page.locator(`h3:text-is("${name}")`) });

  it('Approve is royal blue with white text, beside Reject…', async (t) => {
    const page = await open(t);
    if (!page) return;
    const approve = page.locator('[data-todo="approve"]').first();
    const style = () => approve.evaluate((b) => [getComputedStyle(b).backgroundColor, getComputedStyle(b).color]);
    assert.deepEqual(await style(), ['rgb(37, 99, 235)', 'rgb(255, 255, 255)']);
    await approve.hover();
    // The colour change is a 0.15s transition: wait for it to finish (slow CI machines need longer).
    await page.waitForFunction((el) => getComputedStyle(el).backgroundColor === 'rgb(29, 78, 216)', await approve.elementHandle(), { timeout: 3000 }).catch(() => {});
    assert.deepEqual(await style(), ['rgb(29, 78, 216)', 'rgb(255, 255, 255)'], 'darker, never paler, on hover');
    const [a, r] = await Promise.all([approve.boundingBox(), page.locator('.todo-card [data-todo="open"]').first().boundingBox()]);
    assert.ok(Math.abs(a.y - r.y) < 4 && r.x > a.x, 'Approve and Reject… sit side by side');
  });

  it('a request that breaks a rule cannot be approved, and says why in words', async (t) => {
    const page = await open(t);
    if (!page) return;
    const stuck = page.locator('.todo-card', { has: page.locator('.todo-warn') }).locator('[data-todo="approve"]');
    assert.equal(await stuck.isDisabled(), true);
    assert.equal(await stuck.textContent(), 'Cannot approve (conflict)');
    const [bg, fg] = await stuck.evaluate((b) => [getComputedStyle(b).backgroundColor, getComputedStyle(b).color]);
    assert.notEqual(bg, 'rgb(37, 99, 235)', 'not a faded Approve');
    assert.notEqual(fg, 'rgb(255, 255, 255)');
  });

  it('Student logins fills the screen, and Back closes it', async (t) => {
    const page = await open(t, { width: 1280 });
    if (!page) return;
    await page.click('.stso-open-logins');
    await page.waitForSelector('.stso-login-card');
    const box = await page.locator('dialog.stso-logins').boundingBox();
    assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, 1280, 900], 'the whole window');
    assert.equal(new URL(page.url()).hash, '#student-logins');
    await page.goBack();
    await page.waitForSelector('dialog.stso-logins', { state: 'detached' });
    assert.equal(new URL(page.url()).hash, '');

    await page.click('.stso-open-logins');
    await page.waitForSelector('.stso-login-card');
    await page.click('.stso-logins-back');
    await page.waitForSelector('dialog.stso-logins', { state: 'detached' });
    // The address clears through history.back(), a moment after the panel closes.
    await page.waitForFunction(() => location.hash === '', null, { timeout: 3000 }).catch(() => {});
    assert.equal(new URL(page.url()).hash, '', 'Back to Home also clears the address');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'stso-open stso-open-logins', 'focus goes back to where it was');

    await page.goForward(); // the address comes back while Home is open
    await page.waitForSelector('.stso-login-card');
    assert.equal(await page.locator('dialog.stso-logins[open]').count(), 1, 'Forward opens it again');
    await page.click('.stso-logins-back');
    // Closing goes back in history; let that finish before leaving, or it lands on top of the next page.
    await page.waitForFunction(() => location.hash === '' && !document.querySelector('dialog.stso-logins'));
    await page.goto('about:blank');
    await page.goto(`${url}#student-logins`); // a bookmark
    await page.waitForSelector('.stso-login-card');
    assert.equal(await page.locator('dialog.stso-logins[open]').count(), 1, 'the address opens it on load');
    await page.click('button:text-is("Refresh list")');
    await page.waitForSelector('.stso-logins-status:text-matches("^Updated [0-9]+:[0-9]{2} [ap]m$")');
    assert.deepEqual(page.problems, []);
  });

  it('an email problem shows between the label and the box', async (t) => {
    const page = await open(t, { width: 390 });
    if (!page) return;
    await page.click('.stso-open-logins');
    await page.waitForSelector('.stso-login-card');
    await page.click('.stso-pill >> text=No login yet');
    const card = page.locator('.stso-login-card.is-none').first();
    await card.locator('input[type="email"]').fill('someone@gmail.com');
    await card.locator('button', { hasText: 'Create login' }).click();
    const msg = card.locator('.stso-login-msg.is-error');
    await msg.waitFor();
    const order = await card.evaluate((c) => {
      const label = c.querySelector('.stso-login-label');
      const err = c.querySelector('.stso-login-msg');
      const input = c.querySelector('input[type="email"]');
      const after = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      return { labelThenError: after(label, err), errorThenInput: after(err, input), described: input.getAttribute('aria-describedby') === err.id };
    });
    assert.deepEqual(order, { labelThenError: true, errorThenInput: true, described: true });
    assert.match(await msg.textContent(), /^Error: /, 'screen readers hear "Error:" first');
  });

  /** The card of one request in a list, and the green bar after a job was done. */
  const cardOf = (page, list, id) => page.locator(`#todo-${list} .todo-card`, { has: page.locator(`[data-loan="${id}"]`) });
  const done = (page, words) => page.waitForSelector(`.t-Alert--success:has-text("${words}")`);
  const counts = (page) => page.evaluate(() => Object.fromEntries(['decide', 'handover', 'out', 'pay'].map((k) => [k, Number(document.querySelector(`#todo-${k} .todo-n`).textContent)])));
  const tab = (page, name) => page.click(`.stso-tasks button:has-text("${name}")`);

  it('every job on the list is really done, and the request moves on', async (t) => {
    const page = await open(t, { yes: false });
    if (!page) return;
    assert.deepEqual(await counts(page), { decide: 4, handover: 2, out: 3, pay: 4 });
    const sent = () => page.evaluate(() => window.mockLog.filter((d) => ['approve', 'sign_approve', 'reject', 'handover', 'return', 'paid'].includes(d.x01)).map((d) => [d.x01, d.x02, d.x03, d.x01 === 'sign_approve' ? '' : d.x04, d.x06].join('/')));

    // Cancel changes nothing, and the button can be pressed again soon after
    const approve = cardOf(page, 'decide', 41).locator('[data-todo="approve"]');
    await approve.click();
    await signing(page).locator('button:text-is("Cancel")').click();
    await signing(page).waitFor({ state: 'detached' });
    assert.deepEqual(await sent(), []);
    await approve.click();
    await draw(page);
    await signIt(page);
    await done(page, 'Request 41 approved and signed.');
    await page.waitForFunction(() => !document.querySelector('#todo-decide [data-loan="41"]'));
    assert.deepEqual(await counts(page), { decide: 3, handover: 3, out: 3, pay: 5 }, 'it waits to be collected now');

    const other = cardOf(page, 'decide', 43);
    await other.locator('[data-todo="open"]').click();
    await other.locator('button:text-is("Needed for a performance")').click();
    await other.locator('[data-todo="reject"]').click();
    await done(page, 'Request 43 rejected.');

    await tab(page, 'Hand Over');
    await cardOf(page, 'handover', 41).locator('[data-todo="handover"]').click();
    await page.click('.mock-ask button:text-is("OK")');
    await done(page, 'Violin-7 handed over.');
    await page.waitForFunction(() => document.querySelector('#todo-out [data-code="Violin-7"]'));
    assert.deepEqual(await counts(page), { decide: 2, handover: 2, out: 4, pay: 5 });

    await tab(page, 'Record Payment');
    await cardOf(page, 'pay', 38).locator('button:text-is("Mark paid…")').click();
    assert.equal(await page.textContent('#mock-ask'), 'Record payment of the fee of RM 20 for request 38?');
    await page.click('.mock-ask button:text-is("OK")');
    await done(page, 'Fee for request 38 recorded as paid.');
    await page.waitForFunction(() => !document.querySelector('#todo-pay [data-todo="paid"][data-loan="38"]'));
    assert.equal((await counts(page)).pay, 4);

    await tab(page, 'Return Instrument');
    const late = cardOf(page, 'out', 7);
    await late.locator('[data-todo="open"]').click();
    await late.locator('select').selectOption('Damaged');
    await late.locator('.todo-panel input').fill('Second valve sticks');
    await late.locator('[data-todo="return"]').click();
    await done(page, 'Trumpet-1 returned. Everything on request 7 is back, so the loan is closed.');
    await page.waitForFunction(() => !document.querySelector('#todo-out [data-code="Trumpet-1"]'));

    assert.deepEqual(await sent(), ['sign_approve/41///', 'reject/43//Needed for a performance/', 'handover/41/Violin-7//', 'paid/38///', 'return/7/Trumpet-1/Second valve sticks/Damaged']);

    // The other pages of the practice app tell the same story
    await page.goto(`${url}?page=payments`);
    assert.match(await page.locator('tbody tr', { hasText: /^38/ }).textContent(), /Ong Kai Jie.*RM 20/);
    await page.goto(`${url}?page=register`);
    assert.match(await page.locator('tbody tr', { hasText: 'Trumpet-1' }).textContent(), /Closed.*Returned: Second valve sticks/);
    assert.match(await page.locator('tbody tr', { hasText: 'Cello-4' }).textContent(), /Rejected: Needed for a performance/);
    await page.click('#practice-again');
    await page.waitForSelector('.stso-open-logins');
    assert.deepEqual(await counts(page), { decide: 4, handover: 2, out: 3, pay: 4 }, 'Start again brings everything back');
    assert.deepEqual(page.problems, []);
  });

  it('two students want the same instrument: the teacher sees who asked first, also while signing', async (t) => {
    const page = await open(t);
    if (!page) return;
    const [first, second] = [cardOf(page, 'decide', 41), cardOf(page, 'decide', 44)];
    assert.equal(await first.locator('.todo-also').textContent(), `Daniel Raj, 4 Cemerlang, asked for Violin-7 later: request 44, sent ${when(request(44).request)}.`);
    assert.equal(await second.locator('.todo-also').textContent(), `Lim Jia Hui, 5 Bestari, asked for Violin-7 earlier: request 41, sent ${when(request(41).request)}.`);
    assert.equal(await page.locator('.todo-also').count(), 2, 'nobody else has competition');
    assert.equal(await second.locator('[data-todo="approve"]').isEnabled(), true, 'it only tells: the teacher decides');
    await second.locator('[data-todo="approve"]').click();
    assert.match(await signing(page).locator('.stso-sign-facts').textContent(), /Daniel Raj.*Violin-7.*Lim Jia Hui, 5 Bestari, asked for Violin-7 earlier/s);
    await draw(page);
    await signIt(page);
    await done(page, 'Request 44 approved and signed.');
    await first.locator('.todo-warn:has-text("Violin-7 is already lent to someone else.")').waitFor();
    assert.equal(await page.locator('.todo-also').count(), 0, 'now it is a conflict, which the yellow box says');
    assert.equal(await first.locator('[data-todo="approve"]').isDisabled(), true);
    assert.deepEqual(page.problems, []);
  });

  it('nobody comes for an instrument: it is free again, and the records say so', async (t) => {
    const page = await open(t, { width: 390, at: '?who=choose' }); // no name is needed for it
    if (!page) return;
    await tab(page, 'Hand Over');
    const long = cardOf(page, 'handover', 38);
    assert.equal(await long.locator('.todo-wait').textContent(), 'Waiting to be collected for 16 days.');
    assert.equal(await cardOf(page, 'handover', 39).locator('.todo-wait').count(), 0, 'four days are not long');
    const panel = long.locator('.todo-panel');
    await long.locator('[data-todo="open"]').click();
    assert.equal(await panel.evaluate((p) => p === document.activeElement), true, 'a screen reader reads the question');
    assert.equal(await panel.locator('.todo-ask').textContent(), 'Did nobody come for Viola-1, or is it not needed any more? It becomes free for others, and request 38 ends as not collected.');
    await panel.locator('[data-todo="close"]').click();
    assert.equal(await panel.isVisible(), false);
    await long.locator('[data-todo="open"]').click();
    await panel.locator('[data-todo="uncollected"]').dblclick();
    await done(page, 'Viola-1 is no longer reserved. Request 38 is closed.');
    await page.waitForFunction(() => !document.querySelector('#todo-handover [data-loan="38"]'));
    assert.deepEqual(await page.evaluate(() => window.mockLog.filter((d) => d.x01 === 'uncollected').map((d) => d.x02)), ['38'], 'once, also when it is pressed twice');
    assert.deepEqual(await counts(page), { decide: 4, handover: 1, out: 3, pay: 3 }, 'nothing to pay either');

    await page.click('.stso-open-slips');
    const row = page.locator('.stso-slip-row', { hasText: 'STSO38,' });
    assert.match(await row.textContent(), /Ong Kai Jie, 4 Cemerlang.*Viola-1.*Not collected/s);
    assert.doesNotMatch(await row.textContent(), /Fee|Returned/);
    await row.click();
    await page.waitForSelector('.paper-view .paper-signs');
    assert.match(await page.textContent('.paper-view .paper'), /RM20, tidak perlu dibayar \/ nothing to pay.*Tidak diambil \/ not collected/s);
    assert.deepEqual(page.problems, []);
  });

  it('an instrument that broke since the approval is not handed over, and its loan can still be ended', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.evaluate(async () => { const { items } = await import('./mock-store.js'); items.find((i) => i.code === 'Viola-1').condition = 'Damaged'; window.apex.region('todo').refresh(); });
    await tab(page, 'Hand Over');
    const card = cardOf(page, 'handover', 38);
    await card.locator('.todo-rows li:has-text("Viola-1 Yamaha, damaged")').waitFor();
    await card.locator('[data-todo="handover"]').click();
    await page.waitForSelector('.t-Alert--page:has-text("Viola-1 is damaged, so it stays here. Have it repaired first, or press Not collected.")');
    await card.locator('[data-todo="open"]').click();
    await card.locator('[data-todo="uncollected"]').click();
    await done(page, 'Viola-1 is no longer reserved. Request 38 is closed.');
    assert.deepEqual(page.problems, []);
  });

  it('when a part of a loan was collected, only the rest comes off it', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.evaluate(async () => { // request 42 is approved, and one of its two trumpets went home
      const { LOANS } = await import('./mock-store.js');
      const [one, two] = LOANS.filter((l) => l.loan === 42);
      LOANS.find((l) => l.loan === 7).ret = LOANS.find((l) => l.loan === 7).borrow;
      Object.assign(one, { status: 'Approved', decided: one.request, borrow: one.request, paid: one.request });
      Object.assign(two, { status: 'Approved', decided: two.request, paid: two.request });
      window.apex.region('todo').refresh();
    });
    await tab(page, 'Hand Over');
    const card = cardOf(page, 'handover', 42);
    await card.locator('[data-todo="open"]').click();
    assert.equal(await card.locator('.todo-ask').textContent(),
      'Did nobody come for Trumpet-3, or is it not needed any more? It becomes free for others and comes off request 42. The fee is already paid. That stays in the records.');
    await card.locator('[data-todo="uncollected"]').click();
    await done(page, 'Trumpet-3 is no longer reserved. The rest of request 42 stays on loan.');
    await tab(page, 'Return Instrument');
    await cardOf(page, 'out', 42).locator('.stso-signed button').click();
    await page.waitForSelector('.paper-view .is-log');
    const log = await page.locator('.paper-view .is-log tbody tr').allTextContents();
    assert.equal(log.length, 2, 'the student signed for both');
    assert.match(log[1], /Trumpet-3.*not collected/);
    assert.match(log[0], new RegExp(`Trumpet-2${when(request(42).request)}`));
    assert.deepEqual(page.problems, []);
  });

  it('a request that the student withdrew a moment ago cannot be approved, and the app says why', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.waitForSelector('.stso-signed');
    await page.evaluate(async () => { const { LOANS } = await import('./mock-store.js'); LOANS.splice(LOANS.findIndex((l) => l.loan === 43), 1); });
    await cardOf(page, 'decide', 43).locator('[data-todo="approve"]').click();
    await draw(page);
    await signIt(page);
    await signing(page).locator('.is-error:has-text("Request 43 is not there any more. The student may have withdrawn it. The list has been refreshed.")').waitFor();
    await page.waitForFunction(() => !document.querySelector('#todo-decide [data-loan="43"]'));
    assert.deepEqual(page.problems, []);
  });

  it('a teacher signs to approve, and can use the same signature again', async (t) => {
    const page = await open(t, { width: 390 });
    if (!page) return;
    const win = signing(page);
    const approve = (id) => cardOf(page, 'decide', id).locator('[data-todo="approve"]').click();
    const wrong = () => win.locator('.is-error:visible').textContent();
    const last = win.locator('button:text-is("Use my last signature")');
    await approve(41);
    assert.match(await win.textContent(), /Approve request 41.*Lim Jia Hui.*Violin-7.*Tan Mei Ling/s);
    assert.equal(await last.isVisible(), false, 'there is none yet');
    await signIt(page);
    assert.equal(await wrong(), 'Sign in the box first.');
    const pad = await win.locator('.stso-pad svg').boundingBox();
    await page.mouse.click(pad.x + 60, pad.y + 60);
    await signIt(page);
    assert.equal(await wrong(), 'That is very short. Please sign your full signature.', 'a slip of the finger');
    await win.locator('button:text-is("Clear")').click();
    await draw(page);
    assert.equal(await win.locator('.is-error:visible').count(), 0);
    await page.evaluate(() => { window.mockNext = 'network'; });
    await signIt(page);
    await win.locator('.is-error:visible').waitFor();
    assert.match(await wrong(), /connection/i);
    assert.equal(await win.locator('.stso-pad.has-ink').count(), 1, 'the signature is still there');
    await signIt(page);
    await done(page, 'Request 41 approved and signed.');
    await win.waitFor({ state: 'detached' });

    await page.waitForFunction(() => !document.querySelector('#todo-decide [data-loan="41"]'));
    await approve(43);
    await last.click();
    assert.equal(await last.isVisible(), false);
    await signIt(page);
    await done(page, 'Request 43 approved and signed.');
    const inks = await page.evaluate(() => window.mockLog.filter((d) => d.x01 === 'sign_approve').map((d) => d.x04));
    assert.ok(inks.length === 3 && isSigned(inks[0]) && inks.every((ink) => ink === inks[0]), 'the same drawing each time');
    assert.equal(await page.evaluate((ink) => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]).split(ink).length - 1, inks[0]), 2, 'the browser keeps none: these are the two of the pretend database');

    await tab(page, 'Hand Over');
    await cardOf(page, 'handover', 41).locator('.stso-signed button').click();
    const signs = page.locator('dialog.paper-view .paper-signs');
    await signs.waitFor();
    assert.equal(await signs.locator('svg').count(), 3, 'the student, the parent and the teacher');
    assert.match(await signs.textContent(), /Teacher, for STSO.*Tan Mei Ling.*STSO teachers' app/s);
    assert.deepEqual(page.problems, []);
  });

  it('signing also works by typing, for the teacher who was chosen', async (t) => {
    const page = await open(t, { width: 390, at: '?who=choose' });
    if (!page) return;
    await page.selectOption('#todo-teacher', '3');
    await cardOf(page, 'decide', 41).locator('[data-todo="approve"]').click();
    await signing(page).locator('button:text-is("Type my name instead")').click();
    const name = signing(page).locator('input');
    assert.equal(await name.evaluate((i) => document.activeElement === i), true);
    await name.fill('Tan Mei Ling');
    await name.press('Enter');
    assert.equal(await signing(page).locator('.is-error').textContent(), 'Type your full name exactly like this: Nurul Aina binti Hassan');
    await name.fill('  nurul aina  BINTI hassan ');
    await name.press('Enter');
    await done(page, 'Request 41 approved and signed.');
    const { x04, x05 } = await page.evaluate(() => window.mockLog.find((d) => d.x01 === 'sign_approve'));
    assert.deepEqual([x04, x05], ['', '3']);
    await tab(page, 'Hand Over');
    await cardOf(page, 'handover', 41).locator('.stso-signed button').click();
    await page.waitForSelector('.paper-view .paper-signs');
    assert.match(await page.textContent('.paper-view .paper'), /Approved by.*Nurul Aina binti Hassan.*Teacher, for STSO.*Nurul Aina binti Hassan/s);
    assert.deepEqual(page.problems, []);
  });

  it('Approve asks its own question while the database has no signatures yet', async (t) => {
    const page = await open(t, { yes: false });
    if (!page) return;
    await page.waitForSelector('.stso-signed');
    await page.evaluate(() => {
      window.mockNext = (d) => (d.x01.startsWith('sign_') ? { ok: false, message: 'Unknown job.' } : null);
      window.apex.region('todo').refresh();
    });
    await page.waitForFunction(() => document.querySelector('.todo-card') && !document.querySelector('.stso-signed'));
    await cardOf(page, 'decide', 41).locator('[data-todo="approve"]').click();
    await page.waitForSelector('#mock-ask');
    assert.equal(await page.textContent('#mock-ask'), 'Approve request 41 from Lim Jia Hui?');
    await page.click('.mock-ask button:text-is("OK")');
    await done(page, 'Request 41 approved.');
    assert.equal(await signing(page).count(), 0);
    await page.click('.stso-open-slips');
    await page.waitForSelector('.stso-records .is-error:has-text("15_loan_signature.sql")');
    assert.deepEqual(page.problems, []);
  });

  it('Loan slips finds any slip again, with its signatures and its receipt', async (t) => {
    const page = await open(t, { width: 390 });
    if (!page) return;
    await page.click('.stso-open-slips');
    const rows = page.locator('.stso-slip-row');
    const says = (words) => page.waitForSelector(`.stso-logins-count:text-is("${words}")`);
    await says(`${new Set(LOANS.map((l) => l.loan)).size} slips`);
    assert.match(await rows.first().textContent(), /STSO44/, 'the newest first');
    const search = page.locator('.stso-records input');
    await search.fill('violin BESTARI koh');
    await says('1 slip');
    assert.match(await rows.textContent(), /Koh Jun Wei, 5 Bestari.*Violin-7.*Returned.*STSO5, sent 26 Feb 2026. Fee paid 2 Mar 2026\./s);
    await rows.click();
    const slip = page.locator('dialog.paper-view');
    await slip.locator('button:text-is("Print")').waitFor();
    assert.equal(await slip.locator('.paper').count(), 3);
    assert.equal(await slip.locator('.paper-signs svg').count(), 3);
    assert.match(await slip.locator('.paper').last().textContent(), /Payment Receipt.*Tan Mei Ling, 2 Mar 2026, 08:47/s);
    assert.ok(await slip.locator('.paper-picture').evaluate((i) => i.naturalWidth > 200 && i.clientHeight / i.clientWidth > 1), 'the picture is there');

    await page.goBack(); // closes only the slip
    await slip.waitFor({ state: 'detached' });
    assert.equal(await page.locator('dialog.stso-records[open]').count(), 1);
    assert.equal(new URL(page.url()).hash, '#loan-slips');
    assert.equal(await search.inputValue(), 'violin BESTARI koh', 'and the search is still there');
    await search.fill('stso36');
    await page.waitForSelector('.stso-slip-row:has-text("Vanessa Lim")');
    assert.match(await rows.textContent(), /Flute-1.*On loan.*Fee not paid/s);
    await search.fill('kazoo');
    await says('No slip matches these words.');
    await page.goBack();
    await page.waitForSelector('dialog.stso-records', { state: 'detached' });
    assert.equal(new URL(page.url()).hash, '');

    await page.goto('about:blank');
    await page.goto(`${url}#loan-slips`); // a bookmark
    await rows.first().waitFor();
    assert.deepEqual(page.problems, []);
  });

  const line = (page, label) => page.locator(`.stso-club-lend label:has(> span:text-is("${label}")) input`);
  const wrongIn = (page, label) => page.textContent(`.stso-club-lend label:has(> span:text-is("${label}")) .is-error`);

  it('a slip pressed twice while it loads opens once, and each page prints once', async (t) => {
    const page = await open(t, { at: '#club-loans' });
    if (!page) return;
    let arrived; // the file is far away, like on the real server, and comes only after both presses
    await page.route('**/stso-slip.js', async (route) => { await arrived; await route.continue(); });
    const press = async (...clubs) => {
      let send;
      arrived = new Promise((go) => { send = go; });
      await page.reload();
      for (const name of clubs) await clubCard(page, name).locator('button:text-is("See or print the slip")').click();
      send();
      await page.waitForSelector('.paper-view .is-main:visible');
      await page.waitForTimeout(200);
      assert.equal(await page.locator('.paper-view').count(), 1, 'one window');
      const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
      assert.equal((pdf.match(/\/Type\s*\/Page\b/g) || []).length, 2, 'the slip and its conditions, once');
      return page.textContent('.paper-copy');
    };
    assert.match(await press('Brass Band', 'Brass Band'), /Brass Band/);
    const last = await press('Brass Band', 'Chinese Orchestra');
    assert.match(last, /Chinese Orchestra/, 'the one pressed last stays');
    assert.doesNotMatch(last, /Brass Band/);
    assert.deepEqual(page.problems, []);
  });

  it('a teacher lends to another club, with both signatures, and prints the slip', async (t) => {
    const page = await open(t, { width: 390 });
    if (!page) return;
    await page.waitForSelector('.stso-open-clubs .stso-overdue:text-is("1 late")');
    await page.click('.stso-open-clubs');
    await page.waitForSelector('.stso-clubs-now:has-text("3 instruments are with other clubs now.")');
    assert.equal(new URL(page.url()).hash, '#club-loans');
    await page.click('text=Lend to a club');
    const next = () => page.click('text=Next: your signature');
    const find = page.locator('.stso-club-lend input[type="search"]');
    await next();
    assert.equal(await wrongIn(page, 'Which instruments?'), 'Choose at least one instrument.');
    await find.fill('bass drum'); // Percussion-5 is one, but another club has it
    await page.waitForSelector('text=Nothing that is free now has this name.');
    await find.fill('timpani 29');
    await page.click('.stso-club-pick:has-text("Percussion-1")');
    assert.equal(await page.locator('.stso-club-picked .is-error, .stso-club-lend .is-error').count(), 0, 'the problem is gone');
    await find.fill('violin 7');
    assert.match(await page.textContent('.stso-club-pick'), /2 students have asked for it/);
    await find.press('Enter');
    await find.fill('tuba 1');
    await find.press('Enter');
    await page.click('button[aria-label="Remove Tuba-1"]');
    assert.deepEqual(await page.locator('.stso-club-picked b').allTextContents(), ['Percussion-1', 'Violin-7']);

    await next();
    assert.equal(await wrongIn(page, 'Which club?'), 'Type the name of the club.');
    await page.click('.stso-type-list button:text-is("Brass Band")');
    assert.equal(await line(page, 'Who collects them?').inputValue(), 'Razif bin Omar', 'the teacher who came last time');
    await next();
    assert.equal(await wrongIn(page, 'What for?'), 'Write what the club needs them for.');
    await line(page, 'What for?').fill('Merdeka parade');
    await next();
    assert.match(await wrongIn(page, 'Back by'), /Choose a return date between today and a year from now/);
    await page.click('text=2 weeks');
    const until = later(today(), 14);
    assert.equal(await line(page, 'Back by').inputValue(), until);

    // The phone's Back button asks before it throws the form away
    page.once('dialog', (d) => { page.asked = d.message(); d.dismiss(); });
    await page.goBack();
    await page.waitForFunction(() => location.hash === '#club-loans');
    assert.equal(page.asked, 'Leave without recording this loan?');
    assert.equal(await line(page, 'What for?').inputValue(), 'Merdeka parade');

    // The club signs in the form, the teacher in the same window as for Approve
    await page.click('summary:has-text("The person who collects them signs here")');
    await page.click('summary:text-is("Read the conditions")');
    const terms = await page.locator('.stso-club-terms').innerText();
    assert.match(terms, /Bahasa Malaysia diguna pakai\..*1\. Ownership\. The instruments belong to STSO at all times\..*6\. Language\./s, 'the club can read what it signs, in both languages');
    await draw(page, page.locator('.stso-club-lend .stso-pad svg'));
    await next();
    await signing(page).waitFor();
    assert.match(await signing(page).textContent(), /Lend to Brass Band.*Percussion-1, Violin-7.*Razif bin Omar collects them\. Back by \w+day /s);
    await page.goBack(); // closes only this window
    await signing(page).waitFor({ state: 'detached' });
    assert.equal(await page.locator('.stso-club-lend').count(), 1);
    await next();
    await signing(page).locator('button:text-is("Sign and lend")').click();
    assert.equal(await signing(page).locator('.is-error').textContent(), 'Sign in the box first.');
    await draw(page);
    await signing(page).locator('button:text-is("Sign and lend")').click();
    await said(page, `Lent to Brass Band until ${when(until)}.`);
    await page.waitForSelector('.stso-clubs-now:has-text("5 instruments are with other clubs now.")');
    const sent = await page.evaluate(() => window.mockLog.find((d) => d.x01 === 'club_lend'));
    assert.deepEqual([sent.x03, JSON.parse(sent.x08)], ['Percussion-1,Violin-7', { club: 'Brass Band', person: 'Razif bin Omar', purpose: 'Merdeka parade', from: today(), until }]);
    assert.ok(isSigned(sent.x04) && isSigned(sent.x09));

    await page.click('.stso-found-say button:text-is("Print the slip")');
    const slip = page.locator('dialog.paper-view');
    await slip.locator('button:text-is("Print")').waitFor();
    assert.equal(await slip.locator('.paper').count(), 2);
    assert.equal(await slip.locator('.paper-signs svg').count(), 2);
    assert.equal(await slip.locator('.paper-say').isVisible(), false, 'nothing is left to sign');
    assert.match(await slip.locator('.paper').first().textContent(), /Club Loan Slip.*CLUB5.*Brass Band.*Razif bin Omar.*Merdeka parade.*Percussion-1.*RM18,000.*Violin-7/s);
    await slip.locator('button:text-is("Close")').click();

    // The request for that violin says why it cannot be approved now
    await page.goBack();
    await page.waitForSelector('dialog.stso-clubs', { state: 'detached' });
    await page.waitForSelector('#todo-decide .todo-warn:has-text("Violin-7 is with Brass Band.")');
    assert.equal(await cardOf(page, 'decide', 41).locator('[data-todo="approve"]').isDisabled(), true);
    await tab(page, 'Return Instrument');
    await page.waitForSelector('.stso-clubs-line:has-text("Other clubs have 5 instruments.")');
    assert.deepEqual(page.problems, []);
  });

  it('instruments come back from a club one by one, and a date can be moved', async (t) => {
    const page = await open(t, { at: '#club-loans' }); // a bookmark
    if (!page) return;
    const band = clubCard(page, 'Brass Band');
    const choir = clubCard(page, 'Chinese Orchestra');
    await band.waitFor();
    assert.match(await choir.textContent(), /2 days late.*Yeoh Pei Fen collected it on .*The club did not sign in this app.*DoubleBass-2/s);
    assert.match(await band.textContent(), /Due in 5 days.*Year-end concert.*Percussion-26.*Came back .*, good/s);

    await choir.locator('button:text-is("Change the date")').click();
    const date = choir.locator('input[type="date"]');
    await choir.locator('button:text-is("Save the date")').click();
    assert.match(await choir.locator('.is-error').textContent(), /between today and a year from now/);
    await date.fill(later(today(), 3));
    await choir.locator('button:text-is("Save the date")').click();
    await said(page, `Chinese Orchestra may keep them until ${when(later(today(), 3))}.`);
    assert.match(await choir.textContent(), /Due in 3 days.*moved from .* by Tan Mei Ling/s);

    await band.locator('button:text-is("Take back")').click();
    const row = (code) => band.locator('.stso-club-back', { hasText: code });
    await row('Percussion-10').locator('input[type="checkbox"]').uncheck();
    assert.equal(await row('Percussion-10').locator('.stso-choice').isVisible(), false);
    await row('Percussion-5').locator('input[value="Damaged"]').check();
    await band.locator('button:text-is("Take back Percussion-5")').click();
    assert.equal(await band.locator('.is-error').textContent(), 'Write what is wrong with it.');
    await row('Percussion-5').locator('input[type="text"]').fill('Head is torn');
    await band.locator('button:text-is("Take back Percussion-5")').click();
    await said(page, 'Percussion-5 is back from Brass Band. Still out: 1.');
    await band.locator('button:text-is("Take back")').click();
    await band.locator('button:text-is("Take back Percussion-10")').click();
    await said(page, 'Percussion-10 is back from Brass Band. That was everything.');
    assert.equal(await band.count(), 0);
    await page.click('summary:has-text("Earlier club loans (3)")');
    await page.click('.stso-row:has-text("Year-end concert")');
    const slip = page.locator('dialog.paper-view');
    await slip.locator('button:text-is("Print")').waitFor();
    assert.match(await slip.locator('.paper').first().textContent(), /Percussion-5.*Damaged.*Tan Mei Ling/s);
    await slip.locator('button:text-is("Close")').click();
    await slip.waitFor({ state: 'detached' });
    await page.click('.stso-logins-back');
    await page.waitForSelector('dialog.stso-clubs', { state: 'detached' });

    // The torn drum waits for its repair, and nobody's name is on it
    await page.click('.stso-open-scan');
    await type(page, 'percussion 5', 'Percussion-5');
    await card(page, 'Percussion-5');
    assert.match(await page.textContent('.stso-found'), /Head is torn \(came back from Brass Band\)/);
    assert.doesNotMatch(await page.textContent('.stso-found'), /Last with/);
    assert.deepEqual(page.problems, []);
  });

  it('a teacher decides which instruments stay at school', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.click('.stso-open-clubs');
    const box = page.locator('.stso-club-closed');
    await box.waitFor();
    assert.match(await box.textContent(), /Double Bass6Percussion42Tuba4/);
    await box.locator('text=Change this list').click();
    await box.locator('.stso-chip:has-text("Violin")').click();
    await box.locator('.stso-chip:has-text("Tuba")').click();
    assert.equal(await box.locator('.stso-chip[aria-pressed="true"]').count(), 3);
    await box.locator('text=Save this list').click();
    await said(page, 'Saved. These stay at school: Double Bass, Percussion, Violin.');
    await page.click('.stso-logins-back');
    await page.waitForSelector('#todo-decide .todo-warn:has-text("Violin-7 stays at school and is not lent to students. Reject this request.")');
    await page.click('.stso-open-clubs');
    await box.locator('text=Change this list').click();
    for (const name of ['Double Bass', 'Percussion', 'Violin']) await box.locator(`.stso-chip:has-text("${name}")`).click();
    await box.locator('text=Save this list').click();
    await said(page, 'Saved. Students can ask for every instrument now.');
    assert.match(await box.textContent(), /Students can ask for every instrument\./);
    assert.deepEqual(page.problems, []);
  });

  it('the scanner knows about clubs: take back from one, and lend to one', async (t) => {
    const page = await open(t, { width: 390 });
    if (!page) return;
    await page.click('.stso-open-scan');
    await type(page, 'bass 2', 'DoubleBass-2');
    await card(page, 'DoubleBass-2');
    assert.equal(await page.textContent('.stso-found .stso-login-badge'), 'Overdue');
    assert.match(await page.textContent('.stso-found'), /With Chinese Orchestra.*Yeoh Pei Fen collected it on .*For: Concert in the school hall\. Due .*2 days late\./s);
    await page.click('text=Take back DoubleBass-2');
    await said(page, 'DoubleBass-2 is back from Chinese Orchestra. That was everything.');
    assert.match(await page.textContent('.stso-found'), /In the store\. It stays at school\.\s*Students cannot borrow it\. Another club can\./);
    await page.click('text=Lend to a club');
    await page.waitForSelector('.stso-club-lend');
    await page.waitForFunction(() => location.hash === '#club-loans' && !document.querySelector('dialog.stso-scan'));
    assert.deepEqual(await page.locator('.stso-club-picked b').allTextContents(), ['DoubleBass-2']);
    page.once('dialog', (d) => d.accept());
    await page.goBack(); // from the form to the list
    await page.waitForSelector('.stso-clubs-now:has-text("2 instruments are with other clubs now.")');
    await page.goBack(); // and then home
    await page.waitForSelector('dialog.stso-clubs', { state: 'detached' });
    assert.equal(new URL(page.url()).hash, '');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'stso-open stso-open-clubs');
    assert.deepEqual(page.problems, []);
  });

  it('Club loans asks who it is, keeps the form without a connection, and says what is missing', async (t) => {
    const page = await open(t, { width: 390, at: '?who=choose' });
    if (!page) return;
    await page.click('.stso-open-clubs');
    const band = clubCard(page, 'Brass Band');
    await band.locator('button:text-is("Take back")').click();
    await band.locator('button:text-is("Take back 2 instruments")').click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'stso-who');
    await page.selectOption('#stso-who', '3');
    await page.evaluate(() => { window.mockNext = 'network'; });
    await band.locator('button:text-is("Take back 2 instruments")').click();
    await said(page, 'Could not reach the database.');
    await page.evaluate(() => { window.mockNext = (d) => (d.x01 === 'club_list' ? 'network' : null); });
    await band.locator('button:text-is("Take back 2 instruments")').click();
    await said(page, '2 instruments are back from Brass Band. That was everything.'); // also when the list cannot be read again
    await page.evaluate(() => { window.mockNext = null; });
    await page.click('button:text-is("Try again")');
    await clubCard(page, 'Chinese Orchestra').waitFor();
    assert.equal(await band.count(), 0);
    assert.deepEqual(await page.evaluate(() => window.mockLog.filter((d) => d.x01 === 'club_back').map((d) => d.x05)), ['3', '3']);
    await page.click('.stso-logins-back');
    await page.waitForSelector('dialog.stso-clubs', { state: 'detached' });
    await page.evaluate(() => { window.mockNext = (d) => (d.x01.startsWith('club_') ? { ok: false, message: 'Unknown job.' } : null); });
    await page.click('.stso-open-clubs');
    await page.waitForSelector('.stso-clubs .is-error:has-text("18_club_loans.sql")');
    assert.deepEqual(page.problems, []);
  });

  it('the instrument record: the total worth, two papers and an Excel file', async (t) => {
    const page = await open(t);
    if (!page) return;
    const own = items.filter((i) => i.condition !== 'Written Off');
    const total = money(own.reduce((sum, i) => sum + i.price_rm, 0));
    await page.click('.stso-live');
    await page.click('.stso-open-record');
    await page.waitForSelector('.stso-assets-worth');
    assert.equal(new URL(page.url()).hash, '#instrument-record');
    assert.equal(await page.textContent('.stso-assets-worth'), `${total} for ${own.length} instruments`);
    assert.match(await page.textContent('.stso-assets-note'), /2 more are written off: they are on the list, but not counted\./);
    assert.match(await page.textContent('.stso-assets-row:has-text("Cello")'), new RegExp(`Cello 18 instruments ${money(own.filter((i) => i.section === 'Cello').reduce((sum, i) => sum + i.price_rm, 0))}`));

    /** The pages of a paper, as they go to the printer. */
    const paper = async (press) => {
      await page.click(press);
      await page.waitForSelector('.paper-view .is-main:visible');
      const pages = await page.evaluate(() => {
        const copy = document.querySelector('.paper-copy');
        copy.classList.add('is-measured');
        const words = (p) => { const all = []; for (const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); walk.nextNode();) all.push(walk.currentNode.data.trim()); return all.filter(Boolean).join(' '); };
        const all = [...copy.children].map((p) => ({ text: words(p), codes: [...p.querySelectorAll('.is-record td:nth-child(2) b')].map((b) => b.textContent),
          fits: p.scrollHeight <= Math.ceil(p.clientHeight) && p.scrollWidth <= p.clientWidth && [...p.querySelectorAll('td, th')].every((x) => x.scrollWidth <= x.clientWidth + 1) }));
        copy.classList.remove('is-measured');
        return all;
      });
      const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
      assert.equal((pdf.match(/\/Type\s*\/Page\b/g) || []).length, pages.length, 'one sheet for each page');
      await page.click('.paper-view button:text-is("Close")');
      assert.ok(pages.every((p) => p.fits), 'every page fits, and no word is cut off');
      for (const p of pages) assert.doesNotMatch(p.text, /undefined|null|NaN|false/);
      return pages;
    };
    const record = await paper('text=Print the record');
    assert.match(record[0].text, new RegExp(`Rekod Alat Muzik Instrument Record.*Jumlah alat muzik Instruments ${own.length} .*Jumlah semua, ${own.length} alat muzik Total, ${own.length} instruments ${total}`));
    assert.match(record[0].text, /Dibayar oleh Paid for by STSO PIBG Hadiah Gift Belum dicatat Not noted/);
    assert.match(record[0].text, /Disediakan oleh Setiausaha.*Disemak oleh Ketua Guru Penasihat.*Disahkan oleh Penolong Kanan Kokurikulum/);
    assert.deepEqual(record.flatMap((p) => p.codes).sort(), items.map((i) => i.code).sort(), 'every instrument is on it, once');
    assert.deepEqual(record.at(-1).codes.slice(-2), ['Violin-5', 'Violin-8'], 'what is written off comes last');
    record.forEach((p, k) => assert.match(p.text, new RegExp(`muka surat / page ${k + 1} of ${record.length}`)));

    const year = Number(today().slice(0, 4));
    await page.selectOption('.stso-assets-papers select', String(year - 1));
    const [form, ...more] = await paper('text=Print the form');
    assert.equal(more.length, 0);
    assert.match(form.text, new RegExp(`Lampiran 19 SENARAI STOK & INVENTORI TAHUN ${year - 1} BAHAGIAN : BILIK LOKASI : `));
    assert.match(form.text, /1\. Violin 37 .* LP Concert Conga 2 .*Setiausaha, Orkestra Simfoni SMJK Sam Tet, Ipoh/);
    assert.doesNotMatch(form.text, /RM/, 'the form has no prices');

    const [file] = await Promise.all([page.waitForEvent('download'), page.click('text=Save as Excel')]);
    assert.equal(file.suggestedFilename(), `STSO-instrument-record-${today()}.xlsx`);
    await page.waitForSelector('text=Saved in your downloads');
    await page.goBack();
    await page.waitForSelector('dialog.stso-assets', { state: 'detached' });
    assert.ok(await page.evaluate(() => document.activeElement.matches('.stso-open-record')), 'back where it began');
    assert.deepEqual(page.problems, []);
  });

  it('a teacher writes down who paid, for many instruments at once', async (t) => {
    const page = await open(t, { width: 390, at: '?who=choose' });
    if (!page) return;
    await page.click('text=All Records');
    await page.click('text=Every instrument and the total worth');
    await page.waitForSelector('.stso-assets-paid:has-text("STSO 17, PIBG 4, Gift 1, not noted 169.")');
    assert.match(await page.textContent('.stso-assets-paid'), /asset officer.*KEW\.PA/);
    await page.click('text=Fill in the rest');
    assert.equal(await page.isDisabled('text=Write who paid'), true, 'nothing is ticked yet');
    await page.click('.stso-tick:has-text("All 169 instruments")');
    await page.waitForSelector('.stso-bulk-note:text-is("169 instruments ticked")');
    await page.click('.stso-tick:has-text("Tuba-1")');
    await page.waitForSelector('.stso-bulk-note:text-is("168 instruments ticked")');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.stso-tick.is-all input')].filter((x) => x.indeterminate).map((x) => x.parentNode.textContent)), ['All 169 instruments', 'All 4, Tuba']);
    await page.click('text=Write who paid');
    const problem = () => page.textContent('.stso-assets-form .is-error');
    const save = page.locator('.stso-assets-form .is-wide');
    assert.equal(await save.textContent(), 'Save for 168 instruments');
    await save.click();
    assert.equal(await problem(), 'Choose who paid, or type the year.');
    await page.click('.stso-choice label:has-text("PIBG")');
    await page.fill('.stso-assets-form input[inputmode="numeric"]', '19');
    await save.click();
    assert.match(await problem(), /^Type the year with four digits, from 1950 to \d{4}\.$/);
    await page.fill('.stso-assets-form input[inputmode="numeric"]', '2019');
    await save.click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'stso-who', 'the record needs a name');
    await page.selectOption('#stso-who', '3');
    await page.evaluate(() => { window.mockNext = 'network'; });
    await save.click();
    await said(page, 'Could not reach the database.');
    await page.click('.stso-assets-form button:text-is("Try again")');
    await said(page, 'Saved for 168 instruments.');
    assert.equal(await page.textContent('.stso-assets h2'), 'Not noted yet', 'the same list, with what is left');
    assert.deepEqual(await page.locator('.stso-assets-item b').allTextContents(), ['Tuba-1']);
    const sent = await page.evaluate(() => window.mockLog.findLast((d) => d.x01 === 'asset_note'));
    assert.deepEqual([sent.x03.split(',').length, sent.x04, sent.x05, sent.x06], [168, 'PIBG', '3', '2019']);
    await page.click('.stso-tick:has-text("Tuba-1")');
    await page.click('text=Write who paid');
    assert.equal(await page.textContent('.stso-assets h2'), 'Who paid for Tuba-1?');
    await page.click('.stso-choice label:has-text("Government")');
    await page.click('text=Save for Tuba-1');
    await said(page, 'Saved for Tuba-1.');
    await page.waitForSelector('.stso-assets-paid:has-text("STSO 17, PIBG 172, Government 1, Gift 1.")'); // nothing is left, so the first page
    assert.equal(await page.locator('text=Fill in the rest').count(), 0);

    // One section, where something is known already; the browser's Back goes one step at a time
    await page.click('.stso-assets-row:has-text("Cello")');
    assert.match(await page.textContent('.stso-assets-item:has(b:text-is("Cello-1"))'), /Endpin loose, check before the next loan\. Paid for by PIBG, 2019/);
    await page.click('.stso-tick:has(b:text-is("Cello-1"))');
    await page.click('text=Write who paid');
    assert.equal(await page.locator('.stso-choice input:checked').getAttribute('value'), 'PIBG');
    assert.equal(await page.inputValue('.stso-assets-form input[inputmode="numeric"]'), '2019');
    await page.goBack();
    await page.waitForSelector('.stso-assets h2:text-is("Cello")');
    await page.goBack();
    await page.waitForSelector('.stso-assets-worth');
    assert.deepEqual(page.problems, []);
  });

  it('Instrument record says what is missing', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.evaluate(() => { window.mockNext = (d) => (/^(asset|store)_/.test(d.x01) ? { ok: false, message: 'Unknown job.' } : null); });
    await page.click('text=All Records');
    await page.click('text=Every instrument and the total worth');
    await page.waitForSelector('.stso-assets .is-error:has-text("20_instrument_record.sql")');
    await page.click('.stso-logins-back');
    await page.waitForSelector('dialog.stso-assets', { state: 'detached' });
    // Without stock checks (sql/16) the record still works
    await page.evaluate(() => { window.mockNext = (d) => (d.x01.startsWith('store_') ? { ok: false, message: 'Unknown job.' } : null); });
    await page.click('text=All Records');
    await page.click('text=Every instrument and the total worth');
    await page.waitForSelector('.stso-assets-worth');
    assert.deepEqual(page.problems, []);
  });

  it('a DuitNow receipt can be looked at, and recorded as paid', async (t) => {
    const page = await open(t);
    if (!page) return;
    page.on('dialog', (d) => { page.asked = d.message(); d.accept(); });
    await tab(page, 'Record Payment');
    await page.click('#todo-pay .todo-card:has-text("Vanessa Lim") button:text-is("View receipt")');
    const receipt = page.locator('.stso-receipt-modal');
    await receipt.locator('img:visible').waitFor();
    await receipt.locator('button:text-is("Verify & Mark paid")').click();
    await done(page, 'Payment recorded.');
    assert.match(page.asked, /^Confirmed RM 20 in the STSO account for request 36\?$/);
    await page.waitForFunction(() => document.querySelector('#todo-pay .todo-n').textContent === '3');
    assert.deepEqual(page.problems, []);
  });

  it('a card shows both signatures in words, with the slip to print behind it', async (t) => {
    const page = await open(t, { width: 390 });
    if (!page) return;
    await page.waitForSelector('.stso-signed');
    const signed = (list, id) => cardOf(page, list, id).locator('.stso-signed');
    const [drawn, typed, adult] = [41, 42, 43].map((id) => signed('decide', id));
    const sent = when(request(41).request);
    assert.equal(await drawn.locator('svg.stso-ink path').count(), 1);
    assert.match(await drawn.textContent(), new RegExp(`Signed on the website ${sent}, 16:20.*Mother signed too\\. Chan Siew Ling, ${sent}, 16:24`));
    assert.equal(await typed.locator('svg').count(), 0);
    assert.match(await typed.textContent(), /Signed by typing their name.*No parent or guardian has signed yet/);
    assert.match(await adult.textContent(), /No parent needed\. They say they are 18 or older/);
    assert.match(await signed('handover', 39).textContent(), /No parent or guardian has signed yet\. Print the slip and have one sign it before the instrument leaves/);
    assert.match(await signed('handover', 38).textContent(), /Not signed on the website\. Print the slip and have it signed/);

    await drawn.locator('button').click();
    const slip = page.locator('dialog.paper-view');
    const [front, back] = [slip.locator('.paper').first(), slip.locator('.paper').last()];
    await slip.locator('button:text-is("Print")').waitFor();
    assert.match(await front.textContent(), /Sam Tet Symphony Orchestra.*5, Jalan Gereja, 30300 Ipoh.*STSO41.*Lim Jia Hui.*5 Bestari.*Violin-7/s);
    assert.match(await back.textContent(), /Perjanjian Peminjaman Instrumen.*Instrument Loan Agreement.*MESTI membayar.*MUST pay/s);
    assert.equal(await front.locator('.paper-signs svg').count(), 2, 'both drawings');
    const [box, close] = [await slip.boundingBox(), await slip.locator('button:text-is("Close")').boundingBox()];
    assert.ok(box.x >= 0 && box.x + box.width <= 390 && close.y >= 0 && close.y + close.height <= 900, 'the slip fits the phone, and Close is in view');
    await slip.locator('button:text-is("Print")').click();
    const printed = await page.waitForFunction(() => window.printed);
    const pages = await printed.jsonValue();
    assert.equal(pages.length, 2, 'the slip, and the agreement');
    assert.match(pages[0], /Lim Jia Hui/);
    await slip.locator('button:text-is("Close")').click();
    await slip.waitFor({ state: 'detached' });
    assert.equal(await page.locator('.paper-copy').count(), 0, 'nothing is left behind');

    await tab(page, 'Hand Over');
    await signed('handover', 38).locator('button:text-is("Print the slip to sign")').click();
    await slip.locator('.paper-say:has-text("Still to sign on paper: the student and a parent or guardian.")').waitFor();
    assert.deepEqual(page.problems, []);
  });

  it('scanning a label opens its instrument, and hands it over', async (t) => {
    const page = await open(t, { width: 390, height: 844, sees: labelUrl('Flute-2') });
    if (!page) return;
    await page.click('.stso-open-scan');
    await card(page, 'Flute-2');
    assert.equal(await page.textContent('.stso-found .stso-login-badge'), 'To collect');
    assert.equal(new URL(page.url()).hash, '#scan');
    await page.waitForSelector('.stso-found .stso-ink');
    assert.deepEqual(await hot(page), ['Hand over to Wong Jia Le']);
    await page.click('.stso-found .stso-view-proof');
    await page.waitForSelector('.paper-view .paper');
    await page.goBack(); // closes only the slip
    await page.waitForSelector('.paper-view', { state: 'detached' });
    assert.equal(await page.locator('dialog.stso-scan[open]').count(), 1, 'the scanner is still there');
    assert.equal(new URL(page.url()).hash, '#scan');
    await page.click('text=Hand over to Wong Jia Le');
    await said(page, 'Flute-2 handed over.');
    assert.equal(await page.textContent('.stso-found .stso-login-badge'), 'On loan');
    assert.deepEqual(await hot(page), ['Scan the next label'], 'a second tap cannot take it back');
    const { x01, x02, x03 } = await page.evaluate(() => window.mockLog.find((d) => d.x01 === 'handover'));
    assert.deepEqual([x01, x02, x03], ['handover', '39', 'Flute-2'], 'the same job as on the To do list');

    await page.goBack(); // the phone's Back button
    await page.waitForSelector('dialog.stso-scan', { state: 'detached' });
    assert.equal(await page.evaluate(() => window.streams.length > 0 && window.streams.every((s) => s.getTracks().every((k) => k.readyState === 'ended'))), true, 'the camera is off');
    await page.waitForFunction(() => document.querySelector('#todo-handover .todo-n').textContent === '1'); // the list behind it is up to date
    assert.deepEqual(page.problems, []);
  });

  it('says so when the label is not ours', async (t) => {
    const page = await open(t, { width: 390, sees: 'WIFI:S:canteen;T:WPA;P:nasi-lemak;;' });
    if (!page) return;
    await page.click('.stso-open-scan');
    await page.waitForSelector('.stso-cam-say:has-text("This is not an STSO label. It says: WIFI:S:canteen")');
    assert.equal(await page.locator('.stso-found').count(), 0);
    assert.deepEqual(await page.evaluate(() => window.mockLog.map((d) => d.x01).filter((x) => x === 'store_find')), [], 'nothing is asked of the database');
  });

  it('works without a camera: take back, report damage, repair', async (t) => {
    const page = await open(t, { width: 390, at: '#scan' }); // a bookmark opens it
    if (!page) return;
    await page.waitForSelector('.stso-cam.is-off');
    assert.match(await page.textContent('.stso-cam-say'), /type the code below/i);
    await type(page, 'trumpet1', 'Trumpet-1');
    await card(page, 'Trumpet-1');
    assert.match(await page.textContent('.stso-found'), /With Muhammad Haziq bin Rahman, 4 Dedikasi.*[1-9]\d* days? late/s);

    await page.check('.stso-choice input[value="Damaged"]');
    await page.click('text=Take back Trumpet-1');
    assert.equal(await page.textContent('.stso-found .is-error'), 'Write what is wrong with it.');
    assert.equal(await page.evaluate(() => window.mockLog.some((d) => d.x01 === 'return')), false);
    await page.fill('.stso-found-job .stso-logins-field input', 'Second valve sticks');
    await page.click('text=Take back Trumpet-1');
    await said(page, 'Trumpet-1 returned.');
    assert.equal(await page.textContent('.stso-found .stso-login-badge'), 'Damaged');
    assert.match(await page.textContent('.stso-found'), /Second valve sticks.*Reported .* by Tan Mei Ling/s);
    assert.deepEqual(await hot(page), ['Scan the next label']);

    await page.click('summary:text-is("It is repaired")');
    const cost = page.locator('.stso-logins-field:has-text("Cost in RM") input');
    await cost.fill('about 40');
    await page.click('text=Mark as repaired');
    assert.match(await page.textContent('.stso-found .is-error'), /Type the cost as a number/);
    await cost.fill('RM 45.50');
    await page.click('text=Mark as repaired');
    await said(page, 'Trumpet-1 is repaired and can be lent again.');
    assert.equal(await page.evaluate(() => window.mockLog.find((d) => d.x01 === 'store_fixed').x07), '45.50');

    await page.click('.stso-scan-tab:text-is("Repairs")');
    await page.waitForSelector('.stso-year');
    await page.click('.stso-row >> nth=0');
    await page.waitForSelector('.stso-found .stso-login-badge:text-is("Damaged")');
    assert.deepEqual(await hot(page), ['Mark as repaired'], 'opened from the list, its job is right there');

    await page.click('text=Scan the next label');
    await type(page, 'violin 4', 'Violin-4');
    await card(page, 'Violin-4');
    await page.click('summary:text-is("Report damage")');
    await page.click('.stso-found button:text-is("A string is missing")');
    await page.click('text=Report the damage');
    await said(page, 'Damage reported for Violin-4.');
    assert.deepEqual(page.problems, []);
  });

  it('counts the store: ticks, a surprise, a lost signal, and the report', async (t) => {
    const page = await open(t, { width: 390 });
    if (!page) return;
    page.on('dialog', (d) => { page.asked = d.message(); d.accept(); });
    await page.click('.stso-open-scan');
    await page.click('.stso-scan-tab:text-is("Stock check")');
    await page.click('text=Start a stock check');
    await page.waitForSelector('.stso-count');
    const sum = () => page.textContent('.stso-logins-count');
    const list = (name) => page.locator('.stso-count details', { has: page.locator(`summary:has-text("${name}")`) });
    const [, inStore] = (await sum()).match(/^0 of (\d+)/).map(Number);

    await list('Still to find').locator('.stso-chip >> nth=0').click();
    assert.match(await page.textContent('.stso-saw'), /counted\.$/);
    assert.match(await sum(), new RegExp(`^1 of ${inStore}`));
    await type(page, 'viola 2', 'Viola-2');
    assert.match(await page.textContent('.stso-saw'), /Viola-2 is here, but the record says Lim Jia Hui has it/);
    await page.waitForFunction(() => window.mockLog.some((d) => d.x01 === 'store_check_tick' && d.x03.includes('Viola-2')));

    // It really is back: take it back from here, then go on counting.
    await page.click('text=Open Viola-2');
    await card(page, 'Viola-2');
    await page.click('text=Take back Viola-2');
    await said(page, 'Viola-2 returned.');
    await page.click('text=Back to the stock check');
    await page.waitForSelector('.stso-count');
    assert.match(await sum(), new RegExp(`^2 of ${inStore + 1}`));
    assert.equal(await list('Here, but recorded as lent').count(), 0);

    // No signal in the store room: the tick waits on the phone.
    await page.evaluate(() => { window.mockNext = 'network'; });
    await list('Still to find').locator('.stso-chip >> nth=0').click();
    await page.waitForSelector('text=1 is waiting to be saved. Keep this page open.');
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('stso-check'))).codes.length, 1);
    await page.click('text=Finish the stock check');
    await said(page, 'still waiting to be saved');
    await page.waitForFunction(() => localStorage.getItem('stso-check') === null, null, { timeout: 9000 });

    await page.click('text=Finish the stock check');
    await page.waitForSelector('.stso-report');
    assert.match(page.asked, new RegExp(`^${inStore + 1 - 3} instruments are not counted yet`));
    const report = await page.innerText('.stso-report');
    assert.match(report, new RegExp(`3 of ${inStore + 1} found in the store, 5 lent out`)); // two students and two clubs
    assert.match(report, /By condition/);
    await page.click('text=Print the report');
    await page.click('.paper-view button:text-is("Print")');
    const printed = await page.waitForFunction(() => window.printed);
    assert.match((await printed.jsonValue())[0], /Sam Tet Symphony Orchestra.*5, Jalan Gereja.*Stock check.*Not found/s);
    await page.click('.paper-view button:text-is("Close")');
    await page.click('text=Back to stock checks');
    await page.waitForSelector('.stso-past-row');
    assert.deepEqual(page.problems, []);
  });

  it('an account that is not on the Teachers list says who it is first', async (t) => {
    const page = await open(t, { width: 390, at: '?who=choose' });
    if (!page) return;
    await cardOf(page, 'decide', 41).locator('[data-todo="approve"]').click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'todo-teacher', 'the To do list asks too');
    assert.equal(await page.evaluate(() => window.mockLog.some((d) => ['approve', 'sign_approve'].includes(d.x01)) || !!document.querySelector('.stso-sign')), false);
    await page.click('.stso-open-scan');
    await page.click('.stso-scan-tab:text-is("Stock check")');
    await page.click('text=Start a stock check');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'stso-who');
    assert.equal(await page.evaluate(() => window.mockLog.some((d) => d.x01 === 'store_check_start')), false);
    await page.selectOption('#stso-who', '3');
    assert.equal(await page.inputValue('#todo-teacher'), '3', 'the To do list knows too');
    await page.click('text=Start a stock check');
    await page.waitForSelector('.stso-count');
    assert.equal(await page.evaluate(() => window.mockLog.find((d) => d.x01 === 'store_check_start').x05), '3');
  });

  it('says what is missing when the database does not have the scanner\'s part yet', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.click('.stso-open-scan');
    await page.fill('.stso-type input', 'violin'); // before the list of codes has arrived
    await page.waitForSelector('.stso-type-list button');
    await page.evaluate(() => { window.mockNext = { ok: false, message: 'Unknown job.' }; });
    await page.click('.stso-scan-tab:text-is("Repairs")');
    await page.waitForSelector('.stso-scan .is-error:has-text("16_store_checks.sql")');
  });

  /** Every screen of the scanner, one after another. look runs on each. */
  async function tour(page, look) {
    await page.click('.stso-open-scan');
    await page.waitForSelector('.stso-cam.is-off');
    await look('no camera');
    await type(page, 'flute 2', 'Flute-2');
    await page.waitForSelector('.stso-found .stso-signed');
    await look('to collect');
    await page.click('text=Scan the next label');
    await type(page, 'trumpet 1', 'Trumpet-1');
    await card(page, 'Trumpet-1');
    await look('late');
    await page.click('.stso-scan-tab:text-is("Repairs")');
    await page.waitForSelector('.stso-row');
    await look('repairs');
    await page.click('.stso-row >> nth=0');
    await page.waitForSelector('text=Mark as repaired');
    await look('damaged');
    await page.click('.stso-scan-tab:text-is("Stock check")');
    await page.waitForSelector('text=Start a stock check');
    await look('before a stock check');
    await page.click('text=Start a stock check');
    await page.waitForSelector('.stso-count');
    await look('stock check');
    page.once('dialog', (d) => d.accept());
    await page.click('text=Finish the stock check');
    await page.waitForSelector('.stso-report');
    await look('report');
  }

  for (const [width, large] of [[390, false], [360, true], [1280, false]]) {
    it(`the scanner is easy to read and to press (${width}px${large ? ', Bigger Text' : ''})`, async (t) => {
      const page = await open(t, { width, large });
      if (!page) return;
      await tour(page, async (where) => {
        const { small, tiny } = await measure(page);
        assert.deepEqual(small, [], `text under 16px: ${where}`);
        assert.deepEqual(tiny, [], `controls under 44px tall: ${where}`);
        assert.ok(await page.evaluate(() => { const d = document.querySelector('.stso-scan'); return d.scrollWidth <= d.clientWidth; }), `nothing sticks out sideways: ${where}`);
      });
      assert.deepEqual(page.problems, []);
    });
  }

  for (const scheme of ['light', 'dark']) {
    it(`passes an axe WCAG 2.2 AA scan (${scheme})`, async (t) => {
      if (!axePath) { if (process.env.CI) throw new Error('axe-core is not installed'); t.skip('axe-core is not installed'); return; }
      const page = await open(t, { scheme });
      if (!page) return;
      await page.addScriptTag({ path: axePath });
      const scan = () => page.evaluate(async () => {
        // With reduced motion every change is a very short transition. Two frames later it is over, also on a busy computer.
        await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
        const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
        return r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`);
      });
      assert.deepEqual(await scan(), [], 'home');
      await cardOf(page, 'decide', 41).locator('[data-todo="approve"]').click();
      await signing(page).waitFor();
      assert.deepEqual(await scan(), [], 'signing');
      await draw(page);
      assert.deepEqual(await scan(), [], 'signed');
      await signing(page).locator('button:text-is("Type my name instead")').click();
      await signIt(page);
      assert.deepEqual(await scan(), [], 'signing by typing');
      await signing(page).locator('button:text-is("Cancel")').click();
      await page.click('.stso-open-slips');
      await page.waitForSelector('.stso-slip-row');
      assert.deepEqual(await scan(), [], 'Loan slips');
      await page.click('.stso-logins-back');
      await page.waitForFunction(() => location.hash === '' && !document.querySelector('dialog.stso-records'));
      await clubTour(page, async (where) => assert.deepEqual(await scan(), [], where));
      await recordTour(page, async (where) => {
        await page.addScriptTag({ path: axePath });
        assert.deepEqual(await scan(), [], where);
      });
      await page.goto('about:blank');
      await page.goto(url);
      await page.addScriptTag({ path: axePath });
      await page.click('.stso-open-logins');
      await page.waitForSelector('.stso-login-card');
      assert.deepEqual(await scan(), [], 'Student logins');
      await page.click('.stso-logins-back');
      await page.waitForFunction(() => location.hash === '' && !document.querySelector('dialog.stso-logins'));
      await tour(page, async (where) => assert.deepEqual(await scan(), [], `scanner: ${where}`));
    });
  }
});
