/* Home: one stage, three big choices. Nothing else competes for attention. */

import { ICON, plural } from '../ui.js';
import { dataNotice } from '../pieces.js';

function liveLine(store) {
  const m = store.m;
  if (!m) {
    return store.status === 'error'
      ? '<p class="live-line">The instrument list could not load. <button class="link-btn" type="button" data-action="retry">Try again</button></p>'
      : '<p class="live-line"><span class="pulse" aria-hidden="true"></span>Checking the instrument store…</p>';
  }
  const saved = store.source === 'snapshot';
  return `<p class="live-line"><span class="pulse${saved ? ' off' : ''}" aria-hidden="true"></span>
    <span><b class="big-num">${m.c.free}</b> ${m.c.free === 1 ? 'instrument is' : 'instruments are'} free to borrow ${saved ? '(saved copy)' : 'right now'}</span></p>`;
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
    return `<section class="hero" aria-labelledby="hero-h">
      <div class="crest-stage" aria-hidden="true">
        <div class="rays"></div>
        <div class="halo"></div>
        <img class="crest" src="assets/stso-mark.png" width="192" height="192" alt="">
      </div>
      <p class="eyebrow">Sam Tet Symphony Orchestra</p>
      <h1 class="display hero-title" id="hero-h"><span class="foil">Borrow an instrument</span><span class="hero-title-2">for the orchestra</span></h1>
      <p class="lead hero-lead">Choose a free instrument, send a request, and a teacher will approve it.</p>
      ${liveLine(store)}
    </section>

    ${store.source === 'snapshot' || store.status === 'error' ? dataNotice(store) : ''}

    <nav class="choices" aria-label="What would you like to do?">
      ${choice('#/borrow', 'primary', ICON.borrow, 'Borrow an instrument', 'Send a request in 4 easy steps')}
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
