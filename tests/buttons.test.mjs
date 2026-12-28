// Presses every button and link of the student website (demo) and of the teachers'
// practice page, each on a fresh page, and fails when one does nothing a person could
// notice (tests/support/press.mjs). The other tests check what the buttons do.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve, REPO } from './support/serve.mjs';
import { pressAll, follow } from './support/press.mjs';

let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* skipped below */ }

const press = (page, sel) => page.click(sel);
const next = (page) => press(page, '.wizard-nav button[type="submit"]');
const pick = (page) => press(page, '.pick[data-action="pick"]');
const month = (page) => press(page, '.month[data-action="due"]');
const label = '.roll-label img[src]';

/* [name, address, what to do there first]. A student sees the first list, the President the second. */
const STUDENT = [
  ['home', '#/'], ['instruments', '#/instruments'], ['a section', '#/instruments/Violin'], ['an instrument', '#/i/Violin-1'], ['password', '#/password'], ['privacy notice', '#/privacy'],
  ['my request', '#/my-request', (p) => p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }))],
  ['borrow, step 1', '#/borrow'],
  ['borrow, step 2', '#/borrow', async (p) => { await pick(p); await next(p); await p.waitForSelector('.month'); }],
  ['borrow, step 3', '#/borrow', async (p) => { await pick(p); await next(p); await month(p); await next(p); await p.waitForSelector('#sign-pad'); }],
];
const COMMITTEE = [
  ['overview', '#/committee'], ['requests', '#/committee/requests'], ['on loan', '#/committee/onloan'], ['register', '#/committee/register'], ['instruments', '#/committee/instruments'],
  ['labels', '#/committee/labels', (p) => p.waitForSelector(label)],
  ['labels on A4', '#/committee/labels', async (p) => { await p.selectOption('#lb-way', 'sheet'); await p.waitForSelector('.sheets'); }],
  ['an instrument', '#/i/Violin-1'],
  ['withdrawing a request', '#/my-request', (p) => press(p, '[data-action="withdraw"]')],
  ['a request that is withdrawn', '#/my-request', async (p) => { await press(p, '[data-action="withdraw"]'); await press(p, '[data-action="withdraw-yes"]'); await p.waitForSelector('#req-gone'); }],
  ['borrow while a request waits', '#/borrow', (p) => p.waitForSelector('.has-waiting')],
  ['the window of a label', '#/i/Violin-1', async (p) => { await press(p, '[data-action="label"]'); await p.waitForSelector('.label-view img[src]'); }],
];
const tab = (name) => (p) => press(p, `.stso-tasks button:has-text("${name}")`);
const scan = async (p, name) => { await press(p, '.stso-open-scan'); await p.waitForSelector('.stso-cam.is-off'); if (name) await press(p, `.stso-scan-tab:text-is("${name}")`); };
const type = async (p, code) => { await p.fill('.stso-type input', code); await press(p, `.stso-type-list button:text-is("${code}")`); await p.waitForSelector('.stso-found .stso-signed'); };
const clubs = async (p) => { await press(p, '.stso-open-clubs'); await p.waitForSelector('.stso-club'); };
const started = async (p) => { await p.fill('.stso-step .stso-code', 'STAR-T234'); await press(p, 'text=Go on'); await p.waitForSelector('.stso-way'); };
/** Pastes a list with somebody who is there already, merged cells and many lines. */
const looked = async (p) => {
  await p.fill('.stso-lists textarea', ['Section\tName\tClass', 'Violin\tLim Jia Hui\t5 Bestari', ...Array.from({ length: 20 }, (_, i) => `${i % 5 ? '' : 'Cello'}\tMurid ${'abcdefghijklmnopqrst'[i]}\t1 Amanah`)].join('\n'));
  await press(p, 'text=Look at the list');
  await press(p, '.stso-lists-group summary');
};
/** Pastes emails into Student logins: one for an empty box, one for somebody with a login, and many for names that are not there. */
const emails = async (p) => {
  await press(p, '.stso-logins-fill button');
  await p.fill('.stso-lists textarea', ['Name\tClass\tEmail', 'Alicia Tan\t5 Dinamik\tm-1', 'Ahmad Faris\t4 Cemerlang\tm-2', ...Array.from({ length: 20 }, (_, i) => `Murid ${'abcdefghijklmnopqrst'[i]}\t1 Amanah\tm-${i + 3}`)].join('\n'));
  await press(p, 'text=Look at the list');
  await press(p, '.stso-lists-group summary');
};
const signInPage = async (p) => { await p.evaluate(() => { location.hash = '#sign-in'; }); await p.waitForSelector('.stso-signin-list'); };
const TEACHERS = [
  ['approve', '', tab('Approve Requests')], ['hand over', '', tab('Hand Over')], ['returns', '', tab('Return Instrument')], ['payments', '', tab('Record Payment')],
  ['nobody came for it', '', async (p) => { await tab('Hand Over')(p); await press(p, '#todo-handover [data-todo="open"] >> nth=0'); }],
  ['stock report', '', async (p) => { await press(p, '.stso-live'); await p.waitForSelector('.stso-refresh:visible'); }],
  ['student logins', '', async (p) => { await press(p, '.stso-open-logins'); await p.waitForSelector('.stso-login-card'); }],
  ['scanner', '', (p) => scan(p)],
  ['scanner, an instrument', '', async (p) => { await scan(p); await type(p, 'Flute-2'); }],
  ['repairs', '', async (p) => { await scan(p, 'Repairs'); await p.waitForSelector('.stso-row'); }],
  ['stock check', '', async (p) => { await scan(p, 'Stock check'); await press(p, 'text=Start a stock check'); await p.waitForSelector('.stso-count'); }],
  ['a slip', '', async (p) => { await press(p, '.stso-signed button'); await p.waitForSelector('.paper-view .is-main:visible'); }],
  ['signing to approve', '', async (p) => { await tab('Approve Requests')(p); await press(p, '[data-todo="approve"][data-loan="41"]'); await p.waitForSelector('.stso-sign .stso-pad'); }],
  ['loan slips', '', async (p) => { await press(p, '.stso-open-slips'); await p.waitForSelector('.stso-slip-row'); }],
  ['club loans', '', async (p) => { await clubs(p); await press(p, 'summary:has-text("Earlier club loans")'); }],
  ['taking back from a club', '', async (p) => { await clubs(p); await press(p, '.stso-club button:text-is("Take back") >> nth=1'); await press(p, '.stso-club button:text-is("Change the date") >> nth=0'); await press(p, 'text=Change this list'); }],
  ['lending to a club', '', async (p) => {
    await clubs(p);
    await press(p, 'text=Lend to a club');
    await p.fill('.stso-club-lend input[type="search"]', 'cello 1');
    await p.keyboard.press('Enter');
    await p.fill('.stso-club-lend input[type="search"]', 'tuba');
    await press(p, 'summary:has-text("signs here")');
  }],
  ['instrument record', '', async (p) => { await press(p, '.stso-live'); await press(p, '.stso-open-record'); await p.waitForSelector('.stso-assets-row'); }],
  ['one section of the record', '#instrument-record', async (p) => { await press(p, '.stso-assets-row:has-text("Viola")'); await press(p, '.stso-tick >> nth=1'); }],
  ['who paid for an instrument', '#instrument-record', async (p) => { await press(p, '.stso-assets-row:has-text("Oboe")'); await press(p, '.stso-tick.is-all'); await press(p, 'text=Write who paid'); }],
  ['the payments report', '?page=payments'],
];
const SIGN_IN = [
  ['setting up the sign-in', '?guard=start'],
  ['phone or paper', '?guard=start', (p) => started(p)],
  ['connecting a phone', '?guard=start', async (p) => { await started(p); await press(p, '.stso-way >> nth=0'); await p.waitForSelector('.stso-qr svg'); }],
  ['printed codes', '?guard=start', async (p) => { await started(p); await press(p, '.stso-way >> nth=1'); await p.waitForSelector('.stso-codes li'); }],
  ['a sign-in code', '?guard=phone', (p) => press(p, 'text=I have no code with me')],
  ["teachers' sign-in", '', (p) => signInPage(p)],
  ['a start code for somebody', '', async (p) => { await signInPage(p); await press(p, 'button:text-is("Give a start code") >> nth=0'); }],
  ['a new page of codes', '', async (p) => { await signInPage(p); await press(p, 'text=New page of codes'); await p.fill('.stso-small .stso-code', 'PAGE-A234'); await press(p, 'text=Make the page'); await p.waitForSelector('.stso-small .stso-codes li'); }],
  ['activity', '', async (p) => { await p.evaluate(() => { location.hash = '#activity'; }); await p.waitForSelector('.stso-log-row'); }],
  ['emails', '#emails', async (p) => { await press(p, 'summary:has-text("Sender, for the person")'); await p.waitForSelector('.stso-mail-letter iframe[style]'); }],
  ['adding a list', '#add-list', (p) => p.waitForSelector('.stso-lists textarea')],
  ['what becomes of a list', '#add-list', (p) => looked(p)],
  ['a list that was added', '#add-list', async (p) => { await looked(p); await press(p, '.stso-lists .stso-logins-bulk .is-hot'); await p.waitForSelector('.stso-lists-done'); }],
  ['pasting emails', '#student-logins', async (p) => { await press(p, '.stso-logins-fill button'); await p.waitForSelector('.stso-lists textarea'); }],
  ['what becomes of the emails', '#student-logins', (p) => emails(p)],
  ['emails that are in the boxes', '#student-logins', async (p) => { await emails(p); await press(p, '.stso-lists .stso-logins-bulk .is-hot'); await p.waitForSelector('.stso-lists-done'); }],
];

