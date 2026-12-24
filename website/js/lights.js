/* The lights over the concerts page: eight lamps on a bar. They swing to wherever
   you point, and change to the colours of the concert you point at. */

import { clamp, mix, calm } from './site.js';

const LAMPS = 8;
const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function makeLights(canvas, bar) {
  const ctx = canvas.getContext('2d');
  const lamps = Array.from({ length: LAMPS }, (_, i) => ({ i, x: 0, y: 0, tx: 0, ty: 0, c: [0, 0, 0], quick: 5 + ((i * 5) % LAMPS) * 0.45 }));
  let W = 0;
  let H = 0;
  let dpr = 1;
  let spot = [0, 0];
  let colours = [[0, 0, 0], [0, 0, 0]];
  let running = false;
  let last = 0;

  function resize() {
    const b = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = b.width; H = b.height;
    const [w, h] = [Math.round(W * dpr), Math.round(H * dpr)];
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    lamps.forEach((l) => { l.x = W * ((l.i + 0.5) / LAMPS); l.y = bar(); });
  }

  /* One beam: three layers, so its edge is soft. It fades along the way and dies just
     after the spot. All eight together stay dark enough to read white words on. */
  function beam(l) {
    const dx = l.tx - l.x; const dy = l.ty - l.y;
    const far = Math.hypot(dx, dy) || 1;
    const [ux, uy] = [dx / far, dy / far];
    const long = far * 1.12;
    const g = ctx.createLinearGradient(l.x, l.y, l.x + ux * long, l.y + uy * long);
    const c = l.c.map(Math.round).join();
    [[0, 0.34], [0.3, 0.12], [0.62, 0.036], [0.89, 0.013], [1, 0]].forEach(([at, a]) => g.addColorStop(at, `rgba(${c},${a})`));
    ctx.fillStyle = g;
    for (const wide of [0.6, 1, 1.35]) {
      const a = 6 * wide; const b = Math.max(46, W * 0.055) * wide;
      ctx.beginPath();
      ctx.moveTo(l.x - uy * a, l.y + ux * a); ctx.lineTo(l.x + ux * long - uy * b, l.y + uy * long + ux * b);
      ctx.lineTo(l.x + ux * long + uy * b, l.y + uy * long - ux * b); ctx.lineTo(l.x + uy * a, l.y - ux * a);
      ctx.fill();
    }
  }
  function lamp(l) {
    const a = Math.atan2(l.ty - l.y, l.tx - l.x);
    ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(a);
    ctx.fillStyle = '#4a4740'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-20, -9, 24, 18, 5); else ctx.rect(-20, -9, 24, 18); ctx.fill(); // iPhones before iOS 16 have no roundRect
    ctx.fillStyle = `rgb(${l.c.map((x) => Math.round(mix(x, 255, 0.45))).join()})`; ctx.beginPath(); ctx.ellipse(4, 0, 4, 9, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    lamps.forEach(beam);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#4a4740'; ctx.fillRect(0, bar() - 14, W, 3);
    lamps.forEach(lamp);
  }
  function step(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    let moving = false;
    for (const l of lamps) {
      const k = calm.matches ? 1 : 1 - Math.exp(-dt * l.quick);
      const c = colours[l.i % 2];
      l.tx += (spot[0] - l.tx) * k; l.ty += (spot[1] - l.ty) * k;
      l.c = l.c.map((x, i) => mix(x, c[i], calm.matches ? 1 : 1 - Math.exp(-dt * 9)));
      if (Math.abs(spot[0] - l.tx) + Math.abs(spot[1] - l.ty) > 0.4 || l.c.some((x, i) => Math.abs(x - c[i]) > 0.6)) moving = true;
    }
    draw();
    if (moving) requestAnimationFrame(step); else running = false;
  }
  return {
    resize() { resize(); this.wake(); },
    /** Points every lamp at a place on the canvas. */
    aim(x, y) { spot = [x, y]; this.wake(); },
    /** Two colours: every other lamp takes the second. */
    paint(pair) { colours = pair.map(parts); this.wake(); },
    wake() { if (running || !W) return; running = true; last = performance.now(); requestAnimationFrame(step); },
  };
}
