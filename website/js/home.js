/* The home page: a hall you scroll into. You conduct the drawn orchestra, then
   its lights fly off the stage and become a photo of the real one. Below that:
   news, the next concert, past concerts and joining. Words and dates that change
   live in content.js. */

import { $, $$, esc, clamp, mix, smooth, calm, say, own, when, clock, safe, planned, atSchool, MYT, ready } from './site.js';
import { CONTENT } from './content.js';
import { makeStage } from './stage.js';
import { makeBand, noteAt, BPM, BEATS } from './music.js';
import { makeDots } from './dots.js';
import { makePlayer } from './player.js';
import { AWARDS, chordOf } from './awards.js';
import { SHOWS, art } from './shows.js';

/* ------------------------------------------------------------- the stage */

const hall = $('#hall');
const stage = makeStage($('#stage'), CONTENT.instruments);
const scenes = $$('.scene', hall);

/** The part of the screen that can always be seen. On phones the stage is taller, for when the address bar shrinks. */
const room = () => [stage.size[0], scenes[0].offsetHeight];

/** Where the camera stands for each scene, for this size of screen. */
function views() {
  const [W, H] = room();
  const tall = W < 760;
  const flat = !tall && H < 500; // a phone on its side: the stage goes beside the words
  const open = flat ? { zoom: Math.min(W * 0.25, H * 0.58), ay: H * 0.76, ax: W * 0.72 } : tall ? { zoom: Math.min(W * 0.66, H * 0.42), ay: H * 0.475 } : { zoom: Math.min(W * 0.43, H * 0.53), ay: H * 0.62 };
  const podium = { tilt: tall ? 46 : flat ? 27 : 35, turn: 0, x: 0, z: 0.42, far: 1.25, zoom: tall ? Math.max(W * 0.5, H * 0.25) : Math.min(W * 0.4, H * (flat ? 0.6 : 0.72)), ax: W / 2, ay: tall ? H * (H < 720 ? 0.56 : 0.47) : H * (flat ? 0.7 : 0.6), lights: 0 };
  return {
    open: { tilt: 90, turn: 0, x: 0, z: 0, far: 6, ax: W / 2, lights: 1, ...open },
    podium,
    real: podium,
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
  return { v, scene: scenes[t > 0.5 ? i : Math.max(0, i - 1)].dataset.scene, over: y > hall.offsetHeight - H * 0.02, leaving: y > hall.offsetHeight - H + 4 };
}

/* ----------------------------------------------------------- conducting */

const play = { on: false, t0: 0, band: null, ctx: null, sent: 0, zero: 0, done: false, bow: 0 };
const hand = { x: 0, y: 0, tx: 0, ty: 0, seen: 0, inside: false, show: 0, trail: [], hold: null };
let intro = calm.matches ? 1 : 0;
let introAt = 0;
let scene = 'open';
let naming = '';
let running = false;
let busy = false; // is any player still changing?
let last = 0;
let slow = 0; // slow frames, more or less in a row
let pace = 16; // how long a frame takes, in milliseconds
const paces = []; // the same, just before each time the stage was made less sharp
let sharp = 1; // how sharply to draw the stage while something moves on it

const beatNow = (now) => (play.ctx ? ((play.ctx.currentTime - play.zero) * BPM) / 60 : ((now - play.t0) / 60000) * BPM);

/** Who leads when nobody is conducting, so the piece still has a shape. */
const LEADERS = [[0, 'Violin'], [16, 'Flute'], [32, 'Clarinet'], [40, 'Double French Horn'], [48, 'Trumpet'], [56, 'Violin']];

function startMusic() {
  stopMusic();
  play.done = false;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    play.ctx = new AC();
    play.ctx.resume().catch(() => {}); // stopped before it could start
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

function words() {
  const state = play.on ? 'during' : play.done ? 'after' : 'before';
  $('#podium').dataset.state = state;
  if (!play.on) { $('#podium-h').textContent = say(`podium.${state}.h`); $('#podium-p').textContent = say(`podium.${state}.p`); }
  $('#music').textContent = play.on ? say('stop') : say(`podium.${state}.go`);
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
  busy = false;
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
      else want = 0.85; // every lamp is lit when the lights leave the stage
    }
    s.away = 1;
    const speed = want > s.level ? 16 : 5;
    s.level += (want - s.level) * Math.min(1, dt * speed);
    if (Math.abs(want - s.level) < 0.003) s.level = want; else busy = true;
    if (live && s.level) busy = true; // its bows are moving
  }
  if (scene === 'podium' && play.on) name(hand.hold ? say(hand.hold) : near ? say(near.name) : '');
  if (play.on && beat > BEATS + 1.6) finish();
  if (play.band && beat + 1 > play.sent) { play.band.schedule(play.sent, play.sent + 1, play.zero); play.sent += 1; }
  return near;
}

