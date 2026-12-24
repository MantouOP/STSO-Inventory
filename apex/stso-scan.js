/* STSO teachers' app: the label scanner (docs/SCANNER.md).
   stso-teachers.js loads this file only when a teacher presses Scan a label.

   Part 1 reads a QR code from a picture, on the phone itself. iPhones and most
   computers give web pages no QR reader, and nothing may be loaded from outside.
   Part 2 is the screen: one instrument, a stock check, and repairs. */

/* =====================================================================
   1. Reading a QR code (ISO/IEC 18004), versions 1 to 10, any level
   ===================================================================== */

const ECC = { // correction bytes in a block, and blocks, by version
  L: [[7, 10, 15, 20, 26, 18, 20, 24, 30, 18], [1, 1, 1, 1, 1, 2, 2, 2, 2, 4]],
  M: [[10, 16, 26, 18, 24, 16, 18, 22, 22, 26], [1, 1, 1, 2, 2, 4, 4, 4, 5, 5]],
  Q: [[13, 22, 18, 26, 18, 24, 18, 22, 20, 24], [1, 1, 2, 2, 4, 4, 6, 6, 8, 8]],
  H: [[17, 28, 22, 16, 22, 28, 26, 26, 24, 28], [1, 1, 2, 4, 4, 4, 5, 6, 8, 8]]
};
const LEVEL = ['M', 'L', 'H', 'Q']; // by the two bits in the code
const FLIP = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
  (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0
];

const alignRow = v => v < 2 ? [] : v < 7 ? [6, v * 4 + 10] : [6, v * 2 + 8, v * 4 + 10];
const LAYOUTS = [];
/** What is fixed in a code of this version: 1 dark, 0 light, -1 data, 2 format or version bits. */
function layout(v) {
  if (LAYOUTS[v]) return LAYOUTS[v];
  const n = v * 4 + 17;
  const cells = new Int8Array(n * n).fill(-1);
  const set = (x, y, k) => { if (x >= 0 && y >= 0 && x < n && y < n) cells[y * n + x] = k; };
  for (let i = 0; i < n; i++) { set(6, i, 1 - i % 2); set(i, 6, 1 - i % 2); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      const d = Math.max(Math.abs(x), Math.abs(y));
      set(cx + x, cy + y, d === 2 || d === 4 ? 0 : 1);
    }
  }
  const row = alignRow(v);
  const aligns = [];
  row.forEach((cx, i) => row.forEach((cy, j) => {
    if ((!i && !j) || (!i && j === row.length - 1) || (i === row.length - 1 && !j)) return;
    aligns.push([cx, cy]);
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) === 1 ? 0 : 1);
  }));
  for (let i = 0; i < 9; i++) { if (i !== 6) { set(8, i, 2); set(i, 8, 2); } }
  for (let i = 0; i < 8; i++) { set(n - 1 - i, 8, 2); set(8, n - 1 - i, 2); }
  if (v >= 7) for (let i = 0; i < 18; i++) { set(n - 11 + i % 3, Math.floor(i / 3), 2); set(Math.floor(i / 3), n - 11 + i % 3, 2); }
  const fixed = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (cells[y * n + x] === 0 || cells[y * n + x] === 1) fixed.push([x + 0.5, y + 0.5, cells[y * n + x]]);
  return (LAYOUTS[v] = { v, n, cells, fixed, aligns });
}

/* Arithmetic for the error correction (Reed-Solomon over GF(256)) */
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x << 1 ^ (x > 127 ? 0x11d : 0); }
const times = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
const over = (a, b) => (a ? EXP[LOG[a] + 255 - LOG[b]] : 0);
const at = (poly, x) => poly.reduceRight((sum, c) => times(sum, x) ^ c, 0); // poly[0] is the constant

/** Puts a block right in place. False when there are more mistakes than it can find. */
function repair(block, ecc) {
  const syndromes = Array.from({ length: ecc }, (_, i) => block.reduce((sum, b) => times(sum, EXP[i]) ^ b, 0));
  if (!syndromes.some(Boolean)) return true;
  // Berlekamp-Massey: the shortest polynomial that explains the syndromes
  let find = [1];
  let last = [1];
  let gap = 1;
  let lastOff = 1;
  let errors = 0;
  for (let k = 0; k < ecc; k++) {
    let off = syndromes[k];
    for (let i = 1; i <= errors; i++) off ^= times(find[i] || 0, syndromes[k - i]);
    if (!off) { gap++; continue; }
    const before = find.slice();
    const scale = over(off, lastOff);
    last.forEach((c, i) => { find[i + gap] = (find[i + gap] || 0) ^ times(scale, c); });
    for (let i = 0; i < find.length; i++) find[i] = find[i] || 0;
    if (2 * errors <= k) { errors = k + 1 - errors; last = before; lastOff = off; gap = 1; } else gap++;
  }
  if (errors * 2 > ecc) return false;
  const value = Array.from({ length: ecc }, (_, k) => {
    let sum = 0;
    for (let i = 0; i <= k && i < find.length; i++) sum ^= times(find[i], syndromes[k - i]);
    return sum;
  });
  const slope = find.map((c, i) => (i % 2 ? c : 0)).slice(1);
  let found = 0;
  for (let i = 0; i < block.length; i++) {
    const back = EXP[(255 - i) % 255]; // the inverse of this byte's place
    if (at(find, back)) continue;
    const under = at(slope, back);
    if (!under) return false;
    block[block.length - 1 - i] ^= times(EXP[i], over(at(value, back), under));
    found++;
  }
  return found === errors
    && !Array.from({ length: ecc }, (_, i) => block.reduce((sum, b) => times(sum, EXP[i]) ^ b, 0)).some(Boolean);
}

const FORMATS = Array.from({ length: 32 }, (_, d) => {
  let r = d;
  for (let i = 0; i < 10; i++) r = r << 1 ^ (r >>> 9) * 0x537;
  return (d << 10 | r) ^ 0x5412;
});
const ones = x => { let n = 0; for (; x; x &= x - 1) n++; return n; };

/** The level and the mask, from the two copies around the corners. */
function formatOf(on, n) {
  let one = 0;
  let two = 0;
  for (let i = 0; i < 15; i++) {
    const [x, y] = i < 6 ? [8, i] : i < 8 ? [8, i + 1] : i === 8 ? [7, 8] : [14 - i, 8];
    one |= on(x, y) << i;
    two |= (i < 8 ? on(n - 1 - i, 8) : on(8, n - 15 + i)) << i;
  }
  let best = null;
  for (let d = 0; d < 32; d++) {
    const miss = Math.min(ones(one ^ FORMATS[d]), ones(two ^ FORMATS[d]));
    if (miss < 4 && (!best || miss < best.miss)) best = { miss, level: LEVEL[d >> 3], mask: d & 7 };
  }
  return best;
}

const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
/** The words in the data bytes, or null for a kind of code no label of ours has. */
function textOf(bytes, v) {
  let pos = 0;
  const left = () => bytes.length * 8 - pos;
  const take = n => {
    let out = 0;
    for (; n > 0; n--, pos++) out = out << 1 | (bytes[pos >> 3] >> (7 - (pos & 7)) & 1);
    return out;
  };
  const out = [];
  const say = s => { for (const c of s) out.push(c.charCodeAt(0)); };
  while (left() >= 4) {
    const mode = take(4);
    if (!mode) break;
    if (mode === 7) { const b = take(8); if (b > 127) take(b > 191 ? 16 : 8); continue; } // names an alphabet
    if (mode === 1) {
      let n = take(v < 10 ? 10 : 12);
      if (Math.ceil(n * 10 / 3) > left()) return null;
      for (; n >= 3; n -= 3) say(String(take(10)).padStart(3, '0'));
      if (n) say(String(take(n === 2 ? 7 : 4)).padStart(n, '0'));
    } else if (mode === 2) {
      let n = take(v < 10 ? 9 : 11);
      if (Math.ceil(n * 11 / 2) > left()) return null;
      for (; n >= 2; n -= 2) { const p = take(11); say((ALNUM[Math.floor(p / 45)] || '') + ALNUM[p % 45]); }
      if (n) say(ALNUM[take(6)] || '');
    } else if (mode === 4) {
      const n = take(v < 10 ? 8 : 16);
      if (n * 8 > left()) return null;
      for (let i = 0; i < n; i++) out.push(take(8));
    } else {
      return null;
    }
  }
  return out.length ? new TextDecoder().decode(new Uint8Array(out)) : null;
}

