/* The orchestra's seating plan as plain arithmetic: strings in front of the
   conductor, then woodwind, brass, and percussion at the back. No page needed.
   web/js/plan.js and website/js/plan.js are the same file (a test checks). */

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
