// The official website (website/) in a real browser, on a phone and a desktop.
// It has no database: everything it shows is in the folder.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serve, WEBSITE } from './support/serve.mjs';
import { CONTENT } from '../website/js/content.js';
import { PARTS, BEATS, noteAt } from '../website/js/music.js';
import { FAMILIES } from '../website/js/plan.js';

const require = createRequire(import.meta.url);
let chromium;
let axe;
try { ({ chromium } = require('playwright')); axe = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch { /* reported below */ }

it('both websites use the same seating plan and font files', () => {
  const same = (a, b) => assert.ok(readFileSync(new URL(`../${a}`, import.meta.url)).equals(readFileSync(new URL(`../${b}`, import.meta.url))), `${a} and ${b} are the same`);
  same('web/js/plan.js', 'website/js/plan.js');
  same('web/assets/fonts/archivo.woff2', 'website/assets/archivo.woff2');
});

it('every section on the stage has a part, and each part fits the piece', () => {
  const placed = FAMILIES.flatMap(([, n]) => n);
  for (const name of Object.keys(CONTENT.instruments)) {
    assert.ok(PARTS[name], `${name} has something to play`);
    assert.ok(placed.includes(name), `${name} has a place`);
  }
  for (const [name, [, part]] of Object.entries(PARTS)) {
    part.forEach(([at, len, notes], i) => {
      assert.ok(at >= 0 && at + len <= BEATS + 0.001, `${name} note ${i} ends in time`);
      assert.ok(notes.every((m) => m >= 28 && m <= 100), `${name} note ${i} can be played: ${notes}`);
      if (i) assert.ok(at >= part[i - 1][0], `${name} is in order`);
    });
  }
  assert.equal(PARTS.Violin[1].reduce((t, n) => t + n[1], 0), BEATS, 'the tune fills all 16 bars');
  assert.deepEqual([noteAt('Violin', 0.5).k, noteAt('Violin', 1).k, noteAt('Piccolo', 3).on], [0, 1, 0]);
});

describe('the official website', { skip: !chromium && 'playwright is not installed (npm install)', concurrency: 4 }, () => {
  let browser;
  let server;
  let base;
  before(async () => { server = await serve(0, '127.0.0.1', WEBSITE); base = `http://127.0.0.1:${server.address().port}`; browser = await chromium.launch(); });
  after(async () => { await browser?.close(); server?.close(); });

  async function open(t, { width = 390, height = 844, motion = 'reduce', path = '/', content = null } = {}) {
    const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: motion, hasTouch: width < 700 });
    t.after(() => ctx.close());
    const page = await ctx.newPage();
    const wrong = [];
    page.on('pageerror', (e) => wrong.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') wrong.push(m.text()); });
    page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) wrong.push(`asked an outside site: ${r.url()}`); });
    if (content) {
      await page.route('**/js/content.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `${readFileSync(new URL('../website/js/content.js', import.meta.url), 'utf8')}\nObject.assign(CONTENT, ${JSON.stringify(content)});` }));
    }
    await page.goto(base + path);
    await page.waitForSelector('html.ready');
    return { page, clean: () => assert.deepEqual(wrong, []) };
  }
  const go = (page, sel, k = 0) => page.evaluate(([q, n]) => { const e = document.querySelector(q); window.scrollTo({ top: e.getBoundingClientRect().top + window.scrollY + n * window.innerHeight, behavior: 'instant' }); }, [sel, k]);

  for (const [name, width, height] of [['phone', 390, 844], ['small phone', 320, 640], ['desktop', 1440, 900]]) {
    it(`${name}: nothing is cut off and nothing breaks`, async (t) => {
      const { page, clean } = await open(t, { width, height });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, 'no sideways scrolling');
      const h1 = await page.locator('h1').evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return [b.left, b.right, b.top, window.innerWidth]; });
      assert.ok(h1[0] >= 0 && h1[1] <= h1[3] && h1[2] > 60, `the name fits: ${h1}`);
      const small = await page.evaluate(() => [...document.querySelectorAll('a:not(p a), button')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.textContent));
      assert.deepEqual(small, [], 'buttons and menu links are easy to tap');
      clean();
    });
    if (name === 'small phone') continue;
    it(`${name}: no serious accessibility problems`, async (t) => {
      const { page } = await open(t, { width, height });
      await page.evaluate(axe);
      for (const [sel, k] of [['#hall', 0], ['#podium', 0.2], ['[data-scene="Strings"].scene', 0.2], ['#concerts', 0], ['#join', 0]]) {
        await go(page, sel, k);
        await page.waitForTimeout(500);
        const found = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`));
        assert.deepEqual(found, [], `at ${sel}`);
      }
    });
  }

  it('conducting: the piece starts, follows the pointer and stops', async (t) => {
    const { page, clean } = await open(t, { width: 1280, height: 800, motion: 'no-preference' });
    await page.click('#take');
    await page.waitForFunction(() => document.body.dataset.scene === 'podium');
    await page.waitForTimeout(700);
    await page.click('#music');
    assert.equal(await page.textContent('#music'), 'Stop');
    await page.mouse.move(420, 470, { steps: 4 });
    await page.waitForFunction(() => document.querySelector('#who').textContent.length > 2);
    const first = await page.textContent('#who');
    await page.mouse.move(860, 480, { steps: 8 });
    await page.waitForFunction((n) => { const now = document.querySelector('#who').textContent; return now && now !== n; }, first);
    await page.click('[data-family="Brass"]');
    assert.equal(await page.getAttribute('[data-family="Brass"]', 'aria-pressed'), 'true');
    await page.click('#music');
    assert.equal(await page.textContent('#music'), 'Start the music');
    // Scrolling away stops it too.
    await page.click('#music');
    await go(page, '#concerts');
    await page.waitForFunction(() => document.querySelector('#music').textContent === 'Start the music');
    clean();
  });

  it('the music never distorts, even with every section leading', async (t) => {
    const { page } = await open(t);
    const peak = await page.evaluate(async () => {
      const { makeBand, PARTS, BPM } = await import('/js/music.js');
      const loud = async (from, lead) => {
        const ctx = new OfflineAudioContext(2, 44100 * 5, 44100);
        const band = makeBand(ctx);
        Object.keys(PARTS).forEach((n) => band.lead(n, lead));
        band.schedule(from, from + 8, (-from * 60) / BPM + 0.1);
        return (await ctx.startRendering()).getChannelData(0).reduce((m, x) => Math.max(m, Math.abs(x)), 0);
      };
      return { all: await loud(56, 1), soft: await loud(0, 0) };
    });
    assert.ok(peak.all < 0.99, `loudest moment ${peak.all}`);
    assert.ok(peak.soft > 0.03, `softest playing can be heard: ${peak.soft}`);
  });

  it('says honestly when no concert is planned, and lists what is missing only in a draft', async (t) => {
    const { page } = await open(t, { content: { nextConcert: null } });
    assert.match(await page.textContent('#next-body'), /isn’t set yet/);
    assert.equal(await page.locator('.draft').count(), 0);
    const draft = await open(t, { path: '/?draft' });
    assert.match(await draft.page.textContent('.draft'), /The next concert/);
  });

  it('shows a concert as a ticket in Malaysia time, and drops it once it is over', async (t) => {
    const next = { title: 'Test <Concert>', date: '2099-07-17', start: '19:30', end: '21:00', venue: 'School hall, Ipoh', tickets: 'Free entry', link: 'javascript:alert(1)' };
    const { page, clean } = await open(t, { content: { nextConcert: next, photos: [{ src: 'assets/share.png', alt: 'Test', width: 1200, height: 630 }] } });
    const text = await page.textContent('.ticket');
    assert.match(text, /17July2099.*Test <Concert>.*Friday, 7:30 pm to 9 pm.*School hall, Ipoh.*Free entry/s);
    assert.doesNotMatch(text, /Get tickets/, 'only https links are used');
    const ics = decodeURIComponent(await page.getAttribute('#ics', 'href'));
    assert.match(ics, /DTSTART:20990717T113000Z\r\nDTEND:20990717T130000Z/);
    assert.match(ics, /LOCATION:School hall\\, Ipoh/);
    assert.equal(await page.locator('#photos img').isVisible(), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
    clean();
    const old = await open(t, { content: { nextConcert: { ...next, date: '2020-01-01' } } });
    assert.equal(await old.page.locator('.ticket').count(), 0);
  });
});

it('the page names only files that exist', () => {
  const html = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
  const files = [...html.matchAll(/(?:src|href|content)="((?:assets|css|js)\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(files.length > 5);
  files.forEach((f) => assert.ok(existsSync(new URL(`../website/${f}`, import.meta.url)), f));
});