/** The text of a code whose squares are known: on(x, y) is 1 for dark. */
function decode(on, v) {
  const { n, cells } = layout(v);
  const format = formatOf(on, n);
  if (!format) return null;
  const flip = FLIP[format.mask];
  const all = [];
  let byte = 0;
  let count = 0;
  for (let right = n - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < n; k++) {
      const y = (right + 1 & 2) === 0 ? n - 1 - k : k;
      for (let x = right; x > right - 2; x--) {
        if (cells[y * n + x] !== -1) continue;
        byte = byte << 1 | on(x, y) ^ flip(x, y);
        if (++count % 8 === 0) { all.push(byte & 255); byte = 0; }
      }
    }
  }
  const ecc = ECC[format.level][0][v - 1];
  const blocks = ECC[format.level][1][v - 1];
  const short = blocks - all.length % blocks;
  const size = Math.floor(all.length / blocks) - ecc; // data bytes in a short block
  const parts = Array.from({ length: blocks }, () => []);
  let i = 0;
  for (let k = 0; k <= size; k++) parts.forEach((p, b) => { if (k < size || b >= short) p.push(all[i++]); });
  for (let k = 0; k < ecc; k++) parts.forEach(p => p.push(all[i++]));
  if (!parts.every(p => repair(p, ecc))) return null;
  return textOf(parts.flatMap(p => p.slice(0, p.length - ecc)), v);
}

/* ---------- Finding the code in a picture ---------- */

/** Each pixel as the average of the nine around it: takes the grain out of a dim picture. */
function soften(grey, w, h) {
  const out = new Uint8Array(grey);
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
    out[i] = (grey[i - w - 1] + grey[i - w] + grey[i - w + 1] + grey[i - 1] + grey[i] + grey[i + 1]
      + grey[i + w - 1] + grey[i + w] + grey[i + w + 1]) / 9;
  }
  return out;
}

/** Dark or light for every pixel, against the light around it: a shadow or a lamp changes both. */
function darkPixels(grey, w, h, reach, share) {
  const sums = new Uint32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let line = 0;
    for (let x = 0; x < w; x++) {
      line += grey[y * w + x];
      sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + line;
    }
  }
  const dark = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - reach) * (w + 1);
    const y1 = Math.min(h, y + reach + 1) * (w + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - reach);
      const x1 = Math.min(w, x + reach + 1);
      const sum = sums[y1 + x1] - sums[y1 + x0] - sums[y0 + x1] + sums[y0 + x0];
      const area = (y1 - y0) / (w + 1) * (x1 - x0);
      if (grey[y * w + x] * area < sum * share) dark[y * w + x] = 1;
    }
  }
  return dark;
}

/** Five stripes in the proportion 1:1:3:1:1, the mark in three corners of a code. */
function isMark(runs) {
  const total = runs[0] + runs[1] + runs[2] + runs[3] + runs[4];
  if (total < 7) return 0;
  const one = total / 7;
  const slack = one * 0.6 + 0.4;
  return Math.abs(runs[0] - one) < slack && Math.abs(runs[1] - one) < slack && Math.abs(runs[3] - one) < slack
    && Math.abs(runs[4] - one) < slack && Math.abs(runs[2] - 3 * one) < 3 * slack ? one : 0;
}

/** The marks in the picture, the surest first: { x, y, size (of a square), seen }. */
function findMarks(dark, w, h) {
  const marks = [];
  const runs = [0, 0, 0, 0, 0];
  /** Follows a line through (x, y) and gives the middle of the mark on it, as steps from there. */
  const along = (x, y, dx, dy) => {
    const get = i => {
      const px = x + dx * i;
      const py = y + dy * i;
      return px < 0 || py < 0 || px >= w || py >= h ? -1 : dark[py * w + px];
    };
    if (get(0) !== 1) return null;
    let a = 0;
    while (get(a - 1) === 1) a--;
    let b = 0;
    while (get(b + 1) === 1) b++;
    const out = [0, 0, b - a + 1, 0, 0];
    for (let i = a - 1; get(i) === 0; i--) out[1]++;
    for (let i = a - 1 - out[1]; get(i) === 1; i--) out[0]++;
    for (let i = b + 1; get(i) === 0; i++) out[3]++;
    for (let i = b + 1 + out[3]; get(i) === 1; i++) out[4]++;
    const size = isMark(out);
    return size ? { off: (a + b) / 2, size } : null;
  };
  const consider = (x, y) => {
    const down = along(Math.round(x), y, 0, 1);
    if (!down) return;
    const cy = Math.round(y + down.off);
    const across = along(Math.round(x), cy, 1, 0);
    if (!across) return;
    const cx = Math.round(x) + across.off;
    if (!along(Math.round(cx), cy, 1, 1) && !along(Math.round(cx), cy, 1, -1)) return;
    const size = (down.size + across.size) / 2;
    const old = marks.find(m => Math.abs(m.x - cx) < m.size * 1.5 && Math.abs(m.y - cy) < m.size * 1.5);
    if (old) {
      old.seen++;
      for (const [k, now] of [['x', cx + 0.5], ['y', cy + 0.5], ['size', size]]) old[k] += (now - old[k]) / old.seen;
    } else {
      marks.push({ x: cx + 0.5, y: cy + 0.5, size, seen: 1 });
    }
  };
  for (let y = 0; y < h; y += 2) {
    runs.fill(0);
    let state = 0;
    for (let x = 0; x <= w; x++) {
      const now = x < w ? dark[y * w + x] : 1 - state;
      if (now === state) { runs[4]++; continue; }
      if (state === 1 && isMark(runs)) consider(x - 0.5 - runs[4] - runs[3] - runs[2] / 2, y);
      runs[0] = runs[1]; runs[1] = runs[2]; runs[2] = runs[3]; runs[3] = runs[4]; runs[4] = 1;
      state = now;
    }
  }
  return marks.sort((a, b) => b.seen / b.size - a.seen / a.size).slice(0, 12);
}

/** Three marks that could belong to one code: the corner one first, then clockwise. */
function groups(marks) {
  const out = [];
  for (let i = 0; i < marks.length; i++) for (let j = i + 1; j < marks.length; j++) for (let k = j + 1; k < marks.length; k++) {
    const three = [marks[i], marks[j], marks[k]];
    const sizes = three.map(m => m.size);
    if (Math.max(...sizes) > Math.min(...sizes) * 2) continue;
    const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const sides = [gap(three[1], three[2]), gap(three[0], three[2]), gap(three[0], three[1])];
    const corner = sides.indexOf(Math.max(...sides));
    const [p, q] = [0, 1, 2].filter(s => s !== corner);
    const [a, b, c] = [sides[p], sides[q], sides[corner]];
    if (Math.min(a, b) < Math.min(...sizes) * 7) continue;
    const bend = Math.abs(a - b) / Math.max(a, b) + Math.abs(c * c - a * a - b * b) / (c * c);
    if (bend > 1.1) continue;
    const [o, m1, m2] = [three[corner], three[p], three[q]];
    const turn = (m1.x - o.x) * (m2.y - o.y) - (m1.y - o.y) * (m2.x - o.x);
    out.push({ marks: turn > 0 ? [o, m1, m2] : [o, m2, m1], score: bend + (Math.max(...sizes) / Math.min(...sizes) - 1) - three.reduce((s, m) => s + Math.min(1, m.seen / m.size / 3), 0) / 3 });
  }
  return out.sort((a, b) => a.score - b.score).slice(0, 8).map(g => g.marks);
}

/** How a flat square looks from the side: maps four points of the code onto four in the picture. */
function view(from, to) {
  const m = [];
  from.forEach(([x, y], i) => {
    const [u, v] = to[i];
    m.push([x, y, 1, 0, 0, 0, -x * u, -y * u, u], [0, 0, 0, x, y, 1, -x * v, -y * v, v]);
  });
  for (let c = 0; c < 8; c++) { // Gauss-Jordan
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-9) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      for (let k = c; k < 9; k++) m[r][k] -= f * m[c][k];
    }
  }
  const [a, b, c, d, e, f, g, h] = m.map((row, i) => row[8] / row[i]);
  return (x, y) => { const z = g * x + h * y + 1; return [(a * x + b * y + c) / z, (d * x + e * y + f) / z]; };
}

