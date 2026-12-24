/* The way to the hall: the streets around the school at night, with the school lit
   like a stage. Drawn from OpenStreetMap (js/streets.js), so nothing is loaded from
   a map company. It is drawn once, a little at a time, and again when it changes size.
   Pointing at a car park redraws only that part. North is up and a little to the left. */

import { ROADS, BLOCKS, FIELD, SCHOOL, YARD, BRIDGE } from './streets.js';

const TURN = (20 * Math.PI) / 180;
const TILT = (50 * Math.PI) / 180;
const [COS, SIN, FLAT, UP] = [Math.cos(TURN), Math.sin(TURN), Math.sin(TILT), Math.cos(TILT)];
const FLOOR = 3.4; // metres for one storey
const YARD_ZONE = 3; // the open car park's zone in content.js

/* Main roads, big streets, streets, lanes: how wide in metres, the road, the light along it. */
const STREETS = [[15, '#5c3d0b', '#ffb72b', 2.2], [10, '#3f2b09', '#c07f1c', 1.5], [7, '#2c1f08', '', 0], [3.6, '#1c1406', '', 0]];
/* A building's roof, its two sides and its windows: dark, a car park, the one you point at, the school. */
const PLAIN = ['#1b150a', '#110d06', '#0b0804', 'rgba(255,198,41,0.2)'];
const PARK = ['#4a340c', '#2e2008', '#1f1505', 'rgba(255,198,41,0.5)'];
const CHOSEN = ['#ffc629', '#c07714', '#8a500a', 'rgba(0,0,0,0.45)'];
const HOME = ['#fff0c2', '#f7941d', '#b9640d', 'rgba(255,240,194,0.95)'];

const pairs = (a) => Array.from({ length: a.length / 2 }, (_, i) => [a[i * 2], a[i * 2 + 1]]);
const depth = ([x, y]) => x * SIN + y * COS;
const middle = (p) => [p.reduce((n, q) => n + q[0], 0) / p.length, p.reduce((n, q) => n + q[1], 0) / p.length];

const houses = [
  ...BLOCKS.map(([zone, high, ...p]) => ({ zone, high, p: pairs(p) })),
  ...SCHOOL.map(([high, ...p]) => ({ zone: 'home', high, p: pairs(p) })),
].map((h) => {
  // Every outline runs the same way round, so the sides that face you are easy to tell.
  const turn = h.p.reduce((n, a, i) => { const b = h.p[(i + 1) % h.p.length]; return n + a[0] * b[1] - b[0] * a[1]; }, 0);
  return { ...h, p: turn < 0 ? [...h.p].reverse() : h.p, far: depth(middle(h.p)) };
}).sort((a, b) => a.far - b.far);
const roads = ROADS.map(([kind, ...p]) => ({ kind, line: p, p: pairs(p) }));
/** The smallest box around some points: [left, top, right, bottom]. */
const around = (points) => points.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [1e9, 1e9, -1e9, -1e9]);

/** `pins` are the car parks (content.js). `place(k, x, y, left)` puts a pin's label there, on
    the left of the pin when it is close to the edge; k is -1 for the school. */
