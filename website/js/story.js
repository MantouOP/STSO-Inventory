/* The story page. First the seating plan fills up, year by year, as you scroll
   (and as you listen, if you want to). Then every award is a note on a stave. */

import { $, $$, esc, clamp, mix, smooth, calm, say, own, ready } from './site.js';
import { CONTENT } from './content.js';
import { makeStage } from './stage.js';
import { makePlayer } from './player.js';
import { noteAt } from './music.js';
import { AWARDS, TOTAL, chordOf } from './awards.js';

/* ------------------------------------------------------ the stage fills up */

const FULL = { Strings: 1, Woodwind: 1, Brass: 1, Percussion: 1 };
/** How much of each family had joined. The history says who and when, not how many. */
const JOINED = {
  0: {}, 2004: { Strings: 0.3 }, 2005: { Strings: 0.66 }, 2009: { Strings: 1 },
  2010: { Strings: 1, Woodwind: 0.45, Percussion: 0.5 }, 2014: FULL,
};
const grow = $('#grow');
const stage = makeStage($('#stage'), CONTENT.instruments);
const chapters = $$('.chapter');
const amounts = { Strings: 0, Woodwind: 0, Brass: 0, Percussion: 0 };
let running = false;
let last = 0;
let stir = 0;

const music = makePlayer({
  loop: true,
  ready(band) { if (band) hush(band); },
  end() { label(); wake(); },
});
const hush = (band) => stage.sections.forEach((s) => band.mute(s.name, amounts[s.family] < 0.1));

function label() {
  $('#grow-sound').textContent = say(music.on ? 'grow.off' : 'grow.on');
  $('#grow-sound').setAttribute('aria-pressed', String(music.on));
}
$('#grow-sound').addEventListener('click', () => { if (music.on) music.stop(); else music.start(); label(); wake(); });

/** Which chapter is being read, and how far between two of them the page is. */
function where() {
  const middle = window.innerHeight * 0.62;
  let i = 0;
  chapters.forEach((c, k) => { if (c.getBoundingClientRect().top < middle) i = k; });
  const next = chapters[i + 1];
  const t = next ? clamp(1 - (next.getBoundingClientRect().top - middle) / (window.innerHeight * 0.35)) : 0;
  return [JOINED[chapters[i].dataset.year], next ? JOINED[next.dataset.year] : null, smooth(t), i];
}

function camera(seated) {
  const [W, H] = stage.size;
  const tall = W < 760;
  const lean = smooth(clamp(seated));
  const come = smooth(clamp(seated / 0.075)); // before the first players arrive, the empty stage waits further right, beside the title
  return tall
    ? { tilt: mix(74, 52, lean), turn: 0, x: 0, z: 0.45, far: 2.2, zoom: Math.min(W * 0.52, H * 0.62), ax: W / 2, ay: H * 0.5, lights: 1 }
    : { tilt: mix(74, 44, lean), turn: mix(-14, 0, lean), x: 0, z: 0.45, far: 2, zoom: Math.min(W * mix(mix(0.27, 0.225, come), 0.2, lean), H * 0.56), ax: W * mix(0.9, 0.75, come), ay: H * 0.55, lights: 1 };
}

