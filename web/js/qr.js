/* A small QR code maker (ISO/IEC 18004), so labels need no outside service.
   Byte mode, versions 1 to 10. Level Q still scans with about a quarter of the
   code scratched or dirty, which suits an instrument case. Level M (about a
   seventh) needs fewer squares, so they can be bigger on a small sticker.
   qrMatrix(text) returns rows of true/false; qrSvg(text) draws it. */

const LEVELS = { // bits: the level's number in the code; ecc: correction bytes per block, by version
  Q: { bits: 3, ecc: [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24], blocks: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8] },
  M: { bits: 0, ecc: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], blocks: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5] },
};

const alignAt = (v) => {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2;
  const step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
  const out = [6];
  for (let p = v * 4 + 10; out.length < n; p -= step) out.splice(1, 0, p);
  return out;
};
function rawBytes(v) {
  let bits = (16 * v + 128) * v + 64;
  if (v >= 2) { const n = Math.floor(v / 7) + 2; bits -= (25 * n - 10) * n - 55; if (v >= 7) bits -= 36; }
  return Math.floor(bits / 8);
}

/* Reed-Solomon over GF(256) */
function mul(a, b) {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((b >>> i) & 1) * a; }
  return z;
}
function divisor(degree) {
  const out = new Array(degree - 1).fill(0).concat(1);
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < degree; j += 1) { out[j] = mul(out[j], root); if (j + 1 < degree) out[j] ^= out[j + 1]; }
    root = mul(root, 2);
  }
  return out;
}
function remainder(data, div) {
  const out = new Array(div.length).fill(0);
  for (const b of data) {
    const f = b ^ out.shift();
    out.push(0);
    div.forEach((c, i) => { out[i] ^= mul(c, f); });
  }
  return out;
}

function codewords(bytes, v, { ecc: ECC, blocks: BLOCKS }) {
  const room = rawBytes(v) - ECC[v] * BLOCKS[v];
  const bits = [];
  const put = (val, n) => { for (let i = n - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1); };
  put(4, 4);
  put(bytes.length, v < 10 ? 8 : 16);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, room * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < room; pad ^= 0xec ^ 0x11) data.push(pad);

  const all = rawBytes(v);
  const n = BLOCKS[v];
  const short = n - (all % n);
  const size = Math.floor(all / n);
  const div = divisor(ECC[v]);
  const blocks = [];
  for (let i = 0, k = 0; i < n; i += 1) {
    const part = data.slice(k, k + size - ECC[v] + (i < short ? 0 : 1));
    k += part.length;
    const ecc = remainder(part, div);
    if (i < short) part.push(null); // keeps the columns lined up; skipped below
    blocks.push(part.concat(ecc));
  }
  const out = [];
  for (let i = 0; i < blocks[0].length; i += 1) blocks.forEach((b) => { if (b[i] !== null) out.push(b[i]); });
  return out;
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** How hard a pattern is to scan (rules 1 to 4 of the standard): lower is better. */
function penalty(m) {
  const n = m.length;
  let p = 0;
  let dark = 0;
  const lines = [...m, ...m.map((_, x) => m.map((row) => row[x]))];
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i <= n; i += 1) {
      if (i < n && line[i] === line[i - 1]) { run += 1; continue; }
      if (run >= 5) p += run - 2;
      run = 1;
    }
    const s = line.map((c) => (c ? '1' : '0')).join('');
    for (let i = s.indexOf('1011101'); i >= 0; i = s.indexOf('1011101', i + 1)) {
      if (`0000${s}`.slice(i, i + 4) === '0000' || `${s}0000`.slice(i + 7, i + 11) === '0000') p += 40;
    }
  }
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      if (m[y][x]) dark += 1;
      if (y && x && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) p += 3;
    }
  }
  return p + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
}

export function qrMatrix(text, level = 'Q') {
  const L = LEVELS[level];
  const bytes = [...new TextEncoder().encode(text)];
  let v = 1;
  while (v <= 10 && (rawBytes(v) - L.ecc[v] * L.blocks[v]) * 8 < 4 + (v < 10 ? 8 : 16) + bytes.length * 8) v += 1;
  if (v > 10) throw new Error('This text is too long for a label.');
  const n = v * 4 + 17;
  const m = Array.from({ length: n }, () => new Array(n).fill(false));
  const fixed = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (x, y, on) => { if (x >= 0 && y >= 0 && x < n && y < n) { m[y][x] = on; fixed[y][x] = true; } };

  for (let i = 0; i < n; i += 1) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let y = -4; y <= 4; y += 1) for (let x = -4; x <= 4; x += 1) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
  }
  const al = alignAt(v);
  al.forEach((cx, i) => al.forEach((cy, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
    for (let y = -2; y <= 2; y += 1) for (let x = -2; x <= 2; x += 1) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  }));
  const format = (mask) => {
    const d = (L.bits << 3) | mask;
    let r = d;
    for (let i = 0; i < 10; i += 1) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const bits = ((d << 10) | r) ^ 0x5412;
    const bit = (i) => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i += 1) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i += 1) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i += 1) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i += 1) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  };
  format(0);
  if (v >= 7) {
    let r = v;
    for (let i = 0; i < 12; i += 1) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const bits = (v << 12) | r;
    for (let i = 0; i < 18; i += 1) { const on = ((bits >>> i) & 1) === 1; const a = n - 11 + (i % 3); const b = Math.floor(i / 3); set(a, b, on); set(b, a, on); }
  }

  const data = codewords(bytes, v, L);
  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < n; k += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const y = ((right + 1) & 2) === 0 ? n - 1 - k : k;
        if (!fixed[y][x] && i < data.length * 8) { m[y][x] = ((data[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i += 1; }
      }
    }
  }
  const flip = (mask) => { for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) if (!fixed[y][x] && MASKS[mask](x, y)) m[y][x] = !m[y][x]; };
  let best = 0;
  let least = Infinity;
  for (let k = 0; k < 8; k += 1) { flip(k); format(k); const p = penalty(m); if (p < least) { least = p; best = k; } flip(k); }
  flip(best);
  format(best);
  return m;
}

/** Black on white with the quiet edge scanners need. */
export function qrSvg(text, label = '') {
  const m = qrMatrix(text);
  const n = m.length + 8;
  const d = m.map((row, y) => row.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('')).join('');
  return `<svg class="qr" viewBox="0 0 ${n} ${n}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'} shape-rendering="crispEdges"><path fill="#fff" stroke="none" d="M0 0h${n}v${n}H0z"/><path fill="#000" stroke="none" d="${d}"/></svg>`;
}
