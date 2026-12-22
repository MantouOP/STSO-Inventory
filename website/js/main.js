/* The official STSO website. One page: the hall (a stage you scroll into and
   can conduct), past concerts, the next one, and how to play with us.
   Changing words and dates live in content.js. */

import { CONTENT, WANTED } from './content.js';
import { makeStage } from './stage.js';
import { makeBand, noteAt, BPM, BEATS } from './music.js';
import { FAMILIES } from './plan.js';
import { POSTERS } from './posters.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ------------------------------------------------------------- the stage */

const hall = $('#hall');
const stage = makeStage($('#stage'), CONTENT.instruments);
const scenes = $$('.scene', hall);
const plural = (n) => (n === 'Percussion' ? n : n === 'Double Bass' ? 'Double Basses' : `${n}s`);

/** Where the camera stands for each scene, for this size of screen. */
function views() {
  const [W, H] = stage.size;
  const tall = W < 760;
  const at = tall ? { ax: W * 0.5, ay: H * 0.3 } : { ax: W * 0.7, ay: H * 0.52 };
  const near = tall ? W * 0.95 : Math.min(W * 0.46, H * 0.86);
  const open = tall ? { zoom: Math.min(W * 0.66, H * 0.42), ay: H * 0.475 } : { zoom: Math.min(W * 0.43, H * 0.53), ay: H * 0.62 };
  return {
    open: { tilt: 90, turn: 0, x: 0, z: 0, far: 6, ax: W / 2, lights: 1, ...open },
    podium: { tilt: tall ? 46 : 35, turn: 0, x: 0, z: 0.42, far: 1.25, zoom: tall ? Math.max(W * 0.5, H * 0.25) : Math.min(W * 0.4, H * 0.72), ax: W / 2, ay: tall ? H * (H < 720 ? 0.56 : 0.47) : H * 0.6, lights: 0 },
    Strings: { tilt: 34, turn: -30, x: -0.12, z: 0.4, far: 1.15, zoom: near * 1.02, ...at, lights: 0 },
    Woodwind: { tilt: 40, turn: 14, x: 0.05, z: 0.62, far: 1.05, zoom: near * 1.12, ...at, lights: 0 },
    Brass: { tilt: 38, turn: -16, x: -0.05, z: 0.78, far: 0.95, zoom: near * 1.2, ...at, lights: 0 },
    Percussion: { tilt: 34, turn: 20, x: 0.05, z: 0.86, far: 0.9, zoom: near * 1.15, ...at, lights: 0 },
  };
}

/** The camera for the current scroll position, and the scene it belongs to. */
function camera() {
  const H = window.innerHeight;
  const y = window.scrollY - hall.offsetTop;
  const all = views();
  let i = 0;
  while (i < scenes.length - 1 && y > scenes[i].offsetTop + scenes[i].offsetHeight - H) i += 1;
  // Between two scenes the camera travels while one leaves and the next arrives.
  const start = scenes[i].offsetTop;
  const before = i ? scenes[i - 1].offsetTop + scenes[i - 1].offsetHeight - H : 0;
  const t = i ? clamp((y - before) / Math.max(1, start - before)) : 1;
  const a = all[scenes[Math.max(0, i - 1)].dataset.scene];
  const b = all[scenes[i].dataset.scene];
  const k = calm.matches ? Number(t > 0.5) : smooth(t);
  const v = Object.fromEntries(Object.keys(b).map((p) => [p, mix(a[p], b[p], k)]));
  return { v, scene: scenes[t > 0.5 ? i : Math.max(0, i - 1)].dataset.scene, over: y > hall.offsetHeight - H * 0.02 };
}

/* ----------------------------------------------------------- conducting */

const play = { on: false, t0: 0, band: null, ctx: null, sent: 0, zero: 0, done: false, bow: 0 };
const hand = { x: 0, y: 0, tx: 0, ty: 0, seen: 0, inside: false, show: 0, trail: [], hold: null };
let intro = calm.matches ? 1 : 0;
let introAt = 0;
let scene = 'open';
let naming = '';
let running = false;
let last = 0;
let slow = 0;

const beatNow = (now) => (play.ctx ? ((play.ctx.currentTime - play.zero) * BPM) / 60 : ((now - play.t0) / 60000) * BPM);

