/* Signing with a finger, a mouse or a pen. The drawing is kept as one short line
   of text, "M12 80L14 78L18 70M40 60L...": M starts a stroke, L carries on, all in
   whole numbers inside a box of BOX.w by BOX.h. That is small enough to send as a
   form field, and holds nothing but the shape of the ink (no speed, no pressure). */

export const BOX = { w: 600, h: 240 };
const MOST = 3900; // characters; the database keeps up to 4000
const LEAST_INK = 120; // how far the pen must travel in all, so a dot or a slip of the finger is not a signature

/** "M1 2L3 4" as strokes: [[[1, 2], [3, 4]]]. Anything unexpected gives no strokes. */
export function strokesOf(d) {
  if (!/^M[ML0-9 -]+$/.test(d || '')) return [];
  return d.slice(1).split('M').map((s) => s.split('L').map((p) => p.split(' ').map(Number)))
    .filter((s) => s.length && s.every((p) => p.length === 2 && p.every(Number.isFinite)));
}

const textOf = (strokes) => strokes.map((s) => `M${s.map((p) => p.join(' ')).join('L')}`).join('');

/** Drops the points a line doesn't need (Ramer, Douglas and Peucker). */
function thin(points, slack) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points[points.length - 1]];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len = Math.hypot(dx, dy);
  let far = 0;
  let at = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const p = points[i];
    const off = len ? Math.abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / len : Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (off > far) { far = off; at = i; }
  }
  if (far <= slack) return [a, b];
  return [...thin(points.slice(0, at + 1), slack).slice(0, -1), ...thin(points.slice(at), slack)];
}

/** Strokes as the text that is sent: whole numbers, and short enough for the database. */
export function pack(strokes) {
  const clean = strokes.filter((s) => s.length).map((s) => (s.length === 1 ? [s[0], s[0]] : s)); // a dot is a line to itself
  let out = '';
  for (let slack = 0.7; slack < 40; slack *= 1.5) {
    out = textOf(clean.map((s) => thin(s, slack).map(([x, y]) => [
      Math.min(BOX.w, Math.max(0, Math.round(x))), Math.min(BOX.h, Math.max(0, Math.round(y)))])));
    if (out.length <= MOST) return out;
  }
  return ''; // thousands of separate dots: not a signature
}

/** How far the pen went, in box units. */
export const inkLength = (d) => strokesOf(d).reduce((t, s) => t + s.reduce((u, p, i) => (i ? u + Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) : 0), 0), 0);
export const isSigned = (d) => inkLength(d) >= LEAST_INK && (d.match(/L/g) || []).length >= 4;

/** The same strokes with their corners rounded off, for an SVG path. */
export function smooth(d) {
  return strokesOf(d).map((s) => {
    if (s.length < 3) return `M${s[0].join(' ')}L${s[s.length - 1].join(' ')}`;
    let out = `M${s[0].join(' ')}`;
    for (let i = 1; i < s.length - 1; i += 1) {
      const end = i === s.length - 2 ? s[i + 1] : [(s[i][0] + s[i + 1][0]) / 2, (s[i][1] + s[i + 1][1]) / 2];
      out += `Q${s[i].join(' ')} ${end.join(' ')}`;
    }
    return out;
  }).join('');
}

/** A signature to look at. With write, it is written out stroke by stroke. */
export function signatureSvg(d, { label = 'Signature', write = false } = {}) {
  const total = inkLength(d) || 1;
  let before = 0;
  const paths = strokesOf(d).map((s) => {
    const one = textOf([s]);
    const len = Math.max(1, inkLength(one));
    const style = write ? ` pathLength="1" style="--at:${(before / total).toFixed(3)};--for:${(len / total).toFixed(3)}"` : '';
    before += len;
    return `<path d="${smooth(one)}"${style}/>`;
  }).join('');
  return `<svg class="ink${write ? ' is-writing' : ''}" viewBox="0 0 ${BOX.w} ${BOX.h}" role="img" aria-label="${label}">${paths}</svg>`;
}

/** Turns the box into something to sign in. Calls onInk(text) after every stroke. */
export function startPad(pad, d, onInk) {
  const ink = pad.querySelector('.ink-now');
  const strokes = strokesOf(d);
  let now = null; // the stroke being drawn
  let pen = null; // the finger drawing it; a second one is ignored
  const place = (e) => {
    const r = pad.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * BOX.w, ((e.clientY - r.top) / r.height) * BOX.h];
  };
  const draw = () => {
    const all = [...strokes, now].map((s) => (s.length === 1 ? [s[0], s[0]] : s));
    ink.setAttribute('d', smooth(textOf(all.map((s) => s.map(([x, y]) => [Math.round(x), Math.round(y)])))));
  };
  pad.addEventListener('pointerdown', (e) => {
    if (now || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault(); // no text selection
    pad.setPointerCapture(e.pointerId);
    pen = e.pointerId;
    now = [place(e)];
    pad.classList.add('has-ink');
    draw();
  });
  pad.addEventListener('pointermove', (e) => {
    if (!now || e.pointerId !== pen) return;
    const steps = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const p of steps.length ? steps : [e]) {
      const [x, y] = place(p);
      const last = now[now.length - 1];
      if (Math.hypot(x - last[0], y - last[1]) >= 1.5) now.push([x, y]);
    }
    draw();
  });
  const lift = (e) => {
    if (!now || e.pointerId !== pen) return;
    strokes.push(now);
    now = null;
    onInk(pack(strokes));
  };
  pad.addEventListener('pointerup', lift);
  pad.addEventListener('pointercancel', lift);
}