/** Words go out before they reach the bar at the top. (On a phone they pass under the stage instead.) */
const lines = $$('.chapter > *');
function leave() {
  const bar = $('.top').offsetHeight;
  const tops = lines.map((e) => e.getBoundingClientRect().top);
  const wide = window.innerWidth >= 760;
  lines.forEach((e, i) => { e.style.opacity = wide ? clamp((tops[i] - bar * 0.7) / bar) : ''; });
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  const box = grow.getBoundingClientRect();
  const over = box.bottom < window.innerHeight * 0.1; // the stage has scrolled away
  if (over) { running = false; if (music.on) { music.stop(); label(); } return; }
  leave();
  const [a, b, t] = where();
  let moving = false;
  let total = 0;
  for (const f of Object.keys(amounts)) {
    const want = mix(a[f] || 0, b ? b[f] || 0 : a[f] || 0, t);
    const was = amounts[f];
    amounts[f] += (want - was) * (calm.matches ? 1 : Math.min(1, dt * 5));
    if (Math.abs(amounts[f] - want) < 0.002) amounts[f] = want; else moving = true;
    if (music.band && (was < 0.1) !== (amounts[f] < 0.1)) hush(music.band);
    total += amounts[f] / 4;
  }
  const beat = music.on ? music.beat() : 0;
  for (const s of stage.sections) {
    s.show = amounts[s.family];
    s.note = noteAt(s.name, beat);
    s.stroke = music.on ? (s.note.k % 2 ? 1 : -1) * Math.cos(Math.PI * s.note.t) : 0;
    const want = music.on && s.show > 0.1 ? 0.75 * s.note.on * (1 - 0.4 * s.note.t) : 0;
    s.level += (want - s.level) * Math.min(1, dt * 12);
    if (s.level < 0.003) s.level = 0; else moving = true;
  }
  stage.draw(camera(total), { still: calm.matches });
  if (moving || music.on || now - stir < 500) requestAnimationFrame(frame); else running = false;
}
function wake() {
  stir = performance.now();
  if (running) return;
  running = true; last = stir;
  requestAnimationFrame(frame);
}
// The bar at the top is see-through until the stage starts to slide under it.
window.addEventListener('scroll', () => { wake(); document.body.classList.toggle('lights-up', $('.grow-view').getBoundingClientRect().top > -6); }, { passive: true });
window.addEventListener('resize', () => { stage.resize(); wake(); });

/* ------------------------------------------------------ the awards, played */

const KINDS = ['H', 'G', 'S', 'B'];
const golds = (TOTAL.G || 0) + (TOTAL.H || 0);
const all = AWARDS.reduce((n, a) => n + a.notes.length, 0);
const [first, final] = [AWARDS[0].year, AWARDS[AWARDS.length - 1].year];
$('#awards-p').textContent = say('awards.p', { year: first, n: all, g: golds });
$('#score-key').innerHTML = KINDS.filter((k) => TOTAL[k]).map((k) => `<li><svg viewBox="0 0 26 20" width="26" height="20" aria-hidden="true">${head(13, 10, k)}</svg>${esc(say(`medal.${k}`))} <b>${TOTAL[k]}</b></li>`).join('');

/** One note. Honour has a ring as well as a colour, so it never depends on colour alone. */
function head(x, y, kind) {
  return `<ellipse class="n-${kind}" cx="${x}" cy="${y}" rx="8.2" ry="6" transform="rotate(-20 ${x} ${y})"/>${kind === 'H' ? `<ellipse class="n-ring" cx="${x}" cy="${y}" rx="11.4" ry="8.6" transform="rotate(-20 ${x} ${y})"/>` : ''}`;
}
const STEP = 15;
const TALL = Math.max(...AWARDS.map((a) => a.notes.length)) * STEP + 46;
const describe = (a) => a.results.map((r) => `${say(`group.${r.group}`)}: ${KINDS.map((k) => [k, r.medals.split(k).length - 1]).filter(([, n]) => n).map(([k, n]) => (n > 1 ? `${n} × ${say(`medal.${k}`)}` : say(`medal.${k}`))).join(', ')}`).concat(a.extra ? say(`extra.${a.extra}`) : []);

