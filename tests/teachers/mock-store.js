/* The pretend database of the teachers' practice page (mock-apex.js asks it). It answers the
   jobs of TODO_ACTION the way sql/10, 12, 15 and 16 do, with the same rules and the same
   words, and it really changes: approve a request here and it moves on to Hand Over.
   The instruments are the ones of the student demo
   (web/js/demo-data.js), so any label printed from the demo can be scanned here.
   Made-up names only. Contracts: docs/LOGIN_API.md (sign_*) and docs/SCANNER.md (store_*). */
import { INSTRUMENTS } from '../../web/js/demo-data.js';
import { FEE, LIMIT, daysBetween, lastDay, monthsBetween, pad } from '../../web/js/rules.js';
import { TERMS } from '../../web/js/agreement.js';
import { isSigned, pack } from '../../web/js/sign.js';

/** The teachers, by their number. The first one is signed in. */
export const TEACHERS = { 1: 'Tan Mei Ling', 2: 'Wong Kah Hoe', 3: 'Nurul Aina binti Hassan' };
const [TEACHER] = Object.values(TEACHERS);
const myt = (withTime) => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
}).format(new Date());
export const today = () => myt(false);
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/* The loans describe 14 December 2026. They move along with today, so nothing here ever goes out of date. */
const shift = Math.max(0, daysBetween('2026-12-14', today()));
const moved = (iso) => iso && addDays(iso, shift);
const monthEnd = (iso) => { const [y, m] = iso.split('-').map(Number); return `${y}-${pad(m)}-${pad(lastDay(y, m))}`; };
/** A loan always runs until the end of a month. One that was late on that day stays late. */
const dueBy = (iso) => (iso < '2026-12-14' ? addDays(`${today().slice(0, 7)}-01`, -1) : monthEnd(moved(iso)));

/** Something that looks like a signature, different for every seed. */
function scribble(seed) {
  const wave = (t, a, b) => Math.sin(t * a + seed) * b;
  const first = Array.from({ length: 60 }, (_, i) => { const t = i / 59; return [60 + t * 130 + wave(t, 11, 26), 130 - Math.sin(t * 8) * 74 * (1 - t * 0.3)]; });
  const rest = Array.from({ length: 130 }, (_, i) => { const t = i / 129; return [200 + t * 290 + wave(t, 40, 17), 140 + Math.cos(t * 40 + seed) * 34 * (1.1 - t * 0.7) - t * 12]; });
  const line = Array.from({ length: 20 }, (_, i) => { const t = i / 19; return [520 - t * 400, 192 + Math.sin(t * 3) * 10]; });
  return pack([first, rest, line]);
}

/* Loans that are over: [student, class, section, code, handed over, brought back, relation and name of the parent]. The first is from before the website. */
const PAST = [
  ['Chong Mei Ling', '4 Cemerlang', 'Violin', 'Violin-1', '2025-08-04', '2025-11-28'],
  ['Priya Nair', '5 Dinamik', 'Cello', 'Cello-1', '2026-01-12', '2026-10-30', 'Mother', 'Lakshmi Nair'], ['Goh Shu Fen', '5 Bestari', 'Violin', 'Violin-1', '2026-02-10', '2026-07-31', 'Father', 'Goh Eng Hock'],
  ['Vanessa Lim', '4 Cemerlang', 'Flute', 'Flute-2', '2026-02-16', '2026-08-28', 'Father', 'Lim Boon Huat'], ['Koh Jun Wei', '5 Bestari', 'Violin', 'Violin-7', '2026-03-02', '2026-09-30', 'Mother', 'Tan Bee Choo'],
  ['Ong Kai Jie', '4 Cemerlang', 'Violin', 'Violin-5', '2026-04-06', '2026-11-30', 'Guardian', 'Ong Siew Mei'],
];
/** The loan before this one, or none. */
const before = (code) => PAST.find((p) => p[3] === code)?.[0] || null;