/** Who leads when nobody is conducting, so the piece still has a shape. */
const LEADERS = [[0, 'Violin'], [16, 'Flute'], [32, 'Clarinet'], [40, 'Double French Horn'], [48, 'Trumpet'], [56, 'Violin']];

function startMusic() {
  stopMusic();
  play.done = false;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    play.ctx = new AC();
    play.ctx.resume();
    play.band = makeBand(play.ctx);
    play.zero = play.ctx.currentTime + 0.35;
  } catch { play.ctx = null; play.band = null; } // no sound on this device: the players still play
  play.t0 = performance.now() + 350;
  play.sent = 0;
  play.on = true;
  words();
  wake();
}

function stopMusic() {
  if (play.band) { const { ctx, band } = play; band.hush(); setTimeout(() => ctx.close(), 700); }
  play.on = false; play.band = null; play.ctx = null;
}

function finish() {
  const { ctx, band } = play;
  play.on = false; play.done = true; play.band = null; play.ctx = null;
  if (band) { band.applaud(); setTimeout(() => ctx.close(), 6500); }
  words();
}

const SAY = {
  before: ['You’re the conductor', 'Point at a section and it plays louder. The piece is Beethoven’s “Ode to Joy”, played by your browser.', 'Start the music'],
  during: ['', '', 'Stop'],
  after: ['Bravo!', 'Sixteen bars of Beethoven, and the orchestra followed you all the way.', 'Play it again'],
};
function words() {
  const [h, p, b] = SAY[play.on ? 'during' : play.done ? 'after' : 'before'];
  $('#podium').dataset.state = play.on ? 'during' : play.done ? 'after' : 'before';
  if (h) { $('#podium-h').textContent = h; $('#podium-p').textContent = p; }
  $('#music').textContent = b;
  if (!play.on) name('');
}
function name(n) {
  if (n === naming) return;
  naming = n;
  $('#who').textContent = n;
}

/** Decides how strongly each section plays this moment. */
function conduct(now, dt) {
  const beat = play.on ? beatNow(now) : 0;
  const idle = now - hand.seen > 2600;
  const live = scene === 'podium' || scene === 'open';
  let lead = null;
  if (play.on && idle && !hand.hold) {
    lead = LEADERS.filter(([b]) => b <= Math.max(0, beat)).pop()[1];
    const s = stage.sections.find((x) => x.name === lead) || stage.sections[0];
    const [x, y] = stage.where(s);
    hand.tx = x + Math.sin(beat * Math.PI) * 40; hand.ty = y - 26 - Math.abs(Math.cos(beat * Math.PI)) * 46; // beating time
  }
  const near = live && (hand.inside || play.on) ? stage.point(hand.tx, hand.ty) : null;
  play.bow += dt * 5.2;
  for (const s of stage.sections) {
    let want = 0;
    let env = 1;
    const mine = hand.hold && (hand.hold === 'Everyone' || s.family === hand.hold);
    const focus = hand.hold ? Number(mine) : live && near ? s.near : 0;
    if (play.on) {
      s.note = noteAt(s.name, beat);
      env = beat < 0 ? 0 : s.note.on * (1 - 0.45 * s.note.t);
      want = (0.3 + 0.7 * focus) * env;
      s.stroke = (s.note.k % 2 ? 1 : -1) * Math.cos(Math.PI * s.note.t); // one bow for each note, all together
      if (play.band) play.band.lead(s.name, focus);
    } else {
      s.note = { k: 0, t: (play.bow / Math.PI) % 1, on: 1, pitch: 60 };
      s.stroke = Math.sin(play.bow);
      if (live) want = focus > 0.25 && !idle ? focus : 0;
      else if (s.family === scene) want = calm.matches ? 0.8 : 0.72 + 0.28 * Math.sin(now / 900 + s.mid[0] * 5) ** 2;
    }
    s.away = live || s.family === scene ? 1 : 0.35;
    const speed = want > s.level ? 16 : 5;
    s.level += (want - s.level) * Math.min(1, dt * speed);
    if (s.level < 0.003) s.level = 0;
  }
  if (scene === 'podium' && play.on) name(hand.hold || (near ? plural(near.name) : ''));
  if (play.on && beat > BEATS + 1.6) finish();
  if (play.band && beat + 1 > play.sent) { play.band.schedule(play.sent, play.sent + 1, play.zero); play.sent += 1; }
  return near;
}

