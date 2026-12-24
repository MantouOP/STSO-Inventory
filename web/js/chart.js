/* Small charts for the committee's overview, drawn as plain HTML so they
   scale with the text, print, and read out as lists. One colour for
   amounts; the "overdue" colour only ever means overdue. No library. */

import { esc, plural } from './ui.js';
import { MON } from './rules.js';

const monthKey = (iso) => iso.slice(0, 7);
function addMonth(key, n) {
  const [y, m] = key.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

/** [{ key:'2026-07', n }] for `count` months, starting `from` months away from today's. */
export function perMonth(dates, today, from, count) {
  const first = addMonth(monthKey(today), from);
  const rows = Array.from({ length: count }, (_, k) => ({ key: addMonth(first, k), n: 0 }));
  const at = new Map(rows.map((r) => [r.key, r]));
  dates.filter(Boolean).forEach((d) => { const r = at.get(monthKey(d)); if (r) r.n += 1; });
  return rows;
}

const monthName = (key) => `${MON[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`;

/** Upright columns, one per month. The number shows on the tallest and on the one in `mark`. */
export function columns(rows, { label, unit, mark = '' }) {
  const top = Math.max(1, ...rows.map((r) => r.n));
  const peak = rows.findIndex((r) => r.n === top);
  return `<ul class="cols" aria-label="${esc(label)}">${rows.map((r, k) => `<li tabindex="0" class="${r.key === mark ? 'is-mark' : ''}${k === peak || r.key === mark ? ' has-n' : ''}">
      <span class="col-n" aria-hidden="true">${r.n}</span>
      <span class="col" style="--v:${r.n / top}" aria-hidden="true"></span>
      <span class="col-x" aria-hidden="true">${MON[Number(r.key.slice(5)) - 1]}</span>
      <span class="tip" aria-hidden="true"><b>${esc(plural(r.n, unit))}</b>${monthName(r.key)}</span>
      <span class="sr-only">${monthName(r.key)}: ${esc(plural(r.n, unit))}</span>
    </li>`).join('')}</ul>`;
}

/** Sideways bars: how much of each whole is used. rows: { name, n, of, href } */
export function bars(rows, { label }) {
  return `<ul class="bars" aria-label="${esc(label)}">${rows.map((r) => `<li>
      <a href="${r.href}">${esc(r.name)}</a>
      <span class="meter" aria-hidden="true"><span style="--v:${r.of ? r.n / r.of : 0}"></span></span>
      <span class="bar-n">${r.n} of ${r.of}</span>
    </li>`).join('')}</ul>`;
}
