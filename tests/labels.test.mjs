// Case labels (web/js/labels.js, roll.js, files.js, qr.js): the pictures, PDF and
// Excel list for the small label printer, and printing them on any other printer.
// The browser part needs Playwright, as in e2e-demo.test.mjs; the rest is plain Node.
import { describe, it, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { inflateSync, crc32 } from 'node:zlib';
import { createRequire } from 'node:module';
import { serve } from './support/serve.mjs';
import { qrMatrix } from '../web/js/qr.js';
import { labelUrl, ROLLS } from '../web/js/labels.js';
import { sizedPng, pdf, xlsx } from '../web/js/files.js';

const require = createRequire(import.meta.url);
const text = (bytes) => Buffer.from(bytes).toString('latin1');

test('QR codes keep the exact patterns that two separate readers read back', () => {
  // Scanned with zbar and OpenCV before this was written down (DEVLOG, 23 December 2026).
  const print = (m) => `${m.length} ${createHash('sha256').update(m.map((r) => r.map(Number).join('')).join('\n')).digest('hex').slice(0, 16)}`;
  const url = labelUrl('BaritoneSaxophone-42');
  assert.equal(url, 'https://stso-inventory.vercel.app/#/i/BaritoneSaxophone-42');
  assert.deepEqual([print(qrMatrix(url, 'Q')), print(qrMatrix(url, 'M'))], ['37 532bc7bbb809d88c', '33 e63b3ade6dc7607b']);
  assert.ok(qrMatrix(url, 'M').length < qrMatrix(url, 'Q').length, 'M needs fewer squares');
});

test('a saved picture knows its true size', () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  const out = Buffer.from(sizedPng(new Uint8Array(png), 8000));
  assert.equal(out.length, png.length + 21);
  assert.equal(out.subarray(37, 41).toString(), 'pHYs');
  assert.deepEqual([out.readUInt32BE(41), out.readUInt32BE(45), out[49]], [8000, 8000, 1], '8 dots in a millimetre');
  assert.equal(out.readUInt32BE(50), crc32(out.subarray(37, 50)), 'checksum');
});

test('the PDF has one page for each label, at the sticker\'s true size', () => {
  const bits = new Uint8Array(40 * 240).fill(255);
  const doc = text(pdf([1, 2, 3].map(() => ({ mm: [40, 30], cols: 320, rows: 240, bits }))));
  assert.equal(doc.match(/\/Type \/Page\b/g).length, 3);
  assert.equal(doc.match(/\/MediaBox \[0 0 113\.386 85\.039\]/g).length, 3, '40 x 30 mm in points');
  const start = Number(doc.match(/startxref\n(\d+)/)[1]);
  const table = doc.slice(start).split('\n').slice(3).filter((l) => / n $/.test(l));
  table.forEach((l, k) => assert.ok(doc.slice(Number(l.slice(0, 10))).startsWith(`${k + 1} 0 obj`), `object ${k + 1} is where the table says`));
});

test('the Excel list keeps every value as text, and its parts are whole', () => {
  const file = Buffer.from(xlsx('Labels', [['Section', 'Number'], ['Drums & <bells>', '7'], ['Violin', '7']]));
  const parts = {};
  let at = 0;
  while (file.readUInt32LE(at) === 0x04034b50) {
    const [sum, size, name] = [file.readUInt32LE(at + 14), file.readUInt32LE(at + 22), file.subarray(at + 30, at + 30 + file.readUInt16LE(at + 26)).toString()];
    const data = file.subarray(at + 30 + name.length, at + 30 + name.length + size);
    assert.equal(crc32(data), sum, name);
    parts[name] = data.toString();
    at += 30 + name.length + size;
  }
  assert.equal(file.readUInt16LE(file.length - 12), Object.keys(parts).length, 'the index lists them all');
  assert.match(parts['xl/sharedStrings.xml'], /count="6" uniqueCount="5"/);
  assert.match(parts['xl/sharedStrings.xml'], /Drums &amp; &lt;bells&gt;/);
  assert.equal(parts['xl/worksheets/sheet1.xml'].match(/ t="s"/g).length, 6);
});