/** Where the light turns dark and back again, from a mark towards another: 3.5 squares. */
function reachOf(dark, w, h, from, to) {
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  const [dx, dy] = [(to.x - from.x) / len, (to.y - from.y) / len];
  let turns = 0;
  let was = 1;
  for (let i = 0; i < len; i += 0.5) {
    const x = Math.floor(from.x + dx * i);
    const y = Math.floor(from.y + dy * i);
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    const now = dark[y * w + x];
    if (now !== was) { was = now; if (++turns === 3) return i / 3.5; }
  }
  return 0;
}

function tryMarks(dark, grey, w, h, [o, r, d]) {
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // On a label that leans away, squares get smaller along its sides. The size at both
  // ends gives how many squares lie between the marks, and how much further one end is.
  const guess = [];
  const far = [r, d].map(m => {
    const [near, away] = [reachOf(dark, w, h, o, m), reachOf(dark, w, h, m, o)];
    if (!near || !away) return 1;
    guess.push(gap(o, m) / Math.sqrt(near * away) + 7);
    return Math.min(1.7, Math.max(0.6, Math.sqrt(near / away)));
  });
  if (!guess.length) guess.push((gap(o, r) + gap(o, d)) / (o.size + r.size + d.size) * 1.5 + 7);
  const about = (guess.reduce((s, g) => s + g, 0) / guess.length - 17) / 4;
  const pixel = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : dark[(y | 0) * w + (x | 0)]);

  // How many of the squares that never change are where they should be
  const fit = (map, plan) => {
    let good = 0;
    for (const [x, y, want] of plan.fixed) { const [u, v] = map(x, y); if (pixel(u, v) === want) good++; }
    return good / plan.fixed.length;
  };

  const tries = [];
  for (let v = Math.max(1, Math.round(about) - 2); v <= Math.min(10, Math.round(about) + 2); v++) {
    const plan = layout(v);
    const n = plan.n;
    const one = gap(o, r) / (n - 7);
    // Where a square is, judging by the three marks: once leaning, once seen straight on
    const [spot, flat] = [far, [1, 1]].map(([zr, zd]) => (x, y) => {
      const a = (x - 3.5) / (n - 7) * zr;
      const b = (y - 3.5) / (n - 7) * zd;
      const c = 1 - a / zr - b / zd;
      const z = a + b + c;
      return [(o.x * c + r.x * a + d.x * b) / z, (o.y * c + r.y * a + d.y * b) / z];
    });
    const known = [[3.5, 3.5], [n - 3.5, 3.5], [3.5, n - 3.5]];
    const seen = [[o.x, o.y], [r.x, r.y], [d.x, d.y]];
    const fourth = [];
    if (v > 1) {
      // The small mark near the fourth corner settles it.
      const c = n - 6.5;
      const found = [];
      for (const place of [spot, flat]) for (let dy = -4; dy <= 4; dy += 0.5) for (let dx = -4; dx <= 4; dx += 0.5) {
        const p = place(c + dx, c + dy);
        if (pixel(...p) !== 1) continue;
        let good = 0;
        for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
          if (pixel(...place(c + dx + x, c + dy + y)) === (Math.max(Math.abs(x), Math.abs(y)) === 1 ? 0 : 1)) good++;
        }
        if (good >= 19) found.push({ p, score: good - Math.hypot(dx, dy) * 0.35 });
      }
      found.sort((a, b) => b.score - a.score);
      for (const f of found) {
        if (fourth.length < 3 && fourth.every(g => Math.hypot(g[1][0] - f.p[0], g[1][1] - f.p[1]) > one * 1.5)) fourth.push([[c, c], f.p]);
      }
    }
    const end = [n - 3.5, n - 3.5];
    fourth.push([end, spot(...end)], [end, flat(...end)]);
    for (const [k, p] of fourth) {
      const map = view([...known, k], [...seen, p]);
      if (map) tries.push({ plan, from: [...known, k], to: [...seen, p], map, good: fit(map, plan) });
    }
  }
  tries.sort((a, b) => b.good - a.good);
  if (!tries.length || tries[0].good < 0.62) return null; // three dark spots, but no code between them

  for (const t of tries.slice(0, 4)) {
    // Nudge the four points until the fixed squares fit best.
    const one = gap(o, r) / (t.plan.n - 7);
    for (let step = one * 0.6; step > one * 0.08; step /= 1.8) {
      for (let k = 0; k < 4; k++) for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const to = t.to.map((p, i) => (i === k ? [p[0] + dx, p[1] + dy] : p));
        const map = view(t.from, to);
        const good = map ? fit(map, t.plan) : 0;
        if (good > t.good) Object.assign(t, { to, map, good });
      }
    }
    if (t.good < 0.78) continue;
    const { n, v } = t.plan;
    // First by the pixels, each square asked at five spots; then square against square.
    const votes = new Uint8Array(n * n);
    const shade = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let sum = 0;
      let light = 0;
      for (const [dx, dy] of [[0.5, 0.5], [0.3, 0.5], [0.7, 0.5], [0.5, 0.3], [0.5, 0.7]]) {
        const [u, z] = t.map(x + dx, y + dy);
        const px = Math.min(w - 1, Math.max(0, u | 0));
        const py = Math.min(h - 1, Math.max(0, z | 0));
        sum += dark[py * w + px];
        light += grey[py * w + px];
      }
      votes[y * n + x] = sum > 2 ? 1 : 0;
      shade[y * n + x] = light / 5;
    }
    const corners = () => [[0, 0], [n, 0], [n, n], [0, n]].map(([x, y]) => t.map(x, y));
    let text = decode((x, y) => votes[y * n + x], v);
    if (text === null) {
      const local = (x, y) => {
        let low = 255;
        let high = 0;
        for (let j = Math.max(0, y - 3); j <= Math.min(n - 1, y + 3); j++) for (let i = Math.max(0, x - 3); i <= Math.min(n - 1, x + 3); i++) {
          const s = shade[j * n + i];
          if (s < low) low = s;
          if (s > high) high = s;
        }
        return shade[y * n + x] < (low + high) / 2 ? 1 : 0;
      };
      text = decode(local, v);
    }
    if (text !== null) return { text, corners: corners() };
  }
  return null;
}

/* Ways to look at a picture: how far around a pixel to compare, how much darker is
   dark, and whether to take the grain out first. The camera tries them in turn. */
export const LOOKS = [[8, 0.9, false], [32, 0.95, false], [10, 0.92, true]];

/** Reads one QR code from a grey picture (one byte a pixel): { text, corners } or null. */
export function readQr(grey, w, h, looks = LOOKS) {
  for (const [part, share, soft] of looks) {
    const seen = soft ? soften(soften(grey, w, h), w, h) : grey;
    const dark = darkPixels(seen, w, h, Math.round(Math.min(w, h) / part), share);
    for (const marks of groups(findMarks(dark, w, h))) {
      const found = tryMarks(dark, seen, w, h, marks);
      if (found) return found;
    }
  }
  return null;
}

/** The squares themselves, already straight: rows of true and false. For tests. */
export const readSquares = rows => decode((x, y) => (rows[y][x] ? 1 : 0), (rows.length - 17) / 4);

/* =====================================================================
   2. The screen
   ===================================================================== */

