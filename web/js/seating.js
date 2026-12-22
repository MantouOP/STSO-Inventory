/* The stage: every instrument the orchestra owns, drawn as a seat in the
   orchestra's own seating plan. Strings sit in front of the conductor,
   then woodwind, brass, and percussion at the back.

     filled seat = free     ring = out on loan     ring with a slash = in repair

   seatPlan() only does arithmetic (no page needed, so tests can run it).
   seatMap() turns the plan into an SVG. The picture is an extra: every page
   that shows it also has the same numbers as a normal list of links. */

import { esc, plural } from './ui.js';

export const FAMILIES = [
  ['Strings', ['Violin', 'Viola', 'Cello', 'Double Bass']],
  ['Woodwind', ['Piccolo', 'Flute', 'Oboe', 'Clarinet', 'Bass Clarinet', 'Bassoon', 'Alto Saxophone', 'Tenor Saxophone', 'Baritone Saxophone']],
  ['Brass', ['French Horn', 'Double French Horn', 'Trumpet', 'Trombone', 'Bass Trombone', 'Euphonium', 'Tuba']],
  ['Percussion', ['Percussion']],
];
const FAMILY = new Map(FAMILIES.flatMap(([f, names]) => names.map((n) => [n, f])));
/** A section added later without a place in the plan sits with the percussion, at the back. */
export const familyOf = (name) => FAMILY.get(name) || 'Percussion';

/** Sections grouped by family, front of the stage first, each in seating order. */
export function byFamily(sections) {
  return FAMILIES.map(([family, order]) => {
    const at = (s) => (order.includes(s.name) ? order.indexOf(s.name) : order.length);
    return { family, sections: sections.filter((s) => s.total && familyOf(s.name) === family).sort((a, b) => at(a) - at(b)) };
  }).filter((g) => g.sections.length);
}

export const STAGE = { w: 920, h: 474, cx: 460, cy: 462, inner: 186, outer: 446 };
const round = (n) => Math.round(n * 10) / 10;

/** Shares `count` seats over rows, longer rows getting more. */
function share(count, radii) {
  const all = radii.reduce((a, b) => a + b, 0);
  const exact = radii.map((r) => (count * r) / all);
  const out = exact.map(Math.floor);
  let left = count - out.reduce((a, b) => a + b, 0);
  exact.map((x, k) => [x - out[k], k]).sort((a, b) => b[0] - a[0]).forEach(([, k]) => { if (left > 0) { out[k] += 1; left -= 1; } });
  return out;
}

/** Tries one seat size. Returns the rows of every family, or null when it does not fit. */
function fit(groups, size) {
  let r = STAGE.inner + size / 2;
  const rings = [];
  for (const g of groups) {
    let ring = null;
    for (let rows = 1; rows <= 9 && !ring; rows += 1) {
      const radii = Array.from({ length: rows }, (_, k) => r + k * size);
      if (radii[rows - 1] + size / 2 > STAGE.outer) return null;
      const edge = Math.asin((size * 0.6) / radii[0]);
      const room = Math.PI - 2 * edge;
      const gap = (size * 0.5) / radii[0];
      const perRadian = radii.reduce((a, b) => a + b, 0) / size;
      const need = g.sections.map((s) => Math.max(s.total / perRadian, size / radii[0]));
      const used = need.reduce((a, b) => a + b, 0) + gap * (g.sections.length - 1);
      if (used <= room) ring = { ...g, radii, edge, room, gap, need, used };
    }
    if (!ring) return null;
    rings.push(ring);
    r = ring.radii[ring.radii.length - 1] + size * 1.32;
  }
  return rings;
}

