/* The pretend database behind the label scanner and the signatures on the teachers'
   test page (mock-apex.js asks it). It answers the sign_* jobs of docs/LOGIN_API.md
   and the store_* jobs of docs/SCANNER.md the way sql/15 and sql/16 do. The
   instruments are the ones of the student demo (web/js/demo-data.js), so any label
   printed from the demo can be scanned here. Made-up names only. */
import { INSTRUMENTS } from '../../web/js/demo-data.js';
import { PROMISE } from '../../web/js/promise.js';
import { pack } from '../../web/js/sign.js';

const TEACHER = 'Tan Mei Ling';
const myt = (withTime) => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
}).format(new Date());
const today = () => myt(false);
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** Something that looks like a signature, different for every seed. */
function scribble(seed) {
  const wave = (t, a, b) => Math.sin(t * a + seed) * b;
  const first = Array.from({ length: 60 }, (_, i) => { const t = i / 59; return [60 + t * 130 + wave(t, 11, 26), 130 - Math.sin(t * 8) * 74 * (1 - t * 0.3)]; });
  const rest = Array.from({ length: 130 }, (_, i) => { const t = i / 129; return [200 + t * 290 + wave(t, 40, 17), 140 + Math.cos(t * 40 + seed) * 34 * (1.1 - t * 0.7) - t * 12]; });
  const line = Array.from({ length: 20 }, (_, i) => { const t = i / 19; return [520 - t * 400, 192 + Math.sin(t * 3) * 10]; });
  return pack([first, rest, line]);
}

/* The loans of index.html: [loan, member, class, code, state, fee paid, start, due, how it was signed] */
const LOANS = [
  [41, 'Lim Jia Hui', '5 Bestari', 'Violin-7', 'Pending', 0, null, '2027-02-28', 'Drawn'],
  [42, 'Muhammad Haziq bin Rahman', '4 Dedikasi', 'Trumpet-2', 'Pending', 0, null, '2027-03-31', 'Typed'],
  [42, 'Muhammad Haziq bin Rahman', '4 Dedikasi', 'Trumpet-3', 'Pending', 0, null, '2027-03-31', 'Typed'],
  [39, 'Wong Jia Le', '2 Amanah', 'Flute-2', 'Approved', 0, null, '2027-01-31', 'Drawn'],
  [7, 'Muhammad Haziq bin Rahman', '4 Dedikasi', 'Trumpet-1', 'Approved', 0, '2026-09-05', '2026-11-30', null],
  [30, 'Lim Jia Hui', '5 Bestari', 'Viola-2', 'Approved', 1, '2026-11-02', '2027-01-31', null],
].map(([loan, name, cls, code, status, paid, borrow, due, how], i) => ({ loan, name, class_name: cls, code, status, paid, borrow, due, ret: null, how, seed: i * 1.7 }));
const PAST = [
  ['Violin-1', 'Goh Shu Fen', '5 Bestari', '2026-02-10', '2026-07-31'], ['Violin-1', 'Chong Mei Ling', '4 Cemerlang', '2025-08-04', '2025-11-28'],
  ['Violin-7', 'Koh Jun Wei', '5 Bestari', '2026-03-02', '2026-09-30'], ['Cello-1', 'Priya Nair', '5 Dinamik', '2026-01-12', '2026-10-30'],
  ['Flute-2', 'Vanessa Lim', '4 Cemerlang', '2026-02-16', '2026-08-28'], ['Violin-5', 'Ong Kai Jie', '4 Cemerlang', '2026-04-06', '2026-11-30'],
];

const items = INSTRUMENTS.map(([code, section, brand, condition, price, remark]) => ({ code, section, brand, serial_no: null, price_rm: price, condition, remark: remark || null }));
const damage = items.filter((i) => i.condition === 'Damaged').map((i, k) => ({
  code: i.code, what: i.remark || 'No note was written.', reported_on: addDays(today(), -20 - k * 9), reported_by: TEACHER,
  last_with: PAST.find((p) => p[0] === i.code)?.[1] || null, closed_on: null, outcome: null, cost_rm: null, repair_note: null,
}));
damage.push({ code: 'Violin-1', what: 'The E string snapped', reported_on: '2026-08-03', reported_by: TEACHER, last_with: 'Goh Shu Fen', closed_on: '2026-08-12', outcome: 'Repaired', cost_rm: 25, repair_note: 'New set of strings' },
  { code: 'Cello-2', what: 'Bridge cracked', reported_on: '2026-05-11', reported_by: 'Wong Kah Hoe', last_with: null, closed_on: '2026-06-02', outcome: 'Repaired', cost_rm: 180, repair_note: null });