/** Dots of a black and white PNG, as rows of true (black) and false. */
function dots(png) {
  let at = 8;
  let head = null;
  const data = [];
  while (at < png.length) {
    const size = png.readUInt32BE(at);
    const kind = png.subarray(at + 4, at + 8).toString();
    if (kind === 'IHDR') head = { w: png.readUInt32BE(at + 8), h: png.readUInt32BE(at + 12), type: png[at + 17], depth: png[at + 16] };
    if (kind === 'IDAT') data.push(png.subarray(at + 8, at + 8 + size));
    at += 12 + size;
  }
  const n = { 0: 1, 2: 3, 6: 4 }[head.type];
  assert.ok(n && head.depth === 8, 'an ordinary PNG');
  const raw = inflateSync(Buffer.concat(data));
  const row = head.w * n;
  const out = Buffer.alloc(row * head.h);
  for (let y = 0; y < head.h; y += 1) {
    const f = raw[y * (row + 1)];
    for (let x = 0; x < row; x += 1) {
      const [a, b, c] = [x >= n ? out[y * row + x - n] : 0, y ? out[(y - 1) * row + x] : 0, x >= n && y ? out[(y - 1) * row + x - n] : 0];
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      out[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, a, b, (a + b) >> 1, paeth][f];
    }
  }
  return Array.from({ length: head.h }, (_, y) => Array.from({ length: head.w }, (__, x) => { const v = out[(y * head.w + x) * n]; assert.ok(v === 0 || v === 255, 'only black or white, never grey'); return v === 0; }));
}
/** Where a code is in a picture and how big its squares are, or null. */
function find(d, m) {
  const n = m.length;
  for (let dot = 8; dot >= 3; dot -= 1) {
    for (let y = 0; y + n * dot <= d.length; y += 1) {
      for (let x = 0; x + n * dot <= d[0].length; x += 1) {
        let ok = true;
        for (let r = 0; ok && r < n; r += 1) for (let c = 0; c < n; c += 1) if (d[y + r * dot + 1][x + c * dot + 1] !== m[r][c]) { ok = false; break; }
        if (ok) return { x, y, dot };
      }
    }
  }
  return null;
}

let chromium = null;
try { ({ chromium } = require('playwright')); } catch { /* skipped below */ }

