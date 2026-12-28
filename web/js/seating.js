/* The stage: every instrument the orchestra owns, drawn as a seat in the
   orchestra's own seating plan. Strings sit in front of the conductor,
   then woodwind, brass, and percussion at the back.

     filled seat = free     small dot = stays at school, not lent to students
     ring = out on loan     ring with a slash = in repair

   seatPlan() (plan.js) only does arithmetic (no page needed, so tests can run it).
   seatMap() turns the plan into an SVG. The picture is an extra: every page
   that shows it also has the same numbers as a normal list of links. */

import { esc, plural } from './ui.js';
import { STAGE, seatPlan } from './plan.js';

export { FAMILIES, familyOf, byFamily, seatPlan, STAGE } from './plan.js';

const round = (n) => Math.round(n * 10) / 10;
const at = (r, t) => `${round(STAGE.cx - r * Math.cos(t))} ${round(STAGE.cy - r * Math.sin(t))}`;
const wedgePath = (w) => `M${at(w.r0, w.from)}A${round(w.r0)} ${round(w.r0)} 0 0 1 ${at(w.r0, w.to)}L${at(w.r1, w.to)}A${round(w.r1)} ${round(w.r1)} 0 0 0 ${at(w.r1, w.from)}Z`;
const arc = (r) => `M${at(r, 0)}A${round(r)} ${round(r)} 0 0 1 ${at(r, Math.PI)}`;

const KIND = { Available: 'free', Damaged: 'fix' };
export const seatKind = (i) => (i && i.stays && i.state === 'Available' ? 'home' : KIND[i && i.state] || 'out');

function seat(p, r, k) {
  const kind = seatKind(p.item);
  const c = `<circle class="seat ${kind}" cx="${p.x}" cy="${p.y}" r="${kind === 'free' ? r : kind === 'home' ? round(r * 0.45) : round(r - 1)}" style="--k:${k}"/>`;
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
