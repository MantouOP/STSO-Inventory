/* The sponsor page. Three switches show what support does to the hall:
   instruments fill the chairs, scores start the music, trips bring an audience.
   With all three on, the house lights come up. Below that, the page helps a
   visitor to write to the orchestra. It sends nothing itself. */

import { $, $$, esc, clamp, mix, smooth, calm, say, own, safe, contact, ready } from './site.js';
import { CONTENT } from './content.js';
import { makeStage } from './stage.js';
import { makePlayer } from './player.js';
import { noteAt, BPM, BEATS } from './music.js';
import { AWARDS, TOTAL } from './awards.js';
import { SHOWS } from './shows.js';

/* ----------------------------------------------------------- the hall */

/** The few who would play anyway: how many of each section. */
const FEW = { Violin: 5, Viola: 2, Cello: 3, Flute: 2, Clarinet: 2, Trumpet: 2, Percussion: 1 };
const SLOW = { chairs: 1.9, scores: 0.5, trips: 1.7 }; // seconds until each one is all the way on
const hall = $('#give');
const stage = makeStage($('#stage'), CONTENT.instruments);
stage.sections.forEach((s) => { s.least = FEW[s.name] || 0; });
const lead = $('#give-lead');
const first = lead.textContent;
const on = { chairs: false, scores: false, trips: false };
const now = { chairs: 0, scores: 0, trips: 0 };
let house = 0; // the house lights
let since = 0; // when the scores came on: the players go on without sound once it is stopped
let seen = true; // is the hall on the screen?
let running = false;
let last = 0;
let stir = 0;

const music = makePlayer({ loop: true, ready: hush });
/** Sections without a player stay silent. */
function hush(band = music.band) { if (band) stage.sections.forEach((s) => band.mute(s.name, !on.chairs && !s.least)); }
const beat = () => (music.on ? music.beat() : (((performance.now() - since) / 1000) * BPM / 60) % BEATS);

$('#lamps').addEventListener('click', (e) => {
  const lamp = e.target.closest('[data-lamp]');
  if (!lamp) return;
  const k = lamp.dataset.lamp;
  on[k] = !on[k];
  lamp.setAttribute('aria-pressed', String(on[k]));
  if (k === 'scores') { since = performance.now(); if (on.scores) music.start(); else music.stop(); }
  if (k === 'chairs') hush();
  const all = Object.values(on).every(Boolean);
  lead.textContent = all ? say('support.all') : first;
  wake();
});

/** The stage fits into the room that the words and the switches leave. */
function camera() {
  const box = hall.getBoundingClientRect();
  const room = $('#room').getBoundingClientRect();
  const back = smooth(now.trips); // further away, so the audience is in the picture
  const wide = Math.min(room.width * 0.46, room.height * 0.9);
  return {
    tilt: mix(38, 27, back), turn: 0, x: 0, z: mix(0.42, 0.2, back), far: mix(1.7, 2.6, back),
    zoom: wide * mix(1, 0.92, back), ax: room.left - box.left + room.width / 2, ay: room.top - box.top + room.height * mix(0.52, 0.36, back), lights: smooth(house),
  };
}

