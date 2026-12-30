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
import { readFileSync } from 'node:fs';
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
  async function open(t, { scheme = 'light', width = 390, motion = 'reduce' } = {}) {
    if (!browser) { if (process.env.CI) throw new Error(why); t.skip(why); return null; }
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, colorScheme: scheme, reducedMotion: motion });
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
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

  /** From an empty borrowing form to its last step. Gives the instrument's code. */
  async function toSign(page, want) {
    await page.goto(`${base}/?demo#/borrow`);
    await page.click(want ? `.pick[data-code="${want}"]` : '.pick[data-action="pick"]');
    const code = await page.getAttribute('.pick.on', 'data-code');
    await page.click('.wizard-nav button[type="submit"]');
    await page.click('.month[data-action="due"]');
    await page.click('.wizard-nav button[type="submit"]');
    await page.waitForSelector('#sign-pad');
    return code;
  }

  /** Opens the slip of the request that was just sent. My Request shows the old list until its answer is in. */
  async function openSlip(page) {
    await myRequests(page);
    await page.waitForSelector('.req-card:first-of-type .req-state:has-text("Waiting for a teacher")');
    await page.click('.req-card:first-of-type [data-action="slip"]');
    await page.waitForSelector('.paper-view .paper');
    return page.textContent('.paper-view .paper-pages');
  }

  /** Draws a signature in the box, as a finger would. */
  async function sign(page, box = '#sign-pad') {
    const pad = page.locator(box);
    await pad.scrollIntoViewIfNeeded();
    const place = await pad.boundingBox();
    const at = (t) => [place.x + place.width * (0.15 + t * 0.6), place.y + place.height * (0.5 - Math.sin(t * 14) * 0.25 * (1 - t * 0.5))];
    await page.mouse.move(...at(0));
    await page.mouse.down();
    for (let i = 1; i <= 24; i += 1) await page.mouse.move(...at(i / 24));
    await page.mouse.up();
  }

  /** The last step of the form: the student signs, and says who signs with them. */
  async function signFor(page, parent = 'later') {
    await sign(page);
    await page.check('#sign-agree');
    await page.check(`#parent-when-${parent}`);
  }

  /** Fills in the whole form and sends it. Gives the instrument's code. */
  async function ask(page, want) {
    const code = await toSign(page, want);
    await signFor(page, 'adult');
    await page.click('.wizard-nav button[type="submit"]');
    await page.waitForSelector('#sent-h');
    return code;
  }

  async function withdraw(page) {
    await myRequests(page);
    await page.click('[data-action="withdraw"]');
    await page.click('[data-action="withdraw-yes"]');
    await page.waitForSelector('#req-gone');
  }

  const clean = (page) => {
    assert.deepEqual(page.problems, [], 'no console errors or failed checks');
    assert.deepEqual(page.oracle, [], 'nothing was sent to Oracle');
  };

  it('finds instruments by any words, and offers a calendar reminder for a loan', async (t) => {
    const page = await open(t);
    if (!page) return;
    await signInAs(page, 1);
    await page.goto(`${base}/?demo#/instruments`);
    await page.locator('#inst-q').pressSequentially('free violin');
    assert.equal(await page.inputValue('#inst-q'), 'free violin', 'typing survives each redraw');
    const codes = await page.locator('.inst-code').allTextContents();
    assert.ok(codes.length > 0 && codes.every((c) => c.startsWith('Violin-')), codes.join());
    assert.equal(await page.locator('.inst-card:not(.is-free)').count(), 0, 'only free ones');
    await page.fill('#inst-q', '<b>tuba');
    assert.match(await page.textContent('.found-count'), /Nothing matches “<b>tuba”/);
    await page.fill('#inst-q', '');
    assert.ok(await page.locator('.section-tile').count() > 0, 'an empty search shows the sections again');

    await myRequests(page);
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('.cal-btn').first().click()]);
    assert.match(file.suggestedFilename(), /^return-[\w-]+\.ics$/);
    clean(page);
  });

  it('the stage: tap a section to pick it out, tap again to open it', async (t) => {
    const page = await open(t);
    if (!page) return;
    await signInAs(page, 0);
    const free = Number(await page.textContent('.podium-n'));
    assert.equal(await page.locator('#stagebox .seat').count() >= free, true);
    const cello = page.locator('#stagebox [data-sec="Cello"]');
    const tap = (el) => el.evaluate((n) => n.dispatchEvent(new PointerEvent('click', { bubbles: true, pointerType: 'touch' })));
    await tap(cello);
    assert.match(await page.textContent('#stage-say'), /Cello \d+ of \d+ free/);
    assert.equal(await cello.getAttribute('class'), 'sec on');
    await tap(cello);
    await page.waitForFunction(() => location.hash === '#/instruments/Cello');
    assert.equal(await page.textContent('h1'), 'Cellos');
    clean(page);
  });

  it('a case label opens its instrument, signed in or not', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.goto(`${base}/?demo#/i/Piccolo`);
    assert.match(await page.textContent('.scanned'), /STSO instrument.*belongs to Sam Tet Symphony Orchestra.*office/s, 'also when the code has no number');
    await page.goto(`${base}/?demo#/i/Violin-7`);
    await page.waitForSelector('.scanned b:text-is("Violin-7")');
    assert.match(await page.textContent('.scanned'), /Violin-7.*belongs to Sam Tet Symphony Orchestra.*office/s, 'a stranger is told where to take it');
    await page.click('[data-action="demo-fill"][data-i="0"]');
    await page.click('#l-submit');
    await page.waitForSelector('.one-no');
    assert.equal(await page.textContent('h1'), 'Violin-7');
    assert.equal(await page.locator('.story').count(), 0, 'a student does not see who has had it');
    await page.goto(`${base}/?demo#/i/Kazoo-1`);
    await page.waitForSelector('text=We don\'t have “Kazoo-1”');
    clean(page);
  });

  it('what stays at school can be seen but not borrowed, and the committee sees which club has it', async (t) => {
    const page = await open(t);
    if (!page) return;
    await signInAs(page, 0);
    await page.goto(`${base}/?demo#/instruments/Percussion`);
    await page.waitForSelector('.inst-card');
    assert.match(await page.textContent('#view'), /These stay at school\. Students play them at practice, but cannot borrow them\./);
    assert.doesNotMatch(await page.textContent('#view'), /Brass Band/, 'a student does not see which club');
    await page.goto(`${base}/?demo#/i/Percussion-1`);
    await page.waitForSelector('.one-no');
    assert.match(await page.textContent('#view'), /Students play it at practice, but cannot borrow it\./);
    assert.equal(await page.locator('#view a:has-text("Borrow this")').count(), 0);
    await page.goto(`${base}/?demo#/borrow?code=Percussion-1`); // an old link to one of them
    await page.waitForSelector('.pick[data-action="pick"]');
    assert.equal(await page.locator('.pick.on').count(), 0);
    assert.match(await page.textContent('#view'), /Double basses, percussion and tubas stay at school\./);
    const codes = await page.locator('.pick[data-action="pick"]').evaluateAll((all) => all.map((p) => p.dataset.code));
    assert.ok(codes.length > 0 && !codes.some((c) => /^(DoubleBass|Percussion|Tuba)-/.test(c)), 'none of them can be picked');
    clean(page);

    const lead = await open(t, { width: 1280 });
    await signInAs(lead, 1);
    await lead.goto(`${base}/?demo#/i/Percussion-5`);
    assert.match(await lead.textContent('.story'), /Brass Band/);
    await lead.goto(`${base}/?demo#/committee/onloan`);
    await lead.waitForSelector('tr:has-text("DoubleBass-2")');
    assert.match(await lead.textContent('tr:has-text("DoubleBass-2")'), /Chinese Orchestra.*Overdue.*2 days late/s);
    await lead.goto(`${base}/?demo#/committee/instruments`);
    await lead.click('text=At school');
    assert.ok(await lead.locator('tbody tr').count() > 30);
    assert.equal(await lead.locator('tbody tr:has-text("Violin-")').count(), 0);
    clean(lead);
  });

  it('the committee sees who has had an instrument, and prints labels at true size', async (t) => {
    const page = await open(t, { width: 1280 });
    if (!page) return;
    await signInAs(page, 1);
    await page.goto(`${base}/?demo#/i/Violin-7`);
    assert.match(await page.textContent('.story'), /Lim Jia Hui, 5 Bestari/);
    await page.click('[data-action="label"]');
    await page.waitForSelector('.label-view img[src]'); // tests/labels.test.mjs prints from it
    assert.equal(await page.textContent('.label-view h2'), 'Label for Violin-7');
    await page.goBack(); // Back never leaves the window on top of another page
    await page.waitForSelector('.label-view', { state: 'detached' });
    await page.goForward();
    await page.click('button:text-is("Print its label")');
    await page.waitForSelector('.label-view img[src]');
    await page.click('.label-view a:text-is("All labels and A4 sticker sheets")');
    await page.waitForSelector('.roll-label');
    assert.equal(await page.locator('.roll-label').count(), 1, 'the page opens with the same one');
    await page.selectOption('#lb-way', 'sheet');
    await page.waitForSelector('.sheet');
    assert.equal(await page.locator('.sticker').count(), 1, 'just this one');
    await page.selectOption('#lb-what', 'Violin');
    await page.fill('#lb-skip', '3');
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => document.querySelectorAll('.sticker.is-used').length === 3);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'lb-print', 'Tab goes on to the next control');
    const labels = await page.locator('.sticker:not(.is-used)').count();
    assert.equal(await page.locator('.sticker.is-used').count(), 3);
    assert.ok(labels > 21, 'more than one sheet');
    const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    assert.equal((pdf.match(/\/Type \/Page\b/g) || []).length, Math.ceil((labels + 3) / 21), 'one page for each sheet, nothing else');
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).page), 'labels', 'the same kind of page to the end, or Firefox adds an empty one');
    const box = await page.locator('.sticker').first().boundingBox();
    assert.ok(Math.abs(box.width - (63.5 * 96) / 25.4) < 1 && Math.abs(box.height - (38.1 * 96) / 25.4) < 1, `63.5 x 38.1 mm: ${box.width} x ${box.height}`);
    clean(page);
  });

  it('opens with no internet once it has been visited', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.goto(`${base}/`);
    await page.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; });
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.context().setOffline(true);
    await page.reload();
    await page.waitForSelector('#login-h');
    assert.match(await page.textContent('#offline-bar'), /No internet/);
    const kept = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => new URL(r.url).host)))).flat());
    assert.deepEqual([...new Set(kept)], [new URL(base).host], 'only this site\'s own files are kept');
  });

  it('anybody can read the privacy notice, in three languages, and comes back to where they were', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.goto(`${base}/?demo#/`);
    await page.click('.login-card a[href="#/privacy"]');
    await page.waitForSelector('.notice-page');
    assert.equal(await page.textContent('#view h1'), 'What we keep about you');
    assert.deepEqual([await page.isVisible('#top-nav'), await page.isVisible('#tab-bar'), await page.isVisible('#site-footer')], [false, false, true], 'no menus before somebody signs in');
    const parts = () => page.evaluate(() => [...document.querySelectorAll('.notice-page section')].map((s) => s.querySelectorAll('p').length));
    const english = await parts();
    for (const [lang, words] of [['ms', 'Apa yang kami simpan tentang anda'], ['zh', '我们保存了哪些关于你的资料']]) {
      await page.click(`[data-lang="${lang}"]`);
      assert.equal(await page.textContent('#view h1'), words);
      assert.deepEqual(await parts(), english, `${lang} says as much as the English`);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.lang), lang, 'the keyboard stays on the language');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${lang} fits on a phone`);
    }
    await page.click('.back-link');
    await page.waitForSelector('#login-h');
    // Reading it in the middle of a form loses nothing.
    await signInAs(page, 0);
    const code = await toSign(page);
    await sign(page);
    await page.click('.wizard-body .privacy a[href="#/privacy"]');
    await page.waitForSelector('.notice-page');
    assert.equal(await page.isVisible('#tab-bar'), true);
    await page.goBack();
    await page.waitForSelector('#sign-pad.has-ink');
    assert.ok((await page.textContent('#view')).includes(code));
    assert.match(await page.textContent('.foot-end'), /Universiti Malaya undergraduates: Chew Wei Jian, .* and Emmanuel Heng Zi Teng\.\s+© 20\d\d Sam Tet Symphony Orchestra\. All rights reserved\./);
    clean(page);
  });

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
    assert.deepEqual(states, ['Please return it now', 'Not collected', 'Returned. Thank you!']);
    assert.match(await page.textContent('.duitnow-sum'), /Pay RM\s?10/);
    assert.equal(await page.locator('#top-nav a[data-route="committee"]').count(), 0, 'no Committee link for an ordinary member');
    await page.goto(`${base}/?demo#/committee`);
    await page.waitForFunction(() => document.querySelector('#view').dataset.page === 'home');
    clean(page);
  });

  it('home shows the student\'s own instruments first, on a calm page', async (t) => {
    const page = await open(t, { motion: 'no-preference' });
    if (!page) return;
    await signInAs(page, 0);
    await page.waitForSelector('.mine-item');
    const mine = await page.locator('.mine').boundingBox();
    assert.ok(mine.y + 120 < 844, `"Your instruments and requests" starts on the first screen (y=${Math.round(mine.y)})`);
    assert.match(await page.textContent('.mine-item'), /Please return it now/);

    const looping = () => page.evaluate(() => document.getAnimations().filter((a) => a.effect.getTiming().iterations === Infinity).length);
    const on = () => page.evaluate(() => document.documentElement.classList.contains('stage-on'));
    assert.equal(await on(), false, 'Stage effects are off at first');
    assert.equal(await page.locator('#curtain').count(), 0, 'no curtain over the page');
    assert.equal(await looping(), 0, 'nothing on the page moves on a loop');

    await page.click('#display-btn');
    await page.click('#stage-btn');
    assert.equal(await page.getAttribute('#stage-btn', 'aria-pressed'), 'true');
    assert.equal(await on(), true);
    await page.reload();
    await page.waitForSelector('.mine-item');
    assert.equal(await on(), true, 'the choice is remembered');
    await page.click('#display-btn');
    await page.click('#stage-btn');
    assert.equal(await on(), false);
    assert.equal(await looping(), 0, 'switching off stops every loop');
    clean(page);
  });

  it('Stage effects stay off when the device asks for less motion', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.goto(`${base}/?demo#/`);
    await page.evaluate(() => localStorage.setItem('stso-stage', '1'));
    await page.reload();
    await page.waitForSelector('#login-h');
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('stage-on')), false);
    assert.equal(await page.locator('#stage-btn').isDisabled(), true);
    clean(page);
  });

  it('Sign-in theme switches between Gold, Velvet and Emerald on the login page only', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.goto(`${base}/?demo#/`);
    await page.waitForSelector('#login-h');
    const look = () => page.evaluate(() => ({
      attr: document.documentElement.dataset.stsoLoginTheme,
      accent: getComputedStyle(document.body).getPropertyValue('--gold').trim(),
      btn: getComputedStyle(document.querySelector('#l-submit')).backgroundColor,
      floor: getComputedStyle(document.body).backgroundColor,
    }));
    const gold = await look();
    assert.equal(gold.attr, 'gold');

    await page.click('#display-btn');
    assert.equal(await page.locator('#login-theme-picker').isVisible(), true);
    await page.locator('#login-theme-picker label:has-text("Velvet")').click();
    await page.waitForFunction((prev) => getComputedStyle(document.querySelector('#l-submit')).backgroundColor !== prev, gold.btn);
    const velvet = await look();
    assert.equal(velvet.attr, 'velvet');
    assert.notEqual(velvet.accent, gold.accent);
    assert.notEqual(velvet.btn, gold.btn);
    assert.notEqual(velvet.floor, gold.floor);
    assert.match(await page.textContent('#toast'), /Velvet sign-in theme/);

    await page.reload();
    await page.waitForSelector('#login-h');
    assert.equal((await look()).attr, 'velvet', 'choice is remembered across reloads');
    await page.focus('.brand');
    await page.keyboard.press('Tab'); // the ring shows for the keyboard only
    await page.waitForTimeout(100); // its colour fades in
    assert.equal(await page.$eval('#display-btn', (e) => getComputedStyle(e).outlineColor), 'rgb(255, 255, 255)', 'the focus ring shows on the dark floor');

    await page.click('#display-btn');
    await page.locator('#login-theme-picker label:has-text("Emerald")').click();
    await page.waitForFunction((prev) => getComputedStyle(document.querySelector('#l-submit')).backgroundColor !== prev, velvet.btn);
    const emerald = await look();
    assert.equal(emerald.attr, 'emerald');
    assert.notEqual(emerald.accent, gold.accent);
    assert.notEqual(emerald.accent, velvet.accent);
    assert.notEqual(emerald.btn, gold.btn);
    assert.notEqual(emerald.btn, velvet.btn);
    assert.notEqual(emerald.floor, velvet.floor);

    await page.click('#display-btn'); // close Display menu
    await signInAs(page, 0);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--gold').trim()), '#ffc629', 'signed-in pages keep STSO gold');
    await page.click('#display-btn');
    assert.equal(await page.locator('#login-theme-picker').isVisible(), false, 'sign-in theme picker is hidden once signed in');

    await page.click('#sign-out');
    await page.waitForSelector('#login-h');
    assert.equal((await look()).attr, 'emerald', 'sign-in theme returns on the login page');
    clean(page);
  });

  it('a new student must choose a password before anything else', async (t) => {
    const page = await open(t);
    if (!page) return;
    await signInAs(page, 2);
    assert.equal(await page.textContent('#pw-h'), 'Choose your password');
    await page.goto(`${base}/?demo#/borrow`);
    await page.waitForSelector('#pw-h');
    // An easy guess is marked as you type and refused with the server's words.
    await page.fill('#p-new', 'Orchestra2027!');
    assert.equal(await page.getAttribute('[data-rule="easy"]', 'class'), 'no');
    await page.fill('#p-again', 'Orchestra2027!');
    await page.click('#p-submit');
    await page.waitForSelector('#p-new-err');
    assert.match(await page.textContent('#p-new-err'), /too easy to guess/);
    assert.equal(await page.getAttribute('#p-new', 'aria-invalid'), 'true');
    await page.fill('#p-new', 'Cello-at-dawn-2027');
    assert.equal(await page.getAttribute('[data-rule="easy"]', 'class'), 'ok');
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
    await page.fill('#l-email', 'm-1004'); // the part before @moe-dl.edu.my is enough
    for (let k = 1; k <= 5; k += 1) {
      await page.fill('#l-pw', `wrong-${k}`);
      await page.click('#l-submit');
      await page.waitForSelector(k < 5 ? '#l-status:has-text("wrong")' : '#lock-time');
    }
    assert.match(await page.textContent('#lock-time'), /^0?[01]:\d\d$/);
    assert.ok(await page.locator('#l-submit').isDisabled());
    clean(page);
  });

  const wrongPassword = async (page, email, words = '#l-status:has-text("wrong")') => {
    await page.fill('#l-email', email);
    await page.fill('#l-pw', 'not-the-password');
    await page.click('#l-submit');
    await page.waitForSelector(words);
  };

  it('an email without a login is answered and locked like any other', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.goto(`${base}/?demo#/`);
    for (let k = 1; k <= 5; k += 1) await wrongPassword(page, 'nobody-here', k < 5 ? '#l-status:has-text("Email or password is wrong.")' : '#lock-time');
    clean(page);
  });

  it('home says when somebody else typed wrong passwords, and the menu when you last signed in', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.goto(`${base}/?demo#/`);
    // Your own slip is nothing to worry about.
    await wrongPassword(page, 'm-1004');
    await page.click('[data-action="demo-fill"][data-i="0"]');
    await page.click('#l-submit');
    await page.waitForSelector('.mine-item');
    assert.equal(await page.locator('#others').count(), 0);
    await page.click('#display-btn');
    assert.match(await page.textContent('.account'), /Last sign-in: \d+ \w{3} \d{4}, \d\d:\d\d/);
    assert.equal(await page.locator('#sign-out-all').count(), 0, 'only this browser is signed in');
    await page.click('#sign-out');
    await page.waitForSelector('#l-email');
    // Two that were typed elsewhere: this page does not remember them.
    await wrongPassword(page, 'm-1004');
    await wrongPassword(page, 'm-1004');
    await page.reload();
    await signInAs(page, 0);
    await page.waitForSelector('#others');
    assert.match(await page.textContent('#others'), /2 wrong passwords were typed for your login since you signed in on \d+ \w{3} \d{4}, \d\d:\d\d\. If that was not you, change your password\./);
    await page.reload();
    await page.waitForSelector('#others a[href="#/password"]');
    await page.click('#others button:text-is("It was me")');
    assert.equal(await page.locator('#others').count(), 0);
    await page.reload();
    await page.waitForSelector('.mine-item');
    assert.equal(await page.locator('#others').count(), 0);
    clean(page);
  });

  it('signs out on every device at once', async (t) => {
    const page = await open(t);
    if (!page) return;
    const shared = async (p) => { // not remembered: this tab only
      await p.goto(`${base}/?demo#/`);
      await p.click('[data-action="demo-fill"][data-i="0"]');
      await p.uncheck('#l-remember', { force: true });
      await p.click('#l-submit');
      await p.waitForSelector('.mine-item');
    };
    await shared(page);
    const other = await page.context().newPage();
    await shared(other);
    await other.click('#display-btn');
    assert.match(await other.textContent('.account'), /Signed in on 2 devices now/);
    await other.click('#sign-out-all');
    await other.waitForSelector('.notice:has-text("You are signed out on every device.")');
    await page.goto(`${base}/?demo#/my-request`);
    await page.reload();
    await page.waitForSelector('.notice:has-text("Please sign in again.")');
    clean(page);
  });

  it('a shared computer signs out after 30 minutes without use, a phone of your own does not', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.clock.install();
    const start = async (keep) => {
      await page.goto(`${base}/?demo#/`);
      await page.click('[data-action="demo-fill"][data-i="0"]');
      if (!keep) await page.uncheck('#l-remember', { force: true });
      await page.click('#l-submit');
      await page.clock.runFor(1000);
      await page.waitForSelector('.mine-item');
    };
    await start(true);
    await page.clock.fastForward('02:00:00');
    assert.equal(await page.locator('.mine-item').count() > 0, true);
    await page.click('#display-btn');
    await page.click('#sign-out');
    await page.clock.runFor(1000);
    await start(false);
    await page.clock.fastForward('20:00');
    await page.keyboard.press('Tab'); // still here
    await page.clock.fastForward('29:20');
    await page.waitForSelector('#toast:has-text("Are you still there?")');
    await page.keyboard.press('Tab');
    await page.clock.fastForward('15:00');
    assert.equal(await page.locator('.mine-item').count() > 0, true);
    await page.clock.fastForward('16:00');
    await page.waitForSelector('.notice:has-text("because nobody used this page for 30 minutes")');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('stso-demo-session')), null);
    // The browser brings the tab back the next day: nothing of the student shows.
    await start(false);
    await page.evaluate(() => localStorage.setItem('stso-seen', String(Date.now() - 31 * 60e3)));
    await page.reload();
    await page.clock.runFor(1000);
    await page.waitForSelector('.notice:has-text("because nobody used this page for 30 minutes")');
    assert.equal(await page.locator('.mine-item').count(), 0);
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
    const code = await toSign(page);
    await signFor(page);
    await page.click('.wizard-nav button[type="submit"]');
    await page.waitForSelector('#sent-h');
    assert.match(await page.textContent('.sent .lead'), new RegExp(code));

    await myRequests(page);
    await page.waitForSelector('.req-card:first-of-type .req-state:has-text("Waiting for a teacher")'); // My Request reloads on entry
    await page.click('[data-demo="step"]');
    await page.waitForSelector('.req-state:has-text("Approved")');

    assert.ok(await page.locator('.req-card:first-of-type .t-date').count() >= 2, 'the tracker shows when it was sent and approved');
    await page.click('.duitnow-sum');
    const ref = await page.textContent('.req-card:first-of-type .pay-ref code');
    assert.match(ref, /^STSO\d+$/, 'a reference every bank app accepts');
    await page.click('.req-card:first-of-type [data-action="upload-proof"]');
    await page.waitForSelector('.req-card:first-of-type .proof-pick .field-err:has-text("Choose your receipt picture first")');
    assert.equal(await page.getAttribute('.req-card:first-of-type .proof-input', 'aria-invalid'), 'true');
    const file = page.locator('.req-card:first-of-type .proof-input');
    await file.setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: PNG });
    await page.waitForSelector('.req-card:first-of-type .proof-thumb');
    assert.equal(await page.locator('.req-card:first-of-type .proof-pick .field-err').count(), 0, 'the error goes once a picture is chosen');
    assert.equal(await page.inputValue('.req-card:first-of-type [id^="proof-ref-"]'), ref);
    await page.click('.req-card:first-of-type [data-action="upload-proof"]');
    await page.waitForSelector('text=Receipt uploaded');
    const slip = async () => {
      await page.click('.req-card:first-of-type [data-action="slip"]');
      await page.waitForSelector('.paper-view .is-main:visible');
      const pages = await page.locator('.paper-view .paper').allTextContents();
      const pictures = await page.locator('.paper-view .paper-picture').evaluateAll((all) => all.map((i) => i.naturalWidth));
      await page.keyboard.press('Escape');
      await page.waitForSelector('.paper-view', { state: 'detached' });
      return { pages, pictures };
    };
    const waits = await slip();
    assert.match(waits.pages[0], /resit sedang disemak \/ receipt being checked.*Signed\. STSO keeps the signature\..*Teacher, for STSO.*Tan Mei Ling/s, 'the teacher signed when approving');
    assert.equal(waits.pages.length, 2);

    await page.click('[data-demo="step"]'); // the teacher checks the receipt
    await page.waitForSelector('.req-paid:has-text("Your receipt is on the slip.")');
    const paid = await slip();
    assert.match(paid.pages[2], new RegExp(`Payment Receipt.*${ref}.*Tan Mei Ling`, 's'));
    assert.ok(paid.pictures.length === 1 && paid.pictures[0] > 0, 'with the picture that was sent');
    await page.click('[data-demo="step"]'); // collected
    await page.waitForSelector(`.req-card:first-of-type .req-state:has-text("You have this instrument")`);
    clean(page);
  });

  it('a request needs a signature and the agreement, and the student can see both on the slip', async (t) => {
    const page = await open(t);
    if (!page) return;
    await signInAs(page, 0);
    const code = await toSign(page);
    const send = () => page.click('.wizard-nav button[type="submit"]');

    const wrong = () => page.locator('.field-err').allTextContents();
    await send();
    assert.deepEqual(await wrong(), ['Sign in the box first.', 'Tick this box to accept the agreement.', 'Choose one of these.']);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'sign-ink-err', 'goes to the first problem');
    await sign(page);
    assert.deepEqual(await wrong(), ['Tick this box to accept the agreement.', 'Choose one of these.'], 'the first one goes as soon as it is signed');
    await page.click('#sign-clear');
    assert.equal(await page.getAttribute('#sign-pad .ink-now', 'd'), '');
    await signFor(page, 'adult');
    assert.deepEqual(await wrong(), [], 'and the others when they are solved');
    assert.equal(await page.locator('.parent-form').count(), 0, 'nobody else signs for somebody of 18');

    // The agreement in Malay, without losing the signature
    await page.click('.agreement [data-lang="ms"]');
    assert.match(await page.textContent('.agreement [lang="ms"] ol'), /MESTI membayar kos pembaikan/);
    assert.equal(await page.isChecked('#sign-agree'), true);
    const drawn = await page.getAttribute('#sign-pad .ink-now', 'd');
    assert.ok(drawn.length > 50);

    // Another instrument is another slip: it has to be signed again
    await page.click('.slip-edit [data-step="1"]');
    await page.click('.pick:not(.on)[data-action="pick"] >> nth=2');
    await send();
    await send();
    await page.waitForSelector('#sign-pad');
    assert.equal(await page.getAttribute('#sign-pad .ink-now', 'd'), '');
    assert.equal(await page.isChecked('#sign-agree'), false);
    assert.equal(await page.isChecked('#parent-when-adult'), true, 'but nobody has to say twice how old they are');

    await signFor(page, 'adult');
    await send();
    await page.waitForSelector('.sent-sign .ink');
    const ink = await (await page.waitForFunction(() => { // in one go: the page is drawn again when the new data arrives
      const r = document.querySelector('.sent-sign')?.getBoundingClientRect();
      return r?.height ? { top: r.top, bottom: r.bottom } : null;
    })).jsonValue();
    assert.ok(ink.top >= 0 && ink.bottom < 844, 'the signature is on the first screen');
    assert.match(await page.textContent('.sent-sign'), /Signed by Muhammad Haziq bin Rahman/);

    const slip = await openSlip(page);
    for (const words of [code, 'Muhammad Haziq bin Rahman', 'Instrument Loan Slip', 'Instrument Loan Agreement', 'the borrower says they are 18 or older', 'Laman web STSO']) {
      assert.ok(slip.includes(words), `${words} is on the slip`);
    }
    assert.equal(await page.locator('.paper-view .paper-ink path').count(), 1);
    assert.ok((await page.pdf({ preferCSSPageSize: true })).toString('latin1').match(/\/Type\s*\/Page\b/g).length === 2, 'two pages of A4, however long the names are');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.paper-view, .paper-copy', { state: 'detached' }); // and the page prints as itself again
    clean(page);
  });

  it('a parent or guardian signs on the same screen, and both signatures are on the slip', async (t) => {
    const page = await open(t);
    if (!page) return;
    await signInAs(page, 0);
    await toSign(page);
    await signFor(page, 'now');
    const send = () => page.click('.wizard-nav button[type="submit"]');
    await send();
    assert.deepEqual(await page.locator('.field-err').allTextContents(),
      ['Type your full name.', 'Choose mother, father or guardian.', 'Sign in the box first.', 'Tick this box to accept the agreement.']);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'parent-name');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'nothing sticks out sideways');
    await page.fill('#parent-name', 'Muhammad haziq bin RAHMAN');
    await page.check('#parent-relation-Mother');
    await sign(page, '#parent-pad');
    await page.check('#parent-agree');
    await send();
    assert.deepEqual(await page.locator('.field-err').allTextContents(), ['This is the name of the student. Type your own full name.']);
    await page.fill('#parent-name', '  Aminah  binti Yusof');
    await send();
    await page.waitForSelector('#sent-h');
    assert.deepEqual((await page.locator('.sent-sign p').allTextContents()).map((s) => s.split(',')[0]), ['Signed by Muhammad Haziq bin Rahman', 'Signed by Aminah  binti Yusof'].map((s) => s.replace('  ', ' ')));
    const slip = await openSlip(page);
    assert.match(slip, /Aminah binti Yusof.*Ibu \/ mother\. Laman web STSO/s);
    assert.equal(await page.locator('.paper-view .paper-ink path').count(), 2);
    clean(page);
  });

  it('a parent or guardian can sign later, from My Request', async (t) => {
    const page = await open(t);
    if (!page) return;
    await signInAs(page, 0);
    await toSign(page);
    await signFor(page, 'later');
    await page.click('.wizard-nav button[type="submit"]');
    await page.waitForSelector('.journey-steps li:first-child:has-text("Let a parent or guardian sign")');
    await page.goto(`${base}/?demo#/`);
    await page.waitForSelector('.mine-state:has-text("A parent or guardian has to sign")');
    await myRequests(page);
    await page.click('.req-card:first-of-type .notice a:has-text("Sign here")');
    await page.waitForSelector('#parent-pad');
    assert.match(await page.textContent('#view .lead'), /sign for Muhammad Haziq bin Rahman/);
    await page.click('.wizard-nav button[type="submit"]');
    assert.equal(await page.locator('.field-err').count(), 4);
    await page.fill('#parent-name', 'Rahman bin Yusof');
    await page.check('#parent-relation-Father');
    await page.click('[data-action="sign-how"][data-who="parent"]'); // the typed name is the signature
    await page.click('.agreement [data-lang="ms"]');
    assert.equal(await page.inputValue('#parent-name'), 'Rahman bin Yusof', 'reading it in Malay loses nothing');
    await page.check('#parent-agree');
    await page.click('.wizard-nav button[type="submit"]');
    await page.waitForSelector('.req-card:first-of-type .notice.ok:has-text("Signed")');
    assert.equal(await page.locator('.req-card a:has-text("Sign here")').count(), 0);
    assert.match(await openSlip(page), /Rahman bin Yusof.*Bapa \/ father/s);
    await page.keyboard.press('Escape');

    // The address of a slip that is signed already, or that belongs to somebody else
    const id = await page.getAttribute('.req-card:first-of-type [data-action="slip"]', 'data-loan');
    await page.goto(`${base}/?demo#/my-request/${id}/sign`);
    await page.waitForSelector('.notice:has-text("Nothing to sign")');
    await page.goto(`${base}/?demo#/my-request/5/sign`);
    await page.waitForSelector('.notice:has-text("You have no request with that number.")');
    clean(page);
  });

  it('signing also works without drawing', async (t) => {
    const page = await open(t);
    if (!page) return;
    await signInAs(page, 0);
    await toSign(page);
    await page.click('[data-action="sign-how"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'sign-name');
    await page.fill('#sign-name', 'Somebody Else');
    await page.check('#sign-agree');
    await page.check('#parent-when-adult');
    await page.click('.wizard-nav button[type="submit"]');
    assert.deepEqual(await page.locator('.field-err').allTextContents(), ['Type your full name exactly as it is on the slip.']);
    await page.fill('#sign-name', '  muhammad haziq  BIN rahman ');
    await page.click('.wizard-nav button[type="submit"]');
    await page.waitForSelector('.sent-typed');
    assert.equal(await page.textContent('.sent-typed'), 'Muhammad Haziq bin Rahman');
    clean(page);
  });

  it('a request sent by mistake can be withdrawn, and the next one sent at once', async (t) => {
    const page = await open(t);
    if (!page) return;
    const focus = () => page.evaluate(() => document.activeElement.id || document.activeElement.dataset.action);
    await signInAs(page, 0);
    const code = await ask(page);
    await page.goto(`${base}/?demo#/instruments`);
    await page.goto(`${base}/?demo#/borrow`); // no second one while the first waits
    await page.waitForSelector('.has-waiting');
    assert.match(await page.textContent('.has-waiting'), new RegExp(`Your request \\d+ for ${code} is still waiting for a teacher\\..*Withdraw it in My Request`, 's'));
    assert.equal(await page.locator('.pick').count(), 0);
    await page.click('.has-waiting a:text-is("Open my request")');

    await page.click('[data-action="withdraw"]');
    assert.equal(await focus(), 'req-ask', 'the question is read out');
    assert.match(await page.textContent('#req-ask'), /Withdraw request \d+\?.*you send and sign a new request\./s);
    await page.click('text=Keep it');
    assert.equal(await page.locator('#req-ask').count(), 0);
    assert.equal(await focus(), 'withdraw', 'back where they were');
    for (const key of ['Enter', 'Tab', 'Enter']) await page.keyboard.press(key); // the button, then Withdraw it
    await page.waitForSelector('#req-gone');
    assert.equal(await focus(), 'req-gone');
    assert.match(await page.textContent('#req-gone'), new RegExp(`Request \\d+ for ${code} is withdrawn\\.`));
    await page.waitForSelector('#refresh-status:not([disabled])'); // the new list is in
    assert.deepEqual(await page.locator('.req-state').allTextContents(), ['Please return it now', 'Not collected', 'Returned. Thank you!']);
    assert.equal(await page.locator('#req-gone').count(), 1);

    await page.click('#req-gone a:text-is("Borrow something else")');
    await page.waitForSelector(`.pick[data-code="${code}"]`);
    await ask(page);
    await myRequests(page);
    await page.waitForSelector('.req-state:has-text("Waiting for a teacher")');
    assert.equal(await page.locator('#req-gone').count(), 0, 'said once');
    clean(page);
  });

  it('fresh data leaves the keyboard, and a box that was opened, where they were', async (t) => {
    const page = await open(t, { width: 1280 });
    if (!page) return;
    /** The page is drawn again while this control has the keyboard: the new one gets it. */
    const keeps = async (address, control) => {
      await page.goto(`${base}/?demo#/${address}`);
      await page.waitForSelector(control);
      const after = await page.evaluate(async (sel) => {
        const { loadData, store } = await import(new URL('js/api.js', document.baseURI));
        while (store.busy) await new Promise((done) => { setTimeout(done, 20); });
        const was = document.querySelector(sel);
        was.focus();
        if (was.tagName === 'SUMMARY') was.click();
        await loadData();
        const now = document.activeElement;
        return { drawnAgain: !was.isConnected, same: now.outerHTML === was.outerHTML, open: now.tagName !== 'SUMMARY' || now.parentNode.open };
      }, control);
      assert.deepEqual(after, { drawnAgain: true, same: true, open: true }, `${control} on #/${address}`);
    };
    await signInAs(page, 1);
    await keeps('my-request', '#view .past summary');
    await keeps('my-request', '#view [data-action="slip"]');
    await keeps('instruments', '#view .section-tile[data-sec="Cello"]');
    await keeps('committee/overview', '#c-refresh'); // off while the answer is on its way
    await keeps('committee/overview', '#view .tab-btn[data-tab="labels"]');
    clean(page);
  });

  for (const [status, words, where] of [
    ['Approved', /^A teacher has already approved request \d+\. If you do not need it any more, tell an orchestra teacher\.$/, '.req-card:has-text("Approved! Go and collect it") #req-problem'],
    ['Rejected', /^A teacher has already turned down request \d+, so there is nothing to withdraw\.$/, '.results > #req-problem'],
  ]) {
    it(`a teacher who answers first wins, and the student reads the answer: ${status}`, async (t) => {
      const page = await open(t);
      if (!page) return;
      await signInAs(page, 0);
      await ask(page);
      await myRequests(page);
      await page.click('[data-action="withdraw"]');
      await page.waitForSelector('#refresh-status:not([disabled])');
      await page.evaluate((s) => { // the teacher, meanwhile
        const db = JSON.parse(localStorage.getItem('stso-demo'));
        const l = db.loans.find((x) => x.status === 'Pending' && x.member.startsWith('Muhammad Haziq'));
        Object.assign(l, { status: s, by: 'Tan Mei Ling', decided: l.request });
        localStorage.setItem('stso-demo', JSON.stringify(db));
      }, status);
      await page.click('[data-action="withdraw-yes"]');
      await page.waitForSelector(where);
      assert.match(await page.textContent('#req-problem p'), words);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'req-problem');
      assert.equal(await page.isVisible('#req-problem'), true);
      assert.equal(await page.locator('[data-action^="withdraw"]').count(), 0, 'nothing left to press');
      clean(page);
    });
  }

  it('students see how many others want an instrument, only the committee sees who', async (t) => {
    const page = await open(t, { width: 1280 });
    if (!page) return;
    await signInAs(page, 0);
    const noNames = async () => assert.doesNotMatch(await page.textContent('#view'), /Hafiz|Lee Kai Wen|Lim Jia Hui|Low Pei Shan/);
    await page.goto(`${base}/?demo#/instruments/Trumpet`);
    await page.waitForSelector('.inst-card:has-text("Trumpet-2"):has-text("2 students have asked for it")');
    assert.equal(await page.locator('#view :text("asked for it")').count(), 1);
    await noNames();
    await page.goto(`${base}/?demo#/i/Trumpet-2`);
    await page.waitForSelector('text=2 students have asked for it. A teacher decides who gets it.');
    await noNames();
    await page.goto(`${base}/?demo#/borrow`);
    await page.waitForSelector('.pick');
    assert.deepEqual(await page.locator('.pick:has(.pick-asked)').evaluateAll((all) => all.map((p) => `${p.dataset.code}: ${p.querySelector('.pick-asked').textContent}`)),
      ['Trumpet-2: 2 students have asked for it', 'Violin-4: 1 student has asked for it']);
    await page.click('.pick[data-code="Violin-4"]');
    assert.match(await page.textContent('.picked'), /Chosen: Violin-4\. Somebody else asked for Violin-4 before you\. A teacher decides who gets it\./);
    await page.click('.pick[data-code="Violin-4"]');
    await noNames();
    await ask(page, 'Trumpet-2');
    await myRequests(page);
    await page.waitForSelector('.req-text:text-is("2 other students asked for it too. A teacher decides who gets it.")');
    await noNames();
    await page.goto(`${base}/?demo#/i/Trumpet-2`);
    await page.waitForSelector('text=You have asked for it. A teacher has not answered yet.');
    await page.waitForSelector('text=2 students have asked for it too.');
    await page.click('.one a:text-is("Open my request")');
    await page.waitForSelector('.req-card');

    await page.click('#display-btn');
    await page.click('#sign-out');
    await page.waitForSelector('#login-h');
    await signInAs(page, 1);
    await page.goto(`${base}/?demo#/committee/requests`);
    await page.waitForSelector('tbody tr');
    const rows = await page.locator('tbody tr:has-text("others asked for it too")').allTextContents();
    assert.deepEqual(rows.map((r) => /Hafiz|Lee Kai Wen|Haziq/.exec(r)[0]).sort(), ['Hafiz', 'Haziq', 'Lee Kai Wen']);
    await page.goto(`${base}/?demo#/i/Violin-4`); // the only one who asked for it is this student
    await page.waitForSelector('text=You have asked for it. A teacher has not answered yet.');
    assert.equal(await page.locator('#view :text("has asked for it")').count(), 0);
    clean(page);
  });

  it('while a request waits, the student reads that the instrument went to somebody else', async (t) => {
    const page = await open(t);
    if (!page) return;
    await signInAs(page, 0);
    await ask(page, 'Violin-4');
    await page.click('[data-demo="step"]'); // approved
    await myRequests(page);
    await page.waitForSelector('.req-state:has-text("Approved")');
    assert.match(await page.textContent('.req-card:first-of-type'), /Don't need it any more\? Tell a teacher, so that somebody else can have it\./);
    await page.click('#display-btn');
    await page.click('#sign-out');
    await page.waitForSelector('#login-h');
    await signInAs(page, 1);
    await myRequests(page);
    await page.waitForSelector('.req-text:has-text("Violin-4 is not free any more. Withdraw this request to ask for another one.")');
    await page.click('[data-demo="step"]');
    await page.waitForSelector('.req-state:has-text("Not approved this time")', { state: 'attached' });
    assert.match(await page.textContent('.past'), /The teacher wrote: “Violin-4 went to somebody else who asked for it\.”/);
    clean(page);
  });

  it('an instrument that was approved and never collected costs nothing', async (t) => {
    const page = await open(t, { width: 1280 });
    if (!page) return;
    await signInAs(page, 0);
    await myRequests(page);
    await page.click('.past summary');
    const card = page.locator('.past .req-card:has-text("Not collected")');
    assert.match(await card.textContent(), /Clarinet-2.*Not collected.*nobody collected it, so others can have it now\. There is nothing to pay\./s);
    assert.equal(await card.locator('.duitnow-box, .req-paid, .tracker, .cal-btn').count(), 0);
    await card.locator('[data-action="slip"]').click();
    await page.waitForSelector('.paper-view .is-main:visible');
    const slip = await page.textContent('.paper-view .paper-pages');
    assert.match(slip, /tidak perlu dibayar.*nothing to pay/s);
    assert.match(slip, /Tidak diambil.*not collected/s);
    assert.doesNotMatch(await page.textContent('.paper-view'), /sign it, and give it to a teacher/, 'it is over');
    await page.keyboard.press('Escape');
    await page.click('#display-btn');
    await page.click('#sign-out');
    await page.waitForSelector('#login-h');
    await signInAs(page, 1);
    for (const list of ['requests', 'register']) {
      await page.goto(`${base}/?demo#/committee/${list}`);
      await page.waitForSelector('tbody tr');
      await page.click('.chip:text-is("Not collected")');
      const rows = await page.locator('tbody tr').allTextContents();
      assert.equal(rows.length, 1, list);
      assert.match(rows[0], /Muhammad Haziq.*Clarinet-2.*Not collected/s);
    }
    clean(page);
  });

  it('on a phone, everything in the committee\'s lists stands beside its label', async (t) => {
    const page = await open(t, { width: 390 });
    if (!page) return;
    await signInAs(page, 1);
    for (const list of ['requests', 'onloan', 'register', 'instruments']) {
      await page.goto(`${base}/?demo#/committee/${list}`);
      await page.waitForSelector(`.tab-btn[data-tab="${list}"][aria-pressed="true"]`);
      await page.waitForSelector('tbody tr');
      const { seen, under } = await page.evaluate(() => { // in one go, because the page draws itself again when the list arrives
        const out = { seen: 0, under: [] };
        document.querySelectorAll('.data tbody td').forEach((td) => {
          const from = td.getBoundingClientRect().left + parseFloat(getComputedStyle(td).gridTemplateColumns);
          const words = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
          while (words.nextNode()) {
            const range = document.createRange();
            range.selectNodeContents(words.currentNode);
            if (!words.currentNode.data.trim()) continue;
            if (range.getBoundingClientRect().left > from) out.seen += 1; else out.under.push(`${td.dataset.label}: ${words.currentNode.data}`);
          }
        });
        return out;
      });
      assert.deepEqual(under.slice(0, 5), [], list);
      assert.ok(seen > 50, `${list}: ${seen}`);
    }
    // A narrow sheet of paper follows the phone's rules too: there an empty cell has to keep its column.
    await page.emulateMedia({ media: 'print' });
    assert.deepEqual(await page.evaluate(() => ['.data tbody td', '.data tbody td:empty'].map((which) => [...new Set([...document.querySelectorAll(which)].map((td) => getComputedStyle(td).display))])),
      [['table-cell'], ['table-cell']]);
    clean(page);
  });

  it('progress bars keep their steps in one row, also on a narrow phone', async (t) => {
    const page = await open(t, { width: 320 });
    if (!page) return;
    await signInAs(page, 0);
    const rows = (bar) => page.locator(bar).evaluateAll((bars) => bars.map((b) => new Set([...b.children].map((li) => Math.round(li.getBoundingClientRect().top))).size));
    await myRequests(page);
    const trackers = await rows('.tracker');
    assert.ok(trackers.length > 0 && trackers.every((n) => n === 1), `trackers: ${trackers}`);
    await page.goto(`${base}/?demo#/borrow`);
    await page.waitForSelector('.pick');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'nothing sticks out sideways');
    clean(page);
  });

  it('what stays in place while the page scrolls fits into a low laptop window, also with large text', async (t) => {
    const page = await open(t, { width: 1366 });
    if (!page) return;
    /** Otherwise its last lines only show at the very end of the page. */
    const fits = async (what) => {
      for (const [width, height] of [[1366, 625], [1100, 640]]) {
        await page.setViewportSize({ width, height });
        for (const large of [false, true]) {
          const cut = await page.evaluate(async (big) => {
            document.documentElement.classList.toggle('text-lg', big);
            await document.fonts.ready;
            const tall = () => [...document.querySelectorAll('#view *')].filter((e) => {
              const c = getComputedStyle(e);
              return c.position === 'sticky' && c.top !== 'auto' && e.checkVisibility() && parseFloat(c.top) + e.offsetHeight > window.innerHeight;
            }).map((e) => `${e.className}: ${Math.round(parseFloat(getComputedStyle(e).top) + e.offsetHeight - window.innerHeight)} px too tall`);
            // A busy computer needs a moment until the new window size counts everywhere.
            for (let tries = 0; tries < 30 && tall().length; tries += 1) await new Promise((ok) => { setTimeout(ok, 100); });
            return tall();
          }, large);
          assert.deepEqual(cut, [], `${what}, ${width} x ${height}${large ? ', large text' : ''}`);
        }
      }
    };
    await signInAs(page, 1);
    await page.goto(`${base}/?demo#/instruments`);
    await page.waitForSelector('.onstage-map .legend');
    await fits('the stage');
    await page.goto(`${base}/?demo#/committee/labels`);
    await page.waitForSelector('.roll-label img[src]');
    await fits('labels on a roll');
    await page.selectOption('#lb-way', 'sheet');
    await page.waitForSelector('.sheets');
    await fits('labels on A4 sheets');
    await withdraw(page); // one request at a time
    await toSign(page);
    await fits('signing for a loan');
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
    assert.deepEqual(await myRequests(page), ['Returned. Thank you!', 'Not collected', 'Returned. Thank you!']);
    await page.click('[data-demo="reset"]');
    await page.waitForSelector('#login-h');
    await signInAs(page, 0);
    assert.deepEqual(await myRequests(page), ['Please return it now', 'Not collected', 'Returned. Thank you!']);
    clean(page);
  });

  describe('accessibility (axe-core, WCAG 2.2 AA)', { concurrency: 4 }, () => {
    const PAGES = [
      ['sign in', null, '#/'],
      ['sign in, Velvet theme with menu open', null, '#/', async (page) => {
        await page.click('#display-btn');
        await page.locator('#login-theme-picker label:has-text("Velvet")').click();
      }],
      ['sign in, Emerald theme with menu open', null, '#/', async (page) => {
        await page.click('#display-btn');
        await page.locator('#login-theme-picker label:has-text("Emerald")').click();
      }],
      ['privacy notice', null, '#/privacy'],
      ['home', 0, '#/'],
      ['home after wrong passwords, with the menu open', 0, '#/', async (page) => {
        await page.evaluate(() => { const k = 'stso-demo-session'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), others: 3 })); });
        await page.reload();
        await page.waitForSelector('#others');
        await page.click('#display-btn');
      }],
      ['instruments', 0, '#/instruments'],
      ['borrow', 0, '#/borrow'],
      ['my request', 0, '#/my-request', (page) => page.click('.past summary')],
      ['the question before withdrawing', 1, '#/my-request', (page) => page.click('[data-action="withdraw"]')],
      ['a request that is withdrawn', 1, '#/my-request', (page) => withdraw(page)],
      ['borrow while a request waits', 1, '#/borrow', (page) => page.waitForSelector('.has-waiting')],
      ['committee', 1, '#/committee'],
      ['case labels', 1, '#/committee/labels'],
      ['one instrument', 1, '#/i/Violin-7'],
      ['its label', 1, '#/i/Violin-7', async (page) => {
        await page.click('[data-action="label"]');
        await page.waitForSelector('.label-view img[src]');
      }],
      ['signing for a loan', 0, '#/borrow', async (page) => {
        await toSign(page);
        await page.check('#parent-when-now');
        await page.click('.wizard-nav button[type="submit"]'); // with every problem shown
        await page.waitForSelector('#parent-agree-err');
      }],
      ['a parent who signs later', 0, '#/borrow', async (page) => {
        await toSign(page);
        await signFor(page);
        await page.click('.wizard-nav button[type="submit"]');
        await page.click('a:text-is("They can sign here")');
        await page.waitForSelector('#parent-pad');
      }],
      ['the printed slip', 0, '#/borrow', async (page) => {
        await toSign(page);
        await signFor(page);
        await page.click('.wizard-nav button[type="submit"]');
        await page.waitForSelector('.sent-sign .ink');
        await openSlip(page);
      }],
    ];
    for (const scheme of ['light', 'dark']) {
      for (const [name, who, hash, then] of PAGES) {
        it(`${name}, ${scheme} theme: no serious or critical problems`, async (t) => {
          if (!axePath) { if (process.env.CI) throw new Error('axe-core is not installed'); t.skip('axe-core is not installed'); return; }
          const page = await open(t, { scheme });
          if (!page) return;
          if (who !== null) await signInAs(page, who);
          await page.goto(`${base}/?demo${hash}`);
          await page.waitForFunction(() => !document.querySelector('#view .skeleton, #view [aria-busy="true"]'));
          if (then) await then(page);
          await page.waitForTimeout(300);
          await page.evaluate(readFileSync(axePath, 'utf8')); // not a <script>: the site's security policy blocks those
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
