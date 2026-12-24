/* Labels for the orchestra's small label printer (a Bluetooth one that takes a
   roll of stickers up to 50 mm wide).

   It prints only from its own phone app, but every app of this kind can print a
   picture. So a label is drawn here with exactly one pixel for each dot the
   printer burns: 8 in a millimetre, black or white, never grey. The squares of
   the QR code are whole dots, so their edges stay sharp.

   Every label starts with the same black plate, the crest and STSO, so our cases
   can be told from another orchestra's across a hall. */

import { qrMatrix } from './qr.js';
import { CREST } from './crest.js';
import { OFFICE } from './rules.js';

export const DOT = 8; // dots in a millimetre (203 dpi)
const EDGE = 2 * DOT; // words and code stay 2 mm from the edge: a 50 mm roll prints only 48 mm, and rolls can sit off centre
const FONT = '"Archivo", Arial, sans-serif';
const face = (px, weight, width) => `${weight} ${width} ${px}px ${FONT}`;
const FOUND = `Found it? Call ${OFFICE}`;
const NAME = 'Sam Tet Symphony Orchestra';

/** The typeface must be here before the first label is drawn: a picture can't change its letters later. */
let ready = false;
export function letters(then) {
  const test = face(40, 900, 'expanded');
  if (!ready && document.fonts.check(test)) ready = true;
  if (!ready) { const done = () => { ready = true; then(); }; document.fonts.load(test).then(done, done); }
  return ready;
}

/* ------------------------------------------------------------------- words */

const measured = new Map();
/** How much ink a line has, for letters 1 pixel big. Measured once and big: measuring at every size froze the page. */
function ink(g, line, weight, width) {
  const key = `${weight} ${width} ${line}`;
  if (!measured.has(key)) {
    g.font = face(200, weight, width);
    const t = g.measureText(line);
    measured.set(key, { left: t.actualBoundingBoxLeft / 200, w: (t.actualBoundingBoxLeft + t.actualBoundingBoxRight) / 200 });
    measured.set(`${weight} ${width}`, g.measureText('H').actualBoundingBoxAscent / 200);
  }
  return measured.get(key);
}
const LINE = 1.02; // from one line to the next

/** The biggest letters that fit. ways: the same words on one line, on two lines, and so on. Null if even the smallest don't. */
function fit(g, ways, { w, h = Infinity, max, min = 14, weight, width = 'normal' }) {
  let best = null;
  for (const lines of ways) {
    const widest = Math.max(...lines.map((l) => ink(g, l, weight, width).w));
    const cap = measured.get(`${weight} ${width}`);
    const px = Math.floor(Math.min(max, w / widest, (h - 1) / (cap + LINE * (lines.length - 1))));
    if (px < min || (best && px <= best.px)) continue;
    const step = Math.round(px * LINE);
    best = { px, lines, step, weight, width, cap: Math.round(px * cap), w: Math.ceil(px * widest), h: Math.round(px * cap) + step * (lines.length - 1) };
  }
  return best;
}
/** Writes with the first line's capitals touching y, and every line's ink starting at x. */
function write(g, f, x, y) {
  g.font = face(f.px, f.weight, f.width);
  f.lines.forEach((l, i) => g.fillText(l, Math.round(x + ink(g, l, f.weight, f.width).left * f.px), Math.round(y + f.cap + i * f.step)));
}
const splits = (s) => { const w = s.split(' '); return [[s], ...w.slice(1).map((_, i) => [w.slice(0, i + 1).join(' '), w.slice(i + 1).join(' ')])]; };

/* --------------------------------------------------------------- the plate */

function crest(g, x, y, h) {
  g.save();
  g.translate(x, y);
  g.scale(h / CREST.h, h / CREST.h);
  g.fill(new Path2D(CREST.d));
  g.restore();
}
const crestWidth = (h) => Math.round((h * CREST.w) / CREST.h);

/** STSO as tall as the space allows: wide letters where the height is short, narrower ones where the width is. */
function initials(g, w, h) {
  const tries = ['expanded', 'semi-expanded', 'normal'].map((width) => fit(g, [['STSO']], { w, h, max: 500, min: 20, weight: 900, width })).filter(Boolean);
  const best = Math.max(...tries.map((f) => f.h));
  return tries.find((f) => f.h >= best * 0.9);
}