/* ------------------------------------------- the lights become the photo */

const photo = { img: $('#real'), dots: null, ready: null, asked: false, t: 0 };
const PHOTO_COLS = 250;

/** Where the photo sits: filling a wide screen, a wide band across a tall one. */
function photoBox() {
  const [W, H] = room();
  const shape = photo.img.width / photo.img.height || 1.7;
  const w = W < 760 ? Math.max(W * 1.75, H * 0.62) : Math.max(W, H * shape * 0.92);
  const h = w / shape;
  return [(W - w) / 2, W < 760 ? H * 0.4 - h / 2 : H * (H < 500 ? 0.77 : 0.84) - h, w, h]; // the players end where the words begin
}
/** Turning the photo into points of light takes a moment, so it happens while the visitor is still at the top. */
async function prepare() {
  if (photo.asked || calm.matches) return;
  photo.asked = true;
  const pause = () => new Promise((go) => { if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 600 }); else setTimeout(go, 40); });
  try {
    await photo.img.decode();
    await pause();
    const dots = await makeDots($('#dots'), photo.img, window.innerWidth < 760 ? 200 : PHOTO_COLS, pause);
    if (!dots) return;
    dots.resize();
    dots.draw(1e-6, photoBox()); // the first drawing is the slowest: this one can't be seen
    photo.ready = dots;
    wake();
  } catch { photo.ready = null; } // the page then simply shows the photo
}
function reveal(cam) {
  const box = $('.scene.real');
  const H = window.innerHeight;
  const y = window.scrollY - hall.offsetTop - box.offsetTop + H; // 0 when the scene starts to come in
  const t = clamp((y - H * 0.25) / Math.max(1, box.offsetHeight - H * 0.55));
  photo.t = t;
  // Each scene's words go out as it leaves, so they never slide under the bar at the top.
  $('.open').style.opacity = 1 - clamp((window.scrollY / H - (H < 500 ? 0.04 : 0.15)) / (H < 500 ? 0.22 : 0.3));
  $('.podium-words').style.opacity = y > 0 ? 1 - clamp((y / H) / 0.08) : '';
  $('#who').style.opacity = $('.podium-words').style.opacity;
  $('.podium-acts').style.opacity = 1 - clamp((y / H - 0.15) / 0.35);
  hall.classList.toggle('is-real', t > 0.86);
  const b = photoBox();
  Object.assign(photo.img.style, { left: `${b[0]}px`, top: `${b[1]}px`, width: `${b[2]}px`, height: `${b[3]}px` });
  if (t < 0.02) photo.dots = photo.ready; // never halfway through the flight
  const fly = clamp(t / 0.86);
  photo.img.style.opacity = photo.dots ? clamp((fly - 0.93) / 0.07) : clamp((t - 0.25) / 0.3);
  $('#stage').style.opacity = 1 - clamp(t / 0.3);
  if (!photo.dots) return;
  if (t < 0.02) photo.set = false;
  else if (!photo.set) { photo.set = true; stage.draw(cam.v, {}); photo.dots.leave(stage.heads()); }
  photo.dots.draw(photo.img.style.opacity >= 1 ? 0 : fly, b);
}

/** Fewer pixels, up to three times. If the first two don't make it faster, the browser itself
    is holding back (an iPhone that saves its battery draws 30 frames a second), so the stage
    goes back to sharp and stays there. */
function ease() {
  if (paces.length > 2) return;
  paces.push(pace);
  sharp = paces.length === 3 && pace > paces[0] * 0.85 ? 1 : 0.8 ** paces.length;
}