/** "Violin-9" from what a label holds, or '' when it is not one of ours. */
export function codeOf(text) {
  const said = String(text || '').trim();
  const from = said.indexOf('#/i/');
  if (from < 0) return /^[A-Za-z][A-Za-z ]{0,15}-\d{1,4}$/.test(said) ? said : '';
  try {
    const code = decodeURIComponent(said.slice(from + 4)).trim();
    return code.length <= 20 && /^[^/?#]+$/.test(code) ? code : '';
  } catch {
    return '';
  }
}

const parts = text => String(text).toLowerCase().match(/[a-z]+|\d+/g) || [];
/** The instruments somebody may mean by "violin 9", "bass 2" or "cello", the exact number first. */
export function matches(query, list) {
  const words = parts(query);
  if (!words.length) return [];
  const exact = item => (words.every(w => parts(item.code + ' ' + item.section).includes(w)) ? 0 : 1);
  return list.filter(item => {
    const has = parts(item.code + ' ' + item.section);
    return words.every(w => has.some(h => h.startsWith(w)));
  }).sort((a, b) => exact(a) - exact(b));
}

/** Counts for a stock check: how many should be here, were seen, are missing, are lent out. */
export function tally(items) {
  const rows = new Map();
  const none = { total: 0, store: 0, seen: 0, missing: 0, lent: 0, Good: 0, Fair: 0, Damaged: 0 };
  const all = { ...none, section: 'All' };
  for (const item of items) {
    if (!rows.has(item.section)) rows.set(item.section, { ...none, section: item.section });
    for (const row of [rows.get(item.section), all]) {
      row.total++;
      row[item.condition]++;
      if (item.expected === 'Loan') row.lent++;
      else {
        row.store++;
        if (item.seen_at) row.seen++; else row.missing++;
      }
    }
  }
  return { rows: [...rows.values()], all };
}

const bySection = items => {
  const sections = new Map();
  for (const item of items) sections.set(item.section, [...(sections.get(item.section) || []), item]);
  return sections;
};

const NOT_YET = 'The scanner needs one more step on the database (16_store_checks.sql). Ask the person who looks after the system.';
const KEEP = 'stso-check';
const SOUND = 'stso-scan-sound';

const STATES = { // what the badge says, and its colour
  free: ['In the store', 'active'], waiting: ['Asked for', 'temp'], collect: ['To collect', 'temp'],
  out: ['On loan', 'plain'], late: ['Overdue', 'locked'], damaged: ['Damaged', 'expired'], gone: ['Written off', 'plain']
};
const STRINGS = /violin|viola|cello|bass$|harp/i;
const FAULTS = {
  strings: ['A string is missing', 'The bridge or a peg is broken', 'The bow needs new hair', 'Crack in the body'],
  wind: ['Keys or valves stick', 'Pads leak', 'Dent in the body', 'The mouthpiece is missing'],
  other: ['Skin or head is torn', 'The stand is broken', 'A part is missing', 'Crack in the body']
};
const faultsFor = section => FAULTS[STRINGS.test(section) && !/clarinet|trombone/i.test(section) ? 'strings' : /percussion|drum|keyboard|piano/i.test(section) ? 'other' : 'wind'];

/** Opens the scanner over the page. t: tools from stso-teachers.js. onClosed runs once, after it closes. */
export function openScanner(t, onClosed) {
  const { element: el, button, ask, dateTime: day } = t;
  const lbtn = (text, kind, action) => button('stso-lbtn' + (kind ? ' ' + kind : ''), text, action);
  const line = (cls, ...bits) => { const p = el('p', cls); p.append(...bits); return p; };
  const strong = text => el('b', '', text);
  const rm = n => 'RM' + Number(n).toLocaleString('en-MY');
  const job = (name, fields) => ask(name, { x05: teacher(), ...fields }, NOT_YET);
  const keep = (key, value) => { try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* optional */ } };
  const kept = key => { try { return localStorage.getItem(key); } catch { return null; } };

  let tab = 'one';
  let codes = []; // every instrument, for typing a code
  let busy = false;
  let changed = false; // the To do list behind is out of date
  let open = true;
  let fromCheck = false; // this card was opened from the stock check, so its button goes back there

  const dlg = el('dialog', 'stso-logins stso-scan');
  dlg.setAttribute('aria-labelledby', 'stso-scan-title');
  const head = el('header', 'stso-logins-head');
  const titles = el('div', 'stso-logins-titles');
  const title = el('h2', '', 'Scan a label');
  title.id = 'stso-scan-title';
  title.tabIndex = -1;
  titles.append(title, el('p', '', 'Hand over, take back, report damage or count the store'));
  const back = lbtn('Back to Home', 'stso-logins-back', close);
  back.prepend(el('span', '', '\u2190 '));
  back.firstChild.setAttribute('aria-hidden', 'true');
  head.append(back, titles);
  const main = el('div', 'stso-logins-main');
  const tabs = el('div', 'stso-scan-tabs');
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'What to do');
  const TABS = { one: ['Scan', showCamera], check: ['Stock check', showCheck], fix: ['Repairs', showRepairs] };
  for (const [key, [name, show]] of Object.entries(TABS)) {
    const pill = button('stso-scan-tab', name, () => { tab = key; mark(); show(); });
    pill.dataset.tab = key;
    tabs.append(pill);
  }
  const mark = () => { for (const pill of tabs.children) pill.setAttribute('aria-pressed', String(pill.dataset.tab === tab)); };
  const body = el('div', 'stso-scan-body');
  main.append(whoField(), body);
  dlg.append(head, tabs, main);

  // Accounts that are not on the Teachers list say who they are, as on the To do list.
  function whoField() {
    const theirs = document.getElementById('todo-teacher');
    if (!theirs) return '';
    const wrap = el('label', 'stso-logins-field');
    const mine = theirs.cloneNode(true);
    mine.id = 'stso-scan-who';
    mine.className = '';
    mine.value = theirs.value;
    mine.addEventListener('change', () => {
      theirs.value = mine.value;
      theirs.dispatchEvent(new Event('change', { bubbles: true }));
    });
    wrap.append(el('span', '', 'Acting as (your name for the record)'), mine);
    return wrap;
  }
  const teacher = () => document.getElementById('todo-teacher')?.value || '';
  /** True when a name can go on the record. Otherwise it asks for one. */
  function named() {
    const mine = dlg.querySelector('#stso-scan-who');
    if (!mine || mine.value) return true;
    mine.focus();
    mine.setCustomValidity('Choose your name first.');
    mine.reportValidity();
    mine.setCustomValidity('');
    return false;
  }

  /* ---------- the camera ---------- */
  const cam = camera();
  function camera() {
    const node = el('div', 'stso-cam');
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('aria-hidden', 'true');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('aria-hidden', 'true');
    const [fill, frame] = ['fill', 'frame'].map(name => {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('class', 'stso-cam-' + name);
      svg.append(path);
      return path;
    });
    const words = el('p', 'stso-cam-say');
    words.setAttribute('role', 'status');
    const light = button('stso-cam-light', 'Light on', async () => {
      const now = light.getAttribute('aria-pressed') !== 'true';
      try {
        await track.applyConstraints({ advanced: [{ torch: now }] });
        light.setAttribute('aria-pressed', String(now));
        light.textContent = now ? 'Light off' : 'Light on';
      } catch { light.hidden = true; }
    });
    light.hidden = true;
    const again = lbtn('Try the camera again', 'stso-cam-again', () => start(onText, 700));
    again.hidden = true;
    node.append(video, svg, words, light, again);

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let track = null;
    let stream = null;
    let detector = null; // the phone's own reader, where there is one
    let onText = null;
    let run = 0; // each start, pause and stop counts one on, so an old loop knows it is over
    let turn = 0;
    let since = 0;
    let rest = 0;
    let awake = null;

    // Four corners that wait in the middle, then jump onto the label.
    const HOME = [[21, 21], [79, 21], [79, 79], [21, 79]];
    let quad = HOME;
    function draw(q) {
      quad = q;
      const part = (c, p) => [c[0] + (p[0] - c[0]) * 0.27, c[1] + (p[1] - c[1]) * 0.27].map(n => n.toFixed(2));
      frame.setAttribute('d', q.map((c, i) => 'M' + part(c, q[(i + 3) % 4]) + 'L' + c.map(n => n.toFixed(2)) + 'L' + part(c, q[(i + 1) % 4])).join(''));
      fill.setAttribute('d', 'M' + q.map(c => c.map(n => n.toFixed(2))).join('L') + 'Z');
    }
    draw(HOME);
    function glide(to, ms) {
      const from = quad;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(to); return Promise.resolve(); }
      return new Promise(done => {
        const t0 = performance.now();
        const step = now => {
          const k = Math.min(1, Math.max(0, (now - t0) / ms));
          const e = 1 - (1 - k) ** 3;
          draw(from.map((c, i) => [c[0] + (to[i][0] - c[0]) * e, c[1] + (to[i][1] - c[1]) * e]));
          if (k < 1 && open) requestAnimationFrame(step); else done();
        };
        requestAnimationFrame(step);
      });
    }
    /** The corners of a label, a little outside it, starting with the one nearest the top left. */
    function around(corners) {
      const mid = [0, 1].map(k => corners.reduce((s, c) => s + c[k], 0) / 4);
      const wide = corners.map(c => c.map((v, k) => mid[k] + (v - mid[k]) * 1.18));
      const turns = [0, 1, 2, 3].map(k => wide.map((_, i) => wide[(i + k) % 4]));
      const far = q => q.reduce((s, c, i) => s + Math.hypot(c[0] - quad[i][0], c[1] - quad[i][1]), 0);
      return turns.sort((a, b) => far(a) - far(b))[0];
    }

    function say(text, kind) {
      words.textContent = text;
      words.className = 'stso-cam-say' + (kind ? ' is-' + kind : '');
    }
    function fail(error) {
      stop();
      node.classList.add('is-off');
      say(!navigator.mediaDevices ? 'This browser cannot open the camera here. Type the code below.'
        : error.name === 'NotAllowedError' ? 'The camera is blocked for this site. Allow it in the browser\'s settings, or type the code below.'
          : error.name === 'NotFoundError' || error.name === 'OverconstrainedError' ? 'No camera on this device. Type the code below.'
            : 'The camera did not start. Another app may be using it. Try again, or type the code below.', 'bad');
      again.hidden = !navigator.mediaDevices;
    }
    /** wait: how long "Starting the camera…" stays at least. A no that comes at once looks as if nothing was tried. */
    async function start(then = onText, wait = 0) {
      onText = then;
      clearTimeout(rest);
      node.classList.remove('is-off', 'is-found');
      again.hidden = true;
      draw(HOME);
      const mine = ++run;
      if (!stream) {
        say('Starting the camera…');
        const seen = new Promise(done => setTimeout(done, wait));
        let got;
        try {
          got = await navigator.mediaDevices.getUserMedia({ audio: false,
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
        } catch (error) {
          await seen;
          if (mine !== run || !open) return;
          fail(error);
          if (wait) again.focus();
          return;
        }
        if (!open || mine !== run) { got.getTracks().forEach(one => one.stop()); return; } // closed, or a code was typed, while the phone was asking
        stream = got;
        [track] = stream.getVideoTracks();
        track.addEventListener('ended', () => { if (stream) fail({ name: 'ended' }); });
        light.hidden = !track.getCapabilities?.().torch;
        light.setAttribute('aria-pressed', 'false');
        light.textContent = 'Light on';
        video.srcObject = stream;
        if (detector === null) {
          detector = false;
          try {
            if ((await window.BarcodeDetector?.getSupportedFormats())?.includes('qr_code')) detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          } catch { /* the reader above does it */ }
        }
      }
      try { await video.play(); } catch { /* a newer start replaced this one */ }
      if (mine !== run || !open) return;
      say('Point at the label on the case.');
      since = Date.now();
      look(mine);
      try { awake ||= await navigator.wakeLock?.request('screen'); } catch { /* optional */ }
      if (awake && !stream) letSleep(); // stopped in the meantime
    }
    function letSleep() {
      awake?.release().catch(() => {});
      awake = null;
    }
    async function look(mine) {
      if (mine !== run || !open) return;
      const side = Math.min(video.videoWidth, video.videoHeight);
      let hit = null;
      if (side && !document.hidden) {
        // The same square of the picture that shows on the screen
        const size = Math.min(side, 640);
        canvas.width = canvas.height = size;
        ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, size, size);
        if (detector) {
          try {
            const [first] = await detector.detect(canvas);
            if (first) hit = { text: first.rawValue, corners: first.cornerPoints.map(p => [p.x, p.y]) };
          } catch { detector = false; }
        }
        if (!detector) {
          const { data } = ctx.getImageData(0, 0, size, size);
          const grey = new Uint8Array(size * size);
          for (let i = 0; i < grey.length; i++) grey[i] = (data[i * 4] * 77 + data[i * 4 + 1] * 151 + data[i * 4 + 2] * 28) >> 8;
          hit = readQr(grey, size, size, [LOOKS[turn++ % LOOKS.length]]);
        }
        if (hit) hit.corners = hit.corners.map(c => c.map(v => v / size * 100));
      }
      if (mine !== run || !open) return;
      if (hit) {
        since = Date.now();
        await onText(hit.text, hit.corners);
      } else if (Date.now() - since > 9000) {
        say('Hold the phone about 20 cm away and keep the label flat. Or type the code below.');
        since = Infinity;
      }
      setTimeout(() => look(mine), 70);
    }
    /** The corners jump onto the label. */
    async function catchIt(corners) {
      node.classList.add('is-found');
      navigator.vibrate?.(60);
      await glide(around(corners), 190);
    }
    async function letGo() {
      node.classList.remove('is-found');
      await glide(HOME, 160);
    }
    /** Keeps the camera ready for the next label, but not for long. */
    function pause() {
      run++;
      video.pause();
      clearTimeout(rest);
      rest = setTimeout(stop, 60000);
    }
    function stop() {
      run++;
      clearTimeout(rest);
      const old = stream;
      stream = track = null;
      old?.getTracks().forEach(one => one.stop());
      video.srcObject = null;
      light.hidden = true;
      letSleep();
    }
    return { node, start, stop, pause, say, catchIt, letGo };
  }

  /* ---------- typing a code ---------- */
  let suggest = () => {}; // fills the list under the box that is on the screen now
  function typing(label, go) {
    const wrap = el('div', 'stso-type');
    const field = el('label', 'stso-logins-field');
    const input = document.createElement('input');
    input.type = 'search';
    input.placeholder = 'For example violin 9';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('autocapitalize', 'none');
    field.append(el('span', '', label), input);
    const list = el('div', 'stso-type-list');
    const pick = code => {
      input.value = '';
      list.replaceChildren();
      go(code);
    };
    suggest = () => {
      const found = matches(input.value, codes).slice(0, 8);
      list.replaceChildren(...found.map(item => lbtn(item.code, '', () => pick(item.code))));
      if (!found.length && input.value.trim() && codes.length) list.append(line('stso-login-note', 'No instrument with that code.'));
    };
    input.addEventListener('input', () => suggest());
    input.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      const said = input.value.trim();
      const [best] = matches(said, codes);
      if (best) pick(best.code); else if (said && !codes.length) pick(said);
    });
    wrap.append(field, list);
    return wrap;
  }
  async function loadCodes() {
    if (codes.length) return;
    try { codes = (await job('store_codes')).items; } catch { return; /* a typed code still goes to the database */ }
    suggest(); // somebody may have typed already
  }

  /* ---------- one instrument ---------- */
  let refused = { text: '', until: 0 }; // a label that did not work, while the phone still points at it
  function showCamera() {
    fromCheck = false;
    body.replaceChildren(cam.node, typing('Or type the code', find));
    cam.start(async (text, corners) => {
      if (text === refused.text && Date.now() < refused.until) return;
      refused = { text, until: Date.now() + 6000 };
      const code = codeOf(text);
      cam.say(code || 'Not an STSO label');
      await cam.catchIt(corners);
      if (code) {
        cam.pause();
        await find(code);
        return;
      }
      cam.say('This is not an STSO label. It says: ' + String(text).slice(0, 60), 'bad');
      await wait(2200);
      await cam.letGo();
    });
    loadCodes();
  }

  async function find(code) {
    if (cam.node.isConnected) cam.say(code);
    try {
      const { item } = await job('store_find', { x03: code });
      if (!open || tab !== 'one') return;
      cam.pause();
      refused.until = 0;
      showItem(item);
    } catch (error) {
      if (!open || tab !== 'one') return;
      if (!cam.node.isConnected) showCamera(); else await cam.start();
      cam.say(error.message, 'bad');
    }
  }
  /** From the stock check or the repairs list to the card of one instrument. */
  function openItem(code, counting) {
    tab = 'one';
    mark();
    cam.stop();
    body.replaceChildren(line('stso-logins-status', 'Loading…'));
    fromCheck = !!counting;
    find(code);
  }

  /** Saves one job from the card, then shows how the instrument stands now. */
  async function save(from, name, fields, was) {
    if (busy) return;
    const { code } = was;
    busy = true;
    const words = from.textContent;
    from.disabled = true;
    from.textContent = 'Saving…';
    let note;
    try {
      note = [(await job(name, fields)).message, 'ok'];
      changed = true;
    } catch (error) {
      note = [error.message, 'error'];
      if (error.network) {
        from.disabled = false;
        from.textContent = words;
        busy = false;
        say(note);
        return;
      }
    }
    try {
      const { item } = await job('store_find', { x03: code });
      if (open && tab === 'one') showItem(item, note, item.state !== was.state);
    } catch {
      if (open && tab === 'one') say(note);
    }
    busy = false;
  }
  /** A message at the top of the card: what was saved, or why not. */
  function say([text, kind]) {
    body.querySelector('.stso-found-say')?.remove();
    const p = el('p', 'stso-login-msg stso-found-say is-' + kind, text);
    p.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    p.tabIndex = -1;
    body.prepend(p);
    p.scrollIntoView({ block: 'center' });
    p.focus({ preventScroll: true });
  }

  function field(label, { hint = '', max = 150, type = 'text' } = {}) {
    const wrap = el('label', 'stso-logins-field');
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = max;
    if (type === 'money') { input.inputMode = 'decimal'; input.placeholder = '0.00'; }
    const name = el('span', '', label);
    wrap.append(name);
    if (hint) wrap.append(el('small', 'stso-login-note', hint));
    wrap.append(input);
    return { wrap, input, name };
  }
  function choice(legend, options, value) {
    const set = el('fieldset', 'stso-choice');
    set.append(el('legend', '', legend));
    for (const option of options) {
      const label = el('label', '');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'stso-choice';
      radio.value = option;
      radio.checked = option === value;
      label.append(radio, el('span', '', option));
      set.append(label);
    }
    return { set, get value() { return set.querySelector('input:checked')?.value || ''; } };
  }
  function problem(input, text) {
    input.parentElement.querySelector('.is-error')?.remove();
    const msg = el('span', 'stso-login-msg is-error', text);
    msg.setAttribute('role', 'alert');
    input.before(msg);
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  }

  /** The card of one instrument. done: a job was just saved, so the next one waits behind
      a line to open. Otherwise a second tap on Hand over would land on Take back. */
  function showItem(item, note, done) {
    const [state, colour] = STATES[item.state] || STATES.free;
    const card = el('article', 'stso-found');
    const top = el('header', 'stso-found-head');
    const name = el('h3', '', item.code);
    name.tabIndex = -1;
    top.append(name, el('span', 'stso-login-badge is-' + colour, state),
      line('stso-found-what', [item.section, item.brand, item.serial_no && 'serial ' + item.serial_no].filter(Boolean).join(', ')
        + '. ' + rm(item.price_rm) + '. ' + (/Good|Fair/.test(item.condition) ? item.condition + ' condition.' : item.condition + '.')));
    if (item.remark && !(item.state === 'damaged' && item.damage.some(d => !d.closed_on && d.what === item.remark))) {
      top.append(line('stso-found-what', 'Note: ' + item.remark));
    }
    card.append(top);

    const loan = item.loan[0];
    const who = loan && loan.name + ', ' + loan.class_name;
    const work = el('section', 'stso-found-job');
    const form = el('div', 'stso-found-job'); // the job to do now, with the card's main button
    let label = '';
    if (item.state === 'collect') {
      label = 'Hand over';
      work.append(line('stso-found-who', 'For ', strong(who)), line('', 'Return by ' + day(loan.due_date) + '.'));
      if (loan.fee_rm != null) work.append(fee(item, loan));
      work.append(slip(loan));
      const go = lbtn('Hand over to ' + loan.name, 'is-hot is-wide', () => save(go, 'handover', { x02: String(loan.loan_id), x03: item.code }, item));
      form.append(go);
    } else if (item.state === 'out' || item.state === 'late') {
      label = 'Take back';
      work.append(line('stso-found-who', 'With ', strong(who)),
        line('', 'Since ' + day(loan.borrow_date) + '. Due ' + day(loan.due_date)
          + (loan.days_late > 0 ? ', ' : '.'), ...(loan.days_late > 0 ? [strong(loan.days_late + (loan.days_late === 1 ? ' day late.' : ' days late.'))] : [])));
      if (loan.fee_rm != null) work.append(fee(item, loan));
      const now = choice('Condition now', ['Good', 'Fair', 'Damaged'], item.condition);
      const why = field('Note (optional)', { hint: 'Students can see this, so leave names out.' });
      now.set.addEventListener('change', () => {
        why.name.textContent = now.value === 'Damaged' ? 'What is wrong with it?' : 'Note (optional)';
      });
      const go = lbtn('Take back ' + item.code, 'is-hot is-wide', () => {
        if (!named()) return;
        const text = why.input.value.trim();
        if (now.value === 'Damaged' && !text) { problem(why.input, 'Write what is wrong with it.'); return; }
        save(go, 'return', { x02: String(loan.loan_id), x03: item.code, x04: text, x06: now.value }, item);
      });
      form.append(now.set, why.wrap, go);
    } else if (item.state === 'damaged') {
      label = 'It is repaired';
      const last = item.damage.find(d => !d.closed_on);
      if (last) {
        work.append(line('stso-found-who', strong(last.what)),
          line('', 'Reported ' + day(last.reported_on) + ' by ' + last.reported_by + '.' + (last.last_with ? ' Last with ' + last.last_with + '.' : '')));
      }
      const now = choice('Condition after the repair', ['Good', 'Fair'], 'Good');
      const did = field('What was done (optional)');
      const cost = field('Cost in RM (optional)', { type: 'money', max: 9 });
      const go = lbtn('Mark as repaired', 'is-hot is-wide', () => {
        if (!named()) return;
        const amount = cost.input.value.replace(/^\s*RM\s*/i, '').replace(/,/g, '').trim();
        if (amount && !/^\d{1,5}(\.\d{1,2})?$/.test(amount)) { problem(cost.input, 'Type the cost as a number, for example 45 or 45.50.'); return; }
        save(go, 'store_fixed', { x03: item.code, x04: did.input.value.trim(), x06: now.value, x07: amount }, item);
      });
      form.append(now.set, did.wrap, cost.wrap, go);
    } else if (item.state === 'gone') {
      work.append(line('stso-found-who', 'Written off. It must not be lent.'));
    } else {
      if (item.asked.length) {
        for (const one of item.asked) {
          work.append(line('stso-found-who', 'Asked for by ', strong(one.name + ', ' + one.class_name)), line('', 'Sent ' + day(one.request_date) + '. Nobody has decided yet.'));
        }
        label = 'Decide';
        form.append(lbtn('Open the request', 'is-hot is-wide', () => { close(); t.choose('decide', item.code); }));
      } else {
        work.append(line('stso-found-who', 'In the store, free to lend.'));
      }
    }
    if (label && !done) work.append(form);
    card.append(work);
    if (label && done) {
      const later = el('details', 'stso-found-more');
      later.append(el('summary', '', label), form);
      card.append(later);
    }
    if (item.state === 'free' || item.state === 'waiting') card.append(damageForm(item));

    if (item.history.length) {
      card.append(more('Borrowed before (' + item.history.length + ')', item.history.map(h =>
        [h.name + ', ' + h.class_name, day(h.borrow_date) + ' to ' + day(h.return_date)])));
    }
    const past = item.damage.filter(d => d.closed_on);
    if (past.length) {
      card.append(more('Repairs (' + past.length + ')', past.map(d => [d.what, 'Reported ' + day(d.reported_on) + '. ' + d.outcome + ' ' + day(d.closed_on)
        + (d.cost_rm != null ? ', ' + rm(d.cost_rm) : '') + '.' + (d.repair_note ? ' ' + d.repair_note : '')])));
    }
    const next = lbtn(fromCheck ? 'Back to the stock check' : 'Scan the next label', label && !done ? 'is-wide' : 'is-hot is-wide',
      fromCheck ? () => { tab = 'check'; mark(); showCheck(); } : showCamera);
    body.replaceChildren(card, next);
    if (note) say(note);
    else { name.focus({ preventScroll: true }); dlg.scrollTop = 0; }
  }

  function more(label, rows) {
    const box = el('details', 'stso-found-more');
    const list = el('ul', '');
    for (const [a, b] of rows) {
      const li = el('li', '');
      li.append(strong(a), ' ', el('span', '', b));
      list.append(li);
    }
    box.append(el('summary', '', label), list);
    return box;
  }
  function fee(item, loan) {
    const row = el('div', 'todo-fee' + (loan.fee_paid ? ' is-paid' : ''));
    row.append(loan.fee_paid ? 'Fee paid' : 'Fee ' + rm(loan.fee_rm) + ' not paid yet');
    if (!loan.fee_paid) {
      const paid = lbtn('Mark paid…', '', () => {
        if (window.confirm('Record ' + rm(loan.fee_rm) + ' from ' + loan.name + ' as paid?')) save(paid, 'paid', { x02: String(loan.loan_id) }, item);
      });
      row.append(paid);
    }
    return row;
  }
  /** Who signed for this loan, with its slip behind a button. Stays empty when the database has no signatures. */
  function slip(loan) {
    const place = el('div', 'stso-found-slip');
    ask('sign_view', { x02: String(loan.loan_id) }).then(signed => place.replaceChildren(t.signedLine(signed, loan.loan_id, loan.borrow_date ? 'out' : 'handover')), () => {});
    return place;
  }
  function damageForm(item) {
    const box = el('details', 'stso-found-more');
    const what = field('What is wrong with it?', { hint: 'Only teachers see this.', max: 200 });
    const quick = el('div', 'stso-type-list');
    for (const fault of faultsFor(item.section)) quick.append(lbtn(fault, '', () => { what.input.value = fault; what.input.focus(); }));
    const go = lbtn('Report the damage', 'is-danger-solid is-wide', () => {
      if (!named()) return;
      if (!what.input.value.trim()) { problem(what.input, 'Write what is wrong with it.'); return; }
      save(go, 'store_damage', { x03: item.code, x04: what.input.value.trim() }, item);
    });
    const form = el('div', 'stso-found-job');
    form.append(quick, what.wrap, go);
    box.append(el('summary', '', 'Report damage'), form);
    return box;
  }

  /* ---------- stock check ---------- */
  let check = null;
  let waiting = new Set(); // seen here, not saved yet
  let sending = null;
  let sound = kept(SOUND) !== 'off';
  let audio = null;

  /** The A an orchestra tunes to when an instrument is counted, a low note when something is wrong. */
  function note(good) {
    if (!sound) return;
    try {
      audio ||= new AudioContext();
      const tone = audio.createOscillator();
      const loud = audio.createGain();
      tone.frequency.value = good ? 440 : 196;
      loud.gain.setValueAtTime(0.0001, audio.currentTime);
      loud.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + 0.02);
      loud.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + (good ? 0.22 : 0.4));
      tone.connect(loud).connect(audio.destination);
      tone.start();
      tone.stop(audio.currentTime + 0.45);
    } catch { /* silent */ }
  }
  const remember = () => keep(KEEP, waiting.size ? JSON.stringify({ id: check.check_id, codes: [...waiting] }) : null);
  function take(next) {
    check = next;
    waiting = new Set();
    if (!check) return;
    try {
      const old = JSON.parse(kept(KEEP));
      if (old?.id === check.check_id) for (const code of old.codes) waiting.add(code);
    } catch { /* nothing kept */ }
    for (const item of check.items) if (waiting.has(item.code)) item.seen_at ||= 'now';
    if (waiting.size) send();
  }
  /** Sends what was counted. Without a signal it stays on this phone and is tried again. */
  function send() {
    if (sending || !waiting.size || !open) return;
    sending = setTimeout(async () => {
      const batch = [...waiting].slice(0, 200);
      const id = check?.check_id;
      try {
        const { seen } = await job('store_check_tick', { x02: String(id), x03: batch.join(','), x04: '1' });
        if (!open || check?.check_id !== id) return;
        for (const code of batch) waiting.delete(code);
        const all = new Set(seen.map(s => s.code));
        for (const item of check.items) if (all.has(item.code)) item.seen_at ||= 'now';
        sending = null;
        remember();
        paint();
        send();
      } catch (error) {
        sending = null;
        paint();
        if (error.network) setTimeout(send, 5000);
        else { waiting.clear(); remember(); showCheck(error.message); }
      }
    }, 700);
  }

  let paint = () => {};
  async function showCheck(trouble) {
    cam.stop();
    body.replaceChildren(line('stso-logins-status', 'Loading…'));
    let result;
    try {
      result = await job('store_check');
    } catch (error) {
      if (open && tab === 'check') body.replaceChildren(line('stso-logins-status is-error', error.message), lbtn('Try again', '', () => showCheck()));
      return;
    }
    if (!open || tab !== 'check') return;
    take(result.check || null);
    if (check) count(); else checkHome(result.past || []);
    if (typeof trouble === 'string') say([trouble, 'error']);
  }

  function checkHome(past) {
    const intro = el('section', 'stso-found');
    const steps = el('ol', 'stso-steps');
    for (const text of ['Press Start. The list of what should be in the store is saved.',
      'Walk along the shelves and scan each case. You can also tick instruments by hand.',
      'Finish. You get a list of what was not found, by section, to print or keep.']) steps.append(el('li', '', text));
    const go = lbtn('Start a stock check', 'is-hot is-wide', async () => {
      if (busy || !named()) return;
      busy = true;
      go.disabled = true;
      try {
        take((await job('store_check_start')).check);
        count();
      } catch (error) {
        go.disabled = false;
        say([error.message, 'error']);
      }
      busy = false;
    });
    intro.append(el('h3', '', 'Count the store'), steps,
      line('stso-login-note', 'Several teachers can count together, each with their own phone. Instruments that students have are listed too, and are not counted as missing.'), go);
    body.replaceChildren(intro);
    if (!past.length) return;
    const old = el('section', 'stso-past');
    old.append(el('h3', '', 'Earlier stock checks'));
    for (const one of past) {
      const row = lbtn('', 'stso-past-row', async () => {
        try {
          showReport((await job('store_check_view', { x02: String(one.check_id) })).check);
        } catch (error) { say([error.message, 'error']); }
      });
      row.append(strong(day(one.finished_at)), el('span', '', (one.missing ? one.missing + ' of ' + one.in_store + ' not found' : 'All ' + one.in_store + ' found') + ', by ' + one.finished_by));
      old.append(row);
    }
    body.append(old);
  }

  function count() {
    const by = new Map(check.items.map(item => [item.code.toUpperCase(), item]));
    let last = '';
    let lastAt = 0;
    const saw = el('p', 'stso-saw');
    saw.setAttribute('role', 'status');
    const bar = document.createElement('progress');
    const sum = line('stso-logins-count');
    const net = line('stso-login-note');
    net.setAttribute('role', 'status');
    const lists = el('div', 'stso-count');
    const opened = new Set(['find']); // which lists are open

    function heard(text, kind, extra) {
      saw.className = 'stso-saw is-' + kind;
      saw.replaceChildren(text, ...(extra ? [extra] : []));
    }
    async function seen(code, byHand) {
      let item = by.get(code.toUpperCase());
      if (!item) { // added to the list after this check began, or not ours at all
        try {
          await job('store_check_tick', { x02: String(check.check_id), x03: code, x04: '1' });
          const fresh = (await job('store_check')).check;
          item = fresh?.items.find(i => i.code.toUpperCase() === code.toUpperCase());
          if (item) { check.items.push(item); by.set(item.code.toUpperCase(), item); }
        } catch { /* said below */ }
        if (!item) { note(false); heard(code + ' is not in the instrument list.', 'bad'); return; }
      } else if (item.seen_at) {
        if (!byHand) heard(item.code + ' was already counted.', 'ok');
        return;
      } else {
        item.seen_at = 'now';
        waiting.add(item.code);
        remember();
        send();
      }
      if (item.expected === 'Loan') {
        note(false);
        heard(item.code + ' is here, but the record says ' + (item.holder || 'a student') + ' has it. ', 'bad',
          lbtn('Open ' + item.code, '', () => openItem(item.code, true)));
      } else {
        note(true);
        heard(item.code + ' counted.' + (item.condition === 'Damaged' ? ' It is marked as damaged.' : ''), 'ok');
      }
      paint();
    }
    async function unsee(item) {
      item.seen_at = null;
      waiting.delete(item.code);
      remember();
      paint();
      try {
        await job('store_check_tick', { x02: String(check.check_id), x03: item.code, x04: '0' });
      } catch (error) {
        item.seen_at = 'now';
        paint();
        heard(error.message, 'bad');
      }
    }

    paint = () => {
      if (!lists.isConnected && lists.childElementCount) return;
      const { all } = tally(check.items);
      bar.max = Math.max(1, all.store);
      bar.value = all.seen;
      sum.replaceChildren(strong(all.seen + ' of ' + all.store), ' counted' + (all.missing ? ', ' + all.missing + ' to find' : '. Everything is here'));
      net.textContent = waiting.size ? waiting.size + (waiting.size === 1 ? ' is' : ' are') + ' waiting to be saved. Keep this page open.' : '';
      const focus = document.activeElement?.dataset?.next;
      const group = (key, label, items, act) => {
        const box = el('details', 'stso-found-more');
        box.open = opened.has(key);
        box.addEventListener('toggle', () => { if (box.open) opened.add(key); else opened.delete(key); });
        box.append(el('summary', '', label + ' (' + items.length + ')'));
        for (const [section, own] of bySection(items)) {
          const row = el('div', 'stso-count-row');
          row.append(el('h4', '', section));
          own.forEach((item, i) => {
            const chip = act ? button('stso-chip', item.code, () => act(item)) : el('span', 'stso-chip is-still', item.code);
            if (act) {
              chip.dataset.code = item.code;
              chip.dataset.next = (own[i + 1] || own[i - 1] || {}).code || '';
              chip.setAttribute('aria-pressed', String(!!item.seen_at));
            }
            if (item.holder) chip.append(el('small', '', item.holder));
            row.append(chip);
          });
          box.append(row);
        }
        return box;
      };
      const store = check.items.filter(i => i.expected === 'Store');
      const lent = check.items.filter(i => i.expected === 'Loan');
      const odd = lent.filter(i => i.seen_at);
      lists.replaceChildren(
        ...(odd.length ? [group('odd', 'Here, but recorded as lent', odd, unsee)] : []),
        group('find', 'Still to find', store.filter(i => !i.seen_at), item => seen(item.code, true)),
        group('seen', 'Counted', store.filter(i => i.seen_at), unsee),
        group('lent', 'With students', lent.filter(i => !i.seen_at), item => seen(item.code, true)));
      if (focus) lists.querySelector('[data-code="' + CSS.escape(focus) + '"]')?.focus();
    };

    const loud = lbtn(sound ? 'Sound is on' : 'Sound is off', '', () => {
      sound = !sound;
      keep(SOUND, sound ? null : 'off');
      loud.textContent = sound ? 'Sound is on' : 'Sound is off';
      loud.setAttribute('aria-pressed', String(sound));
      note(true);
    });
    loud.setAttribute('aria-pressed', String(sound));
    const finish = lbtn('Finish the stock check', 'is-hot', async () => {
      if (busy || !named()) return;
      if (waiting.size) { say(['Some instruments are still waiting to be saved. Wait for the connection, then finish.', 'error']); send(); return; }
      const { all } = tally(check.items);
      if (all.missing && !window.confirm(all.missing + (all.missing === 1 ? ' instrument is' : ' instruments are') + ' not counted yet. Finish, and save '
        + (all.missing === 1 ? 'it' : 'them') + ' as not found?')) return;
      busy = true;
      finish.disabled = true;
      try {
        const result = await job('store_check_finish', { x02: String(check.check_id) });
        cam.stop();
        check = null;
        showReport(result.check, result.message);
      } catch (error) {
        finish.disabled = false;
        say([error.message, 'error']);
      }
      busy = false;
    });
    const cancel = lbtn('Cancel this check', 'is-danger', async () => {
      if (busy || !window.confirm('Cancel this stock check? What was counted is deleted.')) return;
      busy = true;
      try {
        await job('store_check_cancel', { x02: String(check.check_id) });
        waiting.clear();
        keep(KEEP, null);
        await showCheck();
      } catch (error) { say([error.message, 'error']); }
      busy = false;
    });
    const acts = el('div', 'stso-login-acts');
    acts.append(finish, loud);
    const totals = el('section', 'stso-found stso-count-now');
    totals.append(saw, sum, bar, net, acts);
    const end = el('div', 'stso-login-acts');
    end.append(line('stso-login-note', 'Started ' + day(check.started_at) + ' by ' + check.started_by + '.'), cancel);
    body.replaceChildren(cam.node, totals, typing('Or type the code', code => seen(code)), lists, end);
    heard('Scan the first case.', 'plain');
    paint();
    loadCodes();
    cam.start(async (text, corners) => {
      const code = codeOf(text);
      const again = text === last && Date.now() - lastAt < 2500; // still holding the phone over it
      last = text;
      lastAt = Date.now();
      if (again) return;
      await cam.catchIt(corners);
      if (code) await seen(code);
      else { note(false); heard('This is not an STSO label.', 'bad'); }
      await wait(350);
      await cam.letGo();
    });
  }

  function showReport(done, message) {
    const { rows, all } = tally(done.items);
    const missing = done.items.filter(i => i.expected === 'Store' && !i.seen_at);
    const odd = done.items.filter(i => i.expected === 'Loan' && i.seen_at);
    const page = el('article', 'stso-found stso-report');
    page.append(el('h3', '', 'Stock check, ' + day(done.finished_at)), line('', 'Finished by ' + done.finished_by + '. '
      + all.seen + ' of ' + all.store + ' found in the store, ' + all.lent + ' with students.'));
    const lost = el('section', 'stso-report-lost');
    lost.append(el('h4', '', missing.length ? 'Not found (' + missing.length + ')' : 'Everything was found'));
    const listed = items => {
      const list = el('dl', '');
      for (const [section, own] of bySection(items)) {
        const row = el('div', '');
        row.append(el('dt', '', section), ...own.map(item => { const dd = el('dd', ''); dd.append(strong(item.code), ' ' + item.brand); return dd; }));
        list.append(row);
      }
      return list;
    };
    if (missing.length) lost.append(listed(missing));
    if (odd.length) lost.append(el('h4', '', 'In the store, but recorded as lent (' + odd.length + ')'), listed(odd));
    const table = (caption, heads, keys) => {
      const wrap = el('div', 'stso-report-table');
      const node = el('table', '');
      node.append(el('caption', '', caption));
      const top = el('tr', '');
      for (const text of heads) { const th = el('th', '', text); th.scope = 'col'; top.append(th); }
      const thead = el('thead', '');
      thead.append(top);
      const tbody = el('tbody', '');
      for (const row of [...rows, all]) {
        const tr = el('tr', row === all ? 'is-all' : '');
        const th = el('th', '', row.section);
        th.scope = 'row';
        tr.append(th, ...keys.map(key => el('td', '', String(row[key]))));
        tbody.append(tr);
      }
      node.append(thead, tbody);
      wrap.append(node);
      return wrap;
    };
    page.append(lost, table('By section', ['Section', 'Total', 'Found', 'Not found', 'Lent'], ['total', 'seen', 'missing', 'lent']),
      table('By condition', ['Section', 'Good', 'Fair', 'Damaged'], ['Good', 'Fair', 'Damaged']));
    const acts = el('div', 'stso-login-acts');
    acts.append(lbtn('Print the report', 'is-hot', () => t.printReport('Stock check, ' + day(done.finished_at), page.cloneNode(true))), lbtn('Back to stock checks', '', () => showCheck()));
    body.replaceChildren(page, acts);
    dlg.scrollTop = 0;
    if (message) say([message, 'ok']);
  }

  /* ---------- repairs ---------- */
  async function showRepairs() {
    cam.stop();
    body.replaceChildren(line('stso-logins-status', 'Loading…'));
    let result;
    try {
      result = await job('store_repairs');
    } catch (error) {
      if (open && tab === 'fix') body.replaceChildren(line('stso-logins-status is-error', error.message), lbtn('Try again', '', showRepairs));
      return;
    }
    if (!open || tab !== 'fix') return;
    const list = el('section', 'stso-found');
    list.append(el('h3', '', result.open.length ? 'Waiting for repair (' + result.open.length + ')' : 'Nothing is waiting for repair'));
    const rows = el('div', 'stso-rows');
    for (const one of result.open) {
      const row = button('stso-row', null, () => openItem(one.code));
      row.append(strong(one.code), el('span', '', one.what),
        el('small', '', 'Since ' + day(one.reported_on) + ', reported by ' + one.reported_by + '.' + (one.last_with ? ' Last with ' + one.last_with + '.' : '')));
      rows.append(row);
    }
    if (result.open.length) list.append(rows);
    body.replaceChildren(list);
    if (result.years.length) {
      const money = el('section', 'stso-found');
      money.append(el('h3', '', 'What repairs cost'));
      for (const y of result.years) money.append(line('stso-year', strong(y.year), ' ' + y.repairs + (y.repairs === 1 ? ' repair, ' : ' repairs, ') + rm(y.cost_rm)));
      body.append(money);
    }
  }

  /* ---------- opening and closing ---------- */
  const wait = ms => new Promise(done => { setTimeout(done, ms); });
  const onHide = () => {
    if (document.hidden) cam.stop();
    else if (cam.node.isConnected) cam.start();
  };
  function close() {
    if (!open) return;
    open = false;
    cam.stop();
    audio?.close().catch(() => {});
    document.removeEventListener('visibilitychange', onHide);
    dlg.close();
    dlg.remove();
    onClosed();
    if (changed) window.apex?.region('todo').refresh();
  }
  dlg.addEventListener('cancel', event => { event.preventDefault(); close(); });
  document.addEventListener('visibilitychange', onHide);
  document.body.append(dlg);
  dlg.showModal();
  title.focus();
  mark();
  showCamera();
  return { close };
}