/** The crest and STSO, white on black. named: with the full name, under STSO or beside it, whichever leaves STSO bigger. */
function plate(g, y, W, h, named) {
  const w = W - DOT * 2;
  const pad = Math.round(Math.min(h * 0.12, w * 0.045));
  const [x0, y0, iw, ih] = [DOT + pad + 3, y + pad, w - (pad + 3) * 2, h - pad * 2];
  g.beginPath();
  g.roundRect(DOT, y, w, h, DOT);
  g.fill();
  g.fillStyle = '#fff';
  if (h > w * 0.72) { // tall: the crest over STSO
    const big = initials(g, iw, ih * 0.3);
    const c = ih - big.h - Math.round(big.h * 0.32);
    crest(g, x0 + (iw - crestWidth(c)) / 2, y0, c);
    write(g, big, x0 + (iw - big.w) / 2, y0 + ih - big.h);
  } else {
    const c = Math.round(Math.min(ih, (iw * 0.22 * CREST.h) / CREST.w));
    const x = x0 + crestWidth(c) + Math.round(pad * 1.2) + 2;
    const room = x0 + iw - x;
    crest(g, x0, y0 + (ih - c) / 2, c);
    const under = named && (fit(g, [[NAME]], { w: room, h: ih * 0.24, max: 40, min: 15, weight: 700, width: 'semi-condensed' }) || fit(g, [[NAME]], { w: room, max: 20, min: 12, weight: 700, width: 'condensed' }));
    const beside = named && fit(g, [['Sam Tet', 'Symphony', 'Orchestra']], { w: room * 0.3, h: ih, max: 30, min: 14, weight: 700, width: 'condensed' });
    const gap = Math.max(6, Math.round(ih * 0.12));
    const a = initials(g, room, ih - (under ? under.h + gap : 0));
    const b = beside && initials(g, room - beside.w - gap * 2, ih);
    if (b && b.h > a.h * 1.1) {
      write(g, b, x, y0 + (ih - b.h) / 2);
      write(g, beside, x + b.w + gap * 2, y0 + (ih - beside.h) / 2);
    } else {
      const top = y0 + Math.round((ih - a.h - (under ? under.h + gap : 0)) / 2);
      write(g, a, x, top);
      if (under) write(g, under, x, top + a.h + gap);
    }
  }
  g.fillStyle = '#000';
}

/* ------------------------------------------------------ the code and number */

/** The code with the biggest squares that fit: the sturdier kind while they stay big, or else the one with fewer. ok(size, white): white is the empty edge it needs. */
function square(codes, ok) {
  const [sturdy, plain] = codes.map((m) => {
    let dot = 8;
    while (dot && !ok(m.length * dot, dot * 4)) dot -= 1;
    return { m, dot, size: m.length * dot, white: Math.max(EDGE, dot * 4) };
  });
  return sturdy.dot >= 5 ? sturdy : plain;
}
function code(g, { m, dot }, x, y) {
  m.forEach((row, r) => row.forEach((on, c) => { if (on) g.fillRect(x + c * dot, y + r * dot, dot, dot); }));
}

/** The section over a very big number, in a box this wide and tall. */
function which(g, i, w, h) {
  const sec = fit(g, splits(i.section), { w, h: h * 0.42, max: Math.min(52, h * 0.3), weight: 800, width: 'semi-condensed' });
  if (!sec) return null;
  const gap = Math.max(9, Math.round(sec.px * 0.42));
  const no = fit(g, [[String(i.no)]], { w, h: h - sec.h - gap, max: 500, min: 20, weight: 900, width: 'expanded' });
  return no && { big: no.h, draw: (x, y) => { write(g, sec, x, y); write(g, no, x, y + sec.h + gap); } };
}

/* ------------------------------------------------------------- the layouts
   Each works out its sizes and returns how good it is and how to draw it, or
   null if the sticker is too small for it. Squares under 3 dots don't print. */

const good = (c, box) => [0, 0, 0, 100, 160, 200][Math.min(c.dot, 5)] + box.big;