/* The page only draws while something is moving, and the last picture is always sharp. */
function frame(now) {
  if (!running) return;
  const took = now - last;
  const dt = Math.min(0.05, took / 1000 || 0.016);
  last = now;
  // Too slow for a while (under about 38 frames a second)? Draw fewer pixels. The opening is too short to gain from it.
  if (took < 200) pace += (took - pace) * 0.1;
  slow = intro >= 1 && took > 26 && took < 200 ? slow + 1 : Math.max(0, slow - 0.5);
  if (slow > 24) { slow = 0; ease(); }
  const cam = camera();
  scene = cam.scene;
  document.body.dataset.scene = cam.leaving ? '' : scene; // without a scene, the bar at the top is black
  document.body.classList.toggle('lights-up', !cam.over && cam.v.lights > 0.5);
  hall.style.setProperty('--hall-ink', cam.v.lights > 0.5 ? '#000' : '#fff');
  hall.classList.toggle('is-dark', cam.v.lights <= 0.5);
  if (cam.over && !play.on) { running = false; return; }
  if (cam.over && play.on) { stopMusic(); words(); }
  if (play.on && scene !== 'podium') { stopMusic(); words(); }

  if (intro < 1) { introAt ||= now; intro = clamp((now - introAt) / 1500); }
  if (intro >= 1) prepare();
  conduct(now, dt);
  hand.x += (hand.tx - hand.x) * Math.min(1, dt * 18); hand.y += (hand.ty - hand.y) * Math.min(1, dt * 18);
  const show = scene === 'podium' && (play.on || (hand.inside && now - hand.seen < 2600)) ? 1 : 0;
  hand.show += (show - hand.show) * Math.min(1, dt * 7);
  hand.trail.push([hand.x, hand.y]); if (hand.trail.length > 16) hand.trail.shift();
  reveal(cam);
  const moving = play.on || intro < 1 || hand.show > 0.01 || busy || now - stir < 400;
  const resting = !play.on && now - stir > 6000;
  running = moving && !resting;
  stage.sharpness(running ? sharp : 1);
  if (photo.t < 0.35) stage.draw(cam.v, { intro: intro < 1 ? 1 - (1 - intro) ** 3 : 1, still: calm.matches, baton: calm.matches ? null : { tip: [hand.x, hand.y], trail: hand.trail, show: hand.show } });
  if (running) requestAnimationFrame(frame);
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
window.addEventListener('resize', () => { stage.resize(); if (photo.ready && photo.ready.resize()) photo.set = false; wake(); });
photo.img.addEventListener('load', wake);
calm.addEventListener('change', wake);

/* ------------------------------------------------------------ the words */

function calendarFile(c) {
  const z = (d) => d.toISOString().replace(/[-:]|\.\d+/g, '');
  const from = MYT(c.date, c.start);
  const to = c.end ? MYT(c.date, c.end) : new Date(from.getTime() + 2 * 3600e3);
  const clean = (s) => String(s || '').replace(/([\\;,])/g, '\\$1').replace(/\n/g, ' ');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//STSO//Website//EN', 'BEGIN:VEVENT', `UID:${c.date}@stso`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(from)}`, `DTEND:${z(to)}`,
    `SUMMARY:${clean(`${own(c.title)}, Sam Tet Symphony Orchestra`)}`, `LOCATION:${clean(own(c.venue))}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
function nextConcert() {
  const c = planned(CONTENT.nextConcert);
  const el = $('#next-body');
  const visit = atSchool(c) ? `<a href="concerts.html#visit">${esc(say('next.visit'))}</a>` : '';
  if (!c) {
    el.innerHTML = `<p class="big">${esc(say('next.none'))}</p><p class="acts">${safe(CONTENT.instagram) ? `<a class="btn" href="${esc(CONTENT.instagram)}">${esc(say('next.follow'))}</a>` : ''}${visit}</p>`;
    return;
  }
  const d = MYT(c.date, c.start);
  const hours = c.end ? say('next.to', { a: clock(d), b: clock(MYT(c.date, c.end)) }) : clock(d);
  el.innerHTML = `<article class="ticket"><div class="ticket-date"><b>${esc(when(d, { day: 'numeric' }).replace(/\D/g, ''))}</b><span>${esc(when(d, { month: 'long' }))}<br>${esc(when(d, { year: 'numeric' }))}</span></div>
    <div class="ticket-main"><h3>${esc(own(c.title))}</h3><p>${esc(when(d, { weekday: 'long' }))}, ${esc(hours)}</p><p>${esc(own(c.venue))}</p>${c.tickets ? `<p>${esc(own(c.tickets))}</p>` : ''}
    <p class="acts"><a class="btn" id="ics" download="stso-concert.ics" href="data:text/calendar;charset=utf-8,${encodeURIComponent(calendarFile(c))}">${esc(say('next.ics'))}</a>${safe(c.link) ? `<a class="btn line" href="${esc(c.link)}">${esc(say('next.tickets'))}</a>` : ''}</p></div></article><p class="acts">${visit}</p>`;
}
nextConcert();

/** Tells search engines who this is and when the next concert is, so that its date and place can show in their results. */
function forSearch() {
  const c = planned(CONTENT.nextConcert);
  const file = (path) => new URL(path, window.location.href).href;
  const school = { '@type': 'PostalAddress', streetAddress: '5, Jalan Gereja', postalCode: '30300', addressLocality: 'Ipoh', addressRegion: 'Perak', addressCountry: 'MY' };
  const us = {
    '@type': 'MusicGroup', name: 'Sam Tet Symphony Orchestra', alternateName: ['STSO', '三德交响乐团', 'Orkestra Simfoni Sam Tet'], url: file('./'), logo: file('assets/stso-mark.png'), foundingDate: String(CONTENT.founded),
    location: { '@type': 'Place', name: 'SMJK Sam Tet', address: school }, sameAs: [CONTENT.instagram, CONTENT.facebook, CONTENT.youtube].filter(safe),
  };
  const concert = c && {
    '@type': 'MusicEvent', name: own(c.title), startDate: `${c.date}T${c.start}:00+08:00`, ...(c.end && { endDate: `${c.date}T${c.end}:00+08:00` }),
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: own(c.venue), address: atSchool(c) ? school : own(c.venue) }, image: file('assets/share.png'), performer: us, organizer: us,
  };
  const tag = document.createElement('script');
  tag.type = 'application/ld+json';
  tag.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': concert ? [us, concert] : [us] });
  document.head.append(tag);
}
forSearch();

/** The newest results of a year as three notes and more on a stave, lowest first. Press it to hear them. */
const awardOf = (year) => AWARDS.reduce((found, a, k) => (a.year === year ? k : found), -1);
function chord(k) {
  const { notes } = AWARDS[k];
  const y = (i) => 218 - i * 40;
  const lines = [0, 1, 2, 3, 4].map((i) => `<line x1="0" x2="100%" y1="${238 - i * 40}" y2="${238 - i * 40}"/>`).join('');
  const heads = notes.map((n, i) => `<g transform="translate(0 ${y(i)}) rotate(-20)"><ellipse rx="25" ry="18"/>${n === 'H' ? '<ellipse class="ring" rx="35" ry="27"/>' : ''}</g>`).join('');
  return `<button type="button" class="item-chord" data-award="${k}"><svg width="100%" height="280" aria-hidden="true">${lines}<svg x="19%" y="0" overflow="visible"><g class="notes"><path d="M23 ${y(0) - 8}V${y(notes.length - 1) - 96}"/>${heads}</g></svg></svg><span class="btn">${esc(say('news.chord'))}</span></button>`;
}
const player = makePlayer();
$('#news-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-award]');
  if (!b) return;
  const k = Number(b.dataset.award);
  player.start((band, from, to, zero) => { if (from === 0) chordOf(k).forEach(([voice, pitch, loud], i) => band.play(voice, zero + i * 0.09, 2.6, pitch, loud * 1.3)); }, 4);
  b.classList.remove('is-on'); void b.offsetWidth; b.classList.add('is-on'); // starts the notes' jump again
});

const day = (n) => `<time datetime="${esc(n.date)}">${esc(when(MYT(n.date), { day: 'numeric', month: 'long', year: 'numeric' }))}</time>`;
const photoOf = ({ photo: p }) => (p ? `<img src="${esc(p.src)}" alt="${esc(own(p.alt))}" width="${Number(p.width)}" height="${Number(p.height)}" loading="lazy">` : '');
const post = (n) => (safe(n.link) ? `<p><a href="${esc(n.link)}">${esc(say('news.link'))}</a></p>` : '');
const news = CONTENT.news.filter((n) => n.award || n.photo).slice(0, 2);
$('#news-list').innerHTML = news.map((n) => {
  const p = n.photo;
  const k = p || !n.award ? -1 : awardOf(n.award);
  return `<article class="item${p ? ' has-photo' : ''}">${k >= 0 ? chord(k) : ''}${photoOf(n)}
    <div class="item-words"><p class="item-date">${day(n)}</p><h3>${esc(own(n.title))}</h3><p>${esc(own(n.text))}</p>${post(n)}</div></article>`;
}).join('');
// The rest: those without a photo share the first column, then one column for each photo.
const rest = CONTENT.news.filter((n) => !news.includes(n));
const small = (n) => `<article>${photoOf(n)}<p class="item-date">${day(n)}</p><h3>${esc(own(n.title))}</h3><p>${esc(own(n.text))}</p>${post(n)}</article>`;
const told = rest.filter((n) => !n.photo).slice(0, 3);
$('#news-more').innerHTML = (told.length ? `<div>${told.map(small).join('')}</div>` : '') + rest.filter((n) => n.photo).slice(0, 2).map(small).join('');
$('#news-more').hidden = !rest.length;
$('#news').hidden = !CONTENT.news.length;

$('#wall-list').innerHTML = SHOWS.slice(0, 6).map((s) => `<li style="--bg:${s.bg}"><a href="concerts.html#${s.id}">${art(s, true)}<span class="wall-name"><b>${esc(s.name)}</b> ${s.year}</span></a></li>`).join('');

stage.resize();
words();
ready();
wake();
