/* Home: a greeting, the member's own open requests, then three big choices.
   Nothing else competes for attention. With open requests, the greeting is
   short so "Your instruments and requests" is on the first screen. */

import { esc, ICON, plural, sectionIcon } from '../ui.js';
import { fmtDate } from '../rules.js';
import { groupRequests } from '../model.js';
import { dataNotice } from '../pieces.js';

/* Chinese surnames come first ("Lim Jia Hui" -> "Jia Hui"); Malay and Indian
   names stop before bin / binti / a/l / a/p ("Muhammad Haziq bin Ahmad" -> "Muhammad Haziq"). */
const SURNAME = new Set(('ang au chan chang chew chia chin chong choo choong chow chua chuah fong foo gan goh heng ho hong hoo khoo koh kok kong '
  + 'lai lam lau law lee leong liew lim ling loh loke low lu mah ng ong pang phang poh quek seah see sim siew soh soo tai tan tang tay teh teng '
  + 'teo teoh tey toh tong wee wong woo yap yee yeo yeoh yew yong yu').split(' '));
export function firstName(full) {
  const words = String(full || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  const cut = words.findIndex((w, k) => k > 0 && /^(bin|binti|bt|bte|a\/l|a\/p|s\/o|d\/o|anak)$/i.test(w));
  if (cut > 0) return words.slice(0, Math.min(cut, 2)).join(' ');
  if (words.length >= 3 && SURNAME.has(words[0].toLowerCase())) return words.slice(1).join(' ');
  return words[0];
}

function liveLine(store) {
  const m = store.m;
  if (!m) {
    return store.status === 'error' ? ''
      : '<p class="live-line"><span class="pulse" aria-hidden="true"></span>Checking the instrument store…</p>';
  }
  return `<p class="live-line"><span class="pulse" aria-hidden="true"></span>
    <span><b class="big-num">${m.c.free}</b> ${m.c.free === 1 ? 'instrument is' : 'instruments are'} free to borrow right now</span></p>`;
}

/** One line per open loan item: instrument, plain status, return date. */
const PLAIN = {
  Pending: ['wait', 'Waiting for a teacher'],
  Approved: ['go', 'Approved. Go and collect it'],
  Out: ['have', 'You have it'],
  Overdue: ['late', 'Please return it now'],
};
function mine(store) {
  const { open } = groupRequests(store.requests);
  const items = open.flat().filter((it) => PLAIN[it.item_state]);
  if (!items.length) return '';
  return `<section class="mine" aria-labelledby="mine-h">
    <h2 class="mine-title" id="mine-h">Your instruments and requests</h2>
    <ul class="mine-list">${items.map((it) => {
      const [tone, text] = PLAIN[it.item_state];
      return `<li><a class="mine-item tone-${tone}" href="#/my-request">
        <span class="tile-icon">${sectionIcon(it.section_name)}</span>
        <span class="mine-words"><b>${esc(it.instrument_code)}</b><span class="mine-state">${text}</span></span>
        <span class="mine-due">${it.due_date ? `Return by<b>${fmtDate(it.due_date)}</b>` : ''}</span>
      </a></li>`;
    }).join('')}</ul>
  </section>`;
}

const choice = (href, cls, icon, title, text) => `<a class="choice ${cls}" href="${href}">
  <span class="choice-icon">${icon}</span>
  <span class="choice-words"><span class="choice-title">${title}</span><span class="choice-text">${text}</span></span>
  <span class="choice-go" aria-hidden="true">${ICON.arrow}</span>
</a>`;

export default {
  title: () => 'Home',
  render({ store }) {
    const m = store.m;
    const name = firstName(store.me && store.me.name);
    const own = mine(store);
    // A student who already has something on the go sees it first, above
    // the big choices; the crest and the "free right now" line step aside.
    const hello = `<p class="eyebrow">Sam Tet Symphony Orchestra</p>
      <h1 class="display hero-title" id="hero-h"><span class="foil">${name ? `Hi ${esc(name)}` : 'Welcome'}</span>${own ? '' : '<span class="hero-title-2">Borrow an instrument for the orchestra</span>'}</h1>`;
    const hero = own
      ? `<section class="hero compact" aria-labelledby="hero-h">${hello}</section>`
      : `<section class="hero" aria-labelledby="hero-h">
      <div class="crest-stage" aria-hidden="true">
        <div class="rays"></div>
        <div class="halo"></div>
        <img class="crest" src="assets/stso-mark.png" width="192" height="192" alt="">
      </div>
      ${hello}
      <p class="lead hero-lead">Choose a free instrument, send a request, and a teacher will approve it.</p>
      ${liveLine(store)}
    </section>`;
    const borrowText = own && m ? `${plural(m.c.free, 'instrument')} free right now` : 'Send a request in 3 easy steps';
    return `${hero}

    ${dataNotice(store)}
    ${own}

    <nav class="choices" aria-label="What would you like to do?">
      ${choice('#/borrow', 'primary', ICON.borrow, 'Borrow an instrument', borrowText)}
      ${choice('#/my-request', '', ICON.ticket, 'Check my request', 'See if a teacher has approved it')}
      ${choice('#/instruments', '', ICON.grid, 'See all instruments', m ? `${plural(m.c.active, 'instrument')} in ${plural(m.sections.length, 'section')}` : 'Browse every section')}
    </nav>

    <section class="journey" aria-labelledby="journey-h">
      <h2 class="section-title" id="journey-h">How borrowing works</h2>
      <ol class="journey-steps">
        <li><span class="step-n">1</span><b>Send a request</b><span>Takes about a minute on this site.</span></li>
        <li><span class="step-n">2</span><b>A teacher approves</b><span>Check <a href="#/my-request">My Request</a> to see.</span></li>
        <li><span class="step-n">3</span><b>Collect and pay once</b><span>RM10 for up to 2 months, RM20 for longer.</span></li>
        <li><span class="step-n">4</span><b>Return it on time</b><span>By the last day of the month you chose.</span></li>
      </ol>
    </section>`;
  },
};
