// The official website (website/) in a real browser: every page, three languages,
// from a small phone to a desktop. It has no database, and the tests also check
// that it asks no other site for anything before a visitor presses play.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serve, WEBSITE } from './support/serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
let axe;
try { ({ chromium } = require('playwright')); axe = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch { /* reported below */ }

const PAGES = ['index', 'story', 'concerts', 'join', 'support', 'privacy', 'credits', '404'];

describe('the official website', { skip: !chromium && 'playwright is not installed (npm install)', concurrency: 3 }, () => {
  let browser;
  let server;
  let base;
  before(async () => { server = await serve(0, '127.0.0.1', WEBSITE); base = `http://127.0.0.1:${server.address().port}`; browser = await chromium.launch(); });
  after(async () => { await browser?.close(); server?.close(); });

  async function open(t, { width = 390, height = 844, motion = 'reduce', path = '/index.html', content = null, before = '' } = {}) {
    const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: motion, hasTouch: width < 700, locale: 'en-GB' });
    t.after(() => ctx.close());
    const page = await ctx.newPage();
    if (before) await page.addInitScript(before);
    const wrong = [];
    const outside = [];
    await page.route((u) => !u.href.startsWith(base) && u.protocol.startsWith('http'), (r) => { outside.push(r.request().url()); return r.abort(); });
    page.on('pageerror', (e) => wrong.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !outside.length) wrong.push(m.text()); });
    if (content) {
      await page.route('**/js/content.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `${readFileSync(new URL('../website/js/content.js', import.meta.url), 'utf8')}\nObject.assign(CONTENT, ${JSON.stringify(content)});` }));
    }
    await page.goto(base + path);
    await page.waitForSelector('html.ready');
    return { page, outside, clean: () => { assert.deepEqual(wrong, [], 'no errors'); assert.deepEqual(outside, [], 'nothing asked from other sites'); } };
  }
  const go = (page, sel, k = 0) => page.evaluate(([q, n]) => { const e = document.querySelector(q); window.scrollTo({ top: e.getBoundingClientRect().top + window.scrollY + n * window.innerHeight, behavior: 'instant' }); }, [sel, k]);

  /** Words that stick out of the screen or their column, or are broken in the middle, and buttons that are hard to tap. Rows made to be scrolled sideways don't count. */
  const problems = (page) => page.evaluate(() => {
    const wide = window.innerWidth;
    const scrolls = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowX)) return true; return false; };
    const out = [];
    if (document.documentElement.scrollWidth > wide) out.push(`the page is ${document.documentElement.scrollWidth - wide} px too wide`);
    for (const e of document.querySelectorAll('h1, h2, h3, p, a, button, summary, b, span, li')) {
      if (!e.checkVisibility({ visibilityProperty: true }) || e.closest('.skip, svg') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || scrolls(e)) continue;
      const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect();
      if (b.width && (b.left < -1 || b.right > wide + 1)) out.push(`cut off: "${e.textContent.trim().slice(0, 40)}" ${Math.round(b.left)} to ${Math.round(b.right)}`);
      const own = e.getBoundingClientRect(); // on a wide screen, the big years and instrument names have room beside their column
      if (own.width > 1 && !(wide >= 900 && e.matches('.year, .chair-now h2')) && b.right > own.right + 1.5) out.push(`wider than its column: "${e.textContent.trim().slice(0, 40)}" by ${Math.round(b.right - own.right)} px`);
      for (const n of e.childNodes) for (const m of n.nodeType === 3 ? n.data.matchAll(/[\p{Script=Latin}\d]{2,}/gu) : []) {
        r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        if (new Set([...r.getClientRects()].filter((q) => q.width).map((q) => Math.round(q.top))).size > 1) out.push(`broken in two: "${m[0]}"`);
      }
    }
    for (const e of document.querySelectorAll('a:not(p a), a.btn, button, summary')) {
      const b = e.getBoundingClientRect();
      if (e.checkVisibility({ visibilityProperty: true }) && !e.closest('.skip') && (b.height < 44 || b.width < 40)) out.push(`hard to tap: "${e.textContent.trim().slice(0, 40)}" ${Math.round(b.width)} by ${Math.round(b.height)}`);
    }
    return out;
  });

  for (const [name, width, height] of [['small phone', 320, 640], ['phone', 390, 844], ['tablet', 820, 1100], ['phone on its side', 844, 390], ['small laptop', 920, 700], ['laptop', 1280, 680], ['desktop', 1600, 1000]]) {
    for (const p of PAGES) {
      it(`${p} on a ${name}: nothing is cut off, in any language`, async (t) => {
        for (const lang of ['en', 'zh', 'ms']) {
          const { page, clean } = await open(t, { width, height, path: `/${p}.html?lang=${lang}` });
          assert.deepEqual(await problems(page), [], lang);
          if (p === 'join') {
            await page.click('[data-chair="Baritone Saxophone"]');
            await page.waitForTimeout(60);
            assert.deepEqual(await problems(page), [], `${lang}, in a chair`);
          }
          if (p === 'support') {
            for (const lamp of ['chairs', 'scores', 'trips']) await page.click(`[data-lamp="${lamp}"]`);
            await page.waitForSelector('#give.is-lit');
            assert.deepEqual(await problems(page), [], `${lang}, with the lights on`);
          }
          clean();
          await page.close();
        }
      });
    }
  }

  const PLACES = {
    index: [['#hall', 0], ['#podium', 0.2], ['.real', 2.2], ['#news-list', 0], ['#news-more', 0], ['#next', 0], ['.grew', 0], ['#join', 0]],
    story: [['#grow', 0], ['[data-year="2009"]', -0.2], ['#awards', 0], ['.since', 0]],
    concerts: [['#open', 0], ['#speranza', 0], ['#reverie', 0], ['#memoire', 0], ['#istanbul', 0], ['#listen', 0], ['#programme', 0], ['#visit', 0], ['.visit-how', 0]],
    join: [['#chairs', 0], ['#how', 0], ['.borrow', 0], ['#help', 0]],
    support: [['#give', 0], ['#talk', 0], ['.letter', 0], ['.pay', 0], ['.whom', 0], ['footer', 0]],
    privacy: [['.opening', 0], ['#notice', 0], ['footer', 0]],
    credits: [['.opening', 0], ['#more', 0]],
    404: [['.lost', 0]],
  };
  for (const [name, width, height] of [['phone', 390, 844], ['desktop', 1440, 900]]) {
    for (const p of PAGES) {
      it(`${p} on a ${name}: no serious accessibility problems`, async (t) => {
        const { page } = await open(t, { width, height, path: `/${p}.html` });
        await page.evaluate(axe);
        if (p === 'story') await page.evaluate(() => { document.querySelector('.score-all').open = true; });
        for (const [sel, k] of PLACES[p]) {
          await go(page, sel, k);
          await page.waitForTimeout(350);
          const found = await page.evaluate(async () => (await window.axe.run({ exclude: ['.art svg', '.stave svg'] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`));
          assert.deepEqual(found, [], `at ${sel}`);
        }
      });
    }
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

  it('the lights on the stage become the photo of the orchestra, with or without motion', async (t) => {
    for (const motion of ['no-preference', 'reduce']) {
      const { page, clean } = await open(t, { width: 1280, height: 800, motion });
      const seen = () => page.evaluate(() => [Number(document.querySelector('#real').style.opacity || 0), document.querySelector('#hall').classList.contains('is-real')]);
      assert.deepEqual(await seen(), [0, false], 'the photo is hidden at first');
      // The points of light get ready while the visitor is still at the top.
      if (motion === 'no-preference') await page.waitForFunction(() => document.querySelector('#dots').width === window.innerWidth);
      for (const k of [0.3, 0.9, 1.6]) { await go(page, '.real', k); await page.waitForTimeout(150); }
      const [lights, photo] = await page.evaluate(() => new Promise((done) => {
        const r = document.querySelector('.real');
        const H = window.innerHeight;
        window.scrollTo({ top: r.offsetTop - H * 0.75 + 0.45 * (r.offsetHeight - H * 0.55), behavior: 'instant' }); // halfway through the flight
        setTimeout(() => {
          window.dispatchEvent(new Event('scroll')); // the page draws the next frame...
          requestAnimationFrame(() => { // ...and this looks at it before it is shown
            const c = document.createElement('canvas'); c.width = 160; c.height = 100;
            const g = c.getContext('2d'); g.drawImage(document.querySelector('#dots'), 0, 0, 160, 100);
            done([g.getImageData(0, 0, 160, 100).data.filter((v, i) => i % 4 === 3 && v > 30).length, Number(document.querySelector('#real').style.opacity)]);
          });
        }, 200);
      }));
      if (motion === 'reduce') assert.ok(lights === 0 && photo > 0, `without motion the photo fades in: ${lights}, ${photo}`);
      else assert.ok(lights > 800 && photo === 0, `the lights are in the air and the photo isn't there yet: ${lights}, ${photo}`);
      await page.evaluate(() => { const r = document.querySelector('.real'); window.scrollTo({ top: r.offsetTop + r.offsetHeight - window.innerHeight, behavior: 'instant' }); });
      await page.waitForFunction(() => document.querySelector('#hall').classList.contains('is-real'));
      await page.waitForFunction(() => Number(document.querySelector('#real').style.opacity) === 1);
      clean();
    }
  });

  it('no words slide under the see-through bar at the top', async (t) => {
    const home = ['/index.html', '#hall', '.open h1, .open-row > *, .podium-words > *, #music, #families, .real-words > *'];
    const story = ['/story.html', '.grow', '.chapter > *'];
    const lost = ['/404.html', 'body', '.lost > :not(canvas)'];
    await Promise.all([[390, 844, home], [844, 390, home], [1280, 800, home], [844, 390, story], [1280, 800, story], [844, 390, lost]].map(async ([width, height, [path, all, some]]) => {
      const { page } = await open(t, { width, height, path });
      const bad = await page.evaluate(async ([part, sel]) => {
        const words = [...document.querySelectorAll(sel)];
        const bar = [...document.querySelectorAll('.top-name, .top-links, .top .langs, .top #menu-btn')].filter((e) => e.offsetWidth).map((e) => e.getBoundingClientRect());
        const strength = (e) => { let o = 1; for (let x = e; x; x = x.parentElement) o *= Number(getComputedStyle(x).opacity); return o; };
        const found = [];
        for (let y = 0; y < document.querySelector(part).offsetHeight; y += window.innerHeight * 0.06) {
          window.scrollTo({ top: y, behavior: 'instant' });
          await new Promise((go) => { requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(go))); });
          if (getComputedStyle(document.querySelector('.top')).backgroundColor === 'rgb(0, 0, 0)') continue; // the black bar hides what is under it
          for (const e of words) {
            const r = e.getBoundingClientRect();
            const o = strength(e);
            if (o > 0.35 && bar.some((b) => r.left < b.right && r.right > b.left && r.top < b.bottom - 8 && r.bottom > b.top + 8)) found.push(`${(y / window.innerHeight).toFixed(2)} ${e.id || e.className || e.tagName} ${o.toFixed(2)}`);
          }
        }
        return found;
      }, [all, some]);
      assert.deepEqual(bad, [], `${path}, ${width} × ${height}`);
      await page.close();
    }));
  });

  it('the stage still fills the screen after a phone has shrunk its address bar', async (t) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 754 }, isMobile: true, hasTouch: true });
    t.after(() => ctx.close());
    const page = await ctx.newPage();
    // A browser on a computer has no such bar, so the page is told that 100svh is 90 px less than the screen.
    await page.route('**/*.css', async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace(/([\d.]+)svh/g, (_, n) => `${n * 6.64}px`) }); });
    for (const [path, view, end] of [['/index.html', '.hall-view', '#hall'], ['/story.html', '.grow', '.grow']]) {
      await page.goto(base + path);
      await page.waitForSelector('html.ready');
      const short = await page.evaluate(async ([v, e]) => {
        const found = [];
        for (let y = 0; y < document.querySelector(e).offsetHeight - window.innerHeight - 4; y += window.innerHeight * 0.5) {
          window.scrollTo({ top: y, behavior: 'instant' });
          await new Promise((go2) => { requestAnimationFrame(() => requestAnimationFrame(go2)); });
          const b = document.querySelector(v).getBoundingClientRect();
          if (b.top > 0.5 || b.bottom < window.innerHeight - 0.5) found.push([Math.round(y), Math.round(b.top), Math.round(b.bottom)]);
        }
        return found;
      }, [view, end]);
      assert.deepEqual(short, [], `${path}: the floor reaches from the top to the bottom of the screen`);
    }
  });

  it('the stage is drawn with fewer pixels only on a phone where that helps, and never while it rests', async (t) => {
    // The browser's clock is replaced: `pace` says how long a frame takes, in milliseconds, for a stage of so many pixels.
    const clock = (pace) => `{
      let now = performance.now(); let n = 0; const jobs = new Map(); window.wide = [];
      performance.now = () => now; window.isResting = () => !jobs.size;
      window.requestAnimationFrame = (f) => { n += 1; jobs.set(n, f); return n; }; window.cancelAnimationFrame = (i) => jobs.delete(i);
      const next = () => { const c = document.querySelector('#stage'); now += (${pace})(c ? c.width * c.height : 0); const all = [...jobs.values()]; jobs.clear(); all.forEach((f) => f(now)); if (c && all.length) window.wide.push(c.width); setTimeout(next, 1); };
      next();
    }`;
    const width = (page) => page.evaluate(() => document.querySelector('#stage').width);
    await Promise.all([
      ['a good phone', '() => 16', (w) => w.every((n) => n === 390)],
      ['an iPhone that saves its battery', '() => 33', (w) => w.slice(-60).every((n) => n === 390)],
      ['a slow phone', '(px) => 10 + px / 8000', (w) => w.slice(-60).every((n) => n < 260)],
      ['a phone that is slow whatever is drawn', '() => 60', (w) => w.slice(-60).every((n) => n === 390)],
    ].map(async ([who, pace, right]) => {
      const { page, clean } = await open(t, { motion: 'no-preference', before: clock(pace) });
      await page.waitForFunction(() => window.wide.length > 20 && window.isResting());
      assert.deepEqual(await page.evaluate(() => [...new Set(window.wide)]), [390], `${who}: the opening is sharp`);
      await go(page, '#podium');
      await page.click('#music');
      await page.waitForFunction((n) => window.wide.length > n, await page.evaluate(() => window.wide.length + 170));
      const wide = await page.evaluate(() => window.wide);
      assert.ok(right(wide), `${who}: ${[...new Set(wide)]} and at the end ${wide.at(-1)}`);
      await page.click('#music');
      await page.waitForFunction(() => window.isResting());
      assert.equal(await width(page), 390, `${who}: sharp again when the music stops`);
      clean();
    }));
  });

  it('the orchestra grows with the story, and plays while it does', async (t) => {
    const { page, clean } = await open(t, { width: 1280, height: 800, path: '/story.html' });
    const black = () => page.evaluate(() => { const c = document.querySelector('#stage'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 30 && d[i + 1] < 30) n += 1; return n; });
    const seen = [await black()];
    for (const year of [2003, 2006, 2009, 2011, 2014]) { await go(page, `[data-year="${year}"]`, 0.1); await page.waitForTimeout(300); seen.push(await black()); }
    assert.equal(seen[0], 0, 'the stage starts empty');
    for (let i = 1; i < 5; i += 1) assert.ok(seen[i] > seen[i - 1] * 1.1, `more players each time: ${seen}`);
    await page.click('#grow-sound');
    assert.deepEqual([await page.textContent('#grow-sound'), await page.getAttribute('#grow-sound', 'aria-pressed')], ['Turn the sound off', 'true']);
    await go(page, '#awards');
    await page.waitForFunction(() => document.querySelector('#grow-sound').getAttribute('aria-pressed') === 'false');
    clean();
  });

  it('the awards can be played, read and reached with the keyboard', async (t) => {
    const { page, clean } = await open(t, { path: '/story.html' });
    await go(page, '#awards');
    assert.equal(await page.textContent('#score-now'), 'Choose a year to hear it.');
    assert.equal(await page.locator('.chord').count(), 25);
    assert.match(await page.textContent('#awards-p'), /115 results .* 45 of them are gold/);
    assert.ok(await page.evaluate(() => document.querySelector('#score').scrollLeft > 100), 'on a phone the newest results show first');
    await page.click('.chord:last-child');
    assert.match(await page.textContent('#score-now'), /^2026 .*Senior string orchestra: Gold with Honour/);
    await page.click('#awards-play');
    assert.equal(await page.textContent('#awards-play'), 'Stop');
    await page.waitForFunction(() => document.querySelector('#score-now').textContent.startsWith('2011'));
    await page.click('#awards-play');
    assert.equal(await page.textContent('#awards-play'), 'Play 2011 to 2026');
    await page.focus('.chord:nth-child(12)');
    assert.match(await page.textContent('#score-now'), /Osaka/);
    clean();
  });

  it('each concert changes the lights, and its colours are easy to read', async (t) => {
    const { page, clean } = await open(t, { width: 1280, height: 800, path: '/concerts.html' });
    const lit = () => page.evaluate(() => { const a = document.querySelector('.is-lit'); return a && [a.textContent, getComputedStyle(a).backgroundColor]; });
    const first = await lit();
    assert.match(first[0], /2026 Céleste/);
    await page.hover('#rig li:nth-child(4) a');
    const third = await lit();
    assert.match(third[0], /2023 Bella Vista/);
    assert.notEqual(third[1], first[1]);
    await page.focus('#rig li:nth-child(6) a');
    assert.match((await lit())[0], /2017 Le Voyage/);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => Math.abs(document.querySelector('#le-voyage').getBoundingClientRect().top) < 3);
    const colours = await page.evaluate(async () => {
      const { SHOWS } = await import('/js/shows.js');
      const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => { const x = parseInt(h.slice(i, i + 2), 16) / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      return SHOWS.map((s, i) => ({ name: s.name, words: ratio(s.ink, s.bg), date: ratio(s.hi, s.bg), lit: ratio('#000000', s.lights[1]), order: !i || SHOWS[i - 1].year >= s.year }));
    });
    for (const c of colours) assert.ok(c.words >= 4.5 && c.date >= 4.5 && c.lit >= 4.5 && c.order, JSON.stringify(c));
    clean();
  });

  it('YouTube is asked for a video only when someone presses play', async (t) => {
    const { page, outside } = await open(t, { path: '/concerts.html' });
    await go(page, '#programme');
    await page.waitForTimeout(300);
    assert.deepEqual(outside, []);
    assert.equal(await page.locator('iframe').count(), 0);
    await page.click('#programme button >> nth=4');
    assert.match(await page.getAttribute('#screen iframe', 'src'), /^https:\/\/www\.youtube-nocookie\.com\/embed\/y8fHJXcXF5M\?/);
    assert.equal(await page.getAttribute('#screen iframe', 'title'), 'Now playing: Egmont Overture');
    assert.equal(await page.locator('#programme [aria-current]').textContent(), 'Egmont Overture Group A');
    await page.waitForTimeout(200);
    assert.ok(outside.every((u) => u.startsWith('https://www.youtube-nocookie.com/')), outside.join());
  });

  it('the map to the hall: its labels never cover each other or the words, in any language', async (t) => {
    await Promise.all([[320, 640], [390, 844], [844, 390], [1024, 768], [1280, 680], [1920, 1080]].map(async ([width, height]) => {
      for (const lang of ['en', 'zh', 'ms']) {
        const { page } = await open(t, { width, height, path: `/concerts.html?lang=${lang}` });
        await go(page, '#visit');
        await page.waitForSelector('#map.is-drawn');
        const bad = await page.evaluate(() => {
          const inside = document.querySelector('#map').getBoundingClientRect();
          const words = [...document.querySelectorAll('.visit-head h2, .visit-head p')].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return [e.tagName, r.getBoundingClientRect()]; });
          const pins = [...document.querySelectorAll('.pin')].map((e) => { // a pin's number and its name together
            const b = [e.firstChild.nodeType === 3 ? (() => { const r = document.createRange(); r.selectNodeContents(e); return r; })() : e.children[0], ...(e.children[1]?.offsetWidth ? [e.children[1]] : [])].map((x) => x.getBoundingClientRect());
            return [e.textContent, { left: Math.min(...b.map((r) => r.left)), right: Math.max(...b.map((r) => r.right)), top: Math.min(...b.map((r) => r.top)), bottom: Math.max(...b.map((r) => r.bottom)) }];
          });
          const found = pins.filter(([, r]) => r.left < 0 || r.right > window.innerWidth || r.top < inside.top || r.bottom > inside.bottom).map(([n]) => `${n} is outside the map`);
          pins.forEach(([n, a], i) => [...pins.slice(i + 1), ...words].forEach(([m, b]) => { if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) found.push(`${n} covers ${m}`); }));
          return found;
        });
        assert.deepEqual(bad, [], `${lang}, ${width} × ${height}`);
        await page.close();
      }
    }));
  });

  it('before you come: the map lights up the car park you point at, and says when the doors open', async (t) => {
    const { page, clean } = await open(t, { width: 1280, height: 800, path: '/concerts.html' });
    /** How much of the map is lit, and how bright the car park beside SJK(C) Yuk Choy is. */
    const look = () => page.evaluate(() => {
      const c = document.querySelector('#map canvas'); const g = c.getContext('2d');
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let lit = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 180) lit += 1;
      const [x = 0, y = 0] = document.querySelectorAll('.pin')[3].style.translate.split(' ').map((n) => parseFloat(n) || 0);
      const k = c.width / c.clientWidth;
      return [lit / (d.length / 4), g.getImageData(Math.round((x + 14) * k), Math.round((y + 30) * k), 1, 1).data[0]];
    });
    assert.equal((await look())[0], 0, 'the map is not drawn before it is needed');
    await go(page, '#visit');
    await page.waitForSelector('#map.is-drawn');
    const [lit, dark] = await look();
    assert.ok(lit > 0.02 && lit < 0.4, `streets and the school are lit, the rest is dark: ${lit}`);
    const third = page.locator('#parks a').nth(2);
    await third.focus();
    const [, bright] = await look();
    assert.ok(bright > dark + 60, `the car park lights up: ${dark}, ${bright}`);
    assert.equal(await page.locator('.pin.is-on').textContent(), '3Yuk Choy car park');
    assert.equal(await third.getAttribute('href'), 'https://www.google.com/maps/dir/?api=1&destination=4.59265%2C101.08703');
    await third.blur();
    assert.equal(await page.locator('.pin.is-on').count(), 0);
    assert.equal(await page.getAttribute('[data-w="visit.map"]', 'href'), 'https://www.openstreetmap.org/copyright', 'OpenStreetMap must be credited');
    assert.ok(await page.isVisible('[data-w="visit.go"]'), 'the address, for people who are dropped off');
    assert.equal(await page.textContent('#doors'), 'Doors open 30 minutes before the concert.');
    clean();
    const next = { title: 'Test', date: '2099-07-17', start: '19:30', end: '21:00', venue: 'School hall, Ipoh', tickets: '', link: '' };
    const soon = await open(t, { path: '/concerts.html', content: { nextConcert: next } });
    assert.equal(await soon.page.textContent('#doors'), 'For Test, doors open at 7 pm.');
    assert.equal(await soon.page.isVisible('#tickets'), false, 'the price of an old concert is not shown for a new one');
    // A concert somewhere else must not send people to the school.
    const away = { ...next, doors: '18:45', tickets: 'Free entry', venue: 'Town Hall, Ipoh' };
    for (const [width, height] of [[390, 844], [1280, 800]]) {
      const there = await open(t, { width, height, path: '/concerts.html', content: { nextConcert: away } });
      assert.equal(await there.page.textContent('#visit-p'), 'Test isn’t at the school this time. It’s at Town Hall, Ipoh.');
      assert.deepEqual([await there.page.isVisible('#map'), await there.page.isVisible('#parks'), await there.page.isVisible('[data-w="visit.go"]'), await there.page.textContent('#doors'), await there.page.textContent('#tickets')], [false, false, false, 'For Test, doors open at 6:45 pm.', 'Free entry']);
      assert.deepEqual(await problems(there.page), []);
      there.clean();
    }
    const home = await open(t, { content: { nextConcert: away } });
    assert.equal(await home.page.locator('#next-body a[href*="visit"]').count(), 0);
  });

  it('shows two big pieces of news, then the rest, and where to park for the next concert', async (t) => {
    const { page, clean } = await open(t, { width: 1280, height: 800 });
    assert.deepEqual(await page.locator('#news-list h3').allTextContents(), await page.evaluate(async () => (await import('/js/content.js')).CONTENT.news.filter((n) => n.award || n.photo).slice(0, 2).map((n) => n.title.en)));
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#news-more > *')].map((e) => [e.tagName, e.querySelectorAll('h3').length, e.querySelectorAll('img').length])), [['DIV', 2, 0], ['ARTICLE', 1, 1], ['ARTICLE', 1, 1]]);
    await page.click('#next-body a[href="concerts.html#visit"]');
    await page.waitForFunction(() => document.querySelector('#visit') && Math.abs(document.querySelector('#visit').getBoundingClientRect().top) < 90);
    clean();
    const plain = await open(t, { content: { news: [{ date: '2026-01-02', title: 'Only words', text: 'No photo', link: '' }] } });
    assert.equal(await plain.page.isVisible('#news-more h3'), true, 'news without a photo is still shown');
    assert.deepEqual(await problems(plain.page), []);
  });

  it('a visitor sits in a chair, hears it and comes back', async (t) => {
    const { page, clean } = await open(t, { path: '/join.html' });
    await page.click('[data-chair="Cello"]');
    assert.equal(await page.textContent('#chair-name'), 'Cello');
    assert.equal(await page.textContent('#chair-play'), 'Stop');
    await page.waitForFunction(() => document.querySelector('#chair-line').textContent === 'On its own first');
    assert.equal(await page.getAttribute('[data-chair="Cello"]', 'aria-pressed'), 'true');
    await page.click('#chair-play');
    assert.deepEqual([await page.textContent('#chair-play'), await page.textContent('#chair-line')], ['Hear it', '']);
    await page.click('#chair-back');
    assert.equal(await page.locator('#chairs-h').isVisible(), true);
    assert.equal(await page.locator('#chair-now').isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.chair), 'Cello', 'the keyboard is back where it was');
    clean();
    // An address can name a chair. It waits quietly until someone presses play.
    const named = await open(t, { path: '/join.html#Tuba' });
    assert.deepEqual([await named.page.textContent('#chair-name'), await named.page.textContent('#chair-play')], ['Tuba', 'Hear it']);
  });

  it('the music never distorts: conducting, the awards, and every instrument alone', async (t) => {
    const { page } = await open(t);
    const peak = await page.evaluate(async () => {
      const { makeBand, PARTS, BPM } = await import('/js/music.js');
      const { AWARDS, chordOf } = await import('/js/awards.js');
      const spb = 60 / BPM;
      /** The loudest moment of each stretch of `every` seconds. */
      const render = async (seconds, every, write) => {
        const ctx = new OfflineAudioContext(2, 22050 * seconds, 22050);
        write(makeBand(ctx));
        const d = (await ctx.startRendering()).getChannelData(0);
        const n = Math.round(22050 * every);
        return Array.from({ length: Math.floor(d.length / n) }, (_, i) => { let m = 0; for (let k = i * n; k < (i + 1) * n; k += 1) m = Math.max(m, Math.abs(d[k])); return m; });
      };
      const names = Object.keys(PARTS);
      const [all] = await render(5, 5, (b) => { names.forEach((n) => b.lead(n, 1)); b.schedule(56, 64, -56 * spb + 0.1); });
      const [soft] = await render(5, 5, (b) => { names.forEach((n) => b.lead(n, 0)); b.schedule(0, 8, 0.1); });
      const awards = await render(AWARDS.length * 2, 2, (b) => AWARDS.forEach((_, k) => chordOf(k).forEach(([v, p, l], i) => b.play(v, k * 2 + i * 0.045, 1, p, l))));
      const alone = await render(names.length * 3, 3, (b) => names.forEach((n, i) => { b.lead(n, 0.85); b.solo(n, i * 3, 4); }));
      return { all, soft, awards, alone: Object.fromEntries(names.map((n, i) => [n, alone[i]])) };
    });
    assert.ok(peak.all < 0.99, `loudest moment ${peak.all}`);
    assert.ok(peak.soft > 0.03, `softest playing can be heard: ${peak.soft}`);
    assert.ok(peak.awards.every((x) => x > 0.03 && x < 0.99), `awards: ${peak.awards.map((x) => x.toFixed(2))}`);
    for (const [n, x] of Object.entries(peak.alone)) assert.ok(x > 0.02 && x < 0.99, `${n} alone: ${x}`);
  });

  it('support: each switch changes the hall, and all three bring up the lights', async (t) => {
    const spy = 'window.sound = []; { const A = AudioContext; window.AudioContext = class extends A { constructor(...a) { super(...a); window.sound.push(this); } }; }';
    const { page, clean } = await open(t, { width: 1280, height: 800, path: '/support.html', before: spy });
    /** How many small bright spots (players) there are, and the colour of the floor in a corner. */
    const look = () => page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(() => {
      const c = document.querySelector('#stage'); const g = c.getContext('2d'); const d = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 2] < 120) n += 1;
      done([n, d[0]]);
    })); }));
    const state = () => page.evaluate(() => [...document.querySelectorAll('[data-lamp]')].map((e) => e.getAttribute('aria-pressed')).join());
    const lead = await page.textContent('#give-lead');
    const [few, dark] = await look();
    assert.ok(few > 20 && dark < 40, `a few players in a dark hall: ${few}, ${dark}`);
    await page.click('[data-lamp="chairs"]');
    const [many] = await look();
    assert.ok(many > few * 3, `the chairs fill up: ${few}, ${many}`);
    assert.equal(await page.evaluate(() => window.sound.length), 0, 'no sound before anybody asks for it');
    await page.click('[data-lamp="scores"]');
    await page.waitForFunction(() => window.sound.at(-1)?.state === 'running');
    assert.equal(await state(), 'true,true,false');
    await page.click('[data-lamp="trips"]');
    assert.ok((await look())[1] > 200, 'the lights are up');
    assert.equal(await page.textContent('#give-lead'), 'All three are on. This is what support makes possible.');
    assert.deepEqual(await page.evaluate(() => [document.querySelector('#give').classList.contains('is-lit'), document.body.classList.contains('lights-up')]), [true, true]);
    // The music stops with its switch, and when the hall is out of sight.
    await page.click('[data-lamp="scores"]');
    await page.waitForFunction(() => window.sound.every((a) => a.state !== 'running'));
    assert.deepEqual([(await look())[1] < 40, await page.textContent('#give-lead'), await state()], [true, lead, 'true,false,true']);
    await page.click('[data-lamp="scores"]');
    await page.waitForFunction(() => window.sound.at(-1).state === 'running');
    await go(page, '.whom');
    await page.waitForFunction(() => window.sound.every((a) => a.state !== 'running'));
    clean();
  });

  it('support: the message fits the way to help, keeps what was written and can be copied', async (t) => {
    const copies = 'window.copied = []; Object.defineProperty(navigator, "clipboard", { value: { writeText: (w) => (window.refuse ? Promise.reject(new Error("no")) : (window.copied.push(w), Promise.resolve())) } });';
    const { page, clean } = await open(t, { path: '/support.html', before: copies });
    const text = () => page.inputValue('#message');
    assert.match(await text(), /^Hello STSO,\n\nI’d like to advertise in the programme book/);
    await page.fill('#message', 'My own words');
    const starts = { money: 'I’d like to give to the orchestra', instrument: 'I have an instrument', other: 'I’d like to support the orchestra' };
    for (const [k, words] of Object.entries(starts)) { await page.check(`[name="how"][value="${k}"]`); assert.ok((await text()).includes(words), k); }
    assert.ok(await page.evaluate(() => { const m = document.querySelector('#message'); return m.scrollHeight <= m.clientHeight; }), 'the whole message can be seen');
    await page.check('[name="how"][value="ad"]');
    assert.equal(await text(), 'My own words', 'what a visitor wrote is still there');
    await page.click('#copy');
    await page.waitForFunction(() => document.querySelector('#copied').textContent.startsWith('Copied.'));
    assert.deepEqual(await page.evaluate(() => window.copied), ['My own words']);
    await page.evaluate(() => { window.refuse = true; });
    await page.click('#copy');
    await page.waitForFunction(() => /doesn’t allow that/.test(document.querySelector('#copied').textContent));
    assert.equal(await page.evaluate(() => { const m = document.querySelector('#message'); return m.value.slice(m.selectionStart, m.selectionEnd); }), 'My own words', 'it is marked, ready to copy');
    const links = (p) => p.evaluate(() => [...document.querySelectorAll('#send a, #call a')].map((a) => a.href));
    const ours = await page.evaluate(async () => { const { CONTENT } = await import('/js/content.js'); return [CONTENT.instagram, CONTENT.facebook, 'tel:+6052545457']; });
    assert.deepEqual(await links(page), ours);
    clean();
    const post = await open(t, { path: '/support.html?lang=ms', content: { email: 'stso@example.com' } });
    await post.page.check('[name="how"][value="money"]');
    const mail = new URL((await links(post.page))[2]);
    assert.deepEqual([mail.protocol, mail.pathname, mail.searchParams.get('body')], ['mailto:', 'stso@example.com', await post.page.inputValue('#message')]);
    post.clean();
  });

  it('support: thanks the sponsors only when there are some', async (t) => {
    const { page } = await open(t, { path: '/support.html' });
    assert.equal(await page.isVisible('#thanks'), false);
    const sponsors = [{ name: 'A shop in Ipoh', link: 'https://example.com/' }, { name: { en: 'Old members', zh: '校友', ms: 'Bekas ahli' } }, { name: 'Odd <b>one</b>', link: 'javascript:alert(1)' }];
    const some = await open(t, { path: '/support.html?lang=zh', content: { sponsors } });
    assert.deepEqual(await some.page.evaluate(() => [...document.querySelectorAll('#thanks li')].map((e) => [e.textContent, e.querySelector('a')?.href || ''])), [['A shop in Ipoh', 'https://example.com/'], ['校友', ''], ['Odd <b>one</b>', '']]);
    assert.deepEqual(await problems(some.page), []);
    some.clean();
  });

  it('the end of every page: who, where, whose it is and who built it', async (t) => {
    const later = '{ const D = Date; const now = D.parse("2031-12-31T17:00:00Z"); window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }; }'; // 1 January 2032 in Malaysia
    const { page, clean } = await open(t, { path: '/privacy.html', before: later });
    assert.equal(await page.textContent('.foot-end p'), '© 2032 Sam Tet Symphony Orchestra. All rights reserved.');
    assert.match(await page.textContent('.foot-made'), /^Built free of charge by a team of Universiti Malaya undergraduates: Chew Wei Jian, .* and Emmanuel Heng Zi Teng\.$/);
    await page.click('.foot-end a[href="credits.html"]');
    await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'Behind the curtain');
    assert.deepEqual(await page.locator('.names b').allTextContents(), ['Chew Wei Jian', 'Emmanuel Heng Zi Teng', 'Ku Jian Cheng', 'Lee Zi Ying', 'Ammar Rusyaidi', 'Samio Ayman']);
    const rows = () => page.evaluate(() => new Set([...document.querySelectorAll('.names ul b')].map((e) => Math.round(e.getBoundingClientRect().top))).size);
    const lines = [];
    for (const width of [1920, 1280, 1100, 1099, 820, 600, 390, 320]) { await page.setViewportSize({ width, height: 800 }); lines.push(await rows()); }
    assert.deepEqual(lines, [1, 1, 1, 2, 2, 2, 4, 4], 'no name of the course group is left alone on a line');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.click('.foot-end a[href="privacy.html"]');
    await page.waitForFunction(() => document.querySelector('#notice'));
    assert.equal(await page.getAttribute('[data-w="privacy.loans.p"] a', 'href'), 'https://stso-inventory.vercel.app/#/privacy');
    clean();
    const old = await open(t, { path: '/credits.html', before: later.replace('2031', '2019') });
    assert.match(await old.page.textContent('.foot-end p'), /^© 2026 /, 'a computer with a wrong clock');
  });

  it('remembers the language, and the menu works on a phone', async (t) => {
    const { page, clean } = await open(t, { path: '/index.html?lang=zh' });
    assert.deepEqual(await page.evaluate(() => [document.documentElement.lang, document.title]), ['zh-Hans', '三德交响乐团']);
    await page.click('#menu-btn');
    assert.equal(await page.locator('.menu a').count(), 7);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'menu-btn');
    await page.click('#menu-btn');
    await page.click('.menu a[href="story.html"]');
    await page.waitForFunction(() => document.title.startsWith('我们的故事'));
    await page.click('#menu-btn');
    await page.click('.menu a[lang="ms"]');
    await page.waitForFunction(() => document.documentElement.lang === 'ms' && document.title.startsWith('Kisah kami'));
    clean();
  });

  it('a wrong address still leads somewhere, however deep it is', async (t) => {
    const { page } = await open(t, { path: '/old/concerts/2019' });
    assert.equal(await page.textContent('h1'), 'This seat is empty');
    await page.click('.lost .btn');
    await page.waitForFunction(() => document.querySelector('#hall'));
  });

  it('says honestly when no concert is planned, and lists what is missing only in a draft', async (t) => {
    const { page } = await open(t, { content: { nextConcert: null } });
    assert.match(await page.textContent('#next-body'), /isn’t set yet/);
    assert.equal(await page.locator('.draft').count(), 0);
    assert.equal(await page.getAttribute('#contact li:last-child a', 'href'), 'tel:+6052545457', 'the school office can be called');
    const draft = await open(t, { path: '/index.html?draft' });
    assert.match(await draft.page.textContent('.draft'), /The next concert/);
  });

  it('shows a concert as a ticket in Malaysia time, and drops it once it is over', async (t) => {
    const next = { title: 'Test <Concert>', date: '2099-07-17', start: '19:30', end: '21:00', venue: 'School hall, Ipoh', tickets: 'Free entry', link: 'javascript:alert(1)' };
    const { page, clean } = await open(t, { content: { nextConcert: next } });
    const text = await page.textContent('.ticket');
    assert.match(text, /17July2099.*Test <Concert>.*Friday, 7:30 pm to 9 pm.*School hall, Ipoh.*Free entry/s);
    assert.doesNotMatch(text, /Get tickets/, 'only https links are used');
    const ics = decodeURIComponent(await page.getAttribute('#ics', 'href'));
    assert.match(ics, /DTSTART:20990717T113000Z\r\nDTEND:20990717T130000Z/);
    assert.match(ics, /LOCATION:School hall\\, Ipoh/);
    const [who, when] = JSON.parse(await page.textContent('script[type="application/ld+json"]'))['@graph'];
    assert.deepEqual([who.name, who.sameAs.length, when.name, when.startDate, when.endDate, when.location.name, when.location.address], ['Sam Tet Symphony Orchestra', 3, 'Test <Concert>', '2099-07-17T19:30:00+08:00', '2099-07-17T21:00:00+08:00', 'School hall, Ipoh', 'School hall, Ipoh'], 'search engines can read it, and it is not at the school');
    assert.deepEqual(await problems(page), []);
    clean();
    const old = await open(t, { content: { nextConcert: { ...next, date: '2020-01-01' } } });
    assert.equal(await old.page.locator('.ticket').count(), 0);
    assert.equal(JSON.parse(await old.page.textContent('script[type="application/ld+json"]'))['@graph'].length, 1);
  });

  it('shows the approved photos and how to join, once they are filled in', async (t) => {
    const story = await open(t, { path: '/story.html', content: { photos: [{ src: 'assets/share.png', alt: 'Test', width: 1200, height: 630, caption: 'Test' }] } });
    await story.page.locator('#photos').scrollIntoViewIfNeeded();
    assert.equal(await story.page.locator('#photos img').isVisible(), true);
    assert.deepEqual(await problems(story.page), []);
    const join = await open(t, { path: '/join.html', content: { howToJoin: ['Come <early>', 'Bring a friend'], practice: 'Fridays, 2.30 pm' } });
    assert.match(await join.page.textContent('#join-how'), /Come <early>.*Bring a friend.*Practice: Fridays, 2.30 pm/s);
    assert.deepEqual(await problems(join.page), []);
  });
});
