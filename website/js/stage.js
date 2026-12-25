/* The stage, drawn in perspective on a canvas: one player for each instrument.
   It knows two things: where the camera is (a "view"), and how strongly each
   section is playing. The page's own script decides both.

   lights = 1: house lights up, a gold floor with black players.
   lights = 0: house lights down, a dark floor with glowing players. */

import { seatPlan, STAGE } from './plan.js';

const R = STAGE.outer;
const RISE = [0, 0.055, 0.12, 0.2]; // height of each family's platform
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const mixC = (a, b, t) => `rgb(${a.map((x, i) => Math.round(mix(x, b[i], t))).join()})`;

const LIT = { back: [255, 176, 31], glow: [255, 220, 82], floor: [255, 198, 41], floorFar: [250, 160, 30], wall: [224, 138, 16], line: [120, 72, 0], man: [0, 0, 0] };
/* Halfway: the lights pass through deep orange, so the hall never looks muddy. */
const DUSK = { back: [150, 58, 4], glow: [222, 112, 12], floor: [196, 92, 8], floorFar: [160, 66, 6], wall: [108, 42, 2], line: [60, 24, 0] };
const DIM = { back: [0, 0, 0], glow: [26, 18, 2], floor: [48, 34, 5], floorFar: [24, 16, 2], wall: [14, 10, 1], line: [255, 198, 41], man: [255, 206, 70] };

const GESTURE = {
  Violin: 'violin', Viola: 'violin', Cello: 'cello', 'Double Bass': 'cello', Piccolo: 'flute', Flute: 'flute',
  Trumpet: 'bell', Trombone: 'slide', 'Bass Trombone': 'slide', 'Double French Horn': 'horn', 'French Horn': 'horn', Euphonium: 'up', Tuba: 'up', Percussion: 'drum',
};