function frame(t) {
  if (!seen) { running = false; return; }
  const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
  last = t;
  let moving = on.scores && !calm.matches;
  const to = (x, want, seconds) => {
    if (x === want) return x;
    moving = true;
    return calm.matches ? want : clamp(x + (want > x ? dt : -dt) / seconds);
  };
  for (const k of Object.keys(now)) now[k] = to(now[k], on[k] ? 1 : 0, SLOW[k]);
  house = to(house, Object.values(on).every(Boolean) ? 1 : 0, 2.2);
  const b = beat();
  for (const s of stage.sections) {
    s.show = smooth(clamp(now.chairs * 1.9 - s.tier * 0.3)); // the front rows first
    s.note = noteAt(s.name, b);
    s.stroke = on.scores ? (s.note.k % 2 ? 1 : -1) * Math.cos(Math.PI * s.note.t) : 0;
    s.away = 1;
    const want = on.scores ? 0.3 + 0.55 * s.note.on * (1 - 0.4 * s.note.t) : 0.3;
    s.level += (want - s.level) * (calm.matches ? 1 : Math.min(1, dt * 10));
    if (Math.abs(want - s.level) > 0.004) moving = true;
  }
  const lit = house > 0.5;
  hall.classList.toggle('is-lit', lit);
  bar();
  stage.draw(camera(), { still: calm.matches, crowd: smooth(now.trips), leader: { beat: on.scores ? b : 0.25, still: calm.matches || !on.scores } });
  if (moving || t - stir < 400) requestAnimationFrame(frame); else running = false;
}
function wake() {
  stir = performance.now();
  if (running) return;
  running = true; last = stir;
  requestAnimationFrame(frame);
}
/** On the gold floor, the bar at the top is see-through until the page moves. */
const bar = () => document.body.classList.toggle('lights-up', hall.classList.contains('is-lit') && window.scrollY < 8);
window.addEventListener('scroll', bar, { passive: true });
window.addEventListener('resize', () => { stage.resize(); wake(); });
// Out of sight, nothing plays and nothing is drawn.
new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); else music.stop(); }).observe(hall);

$('#trips-p').textContent = say('support.gold', { year: AWARDS[0].year, g: (TOTAL.G || 0) + (TOTAL.H || 0) });

/* ------------------------------------------------------ the first message */

const box = $('#message');
const drafts = {}; // what the visitor wrote for each way to help, on this page only
let way = '';
function choose(k) {
  if (way) drafts[way] = box.value;
  way = k;
  box.value = drafts[k] ?? say(`msg.${k}`);
  changed();
}
/** The whole message is in view, however long it gets. */
function fit() { box.style.height = 'auto'; box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`; }
function changed() { $('#copied').textContent = ''; fit(); mail(); }
$('#how-help').addEventListener('change', (e) => choose(e.target.value));
box.addEventListener('input', changed);
window.addEventListener('resize', fit);

$('#copy').addEventListener('click', async () => {
  let done = true;
  try { await navigator.clipboard.writeText(box.value); } catch { box.focus(); box.select(); done = false; }
  $('#copied').textContent = say(done ? 'talk.copied' : 'talk.not');
});

const by = Object.fromEntries(contact.map((c) => [c.k, c]));
$('#send').innerHTML = ['instagram', 'facebook', 'email'].filter((k) => by[k]).map((k) => `<a class="btn line" data-by="${k}" href="${esc(by[k].href)}">${esc(by[k].w)}</a>`).join('');
/** An email takes the message along. */
function mail() { const a = $('[data-by="email"]'); if (a) a.href = `mailto:${CONTENT.email}?subject=${encodeURIComponent(say('talk.subject'))}&body=${encodeURIComponent(box.value)}`; }
if (by.phone) $('#call').innerHTML = `${esc(say('talk.call'))} <a class="tel" href="${esc(by.phone.href)}">${esc(CONTENT.phone)}</a>`;
choose($('#how-help input:checked').value);

/* ------------------------------------------------------- the ones who help */

if (CONTENT.sponsors.length) {
  $('#thanks').hidden = false;
  $('#thanks').innerHTML = `<h2 id="thanks-h">${esc(say('thanks.h'))}</h2><p>${esc(say('thanks.p'))}</p><ul>${CONTENT.sponsors.map((s) => `<li>${safe(s.link) ? `<a href="${esc(s.link)}">${esc(own(s.name))}</a>` : esc(own(s.name))}</li>`).join('')}</ul>`;
}
const full = SHOWS.find((s) => s.id === 'dream-chimes'); // the evening with 1,200 people
$('#star').href = full.link[0];
$('#star').textContent = say(full.link[1]);

stage.resize();
ready();
wake();
document.fonts.ready.then(() => { wake(); fit(); }); // the words have their real size now, so the stage knows its room