/** The code on the left, the section and number on the right; the phone beside the code, or in a line under it. */
const wide = (under) => (g, W, H, i, codes) => {
  const top = DOT + Math.round(Math.max(H * 0.26, 66));
  const line = under && fit(g, [[FOUND]], { w: W - EDGE * 2, max: 34, weight: 700, width: 'condensed' });
  const foot = EDGE + (line ? line.h + 14 : 0);
  const c = square(codes, (size, white) => top + white + size + foot <= H && size <= W * 0.47);
  if (c.dot < 3) return null;
  const x = EDGE + c.size + c.white;
  const w = W - EDGE - x;
  const call = under ? null : fit(g, [['Found it? Call', OFFICE]], { w, h: c.size * 0.32, max: 34, weight: 700, width: 'condensed' });
  if (!under && !call) return null;
  const box = which(g, i, w, c.size - (call ? call.h + Math.max(12, Math.round(c.size * 0.1)) : 0));
  if (!box) return null;
  const y = H - foot - c.size - Math.round((H - foot - c.size - c.white - top) / 2);
  return { good: good(c, box), draw() {
    plate(g, DOT, W, top - DOT, true);
    code(g, c, EDGE, y);
    box.draw(x, y);
    if (call) write(g, call, x, y + c.size - call.h);
    else write(g, line, EDGE, H - EDGE - line.h);
  } };
};

/** The section and number on top, the code and the phone below. */
function tall(g, W, H, i, codes) {
  const top = DOT + Math.round(Math.min(H * 0.25, W * 0.36));
  const from = top + Math.round(H * 0.035);
  const c = square(codes, (size) => size <= (H - EDGE - from) * 0.56 && size <= (W - EDGE * 2) * 0.6);
  if (c.dot < 3) return null;
  const y = H - EDGE - c.size;
  const x = EDGE + c.size + c.white;
  const call = fit(g, [['Found it?', 'Call the', 'school:', OFFICE], ['Found it?', 'Call', OFFICE]], { w: W - EDGE - x, h: c.size, max: 34, weight: 700, width: 'condensed' });
  const box = call && which(g, i, W - EDGE * 2, y - c.white - from);
  if (!box) return null;
  return { good: good(c, box), draw() {
    plate(g, DOT, W, top - DOT, true);
    box.draw(EDGE, from);
    code(g, c, EDGE, y);
    write(g, call, x, y + c.size - call.h);
  } };
}

/** Only STSO, for stands, boxes and bags. */
function plain(g, W, H) {
  const lines = [NAME, FOUND].map((l) => fit(g, [[l]], { w: W - EDGE * 2, max: 34, weight: 700, width: 'semi-condensed' }) || fit(g, [[l]], { w: W - EDGE * 2, max: 34, min: 12, weight: 700, width: 'condensed' }));
  const gap = Math.max(9, Math.round(lines[0].h * 0.6));
  const foot = lines[0].h + gap + lines[1].h;
  return { good: 1, draw() {
    plate(g, DOT, W, H - DOT - EDGE - foot - gap - 3, false);
    write(g, lines[0], EDGE, H - EDGE - foot);
    write(g, lines[1], EDGE, H - EDGE - lines[1].h);
  } };
}

/** Draws one label. item: { section, no } or { plain: true }; url: what the code opens; mm: [width, height] of the sticker. */
export function drawLabel(item, url, mm) {
  const [W, H] = mm.map((v) => Math.round(v * DOT));
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const codes = item.plain ? null : ['Q', 'M'].map((level) => qrMatrix(url, level));
  const ways = item.plain ? [plain] : W / H >= 0.95 ? [wide(false), wide(true)] : [tall];
  const [best] = ways.map((way) => way(g, W, H, item, codes)).filter(Boolean).sort((a, b) => b.good - a.good);
  if (!best) throw new Error('This sticker is too small for a label.');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#000';
  best.draw();
  const img = g.getImageData(0, 0, W, H);
  for (let k = 0; k < img.data.length; k += 4) img.data[k] = img.data[k + 1] = img.data[k + 2] = img.data[k] > 127 ? 255 : 0;
  g.putImageData(img, 0, 0);
  return canvas;
}

/** The dots of a label, eight to a byte, 1 for white. */
export function bits(canvas) {
  const { width: W, height: H } = canvas;
  const { data } = canvas.getContext('2d').getImageData(0, 0, W, H);
  const row = Math.ceil(W / 8);
  const out = new Uint8Array(row * H).fill(255);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (data[(y * W + x) * 4] < 128) out[y * row + (x >> 3)] &= ~(128 >> (x & 7));
  return out;
}
