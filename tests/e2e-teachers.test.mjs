// Browser tests of the teachers' app styling and script (apex/stso.css,
// apex/stso-teachers.js) on a test copy of APEX page 1 (tests/teachers/),
// with a fake apex.server.process. No Oracle, no APEX, made-up names.
//
//   node --test tests/*.mjs
//
// Checks what matters to teachers around 60: no text under 16px, buttons at
// least 44px tall, Approve readable in every state, Student logins as a
// full-screen view that the Back button closes, errors above their field,
// and an axe WCAG 2.2 AA scan. Skipped with a note without Playwright.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve, REPO } from './support/serve.mjs';

const require = createRequire(import.meta.url);
let chromium = null;
let axePath = null;
try { ({ chromium } = require('playwright')); } catch { /* skipped below */ }
try { axePath = require.resolve('axe-core/axe.min.js'); } catch { /* scan skipped below */ }

/** Text this script and stso.css draw, plus the to-do list from sql/10. */
const OURS = '.stso-jobs, .todo, .stso-theme-picker, .stso-size, .stso-logins, .t-Header-logo-link';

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

  async function open(t, { width = 1280, height = 900, scheme = 'light', large = false } = {}) {
    if (!browser) { if (process.env.CI) throw new Error(why); t.skip(why); return null; }
    const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    const page = await ctx.newPage();
    page.problems = [];
    page.on('pageerror', (e) => page.problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') page.problems.push(m.text()); });
    if (large) await page.addInitScript(() => localStorage.setItem('stso-teachers-large', 'true'));
    t.after(() => ctx.close());
    await page.goto(url);
    await page.waitForSelector('.stso-open-logins');
    return page;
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
      const { small, tiny } = await measure(page);
      assert.deepEqual(small, [], 'text under 16px');
      assert.deepEqual(tiny, [], 'controls under 44px tall');
      assert.deepEqual(page.problems, []);
    });
  }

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
    assert.equal(await page.evaluate(() => document.activeElement.className), 'stso-open-logins', 'focus goes back to where it was');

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
      await page.click('.stso-open-logins');
      await page.waitForSelector('.stso-login-card');
      assert.deepEqual(await scan(), [], 'Student logins');
    });
  }
});