/* One line for every instrument: [request, student, class, section, code, state, sent, decided, handed over, until, fee paid on, how it was signed, note,
   the parent or guardian who signed on the website: [how, relation, name], or 'adult' for a student who is 18].
   The teachers signed for every request but the one of September, which is from before they could. */
export const LOANS = [
  [41, 'Lim Jia Hui', '5 Bestari', 'Violin', 'Violin-7', 'Pending', '2026-12-12', null, null, '2027-02-28', null, 'Drawn', 'For the year-end concert', ['Drawn', 'Mother', 'Chan Siew Ling']],
  [42, 'Muhammad Haziq bin Rahman', '4 Dedikasi', 'Trumpet', 'Trumpet-2', 'Pending', '2026-12-13', null, null, '2027-03-31', null, 'Typed', null],
  [42, 'Muhammad Haziq bin Rahman', '4 Dedikasi', 'Trumpet', 'Trumpet-3', 'Pending', '2026-12-13', null, null, '2027-03-31', null, 'Typed', null],
  [43, 'Alicia Tan', '5 Dinamik', 'Cello', 'Cello-4', 'Pending', '2026-12-13', null, null, '2027-06-30', null, 'Drawn', null, 'adult'],
  [38, 'Ong Kai Jie', '4 Cemerlang', 'Viola', 'Viola-1', 'Approved', '2026-12-07', '2026-12-09', null, '2027-05-31', null, null, null],
  [39, 'Wong Jia Le', '2 Amanah', 'Flute', 'Flute-2', 'Approved', '2026-12-08', '2026-12-10', null, '2027-01-31', null, 'Drawn', null],
  [7, 'Muhammad Haziq bin Rahman', '4 Dedikasi', 'Trumpet', 'Trumpet-1', 'Approved', '2026-09-01', '2026-09-04', '2026-09-05', '2026-11-30', null, null, null],
  [30, 'Lim Jia Hui', '5 Bestari', 'Violin', 'Viola-2', 'Approved', '2026-10-28', '2026-10-31', '2026-11-02', '2027-01-31', '2026-11-03', null, null],
  [36, 'Vanessa Lim', '4 Cemerlang', 'Flute', 'Flute-1', 'Approved', '2026-11-12', '2026-11-14', '2026-11-16', '2027-03-31', null, 'Drawn', null, ['Typed', 'Father', 'Lim Boon Huat']],
].map(([loan, name, cls, section, code, status, request, decided, borrow, due, paid, how, remark, parent], i) => ({ loan, name, class_name: cls, section, code, status,
  request: moved(request), decided: moved(decided), by: decided ? TEACHER : null, borrow: moved(borrow), due: dueBy(due), paid: moved(paid), how, remark, ret: null, returned_to: null, seed: i * 1.7,
  adult: parent === 'adult', parent: Array.isArray(parent) ? { how: parent[0], relation: parent[1], name: parent[2] } : null,
  signed: decided > '2026-09-30' ? { how: 'Drawn', ink: scribble(9.3), at: `${moved(decided)}T10:05:12+08:00` } : null }));
PAST.forEach(([name, cls, section, code, borrow, ret, relation, parent], i) => LOANS.push({ loan: i + 1, name, class_name: cls, section, code, status: 'Closed',
  request: addDays(borrow, -4), decided: addDays(borrow, -2), by: TEACHER, borrow, due: monthEnd(ret), paid: borrow, how: relation ? 'Drawn' : null, remark: null, ret, returned_to: TEACHER, seed: 20 + i * 2.3,
  adult: false, parent: relation ? { how: 'Drawn', relation, name: parent } : null, signed: relation ? { how: 'Drawn', ink: scribble(9.3), at: `${addDays(borrow, -2)}T10:05:12+08:00` } : null }));

