/* The join page: pick an instrument, and the camera takes you to its chair.
   From there you hear it alone, then with the orchestra around you: sections
   near your chair are louder, and left is left. */

import { $, $$, esc, clamp, mix, smooth, calm, say, own, contact, ready } from './site.js';
import { CONTENT } from './content.js';
import { FAMILIES } from './plan.js';
import { makeStage } from './stage.js';
import { makePlayer } from './player.js';
import { noteAt, BEATS } from './music.js';

const stage = makeStage($('#stage'), CONTENT.instruments);
const box = $('#chairs');
const ALONE = 16; // beats before the others come in
let you = null; // { name, seat, section }
let from = null;
let to = null;
let t = 1;
let running = false;
let last = 0;
let stir = 0;
let lineNow = '';

$('#chair-list').innerHTML = FAMILIES.map(([f, names]) => `<div class="chair-row"><h2>${esc(say(f))}</h2><div>${names.filter((n) => CONTENT.instruments[n]).map((n) => `<button type="button" data-chair="${esc(n)}" aria-pressed="false">${esc(say(n))}</button>`).join('')}</div></div>`).join('');

const music = makePlayer({ ready: mixAround, end() { words(); wake(); } });
/** The balance as you'd hear it from your chair. */
function mixAround(band) {
  if (!band || !you) return;
  const { seat } = you;
  const facing = Math.hypot(seat.x, seat.z) || 1;
  const [fx, fz] = [-seat.x / facing, -seat.z / facing]; // towards the conductor
  for (const s of stage.sections) {
    const dx = s.mid[0] - seat.x; const dz = s.mid[2] - seat.z;
    const d = Math.hypot(dx, dz);
    band.lead(s.name, s === you.section ? 0.85 : clamp(0.62 - d * 0.42, 0.05, 0.5));
    band.side(s.name, s === you.section ? 0 : ((dx * -fz + dz * fx) / Math.max(d, 0.2)) * 0.8);
  }
}
/** First your instrument plays the tune alone, then the whole piece from the third line. */
function schedule(band, a, b, zero) {
  const spb = 60 / 112;
  if (a === 0) band.solo(you.name, zero, ALONE);
  if (a >= ALONE) band.schedule(a - ALONE + 32, b - ALONE + 32, zero + (ALONE - 32) * spb);
}
const LENGTH = ALONE + BEATS - 32;

function views() {
  const { width: W, height: H, top: y } = box.getBoundingClientRect();
  const tall = W < 900 && H > W; // on a phone held upright the stage is above the words
  // There it gets the room between the words and the bar at the top.
  const bar = 76;
  const room = tall ? $(you ? '#chair-now' : '.chairs-words').getBoundingClientRect().top - y - bar : 0;
  if (!you) {
    const zoom = tall ? Math.min(W * 0.5, room / 1.12) : Math.min(W * 0.24, H * 0.6);
    return tall ? { tilt: 50, turn: 0, x: 0, z: 0.45, far: 1.8, zoom, ax: W / 2, ay: bar + zoom * 0.38 + (room - zoom * 1.08) / 2, lights: 0 }
      : { tilt: 40, turn: 0, x: 0, z: 0.42, far: 1.6, zoom, ax: W * 0.72, ay: H * 0.44, lights: 0 };
  }
  // Behind and above the chair, looking at the conductor and the hall beyond.
  const { x, z } = you.seat;
  const turn = 180 + (Math.atan2(-x, z) * -180) / Math.PI;
  return { tilt: 25, turn: turn > 180 ? turn - 360 : turn, x: x * 0.8, z: z * 0.8, far: 0.82, zoom: tall ? Math.min(W * 1.15, room * 1.6) : Math.min(W * 0.62, H * 1.05), ax: tall ? W * 0.5 : W * 0.66, ay: tall ? bar + room * 0.5 : H * 0.56, lights: 0 };
}

