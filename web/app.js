/* STSO Instruments: reads the four read-only endpoints in sql/09_rest_api.sql straight from the visitor's
   browser and draws three screens from them (overview, instruments, loan register). When the database does not
   answer, it falls back to snapshot.json and says so. Every figure on screen is computed from the rows, and the
   facts the API also reports as totals are checked against them in the console. */
(() => {
  'use strict';

  const API = 'https://oracleapex.com/ords/stso-inventory/api/';
  const TEACHER_APP = 'https://oracleapex.com/ords/r/stso-inventory/stso-inventory/home';
  const TZ = 'Asia/Kuala_Lumpur';
  const LIMIT = 2; // BR6: a member holds at most two instruments
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  // every value from the database is text, never markup
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nf = new Intl.NumberFormat('en-MY', { maximumFractionDigits: 0 });
  const money = (v) => `<span class="u">RM</span>${nf.format(v)}`;
  const moneyText = (v) => `RM${nf.format(v)}`;
  const day = (s) => (s ? String(s).slice(0, 10) : null);
  const fmtDate = (iso) => { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); return `${d} ${MON[m - 1]} ${y}`; };
  const DASH = '<span class="dash" aria-label="none">—</span>';
  const date = (iso) => (iso ? fmtDate(iso) : DASH);
  const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const listJoin = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
  const initials = (name) => name.split(/\s+/).filter((w) => !/^(bin|binti|a\/l|a\/p)$/i.test(w)).slice(0, 3).map((w) => w[0].toUpperCase()).join('');
  const stampFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

  const ICON = {
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5"/></svg>',
    out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  };

  const S = {
    status: 'loading', m: null, source: null, at: null, refreshFailed: null, busy: false,
    shelf: { q: '', freeOnly: false, selected: null },
    inst: { q: '', tab: 'all' },
    loans: { q: '', tab: 'all' },
  };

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
        S.refreshFailed = new Date(); // keep the values already on screen
      } else {
        try {
          const snap = await getJSON('snapshot.json', 8000);
          S.m = build(snap);
          S.source = 'snapshot';
          S.at = new Date(`${snap.summary.as_of}Z`);
        } catch (err2) {
          console.error('The saved copy could not be read either:', err2);
        }
      }
    }
    S.status = S.m ? 'ready' : 'error';
    S.busy = false;
    render();
  }

  function build(d) {
    const today = day(d.summary.as_of);
    const instruments = d.instruments.map((i) => ({
      code: i.code, no: Number(i.code.split('-').pop()), section: i.section, brand: i.brand, condition: i.condition,
      price: i.price_rm, state: i.state, holder: i.holder, holderClass: i.holder_class, loanId: i.loan_id,
      borrow: day(i.borrow_date), due: day(i.due_date),
    }));
    instruments.forEach((i) => { i.daysOver = i.state === 'Overdue' ? daysBetween(i.due, today) : 0; });
    const active = instruments.filter((i) => i.state !== 'Written off');
    const loans = d.loans.map((l) => ({
      id: l.loan_id, member: l.member_name, cls: l.class_name, code: l.instrument_code, section: l.section_name,
      brand: l.brand, status: l.status, state: l.item_state, request: day(l.request_date), borrow: day(l.borrow_date),
      due: day(l.due_date), ret: day(l.return_date), daysOver: l.days_overdue,
    }));
    const byCode = Object.fromEntries(instruments.map((i) => [i.code, i]));
    const holds = {};
    active.forEach((i) => { if (i.holder) (holds[i.holder] ||= []).push(i); });
    const pending = loans.filter((l) => l.state === 'Pending');
    const requests = {};
    pending.forEach((l) => (requests[l.code] ||= []).push(l));
    const of = (s) => active.filter((i) => i.state === s);
    const overdue = of('Overdue').sort((a, b) => b.daysOver - a.daysOver);
    const damaged = of('Damaged');
    const c = {
      free: of('Available').length, out: of('On loan').length, overdue: overdue.length, damaged: damaged.length,
      active: active.length, writtenOff: instruments.length - active.length,
      value: active.reduce((t, i) => t + i.price, 0),
    };
    const sections = d.stock.map((s) => {
      const cells = active.filter((i) => i.section === s.section).sort((a, b) => a.no - b.no);
      return { name: s.section, cells, total: cells.length, free: cells.filter((i) => i.state === 'Available').length };
    });

    // the same facts, counted three ways (rows, the stock view, the summary), must agree
    const sum = (a, k) => a.reduce((t, x) => t + x[k], 0);
    console.assert(c.free === d.summary.available && c.free === sum(d.stock, 'available'), 'free count', c.free, d.summary.available);
    console.assert(c.out + c.overdue === d.summary.on_loan && c.out + c.overdue === sum(d.stock, 'on_loan'), 'on-loan count');
    console.assert(c.overdue === d.summary.overdue, 'overdue count', c.overdue, d.summary.overdue);
    console.assert(c.active === d.summary.instruments && c.active === sum(d.stock, 'total'), 'instrument count');
    console.assert(c.free + c.out + c.overdue + c.damaged === c.active, 'states add up to the instruments');
    console.assert(pending.length === d.summary.pending_requests, 'pending requests', pending.length, d.summary.pending_requests);
    console.assert(c.value === d.summary.asset_value_rm, 'value of the instruments', c.value, d.summary.asset_value_rm);
    console.assert(sum(sections, 'total') === c.active, 'every instrument sits in one section');
    sections.forEach((s, k) => console.assert(s.total === d.stock[k].total && s.free === d.stock[k].available, 'section', s.name));
    overdue.forEach((i) => {
      const l = loans.find((x) => x.code === i.code && x.state === 'Overdue');
      console.assert(l && l.daysOver === i.daysOver, 'days overdue agree', i.code);
    });

    return { today, summary: d.summary, instruments, active, loans, byCode, holds, pending, requests, overdue, damaged, c, sections };
  }

  /* ---------------------------------------------------------------- shared pieces */

  function titleRow(h1, sub) {
    document.title = `${h1} · STSO Instruments`;
    return `<div class="title-row">
      <div><h1>${h1}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>
      <div class="actions">${stamp()}
        <button class="btn" type="button" data-action="refresh"${S.busy ? ' aria-busy="true"' : ''}>${ICON.refresh}Refresh</button>
        <a class="btn" href="${TEACHER_APP}" target="_blank" rel="noopener">Teachers' app${ICON.out}</a>
      </div>
    </div>${notice()}`;
  }

  function stamp() {
    if (!S.m) return `<span class="stamp">${S.status === 'error' ? 'Not loaded' : 'Reading the database…'}</span>`;
    if (S.source === 'live') {
      return `<span class="stamp"><span class="live" aria-hidden="true"></span>Live from the STSO database · ${timeFmt.format(S.at)}`
        + `${S.refreshFailed ? `<br>Refresh at ${timeFmt.format(S.refreshFailed)} failed; showing ${timeFmt.format(S.at)}` : ''}</span>`;
    }
    return `<span class="stamp">Saved copy · ${stampFmt.format(S.at)}</span>`;
  }

  function notice() {
    if (!S.m || S.source !== 'snapshot') return '';
    return `<p class="notice" role="status">The database did not answer, so this is the saved copy from ${stampFmt.format(S.at)}. `
      + `<button type="button" data-action="refresh">Try the database again</button></p>`;
  }

  function errorBox(what) {
    return `<div class="error-box"><span>Couldn't load ${what} from the database or from the saved copy.</span>`
      + `<button class="btn" type="button" data-action="refresh">Retry</button></div>`;
  }

  const sk = (w, h = 14) => `<span class="sk" style="width:${w};height:${h}px"></span>`;

  function searchBox(id, value, label, placeholder) {
    return `<label class="search"><span class="visually-hidden">${label}</span>${ICON.search}`
      + `<input id="${id}" type="search" placeholder="${placeholder}" value="${esc(value)}" autocomplete="off" spellcheck="false"></label>`;
  }

  function haystack(m, i) {
    return [i.code, i.section, i.brand, i.condition, i.state === 'Available' ? 'free' : i.state, i.holder, i.holderClass,
      ...(m.requests[i.code] || []).map((l) => l.member)].filter(Boolean).join(' ').toLowerCase();
  }

  function instState(i) {
    switch (i.state) {
      case 'Available': return '<span class="pill acc">Free</span>';
      case 'On loan': return '<span class="pill">On loan</span>';
      case 'Overdue': return `<span class="pill neg">${plural(i.daysOver, 'day')} overdue</span>`;
      case 'Damaged': return '<span class="pill warn">Damaged</span>';
      default: return '<span class="quiet">Written off</span>';
    }
  }

  function loanState(l) {
    switch (l.state) {
      case 'Pending': return '<span class="pill acc">Waiting</span>';
      case 'Out': return '<span class="pill">Out</span>';
      case 'Overdue': return `<span class="pill neg">${plural(l.daysOver, 'day')} overdue</span>`;
      default: return `<span class="quiet">${esc(l.state)}</span>`;
    }
  }

  function loanTable(rows, full) {
    const head = `<thead><tr>${full ? '<th class="n">Loan</th>' : ''}<th>Member</th><th>Instrument</th><th class="n">Asked</th>`
      + `${full ? '<th class="n">Handed over</th>' : ''}<th class="n">Due back</th>${full ? '<th class="n">Returned</th>' : ''}<th>State</th></tr></thead>`;
    const body = rows.length ? rows.map((l) => {
      const line = [l.code, l.cls, `asked ${fmtDate(l.request)}`, `due ${fmtDate(l.due)}`, l.ret ? `returned ${fmtDate(l.ret)}` : '', full ? `loan ${l.id}` : '']
        .filter(Boolean).join(' · ');
      return `<tr>${full ? `<td class="n quiet">${l.id}</td>` : ''}`
        + `<td class="id">${esc(l.member)}<span class="s">${esc(l.cls)}</span></td><td>${esc(l.code)}</td>`
        + `<td class="n">${date(l.request)}</td>${full ? `<td class="n">${date(l.borrow)}</td>` : ''}<td class="n">${date(l.due)}</td>`
        + `${full ? `<td class="n">${date(l.ret)}</td>` : ''}<td class="key">${loanState(l)}</td><td class="m-line">${esc(line)}</td></tr>`;
    }).join('') : '<tr class="table-empty"><td colspan="8">No loan lines match.</td></tr>';
    return `<div class="table-wrap"><table class="list">${head}<tbody>${body}</tbody></table></div>`;
  }

  /* ---------------------------------------------------------------- overview */

  const KIND = { Available: 'free', 'On loan': 'out', Overdue: 'overdue', Damaged: 'damaged' };

  function overview() {
    const m = S.m;
    if (!m) {
      const sub = S.status === 'error' ? 'The instrument list could not be loaded.' : 'Reading the instrument list…';
      return titleRow('Instrument store', sub) + (S.status === 'error' ? `<section class="panel">${errorBox('the instrument list')}</section>` : overviewSkeleton());
    }
    const parts = [];
    if (m.overdue.length) {
      const w = m.overdue[0];
      parts.push(`<b>${esc(w.code)}</b> is ${plural(w.daysOver, 'day')} overdue${m.overdue.length > 1 ? ` (${m.overdue.length - 1} more overdue)` : ''}`);
    }
    if (m.pending.length) parts.push(`${plural(m.pending.length, 'request is', 'requests are')} waiting for a teacher`);
    const sub = parts.length ? `${parts.join(', and ')}.` : 'Nothing is overdue and no requests are waiting.';
    return titleRow('Instrument store', sub)
      + `<div class="overview"><div class="col">${shelf(m)}${outCard(m)}</div><div class="col">${attention(m)}${rules(m)}</div></div>`;
  }

  function overviewSkeleton() {
    const cells = (n) => Array.from({ length: n }, () => '<span class="sk" style="height:32px"></span>').join('');
    const rows = Array.from({ length: 8 }, (_, k) => `<div class="shelf-row"><div>${sk('72px')}</div><div class="cells">${cells([4, 3, 2, 3, 3, 3, 4, 6][k])}</div><div class="cnt">${sk('28px')}</div></div>`).join('');
    const trows = (n) => Array.from({ length: n }, () => `<div class="trow"><div style="display:grid;gap:6px">${sk('150px')}${sk('110px', 12)}</div>${sk('64px')}</div>`).join('');
    return `<div class="overview"><div class="col">
        <section class="panel shelf o-shelf"><h2>Instrument shelf</h2><p class="lead">${sk('120px', 36)}</p>
          <div class="shelf-cols" style="margin-top:42px"><span>Section</span><span>Instruments by number</span><span>Free</span></div>
          <div class="shelf-rows" style="--cols:6">${rows}</div></section>
        <section class="panel o-register"><header><h2>Out on loan</h2></header>${trows(5)}</section>
      </div><div class="col">
        <section class="panel o-attention"><header><h2>Needs a teacher</h2></header>${trows(5)}</section>
        <section class="panel o-rules"><header><h2>How borrowing works</h2></header>${trows(3)}</section>
      </div></div>`;
  }

  function shelf(m) {
    const cols = Math.max(...m.sections.map((s) => s.cells.length));
    const writtenOff = m.instruments.filter((i) => i.state === 'Written off').map((i) => i.code);
    return `<section class="panel shelf o-shelf" aria-labelledby="shelf-h">
      <div class="shelf-head">
        <div>
          <h2 id="shelf-h">Instrument shelf</h2>
          <p class="lead"><span class="lead-fig">${m.c.free}</span><span class="lead-of">of ${m.c.active} free to borrow now</span></p>
        </div>
        <div class="finder">
          ${searchBox('shelf-q', S.shelf.q, 'Find an instrument', 'Instrument, brand or name')}
          <div class="segmented" role="group" aria-label="Show">
            <button type="button" data-free="0" aria-pressed="${!S.shelf.freeOnly}">All</button>
            <button type="button" data-free="1" aria-pressed="${S.shelf.freeOnly}">Free only</button>
          </div>
        </div>
      </div>
      <ul class="legend" aria-label="Key">
        <li><span class="sw free"></span>Free</li>
        <li><span class="sw out"></span>On loan <b class="num">${m.c.out}</b></li>
        <li><span class="sw overdue"></span>Overdue <b class="num">${m.c.overdue}</b></li>
        <li><span class="sw damaged"></span>Damaged <b class="num">${m.c.damaged}</b></li>
        <li><span class="sw req"></span>Request waiting</li>
        <li class="match" id="shelf-match" aria-live="polite"></li>
        ${writtenOff.length ? `<li class="wo" title="${esc(listJoin(writtenOff))}">${writtenOff.length} written off, not shown</li>` : ''}
      </ul>
      <div class="shelf-cols" aria-hidden="true"><span>Section</span><span>Instruments by number</span><span>Free</span></div>
      <div class="shelf-rows" style="--cols:${cols}">
        ${m.sections.map((s) => `<div class="shelf-row" data-section="${esc(s.name)}">
          <div class="sec">${esc(s.name)}</div>
          <div class="cells">${s.cells.map((i) => cell(m, i)).join('')}</div>
          <div class="cnt"><b>${s.free}</b><span class="u"> /${s.total}</span></div>
        </div>`).join('')}
      </div>
      <div class="detail" id="shelf-detail" aria-live="polite"></div>
    </section>`;
  }

  function cellLabel(m, i) {
    let t = `${i.code}, ${i.brand}: `;
    if (i.state === 'Available') t += 'free';
    else if (i.state === 'Damaged') t += 'damaged';
    else t += `with ${i.holder}, due back ${fmtDate(i.due)}${i.state === 'Overdue' ? `, ${plural(i.daysOver, 'day')} overdue` : ''}`;
    const req = m.requests[i.code];
    if (req) t += `. ${plural(req.length, 'request')} waiting`;
    return t;
  }

  function cell(m, i) {
    const k = KIND[i.state];
    const right = k === 'out' ? initials(i.holder) : k === 'overdue' ? `${i.daysOver} d` : '';
    return `<button type="button" class="cell ${k}" data-code="${esc(i.code)}" aria-pressed="${S.shelf.selected === i.code}" aria-label="${esc(cellLabel(m, i))}">`
      + `<span class="n">${i.no}</span>${right ? `<span class="r" aria-hidden="true">${esc(right)}</span>` : ''}`
      + `${m.requests[i.code] ? '<i class="req" aria-hidden="true"></i>' : ''}</button>`;
  }

  function detail(m, code) {
    const i = m.byCode[code];
    if (!i) return '';
    let line;
    if (i.state === 'Available') line = 'On the shelf and free to borrow.';
    else if (i.state === 'Damaged') line = 'Damaged. It is not lent until a repair brings it back to Good or Fair.';
    else {
      line = `With <b>${esc(i.holder)}</b>, ${esc(i.holderClass)}. Borrowed ${fmtDate(i.borrow)}, due back ${fmtDate(i.due)}`;
      line += i.state === 'Overdue' ? `: <b>${plural(i.daysOver, 'day')} overdue</b>.` : '.';
    }
    const reqs = m.requests[i.code] || [];
    if (reqs.length) {
      line += ` ${reqs.length === 1 ? 'A request is' : `${reqs.length} requests are`} waiting: `
        + `${reqs.map((l) => `<b>${esc(l.member)}</b>, ${esc(l.cls)}, asked ${fmtDate(l.request)}`).join('; ')}.`;
    }
    return `<div class="d1"><span><span class="who">${esc(i.code)}</span> <span class="what">· ${esc(i.brand)} · ${esc(i.condition)} condition</span></span>`
      + `<span class="num">${money(i.price)}</span></div><p class="d2">${line}</p>`;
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
    let found = 0; let free = 0; let only = null;
    $$('.shelf-row').forEach((row) => {
      let any = false;
      $$('.cell', row).forEach((c) => {
        const i = m.byCode[c.dataset.code];
        const hit = (!q || haystack(m, i).includes(q)) && (!S.shelf.freeOnly || i.state === 'Available');
        c.classList.toggle('dim', !hit);
        if (hit) { any = true; found += 1; only = i.code; if (i.state === 'Available') free += 1; }
      });
      row.classList.toggle('dim', !any);
    });
    const match = $('#shelf-match');
    if (match) {
      match.textContent = !q && !S.shelf.freeOnly ? ''
        : found ? `${plural(found, 'instrument')} shown, ${free} free` : `Nothing matches “${S.shelf.q.trim()}”`;
    }
    if (q && found === 1) select(only);
  }

  // who holds the rest: every instrument out now, the one due soonest (or most overdue) first
  function outCard(m) {
    const out = m.active.filter((i) => i.holder).sort((a, b) => a.due.localeCompare(b.due) || a.code.localeCompare(b.code));
    const left = (i) => (i.state === 'Overdue' ? `<span class="late">${plural(i.daysOver, 'day')} late</span>`
      : `<span class="quiet">${plural(daysBetween(m.today, i.due), 'day')}</span>`);
    const body = out.length ? out.map((i) => `<tr><td class="id">${esc(i.code)}</td><td>${esc(i.holder)}</td><td class="quiet">${esc(i.holderClass)}</td>`
      + `<td class="n">${date(i.due)}</td><td class="n key">${left(i)}</td>`
      + `<td class="m-line">${esc(`${i.holder}, ${i.holderClass} · due ${fmtDate(i.due)}`)}</td></tr>`).join('')
      : '<tr class="table-empty"><td colspan="5">Every instrument is on the shelf.</td></tr>';
    return `<section class="panel o-register"><header><div><h2>Out on loan</h2>`
      + `<p class="meta">${plural(out.length, 'instrument')}, the one due back soonest first</p></div>`
      + `<a class="card-link" href="#/loans">Loan register</a></header>`
      + `<div class="table-wrap"><table class="list"><thead><tr><th>Instrument</th><th>Held by</th><th>Class</th><th class="n">Due back</th><th class="n">Time left</th></tr></thead>`
      + `<tbody>${body}</tbody></table></div></section>`;
  }

  function requestNote(m, l) {
    const i = m.byCode[l.code];
    const held = (m.holds[l.member] || []).filter((h) => h.code !== l.code);
    const asked = m.pending.filter((p) => p.id === l.id).length;
    if (i && (i.state === 'On loan' || i.state === 'Overdue') && i.holder !== l.member) {
      return { warn: true, text: `${l.code} is out with ${i.holder} until ${fmtDate(i.due)}` };
    }
    if (i && i.state === 'Damaged') return { warn: true, text: `${l.code} is damaged and cannot be lent` };
    if (held.length + asked > LIMIT) return { warn: true, text: `Already holds ${listJoin(held.map((h) => h.code))}; the limit is ${LIMIT}` };
    return { warn: false, text: `${l.code} is on the shelf` };
  }

  function attention(m) {
    const group = (label, n, rows, none) => `<p class="group">${label} <span class="num">${n}</span></p>`
      + (n ? `<ul>${rows.join('')}</ul>` : `<p class="empty-line">${none}</p>`);
    const over = m.overdue.map((i) => `<li class="trow"><div><div class="t1">${esc(i.holder)}</div>`
      + `<div class="t2">${esc(i.holderClass)} · ${esc(i.code)} · due ${fmtDate(i.due)}</div></div>`
      + `<span class="pill neg">${plural(i.daysOver, 'day')}</span></li>`);
    const pend = m.pending.map((l) => {
      const note = requestNote(m, l);
      return `<li class="trow"><div><div class="t1">${esc(l.member)}</div><div class="t2">${esc(l.cls)} · asked ${fmtDate(l.request)}</div>`
        + `<div class="t3${note.warn ? ' warn' : ''}">${esc(note.text)}</div></div><span class="code">${esc(l.code)}</span></li>`;
    });
    const dmg = m.damaged.map((i) => `<li class="trow"><div><div class="t1">${esc(i.code)}</div>`
      + `<div class="t2">${esc(i.brand)} · not lent until it is repaired</div></div><span class="num">${money(i.price)}</span></li>`);
    return `<section class="panel o-attention" aria-labelledby="att-h"><header><h2 id="att-h">Needs a teacher</h2></header>
      ${group('Overdue', over.length, over, 'Nothing is overdue.')}
      ${group('Waiting for approval', pend.length, pend, 'No requests are waiting.')}
      ${group('Damaged', dmg.length, dmg, 'Nothing is damaged.')}
      <div class="card-foot"><a class="card-link" href="${TEACHER_APP}" target="_blank" rel="noopener">Approve and record returns in the teachers' app</a></div>
    </section>`;
  }

  function rules(m) {
    return `<section class="panel o-rules"><header><h2>How borrowing works</h2></header><ul class="rules">
      <li>One request covers one or two instruments.<span class="s">Nobody holds more than two at a time.</span></li>
      <li>A teacher approves or rejects every request.<span class="s">Hand-over and return are both signed for.</span></li>
      <li>A loan runs for up to a year.<span class="s">It always ends on the last day of a month.</span></li>
      <li>Rent once, pay once.<span class="s">RM10 for up to 2 months, RM20 for 3 to 12 months.</span></li>
      <li>Only instruments in Good or Fair condition are lent.<span class="s">Damaged ones wait for a repair.</span></li>
    </ul>
    <p class="group store-label">The store today</p>
    <dl class="well">
      <div class="kv"><dt>Instruments</dt><dd class="num">${m.c.active}<span class="u"> + ${m.c.writtenOff} written off</span></dd></div>
      <div class="kv"><dt>Their value</dt><dd class="num">${money(m.c.value)}</dd></div>
      <div class="kv"><dt>Members</dt><dd class="num">${m.summary.members}</dd></div>
      <div class="kv"><dt>Rental fees collected</dt><dd class="num">${money(m.summary.fees_collected_rm)}</dd></div>
    </dl>
    </section>`;
  }

  /* ---------------------------------------------------------------- instruments */

  const ITABS = [['all', 'All'], ['Available', 'Free'], ['On loan', 'On loan'], ['Overdue', 'Overdue'], ['Damaged', 'Damaged'], ['Written off', 'Written off']];

  function listSkeleton(cols) {
    const row = `<tr>${Array.from({ length: cols }, (_, k) => `<td>${sk(k ? '64px' : '120px')}</td>`).join('')}</tr>`;
    return `<section class="panel"><table><tbody>${row.repeat(8)}</tbody></table></section>`;
  }

  function instrumentsView() {
    const m = S.m;
    if (!m) {
      return titleRow('Instruments', S.status === 'error' ? 'The instrument list could not be loaded.' : 'Reading the instrument list…')
        + (S.status === 'error' ? `<section class="panel">${errorBox('the instrument list')}</section>` : listSkeleton(7));
    }
    const sub = `Everything the orchestra owns: ${plural(m.instruments.length, 'instrument')} in ${m.sections.length} sections, ${m.c.writtenOff} of them written off.`;
    return titleRow('Instruments', sub)
      + '<div class="tabs" role="tablist" aria-label="State" id="inst-tabs"></div>'
      + `<div class="toolbar">${searchBox('inst-q', S.inst.q, 'Search the instruments', 'Code, brand, section or name')}<span class="count num" id="inst-count"></span></div>`
      + '<section class="panel"><div class="table-wrap"><table class="list"><thead><tr><th>Instrument</th><th>Section</th><th>Condition</th><th>State</th>'
      + '<th>Holder</th><th class="n">Due back</th><th class="n">Value</th></tr></thead><tbody id="inst-body"></tbody></table></div></section>';
  }

  function updateInstruments() {
    const m = S.m;
    const q = S.inst.q.trim().toLowerCase();
    const base = m.instruments.filter((i) => !q || haystack(m, i).includes(q));
    const rows = base.filter((i) => S.inst.tab === 'all' || i.state === S.inst.tab);
    $('#inst-tabs').innerHTML = ITABS.map(([k, label]) => {
      const n = k === 'all' ? base.length : base.filter((i) => i.state === k).length;
      return `<button type="button" role="tab" data-tab="${k}" aria-selected="${S.inst.tab === k}">${label}<span class="c num">${n}</span></button>`;
    }).join('');
    $('#inst-body').innerHTML = rows.length ? rows.map((i) => {
      const line = [i.section, i.brand, `${i.condition} condition`, i.holder ? `${i.holder}, ${i.holderClass}` : '', i.due ? `due ${fmtDate(i.due)}` : '', moneyText(i.price)]
        .filter(Boolean).join(' · ');
      return `<tr><td class="id">${esc(i.code)}<span class="s">${esc(i.brand)}</span></td><td>${esc(i.section)}</td><td>${esc(i.condition)}</td>`
        + `<td class="key">${instState(i)}</td><td>${i.holder ? `${esc(i.holder)}<span class="s">${esc(i.holderClass)}</span>` : DASH}</td>`
        + `<td class="n">${date(i.due)}</td><td class="n">${money(i.price)}</td><td class="m-line">${esc(line)}</td></tr>`;
    }).join('') : '<tr class="table-empty"><td colspan="7">No instruments match.</td></tr>';
    $('#inst-count').textContent = plural(rows.length, 'instrument');
  }

  /* ---------------------------------------------------------------- loan register */

  const LTABS = [['all', 'All'], ['Pending', 'Waiting'], ['Out', 'Out'], ['Overdue', 'Overdue'], ['Returned', 'Returned'], ['Rejected', 'Rejected']];

  function loansView() {
    const m = S.m;
    if (!m) {
      return titleRow('Loan register', S.status === 'error' ? 'The loan register could not be loaded.' : 'Reading the loan register…')
        + (S.status === 'error' ? `<section class="panel">${errorBox('the loan register')}</section>` : listSkeleton(6));
    }
    const loans = new Set(m.loans.map((l) => l.id)).size;
    const sub = `${plural(loans, 'loan')} covering ${plural(m.loans.length, 'instrument')}, newest request first. Contact details stay in the teachers' app.`;
    return titleRow('Loan register', sub)
      + '<div class="tabs" role="tablist" aria-label="State" id="loan-tabs"></div>'
      + `<div class="toolbar">${searchBox('loan-q', S.loans.q, 'Search the register', 'Name, class or instrument')}<span class="count num" id="loan-count"></span></div>`
      + '<section class="panel" id="loan-body"></section>';
  }

  function updateLoans() {
    const m = S.m;
    const q = S.loans.q.trim().toLowerCase();
    const hay = (l) => [l.member, l.cls, l.code, l.section, l.brand, l.state === 'Pending' ? 'waiting' : l.state, `loan ${l.id}`].join(' ').toLowerCase();
    const base = m.loans.filter((l) => !q || hay(l).includes(q));
    const rows = base.filter((l) => S.loans.tab === 'all' || l.state === S.loans.tab);
    $('#loan-tabs').innerHTML = LTABS.map(([k, label]) => {
      const n = k === 'all' ? base.length : base.filter((l) => l.state === k).length;
      return `<button type="button" role="tab" data-tab="${k}" aria-selected="${S.loans.tab === k}">${label}<span class="c num">${n}</span></button>`;
    }).join('');
    $('#loan-body').innerHTML = loanTable(rows, true);
    $('#loan-count').textContent = `${plural(rows.length, 'line')} on ${plural(new Set(rows.map((l) => l.id)).size, 'loan')}`;
  }

  /* ---------------------------------------------------------------- render and events */

  function route() {
    const h = location.hash.replace(/^#\/?/, '').split('?')[0];
    return h === 'instruments' || h === 'loans' ? h : 'overview';
  }

  function render() {
    const r = route();
    $$('.nav-item[data-route]').forEach((a) => {
      if (a.dataset.route === r) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const focused = document.activeElement && document.activeElement.id;
    const canvas = $('#canvas');
    canvas.innerHTML = r === 'instruments' ? instrumentsView() : r === 'loans' ? loansView() : overview();
    if (S.m) {
      if (r === 'overview') {
        const m = S.m;
        if (!S.shelf.selected || !m.byCode[S.shelf.selected] || m.byCode[S.shelf.selected].state === 'Written off') {
          S.shelf.selected = (m.overdue[0] || m.active.find((i) => i.state === 'On loan') || m.active[0] || {}).code || null;
        }
        if (S.shelf.selected) select(S.shelf.selected);
        applyShelf();
      }
      if (r === 'instruments') updateInstruments();
      if (r === 'loans') updateLoans();
    }
    if (focused && /-q$/.test(focused)) {
      const el = document.getElementById(focused);
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }
  }

  function toggleMenu(force) {
    const sb = $('#sidebar');
    const open = typeof force === 'boolean' ? force : !sb.classList.contains('open');
    sb.classList.toggle('open', open);
    $('.topbar [data-action="menu"]').setAttribute('aria-expanded', String(open));
    if (open) $('.close', sb).focus();
  }

  document.addEventListener('click', (e) => {
    const act = e.target.closest('[data-action]');
    if (act) {
      if (act.dataset.action === 'refresh') load();
      if (act.dataset.action === 'menu') toggleMenu();
      return;
    }
    const c = e.target.closest('.cell');
    if (c && S.m) { select(c.dataset.code); return; }
    const f = e.target.closest('[data-free]');
    if (f) {
      S.shelf.freeOnly = f.dataset.free === '1';
      $$('[data-free]').forEach((b) => b.setAttribute('aria-pressed', String(b === f)));
      applyShelf();
      return;
    }
    const t = e.target.closest('[data-tab]');
    if (t) {
      const loans = route() === 'loans';
      (loans ? S.loans : S.inst).tab = t.dataset.tab;
      if (loans) updateLoans(); else updateInstruments();
      const again = $(`[data-tab="${t.dataset.tab}"]`);
      if (again) again.focus();
      return;
    }
    if (e.target.closest('#sidebar a')) toggleMenu(false);
  });

  document.addEventListener('input', (e) => {
    if (!S.m) return;
    if (e.target.id === 'shelf-q') { S.shelf.q = e.target.value; applyShelf(); }
    if (e.target.id === 'inst-q') { S.inst.q = e.target.value; updateInstruments(); }
    if (e.target.id === 'loan-q') { S.loans.q = e.target.value; updateLoans(); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#sidebar').classList.contains('open')) toggleMenu(false);
  });

  window.addEventListener('hashchange', () => {
    toggleMenu(false);
    render();
    window.scrollTo(0, 0);
    $('#canvas').focus({ preventScroll: true });
  });

  /* a plain tooltip on the shelf: the instrument and where it is */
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
    const w = tip.offsetWidth; const h = tip.offsetHeight;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
    const top = r.top - h - 8 < 8 ? r.bottom + 8 : r.top - h - 8;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }
  const hideTip = () => { tip.hidden = true; };
  document.addEventListener('pointerover', (e) => {
    const c = e.target.closest('.cell');
    if (c && e.pointerType !== 'touch') showTip(c); else if (!c) hideTip();
  });
  document.addEventListener('focusin', (e) => { const c = e.target.closest('.cell'); if (c) showTip(c); else hideTip(); });
  window.addEventListener('scroll', hideTip, { passive: true });

  render();
  load();
})();