const checks = [];

class Refused extends Error {}
const no = (text) => { throw new Refused(text); };
const find = (code) => items.find((i) => i.code.toUpperCase() === String(code || '').trim().toUpperCase()) || no(`${code || 'That'} is not in the instrument list.`);
const openLoan = (code) => LOANS.find((l) => l.code === code && l.status === 'Approved' && !l.ret);
const state = (i) => {
  const l = openLoan(i.code);
  if (l) return !l.borrow ? 'collect' : l.due < today() ? 'late' : 'out';
  if (i.condition === 'Written Off') return 'gone';
  if (i.condition === 'Damaged') return 'damaged';
  return LOANS.some((x) => x.code === i.code && x.status === 'Pending') ? 'waiting' : 'free';
};
const late = (due) => Math.max(0, Math.round((Date.parse(today()) - Date.parse(due)) / 864e5));

function itemOf(i) {
  const l = openLoan(i.code);
  const seen = damage.filter((d) => d.code === i.code).sort((a, b) => b.reported_on.localeCompare(a.reported_on));
  return { ...i, state: state(i),
    loan: l ? [{ loan_id: l.loan, name: l.name, class_name: l.class_name, borrow_date: l.borrow, due_date: l.due, days_late: late(l.due), fee_rm: 10, fee_paid: l.paid }] : [],
    asked: LOANS.filter((x) => x.code === i.code && x.status === 'Pending').map((x) => ({ loan_id: x.loan, name: x.name, class_name: x.class_name, request_date: '2026-12-12' })),
    history: [...LOANS.filter((x) => x.code === i.code && x.ret).map((x) => ({ name: x.name, class_name: x.class_name, borrow_date: x.borrow, return_date: x.ret })),
      ...PAST.filter((p) => p[0] === i.code).map(([, name, cls, a, b]) => ({ name, class_name: cls, borrow_date: a, return_date: b }))].slice(0, 5),
    damage: seen.slice(0, 5).map(({ code, ...d }) => d) };
}
/** Brings an open check up to date, as stso_store.catch_up does. */
function catchUp(c) {
  for (const x of c.items) {
    const now = openLoan(x.code)?.borrow ? 'Loan' : 'Store';
    if (now !== x.expected) { x.seen_at = now === 'Store' ? x.seen_at || myt(true) : null; x.expected = now; }
    x.condition = find(x.code).condition;
  }
  c.items = c.items.filter((x) => x.condition !== 'Written Off');
}
const checkOf = (c) => ({ ...c, items: c.items.map((x) => ({ ...x, holder: !c.finished_at && x.expected === 'Loan' ? openLoan(x.code)?.name || null : null })) });
function report(i, what) {
  if (damage.some((d) => d.code === i.code && !d.closed_on)) return;
  damage.push({ code: i.code, what, reported_on: today(), reported_by: TEACHER, last_with: PAST.find((p) => p[0] === i.code)?.[1] || null, closed_on: null, outcome: null, cost_rm: null, repair_note: null });
}