$('#score').style.setProperty('--tall', `${TALL}px`);
$('#score').innerHTML = `<div class="stave">${AWARDS.map((a, k) => {
  const y = (i) => TALL - 16 - i * STEP;
  const newYear = !k || AWARDS[k - 1].year !== a.year;
  return `<button type="button" class="chord" data-k="${k}" aria-label="${esc(`${a.year}, ${a.name}. ${describe(a).join('. ')}`)}"><svg viewBox="0 0 48 ${TALL}" width="48" height="${TALL}" aria-hidden="true"><path class="stem" d="M31.6 ${y(0) - 3}V${y(a.notes.length - 1) - 26}"/>${a.notes.map((n, i) => head(24, y(i), n)).join('')}</svg><span>${newYear ? a.year : ''}</span></button>`;
}).join('')}</div>`;

$('#score-list').innerHTML = [...AWARDS].reverse().map((a) => `<section><h3>${a.year}</h3><div><p><b>${esc(a.name)}</b></p><ul>${describe(a).map((d) => `<li>${esc(d)}</li>`).join('')}</ul></div></section>`).join('');

const EVERY = 2; // beats for each competition
const chords = $$('.chord');
let shown = null;
function show(k, follow = false) {
  if (k === shown) return;
  shown = k;
  chords.forEach((c, i) => c.classList.toggle('is-on', i === k));
  const a = AWARDS[k];
  $('#score-now').innerHTML = a ? `<b>${a.year}</b> ${esc(a.name)}. ${esc(describe(a).join('; '))}.` : esc(say('awards.hint'));
  if (a && follow) { const row = $('#score'); row.scrollTo({ left: chords[k].offsetLeft - row.clientWidth / 2 + 24, behavior: calm.matches ? 'auto' : 'smooth' }); }
}
function ring(band, k, at, spb) {
  const long = k === AWARDS.length - 1 ? 4 : EVERY;
  chordOf(k).forEach(([voice, pitch, loud], i) => band.play(voice, at + i * 0.045, long * spb * 0.95, pitch, loud));
}
const score = makePlayer({ end() { awardsLabel(); show(-1); } });
function awardsLabel() { $('#awards-play').textContent = score.on ? say('stop') : say('awards.play', { a: first, b: final }); }
function follow() {
  if (!score.on) return;
  show(clamp(Math.floor(score.beat() / EVERY), 0, AWARDS.length - 1), true);
  requestAnimationFrame(follow);
}
$('#awards-play').addEventListener('click', () => {
  if (score.on) { score.stop(); show(-1); } else {
    if (music.on) { music.stop(); label(); }
    shown = -2;
    score.start((band, from, to, zero) => { if (from % EVERY === 0 && AWARDS[from / EVERY]) ring(band, from / EVERY, zero + (from * 60) / 112, 60 / 112); }, AWARDS.length * EVERY + 2);
    follow();
  }
  awardsLabel();
});
const single = makePlayer();
$('#score').addEventListener('click', (e) => {
  const c = e.target.closest('.chord');
  if (!c) return;
  if (score.on) { score.stop(); awardsLabel(); }
  const k = Number(c.dataset.k);
  show(k);
  single.start((band, from, to, zero) => { if (from === 0) ring(band, k, zero, 60 / 112); }, EVERY);
});
$('#score').addEventListener('pointerover', (e) => { const c = e.target.closest('.chord'); if (c && !score.on && e.pointerType === 'mouse') show(Number(c.dataset.k)); });
$('#score').addEventListener('focusin', (e) => { const c = e.target.closest('.chord'); if (c && !score.on) show(Number(c.dataset.k)); });

/* ------------------------------------------------------------- the photos */

if (CONTENT.photos.length) {
  $('#photos').hidden = false;
  $('#photo-list').innerHTML = CONTENT.photos.map((p) => `<li><figure><img src="${esc(p.src)}" alt="${esc(own(p.alt))}" width="${Number(p.width)}" height="${Number(p.height)}" loading="lazy">${p.caption ? `<figcaption>${esc(own(p.caption))}</figcaption>` : ''}</figure></li>`).join('');
}

stage.resize();
label();
awardsLabel();
show(-1);
$('#score').scrollLeft = 1e5; // on a phone the newest results show first
ready();
wake();