/* The page only draws while something is moving. */
function frame(now) {
  if (!running) return;
  const took = now - last;
  const dt = Math.min(0.05, took / 1000 || 0.016);
  last = now;
  // Too slow for a while (under about 38 frames a second)? Draw fewer pixels.
  slow = took > 26 && took < 200 ? slow + 1 : Math.max(0, slow - 0.5);
  if (slow > 24) { slow = 0; stage.ease(); }
  const cam = camera();
  scene = cam.scene;
  document.body.dataset.scene = cam.over ? '' : scene;
  document.body.classList.toggle('lights-up', !cam.over && cam.v.lights > 0.5);
  hall.style.setProperty('--hall-ink', cam.v.lights > 0.5 ? '#000' : '#fff');
  hall.classList.toggle('is-dark', cam.v.lights <= 0.5);
  if (cam.over && !play.on) { running = false; return; }
  if (cam.over && play.on) { stopMusic(); words(); }
  if (play.on && scene !== 'podium') { stopMusic(); words(); }

  if (intro < 1) { introAt ||= now; intro = clamp((now - introAt) / 1500); }
  conduct(now, dt);
  hand.x += (hand.tx - hand.x) * Math.min(1, dt * 18); hand.y += (hand.ty - hand.y) * Math.min(1, dt * 18);
  const show = scene === 'podium' && (play.on || (hand.inside && now - hand.seen < 2600)) ? 1 : 0;
  hand.show += (show - hand.show) * Math.min(1, dt * 7);
  hand.trail.push([hand.x, hand.y]); if (hand.trail.length > 16) hand.trail.shift();
  stage.draw(cam.v, { intro: intro < 1 ? 1 - (1 - intro) ** 3 : 1, still: calm.matches, baton: calm.matches ? null : { tip: [hand.x, hand.y], trail: hand.trail, show: hand.show } });

  const moving = play.on || intro < 1 || hand.show > 0.01 || stage.sections.some((s) => s.level > 0) || now - stir < 400;
  // A family's scene keeps breathing for a few seconds, then rests.
  const resting = !play.on && now - stir > 6000;
  if (moving && !resting) requestAnimationFrame(frame); else running = false;
}
let stir = 0;
function wake() {
  stir = performance.now();
  if (running) return;
  running = true;
  last = stir;
  requestAnimationFrame(frame);
}

/* ----------------------------------------------------------- the visitor */

function move(e) {
  const b = $('#stage').getBoundingClientRect();
  hand.tx = e.clientX - b.left; hand.ty = e.clientY - b.top;
  if (!hand.inside) { hand.x = hand.tx; hand.y = hand.ty; hand.trail = []; }
  hand.inside = true; hand.seen = performance.now();
  if (hand.hold && e.pointerType === 'mouse') hold(null);
  wake();
}
hall.addEventListener('pointermove', move, { passive: true });
hall.addEventListener('pointerdown', move, { passive: true });
hall.addEventListener('pointerleave', () => { hand.inside = false; });