/** One job of TODO_ACTION. Gives the answer, or undefined when the job is not one of these. */
export function store(d) {
  const say = (message, extra) => ({ ok: true, message, ...extra });
  const loan = LOANS.find((l) => l.loan === Number(d.x02) && (!d.x03 || l.code === d.x03));
  try {
    switch (d.x01) {
      case 'sign_list':
        return { ok: true, items: [...new Map(LOANS.filter((l) => l.how && !l.ret).map((l) => [l.loan, l])).values()].map((l) => ({ loan_id: l.loan, signed_name: l.name, how: l.how, signed_at: '2026-12-12 16:20', signature: l.how === 'Drawn' ? scribble(l.seed) : null })) };
      case 'sign_view': {
        const own = LOANS.filter((l) => l.loan === Number(d.x02));
        const [l] = own;
        if (!l?.how) return { ok: false, message: 'This request was not signed on the website.' };
        return { ok: true, loan_id: l.loan, signed_name: l.name, signed_at: '2026-12-12T16:20:05+08:00', how: l.how, signature: l.how === 'Drawn' ? scribble(l.seed) : null, erased_on: null, due_date: l.due, fee_rm: 10,
          terms: { version: PROMISE.version, en: PROMISE.en.join('\n'), ms: PROMISE.ms.join('\n') }, items: own.map((x) => ({ instrument_code: x.code, price_rm: find(x.code).price_rm })), class_name: l.class_name, changed: false };
      }
      case 'handover':
        if (!loan || loan.borrow) no(`${d.x03} on request ${d.x02} is not waiting to be handed over. The list has been refreshed.`);
        loan.borrow = today();
        return say(`${d.x03} handed over.`);
      case 'paid':
        LOANS.filter((l) => l.loan === Number(d.x02)).forEach((l) => { l.paid = 1; });
        return say(`Fee for request ${d.x02} recorded as paid.`);
      case 'return': {
        if (!loan?.borrow || loan.ret) no(`${d.x03} on request ${d.x02} is not out on loan. The list has been refreshed.`);
        loan.ret = today();
        const i = find(d.x03);
        if (d.x06 && d.x06 !== i.condition) { i.condition = d.x06; if (d.x04) i.remark = d.x04; }
        if (d.x06 === 'Damaged') report(i, d.x04 || 'No note was written.');
        return say(`${d.x03} returned. Everything on request ${d.x02} is back, so the loan is closed.`);
      }
      case 'store_codes': return { ok: true, items: items.map(({ code, section }) => ({ code, section })) };
      case 'store_find': return { ok: true, item: itemOf(find(d.x03)) };
      case 'store_damage': {
        const i = find(d.x03);
        if (['out', 'late'].includes(state(i))) no(`${i.code} is out on loan. Take it back first, and choose Damaged there.`);
        i.condition = 'Damaged';
        report(i, d.x04);
        return say(`Damage reported for ${i.code}. It cannot be lent until it is repaired.`, { item: itemOf(i) });
      }
      case 'store_fixed': {
        const i = find(d.x03);
        if (i.condition !== 'Damaged') no(`${i.code} is not marked as damaged.`);
        i.condition = d.x06;
        const open = damage.find((x) => x.code === i.code && !x.closed_on);
        if (open) Object.assign(open, { closed_on: today(), outcome: 'Repaired', cost_rm: d.x07 ? Number(d.x07) : null, repair_note: d.x04 || null });
        i.remark = null;
        return say(`${i.code} is repaired and can be lent again.`, { item: itemOf(i) });
      }
      case 'store_repairs': {
        const done = damage.filter((x) => x.outcome === 'Repaired');
        const years = [...new Set(done.map((x) => +x.closed_on.slice(0, 4)))].sort((a, b) => b - a);
        return { ok: true, open: damage.filter((x) => !x.closed_on).sort((a, b) => a.reported_on.localeCompare(b.reported_on)).map((x) => ({ ...x, section: find(x.code).section, brand: find(x.code).brand })),
          years: years.map((year) => { const own = done.filter((x) => +x.closed_on.slice(0, 4) === year); return { year, repairs: own.length, cost_rm: own.reduce((s, x) => s + (x.cost_rm || 0), 0) }; }) };
      }
      case 'store_check': {
        const open = checks.find((c) => !c.finished_at);
        if (open) catchUp(open);
        return { ok: true, ...(open ? { check: checkOf(open) } : {}), past: checks.filter((c) => c.finished_at).map((c) => {
          const own = c.items.filter((x) => x.expected === 'Store');
          return { check_id: c.check_id, finished_at: c.finished_at, finished_by: c.finished_by, in_store: own.length, missing: own.filter((x) => !x.seen_at).length };
        }).reverse() };
      }
      case 'store_check_start': {
        let open = checks.find((c) => !c.finished_at);
        if (!open) {
          open = { check_id: checks.length + 1, started_at: myt(true), started_by: TEACHER, finished_at: null, finished_by: null,
            items: items.filter((i) => i.condition !== 'Written Off').sort((a, b) => a.section.localeCompare(b.section) || a.code.length - b.code.length || (a.code < b.code ? -1 : 1)).map((i) => ({ code: i.code, section: i.section, brand: i.brand, condition: i.condition, expected: openLoan(i.code)?.borrow ? 'Loan' : 'Store', seen_at: null })) };
          checks.push(open);
        }
        return { ok: true, check: checkOf(open) };
      }
      case 'store_check_tick': {
        const c = checks.find((x) => x.check_id === Number(d.x02) && !x.finished_at) || no('This stock check is already finished.');
        for (const code of d.x03.split(',')) { const x = c.items.find((i) => i.code.toUpperCase() === code.trim().toUpperCase()); if (x) x.seen_at = d.x04 === '0' ? null : x.seen_at || myt(true); }
        return { ok: true, seen: c.items.filter((x) => x.seen_at).map((x) => ({ code: x.code })) };
      }
      case 'store_check_finish': {
        const c = checks.find((x) => x.check_id === Number(d.x02) && !x.finished_at) || no('This stock check is already finished.');
        catchUp(c);
        Object.assign(c, { finished_at: myt(true), finished_by: TEACHER });
        return say('Stock check saved.', { check: checkOf(c) });
      }
      case 'store_check_cancel': checks.splice(checks.findIndex((x) => x.check_id === Number(d.x02)), 1); return say('Stock check cancelled. Nothing was saved.');
      case 'store_check_view': return { ok: true, check: checkOf(checks.find((x) => x.check_id === Number(d.x02))) };
      default: return undefined;
    }
  } catch (error) {
    if (error instanceof Refused) return { ok: false, message: error.message };
    throw error;
  }
}

