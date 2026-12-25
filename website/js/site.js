/* What every page shares: the language, the menu, the contact links and the
   ?draft list. The language comes from ?lang=, then from the last visit, then
   from the browser. */

import { CONTENT, WANTED, TO_CHECK } from './content.js';
import { PAGE, SAY, LANGS } from './words.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const calm = matchMedia('(prefers-reduced-motion: reduce)');

const asked = new URLSearchParams(window.location.search);
const keep = { get: () => { try { return localStorage.getItem('stso-lang'); } catch { return null; } }, set: (v) => { try { localStorage.setItem('stso-lang', v); } catch { /* private window */ } } };
const browser = (navigator.languages || []).map((l) => l.slice(0, 2).toLowerCase()).find((l) => LANGS.includes(l));
export const lang = [asked.get('lang'), keep.get(), browser].find((l) => LANGS.includes(l)) || 'en';
if (LANGS.includes(asked.get('lang'))) keep.set(lang);
const at = LANGS.indexOf(lang);

/** Words the scripts add, in the visitor's language. */
export function say(key, fill = {}) {
  const w = SAY[key];
  return (w ? w[at] || w[0] : key).replace(/\{(\w+)\}/g, (_, k) => fill[k] ?? '');
}
/** Words from content.js: { en, zh, ms }, or plain text that is the same everywhere. */
export const own = (w) => (w && typeof w === 'object' ? w[lang] || w.en : w || '');

export const MYT = (date, time) => new Date(`${date}T${time || '00:00'}:00+08:00`);
const LOCALE = { en: 'en-GB', zh: 'zh-Hans-MY', ms: 'ms-MY' }[lang];
export const when = (d, o) => new Intl.DateTimeFormat(LOCALE, { timeZone: 'Asia/Kuala_Lumpur', ...o }).format(d);
/** The next concert, until the end of its day in Malaysia. Then, or if there is none, null. */
export const planned = (c) => (c && MYT(c.date, '23:59') > new Date() ? c : null);
/** Is it at the school? Then the map, the parking and the link to them are right. */
export const atSchool = (c) => !c || /sam tet|三德|john moh/i.test(own(c.venue));
/** A time such as 7 pm or 7:30 pm. */
export const clock = (d) => when(d, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(':00', '');
export const safe = (url) => (/^https:\/\//.test(url || '') ? url : '');

/* ---- put the words in */
document.documentElement.lang = { en: 'en', zh: 'zh-Hans', ms: 'ms' }[lang];
if (at > 0) {
  const put = (key, set) => { const w = PAGE[key]; if (w && w[at - 1]) set(w[at - 1]); };
  $$('[data-w]').forEach((el) => put(el.dataset.w, (w) => { el.innerHTML = w; })); // our own words, from words.js
  $$('[data-w-alt]').forEach((el) => put(el.dataset.wAlt, (w) => { el.alt = w; }));
  $$('[data-w-aria-label]').forEach((el) => put(el.dataset.wAriaLabel, (w) => el.setAttribute('aria-label', w)));
}

/* ---- the bar at the top */
const page = window.location.pathname.split('/').pop() || 'index.html';
$$('#links a').forEach((a) => { if (a.getAttribute('href') === page) a.setAttribute('aria-current', 'page'); });
$('#langs').setAttribute('aria-label', say('lang'));
$$('#langs a').forEach((a) => {
  const l = new URL(a.href).searchParams.get('lang');
  const to = new URLSearchParams(asked); to.set('lang', l);
  a.href = `${page}?${to}${window.location.hash}`;
  if (l === lang) a.setAttribute('aria-current', 'true');
});

const menu = document.createElement('dialog');
menu.className = 'menu';
menu.setAttribute('aria-label', $('#menu-btn').textContent);
menu.innerHTML = `<button class="menu-btn" type="button" data-close>${esc(say('close'))}</button><nav>${$('#links').innerHTML}</nav><div class="langs">${$('#langs').innerHTML}</div>`;
document.body.append(menu);
$('#menu-btn').addEventListener('click', () => menu.showModal());
menu.addEventListener('click', (e) => { if (e.target === menu || e.target.closest('[data-close], a')) menu.close(); });

/* ---- the end of the page */
export const contact = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube'], ['email', 'Email'], ['phone', '']]
  .filter(([k]) => CONTENT[k] && (k === 'email' || k === 'phone' || safe(CONTENT[k])))
  .map(([k, w]) => (k === 'phone' ? { k, w: say('phone', { n: `<span class="tel">${esc(CONTENT.phone)}</span>` }), href: `tel:+60${CONTENT.phone.replace(/\D/g, '').slice(1)}` } : { k, w, href: k === 'email' ? `mailto:${CONTENT[k]}` : CONTENT[k] }));
$('#contact').innerHTML = contact.map(({ href, w }) => `<li><a href="${esc(href)}">${w}</a></li>`).join('');

// The year in the copyright line. It is a year in Malaysia, and never one before the site began.
const year = Math.max(2026, Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric' }).format(new Date())));
$$('.this-year').forEach((e) => { e.textContent = year; });

if (asked.has('draft')) {
  const missing = WANTED.filter(([k]) => !CONTENT[k] || CONTENT[k].length === 0);
  document.body.insertAdjacentHTML('beforeend', `<aside class="draft" lang="en" aria-label="Before publishing"><details open><summary>Before publishing</summary><div class="draft-in"><p><b>${missing.length} still missing</b></p><ul>${missing.map(([, w]) => `<li>${esc(w)}</li>`).join('')}</ul><p><b>${TO_CHECK.length} to check</b></p><ul>${TO_CHECK.map((w) => `<li>${esc(w)}</li>`).join('')}</ul><p>Change them in website/js/content.js. Visitors don’t see this list.</p></div></details></aside>`);
}

export const ready = () => document.documentElement.classList.add('ready');
