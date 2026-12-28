// The emails to students (sql/26_emails.sql). What a real Oracle writes is compared with
// tests/fixtures/emails.json by tests/oracle/emails.mjs. Here: do these emails read well in a
// mail program, on a phone and without pictures, and do they agree with the website?
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { serve } from './support/serve.mjs';
import { LABEL_SITE } from '../web/js/labels.js';
import { OFFICE } from '../web/js/rules.js';
import { firstName } from '../web/js/pages/home.js';

const at = (path) => new URL('../' + path, import.meta.url);
const read = (path) => readFileSync(at(path), 'utf8').replace(/\r\n/g, '\n');
const MAILS = JSON.parse(readFileSync(at('tests/fixtures/emails.json'), 'utf8'));
const SQL = read('sql/26_emails.sql');
const each = (check) => { for (const [kind, mail] of Object.entries(MAILS)) check(mail, kind); };
/** The words of an email, without its HTML. */
const words = (html) => html.replace(/<style>[\s\S]*?<\/style>|<title>[\s\S]*?<\/title>|<!--[\s\S]*?-->|<div style="display:none[\s\S]*?<\/div>/g, ' ').replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&#x2F;/g, '/').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

describe('the emails to students', () => {
  it('there is one for every kind that the database knows', () => {
    const kinds = SQL.match(/ck_mail_out_kind\s+CHECK \(kind IN \(([^)]*)\)/)[1].match(/[a-z]+/g);
    assert.deepEqual(Object.keys(MAILS).sort(), kinds.filter((k) => k !== 'test').sort());
  });

  it('use the same site, office number and first names as the website', () => {
    const constant = (name) => SQL.match(new RegExp(`${name}\\s+CONSTANT VARCHAR2\\(\\d+\\)\\s*:= '([^']*)'`))[1];
    assert.equal(constant('c_site'), LABEL_SITE);
    assert.equal(constant('c_office'), OFFICE);
    const list = (text) => [...text.matchAll(/'([a-z ]+)'/g)].map((m) => m[1]).join('').trim().split(/\s+/);
    const website = read('web/js/pages/home.js');
    assert.deepEqual(list(SQL.slice(SQL.indexOf('c_surnames CONSTANT'), SQL.indexOf('v_full VARCHAR2(200)'))),
      list(website.slice(website.indexOf('const SURNAME'), website.indexOf('export function firstName'))), 'the surnames');
    // what sql/27 expects of the database
    for (const [full, first] of [['Lim Jia Hui', 'Jia Hui'], ['Muhammad Haziq bin Ahmad Fauzi', 'Muhammad Haziq'], ['Priya a/p Raj Kumar', 'Priya'], ['  Emily   Chong ', 'Emily']]) {
      assert.equal(firstName(full), first);
      assert.ok(read('sql/27_email_tests.sql').includes(`stso_mail.first_name('${full}'), '${first}'`), full);
    }
  });

  it('fit into every mail server and mail program', () => {
    each(({ subject, text, html }, kind) => {
      assert.match(subject, /^STSO: /, kind);
      assert.ok(subject.length < 78, `${kind}: a phone cuts a longer subject off`);
      for (const [name, part] of [['text', text], ['html', html]]) {
        assert.match(part, /^[\x20-\x7e\r\n]*$/, `${kind}, ${name}: plain characters only`);
        assert.ok(!/[^\r]\n|\r[^\n]/.test(part), `${kind}, ${name}: lines end with CR and LF`);
        assert.ok(Math.max(...part.split('\r\n').map((l) => l.length)) < 900, `${kind}, ${name}: SMTP cuts lines after 998 characters`);
      }
      assert.ok(html.length < 100000, 'Gmail hides the end of an email over 102 KB');
      assert.doesNotMatch(html, /<script|<form|<input|\son\w+=|javascript:|@import|<link|<iframe/i, kind);
    });
  });

  it('lead only to the website, and never to the form for a password', () => {
    each(({ text, html }, kind) => {
      const links = [...html.matchAll(/(?:href|src)="([^"]*)"|url\(([^)]*)\)/g)].map((m) => m[1] || m[2]);
      assert.ok(links.length >= 2, kind);
      for (const link of links) assert.ok(link.startsWith(LABEL_SITE), `${kind}: ${link}`);
      for (const [link] of text.matchAll(/https?:\/\/\S+/g)) assert.ok(link.startsWith(LABEL_SITE), `${kind}: ${link}`);
      for (const link of links.filter((l) => l.includes('/assets/'))) {
        const file = at(`web/${link.slice(LABEL_SITE.length)}`);
        assert.ok(existsSync(file), link);
        assert.ok(statSync(file).size < 40000, `${link} is small enough for a slow phone`);
      }
      assert.match(html, /never asks for your password/, kind);
      assert.match(text, /never asks for your password/, kind);
    });
    assert.equal(MAILS.password.html.match(/<a /g).length, 1, 'the email that a thief would copy has no button');
  });

  it('say the same as plain text, for a mail program that shows no HTML', () => {
    const bare = (s) => s.replace(/https?:\/\/\S+/g, ' ').replace(/[^A-Za-z0-9]+/g, ' ').trim();
    each(({ text, html }, kind) => assert.equal(bare(words(html.slice(html.indexOf('<h1')))), bare(text), kind));
  });

  it('every picture has words or is only decoration', () => {
    each(({ html }, kind) => {
      for (const [img] of html.matchAll(/<img[^>]*>/g)) assert.match(img, / alt="[^"]*"/, kind);
      assert.match(html, /<html lang="en"/, kind);
    });
  });
});

describe('the emails in a browser', () => {
  let chromium = null;
  const need = createRequire(import.meta.url);
  try { ({ chromium } = need('playwright')); } catch { /* skipped below */ }
  let axe = null;
  try { axe = readFileSync(need.resolve('axe-core/axe.min.js'), 'utf8'); } catch { /* skipped below */ }
  let site; let mailbox; let browser = null;
  let why = chromium ? null : 'Playwright is not installed';
  before(async () => {
    site = await serve();
    // A mail program on another address, which loads the pictures from ours
    const pictures = `http://127.0.0.1:${site.address().port}/`;
    mailbox = createServer((req, res) => {
      const mail = MAILS[req.url.slice(1)];
      res.writeHead(mail ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
      res.end(mail ? mail.html.replaceAll(LABEL_SITE, pictures) : 'no such email');
    });
    await new Promise((done) => { mailbox.listen(0, '127.0.0.1', done); });
    if (!chromium) return;
    try { browser = await chromium.launch(); } catch (err) { why = `Chromium did not start: ${err.message.split('\n')[0]}`; }
  });
  after(async () => { if (browser) await browser.close(); site.close(); mailbox.close(); });

  for (const colorScheme of ['light', 'dark']) {
    it(`${colorScheme}: nothing is cut off on a small phone, everything can be read and tapped`, async (t) => {
      if (!browser) { if (process.env.CI) throw new Error(why); t.skip(why); return; }
      const ctx = await browser.newContext({ colorScheme, viewport: { width: 320, height: 700 } });
      t.after(() => ctx.close());
      const page = await ctx.newPage();
      const lost = [];
      page.on('requestfailed', (r) => lost.push(r.url()));
      page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) lost.push(r.url()); });
      for (const kind of Object.keys(MAILS)) {
        await page.goto(`http://localhost:${mailbox.address().port}/${kind}`, { waitUntil: 'networkidle' });
        const seen = await page.evaluate(() => ({
          wide: document.documentElement.scrollWidth,
          button: [...document.querySelectorAll('td[bgcolor="#ffc629"] a')].map((a) => a.getBoundingClientRect().height),
          crest: document.querySelector('img').naturalWidth,
        }));
        assert.ok(seen.wide <= 320, `${kind} is ${seen.wide} wide`);
        assert.ok(seen.button.every((h) => h >= 44), `${kind}: the button is ${seen.button} high`);
        assert.equal(seen.crest, 132, `${kind}: the crest is there, although the mail program is another website`);
        if (axe) {
          await page.evaluate(axe);
          const { violations } = await page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }));
          assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 120)).join(' | ')}`), [], `${kind}, ${colorScheme}`);
        }
      }
      assert.deepEqual(lost, []);
    });
  }

  it('still reads well where a mail program takes part of the design out', async (t) => {
    if (!browser) { if (process.env.CI) throw new Error(why); t.skip(why); return; }
    // Gmail's own connector left this of a real one: no style block, no classes, no "background:" in short.
    const cleaned = (html) => html.replace(/<style>[\s\S]*?<\/style>/, '').replace(/ class="[^"]*"/g, '').replace(/([";])background:[^;"]*;?/g, '$1');
    const page = await browser.newPage({ viewport: { width: 360, height: 700 } });
    t.after(() => page.close());
    for (const [kind, { html }] of Object.entries(MAILS)) {
      await page.setContent(cleaned(html).replaceAll(LABEL_SITE, `http://127.0.0.1:${site.address().port}/`));
      const seen = await page.evaluate(() => {
        const rgb = (c) => c.match(/[\d.]+/g).map(Number);
        const light = (c) => rgb(c).slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
        const paper = (e) => { for (let p = e; p; p = p.parentElement) { const c = getComputedStyle(p).backgroundColor; if (rgb(c)[3] !== 0) return c; } return 'rgb(255, 255, 255)'; };
        const pale = [];
        const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (words.nextNode()) {
          const e = words.currentNode.parentElement;
          if (!words.currentNode.data.trim() || !e.checkVisibility()) continue;
          const [a, b] = [light(getComputedStyle(e).color), light(paper(e))].sort((x, y) => y - x);
          if ((a + 0.05) / (b + 0.05) < 4.5) pale.push(words.currentNode.data);
        }
        return { pale, wide: document.documentElement.scrollWidth };
      });
      assert.deepEqual(seen.pale, [], `${kind}: words that nobody can see`);
      assert.ok(seen.wide <= 360, `${kind} is ${seen.wide} wide`);
    }
  });

  it('another website cannot show anything but the pictures of the emails', async (t) => {
    if (!browser) { if (process.env.CI) throw new Error(why); t.skip(why); return; }
    const ctx = await browser.newContext();
    t.after(() => ctx.close());
    const page = await ctx.newPage();
    await page.goto(`http://localhost:${mailbox.address().port}/due`);
    const show = (path) => page.evaluate((src) => new Promise((done) => { const i = new Image(); i.onload = () => done('shown'); i.onerror = () => done('refused'); i.src = src; }),
      `http://127.0.0.1:${site.address().port}/${path}`);
    assert.equal(await show('assets/mail/seats.png'), 'shown');
    assert.equal(await show('assets/stso-mark.png'), 'refused');
  });
});