export function seatPlan(sections) {
  const groups = byFamily(sections);
  if (!groups.length) return { size: 0, wedges: [], risers: [] };
  let size = 60;
  let rings = null;
  while (size > 8 && !(rings = fit(groups, size))) size -= 0.5;
  if (!rings) return { size: 0, wedges: [], risers: [] };
  const wedges = [];
  for (const ring of rings) {
    const gaps = ring.gap * (ring.sections.length - 1);
    const stretch = Math.min(1.9, (ring.room - gaps) / (ring.used - gaps));
    let a = Math.PI / 2 - ((ring.used - gaps) * stretch + gaps) / 2; // centred on the stage
    ring.sections.forEach((s, k) => {
      const from = a;
      const to = a + ring.need[k] * stretch;
      const per = share(s.total, ring.radii);
      const seats = [];
      per.forEach((n, row) => {
        for (let j = 0; j < n; j += 1) {
          const t = from + ((j + 0.5) / n) * (to - from);
          const rad = ring.radii[row];
          seats.push({ x: round(STAGE.cx - rad * Math.cos(t)), y: round(STAGE.cy - rad * Math.sin(t)), item: s.items ? s.items[seats.length] : null });
        }
      });
      wedges.push({ section: s, family: ring.family, from: from - ring.gap / 2, to: to + ring.gap / 2, r0: ring.radii[0] - size * 0.58, r1: ring.radii[ring.radii.length - 1] + size * 0.58, seats });
      a = to + ring.gap;
    });
  }
  const risers = rings.map((g) => ({ family: g.family, r0: g.radii[0] - size / 2, r1: g.radii[g.radii.length - 1] + size / 2 }));
  return { size, wedges, risers };
}

const at = (r, t) => `${round(STAGE.cx - r * Math.cos(t))} ${round(STAGE.cy - r * Math.sin(t))}`;
const wedgePath = (w) => `M${at(w.r0, w.from)}A${round(w.r0)} ${round(w.r0)} 0 0 1 ${at(w.r0, w.to)}L${at(w.r1, w.to)}A${round(w.r1)} ${round(w.r1)} 0 0 0 ${at(w.r1, w.from)}Z`;
const arc = (r) => `M${at(r, 0)}A${round(r)} ${round(r)} 0 0 1 ${at(r, Math.PI)}`;

const KIND = { Available: 'free', Damaged: 'fix' };
export const seatKind = (i) => KIND[i && i.state] || 'out';

function seat(p, r, k) {
  const kind = seatKind(p.item);
  const c = `<circle class="seat ${kind}" cx="${p.x}" cy="${p.y}" r="${kind === 'free' ? r : round(r - 1)}" style="--k:${k}"/>`;
  return kind === 'fix' ? `${c}<path class="seat-slash" d="M${round(p.x - r * 0.6)} ${round(p.y + r * 0.6)}L${round(p.x + r * 0.6)} ${round(p.y - r * 0.6)}"/>` : c;
}

/** The SVG. `on` names the section that is picked out; `enter` plays the seats lighting up once. */
export function seatMap(sections, { on = '', enter = false, label = '' } = {}) {
  const plan = seatPlan(sections);
  const r = round(plan.size * 0.36);
  let k = 0;
  const free = sections.reduce((t, s) => t + s.free, 0);
  const total = sections.reduce((t, s) => t + s.total, 0);
  const names = plan.risers.map((g, n) => {
    const side = n % 2 ? 1 : -1; // names alternate left and right, so they never touch
    const last = n > 1 && n === plan.risers.length - 1; // the thin back row's name starts at its row
    return `<text class="riser-name" x="${round(STAGE.cx + side * (last ? g.r0 : (g.r0 + g.r1) / 2))}" y="${STAGE.cy + 30}" text-anchor="${last ? (side > 0 ? 'start' : 'end') : 'middle'}">${esc(g.family)}</text>`;
  }).join('');
  return `<svg class="seats${on ? ' has-on' : ''}${enter ? ' enter' : ''}" viewBox="0 0 ${STAGE.w} ${STAGE.h + 26}" role="img" aria-label="${esc(label || `Seating plan of the orchestra. ${free} of ${plural(total, 'instrument')} free.`)}">
    <defs><radialGradient id="stage-floor" gradientUnits="userSpaceOnUse" cx="${STAGE.cx}" cy="${STAGE.cy}" r="${STAGE.outer + 8}"><stop offset=".4" style="stop-color:var(--floor-a)"/><stop offset="1" style="stop-color:var(--floor-b)"/></radialGradient></defs>
    <path class="floor" d="${arc(STAGE.outer + 8)}Z"/>
    ${plan.risers.slice(1).map((g) => `<path class="riser" d="${arc(g.r0 - plan.size * 0.16)}"/>`).join('')}
    <path class="podium-line" d="${arc(STAGE.inner - 12)}"/>
    ${plan.wedges.map((w) => `<g class="sec${w.section.name === on ? ' on' : ''}" data-action="seat" data-sec="${esc(w.section.name)}"><path class="wedge" d="${wedgePath(w)}"/>${w.seats.map((p) => seat(p, r, k++)).join('')}</g>`).join('')}
    ${names}
  </svg>`;
}
