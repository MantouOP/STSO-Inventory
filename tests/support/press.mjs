// Presses the buttons and links of a page, each on a fresh copy of the page, and
// says which ones do nothing. "Something happened" means that a person could notice
// it: other words, another address, a scroll, a file, a print window, a question,
// a copied text, or the cursor put somewhere. Used by tests/buttons.test.mjs.

const CONTROLS = 'button, a[href], summary, [role="button"], input[type="submit"], input[type="button"]';
const AT_ONCE = 5;

/** In the page: notes what happens outside it (printing, copying, questions). */
const listen = () => {
  window.happened = [];
  const note = (what) => { window.happened.push(what); };
  window.print = () => note('print window');
  window.open = () => { note('new window'); return null; };
  window.alert = () => note('message');
  window.confirm = () => { note('question'); return true; };
  window.prompt = () => { note('question'); return null; };
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => note('copied') } });
};

/** In the page: everything a person could notice, as text. */
const look = () => {
  const marks = ['aria-pressed', 'aria-expanded', 'aria-current', 'aria-selected', 'aria-invalid', 'aria-busy', 'disabled', 'open'];
  const parts = [document.body.innerText, location.href, Math.round(window.scrollY)];
  for (const e of document.querySelectorAll('button, a, input, select, textarea, details, dialog, main *')) {
    if (!e.checkVisibility({ visibilityProperty: true })) continue;
    if (e.scrollTop) parts.push(Math.round(e.scrollTop));
    if (e.matches('button, a, input, select, textarea, details, dialog')) parts.push([e.tagName, ...marks.map((m) => e.getAttribute(m)), e.value, e.checked].join());
  }
  return parts.join('\n');
};

/** In the page: what there is to press, one of every kind. Of buttons that look alike and do the same job, two are enough.
    around: the page's own part. What is outside it (menus, the footer) is on every page. */
const list = ([controls, around]) => {
  const kinds = {};
  const out = [];
  const top = [...document.querySelectorAll('dialog[open]')].pop();
  [...document.querySelectorAll(controls)].forEach((e, at) => {
    if (!e.checkVisibility({ visibilityProperty: true }) || e.closest('[inert], [aria-hidden="true"], .skip-link')) return; // the skip link is only there for the Tab key
    if (top && !top.contains(e)) return; // behind a window
    const text = (e.getAttribute('aria-label') || e.innerText || e.title || '').trim().replace(/\s+/g, ' ').slice(0, 70);
    const job = e.dataset.action || e.dataset.todo || e.dataset.demo || '';
    const kind = [e.tagName, job, String(e.getAttribute('class'))].join();
    const seen = kinds[kind] || (kinds[kind] = new Set());
    const plain = text.replace(/[\d.,]+/g, '#');
    if (seen.has(plain) || seen.size >= 2) return;
    seen.add(plain);
    const href = e.getAttribute('href') || '';
    out.push({ at, text, job, href, everywhere: e.closest(around) ? '' : [kind, plain, href].join('|'),
      away: /^(https?:|tel:|mailto:|sms:)/.test(href),
      link: href.startsWith('#/') && !Object.keys(e.dataset).length,
      here: e.tagName === 'A' && e.href === location.href,
      chosen: ['aria-pressed', 'aria-current', 'aria-selected'].some((a) => e.hasAttribute(a) && e.getAttribute(a) !== 'false'),
      off: e.disabled || e.getAttribute('aria-disabled') === 'true' });
  });
  return out;
};

/**
 * Presses everything on one page. newPage gives an empty page of its own; open brings
 * it to the page to try. known is a Set to hand on from page to page: menus and other
 * things outside `around` are then pressed only once. Gives { pressed, dead, links }: how
 * many were pressed, a line for each one that did nothing, and where the plain links to
 * other pages of the site go. Those are not pressed: follow() looks at them all at once.
 */
export async function pressAll(newPage, open, { around = 'main, dialog', known = new Set() } = {}) {
  const first = await newPage();
  await open(first);
  const all = await first.evaluate(list, [CONTROLS, around]);
  await first.context().close();
  const dead = [];
  const links = all.filter((c) => c.link).map((c) => c.href);
  const todo = all.filter((c) => !c.off && !c.away && !c.link && !c.here && !c.chosen && !known.has(c.everywhere));
  todo.forEach((c) => { if (c.everywhere) known.add(c.everywhere); });
  const next = todo[Symbol.iterator]();
  const worker = async () => {
    for (const c of next) {
      const page = await newPage();
      const got = [];
      page.on('download', () => got.push('file'));
      page.context().on('page', () => got.push('new tab'));
      page.on('pageerror', (e) => dead.push(`"${c.text}" breaks: ${e.message}`));
      await page.addInitScript(listen);
      await open(page);
      const before = await page.evaluate(look);
      const control = page.locator(CONTROLS).nth(c.at);
      await control.evaluate((e) => { document.addEventListener('focusin', (f) => { if (!e.contains(f.target) && !f.target.contains(e)) window.happened.push('focus'); }); });
      let why = '';
      try { await control.click({ timeout: 4000 }); } catch (err) { why = ` cannot be pressed (${err.message.split('\n').find((l) => /intercepts|not visible|outside/.test(l)) || err.message.split('\n')[0]})`; }
      for (let tries = 0; !why && !got.length && tries < 20; tries += 1) {
        const now = await page.evaluate((f) => [window.happened && window.happened.length, new Function(`return (${f})()`)()], String(look)).catch(() => null); // null: it left the page
        if (!now || now[0] || now[1] !== before) break;
        await page.waitForTimeout(100);
        if (tries === 19) why = ' does nothing';
      }
      if (why) dead.push(`"${c.text}"${c.job && ` [${c.job}]`}${c.href && ` (${c.href})`}${why}`);
      await page.context().close();
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return { pressed: todo.length, dead: [...new Set(dead)], links };
}

/** Opens every one of these #/ addresses on one page of the site. Gives those that lead nowhere: the site then shows its first page. */
export async function follow(page, links) {
  const lost = [];
  const arrive = async (href) => {
    await page.evaluate((h) => { location.hash = h; }, href);
    await page.waitForFunction((h) => location.hash === h && document.querySelector('#view h1') && !document.querySelector('#view .skeleton'), href);
    await page.waitForTimeout(50);
    return page.textContent('#view h1');
  };
  const home = await arrive('#/');
  for (const href of new Set(links)) if (href !== '#/' && (await arrive(href)) === home) lost.push(`the link to ${href} leads nowhere`);
  return lost;
}
