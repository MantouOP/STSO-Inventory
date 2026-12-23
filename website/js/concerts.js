/* The concerts page: a bar of lights that changes colour for each concert, a full
   floor of colour for each one, stacked like posters on a wall, then a screen that
   plays the orchestra's own recordings, and what to know before you come. */

import { $, $$, esc, say, own, when, clock, safe, planned, atSchool, MYT, calm, ready } from './site.js';
import { CONTENT } from './content.js';
import { SHOWS, art } from './shows.js';
import { makeLights } from './lights.js';
import { makeMap } from './map.js';

$('#shows').innerHTML = SHOWS.map((s) => `<article class="show ${s.drawing ? 'is-drawn' : s.photo.poster ? 'is-poster' : 'is-photo'}" id="${s.id}" style="--bg:${s.bg};--ink:${s.ink};--hi:${s.hi}">
    <div class="show-art">${art(s, false, own)}${s.drawing ? `<p class="small">${esc(say('show.drawn'))}</p>` : ''}</div>
    <div class="show-words"><p class="show-date">${esc(s.date ? when(MYT(s.date), { day: 'numeric', month: 'long', year: 'numeric' }) : String(s.year))}</p>
      <h2>${esc(s.name)}</h2><p>${esc(say(s.words))}</p>
      <p class="acts">${(s.videos || []).map(([id, name]) => `<button class="btn" type="button" data-video="${id}" data-name="${esc(name)}">${esc(say('show.watch'))}</button>`).join('')}${s.link && safe(s.link[0]) ? `<a href="${esc(s.link[0])}">${esc(say(s.link[1]))}</a>` : ''}</p></div>
  </article>`).join('');

const who = (by) => { const [k, n] = by.split(' '); return k ? say(`by.${k}`, { n }) : ''; };
$('#programme').innerHTML = CONTENT.recordings.map(({ group, items }) => `<section><h3>${esc(say(`listen.${group}`))}</h3><ul>${items.map(([id, name, by]) => `<li><button type="button" data-video="${esc(id)}" data-name="${esc(name)}"><b>${esc(name)}</b>${by ? ` <span>${esc(who(by))}</span>` : ''}</button></li>`).join('')}</ul></section>`).join('');

/** Puts a video on the screen. Nothing is asked from YouTube before this. */
function play(id, name) {
  if (!/^[\w-]{11}$/.test(id)) return;
  $('#screen').innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0" title="${esc(say('listen.now', { name }))}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
  $('#screen').classList.add('is-on');
  $$('#programme [data-video]').forEach((b) => { if (b.dataset.video === id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  $('#screen').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'center' });
  $('#screen iframe').focus({ preventScroll: true });
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-video]'); if (b) play(b.dataset.video, b.dataset.name); });

/* -------------------------------------------------------- before you come */

const next = planned(CONTENT.nextConcert);
if (next) {
  const doors = next.doors ? MYT(next.date, next.doors) : new Date(MYT(next.date, next.start) - 30 * 60e3);
  $('#doors').textContent = say('early.next', { name: own(next.title), time: clock(doors) });
  $('#tickets').textContent = own(next.tickets);
  $('#tickets').hidden = !next.tickets;
}
// A concert somewhere else: the school's map and car parks would send people the wrong way.
if (!atSchool(next)) { $('#visit').classList.add('is-away'); $('#visit-p').textContent = say('visit.away', { name: own(next.title), venue: own(next.venue) }); }
const parks = CONTENT.parking;
$('#parks').innerHTML = parks.map((p) => `<li><a href="https://www.google.com/maps/dir/?api=1&amp;destination=${encodeURIComponent(p.find)}"><b>${esc(own(p.name))}</b> <span>${esc(own(p.hint))}</span></a></li>`).join('');
$('#map').insertAdjacentHTML('beforeend', `<span class="pin home">SMJK Sam Tet</span>${parks.map((p, i) => `<span class="pin"><b>${i + 1}</b><i>${esc(own(p.name))}</i></span>`).join('')}`);
const pins = $$('#map .pin');
const map = makeMap($('#map canvas'), parks, (k, x, y, left) => { pins[k + 1].style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`; pins[k + 1].classList.toggle('is-left', left); });
const pick = (k) => { map.pick(k); pins.forEach((p, i) => p.classList.toggle('is-on', k >= 0 && i === k + 1)); };
$$('#parks a').forEach((a, k) => {
  ['pointerenter', 'focus'].forEach((e) => a.addEventListener(e, () => pick(k)));
  ['pointerleave', 'blur'].forEach((e) => a.addEventListener(e, () => pick(-1)));
});
// The map is drawn when it is nearly on the screen, not before.
let near = false;
new IntersectionObserver(([e], me) => { if (e.isIntersecting) { me.disconnect(); near = true; map.start(() => $('#map').classList.add('is-drawn')); } }, { rootMargin: '700px' }).observe($('#map'));
window.addEventListener('resize', () => { if (near) map.resize(); });

/* ------------------------------------------------------------ the lights */

$('#rig').style.setProperty('--n', SHOWS.length);
$('#rig').innerHTML = SHOWS.map((s) => `<li><a href="#${s.id}" style="--lit:${s.lights[1]}"><span>${s.year}</span> ${esc(s.name)}</a></li>`).join('');
const open = $('#open');
const names = $$('#rig a');
const lights = makeLights($('#lights'), () => $('.top').offsetHeight + 22);
let lit = 0;
let opening = 0;

/** Changes the lights to a concert's colours and points them at its name. */
function light(k, follow = true) {
  lit = k;
  names.forEach((a, i) => a.classList.toggle('is-lit', i === k));
  lights.paint(SHOWS[k].lights);
  if (!follow) return;
  const [a, b] = [names[k].getBoundingClientRect(), open.getBoundingClientRect()];
  lights.aim(a.left - b.left + Math.min(a.width / 2, 90), a.bottom - b.top - 6);
}
const busy = () => { clearInterval(opening); opening = 0; };
names.forEach((a, k) => ['pointerenter', 'focus'].forEach((e) => a.addEventListener(e, () => { busy(); light(k); })));
open.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || e.target.closest('#rig a')) return;
  busy();
  const b = open.getBoundingClientRect();
  lights.aim(e.clientX - b.left, e.clientY - b.top);
});
open.addEventListener('pointerleave', () => light(lit));
window.addEventListener('resize', () => { lights.resize(); light(lit); });

ready();
lights.resize();
// The page opens by walking through the years, from the first concert to the newest.
const quiet = calm.matches || window.location.hash;
light(quiet ? 0 : SHOWS.length - 1);
if (!quiet) opening = setInterval(() => { light(lit - 1); if (!lit) busy(); }, 430);
document.fonts.ready.then(() => light(lit)); // the names move a little when the typeface arrives

// The posters are added by this script, so the browser can't find #celeste by itself.
const wanted = window.location.hash && document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
if (wanted) wanted.scrollIntoView({ behavior: 'instant' });