export function makeStage(canvas, counts) {
  const ctx = canvas.getContext('2d');
  const plan = seatPlan(Object.entries(counts).map(([name, total]) => ({ name, total, free: total })));
  const families = plan.risers.map((r) => r.family);
  const tiers = plan.risers.map((r, k) => ({ y: RISE[k] ?? 0.2, r0: (k ? r.r0 - plan.size * 0.2 : r.r0 - plan.size * 0.35) / R, r1: ((plan.risers[k + 1] ? plan.risers[k + 1].r0 - plan.size * 0.2 : r.r1 + plan.size * 0.25)) / R }));
  const sections = plan.wedges.map((w) => ({
    name: w.section.name, family: w.family, tier: families.indexOf(w.family), n: w.seats.length, w,
    level: 0, stroke: 0, note: { k: -1, t: 0, on: 0, pitch: 60 },
    show: 1, // how much of the section has joined the orchestra (the story page fills the stage with it)
    least: 0, // how many are there from the start, whatever show says
    mid: [-Math.cos((w.from + w.to) / 2) * (w.r0 + w.r1) / 2 / R, 0, Math.sin((w.from + w.to) / 2) * (w.r0 + w.r1) / 2 / R],
  }));
  sections.forEach((s) => { s.mid[1] = tiers[s.tier].y; });
  const players = sections.flatMap((s) => s.w.seats.map((p, i) => {
    const x = (p.x - STAGE.cx) / R;
    const z = (STAGE.cy - p.y) / R;
    const r = Math.hypot(x, z);
    return { s, x, z, y: tiers[s.tier].y, r, fx: -x / r, fz: -z / r, i, late: ((i * 7919) % 13) / 13, how: GESTURE[s.name] || 'reed' };
  })).sort((a, b) => b.z - a.z);
  let facing = 0; // the direction the players are sorted for: far away first
  const unit = plan.size / R; // the space one player has

  let W = 0;
  let H = 0;
  let dpr = 1;
  let view = null;
  let q = null; // the camera, worked out once a frame
  let sharp = 1; // lowered on slow devices, so the bows still move smoothly

  const glow = document.createElement('canvas');
  glow.width = 128; glow.height = 128;
  {
    const g = glow.getContext('2d'); const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rg.addColorStop(0, 'rgba(255,166,52,.9)'); rg.addColorStop(0.18, 'rgba(255,138,18,.42)'); rg.addColorStop(0.5, 'rgba(255,112,6,.1)'); rg.addColorStop(1, 'rgba(255,100,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  }

  function resize() {
    const b = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1) * sharp;
    W = b.width; H = b.height;
    const [w, h] = [Math.round(W * dpr), Math.round(H * dpr)];
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } // phones ask each time the address bar moves
  }

  /* view = { tilt, turn, x, z, zoom, far, ax, ay, lights }
     tilt: 90 looks straight down, 0 looks along the floor. (x, z): the point on the
     floor that sits at (ax, ay) on the screen. zoom: pixels for one stage radius
     there. far: smaller = stronger perspective. */
  function aim(v) {
    const e = (v.tilt * Math.PI) / 180;
    const a = ((v.turn || 0) * Math.PI) / 180;
    q = { se: Math.sin(e), ce: Math.cos(e), sa: Math.sin(a), ca: Math.cos(a), ...v };
  }
  function at(x, y, z) {
    const dx = x - q.x; const dz = z - q.z;
    const rx = dx * q.ca - dz * q.sa; const rz = dx * q.sa + dz * q.ca;
    const depth = rz * q.ce - y * q.se;
    const k = q.far / Math.max(0.08, q.far + depth);
    return [q.ax + q.zoom * k * rx, q.ay - q.zoom * k * (y * q.ce + rz * q.se), k];
  }
  const STEPS = 60;
  function arc(r, y, from = 0, to = Math.PI, back = false) {
    const n = Math.max(2, Math.ceil((STEPS * Math.abs(to - from)) / Math.PI));
    for (let i = 0; i <= n; i += 1) { const t = back ? mix(to, from, i / n) : mix(from, to, i / n); const p = at(-r * Math.cos(t), y, r * Math.sin(t)); ctx.lineTo(p[0], p[1]); }
  }
  function shape(draw, fill) { ctx.beginPath(); draw(); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }

  function floor(L) {
    const c = (k) => (L > 0.5 ? mixC(DUSK[k], LIT[k], L * 2 - 1) : mixC(DIM[k], DUSK[k], L * 2));
    const [px, py] = at(0, 0, 0);
    const bg = ctx.createRadialGradient(px, py, 0, px, py, Math.max(W, H) * 1.05);
    bg.addColorStop(0, c('glow')); bg.addColorStop(1, c('back'));
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    tiers.forEach((t, k) => {
      if (k) shape(() => { arc(t.r0, tiers[k - 1].y); arc(t.r0, t.y, 0, Math.PI, true); }, c('wall'));
      if (t.y) for (const s of [-1, 1]) shape(() => { [[t.r0, 0], [t.r1, 0], [t.r1, t.y], [t.r0, t.y]].forEach(([x, y]) => { const p = at(s * x, y, 0); ctx.lineTo(p[0], p[1]); }); }, c('wall'));
      const f = ctx.createRadialGradient(px, py, 0, px, py, q.zoom * 1.25);
      f.addColorStop(0.2, c('floor')); f.addColorStop(1, c('floorFar'));
      shape(() => { arc(t.r0, t.y); arc(t.r1, t.y, 0, Math.PI, true); }, f);
      ctx.beginPath(); arc(t.r0, t.y); ctx.lineWidth = 1.2; ctx.strokeStyle = c('line'); ctx.globalAlpha = mix(0.4, 0.22, L); ctx.stroke(); ctx.globalAlpha = 1;
    });
  }

  function pool(s, L) { // light falling on a section that is playing
    if (s.level < 0.02 || s.show < 0.02) return;
    const y = tiers[s.tier].y;
    ctx.globalAlpha = clamp(s.level) * mix(0.2, 0.5, L) * clamp(s.show);
    shape(() => { arc(s.w.r0 / R, y, s.w.from, s.w.to); arc(s.w.r1 / R, y, s.w.from, s.w.to, true); }, L > 0.5 ? '#fff2b8' : '#ff9e14');
    ctx.globalAlpha = 1;
  }

  function line(a, b, w) { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }

  function player(p, L, appear, still) {
    const { s } = p;
    const lv = clamp(s.level);
    const u = unit * appear;
    if (u < 0.002) return;
    const head = at(p.x, p.y + u * 1.05, p.z);
    if (head[0] < -60 || head[0] > W + 60 || head[1] < -60 || head[1] > H + 60) return;
    const px = q.zoom * head[2]; // pixels for one stage radius at this depth
    // Black while the floor is gold; lamps come on once it is dark. Resting players are a deep amber.
    const lamp = clamp(1 - L * 2);
    const rest = s.away < 1 ? [74, 53, 10] : [138, 99, 20];
    const tone = mixC(LIT.man, lv < 0.6 ? rest.map((x, i) => mix(x, DIM.man[i], lv / 0.6)) : DIM.man.map((x, i) => mix(x, [255, 243, 200][i], (lv - 0.6) / 0.4)), lamp);
    const dimmed = 1;
    ctx.strokeStyle = tone; ctx.fillStyle = tone; ctx.lineCap = 'round';
    const w = Math.max(1, u * 0.13 * px);
    const go = still ? 0 : lv;
    // Everyone faces the podium; (rx, rz) points to the player's right.
    const rx = p.fz; const rz = -p.fx;
    const P = (r, y, f) => at(p.x + (rx * r + p.fx * f) * u, p.y + y * u, p.z + (rz * r + p.fz * f) * u);
    const swing = s.stroke * go;

    if (p.how === 'violin' || p.how === 'cello') {
      const low = p.how === 'cello';
      const c = low ? [0.05, 0.62, 0.5] : [-0.16, 1.02, 0.42];
      const d = low ? [0.96, -0.12, 0.2] : [0.84, 0.3, 0.44];
      const half = low ? 0.5 : 0.52;
      const m = swing * 0.36;
      line(P(c[0] + d[0] * (m - half), c[1] + d[1] * (m - half), c[2] + d[2] * (m - half)), P(c[0] + d[0] * (m + half), c[1] + d[1] * (m + half), c[2] + d[2] * (m + half)), w);
    } else if (p.how === 'flute') {
      const y = 0.95 + swing * 0.12;
      line(P(-0.12, 0.98, 0.3), P(0.85, y, 0.36), w);
    } else if (p.how === 'reed') {
      const lift = 0.3 * go * (0.6 + 0.4 * s.stroke);
      line(P(0, 0.86, 0.26), P(0.05, 0.24 + lift, 0.66 + lift * 0.4), w * 1.15);
    } else if (p.how === 'drum') {
      const hit = s.note.on ? Math.exp(-s.note.t * 5) : 0;
      const y = 0.95 - 0.5 * hit * go;
      line(P(-0.32, 0.7, 0.2), P(-0.2, y, 0.62), w); line(P(0.32, 0.7, 0.2), P(0.2, 1.65 - y, 0.62), w);
      if (go > 0.05 && hit > 0.03) {
        const c = P(0, 0.4, 0.5); const rr = u * px * (0.4 + 0.8 * (1 - hit));
        ctx.globalAlpha = dimmed * hit; ctx.lineWidth = w * 0.7; ctx.beginPath(); ctx.ellipse(c[0], c[1], rr, rr * Math.max(0.2, q.se), 0, 0, 7); ctx.stroke(); ctx.globalAlpha = dimmed;
      }
    } else { // brass: a tube with a bell that opens when it plays
      const reach = p.how === 'slide' ? 0.75 + 0.28 * go * (0.5 + 0.5 * Math.sin(s.note.pitch * 1.7)) : 0.72;
      const end = p.how === 'up' ? P(0.18, 1.5, 0.1) : p.how === 'horn' ? P(0.42, 0.55, -0.05) : P(0, 0.92 + 0.14 * go, reach);
      line(p.how === 'up' ? P(0.1, 0.5, 0.3) : P(0, 0.94, 0.2), end, w);
      const b = u * px * (0.13 + 0.09 * go);
      ctx.beginPath(); ctx.ellipse(end[0], end[1], b, b * (p.how === 'up' ? Math.max(0.35, q.se) : 0.8), 0, 0, 7); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(head[0], head[1], Math.max(1.2, u * 0.25 * px), 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
    if (L < 0.9) {
      const g = u * px * (1.1 + 1.5 * lv);
      const shine = lamp * (0.05 + 0.34 * lv) * (s.away < 1 ? 0 : 1) * appear;
      if (shine < 0.02) return;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = shine;
      ctx.drawImage(glow, head[0] - g, head[1] - g, g * 2, g * 2);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
  }

  /** The audience in the dark hall beyond the podium: a few phones light up in time. */
  const audience = Array.from({ length: 520 }, (_, i) => { const row = Math.floor(i / 40); const a = ((i % 40) / 39 - 0.5) * 2.3 + (row % 2) * 0.03; const r = 0.75 + row * 0.13; return { x: Math.sin(a) * r * 1.25, z: -Math.cos(a) * r, y: 0.02 + row * 0.016, lit: ((i * 7919) % 97) / 97 }; });

  return {
    sections, families, resize,
    /** How sharply to draw: 1 is every pixel of the screen, 0.5 is half as many each way. Fewer pixels, more frames. */
    sharpness(n) { if (n !== sharp) { sharp = n; resize(); } },
    get size() { return [W, H]; },
    /** Where the players' heads are on the screen now: the starting points of the lights on the home page. */
    heads() { return players.map((p) => at(p.x, p.y + unit * 1.05, p.z).slice(0, 2)); },
    /** One chair: the middle of a section's front row, and where it is on the floor. */
    chair(name) {
      const s = sections.find((x) => x.name === name);
      const mine = players.filter((p) => p.s === s);
      const front = Math.min(...mine.map((p) => p.r));
      const row = mine.filter((p) => p.r < front + unit * 0.4);
      const [cx, cz] = [s.mid[0], s.mid[2]];
      return row.sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz))[0];
    },
    /** Which section is nearest to a point on the screen, and how near every section is. */
    point(x, y) {
      let best = null;
      let least = Infinity;
      const spread = Math.max(70, q.zoom * 0.24);
      for (const s of sections) {
        let d = Infinity;
        for (let i = 0; i < s.w.seats.length; i += 3) { const k = s.w.seats[i]; const [a, b] = at((k.x - STAGE.cx) / R, s.mid[1] + unit, (STAGE.cy - k.y) / R); d = Math.min(d, Math.hypot(a - x, b - y)); }
        s.near = Math.exp(-((d / spread) ** 2));
        if (d < least) { least = d; best = s; }
      }
      return least < spread * 1.6 ? best : null;
    },
    where(s) { return at(...s.mid); },
    /* crowd: how far the audience beyond the podium has come up, 0 to 1. you: the
       chair the camera sits behind; whoever would block that view makes way. empty:
       nobody sits in that chair. */
    draw(v, { intro = 1, still = false, baton = null, leader = null, crowd = 0, you = null, empty = false } = {}) {
      if (!W) return;
      view = v;
      aim(view);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      floor(v.lights);
      if (crowd) house(crowd, leader ? leader.beat : 0);
      sections.forEach((s) => pool(s, v.lights));
      if (Math.abs((v.turn || 0) - facing) > 3) { facing = v.turn || 0; const { sa, ca } = q; players.sort((a, b) => (b.x * sa + b.z * ca) - (a.x * sa + a.z * ca)); }
      const behind = leader && q.ca < 0; // seen from the orchestra, the conductor is further away than the players
      if (behind) conductor(leader);
      const away = (p) => p.x * q.sa + p.z * q.ca; // how far from the camera
      const last = you ? Math.min(...players.filter((p) => p.s === you.s).map(away)) : 0;
      for (const p of players) {
        if (empty && p === you) continue;
        const { s } = p;
        // A section fills up from its front row.
        const here = (s.show >= 1 || p.i < s.least ? 1 : clamp(s.show * (s.n + 3) - p.i, 0, 3) / 3) * (you && s !== you.s ? 1 - crowd * clamp((last + 0.09 - away(p)) / 0.06) : 1);
        if (here > 0) player(p, v.lights, clamp((intro * 1.5 - (p.r - 0.35) * 0.72) * 3.2) * here, still);
      }
      if (you) mark(you);
      if (leader && !behind) conductor(leader);
      if (baton) drawBaton(baton, v.lights);
    },
  };

  /** The conductor on the podium, beating time. */
  function conductor({ beat, still }) {
    const u = unit * 1.5;
    const P = (r, y) => at(r * u * q.ca, y * u, -r * u * q.sa); // always turned to the viewer
    const px = q.zoom * P(0, 1)[2];
    const b = still ? 0.25 : beat;
    const down = Math.abs(Math.cos(b * Math.PI)); const side = Math.sin(b * Math.PI) * 0.35;
    const lit = view.lights > 0.5; // black on the gold floor, like the players
    ctx.strokeStyle = lit ? '#000' : '#ffc629'; ctx.lineCap = 'round';
    shape(() => { for (let i = 0; i < 24; i += 1) { const p = at(Math.cos(i / 24 * 2 * Math.PI) * u * 1.05, 0, Math.sin(i / 24 * 2 * Math.PI) * u * 1.05); ctx.lineTo(p[0], p[1]); } }, lit ? '#e08a10' : '#5d430a');
    ctx.fillStyle = lit ? '#000' : '#ffc629';
    const w = u * px;
    line(P(0, 0.2), P(0, 1.35), w * 0.42);
    line(P(-0.2, 1.4), P(-0.75, 1.3 + 0.45 * down), w * 0.14);
    line(P(0.2, 1.4), P(0.7 + side, 1.35 + 0.5 * down), w * 0.14);
    ctx.strokeStyle = lit ? '#000' : '#fff'; line(P(0.7 + side, 1.35 + 0.5 * down), P(1.05 + side * 1.8, 2 + 0.6 * down), Math.max(1.2, w * 0.05));
    const h = P(0, 1.95); ctx.beginPath(); ctx.arc(h[0], h[1], w * 0.27, 0, 7); ctx.fill();
  }

  function house(show, beat) {
    for (const p of audience) {
      const [x, y, k] = at(p.x, p.y, p.z);
      if (k > 6 || x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
      const on = p.lit > 0.86;
      ctx.globalAlpha = show * (on ? 0.55 + 0.45 * Math.sin(beat * Math.PI + p.lit * 90) : 1);
      ctx.fillStyle = on ? '#ffe9b0' : '#33280f';
      ctx.beginPath(); ctx.arc(x, y, Math.max(0.8, unit * 0.24 * q.zoom * k * (on ? 0.5 : 1)), 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** A ring around your chair. */
  function mark(p) {
    ctx.beginPath();
    for (let i = 0; i <= 32; i += 1) { const a = (i / 32) * 2 * Math.PI; const c = at(p.x + Math.cos(a) * unit * 0.62, p.y, p.z + Math.sin(a) * unit * 0.62); ctx.lineTo(c[0], c[1]); }
    ctx.strokeStyle = view.lights > 0.5 ? '#000' : '#fff'; ctx.lineWidth = Math.max(2, unit * 0.09 * q.zoom * at(p.x, p.y, p.z)[2]); ctx.stroke();
  }

  function drawBaton({ tip, trail, show }, L) {
    if (show < 0.01 || !tip) return;
    const c = L > 0.5 ? '0,0,0' : '255,255,255';
    ctx.lineCap = 'round';
    for (let i = 1; i < trail.length; i += 1) {
      const f = i / trail.length;
      ctx.strokeStyle = `rgba(${c},${0.5 * f * f * show})`; ctx.lineWidth = 1 + 5 * f * f;
      ctx.beginPath(); ctx.moveTo(trail[i - 1][0], trail[i - 1][1]); ctx.lineTo(trail[i][0], trail[i][1]); ctx.stroke();
    }
    const hx = W / 2 + (tip[0] - W / 2) * 0.35; const hy = H * 1.12;
    const d = Math.hypot(hx - tip[0], hy - tip[1]) || 1;
    const len = clamp(d * 0.55, 110, 250);
    const ux = (hx - tip[0]) / d; const uy = (hy - tip[1]) / d;
    const ex = tip[0] + ux * len; const ey = tip[1] + uy * len;
    ctx.globalAlpha = show;
    ctx.fillStyle = L > 0.5 ? '#000' : '#fff';
    ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(ex - uy * 2.4, ey + ux * 2.4); ctx.lineTo(ex + uy * 2.4, ey - ux * 2.4); ctx.closePath(); ctx.fill();
    ctx.translate(ex + ux * 14, ey + uy * 14); ctx.rotate(Math.atan2(uy, ux));
    ctx.fillStyle = '#c98a3a'; ctx.beginPath(); ctx.ellipse(0, 0, 17, 6.5, 0, 0, 7); ctx.fill();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1;
  }
}
