// Browser tests of the teachers' Emails screen (apex/stso-mail.js) on the practice page
// (tests/teachers/). mock-mail.js stands in for the database and follows its rules;
// tests/oracle/mail_tests.sql tests those on a real Oracle, and tests/emails.test.mjs
// the emails themselves. docs/EMAILS.md says how it works. Made-up names only.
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
const MAILS = JSON.parse(readFileSync(new URL('./fixtures/emails.json', import.meta.url), 'utf8'));

describe("the teachers' Emails screen", () => {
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

  async function open(t, at = '#emails', { width = 1280, height = 900, scheme = 'light', large = false, touch = false } = {}) {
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
    if (at === '#emails') await shown(page, 'approved');
    return page;
  }
  /** Waits until this email is the one on the screen, as tall as it is. */
  const shown = (page, kind) => page.waitForFunction(([subject, words]) => {
    const frame = document.querySelector('.stso-mail-letter iframe');
    return document.querySelector('.stso-mail-letter h3')?.textContent === subject && frame.contentDocument?.body?.textContent.includes(words)
      && Math.abs(frame.offsetHeight - frame.contentDocument.body.offsetHeight) < 2;
  }, [MAILS[kind].subject, MAILS[kind].text.split('\r\n')[0]]);
  const row = (page, words, nth = 0) => page.waitForSelector(`.stso-mail-out li:has-text("${words}") >> nth=${nth}`);
  const says = (page, words) => page.waitForSelector(`.stso-logins-status:has-text("${words}")`);
  const asked = (page, job) => page.evaluate((j) => window.mockLog.filter((l) => l.x01 === j), job);

  it('shows every email as it arrives, and when it goes out', async (t) => {
    const page = await open(t, '');
    if (!page) return;
    await page.click('.stso-menu summary:has-text("All Records")');
    await page.click('.stso-page-link:has-text("Emails")');
    await shown(page, 'approved');
    assert.equal(await page.evaluate(() => location.hash), '#emails');
    const kinds = await page.locator('.stso-mail-kind').evaluateAll((all) => all.map((b) => b.dataset.kind));
    assert.deepEqual([...kinds].sort(), Object.keys(MAILS).sort(), 'the same as sql/26_emails.sql sends');
    for (const kind of kinds) {
      await page.click(`.stso-mail-kind[data-kind="${kind}"]`);
      await shown(page, kind);
      assert.equal(await page.locator('.stso-mail-kind[aria-pressed="true"]').getAttribute('data-kind'), kind);
    }
    const inside = await page.evaluate(() => {
      const frame = document.querySelector('.stso-mail-letter iframe');
      return { may: frame.getAttribute('sandbox'), links: frame.contentDocument.links.length, picture: frame.contentDocument.images[0].naturalWidth };
    });
    assert.deepEqual(inside, { may: 'allow-same-origin', links: 0, picture: 132 }, 'nothing in it can run or be pressed, and the pictures are there');
    await page.goBack();
    await page.waitForFunction(() => location.hash === '' && !document.querySelector('dialog.stso-mail'));
    assert.deepEqual(page.problems, []);
  });

  it('sends a test of the chosen email, to yourself or to a school mailbox', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.click('.stso-mail-kind[data-kind="late"]');
    const box = '.stso-mail-test input';
    assert.equal(await page.inputValue(box), 'tan.meiling@stso.example.com');
    await page.fill(box, 'somebody@example.com');
    await page.click('text=Send the test');
    await page.waitForSelector('.stso-mail-test .is-error:has-text("one that ends in @moe-dl.edu.my")');
    await page.fill(box, 'm-1234567@moe-dl.edu.my');
    await page.press(box, 'Enter');
    await page.waitForSelector('.stso-mail-test [role="status"]:has-text("The test is on its way to m-1234567@moe-dl.edu.my.")');
    assert.equal(await page.locator('.stso-mail-test .is-error').count(), 0);
    assert.deepEqual((await asked(page, 'mail_test')).map((l) => [l.x03, l.x04]), [['late', 'somebody@example.com'], ['late', 'm-1234567@moe-dl.edu.my']]);
    const text = await (await row(page, 'test')).innerText();
    assert.match(text, /^A teacher\u2019s test\s+On its way\s+Test\. /);
    assert.deepEqual(page.problems, []);
  });

  it('lists what went out, finds a student, and tries again', async (t) => {
    const page = await open(t);
    if (!page) return;
    const failed = await row(page, 'Not sent');
    assert.match(await failed.innerText(), /^Wong Jia Le, 2 Amanah\s+Not sent\s+Approved, request 39\. .*\s+The mail server said: .* \(address\) is full\./);
    await page.click('.stso-mail-out button:text-is("Try again")');
    await says(page, 'We try again now.');
    assert.match(await (await row(page, 'Wong Jia Le')).innerText(), /On its way/);
    assert.equal(await page.locator('.stso-mail-out button').count(), 0);
    await page.fill('.stso-mail-out input', 'haziq');
    await page.waitForFunction(() => { const all = [...document.querySelectorAll('.stso-mail-out li')]; return all.length && all.every((li) => li.textContent.includes('Haziq')); });
    await page.fill('.stso-mail-out input', 'nobody');
    await page.waitForSelector('.stso-mail-out li:text-is("No email to a student with that name.")');
    assert.deepEqual(page.problems, []);
  });

  it('switched off, nobody gets one; switched on, an answer to a request sends one', async (t) => {
    const page = await open(t);
    if (!page) return;
    /** Turns a request down on the first page, and comes back. */
    const decide = async (loan) => {
      await page.click('.stso-mail .stso-logins-back');
      await page.waitForFunction(() => location.hash === '' && !document.querySelector('dialog.stso-mail'));
      await page.click('.stso-tasks button:has-text("Approve Requests")');
      await page.click(`.todo-card:has([data-todo="reject"][data-loan="${loan}"]) [data-todo="open"]`);
      await page.click(`[data-todo="reject"][data-loan="${loan}"]`);
      await page.waitForSelector('.t-Alert--success');
      await page.evaluate(() => { location.hash = '#emails'; });
      await shown(page, 'approved');
    };
    await page.click('text=Switch emails off');
    await says(page, 'Emails are off. Nobody gets one until you switch them on again.');
    await page.waitForSelector('.stso-mail-power h3:text-is("Emails are off")');
    const before = await page.locator('.stso-mail-out li').count();
    await decide(41);
    assert.equal(await page.locator('.stso-mail-out li').count(), before, 'no email while they are off');
    await page.click('text=Switch emails on');
    await says(page, 'Emails are on. Students get them from now on.');
    await decide(42);
    assert.match(await (await row(page, 'request 42')).innerText(), /^Muhammad Haziq bin Rahman, 4 Dedikasi\s+On its way\s+Not approved, request 42\. /);
    assert.deepEqual(page.problems, []);
  });

  it('says how many get a reminder at once', async (t) => {
    const page = await open(t);
    if (!page) return;
    const { list } = await page.evaluate(async () => ({ list: await window.apex.server.process('TODO_ACTION', { x01: 'mail_list' }) }));
    for (const [n, words] of [[0, 'switch them on.'], [1, 'on. 1 student gets a reminder at once,'], [3, 'on. 3 students get a reminder at once,']]) {
      await page.evaluate((a) => { window.mockNext = (d) => (d.x01 === 'mail_list' ? a : null); }, { ...list, on: false, reminders: n });
      await page.fill('.stso-mail-out input', String(n));
      await page.waitForFunction((w) => document.querySelector('.stso-mail-power p').textContent.includes(w), words);
    }
    await page.evaluate((a) => { window.mockNext = (d) => (d.x01 === 'mail_list' ? a : null); }, { ...list, every_hour: false });
    await page.fill('.stso-mail-out input', 'x');
    await page.waitForSelector('.stso-mail-power :text("The hourly job of the database does not run.")');
  });

  it('keeps the sender, and says which address is wrong', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.click('summary:has-text("Sender, for the person")');
    const [name, address, reply] = ['Name of the sender', 'Address of the sender', 'Where answers go'].map((l) => page.locator(`.stso-mail-form label:has-text("${l}") input`));
    assert.deepEqual([await name.inputValue(), await address.inputValue(), await reply.inputValue()], ['Sam Tet Symphony Orchestra', 'dbtools-apexext-noreply@oracleapex.com', '']);
    await reply.fill('the office');
    await page.click('text=Save the sender');
    await page.waitForSelector('.stso-mail-form label:has-text("Where answers go") .is-error');
    await reply.fill('office@school.example.my');
    await address.fill('stso@');
    await page.click('text=Save the sender');
    await page.waitForSelector('.stso-mail-form label:has-text("Address of the sender") .is-error');
    assert.equal(await page.locator('.stso-mail-form .is-error').count(), 1);
    await address.fill('stso@school.example.my');
    await name.fill('STSO "Ipoh"');
    await page.click('text=Save the sender');
    await says(page, 'Saved. Send yourself a test');
    assert.equal(await name.inputValue(), 'STSO Ipoh', 'as the database keeps it');
    assert.equal(await page.textContent('.stso-mail-from'), 'From STSO Ipoh');
    assert.deepEqual(page.problems, []);
  });

  it('says what is missing when the script did not run yet', async (t) => {
    const page = await open(t, '');
    if (!page) return;
    await page.waitForSelector('.stso-open-logins');
    await page.evaluate(() => { window.mockNext = (d) => (d.x01.startsWith('mail_') ? { ok: false, message: 'Unknown job.' } : null); location.hash = '#emails'; });
    await says(page, 'Emails need one more step on the database (26_emails.sql)');
    assert.equal(await page.locator('.stso-mail-kind').count(), 0);
  });

  it('keeps the page address under an APEX <base> tag and fits with Universal Theme list margins', async (t) => {
    const page = await open(t, '?session=12345');
    if (!page) return;
    await page.waitForSelector('.stso-open-logins');
    const before = await page.evaluate(() => {
      const base = document.createElement('base');
      base.href = '/ords/';
      document.head.prepend(base);
      const style = document.createElement('style');
      style.textContent = 'ul, ol { margin: 0 0 8px 16px; }';
      document.head.append(style);
      return location.pathname + location.search;
    });
    await page.click('.stso-menu summary:has-text("All Records")');
    await page.click('.stso-page-link:has-text("Emails")');
    await shown(page, 'approved');
    const opened = await page.evaluate(() => {
      const dlg = document.querySelector('dialog.stso-mail');
      const list = dlg.querySelector('.stso-signin-list');
      return {
        here: location.pathname + location.search,
        hash: location.hash,
        wide: dlg.scrollWidth > dlg.clientWidth,
        marginLeft: getComputedStyle(list).marginLeft,
      };
    });
    assert.equal(opened.here, before, 'opening Emails keeps the app path and session query');
    assert.equal(opened.hash, '#emails');
    assert.equal(opened.wide, false, 'Emails does not overflow sideways with Universal Theme ul margins');
    assert.equal(opened.marginLeft, '0px');
    await page.click('.stso-mail .stso-logins-back');
    await page.waitForFunction(() => location.hash === '' && !document.querySelector('dialog.stso-mail'));
    assert.equal(await page.evaluate(() => location.pathname + location.search), before);
    assert.deepEqual(page.problems, []);
  });

  /** The screen in its different states, one after another. look runs on each. */
  async function tour(page, look) {
    await look('on');
    await page.click('summary:has-text("Sender, for the person")');
    await page.fill('.stso-mail-test input', 'nobody');
    await page.click('text=Send the test');
    await page.waitForSelector('.stso-mail-test .is-error');
    await look('with a wrong address and the sender');
    await page.click('text=Switch emails off');
    await page.waitForSelector('.stso-mail-power h3:text-is("Emails are off")');
    await look('off');
  }
  for (const [width, large, scheme] of [[1280, false, 'light'], [390, false, 'dark'], [360, true, 'light']]) {
    it(`is easy to read and to press (${width}px, ${scheme}${large ? ', Bigger Text' : ''})`, async (t) => {
      const page = await open(t, '#emails', { width, height: 800, large, scheme, touch: width < 640 });
      if (!page) return;
      await tour(page, async (where) => {
        const { small, tiny, wide } = await page.evaluate(() => {
          const top = document.querySelector('dialog.stso-mail');
          const out = { small: [], tiny: [], wide: top.scrollWidth > top.clientWidth };
          for (const el of top.querySelectorAll('*')) {
            if (!el.checkVisibility({ visibilityProperty: true })) continue;
            const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
            if (text && parseFloat(getComputedStyle(el).fontSize) < 16) out.small.push(`${el.className} ${el.textContent.trim().slice(0, 24)}`);
            if (el.matches('button, summary, input') && el.getBoundingClientRect().height < 43.9) out.tiny.push(`${el.className} ${el.textContent.trim().slice(0, 24)}`);
          }
          return out;
        });
        assert.deepEqual(small, [], `text under 16px: ${where}`);
        assert.deepEqual(tiny, [], `controls under 44px tall: ${where}`);
        assert.equal(wide, false, `nothing sticks out sideways: ${where}`);
      });
      if (width < 640) { // the list is long there: the email comes into view
        await page.click('.stso-mail-kind[data-kind="received"]');
        await shown(page, 'received');
        await page.waitForFunction(() => { const { top } = document.querySelector('.stso-mail-letter').getBoundingClientRect(); return top >= 0 && top < 300; });
      }
      assert.deepEqual(page.problems, []);
    });
  }

  for (const scheme of ['light', 'dark']) {
    it(`passes an axe WCAG 2.2 AA scan (${scheme})`, async (t) => {
      if (!axePath) { if (process.env.CI) throw new Error('axe-core is not installed'); t.skip('axe-core is not installed'); return; }
      const page = await open(t, '#emails', { scheme });
      if (!page) return;
      await page.addScriptTag({ path: axePath });
      await tour(page, async (where) => {
        const found = await page.evaluate(async () => {
          await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
          const r = await window.axe.run('dialog.stso-mail', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
          return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`);
        });
        assert.deepEqual(found, [], where);
      });
    });
  }
});
