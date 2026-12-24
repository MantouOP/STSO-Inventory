/* Small shared helpers: HTML escaping, formatting, icons, toast and CSV download. */

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = new Intl.NumberFormat('en-MY', { maximumFractionDigits: 0 });
export const num = (v) => nf.format(v);
export const money = (v) => `RM${nf.format(v)}`;
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const listJoin = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"${extra}>${d}</svg>`;
export const ICON = {
  arrow: svg('<path d="M5 12h14m-6-6 6 6-6 6"/>'),
  back: svg('<path d="M19 12H5m6 6-6-6 6-6"/>'),
  check: svg('<path d="M5 13l4 4L19 7"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'),
  refresh: svg('<path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5"/>'),
  lock: svg('<rect x="4" y="11" width="16" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  out: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  print: svg('<path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v6H7z"/>'),
  download: svg('<path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14"/>'),
  settings: svg('<path d="M4 7h10m4 0h2M4 17h4m4 0h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'),
  home: svg('<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>'),
  borrow: svg('<path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4"/>'),
  ticket: svg('<path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 5v12" stroke-dasharray="2 2"/>'),
  grid: svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/>'),
  clock: svg('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'),
  alert: svg('<path d="M12 4 2.5 20h19z"/><path d="M12 10v4m0 3v.01"/>'),
  note: svg('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'),
  key: svg('<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8m-3 3 2 2m-4 0 2 2"/>'),
  logout: svg('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/>'),
  eye: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: svg('<path d="M4 4l16 16M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-2.9 3.5M6.5 7.6C4 9.4 2.5 12 2.5 12S6 18 12 18c1.6 0 3-.4 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  mail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>'),
  tag: svg('<path d="M4 11.500V5a1 1 0 0 1 1-1h6.500L20 12.500 12.500 20z"/><circle cx="8" cy="8" r="1.300"/>'),
  text: svg('<path d="M4 18 9 6l5 12M5.6 14h6.8M15 18l3-7 3 7m-5-2h4"/>'),
};

/* Fine-line section emblems */
export const SECTION_ICON = {
  Violin: svg('<path d="m18.5 3.5-2 2m-1.5 1.5c1.5 1.5 1 3.5-.5 4.5s-1.5 2-.5 3.5c1.5 2-.5 5-3.5 5.5s-5.5-2-5-5c.5-3 3.5-5 5.5-3.5 1.5 1 2.5 1 3.5-.5s3-2 4.5-.5z"/><path d="m4 20 15-15"/>'),
  Viola: svg('<path d="m19 3-2.2 2.2m-1.3 1.3c1.8 1.6 1.2 4-.5 5s-1.6 2.2-.5 3.8c1.6 2.2-.6 5.4-4 5.9s-5.9-2.2-5.4-5.4c.5-3.4 3.7-5.6 5.9-4 1.6 1.1 2.8 1.1 3.8-.5s3.4-2.3 5-.5z"/><path d="m3.5 20.5 16-16"/>'),
  Cello: svg('<path d="M12 3v18m-2-15h4m-5.5 4.5c0-1.8 1.6-3 3.5-3s3.5 1.2 3.5 3c0 1.2-.8 2-.8 2.8s1.8 1.8 1.8 3.7c0 2.5-2 4-4.5 4s-4.5-1.5-4.5-4c0-1.9 1.8-2.9 1.8-3.7s-.8-1.6-.8-2.8z"/>'),
  'Double Bass': svg('<path d="M12 2v20m-2.5-17h5M7.8 9.2c0-2 1.9-3.4 4.2-3.4s4.2 1.4 4.2 3.4c0 1.4-1 2.2-1 3.1s2.2 1.9 2.2 4.2c0 2.8-2.3 4.5-5.4 4.5s-5.4-1.7-5.4-4.5c0-2.3 2.2-3.3 2.2-4.2s-1-1.7-1-3.1z"/>'),
  Flute: svg('<path d="M3 15.5 19.5 5l1.5 2.3L4.5 17.8z"/><circle cx="10.5" cy="12" r=".7" fill="currentColor"/><circle cx="13.5" cy="10.1" r=".7" fill="currentColor"/><circle cx="16.5" cy="8.2" r=".7" fill="currentColor"/>'),
  Clarinet: svg('<path d="M15.5 3.5 18 6 8.5 17.5 6 20l-2-2 2.5-2.5z"/><circle cx="13" cy="8.5" r=".7" fill="currentColor"/><circle cx="11" cy="11" r=".7" fill="currentColor"/><circle cx="9" cy="13.5" r=".7" fill="currentColor"/>'),
  Trumpet: svg('<path d="M3 13h9.5l5.5-4v8l-5.5-4H5.5a2 2 0 1 0 0 4H12m-3-4v-3m2 3v-3m2 3v-3"/>'),
  Percussion: svg('<ellipse cx="12" cy="9" rx="8" ry="3.5"/><path d="M4 9v6c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5V9M8 12v5.5M16 12v5.5M6 4l4 4m8-4-4 4"/>'),
  default: svg('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'),
};
SECTION_ICON.Saxophone = svg('<path d="M15 3.5h3.5M16.5 3.5v11c0 4-2.2 6-5 6s-5-2-5-4.7c0-1.6-.8-2.8-2.5-3.3 2.6-1 5 .4 5 3.2 0 1.6.8 2.5 2.2 2.5 1.6 0 2.3-1.2 2.3-3.2v-9.5"/><path d="M13.5 8h3m-3 3h3"/>');
SECTION_ICON.Horn = svg('<circle cx="11" cy="11" r="5"/><path d="M11 6h9M6.2 12.5C5 16 6.500 18.500 10 19l8 1.500-2.500-7.500c-.6-1.800-2-2.500-4.500-2.500"/><circle cx="11" cy="11" r="1.800"/>');
SECTION_ICON.Trombone = svg('<path d="M3 9h15a2 2 0 0 1 0 4H8M3 9v4h5M18 6.500 21 5v12l-3-1.500"/><path d="M12 9v4"/>');
SECTION_ICON.Tuba = svg('<path d="M8 3h9l-2 5v7a4 4 0 0 1-8 0v-3a2 2 0 0 1 4 0v3M15 10h3v4a7 7 0 0 1-7 7"/><path d="M4 12h3"/>');
const LOOKS_LIKE = {
  Piccolo: 'Flute', Oboe: 'Clarinet', 'Bass Clarinet': 'Clarinet', Bassoon: 'Clarinet', 'French Horn': 'Horn', 'Double French Horn': 'Horn',
  'Bass Trombone': 'Trombone', Euphonium: 'Tuba', 'Alto Saxophone': 'Saxophone', 'Tenor Saxophone': 'Saxophone', 'Baritone Saxophone': 'Saxophone',
};
export const sectionIcon = (name) => SECTION_ICON[name] || SECTION_ICON[LOOKS_LIKE[name]] || SECTION_ICON.default;

let toastTimer = null;
export function toast(msg, ms = 2800) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

const csvCell = (v) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function downloadCSV(filename, headers, rows) {
  const csv = '﻿' + [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast(`Downloaded ${filename}`);
}

export function readPref(key, def) { try { return localStorage.getItem(key) ?? def; } catch { return def; } }
export function savePref(key, val) { try { localStorage.setItem(key, val); } catch { /* storage blocked */ } }
