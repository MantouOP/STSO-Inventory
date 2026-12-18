// Browser tests of the student website in demo mode (web/js/demo.js): the
// whole site runs on made-up data, with no Oracle and no network.
//
//   node --test tests/*.mjs
//
// Needs Playwright with Chromium (npm install, then npx playwright install chromium).
// Without them these tests are skipped with a note. The accessibility scan
// also needs axe-core (in package.json). CI installs all three.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './support/serve.mjs';

const require = createRequire(import.meta.url);
const LIVE = 'https://stso-inventory.vercel.app';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

let chromium = null;
let axePath = null;
try { ({ chromium } = require('playwright')); } catch { /* skipped below */ }
try { axePath = require.resolve('axe-core/axe.min.js'); } catch { /* scan skipped below */ }

describe('student website in demo mode', () => {
  let server;
  let base;
  let browser = null;
  let why = chromium ? null : 'Playwright is not installed';

  before(async () => {
    server = await serve();
    base = `http://127.0.0.1:${server.address().port}`;
    if (!chromium) return;
    try { browser = await chromium.launch(); } catch (err) { why = `Chromium did not start: ${err.message.split('\n')[0]}`; }
  });
  after(async () => {
    if (browser) await browser.close();
    if (server) server.close();
  });

  /** A phone-sized page that records console problems and any call to Oracle. */
  async function open(t, { scheme = 'light', width = 390 } = {}) {
    if (!browser) { t.skip(why); return null; }
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, colorScheme: scheme, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    page.problems = [];
    page.oracle = [];
    page.on('console', (m) => { if (['error', 'assert'].includes(m.type())) page.problems.push(`${m.type()}: ${m.text()}`); });
    page.on('pageerror', (e) => page.problems.push(`pageerror: ${e.message}`));
    await ctx.route('https://oracleapex.com/**', (r) => { page.oracle.push(r.request().url()); return r.abort(); });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' })); // system fonts, no network
    t.after(() => ctx.close());
    return page;
  }

  async function signInAs(page, i) {
    await page.goto(`${base}/?demo#/`);
    await page.click(`[data-action="demo-fill"][data-i="${i}"]`);
    await page.click('#l-submit');
    await page.waitForFunction(() => !document.body.classList.contains('gate') || document.querySelector('#pw-h'));
  }

  async function myRequests(page) {
    await page.goto(`${base}/?demo#/my-request`);
    await page.waitForSelector('.req-card, .empty-state', { state: 'attached' }); // earlier requests sit in a closed <details>
    return page.locator('.req-state').allTextContents();
  }

  const clean = (page) => {
    assert.deepEqual(page.problems, [], 'no console errors or failed checks');
    assert.deepEqual(page.oracle, [], 'nothing was sent to Oracle');
  };

  it('never turns on at the real site address', async (t) => {
    const page = await open(t);
    if (!page) return;
    const asked = [];
    await page.context().route(`${LIVE}/**`, async (r) => {
      const u = new URL(r.request().url());
      asked.push(u.pathname);
      const res = await fetch(base + u.pathname);
      await r.fulfill({ status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'text/plain' }, body: Buffer.from(await res.arrayBuffer()) });
    });
    await page.goto(`${LIVE}/?demo#/`);
    await page.waitForSelector('#login-h');
    assert.equal(await page.locator('#demo-bar, .demo-accounts').count(), 0);
    assert.ok(!asked.includes('/js/demo.js'), 'demo.js is never downloaded on the real site');
  });

  it('shows the demo strip and the sample accounts', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.goto(`${base}/?demo#/`);
    await page.waitForSelector('#demo-bar');
    assert.equal(await page.locator('.demo-accounts [data-action="demo-fill"]').count(), 3);
    clean(page);
  });

  it('a student signs in and sees only their own requests', async (t) => {
    const page = await open(t);
    if (!page) return;
    await signInAs(page, 0);
    const states = await myRequests(page);
    assert.deepEqual(states, ['Please return it now', 'Returned. Thank you!']);
    assert.match(await page.textContent('.duitnow-sum'), /Pay RM\s?10/);
    assert.equal(await page.locator('#top-nav a[data-route="committee"]').count(), 0, 'no Committee link for an ordinary member');
    await page.goto(`${base}/?demo#/committee`);
    await page.waitForFunction(() => document.querySelector('#view').dataset.page === 'home');
    clean(page);
  });

  it('a new student must choose a password before anything else', async (t) => {
    const page = await open(t);
    if (!page) return;
    await signInAs(page, 2);
    assert.equal(await page.textContent('#pw-h'), 'Choose your password');
    await page.goto(`${base}/?demo#/borrow`);
    await page.waitForSelector('#pw-h');
    await page.fill('#p-new', 'Cello-at-dawn-2027');
    await page.fill('#p-again', 'Cello-at-dawn-2027');
    await page.click('#p-submit');
    await page.waitForFunction(() => !document.body.classList.contains('gate'));
    assert.match(await page.textContent('#toast'), /new password is saved/);
    clean(page);
  });

  it('five wrong passwords lock the account and show a countdown', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.goto(`${base}/?demo#/`);
    await page.fill('#l-email', 'm-1004@moe-dl.edu.my');
    for (let k = 1; k <= 5; k += 1) {
      await page.fill('#l-pw', `wrong-${k}`);
      await page.click('#l-submit');
      await page.waitForSelector(k < 5 ? '#l-status:has-text("wrong")' : '#lock-time');
    }
    assert.match(await page.textContent('#lock-time'), /^0?[01]:\d\d$/);
    assert.ok(await page.locator('#l-submit').isDisabled());
    clean(page);
  });

  it('an expired temporary password says what to do', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.goto(`${base}/?demo#/`);
    await page.fill('#l-email', 'm-1030@moe-dl.edu.my');
    await page.fill('#l-pw', 'zzzz-2222');
    await page.click('#l-submit');
    await page.waitForSelector('#l-status');
    assert.match(await page.textContent('#l-status'), /expired.*teacher/i);
    clean(page);
  });

  it('borrow, approval, collection and a DuitNow receipt, end to end', async (t) => {
    const page = await open(t);
    if (!page) return;
    await signInAs(page, 0);
    await page.goto(`${base}/?demo#/borrow`);
    await page.click('.pick[data-action="pick"]');
    const code = await page.getAttribute('.pick.on', 'data-code');
    await page.click('.wizard-nav button[type="submit"]');
    await page.click('.month[data-action="due"]');
    await page.click('.wizard-nav button[type="submit"]');
    await page.click('.wizard-nav button[type="submit"]');
    await page.waitForSelector('#sent-h');
    assert.match(await page.textContent('.sent .lead'), new RegExp(code));

    await myRequests(page);
    await page.waitForSelector('.req-card:first-of-type .req-state:has-text("Waiting for a teacher")'); // My Request reloads on entry
    await page.click('[data-demo="step"]');
    await page.waitForSelector('.req-state:has-text("Approved")');

    await page.click('.duitnow-sum');
    const file = page.locator('input[type="file"][id^="proof-file-"]').first();
    await file.setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: PNG });
    await page.click('[data-action="upload-proof"]');
    await page.waitForSelector('text=Receipt uploaded');

    await page.click('[data-demo="step"]'); // the teacher checks the receipt
    await page.waitForSelector('.req-paid');
    await page.click('[data-demo="step"]'); // collected
    await page.waitForSelector(`.req-card:first-of-type .req-state:has-text("You have this instrument")`);
    clean(page);
  });

  it('the committee page is there for committee members', async (t) => {
    const page = await open(t);
    if (!page) return;
    await signInAs(page, 1);
    assert.equal(await page.locator('#top-nav a[data-route="committee"]').count(), 1);
    await page.goto(`${base}/?demo#/committee`);
    await page.waitForFunction(() => document.querySelector('#view').dataset.page === 'committee');
    clean(page);
  });

  it('Reset demo signs out and puts the sample data back', async (t) => {
    const page = await open(t);
    if (!page) return;
    await signInAs(page, 0);
    await page.click('[data-demo="step"]'); // returns the overdue trumpet
    assert.deepEqual(await myRequests(page), ['Returned. Thank you!', 'Returned. Thank you!']);
    await page.click('[data-demo="reset"]');
    await page.waitForSelector('#login-h');
    await signInAs(page, 0);
    assert.deepEqual(await myRequests(page), ['Please return it now', 'Returned. Thank you!']);
    clean(page);
  });

  describe('accessibility (axe-core, WCAG 2.2 AA)', () => {
    const PAGES = [
      ['sign in', null, '#/'],
      ['home', 0, '#/'],
      ['instruments', 0, '#/instruments'],
      ['borrow', 0, '#/borrow'],
      ['my request', 0, '#/my-request'],
      ['committee', 1, '#/committee'],
    ];
    for (const scheme of ['light', 'dark']) {
      for (const [name, who, hash] of PAGES) {
        it(`${name}, ${scheme} theme: no serious or critical problems`, async (t) => {
          if (!axePath) { t.skip('axe-core is not installed'); return; }
          const page = await open(t, { scheme });
          if (!page) return;
          if (who !== null) await signInAs(page, who);
          await page.goto(`${base}/?demo${hash}`);
          await page.waitForFunction(() => !document.querySelector('#view .skeleton, #view [aria-busy="true"]'));
          await page.waitForTimeout(300);
          await page.addScriptTag({ path: axePath });
          const found = await page.evaluate(async () => {
            const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
            return r.violations.filter((v) => ['serious', 'critical'].includes(v.impact))
              .map((v) => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
          });
          assert.deepEqual(found, []);
        });
      }
    }
  });
});
