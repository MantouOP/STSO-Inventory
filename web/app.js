/* STSO Instruments: Concert Hall Editorial UI for the STSO Inventory & Loan database (sql/09_rest_api.sql).
   Built for Form 1–5 students and ~60yo teachers: warm gallery ivory + velvet concert dark mode,
   Fraunces editorial headings, section instrument icons + meters, embossed digital loan slip,
   A+ Larger Text toggle, interactive drawers, and RFC-4180 CSV / official print exports. */
(() => {
  'use strict';

  const API = 'https://oracleapex.com/ords/stso-inventory/api/';
  const TEACHER_APP = 'https://oracleapex.com/ords/r/stso-inventory/stso-inventory/home';
  const OFFICIAL_SITE = 'https://sites.google.com/view/stso-official-website/home';
  const REPO_URL = 'https://github.com/MantouOP/STSO-Inventory';
  const TZ = 'Asia/Kuala_Lumpur';
  const LIMIT = 2; // BR6: a member holds at most two instruments
  // BR11, rental_rate in 04_sample_data.sql: paid once per loan, by whole months from approval to due date
  const FEE = (months) => (months <= 2 ? 10 : 20);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nf = new Intl.NumberFormat('en-MY', { maximumFractionDigits: 0 });
  const money = (v) => `<span class="u">RM</span>${nf.format(v)}`;
  const moneyText = (v) => `RM${nf.format(v)}`;
  const day = (s) => (s ? String(s).slice(0, 10) : null);
  const fmtDate = (iso) => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-').map(Number);
    return `${d} ${MON[m - 1]} ${y}`;
  };
  const DASH = '<span class="dash" aria-label="none">—</span>';
  const date = (iso) => (iso ? fmtDate(iso) : DASH);
  const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const listJoin = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
  const initials = (name) => String(name || '').trim().split(/\s+/).filter((w) => w && !/^(bin|binti|a\/l|a\/p)$/i.test(w)).slice(0, 3).map((w) => w[0].toUpperCase()).join('');
  const stampFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

  /* Oracle date arithmetic so the borrowing form matches database constraints & fees */
  const pad = (n) => String(n).padStart(2, '0');
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const isLast = (iso) => { const [y, m, d] = iso.split('-').map(Number); return d === lastDay(y, m); };
  function addMonths(iso, n) {
    const [y, m, d] = iso.split('-').map(Number);
    const t = m - 1 + n;
    const yy = y + Math.floor(t / 12);
    const mm = (t % 12) + 1;
    const dd = isLast(iso) ? lastDay(yy, mm) : Math.min(d, lastDay(yy, mm));
    return `${yy}-${pad(mm)}-${pad(dd)}`;
  }
  function monthsBetween(a, b) {
    const [ya, ma, da] = a.split('-').map(Number);
    const [yb, mb, db] = b.split('-').map(Number);
    const whole = (ya - yb) * 12 + (ma - mb);
    return da === db || (isLast(a) && isLast(b)) ? whole : whole + (da - db) / 31;
  }
  function dueOptions(today) {
    const [y, m] = today.split('-').map(Number);
    const max = addMonths(today, 12);
    const out = [];
    for (let k = 0; k <= 12; k += 1) {
      const t = m - 1 + k;
      const yy = y + Math.floor(t / 12);
      const mm = (t % 12) + 1;
      const iso = `${yy}-${pad(mm)}-${pad(lastDay(yy, mm))}`;
      if (iso > today && iso <= max) out.push({ value: iso.slice(0, 7), iso, months: Math.floor(monthsBetween(iso, today)) });
    }
    return out;
  }

  const ICON = {
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5"/></svg>',
    out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    print: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v6H7z"/></svg>',
    download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="11" width="16" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></svg>',
    moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/></svg>',
  };

  /* Fine-line orchestral section SVG emblems */
  const SEC_ICON = {
    Violin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m18.5 3.5-2 2m-1.5 1.5c1.5 1.5 1 3.5-.5 4.5s-1.5 2-.5 3.5c1.5 2-.5 5-3.5 5.5s-5.5-2-5-5c.5-3 3.5-5 5.5-3.5 1.5 1 2.5 1 3.5-.5s3-2 4.5-.5z"/><path d="m4 20 15-15"/></svg>',
    Viola: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m19 3-2.2 2.2m-1.3 1.3c1.8 1.6 1.2 4-.5 5s-1.6 2.2-.5 3.8c1.6 2.2-.6 5.4-4 5.9s-5.9-2.2-5.4-5.4c.5-3.4 3.7-5.6 5.9-4 1.6 1.1 2.8 1.1 3.8-.5s3.4-2.3 5-.5z"/><path d="m3.5 20.5 16-16"/></svg>',
    Cello: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18m-2-15h4m-5.5 4.5c0-1.8 1.6-3 3.5-3s3.5 1.2 3.5 3c0 1.2-.8 2-.8 2.8s1.8 1.8 1.8 3.7c0 2.5-2 4-4.5 4s-4.5-1.5-4.5-4c0-1.9 1.8-2.9 1.8-3.7s-.8-1.6-.8-2.8z"/></svg>',
    'Double Bass': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20m-2.5-17h5M7.8 9.2c0-2 1.9-3.4 4.2-3.4s4.2 1.4 4.2 3.4c0 1.4-1 2.2-1 3.1s2.2 1.9 2.2 4.2c0 2.8-2.3 4.5-5.4 4.5s-5.4-1.7-5.4-4.5c0-2.3 2.2-3.3 2.2-4.2s-1-1.7-1-3.1z"/></svg>',
    Flute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15.5 19.5 5l1.5 2.3L4.5 17.8z"/><circle cx="10.5" cy="12" r=".7" fill="currentColor"/><circle cx="13.5" cy="10.1" r=".7" fill="currentColor"/><circle cx="16.5" cy="8.2" r=".7" fill="currentColor"/></svg>',
    Clarinet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 3.5 18 6 8.5 17.5 6 20l-2-2 2.5-2.5z"/><circle cx="13" cy="8.5" r=".7" fill="currentColor"/><circle cx="11" cy="11" r=".7" fill="currentColor"/><circle cx="9" cy="13.5" r=".7" fill="currentColor"/></svg>',
    Trumpet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 13h9.5l5.5-4v8l-5.5-4H5.5a2 2 0 1 0 0 4H12m-3-4v-3m2 3v-3m2 3v-3"/></svg>',
    Percussion: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="9" rx="8" ry="3.5"/><path d="M4 9v6c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5V9M8 12v5.5M16 12v5.5M6 4l4 4m8-4-4 4"/></svg>',
    default: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
  };

  function readPref(key, def) {
    try { return typeof localStorage !== 'undefined' ? (localStorage.getItem(key) ?? def) : def; } catch (e) { return def; }
  }
  function savePref(key, val) {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(key, val); } catch (e) { /* ignore */ }
  }

  const BLANK = { name: '', cls: '', ic4: '', c1: '', c2: '', due: '', remark: '' };
  const S = {
    status: 'loading', m: null, source: null, at: null, refreshFailed: null, busy: false,
    textLg: readPref('stso-text-lg', '0') === '1',
    theme: readPref('stso-theme', 'auto'),
    drawer: null,
    lastFocus: null,
    shelf: { q: '', mode: 'all', selected: null },
    stock: { q: '', tab: 'all', sec: 'all' },
    resp: { q: '', tab: 'all' },
    rec: { q: '', tab: 'all' },
    form: { v: { ...BLANK }, bad: null, error: null, sending: false, sent: null },
  };

  function effectiveTheme() {
    if (S.theme === 'light' || S.theme === 'dark') return S.theme;
    return (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }

  function applyTheme(announce = false) {
    const root = document.documentElement;
    if (root && typeof root.setAttribute === 'function') {
      if (S.theme === 'light' || S.theme === 'dark') root.setAttribute('data-theme', S.theme);
      else if (typeof root.removeAttribute === 'function') root.removeAttribute('data-theme');
    }
    const eff = effectiveTheme();
    const nextDark = eff === 'light';
    const icon = $('#theme-icon');
    const lbl = $('#theme-label');
    const btn = $('#theme-btn');
    if (icon) icon.innerHTML = nextDark ? ICON.moon : ICON.sun;
    if (lbl) lbl.textContent = nextDark ? 'Dark Mode' : 'Light Mode';
    if (btn) btn.setAttribute('aria-pressed', String(eff === 'dark'));
    if (announce) showToast(eff === 'dark' ? 'Velvet Dark Mode' : 'Gallery Light Mode');
  }

  function applyTextSize(announce = false) {
    if (document.documentElement && document.documentElement.classList) {
      document.documentElement.classList.toggle('text-lg', S.textLg);
    }
    const btn = $('#text-size-btn');
    if (btn) btn.setAttribute('aria-pressed', String(S.textLg));
    if (announce) showToast(S.textLg ? 'Larger text on' : 'Normal text size');
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  /* ---------------------------------------------------------------- data */

  async function getJSON(url, ms) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status} from ${url}`);
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  }

  async function load() {
    if (S.busy) return;
    S.busy = true;
    if (!S.m) S.status = 'loading';
    render();
    try {
      const [summary, stock, instruments, loans] = await Promise.all(
        ['summary', 'stock', 'instruments', 'loans'].map((k) => getJSON(API + k, 12000).then((j) => j.items)));
      S.m = build({ summary: summary[0], stock, instruments, loans });
      S.source = 'live';
      S.at = new Date();
      S.refreshFailed = null;
    } catch (err) {
      console.warn('The live database did not answer:', err);
      if (S.source === 'live') {
        S.refreshFailed = new Date();
      } else {
        try {
          const snap = await getJSON('snapshot.json', 8000);
          S.m = build(snap);
          S.source = 'snapshot';
          const rawAt = snap.summary.as_of || '';
          S.at = new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(rawAt) ? rawAt : `${rawAt}Z`);
        } catch (err2) {
          console.error('The saved copy could not be read either:', err2);
        }
      }
    }
    S.status = S.m ? 'ready' : 'error';
    S.busy = false;
    render();
  }

  function reqKind(r) {
    if (r.status === 'Pending') return 'Waiting';
    if (r.status === 'Rejected') return 'Rejected';
    if (r.status === 'Closed' || r.items.every((l) => l.state === 'Returned')) return 'Returned';
    if (r.items.some((l) => l.state === 'Overdue')) return 'Overdue';
    if (r.items.some((l) => l.state === 'Out')) return 'Out';
    return 'Approved';
  }
  const REQ_TAB = { Waiting: 'Waiting', Approved: 'Approved', Out: 'Approved', Overdue: 'Approved', Rejected: 'Rejected', Returned: 'Returned' };

  function build(d) {
    const today = day(d.summary.as_of);
    const instruments = d.instruments.map((i) => {
      const tail = i.code.split('-').pop();
      return {
        code: i.code, no: /^\d+$/.test(tail) ? Number(tail) : tail, section: i.section, brand: i.brand, condition: i.condition,
        price: i.price_rm, remark: i.remark || '', state: i.state, holder: i.holder, holderClass: i.holder_class,
        loanId: i.loan_id, borrow: day(i.borrow_date), due: day(i.due_date),
      };
    });
    instruments.forEach((i) => {
      i.daysOver = i.state === 'Overdue' ? daysBetween(i.due, today) : 0;
      i.daysLeft = i.state === 'On loan' && i.borrow && i.due ? daysBetween(today, i.due) : null;
    });
    const active = instruments.filter((i) => i.state !== 'Written off');
    const loans = d.loans.map((l) => ({
      id: l.loan_id, member: l.member_name, cls: l.class_name, code: l.instrument_code, section: l.section_name,
      brand: l.brand, status: l.status, state: l.item_state, request: day(l.request_date),
      decided: day(l.decision_date), decidedBy: l.decided_by || '', borrow: day(l.borrow_date), bSign: l.borrow_sign || '',
      due: day(l.due_date), ret: day(l.return_date), rSign: l.return_sign || '', remark: l.remark || '', daysOver: l.days_overdue,
    }));
    const byCode = Object.fromEntries(instruments.map((i) => [i.code, i]));
    const holds = {};
    active.forEach((i) => { if (i.holder) (holds[i.holder] ||= []).push(i); });
    const pending = loans.filter((l) => l.state === 'Pending');
    const waitingFor = {};
    pending.forEach((l) => (waitingFor[l.code] ||= []).push(l));

    const reqs = [];
    const seen = new Map();
    loans.forEach((l) => {
      let r = seen.get(l.id);
      if (!r) {
        r = { id: l.id, member: l.member, cls: l.cls, request: l.request, due: l.due, status: l.status, decided: l.decided, decidedBy: l.decidedBy, items: [] };
        seen.set(l.id, r);
        reqs.push(r);
      }
      r.items.push(l);
    });
    reqs.forEach((r) => { r.kind = reqKind(r); r.tab = REQ_TAB[r.kind]; r.daysOver = Math.max(0, ...r.items.map((l) => l.daysOver || 0)); });
    const waiting = reqs.filter((r) => r.status === 'Pending');

    const slip = loans.filter((l) => l.borrow)
      .sort((a, b) => a.borrow.localeCompare(b.borrow) || a.id - b.id || a.code.localeCompare(b.code))
      .map((l, k) => ({ ...l, no: k + 1 }))
      .reverse();

    const of = (s) => active.filter((i) => i.state === s);
    const overdue = of('Overdue').sort((a, b) => b.daysOver - a.daysOver);
    const dueSoon = active.filter((i) => i.state === 'On loan' && i.borrow && i.daysLeft !== null && i.daysLeft >= 0 && i.daysLeft <= 60)
      .sort((a, b) => a.daysLeft - b.daysLeft);
    const damaged = of('Damaged');
    const c = {
      free: of('Available').length, out: of('On loan').length, overdue: overdue.length, damaged: damaged.length,
      active: active.length, writtenOff: instruments.length - active.length,
      value: active.reduce((t, i) => t + i.price, 0),
    };
    const sections = d.stock.map((s) => {
      const cells = active.filter((i) => i.section === s.section)
        .sort((a, b) => (typeof a.no === 'number' && typeof b.no === 'number' ? a.no - b.no : String(a.no).localeCompare(String(b.no))));
      return { no: s.no, name: s.section, cells, total: cells.length, free: cells.filter((i) => i.state === 'Available').length };
    });

    const sum = (a, k) => a.reduce((t, x) => t + x[k], 0);
    console.assert(c.free === d.summary.available && c.free === sum(d.stock, 'available'), 'free count', c.free, d.summary.available);
    console.assert(c.out + c.overdue === d.summary.on_loan && c.out + c.overdue === sum(d.stock, 'on_loan'), 'on-loan count');
    console.assert(c.overdue === d.summary.overdue, 'overdue count', c.overdue, d.summary.overdue);
    console.assert(c.active === d.summary.instruments && c.active === sum(d.stock, 'total'), 'instrument count');
    console.assert(c.free + c.out + c.overdue + c.damaged === c.active, 'states add up to the instruments');
    console.assert(waiting.length === d.summary.pending_requests, 'waiting requests', waiting.length, d.summary.pending_requests);
    console.assert(c.value === d.summary.asset_value_rm, 'value of the instruments', c.value, d.summary.asset_value_rm);
    console.assert(sum(sections, 'total') === c.active, 'every instrument sits in one section');
    sections.forEach((s, k) => console.assert(s.total === d.stock[k].total && s.free === d.stock[k].available, 'section', s.name));
    const handedOut = active.filter((i) => (i.state === 'On loan' || i.state === 'Overdue') && i.borrow).length;
    console.assert(slip.filter((l) => !l.ret).length === handedOut, 'the slip shows every handed-over instrument still out');
    overdue.forEach((i) => {
      const l = loans.find((x) => x.code === i.code && x.state === 'Overdue');
      console.assert(l && l.daysOver === i.daysOver, 'days overdue agree', i.code);
    });

    return { today, summary: d.summary, instruments, active, loans, byCode, holds, pending, waitingFor, reqs, waiting, slip, overdue, dueSoon, damaged, c, sections };
  }

  /* ---------------------------------------------------------------- shared pieces */

  function titleRow(h1, sub, extra = '') {
    document.title = `${h1} · STSO Instruments`;
    return `<div class="title-row">
      <div><h1>${h1}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>
      <div class="actions">${stamp()}${extra}
        <button class="btn" type="button" data-action="refresh"${S.busy ? ' aria-busy="true"' : ''}>${ICON.refresh}Refresh</button>
      </div>
    </div>${notice()}`;
  }

  function stamp() {
    if (!S.m) return `<span class="stamp">${S.status === 'error' ? 'Not loaded' : 'Reading the database…'}</span>`;
    if (S.source === 'live') {
      return `<span class="stamp"><span class="live" aria-hidden="true"></span>Live · ${timeFmt.format(S.at)}`
        + `${S.refreshFailed ? `<br>Refresh failed at ${timeFmt.format(S.refreshFailed)}; showing ${timeFmt.format(S.at)}` : ''}</span>`;
    }
    return `<span class="stamp">Saved copy · ${stampFmt.format(S.at)}</span>`;
  }

  function notice() {
    if (!S.m || S.source !== 'snapshot') return '';
    return `<div class="notice" role="status">
      <span>Could not reach the live database, so you are viewing the saved copy from <b>${stampFmt.format(S.at)}</b>.</span>
      <button type="button" data-action="refresh">Try live database again</button>
    </div>`;
  }

  function errorBox(what) {
    return `<div class="error-box"><span>Could not load ${what} from the database or the saved copy.</span>`
      + `<button class="btn" type="button" data-action="refresh">Try again</button></div>`;
  }

  const sk = (w, h = 14) => `<span class="sk" style="width:${w};height:${h}px"></span>`;
  const trowsSk = (n) => Array.from({ length: n }, () => `<div class="trow"><div style="display:grid;gap:6px">${sk('150px')}${sk('110px', 12)}</div>${sk('64px')}</div>`).join('');

  function listSkeleton(cols) {
    const row = `<tr>${Array.from({ length: cols }, (_, k) => `<td>${sk(k ? '64px' : '120px')}</td>`).join('')}</tr>`;
    return `<section class="panel"><table><tbody>${row.repeat(8)}</tbody></table></section>`;
  }

  function loadingOr(what, cols) {
    return S.status === 'error' ? `<section class="panel">${errorBox(what)}</section>` : listSkeleton(cols);
  }

  function searchBox(id, value, label, placeholder) {
    return `<label class="search"><span class="visually-hidden">${label}</span>${ICON.search}`
      + `<input id="${id}" type="search" placeholder="${placeholder}" value="${esc(value)}" autocomplete="off" spellcheck="false"></label>`;
  }

  function tabsHtml(tabs, cur, count) {
    return tabs.map(([k, label]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${cur === k}">${label}<span class="c num">${count(k)}</span></button>`).join('');
  }

  function haystack(m, i) {
    return [i.code, i.section, i.brand, i.condition, i.remark, i.state === 'Available' ? 'free' : i.state, i.holder, i.holderClass,
      ...(m.waitingFor[i.code] || []).map((l) => l.member)].filter(Boolean).join(' ').toLowerCase();
  }

  function instState(i) {
    switch (i.state) {
      case 'Available': return '<span class="pill acc">Free</span>';
      case 'On loan': return i.borrow ? '<span class="pill">On loan</span>' : '<span class="pill collect">To collect</span>';
      case 'Overdue': return `<span class="pill neg">${plural(i.daysOver, 'day')} overdue</span>`;
      case 'Damaged': return '<span class="pill warn">Damaged</span>';
      default: return '<span class="quiet">Written off</span>';
    }
  }

  function kindPill(r) {
    switch (r.kind) {
      case 'Waiting': return '<span class="pill wait">Waiting</span>';
      case 'Approved': return '<span class="pill collect">To collect</span>';
      case 'Out': return '<span class="pill">Out</span>';
      case 'Overdue': return `<span class="pill neg">${plural(r.daysOver, 'day')} overdue</span>`;
      default: return `<span class="pill">${esc(r.kind)}</span>`;
    }
  }

  function requestNote(m, l) {
    const i = m.byCode[l.code];
    const held = (m.holds[l.member] || []).filter((h) => h.code !== l.code);
    const asked = m.pending.filter((p) => p.id === l.id).length;
    if (i && (i.state === 'On loan' || i.state === 'Overdue')) {
      return { warn: true, text: `${l.code} is ${i.borrow ? 'out with' : 'approved for'} ${i.holder} until ${fmtDate(i.due)}` };
    }
    if (i && (i.state === 'Damaged' || i.state === 'Written off')) return { warn: true, text: `${l.code} is ${i.state.toLowerCase()} and cannot be lent` };
    if (held.length + asked > LIMIT) return { warn: true, text: `Already holds ${listJoin(held.map((h) => h.code))}; the limit is ${LIMIT}` };
    return { warn: false, text: `${l.code} is on the shelf` };
  }

  function instLink(code) {
    return `<button type="button" class="link-btn" data-inspect-inst="${esc(code)}">${esc(code)}</button>`;
  }

  function memberLink(name) {
    return `<button type="button" class="link-btn" data-inspect-member="${esc(name)}">${esc(name)}</button>`;
  }

  function heritageFooter() {
    return `<footer class="stso-footer" aria-label="About Sam Tet Symphony Orchestra">
      <div class="foot-top">
        <div class="foot-brand">
          <img src="assets/stso-mark.png" width="48" height="48" alt="STSO emblem">
          <div>
            <strong>Sam Tet Symphony Orchestra · 怡保三德国民型中学交响乐团</strong>
            <span>Bro. John Moh Hall, SMJK Sam Tet · 5, Jalan Gereja, 30300 Ipoh, Perak</span>
          </div>
        </div>
        <div class="foot-stats" aria-label="Orchestra milestones">
          <span class="foot-chip">Est. 2006</span>
          <span class="foot-chip">10 Major Concerts</span>
          <span class="foot-chip">61 Gold · 50 Silver · 44 Bronze</span>
          <span class="foot-chip">#STSOFOREVER</span>
        </div>
      </div>
      <div class="foot-bottom">
        <span>Sample data shown for WIA2001 Database · Personal IC, phone &amp; address details never leave the database.</span>
        <nav class="foot-links" aria-label="Official STSO links">
          <a href="${OFFICIAL_SITE}" target="_blank" rel="noopener">Official Site</a>
          <a href="https://www.instagram.com/samtet_symphony/" target="_blank" rel="noopener">Instagram</a>
          <a href="https://www.facebook.com/SamTetSymphonyOrchestra/" target="_blank" rel="noopener">Facebook</a>
          <a href="https://www.youtube.com/@SamTetSymphonyOrchestra" target="_blank" rel="noopener">YouTube</a>
          <a href="mailto:samtetsymphonyorchestra@gmail.com">Email</a>
          <a href="${TEACHER_APP}" target="_blank" rel="noopener">Teachers' App</a>
          <a href="${REPO_URL}" target="_blank" rel="noopener">Database Source</a>
        </nav>
      </div>
    </footer>`;
  }

  /* ---------------------------------------------------------------- home */

  function shelfKind(i) {
    if (i.state === 'Available') return 'free';
    if (i.state === 'Overdue') return 'overdue';
    if (i.state === 'Damaged') return 'damaged';
    if (i.state === 'On loan' && !i.borrow) return 'collect';
    return 'out';
  }

  function home() {
    document.title = 'STSO Instruments · Sam Tet Symphony Orchestra';
    const m = S.m;
    if (!m) {
      return banner(null) + guideStrip() + (S.status === 'error' ? `<section class="panel">${errorBox('the instrument list')}</section>` : homeSkeleton()) + heritageFooter();
    }
    return banner(m) + notice() + guideStrip()
      + `<div class="home"><div class="col">${shelf(m)}</div><div class="col">${responsesCard(m)}</div></div>`
      + `${needsTeacher(m)}${heritageFooter()}`;
  }

  function banner(m) {
    const out = m ? m.c.out + m.c.overdue : 0;
    const fees = m ? m.summary.fees_collected_rm : 0;
    const pct = m && m.c.active ? Math.round((m.c.free / m.c.active) * 100) : 0;
    const waitCount = m && m.waiting.length ? ` <span class="nav-badge">${m.waiting.length}</span>` : '';
    const tile = (cls, jump, label, val, hint) => `<button type="button" class="kpi-tile ${cls}" data-jump="${jump}">
      <span class="kpi-label">${label}</span>
      <span class="kpi-val num">${m ? val : sk('56px', 30)}</span>
      <span class="kpi-hint">${m ? hint : sk('96px', 12)}</span>
    </button>`;
    return `<div class="hero-wrap">
      <section class="hero-masthead" aria-labelledby="banner-h">
        <div class="hero-bg">
          <img src="sam-tet.webp" width="819" height="244" alt="SMJK Sam Tet, Ipoh: the school buildings seen across the playing field">
        </div>
        <svg class="hero-stave" viewBox="0 0 800 180" fill="none" aria-hidden="true">
          <path d="M0 32 Q 200 10, 400 32 T 800 32 M0 52 Q 200 30, 400 52 T 800 52 M0 72 Q 200 50, 400 72 T 800 72 M0 92 Q 200 70, 400 92 T 800 92 M0 112 Q 200 90, 400 112 T 800 112" stroke="currentColor" stroke-width="1.2"/>
        </svg>
        <div class="hero-inner">
          <div class="hero-eyebrow">
            <img src="assets/stso-mark.png" width="44" height="44" alt="">
            <div>
              <span>SMJK Sam Tet, Ipoh · Est. 2006</span>
              <small>怡保三德国民型中学交响乐团 · #STSOFOREVER</small>
            </div>
          </div>
          <div>
            <h1 id="banner-h" class="hero-title">Sam Tet Symphony Orchestra</h1>
            <p class="hero-sub">See which school instruments are ready in the store, send your borrowing request in one minute, or check loan returns. A teacher reviews every request.</p>
            <div class="b-actions">
              <a class="btn gold-cta lg" href="#/form">Borrow an Instrument &rarr;</a>
              <a class="btn glass lg" href="#/responses">Form Responses${waitCount}</a>
              <a class="btn glass lg" href="${TEACHER_APP}" target="_blank" rel="noopener">Teachers' App${ICON.out}</a>
            </div>
          </div>
          <div class="hero-meter-bar">
            <div class="hero-meter-left">
              ${stamp()}
              ${m ? `<div class="avail-meter" title="${pct}% of active instruments available"><span class="meter-track"><i class="meter-fill" style="width:${pct}%"></i></span><span class="num"><b>${pct}%</b> free</span></div>` : ''}
              ${m ? `<span class="foot-stat">Store Value: <b class="num">${moneyText(m.c.value)}</b></span>` : ''}
              ${m ? `<span class="foot-stat">Fees Collected: <b class="num">${moneyText(fees)}</b></span>` : ''}
            </div>
            <button class="btn glass sm" type="button" data-action="refresh"${S.busy ? ' aria-busy="true"' : ''}>${ICON.refresh}Refresh</button>
          </div>
        </div>
      </section>
      <div class="kpi-ribbon" aria-label="Store overview">
        ${tile('free', 'stock:Available', 'Free to Borrow', m && `${m.c.free}<span class="u"> / ${m.c.active}</span>`, 'Tap to browse free stock')}
        ${tile('', 'stock:On loan', 'Out on Loan', m && out, 'Currently with members')}
        ${tile(m && m.waiting.length ? 'warn' : '', 'responses:Waiting', 'Waiting Approval', m && m.waiting.length, 'Teacher review needed')}
        ${tile(m && m.c.overdue ? 'neg' : 'free', 'record:Overdue', 'Overdue Loans', m && m.c.overdue, m && m.c.overdue ? 'Past month-end due date' : 'All loans on time')}
      </div>
    </div>`;
  }

  function guideStrip() {
    return `<section class="guide-strip" aria-label="How borrowing works in three steps">
      <div class="guide-card"><span class="guide-num">1</span><div><strong>Pick a green free instrument</strong><p>Tap any green tile below to check its brand, condition, and remarks.</p></div></div>
      <div class="guide-card"><span class="guide-num">2</span><div><strong>Fill in the borrowing form</strong><p>Enter your name, class, and last 4 IC digits. Request up to 2 instruments.</p></div></div>
      <div class="guide-card"><span class="guide-num">3</span><div><strong>Teacher approves &amp; signs</strong><p>Collect at the store, sign the slip, and pay RM10 (&le;2 mo) or RM20 (3–12 mo).</p></div></div>
    </section>`;
  }

  function homeSkeleton() {
    const cells = (n) => Array.from({ length: n }, () => '<span class="sk" style="height:40px"></span>').join('');
    const rows = Array.from({ length: 8 }, (_, k) => `<div class="shelf-row"><div>${sk('120px')}</div><div class="cells">${cells([4, 3, 2, 3, 3, 3, 4, 6][k])}</div><div class="cnt">${sk('20px')}</div><div class="cnt">${sk('20px')}</div></div>`).join('');
    return `<div class="home"><div class="col">
        <section class="panel shelf o-shelf"><h2>Orchestra Section Vault</h2><p class="lead">${sk('140px', 34)}</p>
          <div class="shelf-cols" style="margin-top:24px"><span>Section</span><span>Instruments</span><span>Total</span><span>Free</span></div>
          <div class="shelf-rows" style="--cols:6">${rows}</div></section>
      </div><div class="col">
        <section class="panel o-resp"><header><h2>Form Responses</h2></header>${trowsSk(5)}</section>
      </div></div>
      <section class="panel o-attention"><header><h2>Needs a Teacher</h2></header><div class="att-groups"><div>${trowsSk(2)}</div><div>${trowsSk(2)}</div><div>${trowsSk(2)}</div></div></section>`;
  }

  function shelf(m) {
    const cols = Math.max(1, ...m.sections.map((s) => s.cells.length));
    const writtenOff = m.instruments.filter((i) => i.state === 'Written off').map((i) => i.code);
    return `<section class="panel shelf o-shelf" aria-labelledby="shelf-h">
      <div class="shelf-head">
        <div>
          <h2 id="shelf-h">Orchestra Section Vault</h2>
          <p class="lead"><span class="lead-fig">${m.c.free}</span><span class="lead-of">of ${m.c.active} ready to borrow now</span></p>
        </div>
        <div class="finder">
          ${searchBox('shelf-q', S.shelf.q, 'Find an instrument', 'Search code, brand, name')}
          <div class="segmented" role="group" aria-label="Filter instruments">
            <button type="button" data-shelf-mode="all" aria-pressed="${S.shelf.mode === 'all'}">All</button>
            <button type="button" data-shelf-mode="free" aria-pressed="${S.shelf.mode === 'free'}">Free only</button>
            <button type="button" data-shelf-mode="out" aria-pressed="${S.shelf.mode === 'out'}">Out &amp; Overdue</button>
          </div>
        </div>
      </div>
      <ul class="legend" aria-label="Key">
        <li><span class="sw free"></span>Free</li>
        <li><span class="sw out"></span>On loan <b class="num">${m.c.out}</b></li>
        <li><span class="sw collect"></span>To collect</li>
        <li><span class="sw overdue"></span>Overdue <b class="num">${m.c.overdue}</b></li>
        <li><span class="sw damaged"></span>Damaged <b class="num">${m.c.damaged}</b></li>
        <li><span class="sw req"></span>Request waiting</li>
        <li class="match" id="shelf-match" aria-live="polite"></li>
        ${writtenOff.length ? `<li class="wo" title="${esc(listJoin(writtenOff))}">${writtenOff.length} written off, not counted</li>` : ''}
      </ul>
      <div class="shelf-cols" aria-hidden="true"><span>Section</span><span>Instruments</span><span>Total</span><span>Free</span></div>
      <div class="shelf-rows" style="--cols:${cols}">
        ${m.sections.map((s) => {
          const pct = s.total ? Math.round((s.free / s.total) * 100) : 0;
          const icon = SEC_ICON[s.name] || SEC_ICON.default;
          return `<div class="shelf-row" data-section="${esc(s.name)}">
            <div class="sec-cell">
              <span class="sec-icon">${icon}</span>
              <div class="sec-info">
                <div class="sec">${esc(s.name)}</div>
                <div class="sec-meta"><span class="sec-bar"><i style="width:${pct}%"></i></span><span class="num">${s.free} of ${s.total} free</span></div>
              </div>
            </div>
            <div class="cells">${s.cells.map((i) => cell(m, i)).join('')}</div>
            <div class="cnt tot num">${s.total}</div>
            <div class="cnt num"><b>${s.free}</b></div>
          </div>`;
        }).join('')}
      </div>
      <div class="detail" id="shelf-detail" aria-live="polite"></div>
      <div class="card-foot"><a class="card-link" href="#/stock">Open full stock table with brands and remarks</a></div>
    </section>`;
  }

  function cellLabel(m, i) {
    let t = `${i.code}, ${i.brand}: `;
    if (i.state === 'Available') t += 'free';
    else if (i.state === 'Damaged') t += 'damaged';
    else if (i.borrow) t += `with ${i.holder}, due back ${fmtDate(i.due)}${i.state === 'Overdue' ? `, ${plural(i.daysOver, 'day')} overdue` : ''}`;
    else t += `approved for ${i.holder} (to collect), due back ${fmtDate(i.due)}`;
    const req = m.waitingFor[i.code];
    if (req) t += `. ${plural(req.length, 'request')} waiting`;
    return t;
  }

  function cell(m, i) {
    const k = shelfKind(i);
    const right = (k === 'out' || k === 'collect') ? initials(i.holder) : k === 'overdue' ? `${i.daysOver} d` : '';
    return `<button type="button" class="cell ${k}" data-code="${esc(i.code)}" aria-pressed="${S.shelf.selected === i.code}" aria-label="${esc(cellLabel(m, i))}">`
      + `<span class="n">${esc(i.no)}</span>${right ? `<span class="r" aria-hidden="true">${esc(right)}</span>` : ''}`
      + `${m.waitingFor[i.code] ? '<i class="req" aria-hidden="true"></i>' : ''}</button>`;
  }

  function detail(m, code) {
    const i = m.byCode[code];
    if (!i) return '';
    let line;
    if (i.state === 'Available') line = 'On the shelf and ready to borrow.';
    else if (i.state === 'Damaged') line = 'Damaged. It cannot be lent until a teacher marks it Good or Fair again.';
    else {
      line = `With <b>${esc(i.holder)}</b> (${esc(i.holderClass)}). `
        + (i.borrow ? `Borrowed ${fmtDate(i.borrow)}, due back ${fmtDate(i.due)}` : `Approved (not yet collected), due back ${fmtDate(i.due)}`);
      line += i.state === 'Overdue' ? `: <b>${plural(i.daysOver, 'day')} overdue</b>.` : '.';
    }
    const reqs = m.waitingFor[i.code] || [];
    if (reqs.length) {
      line += ` ${reqs.length === 1 ? '1 request is' : `${reqs.length} requests are`} waiting: `
        + `${reqs.map((l) => `<b>${esc(l.member)}</b> (${esc(l.cls)}, asked ${fmtDate(l.request)})`).join('; ')}.`;
    }
    if (i.remark) line += ` Remark: ${esc(i.remark)}`;
    const ask = i.state === 'Available'
      ? `<a class="btn emerald sm" href="#/form?code=${encodeURIComponent(i.code)}">Borrow ${esc(i.code)} &rarr;</a>` : '';
    const hist = `<button type="button" class="btn sm" data-inspect-inst="${esc(i.code)}">View History</button>`;
    return `<div class="d1"><span><span class="who">${esc(i.code)}</span> <span class="what">· ${esc(i.brand)} · ${esc(i.condition)} condition</span></span>`
      + `<span class="num">${money(i.price)}</span></div><div class="d2row"><p class="d2">${line}</p><div class="d2-actions">${hist}${ask}</div></div>`;
  }

  function select(code) {
    S.shelf.selected = code;
    $$('.cell').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.code === code)));
    const box = $('#shelf-detail');
    if (box) box.innerHTML = detail(S.m, code);
  }

  function applyShelf() {
    const m = S.m;
    const q = S.shelf.q.trim().toLowerCase();
    const mode = S.shelf.mode;
    let found = 0;
    let free = 0;
    let only = null;
    $$('.shelf-row').forEach((row) => {
      let any = false;
      $$('.cell', row).forEach((c) => {
        const i = m.byCode[c.dataset.code];
        const modeOk = mode === 'all' || (mode === 'free' ? i.state === 'Available' : (i.state === 'On loan' || i.state === 'Overdue'));
        const hit = (!q || haystack(m, i).includes(q)) && modeOk;
        c.classList.toggle('dim', !hit);
        if (hit) { any = true; found += 1; only = i.code; if (i.state === 'Available') free += 1; }
      });
      row.classList.toggle('dim', !any);
    });
    const match = $('#shelf-match');
    if (match) {
      match.textContent = !q && mode === 'all' ? ''
        : found ? `${plural(found, 'instrument')} shown, ${free} free` : `Nothing matches “${S.shelf.q.trim()}”`;
    }
    if (q && found === 1) select(only);
  }

  function responsesCard(m) {
    const waiting = m.waiting.map((r) => {
      const notes = [...new Set(r.items.map((l) => requestNote(m, l)).filter((n) => n.warn).map((n) => n.text))];
      return `<li class="trow"><div><div class="t1">${memberLink(r.member)}</div>`
        + `<div class="t2">${esc(r.cls)} · asked ${fmtDate(r.request)} · return by ${fmtDate(r.due)}</div>`
        + `${notes.map((t) => `<div class="t3 warn">${esc(t)}</div>`).join('')}</div>`
        + `<span class="code">${r.items.map((l) => instLink(l.code)).join('<br>')}</span></li>`;
    });
    const decided = m.reqs.filter((r) => r.status !== 'Pending' && r.decided)
      .sort((a, b) => b.decided.localeCompare(a.decided) || b.id - a.id).slice(0, 3)
      .map((r) => `<li class="trow"><div><div class="t1">${memberLink(r.member)}</div>`
        + `<div class="t2">${r.items.map((l) => esc(l.code)).join(', ')} · decided ${fmtDate(r.decided)}</div></div>${kindPill(r)}</li>`);
    return `<section class="panel o-resp" aria-labelledby="resp-h"><header><div><h2 id="resp-h">Form Responses</h2>`
      + `<p class="meta">${m.waiting.length ? `${plural(m.waiting.length, 'request')} waiting for a teacher` : 'Nothing is waiting for a teacher'}</p></div>`
      + `<a class="card-link" href="#/responses">All</a></header>`
      + `<p class="group">Waiting <span class="num">${waiting.length}</span></p>`
      + (waiting.length ? `<ul>${waiting.join('')}</ul>` : '<p class="empty-line">No requests are waiting.</p>')
      + (decided.length ? `<p class="group">Decided Lately</p><ul>${decided.join('')}</ul>` : '')
      + `<div class="card-foot"><a class="card-link" href="${TEACHER_APP}" target="_blank" rel="noopener">Approve or reject in the Teachers' App</a></div>`
      + '</section>';
  }

  function needsTeacher(m) {
    const group = (label, n, rows, none) => `<div><p class="group">${label} <span class="num">${n}</span></p>`
      + (n ? `<ul>${rows.join('')}</ul>` : `<p class="empty-line">${none}</p>`) + '</div>';
    const over = m.overdue.map((i) => `<li class="trow"><div><div class="t1">${memberLink(i.holder)}</div>`
      + `<div class="t2">${esc(i.holderClass)} · ${instLink(i.code)} · due ${fmtDate(i.due)}</div></div>`
      + `<span class="pill neg">${plural(i.daysOver, 'day')}</span></li>`);
    const soon = m.dueSoon.map((i) => `<li class="trow"><div><div class="t1">${memberLink(i.holder)}</div>`
      + `<div class="t2">${esc(i.holderClass)} · ${instLink(i.code)} · due ${fmtDate(i.due)}</div></div>`
      + `<span class="pill wait">${i.daysLeft === 0 ? 'Due today' : `In ${plural(i.daysLeft, 'day')}`}</span></li>`);
    const dmg = m.damaged.map((i) => `<li class="trow"><div><div class="t1">${instLink(i.code)}</div>`
      + `<div class="t2">${esc(i.brand)}${i.remark ? ` · ${esc(i.remark)}` : ' · not lent while damaged'}</div></div><span class="num">${money(i.price)}</span></li>`);
    return `<section class="panel o-attention" aria-labelledby="att-h"><header><div><h2 id="att-h">Needs a Teacher</h2><p class="meta">Overdue items, loans due within 60 days, and instruments marked damaged.</p></div></header>
      <div class="att-groups">${group('Overdue', over.length, over, 'Nothing is overdue.')}${group('Due Soon (60 Days)', soon.length, soon, 'Nothing due in the next 60 days.')}${group('Damaged', dmg.length, dmg, 'Nothing is damaged.')}</div>
    </section>`;
  }

  /* ---------------------------------------------------------------- stock list */

  const STABS = [['all', 'All'], ['Available', 'Free'], ['On loan', 'On loan'], ['Overdue', 'Overdue'], ['Damaged', 'Damaged'], ['Written off', 'Written off']];

  function filteredStock(m) {
    const q = S.stock.q.trim().toLowerCase();
    const sec = S.stock.sec;
    const base = m.instruments.filter((i) => (sec === 'all' || i.section === sec) && (!q || haystack(m, i).includes(q)));
    const rows = base.filter((i) => S.stock.tab === 'all' || i.state === S.stock.tab);
    return { base, rows };
  }

  function stockView() {
    const m = S.m;
    if (!m) return titleRow('Instruments', S.status === 'error' ? 'The instrument list could not be loaded.' : 'Reading the instrument list…') + loadingOr('the instrument list', 8) + heritageFooter();
    const sub = `Everything the orchestra owns: ${plural(m.instruments.length, 'instrument')} in ${m.sections.length} sections, worth ${moneyText(m.c.value)}${m.c.writtenOff ? ` without the ${m.c.writtenOff} written off` : ''}. Tap any instrument or borrower for history.`;
    const secOpts = ['<option value="all">All sections</option>', ...m.sections.map((s) => `<option value="${esc(s.name)}"${S.stock.sec === s.name ? ' selected' : ''}>${esc(s.name)}</option>`)].join('');
    return titleRow('Instruments', sub,
      `<button class="btn" type="button" data-action="csv-stock">${ICON.download}Export CSV</button>`
      + `<button class="btn" type="button" data-action="print">${ICON.print}Print</button>`)
      + '<div class="tabs" role="tablist" aria-label="State" id="stock-tabs"></div>'
      + `<div class="toolbar"><div class="toolbar-left">${searchBox('stock-q', S.stock.q, 'Search the stock', 'Code, brand, or remark')}`
      + `<select id="stock-sec" class="select-ctrl" aria-label="Filter by section">${secOpts}</select></div>`
      + '<span class="count num" id="stock-count"></span></div>'
      + '<section class="panel"><div class="table-wrap"><table class="list"><thead><tr><th>Instrument</th><th>Section</th><th>Brand</th>'
      + '<th class="n">Unit price</th><th>Condition</th><th>State</th><th>Holder</th><th class="n">Due back</th><th>Remark</th></tr></thead>'
      + '<tbody id="stock-body"></tbody></table></div></section>'
      + heritageFooter();
  }

  function updateStock() {
    const m = S.m;
    const { base, rows } = filteredStock(m);
    $('#stock-tabs').innerHTML = tabsHtml(STABS, S.stock.tab, (k) => (k === 'all' ? base.length : base.filter((i) => i.state === k).length));
    $('#stock-body').innerHTML = rows.length ? rows.map((i) => {
      const line = [i.section, i.brand, `${i.condition} condition`, i.holder ? `${i.holder}, ${i.holderClass}` : '', i.due ? `due ${fmtDate(i.due)}` : '', moneyText(i.price), i.remark]
        .filter(Boolean).join(' · ');
      return `<tr><td class="id">${instLink(i.code)}</td><td>${esc(i.section)}</td><td>${esc(i.brand)}</td><td class="n">${money(i.price)}</td>`
        + `<td>${esc(i.condition)}</td><td class="key">${instState(i)}</td>`
        + `<td>${i.holder ? `${memberLink(i.holder)}<span class="s">${esc(i.holderClass)}</span>` : DASH}</td>`
        + `<td class="n">${date(i.due)}</td><td class="remark">${i.remark ? esc(i.remark) : DASH}</td><td class="m-line">${esc(line)}</td></tr>`;
    }).join('') : '<tr class="table-empty"><td colspan="9">No instruments match your search.</td></tr>';
    $('#stock-count').textContent = plural(rows.length, 'instrument');
  }

  /* ---------------------------------------------------------------- the borrowing form */

  function instOptions(m, sel, skip, placeholder) {
    const free = m.active.filter((i) => i.state === 'Available');
    return `<option value="">${placeholder}</option>` + m.sections.map((s) => {
      const items = free.filter((i) => i.section === s.name);
      if (!items.length) return '';
      return `<optgroup label="${esc(s.name)}">${items.map((i) => `<option value="${esc(i.code)}"${i.code === sel ? ' selected' : ''}`
        + `${skip && i.code === skip ? ' disabled' : ''}>${esc(i.code)} · ${esc(i.brand)} · ${moneyText(i.price)}${m.waitingFor[i.code] ? ' (request waiting)' : ''}</option>`).join('')}</optgroup>`;
    }).join('');
  }

  function field(id, label, control, err, wide) {
    const attrs = err ? ` aria-invalid="true" aria-describedby="${id}-err"` : '';
    return `<div class="field${err ? ' bad' : ''}${wide ? ' wide' : ''}"><label for="${id}">${label}</label>${control.replace('<input', `<input id="${id}"${attrs}`).replace('<select', `<select id="${id}"${attrs}`)}`
      + `${err ? `<p class="field-err" id="${id}-err">${esc(err)}</p>` : ''}</div>`;
  }

  function quickPickButtons(m) {
    const dues = dueOptions(m.today);
    if (!dues.length) return '';
    const picks = [];
    const addPick = (label, opt) => { if (opt && !picks.some((p) => p.opt.value === opt.value)) picks.push({ label, opt }); };
    addPick(`Short · ${fmtDate(dues[0].iso)} (RM10)`, dues.find((o) => o.months <= 2) || dues[0]);
    const m3 = dues.find((o) => o.months >= 3) || dues[dues.length - 1];
    addPick(`3+ mo · ${fmtDate(m3.iso)} (RM20)`, m3);
    const m6 = dues.find((o) => o.months >= 6);
    if (m6) addPick(`6 mo · ${fmtDate(m6.iso)} (RM20)`, m6);
    const yr = dues[dues.length - 1];
    addPick(`1 year · ${fmtDate(yr.iso)} (RM${FEE(yr.months)})`, yr);
    return `<div class="quick-picks" role="group" aria-label="Quick return dates">${picks.map((p) =>
      `<button type="button" class="quick-chip" data-due-quick="${p.opt.value}" aria-pressed="${S.form.v.due === p.opt.value}">${esc(p.label)}</button>`
    ).join('')}</div>`;
  }

  function conflictBanner(m) {
    const v = S.form.v;
    const chosen = [...new Set([v.c1, v.c2].filter(Boolean))];
    const msgs = chosen.filter((c) => m.waitingFor[c]).map((c) => {
      const n = m.waitingFor[c].length;
      return `${esc(c)} already has ${plural(n, 'pending request')}. A teacher decides which request gets approved.`;
    });
    return msgs.join(' ');
  }

  function formView() {
    const m = S.m;
    const head = titleRow('Borrowing Form', 'Ask for 1 or 2 instruments. This replaces the paper slip and Google Form: your request goes straight into the database for a teacher to approve.');
    if (!m) return head + loadingOr('the instrument list', 3) + heritageFooter();
    return head + `<div class="two">${S.form.sent ? sentCard() : formCard(m)}${formRail()}</div>${heritageFooter()}`;
  }

  function formCard(m) {
    const v = S.form.v;
    const bad = S.form.bad || {};
    const nFree = m.c.free;
    const offline = S.source !== 'live';
    const dues = dueOptions(m.today);
    const conflict = conflictBanner(m);
    return `<section><form id="req-form" class="form-stack" novalidate>
      <div class="step-card">
        <div class="step-head"><span class="step-num">1</span><h2>Who you are</h2></div>
        <p class="hint">Type your name and class as listed in your STSO member profile.</p>
        <div class="fields three">
          ${field('f-name', 'Full name', `<input name="name" autocomplete="name" maxlength="80" placeholder="e.g. Lim Jia Hui" value="${esc(v.name)}">`, bad.name)}
          ${field('f-cls', 'Class', `<input name="cls" placeholder="e.g. 4 Dedikasi" maxlength="20" value="${esc(v.cls)}">`, bad.cls)}
          ${field('f-ic4', 'Last 4 digits of IC', `<input name="ic4" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="e.g. 0001" value="${esc(v.ic4)}">`, bad.ic4)}
        </div>
      </div>

      <div class="step-card">
        <div class="step-head"><span class="step-num">2</span><h2>Choose 1 or 2 free instruments</h2></div>
        <p class="hint">${nFree === 1 ? 'Only the 1 free instrument is listed' : `Only the ${nFree} free instruments are listed`}, with brand and unit price.</p>
        <div class="fields two">
          ${field('f-c1', 'Instrument', `<select name="c1">${instOptions(m, v.c1, null, 'Choose an instrument')}</select>`, bad.c1)}
          ${field('f-c2', 'Second instrument (optional)', `<select name="c2">${instOptions(m, v.c2, v.c1, 'None')}</select>`)}
        </div>
        <div class="form-conflict" id="form-conflict"${conflict ? '' : ' hidden'}>${conflict}</div>
      </div>

      <div class="step-card">
        <div class="step-head"><span class="step-num">3</span><h2>When will you return it?</h2></div>
        <p class="hint">Loans always end on the last day of a month, up to 12 months from today.</p>
        ${quickPickButtons(m)}
        <div class="fields two">
          ${field('f-due', 'Return by', `<select name="due"><option value="">Choose a month</option>${dues.map((o) => `<option value="${o.value}"${o.value === v.due ? ' selected' : ''}>${fmtDate(o.iso)} (${o.months <= 2 ? 'RM10' : 'RM20'})</option>`).join('')}</select>`, bad.due)}
          ${field('f-remark', 'Remark (optional)', `<input name="remark" maxlength="200" placeholder="e.g. For February concert" value="${esc(v.remark)}">`)}
        </div>
      </div>

      <div class="form-sum" id="form-sum" aria-live="polite">${summaryLine(m)}</div>
      ${offline ? '<p class="form-msg">The live database is offline right now, so requests cannot be sent. Try refreshing above or hand in a paper slip.</p>' : ''}
      ${S.form.error ? `<p class="form-msg err" role="alert" tabindex="-1">${esc(S.form.error)}</p>` : ''}

      <div class="form-actions">
        <button class="btn primary lg" type="submit"${offline || S.form.sending ? ' disabled' : ''}${S.form.sending ? ' aria-busy="true"' : ''}>${S.form.sending ? 'Sending request…' : 'Send Borrowing Request'}</button>
        <span class="small quiet">Nothing is lent until a teacher approves it.</span>
      </div>

      <div class="privacy-box">${ICON.lock}<span>Only the last 4 digits of your IC are checked to confirm your identity. Your full IC, phone number, and home address never leave the database.</span></div>
    </form></section>`;
  }

  function summaryLine(m) {
    const v = S.form.v;
    const items = [...new Set([v.c1, v.c2].filter(Boolean))].map((c) => m.byCode[c]).filter(Boolean);
    const due = dueOptions(m.today).find((o) => o.value === v.due);
    const head = (tag) => `<div class="ticket-head"><span class="ticket-brand"><img src="assets/stso-mark.png" width="22" height="22" alt="">STSO Digital Loan Slip</span><span class="small quiet">${tag}</span></div>`;
    if (!items.length || !due) {
      return `${head('Fee: RM10 / RM20')}<p class="quiet">Choose an instrument and a return month above to preview your digital loan slip and rental fee.</p>`;
    }
    const who = v.name.trim() ? `<b>${esc(v.name.trim())}</b> asks` : 'You ask';
    const what = listJoin(items.map((i) => `<b>${esc(i.code)}</b> (${esc(i.brand)})`));
    const worth = items.length > 1 ? `, worth ${moneyText(items.reduce((t, i) => t + i.price, 0))} together` : `, worth ${moneyText(items[0].price)}`;
    const len = due.months < 1 ? 'under a month' : `about ${plural(due.months, 'month')}`;
    const fee = FEE(due.months);
    return `${head(`${plural(items.length, 'instrument')} · ${len}`)}<div class="sum-row">
      <div>${who} for ${what}${worth}, until <b>${fmtDate(due.iso)}</b>.<br><span class="small quiet">One-off rental fee, paid once after a teacher approves.</span></div>
      <div class="ticket-fee num">${moneyText(fee)}</div>
    </div>`;
  }

  function check(v) {
    const bad = {};
    if (!v.name.trim()) bad.name = 'Type your full name.';
    if (!v.cls.trim()) bad.cls = 'Type your class.';
    if (!/^\d{4}$/.test(v.ic4)) bad.ic4 = 'Type the last 4 digits.';
    if (!v.c1) bad.c1 = 'Choose an instrument.';
    if (!v.due) bad.due = 'Choose a month.';
    return Object.keys(bad).length ? bad : null;
  }

  async function send() {
    if (!S.m || S.form.sending || S.source !== 'live') return;
    const v = S.form.v;
    S.form.bad = check(v);
    S.form.error = null;
    if (S.form.bad) {
      render();
      const first = ['name', 'cls', 'ic4', 'c1', 'due'].find((k) => S.form.bad[k]);
      const el = $(`#f-${first}`);
      if (el) el.focus();
      return;
    }
    const codes = [...new Set([v.c1, v.c2].filter(Boolean))];
    const body = new URLSearchParams({
      full_name: v.name.trim(), class_name: v.cls.trim(), ic4: v.ic4, codes: codes.join(','), due_month: v.due, remark: v.remark.trim(),
    });
    S.form.sending = true;
    render();
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(`${API}request`, { method: 'POST', body, signal: ctl.signal, cache: 'no-store' });
      const ct = r.headers.get('content-type') || '';
      if (!r.ok && !ct.includes('application/json')) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      if (!r.ok && j.ok) throw new Error(`HTTP ${r.status}`);
      if (j.ok) {
        S.form.sent = { id: j.loan_id, due: j.due_date, name: v.name.trim(), codes };
        S.form.v = { ...BLANK };
      } else {
        S.form.error = j.message || 'The request was not accepted.';
      }
    } catch (err) {
      console.warn('The request did not go through:', err);
      S.form.error = 'The database did not answer, so the request may not have arrived. Check Form Responses before sending again.';
    } finally {
      clearTimeout(t);
    }
    S.form.sending = false;
    render();
    if (S.form.sent) {
      const box = $('#sent');
      if (box) box.focus();
      load();
    } else {
      const msg = $('.form-msg.err');
      if (msg) msg.focus();
    }
  }

  function sentCard() {
    const s = S.form.sent;
    const r = S.m && S.m.reqs.find((x) => x.id === s.id);
    return `<section class="panel sent" id="sent" tabindex="-1" aria-labelledby="sent-h">
      <div class="sent-check">${ICON.check}</div>
      <h2 id="sent-h">Request ${esc(s.id)} is in</h2>
      <p class="sub">${esc(r ? r.member : s.name)} asked for ${esc(listJoin(s.codes))} until ${fmtDate(s.due)}. It is now waiting for a teacher to approve in the Teachers' App.</p>
      <div class="b-actions">
        <a class="btn primary lg" href="#/responses">See Form Responses</a>
        <button class="btn lg" type="button" data-action="new-form">Fill in Another</button>
      </div>
    </section>`;
  }

  function formRail() {
    return `<div class="col">
      <section class="panel"><header><h2>After you send it</h2></header><ol class="steps">
        <li>A teacher approves or rejects your request in the Teachers' App.</li>
        <li>Collect the instrument from the store and sign the slip.</li>
        <li>Pay the rental once: RM10 for up to 2 months, RM20 for 3 to 12.</li>
        <li>Bring it back by the last day of your month and sign again.</li>
      </ol></section>
      <section class="panel"><header><h2>Orchestra Rules</h2></header><ul class="rules">
        <li>Max 2 instruments per member.<span class="s">You can hold at most 2 instruments at once, with 1 pending request at a time.</span></li>
        <li>Teacher approval required.<span class="s">Both hand-over and return must be signed.</span></li>
        <li>Month-end due dates.<span class="s">Every loan ends on the last day of a month, up to 1 year ahead.</span></li>
        <li>Rent once, pay once.<span class="s">RM10 for 0–2 months; RM20 for 3–12 months.</span></li>
        <li>Usable instruments only.<span class="s">Only instruments in Good or Fair condition can be borrowed.</span></li>
      </ul></section>
    </div>`;
  }

  /* ---------------------------------------------------------------- form responses */

  const RTABS = [['all', 'All'], ['Waiting', 'Waiting'], ['Approved', 'Approved'], ['Rejected', 'Rejected'], ['Returned', 'Returned']];

  function responsesView() {
    const m = S.m;
    if (!m) return titleRow('Form Responses', S.status === 'error' ? 'The requests could not be loaded.' : 'Reading the requests…') + loadingOr('the requests', 7) + heritageFooter();
    const sub = `${plural(m.reqs.length, 'request')} from the borrowing form, newest first. Tap any member or instrument for full loan history.`;
    return titleRow('Form Responses', sub, `<a class="btn" href="${TEACHER_APP}" target="_blank" rel="noopener">Teachers' App${ICON.out}</a>`)
      + '<div class="tabs" role="tablist" aria-label="Status" id="resp-tabs"></div>'
      + `<div class="toolbar">${searchBox('resp-q', S.resp.q, 'Search the requests', 'Name, class, or instrument')}<span class="count num" id="resp-count"></span></div>`
      + '<section class="panel"><div class="table-wrap"><table class="list"><thead><tr><th class="n">No.</th><th class="n">Asked</th><th>Member</th>'
      + '<th>Instruments</th><th class="n">Return by</th><th>Status</th><th>Decided</th></tr></thead><tbody id="resp-body"></tbody></table></div></section>'
      + heritageFooter();
  }

  function updateResponses() {
    const m = S.m;
    const q = S.resp.q.trim().toLowerCase();
    const hay = (r) => [r.member, r.cls, r.kind, r.decidedBy, `request ${r.id}`, ...r.items.flatMap((l) => [l.code, l.section, l.brand])].join(' ').toLowerCase();
    const base = m.reqs.filter((r) => !q || hay(r).includes(q));
    const rows = base.filter((r) => S.resp.tab === 'all' || r.tab === S.resp.tab);
    $('#resp-tabs').innerHTML = tabsHtml(RTABS, S.resp.tab, (k) => (k === 'all' ? base.length : base.filter((r) => r.tab === k).length));
    $('#resp-body').innerHTML = rows.length ? rows.map((r) => {
      const codes = r.items.map((l) => l.code);
      const warns = r.status === 'Pending'
        ? [...new Set(r.items.map((l) => requestNote(m, l)).filter((n) => n.warn).map((n) => n.text))] : [];
      const line = [`request ${r.id}`, listJoin(codes), `asked ${fmtDate(r.request)}`, `until ${fmtDate(r.due)}`, r.decided ? `decided ${fmtDate(r.decided)}` : ''].filter(Boolean).join(' · ');
      return `<tr><td class="n quiet">${r.id}</td><td class="n">${date(r.request)}</td>`
        + `<td class="id">${memberLink(r.member)}<span class="s">${esc(r.cls)}</span></td>`
        + `<td>${r.items.map((l) => `${instLink(l.code)} <span class="quiet">${esc(l.brand)}</span>`).join('<br>')}${warns.map((w) => `<span class="s" style="color:var(--damaged)">${esc(w)}</span>`).join('')}</td>`
        + `<td class="n">${date(r.due)}</td><td class="key">${kindPill(r)}</td>`
        + `<td>${r.decided ? `${fmtDate(r.decided)}${r.decidedBy ? `<span class="s">${esc(r.decidedBy)}</span>` : ''}` : DASH}</td>`
        + `<td class="m-line">${esc(line)}</td></tr>`;
    }).join('') : '<tr class="table-empty"><td colspan="7">No requests match your search.</td></tr>';
    $('#resp-count').textContent = plural(rows.length, 'request');
  }

  /* ---------------------------------------------------------------- loan record */

  const KTABS = [['all', 'All'], ['Out', 'Out'], ['Overdue', 'Overdue'], ['Returned', 'Returned']];

  function filteredRecord(m) {
    const q = S.rec.q.trim().toLowerCase();
    const hay = (l) => [l.member, l.cls, l.code, l.section, l.brand, l.remark, l.bSign, l.rSign, l.state].join(' ').toLowerCase();
    const base = m.slip.filter((l) => !q || hay(l).includes(q));
    const rows = base.filter((l) => S.rec.tab === 'all' || l.state === S.rec.tab);
    return { base, rows };
  }

  function recordView() {
    const m = S.m;
    if (!m) return titleRow('Loan Record', S.status === 'error' ? 'The loan record could not be loaded.' : 'Reading the loan record…') + loadingOr('the loan record', 8) + heritageFooter();
    const sub = 'Every instrument handed over, matching the physical slip columns: code, class, borrow & return signatures, brand, and remark. Newest first.';
    return titleRow('Loan Record', sub,
      `<button class="btn" type="button" data-action="csv-record">${ICON.download}Export CSV</button>`
      + `<button class="btn" type="button" data-action="print">${ICON.print}Print</button>`)
      + '<div class="tabs" role="tablist" aria-label="State" id="rec-tabs"></div>'
      + `<div class="toolbar">${searchBox('rec-q', S.rec.q, 'Search the record', 'Name, code, or remark')}<span class="count num" id="rec-count"></span></div>`
      + '<section class="panel"><div class="table-wrap"><table class="list slip"><thead><tr><th class="n">No.</th><th>Instrument</th><th>Brand</th>'
      + '<th>Borrowed by</th><th>Borrowed</th><th class="n">Due back</th><th>Returned</th><th>Remark</th></tr></thead><tbody id="rec-body"></tbody></table></div></section>'
      + heritageFooter();
  }

  function updateRecord() {
    const m = S.m;
    const { base, rows } = filteredRecord(m);
    $('#rec-tabs').innerHTML = tabsHtml(KTABS, S.rec.tab, (k) => (k === 'all' ? base.length : base.filter((l) => l.state === k).length));
    $('#rec-body').innerHTML = rows.length ? rows.map((l) => {
      const back = l.ret ? `${fmtDate(l.ret)}<span class="s">Signed: ${esc(l.rSign)}</span>`
        : l.state === 'Overdue' ? `<span class="late">${plural(l.daysOver, 'day')} late</span>` : '<span class="quiet">Not yet</span>';
      const line = [l.member, l.cls, l.brand, `out ${fmtDate(l.borrow)}`, `due ${fmtDate(l.due)}`, l.remark].filter(Boolean).join(' · ');
      return `<tr><td class="n quiet">${l.no}</td><td class="id">${instLink(l.code)}</td><td>${esc(l.brand)}</td>`
        + `<td>${memberLink(l.member)}<span class="s">${esc(l.cls)}</span></td>`
        + `<td>${fmtDate(l.borrow)}<span class="s">Signed: ${esc(l.bSign)}</span></td>`
        + `<td class="n">${date(l.due)}</td><td class="key">${back}</td>`
        + `<td class="remark">${l.remark ? esc(l.remark) : DASH}</td><td class="m-line">${esc(line)}</td></tr>`;
    }).join('') : '<tr class="table-empty"><td colspan="8">Nothing in the record matches.</td></tr>';
    $('#rec-count').textContent = plural(rows.length, 'line');
  }

  /* ---------------------------------------------------------------- slide-over history drawer */

  function renderDrawer() {
    const sheet = $('#sheet');
    const back = $('#sheet-backdrop');
    if (!sheet || !back) return;
    if (!S.drawer || !S.m) {
      sheet.hidden = true;
      back.hidden = true;
      return;
    }
    const m = S.m;
    const { kind, key } = S.drawer;
    let title = '';
    let subtitle = '';
    let body = '';

    if (kind === 'instrument') {
      const i = m.byCode[key];
      if (!i) { closeDrawer(); return; }
      title = i.code;
      subtitle = `${i.section} · ${i.brand}`;
      const history = m.loans.filter((l) => l.code === i.code);
      body = `<dl class="spec-grid">
          <div><dt>Status</dt><dd>${instState(i)}</dd></div>
          <div><dt>Condition</dt><dd>${esc(i.condition)}</dd></div>
          <div><dt>Unit Price</dt><dd class="num">${moneyText(i.price)}</dd></div>
          <div><dt>Holder</dt><dd>${i.holder ? `${memberLink(i.holder)} (${esc(i.holderClass)})` : 'In Store'}</dd></div>
        </dl>
        ${i.remark ? `<p class="small"><b>Remark:</b> ${esc(i.remark)}</p>` : ''}
        ${i.state === 'Available' ? `<a class="btn emerald" href="#/form?code=${encodeURIComponent(i.code)}" data-close-drawer>Borrow ${esc(i.code)} &rarr;</a>` : ''}
        <div><p class="group">Loan History <span class="num">${history.length}</span></p>
        ${history.length ? `<ul class="timeline">${history.map((l) => `<li class="tl-item">
          <div class="tl-top"><b>${memberLink(l.member)}</b> ${kindPill({ kind: l.state, daysOver: l.daysOver })}</div>
          <div class="t2">Request #${l.id} · ${esc(l.cls)} · asked ${fmtDate(l.request)} · due ${fmtDate(l.due)}</div>
          ${l.borrow ? `<div class="t2">Out ${fmtDate(l.borrow)} (${esc(l.bSign)}) ${l.ret ? `→ Returned ${fmtDate(l.ret)} (${esc(l.rSign)})` : '→ Still out'}</div>` : ''}
          ${l.remark ? `<div class="t3">${esc(l.remark)}</div>` : ''}
        </li>`).join('')}</ul>` : '<p class="empty-line">No loan history recorded yet.</p>'}</div>`;
    } else {
      const mLoans = m.reqs.filter((r) => r.member === key);
      const held = m.holds[key] || [];
      const cls = (mLoans[0] && mLoans[0].cls) || (held[0] && held[0].holderClass) || 'Member';
      title = key;
      subtitle = `${cls} · Holds ${held.length} of ${LIMIT} max`;
      body = `<dl class="spec-grid">
          <div><dt>Currently Holding</dt><dd class="num">${held.length} / ${LIMIT}</dd></div>
          <div><dt>Total Requests</dt><dd class="num">${mLoans.length}</dd></div>
        </dl>
        ${held.length ? `<div><p class="group">Currently Held</p><ul class="timeline">${held.map((i) => `<li class="tl-item">
          <div class="tl-top">${instLink(i.code)} ${instState(i)}</div>
          <div class="t2">${esc(i.brand)} · due ${fmtDate(i.due)}</div>
        </li>`).join('')}</ul></div>` : ''}
        <div><p class="group">All Requests &amp; Loans <span class="num">${mLoans.length}</span></p>
        ${mLoans.length ? `<ul class="timeline">${mLoans.map((r) => `<li class="tl-item">
          <div class="tl-top"><b>Request #${r.id}</b> ${kindPill(r)}</div>
          <div class="t2">Asked ${fmtDate(r.request)} · due ${fmtDate(r.due)}${r.decidedBy ? ` · decided by ${esc(r.decidedBy)}` : ''}</div>
          <div class="t3">${r.items.map((l) => `${instLink(l.code)} (${esc(l.brand)})`).join(', ')}</div>
        </li>`).join('')}</ul>` : '<p class="empty-line">No requests recorded yet.</p>'}</div>`;
    }

    sheet.innerHTML = `<div class="sheet-head">
      <div><h2 id="sheet-title">${esc(title)}</h2><p class="meta">${esc(subtitle)}</p></div>
      <button type="button" class="sheet-close" data-action="close-drawer" aria-label="Close panel">${ICON.close}</button>
    </div><div class="sheet-body">${body}</div>`;
    back.hidden = false;
    sheet.hidden = false;
  }

  function openDrawer(kind, key) {
    S.lastFocus = document.activeElement;
    S.drawer = { kind, key };
    renderDrawer();
    const sheet = $('#sheet');
    if (sheet) sheet.focus();
  }

  function closeDrawer() {
    if (!S.drawer) return;
    S.drawer = null;
    renderDrawer();
    if (S.lastFocus && typeof S.lastFocus.focus === 'function') S.lastFocus.focus();
    S.lastFocus = null;
  }

  /* ---------------------------------------------------------------- CSV export */

  function csvCell(v) {
    const s = String(v ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function downloadCSV(filename, headers, rows) {
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${filename}`);
  }

  /* ---------------------------------------------------------------- render & events */

  const ROUTES = { '': 'home', home: 'home', overview: 'home', stock: 'stock', instruments: 'stock', form: 'form', responses: 'responses', record: 'record', loans: 'record' };
  const VIEWS = { home, stock: stockView, form: formView, responses: responsesView, record: recordView };
  const LISTS = {
    stock: [S.stock, () => updateStock()],
    responses: [S.resp, () => updateResponses()],
    record: [S.rec, () => updateRecord()],
  };

  function route() {
    const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
    return { r: ROUTES[path] || 'home', q: new URLSearchParams(query || '') };
  }

  function prefill(q) {
    const code = q.get('code');
    if (!code || !S.m) return;
    const i = S.m.byCode[code];
    if (i && i.state === 'Available') {
      S.form.sent = null;
      S.form.v.c1 = code;
      if (S.form.v.c2 === code) S.form.v.c2 = '';
    }
    history.replaceState(null, '', '#/form');
  }

  function updateNavBadges() {
    const n = S.m ? S.m.waiting.length : 0;
    ['#nav-wait-badge', '#mob-wait-badge'].forEach((sel) => {
      const b = $(sel);
      if (!b) return;
      b.hidden = !n;
      b.textContent = n ? String(n) : '';
    });
    const pd = $('#print-date');
    if (pd && S.m) pd.textContent = `Printed from live register (${fmtDate(S.m.today)})`;
  }

  function render() {
    applyTheme(false);
    applyTextSize(false);
    const { r, q } = route();
    if (r === 'form') prefill(q);
    $$('[data-route]').forEach((a) => {
      if (a.dataset.route === r) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const act = document.activeElement;
    const focused = act && act.id && $('#canvas').contains(act) ? act.id : null;
    let range = null;
    try { if (focused && typeof act.selectionStart === 'number') range = [act.selectionStart, act.selectionEnd]; } catch (e) { range = null; }
    $('#canvas').innerHTML = VIEWS[r]();
    updateNavBadges();
    if (S.m) {
      if (r === 'home') {
        const m = S.m;
        if (!S.shelf.selected || !m.byCode[S.shelf.selected] || m.byCode[S.shelf.selected].state === 'Written off') {
          S.shelf.selected = (m.overdue[0] || m.active.find((i) => i.state === 'On loan') || m.active[0] || {}).code || null;
        }
        if (S.shelf.selected) select(S.shelf.selected);
        applyShelf();
      }
      if (LISTS[r]) LISTS[r][1]();
    }
    if (S.drawer) renderDrawer();
    if (focused) {
      const el = document.getElementById(focused);
      if (el) {
        el.focus();
        if (range) try { el.setSelectionRange(range[0], range[1]); } catch (e) { /* not text */ }
      }
    }
  }

  document.addEventListener('click', (e) => {
    const instBtn = e.target.closest('[data-inspect-inst]');
    if (instBtn && S.m) { openDrawer('instrument', instBtn.dataset.inspectInst); return; }

    const memBtn = e.target.closest('[data-inspect-member]');
    if (memBtn && S.m) { openDrawer('member', memBtn.dataset.inspectMember); return; }

    if (e.target.closest('[data-close-drawer]') || e.target.id === 'sheet-backdrop') {
      closeDrawer();
      return;
    }

    const jump = e.target.closest('[data-jump]');
    if (jump && S.m) {
      const [targetRoute, targetTab] = jump.dataset.jump.split(':');
      if (LISTS[targetRoute]) LISTS[targetRoute][0].tab = targetTab;
      if (targetRoute === 'stock') S.stock.sec = 'all';
      location.hash = `#/${targetRoute}`;
      return;
    }

    const qp = e.target.closest('[data-due-quick]');
    if (qp && S.m) {
      S.form.v.due = qp.dataset.dueQuick;
      const sel = $('#f-due');
      if (sel) sel.value = S.form.v.due;
      if (S.form.bad && S.form.bad.due) {
        delete S.form.bad.due;
        const box = sel && sel.closest('.field');
        if (box) { box.classList.remove('bad'); const err = $('.field-err', box); if (err) err.remove(); }
      }
      $$('[data-due-quick]').forEach((b) => b.setAttribute('aria-pressed', String(b === qp)));
      $('#form-sum').innerHTML = summaryLine(S.m);
      return;
    }

    const act = e.target.closest('[data-action]');
    if (act) {
      const a = act.dataset.action;
      if (a === 'refresh') load();
      if (a === 'print') window.print();
      if (a === 'theme') {
        S.theme = effectiveTheme() === 'dark' ? 'light' : 'dark';
        savePref('stso-theme', S.theme);
        applyTheme(true);
      }
      if (a === 'text-size') { S.textLg = !S.textLg; savePref('stso-text-lg', S.textLg ? '1' : '0'); applyTextSize(true); }
      if (a === 'close-drawer') closeDrawer();
      if (a === 'new-form') { S.form.sent = null; S.form.error = null; S.form.bad = null; render(); const f = $('#f-name'); if (f) f.focus(); }
      if (a === 'csv-stock' && S.m) {
        const { rows } = filteredStock(S.m);
        downloadCSV(`stso-stock-${S.m.today}.csv`,
          ['Code', 'Section', 'Brand', 'Price_RM', 'Condition', 'State', 'Holder', 'Class', 'Due_Date', 'Remark'],
          rows.map((i) => [i.code, i.section, i.brand, i.price, i.condition, i.state, i.holder || '', i.holderClass || '', i.due || '', i.remark]));
      }
      if (a === 'csv-record' && S.m) {
        const { rows } = filteredRecord(S.m);
        downloadCSV(`stso-loan-record-${S.m.today}.csv`,
          ['No', 'Loan_ID', 'Instrument', 'Brand', 'Member', 'Class', 'Borrowed', 'Borrow_Sign', 'Due_Date', 'Returned', 'Return_Sign', 'State', 'Remark'],
          rows.map((l) => [l.no, l.id, l.code, l.brand, l.member, l.cls, l.borrow, l.bSign, l.due, l.ret || '', l.rSign, l.state, l.remark]));
      }
      return;
    }

    const c = e.target.closest('.cell');
    if (c && S.m) { select(c.dataset.code); return; }

    const f = e.target.closest('[data-shelf-mode]');
    if (f) {
      S.shelf.mode = f.dataset.shelfMode;
      $$('[data-shelf-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b === f)));
      applyShelf();
      return;
    }

    const t = e.target.closest('[data-tab]');
    const list = LISTS[route().r];
    if (t && list) {
      list[0].tab = t.dataset.tab;
      list[1]();
      const again = $(`[data-tab="${t.dataset.tab}"]`);
      if (again) again.focus();
    }
  });

  function handleFormField(e) {
    if (!S.m) return false;
    const el = e.target;
    if (el.form && el.form.id === 'req-form' && el.name in S.form.v) {
      S.form.v[el.name] = el.name === 'ic4' ? el.value.replace(/\D/g, '').slice(0, 4) : el.value;
      if (el.name === 'ic4' && el.value !== S.form.v.ic4) el.value = S.form.v.ic4;
      if (S.form.bad && S.form.bad[el.name]) {
        delete S.form.bad[el.name];
        const box = el.closest('.field');
        if (box) {
          box.classList.remove('bad');
          const msg = $('.field-err', box);
          if (msg) msg.remove();
        }
        el.removeAttribute('aria-invalid');
        el.removeAttribute('aria-describedby');
      }
      if (el.name === 'c1') {
        if (S.form.v.c2 === S.form.v.c1) S.form.v.c2 = '';
        const c2 = $('#f-c2');
        if (c2) c2.innerHTML = instOptions(S.m, S.form.v.c2, S.form.v.c1, 'None');
      }
      if (el.name === 'c1' || el.name === 'c2') {
        const box = $('#form-conflict');
        if (box) {
          const msg = conflictBanner(S.m);
          box.textContent = msg;
          box.hidden = !msg;
        }
      }
      if (el.name === 'due') {
        $$('[data-due-quick]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.dueQuick === S.form.v.due)));
      }
      const sumEl = $('#form-sum');
      if (sumEl) sumEl.innerHTML = summaryLine(S.m);
      return true;
    }
    return false;
  }

  document.addEventListener('input', (e) => {
    if (handleFormField(e) || !S.m) return;
    const el = e.target;
    if (el.id === 'shelf-q') { S.shelf.q = el.value; applyShelf(); }
    if (el.id === 'stock-q') { S.stock.q = el.value; updateStock(); }
    if (el.id === 'resp-q') { S.resp.q = el.value; updateResponses(); }
    if (el.id === 'rec-q') { S.rec.q = el.value; updateRecord(); }
  });

  document.addEventListener('change', (e) => {
    if (e.target.id === 'stock-sec' && S.m) {
      S.stock.sec = e.target.value;
      updateStock();
      return;
    }
    if (e.target.tagName === 'SELECT') handleFormField(e);
  });

  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'req-form') return;
    e.preventDefault();
    send();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && S.drawer) { closeDrawer(); return; }
    const tab = e.target.closest('[role="tablist"] [role="tab"]');
    if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      const tabs = $$('[role="tab"]', tab.closest('[role="tablist"]'));
      const i = tabs.indexOf(tab);
      if (i < 0 || !tabs.length) return;
      e.preventDefault();
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1
        : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      const targetTab = tabs[next].dataset.tab;
      tabs[next].click();
      const focusedTab = $(`[data-tab="${targetTab}"]`);
      if (focusedTab) focusedTab.focus();
    }
  });

  window.addEventListener('hashchange', () => {
    if (S.drawer) closeDrawer();
    render();
    window.scrollTo(0, 0);
    $('#canvas').focus({ preventScroll: true });
  });

  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (typeof mq.addEventListener === 'function') mq.addEventListener('change', () => applyTheme(false));
  }

  /* Tooltip on shelf tiles */
  const tip = $('#tip');
  function showTip(c) {
    if (!S.m) return;
    const i = S.m.byCode[c.dataset.code];
    if (!i) return;
    const label = cellLabel(S.m, i);
    const cut = label.indexOf(': ');
    tip.innerHTML = `<b>${esc(label.slice(0, cut))}</b><br>${esc(label.slice(cut + 2))}`;
    tip.hidden = false;
    const r = c.getBoundingClientRect();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
    const top = r.top - h - 8 < 8 ? r.bottom + 8 : r.top - h - 8;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }
  const hideTip = () => { if (tip) tip.hidden = true; };
  document.addEventListener('pointerover', (e) => {
    const c = e.target.closest('.cell');
    if (c && e.pointerType !== 'touch') showTip(c); else if (!c) hideTip();
  });
  document.addEventListener('focusin', (e) => { const c = e.target.closest('.cell'); if (c) showTip(c); else hideTip(); });
  window.addEventListener('scroll', hideTip, { passive: true });

  applyTheme(false);
  applyTextSize(false);
  render();
  load();
})();
