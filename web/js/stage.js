/* Concert-stage atmosphere: drifting gold dust behind the page, a soft
   spotlight that follows the pointer, a slowly breathing light and a
   curtain that rises once per visit. Purely decorative.

   It is OFF unless the person turns on "Stage effects" in the Display menu
   (saved in this browser). Off, the page keeps its stage colours and
   lighting but nothing moves on its own. That keeps the pages calm and
   quick on old phones, and meets WCAG 2.2.2 (a way to stop anything that
   moves for more than 5 seconds). Effects never run for people whose
   device asks for reduced motion, and the dust pauses while the tab is
   hidden. CSS animations that loop are written under html.stage-on. */

import { readPref, savePref } from './ui.js';

const KEY = 'stso-stage';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const stageOn = () => readPref(KEY, '0') === '1' && !still();

function curtain(play) {
  const el = document.getElementById('curtain');
  if (!el) return;
  let seen = false;
  try { seen = sessionStorage.getItem('stso-curtain') === '1'; sessionStorage.setItem('stso-curtain', '1'); } catch { /* storage blocked */ }
  if (!play || seen) { el.remove(); return; }
  el.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('up')));
  el.addEventListener('animationend', () => el.remove(), { once: true });
  setTimeout(() => el.remove(), 2600);
}

/** Gold dust on a canvas. Returns a function that stops it and clears the canvas. */
function dust() {
  const canvas = document.getElementById('dust');
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  let dpr = 1;
  let motes = [];
  let raf = 0;

  const make = (anywhere) => ({
    x: Math.random() * w,
    y: anywhere ? Math.random() * h : h + 10,
    r: 0.6 + Math.random() * 2.2,
    vy: 0.12 + Math.random() * 0.35,
    vx: (Math.random() - 0.5) * 0.15,
    a: 0.15 + Math.random() * 0.55,
    tw: Math.random() * Math.PI * 2,
  });

  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(70, (w * h) / 18000));
    motes = Array.from({ length: n }, () => make(true));
  }

  function frame() {
    ctx.clearRect(0, 0, w, h);
    const light = document.documentElement.dataset.stsoTheme === 'light';
    for (const m of motes) {
      m.y -= m.vy;
      m.x += m.vx + Math.sin((m.y + m.tw * 50) / 90) * 0.12;
      m.tw += 0.02;
      if (m.y < -10) Object.assign(m, make(false));
      const a = m.a * (0.6 + 0.4 * Math.sin(m.tw)) * (light ? 0.55 : 1);
      const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 4);
      g.addColorStop(0, light ? `rgba(196,140,10,${a})` : `rgba(255,214,110,${a})`);
      g.addColorStop(1, 'rgba(255,200,80,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    raf = requestAnimationFrame(frame);
  }

  const onVisible = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) raf = requestAnimationFrame(frame);
  };

  size();
  window.addEventListener('resize', size);
  document.addEventListener('visibilitychange', onVisible);
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', size);
    document.removeEventListener('visibilitychange', onVisible);
    ctx.clearRect(0, 0, w, h);
  };
}

/** A soft light that follows a mouse. Returns a function that stops it. */
function spotlight() {
  if (!matchMedia('(pointer: fine)').matches) return () => {};
  const root = document.documentElement;
  let pending = false;
  const move = (e) => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      root.style.setProperty('--spot-x', `${(e.clientX / window.innerWidth) * 100}%`);
      root.style.setProperty('--spot-y', `${(e.clientY / window.innerHeight) * 100}%`);
      pending = false;
    });
  };
  window.addEventListener('pointermove', move, { passive: true });
  return () => {
    window.removeEventListener('pointermove', move);
    root.style.removeProperty('--spot-x');
    root.style.removeProperty('--spot-y');
  };
}

let stops = [];

function run(on) {
  stops.forEach((stop) => stop());
  stops = on ? [dust(), spotlight()] : [];
  document.documentElement.classList.toggle('stage-on', on);
}

/** Turns the effects on or off, and remembers the choice in this browser. */
export function setStage(on) {
  savePref(KEY, on ? '1' : '0');
  run(on && !still());
}

export function startStage() {
  const on = stageOn();
  curtain(on);
  run(on);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => run(stageOn()));
}