/** Takes what was done off the To do list on the page, as a refreshed region would. */
export function prune(todo) {
  const next = todo.cloneNode(true);
  for (const button of next.querySelectorAll('[data-todo="handover"], [data-todo="return"]')) {
    const l = LOANS.find((x) => x.loan === Number(button.dataset.loan) && x.code === button.dataset.code);
    if (button.dataset.todo === 'handover' ? l?.borrow : l?.ret) button.closest('.todo-rows > li').remove();
  }
  for (const rows of next.querySelectorAll('.todo-rows')) if (!rows.children.length) rows.closest('.todo-card').remove();
  for (const l of LOANS.filter((x) => x.borrow === today() && !x.ret)) { // handed over just now: it is out on loan
    const card = todo.querySelector('#todo-out .todo-card:not(.is-late)').cloneNode(true);
    card.innerHTML = card.innerHTML.replaceAll('data-loan="30"', `data-loan="${l.loan}"`).replaceAll('Viola-2', l.code).replaceAll('todo-c301', `todo-c${l.loan}`).replaceAll('todo-n301', `todo-n${l.loan}`);
    card.querySelector('.todo-name').textContent = l.name;
    card.querySelector('.todo-meta').textContent = `${l.class_name} · request ${l.loan} · due ${l.due}`;
    if (!l.paid) card.querySelector('.todo-fee').outerHTML = `<div class="todo-fee">Fee RM 10 not paid yet <button type="button" class="t-Button t-Button--small" data-todo="paid" data-loan="${l.loan}" data-what="the fee of RM 10 for request ${l.loan}">Paid</button></div>`;
    next.querySelector('#todo-out').append(card);
  }
  for (const button of next.querySelectorAll('[data-todo="paid"]')) {
    if (LOANS.find((x) => x.loan === Number(button.dataset.loan))?.paid) { const row = button.parentElement; row.className = 'todo-fee is-paid'; row.dataset.loan = button.dataset.loan; row.textContent = 'Fee paid'; }
  }
  for (const key of ['handover', 'out']) {
    const section = next.querySelector(`#todo-${key}`);
    const n = section.querySelectorAll('.todo-rows > li').length;
    const count = section.querySelector('.todo-n');
    count.textContent = n;
    count.classList.toggle('is-due', key === 'handover' && n > 0);
    const lateOnes = section.querySelectorAll('.todo-card.is-late').length;
    const lateTag = section.querySelector('.todo-n.is-late');
    if (lateTag) { if (lateOnes) lateTag.textContent = `${lateOnes} overdue`; else lateTag.remove(); }
    if (!n) section.insertAdjacentHTML('beforeend', `<p class="todo-empty">${key === 'handover' ? 'Nothing to hand over.' : 'Nothing is out on loan.'}</p>`);
  }
  return next;
}