function sit(name) {
  const now = view();
  const section = stage.sections.find((s) => s.name === name);
  you = section ? { name, section, seat: stage.chair(name) } : null;
  $$('[data-chair]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.chair === name)));
  box.classList.toggle('is-seated', Boolean(you));
  $('#chair-now').hidden = !you;
  if (you) {
    $('#chair-name').textContent = say(name);
    $('#chair-about').textContent = say(`about.${name}`);
    music.start(schedule, LENGTH);
  } else music.stop();
  words();
  // The words are in their place now, so the stage knows how much room it has.
  from = now; to = views(); t = calm.matches ? 1 : 0;
  if (Math.abs(to.turn - from.turn) > 180) from.turn += from.turn < to.turn ? 360 : -360; // turn the short way round
  if (box.getBoundingClientRect().top < -80) box.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
  wake();
}
const view = () => (t >= 1 || !from ? { ...(to || views()) } : Object.fromEntries(Object.keys(to).map((k) => [k, mix(from[k], to[k], smooth(t))])));

function words() {
  lineNow = '';
  $('#chair-line').textContent = '';
  $('#chair-play').textContent = music.on ? say('stop') : say('join.sound');
  $('#chair-play').dataset.on = String(music.on);
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  if (t < 1) t = Math.min(1, t + dt / 1.7);
  const beat = music.on ? music.beat() : 0;
  const together = beat >= ALONE;
  let moving = t < 1 || music.on;
  for (const s of stage.sections) {
    const mine = you && s === you.section;
    let want = 0;
    if (music.on && beat >= 0) {
      const b = together ? beat - ALONE + 32 : beat;
      s.note = noteAt(mine && !together && s.name !== 'Percussion' ? 'Violin' : s.name, b);
      s.stroke = (s.note.k % 2 ? 1 : -1) * Math.cos(Math.PI * s.note.t);
      want = mine ? 0.95 * (0.35 + 0.65 * s.note.on) : together ? 0.6 * s.note.on : 0;
    } else want = mine ? 0.7 : 0;
    s.away = 1;
    s.level += (want - s.level) * Math.min(1, dt * 9);
    if (Math.abs(want - s.level) < 0.003) s.level = want; else moving = true;
  }
  const line = music.on ? say(together ? 'join.together' : 'join.alone') : '';
  if (line !== lineNow) { lineNow = line; $('#chair-line').textContent = line; }
  const seated = you ? smooth(t) : t < 1 ? 1 - smooth(t) : 0;
  stage.draw(view(), { still: calm.matches, leader: { beat: music.on ? beat : 0.25, still: calm.matches || !music.on }, crowd: seated, you: you ? you.seat : null });
  if (moving || now - stir < 400) requestAnimationFrame(frame); else running = false;
}
function wake() {
  stir = performance.now();
  if (running) return;
  running = true; last = stir;
  requestAnimationFrame(frame);
}

$('#chair-list').addEventListener('click', (e) => { const b = e.target.closest('[data-chair]'); if (b) sit(b.dataset.chair); });
$('#chair-play').addEventListener('click', () => { if (music.on) music.stop(); else music.start(schedule, LENGTH); words(); wake(); });
$('#chair-back').addEventListener('click', () => { const was = you && you.name; sit(null); const b = was && $(`[data-chair="${was}"]`); if (b) b.focus(); });
window.addEventListener('resize', () => { stage.resize(); to = views(); wake(); });
new IntersectionObserver(([e]) => { if (!e.isIntersecting && music.on) { music.stop(); words(); } }).observe(box);

/* ------------------------------------------------------------- the words */

$('#join-how').innerHTML = CONTENT.howToJoin
  ? `<ol>${CONTENT.howToJoin.map((s) => `<li>${esc(own(s))}</li>`).join('')}</ol>` : `<p class="big">${esc(say('join.form1'))}</p><p>${esc(say('join.unknown'))}</p>`;
if (CONTENT.practice) $('#join-how').insertAdjacentHTML('beforeend', `<p>${esc(say('join.practice', { when: own(CONTENT.practice) }))}</p>`);
$('#ask').innerHTML = contact.filter((c) => !['youtube', 'phone'].includes(c.k)).map((c) => `<a class="btn" href="${esc(c.href)}">${c.w}</a>`).join('');

stage.resize();
to = views();
words();
ready();
wake();
// An address can name a chair, for example join.html#Cello.
const named = decodeURIComponent(window.location.hash.slice(1));
if (CONTENT.instruments[named]) { sit(named); music.stop(); words(); }