function hold(who) {
  hand.hold = who;
  $$('[data-family]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.family === who)));
  wake();
}
$('#families').addEventListener('click', (e) => {
  const b = e.target.closest('[data-family]');
  if (!b) return;
  hold(hand.hold === b.dataset.family ? null : b.dataset.family);
  if (hand.hold && !play.on) startMusic();
});
$('#music').addEventListener('click', () => { if (play.on) { stopMusic(); play.done = false; words(); wake(); } else startMusic(); });
$('#take').addEventListener('click', (e) => {
  e.preventDefault();
  $('#podium').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
  $('#music').focus({ preventScroll: true });
});
document.addEventListener('visibilitychange', () => { if (document.hidden && play.on) { stopMusic(); words(); } });
window.addEventListener('scroll', wake, { passive: true });
window.addEventListener('resize', () => { stage.resize(); wake(); });
calm.addEventListener('change', wake);

/* ------------------------------------------------------------ the words */

$$('[data-list]').forEach((el) => {
  const names = FAMILIES.find(([f]) => f === el.dataset.list)[1].filter((n) => CONTENT.instruments[n]);
  el.innerHTML = names.map((n) => `<li><b>${CONTENT.instruments[n]}</b> ${esc(n === 'Percussion' ? 'Percussion instruments' : CONTENT.instruments[n] === 1 ? n : plural(n))}</li>`).join('');
});
$$('[data-poster]').forEach((el) => { el.innerHTML = POSTERS[el.dataset.poster](); });

const MYT = (date, time) => new Date(`${date}T${time || '00:00'}:00+08:00`);
const say = (d, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', ...o }).format(d);
const clock = (d) => say(d, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(':00', '');

function calendarFile(c) {
  const z = (d) => d.toISOString().replace(/[-:]|\.\d+/g, '');
  const from = MYT(c.date, c.start);
  const to = c.end ? MYT(c.date, c.end) : new Date(from.getTime() + 2 * 3600e3);
  const clean = (s) => String(s || '').replace(/([\\;,])/g, '\\$1').replace(/\n/g, ' ');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//STSO//Website//EN', 'BEGIN:VEVENT', `UID:${c.date}@stso`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(from)}`, `DTEND:${z(to)}`,
    `SUMMARY:${clean(`${c.title}, Sam Tet Symphony Orchestra`)}`, `LOCATION:${clean(c.venue)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
function nextConcert() {
  const c = CONTENT.nextConcert;
  const el = $('#next-body');
  // Shown until the end of the day of the concert, Malaysia time.
  if (!c || MYT(c.date, '23:59') < new Date()) {
    el.innerHTML = '<p class="big">The date isn’t set yet. When it is, you’ll find it here.</p>';
    return;
  }
  const d = MYT(c.date, c.start);
  el.innerHTML = `<article class="ticket"><div class="ticket-date"><b>${say(d, { day: 'numeric' })}</b><span>${say(d, { month: 'long' })}<br>${say(d, { year: 'numeric' })}</span></div>
    <div class="ticket-main"><h3>${esc(c.title)}</h3><p>${say(d, { weekday: 'long' })}, ${clock(d)}${c.end ? ` to ${clock(MYT(c.date, c.end))}` : ''}</p><p>${esc(c.venue)}</p>${c.tickets ? `<p>${esc(c.tickets)}</p>` : ''}
    <p class="acts"><a class="btn" id="ics" download="stso-concert.ics" href="data:text/calendar;charset=utf-8,${encodeURIComponent(calendarFile(c))}">Add to my calendar</a>${/^https:\/\//.test(c.link || '') ? `<a class="btn line" href="${esc(c.link)}">Get tickets</a>` : ''}</p></div></article>`;
}
nextConcert();

$('#join-how').innerHTML = CONTENT.howToJoin
  ? `<ol>${CONTENT.howToJoin.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : '<p>Ask a member or one of the orchestra’s teachers at SMJK Sam Tet.</p>';
if (CONTENT.practice) $('#join-how').insertAdjacentHTML('beforeend', `<p>Practice: ${esc(CONTENT.practice)}.</p>`);

const links = [['email', 'Email'], ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube']]
  .filter(([k]) => CONTENT[k] && (k === 'email' || /^https:\/\//.test(CONTENT[k])))
  .map(([k, w]) => `<li><a href="${esc(k === 'email' ? `mailto:${CONTENT[k]}` : CONTENT[k])}">${w}</a></li>`);
$('#contact').innerHTML = links.join('');
$('#contact').hidden = !links.length;

if (CONTENT.photos.length) {
  $('#photos').hidden = false;
  $('#photo-list').innerHTML = CONTENT.photos.map((p) => `<li><figure><img src="${esc(p.src)}" alt="${esc(p.alt)}" width="${Number(p.width)}" height="${Number(p.height)}" loading="lazy">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure></li>`).join('');
}

if (new URLSearchParams(location.search).has('draft')) {
  const missing = WANTED.filter(([k]) => !CONTENT[k] || CONTENT[k].length === 0);
  document.body.insertAdjacentHTML('beforeend', `<aside class="draft" aria-label="Still missing"><details open><summary>${missing.length} things still missing</summary><ul>${missing.map(([, w]) => `<li>${w}</li>`).join('')}</ul><p>Add them in website/js/content.js. Visitors don’t see this list.</p></details></aside>`);
}

stage.resize();
words();
document.documentElement.classList.add('ready');
wake();
