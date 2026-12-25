/* Home: a greeting, the member's own open requests, the stage with every
   instrument on it, and where to go next. With open requests, "Your
   instruments and requests" is on the first screen of a phone. */

import { $, esc, ICON, sectionIcon } from '../ui.js';
import { fmtDate, fmtStamp } from '../rules.js';
import { groupRequests } from '../model.js';
import { dataNotice, loading } from '../pieces.js';
import { stageBox, stageWaiting, stageMount, stageAction } from '../stagebox.js';
import { store as data, session, forgetOthers } from '../api.js';
import { redraw } from '../redraw.js';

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

/** One slip per open loan item: instrument, plain status, return date. */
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
    <h2 class="sr-only" id="mine-h">Your instruments and requests</h2>
    <ul class="mine-list">${items.map((it) => {
      const [tone, plain] = PLAIN[it.item_state];
      const text = it.needs_parent ? `${it.item_state === 'Approved' ? 'Approved. ' : ''}A parent or guardian has to sign` : plain;
      return `<li><a class="mine-item tone-${tone}" href="#/my-request">
        <span class="tile-icon">${sectionIcon(it.section_name)}</span>
        <span class="mine-words"><b>${esc(it.instrument_code)}</b><span class="mine-state">${text}</span></span>
        ${it.due_date ? `<span class="mine-due">Return by<b>${fmtDate(it.due_date)}</b></span>` : ''}
      </a></li>`;
    }).join('')}</ul>
  </section>`;
}

/** Somebody typed wrong passwords for this login on another device since the last time. */
function others() {
  const s = session.current;
  const n = (s && s.others) || 0;
  if (!n) return '';
  return `<div class="notice bad" role="alert" id="others">${ICON.alert}
    <p><b>${n === 1 ? 'A wrong password was' : `${n} wrong passwords were`} typed for your login</b> ${s.last ? `since you signed in on ${esc(fmtStamp(s.last))}` : 'before you signed in'}. If that was not you, change your password.</p>
    <a class="btn small" href="#/password">${ICON.key}Change password</a>
    <button class="btn small ghost" type="button" data-action="was-me">It was me</button></div>`;
}

const next = (href, icon, title, text) => `<a class="next-link" href="${href}">${icon}<span><b>${title}</b><span>${text}</span></span></a>`;

export default {
  title: () => 'Home',
  render({ store }) {
    const m = store.m;
    const name = firstName(store.me && store.me.name);
    const own = mine(store);
    return `<div class="home${own ? ' has-own' : ''}">
      <section class="home-hello" aria-labelledby="hero-h">
        <h1 class="display" id="hero-h">${name ? `Hi ${esc(name)}` : 'Welcome'}</h1>
        ${own ? '' : '<p class="lead">Pick a free instrument, send a request, and a teacher will approve it.</p>'}
        ${dataNotice(store)}
        ${others()}
        ${own}
      </section>
      <section class="home-stage" aria-label="What is free on the stage">
        ${m ? stageBox(m) : loading(store) ? stageWaiting() : ''}
      </section>
      <nav class="home-next" aria-label="What would you like to do?">
        <a class="btn primary lg" href="#/borrow">Borrow an instrument</a>
        ${next('#/my-request', ICON.ticket, 'Check my request', 'See if a teacher has approved it')}
        ${next('#/instruments', ICON.grid, 'See all instruments', 'Browse every section, or search')}
      </nav>
    </div>

    <section class="journey" aria-labelledby="journey-h">
      <h2 class="section-title" id="journey-h">How borrowing works</h2>
      <ol class="journey-steps">
        <li><b>Send a request</b><span>Choose, sign with your finger, send. About a minute.</span></li>
        <li><b>A teacher approves it</b><span>${store.me && store.me.emails ? 'We email you the answer, and it is in <a href="#/my-request">My Request</a>.' : 'Look in <a href="#/my-request">My Request</a> for the answer.'}</span></li>
        <li><b>Collect it and pay once</b><span>RM10 for up to 2 months, RM20 for longer.</span></li>
        <li><b>Bring it back on time</b><span>By the last day of the month you chose.</span></li>
      </ol>
    </section>`;
  },
  mount(view, { store }) { stageMount(view, store.m); },
  onAction(action, el, e) {
    if (action === 'was-me') { forgetOthers(); redraw(); $('#view h1').focus(); }
    if (action === 'seat' && data.m) stageAction(data.m, el, e);
  },
};