describe('the labels tab, for the label printer', () => {
  let server;
  let base;
  let browser = null;
  before(async () => {
    server = await serve(0, '127.0.0.1');
    base = `http://127.0.0.1:${server.address().port}`;
    if (chromium) { try { browser = await chromium.launch(); } catch (err) { if (process.env.CI) throw err; } }
    if (!browser && process.env.CI) throw new Error('Chromium is not installed');
  });
  after(async () => { if (browser) await browser.close(); server.close(); });

  /** The labels tab in the demo, signed in as the President. */
  async function open(t, options = {}) {
    if (!browser) { t.skip('Playwright or its Chromium is not installed'); return null; }
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, ...options });
    t.after(() => page.close());
    page.setDefaultTimeout(15000);
    page.problems = [];
    page.on('pageerror', (e) => page.problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') page.problems.push(m.text()); });
    await page.goto(`${base}/?demo`);
    await page.click('[data-action="demo-fill"][data-i="1"]');
    await page.click('#l-submit');
    await page.waitForSelector('#login-h', { state: 'detached' });
    await page.goto(`${base}/?demo#/committee/labels`);
    await page.waitForSelector('.roll-label img[src]');
    return page;
  }
  const drawn = (page) => page.waitForFunction(() => [...document.querySelectorAll('.roll-label img')].every((i) => i.src));
  /** Opens the window of one label on the labels tab. */
  async function choose(page, code) {
    await page.click(`.roll-label[data-code="${code}"]`);
    await page.waitForSelector('.label-view img[src]');
    return page.locator('.label-view');
  }
  /** A print window that opens (and stays open, as far as the page can tell), or an app that has none. */
  const printer = (page, works) => page.evaluate((yes) => {
    window.asked = 0;
    window.print = () => { window.asked += 1; window.dispatchEvent(new Event('beforeprint')); if (!yes) window.dispatchEvent(new Event('afterprint')); };
  }, works);
  /** What comes out of the printer: the size of every page in millimetres. */
  async function paper(page) {
    const doc = text(await page.pdf({ preferCSSPageSize: true }));
    const sizes = [...doc.matchAll(/\/MediaBox\s*\[0 0 (\S+) (\S+?)\]/g)].map((m) => m.slice(1).map((pt) => Math.round((pt * 25.4) / 72)).join('x'));
    return { pages: (doc.match(/\/Type\s*\/Page\b/g) || []).length, size: [...new Set(sizes)].join() };
  }
  /** What the site saves when a control is pressed. */
  async function saved(page, press, count = 1) {
    const got = [];
    const all = new Promise((done) => { const on = (d) => { got.push(d); if (got.length === count) { page.off('download', on); done(); } }; page.on('download', on); });
    await press();
    await all;
    return Promise.all(got.map(async (d) => ({ name: d.suggestedFilename(), data: await readFile(await d.path()) })));
  }

  it('saves a picture with one dot for each of the printer\'s, and a code made of whole dots', async (t) => {
    const page = await open(t);
    if (!page) return;
    const window7 = await choose(page, 'Violin-7');
    const [file] = await saved(page, () => window7.locator('button:text-is("Save the picture")').click());
    assert.equal(file.name, 'STSO-Violin-7.png');
    const d = dots(file.data);
    assert.deepEqual([d[0].length, d.length], [320, 240], '40 x 30 mm at 8 dots in a millimetre');
    const at = find(d, qrMatrix(labelUrl('Violin-7'), 'M')) || find(d, qrMatrix(labelUrl('Violin-7'), 'Q'));
    assert.ok(at && at.dot >= 4, `the code is there, in squares of at least half a millimetre: ${JSON.stringify(at)}`);
    assert.ok(d.slice(0, 8).flat().every((v) => !v) && d.slice(-8).flat().every((v) => !v) && d.every((r) => !r.slice(0, 8).includes(true) && !r.slice(-8).includes(true)), 'an empty edge of 1 mm');
    const plate = d.slice(12, 60).flat();
    assert.ok(plate.filter(Boolean).length / plate.length > 0.5, 'the black STSO plate is on top');
    assert.deepEqual(page.problems, []);
  });

  it('prints one label from its instrument, on a page as big as the sticker', async (t) => {
    // A phone keeps the pages ready while its print window is open, so here they can be looked at.
    const page = await open(t, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    if (!page) return;
    await page.goto(`${base}/?demo#/i/Violin-7`);
    await page.click('button:has-text("Print its label")');
    const view = page.locator('.label-view');
    await view.locator('img[src]').waitFor();
    assert.equal(await view.locator('h2').textContent(), 'Label for Violin-7');
    await printer(page, true);
    await view.locator('button:text-is("Print")').click();
    await page.waitForFunction(() => window.asked === 1);
    assert.deepEqual(await paper(page), { pages: 1, size: '40x30' });
    const shown = await page.evaluate(() => [...document.querySelectorAll('.paper-copy img')].map((i) => [i.naturalWidth, i.src === document.querySelector('.label-view img').src]));
    assert.deepEqual(shown, [[320, true]], 'the same picture as on the screen');
    await view.locator('select').selectOption('50x80');
    await page.waitForFunction(() => document.querySelector('.label-view img').naturalHeight === 640);
    await view.locator('button:text-is("Print")').click();
    await page.waitForFunction(() => window.asked === 2);
    assert.deepEqual(await paper(page), { pages: 1, size: '50x80' });
    const [doc] = await saved(page, () => view.locator('button:text-is("Save as PDF")').click());
    assert.equal(doc.name, 'STSO-Violin-7-50x80mm.pdf');
    await view.locator('button:text-is("Close")').click();
    await view.waitFor({ state: 'detached' });
    assert.equal(await page.locator('.paper-copy').count(), 0, 'the page prints as itself again');
    assert.deepEqual(page.problems, []);
  });

  it('prints a whole section, and says so when no print window opens', async (t) => {
    const page = await open(t, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    if (!page) return;
    await printer(page, true);
    const total = await page.locator('.roll-label').count();
    assert.equal((await page.textContent('#lb-now')).trim(), `Print ${total} labels`);
    await page.click('#lb-now');
    await page.waitForFunction(() => window.asked === 1);
    assert.deepEqual(await paper(page), { pages: total, size: '40x30' });

    // A computer whose window has no printing, such as an app that shows web pages
    const desk = await open(t);
    await printer(desk, false);
    await desk.click('#lb-now');
    await desk.waitForSelector('#lb-say:has-text("No print window opened here.")');
    const view = await choose(desk, 'Violin-7');
    await view.locator('button:text-is("Print")').click();
    await view.locator('.label-say:has-text("No print window opened here.")').waitFor();
    assert.match(await view.locator('.label-say').textContent(), /Or save it as a PDF\.$/);
    assert.equal(await desk.locator('.paper-copy').count(), 0);
    await desk.keyboard.press('Escape');
    await view.waitFor({ state: 'detached' });
    await desk.selectOption('#lb-way', 'sheet');
    await desk.click('#lb-print');
    await desk.waitForSelector('#lb-say:has-text("No print window opened here.")');
    assert.deepEqual([...page.problems, ...desk.problems], []);
  });

  it('fits every section on every roll, with a code no smaller than phones can read', async (t) => {
    const page = await open(t);
    if (!page) return;
    const out = await page.evaluate(async ([sizes]) => {
      const { drawLabel } = await import('/js/roll.js');
      const { labelUrl: url } = await import('/js/labels.js');
      const bad = [];
      for (const mm of sizes) for (const section of ['Violin', 'Double Bass', 'Baritone Saxophone', 'Double French Horn', 'Percussion']) for (const no of [1, 42, 108]) {
        const code = `${section.replace(/ /g, '')}-${no}`;
        try { const c = drawLabel({ section, no }, url(code), mm); if (c.width !== mm[0] * 8 || c.height !== mm[1] * 8) bad.push(`${mm} ${code} size`); } catch (e) { bad.push(`${mm} ${code} ${e.message}`); }
      }
      for (const mm of sizes) drawLabel({ plain: true }, '', mm);
      return bad;
    }, [[...ROLLS.map((r) => r.split('x').map(Number)), [30, 30], [50, 40], [30, 100], [50, 100]]]);
    assert.deepEqual(out, []);
  });

  it('saves ten pictures at a time, then offers the next ten; and a PDF and a list of them all', async (t) => {
    const page = await open(t);
    if (!page) return;
    const total = await page.locator('.roll-label').count();
    assert.ok(total > 10);
    assert.equal((await page.textContent('#lb-save')).trim(), 'Save pictures 1 to 10');
    const files = await saved(page, () => page.click('#lb-save'), 10);
    assert.equal(new Set(files.map((f) => f.name)).size, 10);
    await page.waitForFunction(() => document.querySelector('#lb-save').textContent.trim() === 'Save pictures 11 to 20');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'lb-save', 'the keyboard stays on the button');
    const [doc] = await saved(page, () => page.click('#lb-pdf'));
    assert.equal(doc.name, 'STSO-labels-Violin-40x30mm.pdf');
    assert.equal(text(doc.data).match(/\/Type \/Page\b/g).length, total);
    const [list] = await saved(page, () => page.click('#lb-xlsx'));
    assert.equal(list.name, 'STSO-labels-Violin.xlsx');
    assert.equal((text(list.data).match(/#\/i\/Violin-/g) || []).length, total, 'a link for each');
    assert.deepEqual(page.problems, []);
  });

  it('on an iPhone the pictures go to the share window, and closing it changes nothing', async (t) => {
    const page = await open(t, { viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1' });
    if (!page) return;
    await page.evaluate(() => {
      window.shared = [];
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
      Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ files }) => { window.shared.push(files.map((f) => `${f.name} ${f.type}`)); if (window.shared.length === 1) throw new DOMException('closed', 'AbortError'); } });
    });
    await page.click('#lb-save');
    await page.waitForFunction(() => window.shared.length === 1);
    await page.waitForTimeout(200);
    assert.equal((await page.textContent('#lb-save')).trim(), 'Save pictures 1 to 10', 'not saved, so the same ten again');
    await page.click('#lb-save');
    await page.waitForFunction(() => document.querySelector('#lb-save').textContent.includes('11 to 20'));
    const shared = await page.evaluate(() => window.shared[1]);
    assert.equal(shared.length, 10);
    assert.equal(shared[0], 'STSO-Violin-1.png image/png');
    assert.deepEqual(page.problems, []);
  });

  it('remembers the roll, takes other sizes, and has a plain STSO label', async (t) => {
    const page = await open(t);
    if (!page) return;
    await page.selectOption('#lb-roll', 'other');
    await page.fill('#lb-w', '80');
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => document.querySelector('#lb-w').value === '50');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'lb-h', 'Tab goes on to the next box');
    await page.keyboard.type('70'); // replaces the number in the box, as after every Tab
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => document.querySelector('.steps').textContent.includes('50 × 70 mm'));
    await page.reload();
    await page.waitForSelector('.roll-label img[src]');
    assert.equal(await page.inputValue('#lb-h'), '70');
    await page.selectOption('#lb-what', '*');
    await page.waitForFunction(() => document.querySelectorAll('.roll-label').length === 1);
    await drawn(page);
    const [file] = await saved(page, () => page.click('#lb-save'));
    assert.equal(file.name, 'STSO-label.png');
    const d = dots(file.data);
    assert.deepEqual([d[0].length, d.length], [400, 560]);
    await page.selectOption('#lb-way', 'sheet');
    await page.waitForSelector('.sticker');
    assert.equal(await page.locator('.sticker').count(), 21, 'a whole sheet of them');
    assert.deepEqual(page.problems, []);
  });
});