/* The DuitNow receipts that students sent in */
const PROOFS = [
  { proof_id: 3, loan_id: 36, revision: 1, status: 'Submitted', sent_at: `${moved('2026-11-17')} 20:41`, verified_at: null, by: null },
  { proof_id: 2, loan_id: 30, revision: 1, status: 'Verified', sent_at: `${moved('2026-11-02')} 19:26`, verified_at: `${moved('2026-11-03')} 09:12`, by: TEACHER },
  { proof_id: 1, loan_id: 5, revision: 1, status: 'Verified', sent_at: '2026-03-01 18:03', verified_at: '2026-03-02 08:47', by: TEACHER },
];

export const items = INSTRUMENTS.map(([code, section, brand, condition, price, remark]) => ({ code, section, brand, serial_no: null, price_rm: price, condition, remark: remark || null }));
const damage = items.filter((i) => i.condition === 'Damaged').map((i, k) => ({
  code: i.code, what: i.remark || 'No note was written.', reported_on: addDays(today(), -20 - k * 9), reported_by: TEACHER,
  last_with: before(i.code), closed_on: null, outcome: null, cost_rm: null, repair_note: null,
}));
damage.push({ code: 'Violin-1', what: 'The E string snapped', reported_on: '2026-08-03', reported_by: TEACHER, last_with: 'Goh Shu Fen', closed_on: '2026-08-12', outcome: 'Repaired', cost_rm: 25, repair_note: 'New set of strings' },
  { code: 'Cello-2', what: 'Bridge cracked', reported_on: '2026-05-11', reported_by: 'Wong Kah Hoe', last_with: null, closed_on: '2026-06-02', outcome: 'Repaired', cost_rm: 180, repair_note: null });
const checks = [];

/** Everything that can change, and putting it back: mock-apex.js keeps it when the page is left. */
const ALL = { LOANS, PROOFS, items, damage, checks };
export const keep = () => ALL;
export const bringBack = (old) => { for (const [name, list] of Object.entries(ALL)) list.splice(0, list.length, ...old[name]); };

class Refused extends Error {}
const no = (text) => { throw new Refused(text); };
const find = (code) => items.find((i) => i.code.toUpperCase() === String(code || '').trim().toUpperCase()) || no(`${code || 'That'} is not in the instrument list.`);
/** The approved loan an instrument is on, until it is back (v_open_items). */
export const openLoan = (code) => LOANS.find((l) => l.code === code && l.status === 'Approved' && !l.ret);
/** How many instruments a student holds, or has been promised. */
export const held = (name) => LOANS.filter((l) => l.name === name && l.status === 'Approved' && !l.ret).length;
export const feeOf = (l) => FEE(Math.floor(monthsBetween(l.due, l.decided || l.request)));
export const state = (i) => {
  const l = openLoan(i.code);
  if (l) return !l.borrow ? 'collect' : l.due < today() ? 'late' : 'out';
  if (i.condition === 'Written Off') return 'gone';
  if (i.condition === 'Damaged') return 'damaged';
  return LOANS.some((x) => x.code === i.code && x.status === 'Pending') ? 'waiting' : 'free';
};
export const late = (due) => Math.max(0, daysBetween(due, today()));

