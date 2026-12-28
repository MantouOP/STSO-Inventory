/* Turns the me/data answer (docs/LOGIN_API.md) into the shapes the pages
   use, and checks that every count agrees with the database's own summary
   (console.assert). Every member gets summary, stock and instruments with
   no names; a committee member also gets holders and the loan register.

   The database counts what is in the store as available. A student cannot ask
   for all of that: some sections stay at school (school_only). So "free" here
   means free to borrow, and "at school" is in the store but not to borrow. */

import { day, daysBetween } from './rules.js';

function reqKind(r) {
  if (r.status === 'Pending') return 'Waiting';
  if (r.status === 'Rejected') return 'Rejected';
  if (r.items.every((l) => l.state === 'Closed')) return 'Not collected';
  if (r.status === 'Closed' || r.items.every((l) => l.state === 'Returned')) return 'Returned';
  if (r.items.some((l) => l.state === 'Overdue')) return 'Overdue';
  if (r.items.some((l) => l.state === 'Out')) return 'Out';
  return 'Approved';
}

const byNumber = (a, b) => (typeof a.no === 'number' && typeof b.no === 'number' ? a.no - b.no : String(a.no).localeCompare(String(b.no), 'en', { numeric: true })); // V2 before V10

export function build(d) {
  const today = day(d.summary.as_of);
  const loansIn = d.loans || [];
  const full = loansIn.length > 0 || (d.instruments[0] && 'holder' in d.instruments[0]);
  const stays = new Set(d.school_only || []);
  const clubs = new Map((d.club_items || []).map((x) => [x.code, x.club])); // for the committee

  const instruments = d.instruments.map((i) => {
    const tail = i.code.split('-').pop();
    const club = full && i.borrow_date && !i.holder ? clubs.get(i.code) || 'Another club' : null;
    return {
      code: i.code, no: /^\d+$/.test(tail) ? Number(tail) : tail, section: i.section, brand: i.brand, condition: i.condition,
      price: i.price_rm ?? null, remark: i.remark || '', state: i.state, holder: i.holder || club, holderClass: club ? 'Other clubs' : i.holder_class || null,
      loanId: i.loan_id || null, borrow: day(i.borrow_date), due: day(i.due_date),
      club, stays: stays.has(i.section), free: i.state === 'Available' && !stays.has(i.section),
      asked: i.asked || 0, // how many other students wait for an answer about it
    };
  });
  instruments.forEach((i) => {
    i.daysOver = i.state === 'Overdue' ? daysBetween(i.due, today) : 0;
    i.daysLeft = i.due && (i.state === 'On loan' || i.state === 'Overdue') ? daysBetween(today, i.due) : null;
  });
  const active = instruments.filter((i) => i.state !== 'Written off');

  const loans = loansIn.map((l) => ({
    id: l.loan_id, member: l.member_name, cls: l.class_name, code: l.instrument_code, section: l.section_name,
    brand: l.brand, status: l.status, state: l.item_state, request: day(l.request_date),
    decided: day(l.decision_date), decidedBy: l.decided_by || '', borrow: day(l.borrow_date), bSign: l.borrow_sign || '',
    due: day(l.due_date), ret: day(l.return_date), rSign: l.return_sign || '', remark: l.remark || '', daysOver: l.days_overdue,
  }));
  const byCode = Object.fromEntries(instruments.map((i) => [i.code, i]));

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
  reqs.forEach((r) => { r.kind = reqKind(r); r.daysOver = Math.max(0, ...r.items.map((l) => l.daysOver || 0)); });
  const waiting = reqs.filter((r) => r.status === 'Pending');
  const toCollect = loans.filter((l) => l.state === 'Approved');
  const out = loans.filter((l) => l.state === 'Out' || l.state === 'Overdue');
  const withClubs = active.filter((i) => i.club);

  const of = (s) => active.filter((i) => i.state === s);
  const overdue = of('Overdue').sort((a, b) => b.daysOver - a.daysOver);
  const dueSoon = active.filter((i) => i.state === 'On loan' && i.daysLeft !== null && i.daysLeft >= 0 && i.daysLeft <= 60)
    .sort((a, b) => a.daysLeft - b.daysLeft);
  const damaged = of('Damaged');
  const c = {
    free: active.filter((i) => i.free).length, inStore: of('Available').length, out: of('On loan').length, overdue: overdue.length, damaged: damaged.length,
    active: active.length, writtenOff: instruments.length - active.length,
    value: active.reduce((t, i) => t + i.price, 0),
  };
  const sections = d.stock.map((s) => {
    const items = active.filter((i) => i.section === s.section).sort(byNumber);
    return {
      no: s.no, name: s.section, items, total: items.length, stays: stays.has(s.section),
      free: items.filter((i) => i.free).length, inStore: items.filter((i) => i.state === 'Available').length,
    };
  });

  const sum = (a, k) => a.reduce((t, x) => t + x[k], 0);
  console.assert(c.inStore === d.summary.available && c.inStore === sum(d.stock, 'available'), 'count in the store', c.inStore, d.summary.available);
  console.assert(c.out + c.overdue === d.summary.on_loan && c.out + c.overdue === sum(d.stock, 'on_loan'), 'on-loan count');
  console.assert(c.overdue === d.summary.overdue, 'overdue count', c.overdue, d.summary.overdue);
  console.assert(c.active === d.summary.instruments && c.active === sum(d.stock, 'total'), 'instrument count');
  console.assert(c.inStore + c.out + c.overdue + c.damaged === c.active, 'states add up to the instruments');
  console.assert(sum(sections, 'total') === c.active, 'every instrument sits in one section');
  sections.forEach((s, k) => console.assert(s.total === d.stock[k].total && s.inStore === d.stock[k].available, 'section', s.name));
  if (full) { // only the committee gets every price
    console.assert(c.value === d.summary.asset_value_rm, 'value of the instruments', c.value, d.summary.asset_value_rm);
    console.assert(waiting.length === d.summary.pending_requests, 'waiting requests', waiting.length, d.summary.pending_requests);
    console.assert(out.filter((l) => !l.ret).length === active.filter((i) => (i.state === 'On loan' || i.state === 'Overdue') && i.borrow && !i.club).length,
      'every handed-over instrument still out is in the register');
    console.assert(toCollect.length + out.length + withClubs.length === d.summary.on_loan, 'approved + out + with clubs = on loan');
    overdue.filter((i) => !i.club).forEach((i) => {
      const l = loans.find((x) => x.code === i.code && x.state === 'Overdue');
      console.assert(l && l.daysOver === i.daysOver, 'days overdue agree', i.code);
    });
  }

  return { full, today, summary: d.summary, instruments, active, loans, byCode, reqs, waiting, toCollect, out, withClubs, overdue, dueSoon, damaged, c, sections, stays: sections.filter((s) => s.stays) };
}

/** A member's own loan items (me/data "requests") grouped by request, open ones first. */
export function groupRequests(items) {
  const groups = [];
  const by = new Map();
  (items || []).forEach((it) => {
    if (!by.has(it.loan_id)) { by.set(it.loan_id, []); groups.push(by.get(it.loan_id)); }
    by.get(it.loan_id).push(it);
  });
  const isOpen = (g) => g.some((it) => !['Returned', 'Rejected', 'Closed'].includes(it.item_state));
  return { open: groups.filter(isOpen), past: groups.filter((g) => !isOpen(g)) };
}