export function makeMap(canvas, pins, place) {
  const ctx = canvas.getContext('2d');
  let [W, H, dpr, k, cx, cy] = [0, 0, 1, 1, 0, 0];
  let chosen = 0;
  let boxes = []; // where each house is on the screen
  let ways = []; // and each road
  let job = null; // a drawing that isn't finished
  const at = (x, y, z = 0) => [cx + (x * COS - y * SIN) * k, cy + ((x * SIN + y * COS) * FLAT - z * UP) * k];

  /** Fits the map to its place on the page, and says whether that changed anything. */
  function fit() {
    const b = canvas.getBoundingClientRect();
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    if (!b.width || (b.width === W && b.height === H && sharp === dpr)) return false;
    [W, H, dpr] = [b.width, b.height, sharp];
    [canvas.width, canvas.height] = [Math.round(W * dpr), Math.round(H * dpr)];
    // On a wide screen the words are on the left, so the four car parks fit in the right half.
    const wide = W >= 900;
    k = wide ? Math.min(W / 960, H / 380) : Math.min(W / 575, H / 400);
    [cx, cy] = wide ? [Math.max(W * 0.42 + 330 * k, W * 0.68), H * 0.57] : [W * 0.63, H * 0.58];
    boxes = houses.map((h) => around(h.p.flatMap((q) => [at(...q), at(...q, h.high)])));
    ways = roads.map((r) => { const [a, t, c, d] = around(r.p.map((q) => at(...q))); const w = 8 * k; return [a - w, t - w, c + w, d + w]; });
    pins.forEach((p, i) => { const [x, , top] = stick(p); place(i, x, top, x > W * 0.84); });
    place(-1, ...at(28, 80), false);
    return true;
  }
  /** A pin's place on the ground, and how high its label stands. */
  function stick(p) { const [x, y] = at(...p.at); return [x, y, y - p.high * UP * k - (W < 700 ? 15 : 26)]; }

  const ground = () => ctx.setTransform(dpr * k * COS, dpr * k * SIN * FLAT, -dpr * k * SIN, dpr * k * COS * FLAT, dpr * cx, dpr * cy);
  const screen = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  function trace(a) { ctx.beginPath(); for (let i = 0; i < a.length; i += 2) { if (i) ctx.lineTo(a[i], a[i + 1]); else ctx.moveTo(a[i], a[i + 1]); } }

  function streets(kind, inside) {
    const [wide, road, light, thin] = STREETS[kind];
    const mine = roads.filter((r, i) => r.kind === kind && inside(ways[i]));
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = road; ctx.lineWidth = wide;
    mine.forEach((r) => { trace(r.line); ctx.stroke(); });
    if (!light) return;
    ctx.strokeStyle = light; ctx.lineWidth = thin; ctx.globalAlpha = kind ? 0.6 : 0.85;
    mine.forEach((r) => { trace(r.line); ctx.stroke(); });
    ctx.globalAlpha = 1;
  }
  function grounds() {
    trace(YARD); ctx.closePath(); ctx.fillStyle = chosen === YARD_ZONE ? CHOSEN[0] : PARK[0]; ctx.fill();
    trace(FIELD); ctx.closePath(); ctx.fillStyle = '#7a520f'; ctx.fill();
  }

  function house({ zone, high, p }) {
    const c = zone === 'home' ? HOME : zone && zone === chosen ? CHOSEN : zone ? PARK : PLAIN;
    const sides = p.map((a, i) => [a, p[(i + 1) % p.length]]).filter(([a, b]) => depth([a[1] - b[1], b[0] - a[0]]) < 0)
      .sort((s, t) => depth(middle(s)) - depth(middle(t)));
    for (const [a, b] of sides) {
      const [s, e, f, g] = [at(...a), at(...b), at(...b, high), at(...a, high)];
      ctx.beginPath(); ctx.moveTo(...s); ctx.lineTo(...e); ctx.lineTo(...f); ctx.lineTo(...g); ctx.closePath();
      ctx.fillStyle = Math.abs(e[1] - s[1]) > Math.abs(e[0] - s[0]) * 0.35 ? c[2] : c[1]; ctx.fill();
      if (high < 8) continue;
      ctx.strokeStyle = c[3]; ctx.lineWidth = Math.max(1, k * 0.9); ctx.lineCap = 'butt';
      ctx.setLineDash([k * 2.2, k * 2.6]);
      for (let z = FLOOR * 0.55; z < high - 1; z += FLOOR) { ctx.beginPath(); ctx.moveTo(...at(...a, z)); ctx.lineTo(...at(...b, z)); ctx.stroke(); }
      ctx.setLineDash([]);
    }
    ctx.beginPath();
    p.forEach((q, i) => { if (i) ctx.lineTo(...at(...q, high)); else ctx.moveTo(...at(...q, high)); });
    ctx.closePath(); ctx.fillStyle = c[0]; ctx.fill();
  }

  /** The glow on the streets around the school. */
  function glow() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const [x, y] = at(20, 0);
    ctx.translate(x, y); ctx.scale(1, FLAT);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 230 * k);
    [[0, 0.42], [0.35, 0.2], [0.7, 0.05], [1, 0]].forEach(([s, a]) => g.addColorStop(s, `rgba(255,170,40,${a})`));
    ctx.fillStyle = g; ctx.fillRect(-240 * k, -240 * k, 480 * k, 480 * k);
    ctx.restore();
  }
  /** Five beams from the hall into the night, like the lamps at the top of the page. The
      school's own plan puts the hall at the north end of the block beside the field. */
  function beams() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const [x, y] = at(33, -17, 14);
    const long = Math.min(300 * k, y + 40);
    [-0.62, -0.3, 0.02, 0.34, 0.66].forEach((a, i) => {
      const [dx, dy] = [Math.sin(a), -Math.cos(a)];
      const c = i % 2 ? '255,240,194' : '255,190,50';
      const g = ctx.createLinearGradient(x, y, x + dx * long, y + dy * long);
      [[0, 0.36], [0.22, 0.17], [0.6, 0.05], [1, 0]].forEach(([s, v]) => g.addColorStop(s, `rgba(${c},${v})`));
      ctx.fillStyle = g;
      for (const w of [0.55, 1, 1.5]) {
        const [n, m] = [3 * k * w, 26 * k * w];
        ctx.beginPath(); ctx.moveTo(x + dy * n, y - dx * n); ctx.lineTo(x + dx * long + dy * m, y + dy * long - dx * m);
        ctx.lineTo(x + dx * long - dy * m, y + dy * long + dx * m); ctx.lineTo(x - dy * n, y + dx * n); ctx.fill();
      }
    });
    ctx.restore();
  }
  /** The map melts into the black page on every side. */
  function edges() {
    const side = (x0, y0, x1, y1, deep, half = 0.5) => {
      const g = ctx.createLinearGradient(x0, y0, x0 + (x1 - x0) * deep, y0 + (y1 - y0) * deep);
      g.addColorStop(0, '#000'); g.addColorStop(0.5, `rgba(0,0,0,${half})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    };
    const wide = W >= 900;
    side(0, 0, W, 0, wide ? 0.44 : 0.1, wide ? 0.82 : 0.5); side(W, 0, 0, 0, 0.1); side(0, 0, 0, H, 0.22); side(0, H, 0, 0, 0.2);
  }

  /** Draws the map in small steps, so that a slow phone can keep scrolling. With `part`, a box, it redraws only that. */
  function* paint(part) {
    const inside = (b) => !part || (b[0] < part[2] && b[2] > part[0] && b[1] < part[3] && b[3] > part[1]);
    ctx.save(); screen();
    if (part) { ctx.beginPath(); ctx.rect(part[0], part[1], part[2] - part[0], part[3] - part[1]); ctx.clip(); }
    ctx.clearRect(0, 0, W, H);
    ground();
    for (const kind of [3, 2, 1, 0]) { streets(kind, inside); yield; }
    grounds(); screen();
    glow();
    // The footbridge has to be seen: it is how you cross from Ipoh Parade.
    ctx.beginPath(); pairs(BRIDGE).forEach((p, i) => { if (i) ctx.lineTo(...at(...p, 6)); else ctx.moveTo(...at(...p, 6)); });
    ctx.strokeStyle = '#fff0c2'; ctx.lineWidth = Math.max(2, 2.4 * k); ctx.lineJoin = 'round'; ctx.stroke();
    yield;
    for (let i = 0; i < houses.length; i += 1) { if (inside(boxes[i])) house(houses[i]); if (i % 10 === 9) yield; }
    edges(); yield;
    beams();
    pins.forEach((p) => {
      const [x, y, top] = stick(p);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, top); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill();
    });
    ctx.restore();
  }
  function finish() { while (job && !job.next().done); job = null; }
  /** The box around one car park, in whole pixels, so that no seam shows. */
  function zone(z) {
    const b = around([...(z === YARD_ZONE ? pairs(YARD).map((q) => at(...q)) : []), ...houses.flatMap((h, i) => (h.zone === z ? [boxes[i].slice(0, 2), boxes[i].slice(2)] : []))]);
    return b.map((n, i) => (i < 2 ? Math.floor((n - 3) * dpr) : Math.ceil((n + 3) * dpr)) / dpr);
  }

  return {
    /** Draws the map for the first time, a few milliseconds in every frame, and then calls `done`. */
    start(done) {
      fit(); job = paint();
      const step = () => {
        const t = performance.now();
        while (job && performance.now() - t < 5) if (job.next().done) job = null;
        if (job) requestAnimationFrame(step); else done();
      };
      step();
    },
    resize() { if (fit()) { job = paint(); finish(); } },
    /** Lights up car park number i, or none (-1). */
    pick(i) {
      const [old, now] = [chosen, i < 0 ? 0 : pins[i].zone];
      if (old === now || !W) return;
      finish(); chosen = now;
      [old, now].filter(Boolean).forEach((z) => { job = paint(zone(z)); finish(); });
    },
  };
}