describe('every button does something', { concurrency: 3 }, () => {
  let servers = [];
  let site;
  let teachers;
  before(async () => {
    servers = await Promise.all([serve(), serve(0, '127.0.0.1', REPO)]);
    [site, teachers] = servers.map((s) => `http://127.0.0.1:${s.address().port}`);
  });
  after(() => servers.forEach((s) => s.close()));

  /** An empty page, with what the browser remembered when somebody signed in. */
  const fresh = (browser, kept) => async () => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route(/oracleapex\.com|\.(webp|png|jpg|ico)$/, (r) => r.abort()); // nothing here is about the pictures
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    if (kept) {
      await page.addInitScript((k) => {
        for (const [name, v] of Object.entries(k.local)) if (localStorage.getItem(name) === null) localStorage.setItem(name, v);
        for (const [name, v] of Object.entries(k.session)) sessionStorage.setItem(name, v);
      }, kept);
    }
    return page;
  };
  /** Signs in to the demo as one of its people and gives what the browser remembers. */
  async function signIn(browser, i) {
    const page = await fresh(browser)();
    await page.goto(`${site}/?demo#/`);
    await press(page, `[data-action="demo-fill"][data-i="${i}"]`);
    await press(page, '#l-submit');
    await page.waitForFunction(() => !document.body.classList.contains('gate'));
    const kept = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
    await page.context().close();
    return kept;
  }
  const onSite = (hash, then) => async (page) => {
    await page.goto(`${site}/?demo${hash}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#view h1') && !document.querySelector('.skeleton') && document.querySelector('#demo-bar'));
    if (then) await then(page);
  };
  const onTeachers = (at, then) => async (page) => {
    await page.goto(`${teachers}/tests/teachers/${at}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(!at || at.startsWith('#') ? '.stso-signed' : at.startsWith('?guard') ? '.stso-step h2:not(:text-is("One moment"))' : '.t-IRR-region table');
    if (then) await then(page);
  };

  async function all(t, person, pages, open, around) {
    let browser = null;
    let why = 'Playwright is not installed';
    if (chromium) { try { browser = await chromium.launch(); } catch (err) { why = `Chromium did not start: ${err.message.split('\n')[0]}`; } }
    if (!browser) { if (process.env.CI) throw new Error(why); t.skip(why); return; }
    t.after(() => browser.close());
    const kept = person === null ? null : await signIn(browser, person);
    let pressed = 0;
    const dead = [];
    const links = [];
    const known = new Set();
    for (const [name, at, then] of pages) {
      const got = await pressAll(fresh(browser, kept), open(at, then), { around, known });
      pressed += got.pressed;
      links.push(...got.links);
      dead.push(...got.dead.map((d) => `${name}: ${d}`));
    }
    if (links.length) {
      const page = await fresh(browser, kept)();
      await onSite('#/')(page);
      dead.push(...await follow(page, links));
    }
    t.diagnostic(`${pressed} pressed, ${new Set(links).size} links followed`);
    assert.ok(pressed > 25, 'the buttons were found');
    assert.deepEqual(dead, []);
  }

  it('student website, as a student', async (t) => all(t, 0, STUDENT, onSite));
  it('student website, as a committee member', async (t) => all(t, 1, COMMITTEE, onSite));
  it("teachers' practice page", async (t) => all(t, null, TEACHERS, onTeachers, '.t-Body-contentInner, dialog'));
  it("teachers' sign-in, activity, emails and lists", async (t) => all(t, null, SIGN_IN, onTeachers, '.t-Body-contentInner, dialog'));
});