function itemOf(i) {
  const l = openLoan(i.code);
  const seen = damage.filter((d) => d.code === i.code).sort((a, b) => b.reported_on.localeCompare(a.reported_on));
  return { ...i, state: state(i),
    loan: l ? [{ loan_id: l.loan, name: l.name, class_name: l.class_name, borrow_date: l.borrow, due_date: l.due, days_late: late(l.due), fee_rm: feeOf(l), fee_paid: l.paid ? 1 : 0 }] : [],
    asked: LOANS.filter((x) => x.code === i.code && x.status === 'Pending').map((x) => ({ loan_id: x.loan, name: x.name, class_name: x.class_name, request_date: x.request })),
    history: LOANS.filter((x) => x.code === i.code && x.ret).sort((a, b) => b.borrow.localeCompare(a.borrow)).slice(0, 5)
      .map((x) => ({ name: x.name, class_name: x.class_name, borrow_date: x.borrow, return_date: x.ret })),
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
function report(i, what, teacher) {
  if (damage.some((d) => d.code === i.code && !d.closed_on)) return;
  damage.push({ code: i.code, what, reported_on: today(), reported_by: teacher, last_with: before(i.code), closed_on: null, outcome: null, cost_rm: null, repair_note: null });
}

/** The slip of a request, signed or not: write_slip in sql/15. */
function slipOf(id) {
  const own = LOANS.filter((l) => l.loan === id);
  const [l] = own;
  if (!l) no('That request no longer exists. Refresh the list.');
  const p = PROOFS.find((x) => x.loan_id === id && x.status !== 'Rejected');
  return { loan_id: l.loan, name: l.name, class_name: l.class_name, status: own.every((x) => x.ret) ? 'Closed' : l.status,
    request_date: l.request, decided_by: l.by, decision_date: l.decided, paid_date: l.paid,
    signed_name: l.how && l.name, signed_at: l.how && `${l.request}T16:20:05+08:00`, how: l.how, signature: l.how === 'Drawn' ? scribble(l.seed) : null,
    parent_name: l.parent && l.parent.name, parent_signed_at: l.parent && `${l.request}T16:24:40+08:00`, parent_how: l.parent && l.parent.how,
    parent_signature: l.parent?.how === 'Drawn' ? scribble(l.seed + 2.6) : null, parent_relation: l.parent && l.parent.relation, adult: l.adult,
    teacher_name: l.signed && l.by, teacher_signed_at: l.signed && l.signed.at, teacher_how: l.signed && l.signed.how, teacher_signature: l.signed && l.signed.ink,
    due_date: l.due, fee_rm: feeOf(l), terms: { version: TERMS.version, en: TERMS.en.join('\n'), ms: TERMS.ms.join('\n') },
    items: own.map((x) => { const i = find(x.code); return { instrument_code: x.code, price_rm: i.price_rm, section_name: i.section, brand: i.brand, serial_no: i.serial_no, condition: i.condition, borrow_date: x.borrow, return_date: x.ret, returned_to: x.returned_to }; }),
    ...(p ? { receipt: { status: p.status, amount_rm: feeOf(l), reference: proofOf(p).reference_note, sent_at: p.sent_at, checked_by: p.by, checked_at: p.verified_at, image: p.status === 'Verified' ? samplePicture(proofOf(p)) : null } } : {}) };
}

/** A picture of a receipt, plainly a sample and not a bank's. */
function samplePicture(p) {
  if (typeof document === 'undefined') return 'data:image/jpeg;base64,/9j/'; // tests/oracle/shapes.mjs only looks at what kind of thing it is
  const c = Object.assign(document.createElement('canvas'), { width: 420, height: 560 });
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 420, 560);
  g.fillStyle = '#1d4ed8'; g.fillRect(0, 0, 420, 96);
  g.fillStyle = '#fff'; g.font = '700 30px Arial'; g.fillText('Sample receipt', 28, 60);
  g.fillStyle = '#111'; g.font = '700 54px Arial'; g.fillText(`RM ${p.amount_rm}.00`, 28, 180);
  g.font = '22px Arial';
  [['To', 'SAM TET SYMPHONY'], ['Reference', p.reference_note], ['Made up for the demo', 'No money moved']].forEach(([a, b], k) => { g.fillStyle = '#555'; g.fillText(a, 28, 250 + k * 90); g.fillStyle = '#111'; g.fillText(b, 28, 282 + k * 90); });
  return c.toDataURL('image/jpeg', 0.7);
}
const proofOf = (p) => { const l = LOANS.find((x) => x.loan === p.loan_id); return { ...p, amount_rm: feeOf(l), reference_note: `STSO${p.loan_id}` }; };

/** One job of TODO_ACTION. Gives the answer, or undefined when the job is not one of these. */
export function store(d) {
  const say = (message, extra) => ({ ok: true, message, ...extra });
  const teacher = TEACHERS[d.x05] || TEACHER;
  const id = Number(d.x02);
  const own = LOANS.filter((l) => l.loan === id);
  const loan = own.find((l) => !d.x03 || l.code === d.x03);
  const plain = (name) => String(name || '').trim().replace(/\s+/g, ' ').toUpperCase();
  const undecided = () => { if (own[0]?.status !== 'Pending') no(`Request ${id} has already been decided. The list has been refreshed.`); };
  try {
    switch (d.x01) {
      case 'approve': case 'sign_approve': {
        const signs = d.x01 === 'sign_approve';
        if (signs && !d.x04 && !d.x07?.trim()) no('Sign in the box first.');
        if (signs && d.x04 && !isSigned(d.x04)) no('That does not look like a signature. Clear it and sign again.');
        if (signs && !d.x04 && plain(d.x07) !== plain(teacher)) no(`Type your full name exactly like this: ${teacher}`);
        undecided();
        if (own[0].due < today()) no('The return month of this request has already passed. Reject it and ask the member to send a new request.');
        for (const l of own) {
          if (!['Good', 'Fair'].includes(find(l.code).condition)) no(`BR8: ${l.code} is not in usable condition and cannot be lent.`);
          if (openLoan(l.code)) no(`BR8: ${l.code} is already on another open loan.`);
        }
        if (held(own[0].name) + own.length > LIMIT) no(`BR6: this member would hold ${held(own[0].name) + own.length} instruments. The limit is ${LIMIT}.`);
        const signed = signs ? { how: d.x04 ? 'Drawn' : 'Typed', ink: d.x04 || null, at: `${myt(true).replace(' ', 'T')}:00+08:00` } : null;
        own.forEach((l) => { Object.assign(l, { status: 'Approved', decided: today(), by: teacher, signed }); });
        return say(`Request ${id} approved${signs ? ' and signed' : ''}. Its instruments are now under Instruments to hand over.`);
      }
      case 'reject':
        undecided();
        own.forEach((l) => { Object.assign(l, { status: 'Rejected', decided: today(), by: teacher, remark: [d.x04?.trim() && `Rejected: ${d.x04.trim()}`, l.remark].filter(Boolean).join(' | ') || null }); });
        return say(`Request ${id} rejected.`);
      case 'handover':
        if (loan?.status !== 'Approved' || loan.borrow) no(`${d.x03} on request ${id} is not waiting to be handed over. The list has been refreshed.`);
        loan.borrow = today();
        return say(`${d.x03} handed over.`);
      case 'paid':
        if (PROOFS.some((p) => p.loan_id === id && p.status === 'Submitted')) no('Review the submitted DuitNow receipt first.');
        if (!own.length || own[0].paid) no(`The fee for request ${id} is already paid.`);
        own.forEach((l) => { l.paid = today(); });
        return say(`Fee for request ${id} recorded as paid.`);
      case 'return': {
        if (!loan?.borrow || loan.ret) no(`${d.x03} on request ${id} is not out on loan. The list has been refreshed.`);
        Object.assign(loan, { ret: today(), returned_to: teacher });
        const i = find(d.x03);
        const note = d.x04?.trim();
        if (note) loan.remark = [`Returned: ${note}`, loan.remark].filter(Boolean).join(' | ');
        if (d.x06 && d.x06 !== i.condition) { i.condition = d.x06; if (note) i.remark = note; }
        if (d.x06 === 'Damaged') report(i, note || 'No note was written.', teacher);
        const all = own.every((l) => l.ret);
        if (all) own.forEach((l) => { l.status = 'Closed'; });
        return say(`${d.x03} returned.${all ? ` Everything on request ${id} is back, so the loan is closed.` : ''}`);
      }
      case 'proof_list':
        return { ok: true, items: PROOFS.filter((p) => p.status === 'Verified' || !LOANS.find((l) => l.loan === p.loan_id).paid).map((p) => { const { sent_at, by, ...told } = proofOf(p); return told; }) // the list says neither when it was sent nor who checked it
          .sort((a, b) => b.proof_id - a.proof_id) };
      case 'proof_image': case 'proof_verify': case 'proof_reject': {
        const p = PROOFS.find((x) => x.loan_id === id && x.proof_id === Number(d.x03) && x.revision === Number(d.x04));
        if (!p || (d.x01 !== 'proof_image' && p.status !== 'Submitted') || (d.x01 === 'proof_reject' && !d.x06?.trim())) return { ok: false };
        if (d.x01 === 'proof_image') return { ok: true, image: samplePicture(proofOf(p)) };
        Object.assign(p, { status: d.x01 === 'proof_verify' ? 'Verified' : 'Rejected', verified_at: myt(true), by: teacher });
        if (p.status === 'Verified') own.forEach((l) => { l.paid = today(); });
        return { ok: true };
      }
      case 'sign_list':
        return { ok: true, items: [...new Map(LOANS.filter((l) => l.how && ['Pending', 'Approved'].includes(l.status)).map((l) => [l.loan, l])).values()].map((l) => ({ loan_id: l.loan, signed_name: l.name, how: l.how, signed_at: `${l.request} 16:20`, signature: l.how === 'Drawn' ? scribble(l.seed) : null,
          adult: l.adult ? 1 : 0, parent_name: l.parent && l.parent.name, parent_relation: l.parent && l.parent.relation, parent_signed_at: l.parent && `${l.request} 16:24` })) };
      case 'sign_view': return { ok: true, ...slipOf(id), changed: false };
      case 'sign_find': {
        const words = String(d.x04 || '').toUpperCase().split(/[\s,]+/).filter(Boolean);
        const all = [...new Set(LOANS.map((l) => l.loan))].sort((a, b) => b - a).map((n) => {
          const these = LOANS.filter((l) => l.loan === n);
          const [l] = these;
          return { loan_id: n, name: l.name, class_name: l.class_name, codes: these.map((x) => x.code).join(', '), status: l.status,
            out_now: these.filter((x) => x.borrow && !x.ret).length, request_date: l.request, paid_date: l.paid };
        });
        return { ok: true, items: all.filter((r) => words.every((w) => `${r.name} ${r.class_name} ${r.codes} STSO${r.loan_id}`.toUpperCase().includes(w))).slice(0, 51) };
      }
      case 'store_codes': return { ok: true, items: items.map(({ code, section }) => ({ code, section })) };
      case 'store_find': return { ok: true, item: itemOf(find(d.x03)) };
      case 'store_damage': {
        const i = find(d.x03);
        if (['out', 'late'].includes(state(i))) no(`${i.code} is out on loan. Take it back first, and choose Damaged there.`);
        i.condition = 'Damaged';
        report(i, d.x04, teacher);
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
          open = { check_id: checks.length + 1, started_at: myt(true), started_by: teacher, finished_at: null, finished_by: null,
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
        Object.assign(c, { finished_at: myt(true), finished_by: teacher });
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

/** The counts on the page (GET summary). */
export function summary() {
  const own = items.filter((i) => i.condition !== 'Written Off');
  const n = (...states) => own.filter((i) => states.includes(state(i))).length;
  const paid = [...new Map(LOANS.filter((l) => l.paid).map((l) => [l.loan, l])).values()];
  return { instruments: own.length, available: n('free', 'waiting'), on_loan: n('out', 'late', 'collect'), pending_requests: new Set(LOANS.filter((l) => l.status === 'Pending').map((l) => l.loan)).size,
    overdue: n('late'), asset_value_rm: own.reduce((t, i) => t + i.price_rm, 0), fees_collected_rm: paid.reduce((t, l) => t + feeOf(l), 0) };
}
