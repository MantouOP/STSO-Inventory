/* The pretend database of the teachers' practice page (mock-apex.js asks it). It answers the
   jobs of TODO_ACTION the way sql/10, 12, 15, 16, 18 and 20 do, with the same rules and the same
   words, and it really changes: approve a request here and it moves on to Hand Over.
   The instruments are the ones of the student demo
   (web/js/demo-data.js), so any label printed from the demo can be scanned here.
   Made-up names only. Contracts: docs/LOGIN_API.md (sign_*), docs/SCANNER.md (store_*),
   docs/CLUB_LOANS.md (club_*) and docs/INSTRUMENT_RECORD.md (asset_*). */
import { INSTRUMENTS, SCHOOL_ONLY } from '../../web/js/demo-data.js';
import { FEE, LIMIT, MON, addMonths, daysBetween, lastDay, monthsBetween, pad } from '../../web/js/rules.js';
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
  [44, 'Daniel Raj', '4 Cemerlang', 'Violin', 'Violin-7', 'Pending', '2026-12-14', null, null, '2027-05-31', null, 'Drawn', null, ['Drawn', 'Mother', 'Anitha Raj']],
  [38, 'Ong Kai Jie', '4 Cemerlang', 'Viola', 'Viola-1', 'Approved', '2026-11-26', '2026-11-28', null, '2027-05-31', null, null, null],
  [39, 'Wong Jia Le', '2 Amanah', 'Flute', 'Flute-2', 'Approved', '2026-12-08', '2026-12-10', null, '2027-01-31', null, 'Drawn', null],
  [37, 'Kavitha Devi', '5 Bestari', 'Violin', 'Violin-3', 'Closed', '2026-11-10', '2026-11-12', null, '2027-01-31', null, 'Drawn', null, ['Drawn', 'Father', 'Ravi a/l Kumaran']],
  [7, 'Muhammad Haziq bin Rahman', '4 Dedikasi', 'Trumpet', 'Trumpet-1', 'Approved', '2026-09-01', '2026-09-04', '2026-09-05', '2026-11-30', null, null, null],
  [30, 'Lim Jia Hui', '5 Bestari', 'Violin', 'Viola-2', 'Approved', '2026-10-28', '2026-10-31', '2026-11-02', '2027-01-31', '2026-11-03', null, null],
  [36, 'Vanessa Lim', '4 Cemerlang', 'Flute', 'Flute-1', 'Approved', '2026-11-12', '2026-11-14', '2026-11-16', '2027-03-31', null, 'Drawn', null, ['Typed', 'Father', 'Lim Boon Huat']],
].map(([loan, name, cls, section, code, status, request, decided, borrow, due, paid, how, remark, parent], i) => ({ loan, name, class_name: cls, section, code, status,
  request: moved(request), decided: moved(decided), by: decided ? TEACHER : null, borrow: moved(borrow), due: dueBy(due), paid: moved(paid), how, remark, ret: null, returned_to: null, seed: i * 1.7,
  adult: parent === 'adult', parent: Array.isArray(parent) ? { how: parent[0], relation: parent[1], name: parent[2] } : null,
  signed: decided > '2026-09-30' ? { how: 'Drawn', ink: scribble(9.3), at: `${moved(decided)}T10:05:12+08:00` } : null }));
/* What came off a loan because nobody collected it, when something else on it was. */
const LEFT = [];
PAST.forEach(([name, cls, section, code, borrow, ret, relation, parent], i) => LOANS.push({ loan: i + 1, name, class_name: cls, section, code, status: 'Closed',
  request: addDays(borrow, -4), decided: addDays(borrow, -2), by: TEACHER, borrow, due: monthEnd(ret), paid: borrow, how: relation ? 'Drawn' : null, remark: null, ret, returned_to: TEACHER, seed: 20 + i * 2.3,
  adult: false, parent: relation ? { how: 'Drawn', relation, name: parent } : null, signed: relation ? { how: 'Drawn', ink: scribble(9.3), at: `${addDays(borrow, -2)}T10:05:12+08:00` } : null }));

/* The DuitNow receipts that students sent in */
const PROOFS = [
  { proof_id: 3, loan_id: 36, revision: 1, status: 'Submitted', sent_at: `${moved('2026-11-17')} 20:41`, verified_at: null, by: null },
  { proof_id: 2, loan_id: 30, revision: 1, status: 'Verified', sent_at: `${moved('2026-11-02')} 19:26`, verified_at: `${moved('2026-11-03')} 09:12`, by: TEACHER },
  { proof_id: 1, loan_id: 5, revision: 1, status: 'Verified', sent_at: '2026-03-01 18:03', verified_at: '2026-03-02 08:47', by: TEACHER },
];

/* STSO's own serial numbers, as in the real list: STSO-V-009 */
const LETTERS = { Violin: 'V', Viola: 'A', Cello: 'C', DoubleBass: 'D', Flute: 'F', Clarinet: 'N', BassClarinet: 'BN', Piccolo: 'P', Oboe: 'O', Bassoon: 'B', AltoSax: 'AS', TenorSax: 'TS', BariSax: 'BS',
  FrenchHorn: 'H', Trumpet: 'T', Trombone: 'M', BassTrombone: 'BM', Euphonium: 'E', Tuba: 'U', Percussion: 'PC' };
const serial = (code) => code.replace(/^(\w+)-(\d+)$/, (_, kind, n) => `STSO-${LETTERS[kind]}-${n.padStart(3, '0')}`);
export const items = INSTRUMENTS.map(([code, section, brand, condition, price, remark]) => ({ code, section, brand, serial_no: serial(code), price_rm: price, condition, remark: remark || null }));
const damage = items.filter((i) => i.condition === 'Damaged').map((i, k) => ({
  code: i.code, what: i.remark || 'No note was written.', reported_on: addDays(today(), -20 - k * 9), reported_by: TEACHER,
  last_with: before(i.code), closed_on: null, outcome: null, cost_rm: null, repair_note: null,
}));
damage.push({ code: 'Violin-1', what: 'The E string snapped', reported_on: '2026-08-03', reported_by: TEACHER, last_with: 'Goh Shu Fen', closed_on: '2026-08-12', outcome: 'Repaired', cost_rm: 25, repair_note: 'New set of strings' },
  { code: 'Cello-2', what: 'Bridge cracked', reported_on: '2026-05-11', reported_by: 'Wong Kah Hoe', last_with: null, closed_on: '2026-06-02', outcome: 'Repaired', cost_rm: 180, repair_note: null });
const checks = [];

/* ---------- loans to other clubs (sql/18_club_loans.sql) ---------- */
/** The sections that are not lent to students. A teacher can change them. */
const CLOSED = [...SCHOOL_ONLY];
const SECTIONS = [...new Set(items.map((i) => i.section))].sort();
/* [club, who collects, what for, day out, until, how the teacher signed, did the person sign too,
   the instruments: [code, day back, how it came back, note]]. Days are counted from today. */
const CLUB_LOANS = [
  ['Choir', 'Esther Selvam', 'Singing competition', -120, -113, 'Drawn', true, [['Percussion-8', -113, 'Good']]],
  ['Brass Band', 'Razif bin Omar', 'Sports Day parade', -60, -53, 'Drawn', true, [['Percussion-2', -54, 'Fair', 'Two scratches on the rim'], ['Percussion-26', -54, 'Good']]],
  ['Chinese Orchestra', 'Yeoh Pei Fen', 'Concert in the school hall', -12, -2, 'Typed', false, [['DoubleBass-2']]],
  ['Brass Band', 'Razif bin Omar', 'Year-end concert', -4, 5, 'Drawn', true, [['Percussion-5'], ['Percussion-10'], ['Percussion-26', -1, 'Good']]],
].map(([club, person, purpose, out, until, how, signed, own], k) => ({ club_loan_id: k + 1, club, person, purpose, lent_on: addDays(today(), out), due_date: addDays(today(), until),
  first_due: addDays(today(), until), moved_on: null, moved_by: null, lent_by: TEACHER, person_signature: signed ? scribble(31 + k * 2.1) : null,
  signed_at: `${addDays(today(), out)}T14:10:32+08:00`, how, signature: how === 'Drawn' ? scribble(9.3) : null,
  items: own.map(([code, back, condition_in, note]) => { const i = items.find((x) => x.code === code); return { code, price_rm: i.price_rm, condition_out: i.condition,
    returned_on: back ? addDays(today(), back) : null, returned_to: back ? TEACHER : null, condition_in: condition_in || null, note: note || null }; }) }));
/* The conditions a club signs stand only in the database, so they come from its script. */
const script = new URL('../../sql/18_club_loans.sql', import.meta.url);
const sql18 = (typeof document === 'undefined' ? (await import('node:fs')).readFileSync(script, 'utf8') : await (await fetch(script)).text()).replace(/\r\n/g, '\n');
const [, version] = sql18.match(/c_terms\s+CONSTANT VARCHAR2\(12\) := '(\w+)'/);
const [en, ms] = sql18.match(new RegExp(`SELECT '${version}',\\n'((?:[^']|'')*)',\\n'((?:[^']|'')*)'`)).slice(1).map((t) => t.replaceAll("''", "'"));
const CLUB_TERMS = { version, en, ms };

/* ---------- the instrument record (sql/20_instrument_record.sql) ---------- */
/* Who paid, and the year: made up, for a few of them. The rest is for trying it out. */
const ORIGIN = items.filter((i) => /^(Violin-([1-9]|1\d)|Cello-[1-4]|Flute-1)$/.test(i.code))
  .map((i) => ({ code: i.code, paid_by: { Violin: 'STSO', Cello: 'PIBG', Flute: 'Gift' }[i.section], came_in: { Violin: 2014, Cello: 2019 }[i.section] || null }));
const PAID = ['STSO', 'PIBG', 'School', 'Government', 'Gift', 'None'];
function assetNote(d) {
  if (!d.x04 && !d.x06) no('Choose who paid, or type the year.');
  if (d.x04 && !PAID.includes(d.x04)) no('Choose who paid from the list.');
  const last = Number(today().slice(0, 4));
  if (d.x06 && d.x06 !== 'None' && !(/^\d{4}$/.test(d.x06) && d.x06 >= 1950 && d.x06 <= last)) no(`Type the year with four digits, from 1950 to ${last}.`);
  const codes = (d.x03 || '').split(',').map((c) => c.trim()).filter(Boolean);
  if (!codes.length) no('Tick the instruments first.');
  const own = codes.map((code) => items.find((i) => i.code.toUpperCase() === code.toUpperCase()) || no(`${code} is not in the instrument list. Nothing was saved.`));
  for (const { code } of own) {
    const known = ORIGIN.find((o) => o.code === code) || ORIGIN[ORIGIN.push({ code, paid_by: null, came_in: null }) - 1];
    if (d.x04) known.paid_by = d.x04 === 'None' ? null : d.x04;
    if (d.x06) known.came_in = d.x06 === 'None' ? null : Number(d.x06);
  }
  return { ok: true, message: `Saved for ${own.length === 1 ? own[0].code : `${own.length} instruments`}.` };
}

/** Everything that can change, and putting it back: mock-apex.js keeps it when the page is left. */
const ALL = { LOANS, LEFT, PROOFS, items, damage, checks, CLOSED, CLUB_LOANS, ORIGIN };
export const keep = () => ALL;
export const bringBack = (old) => {
  if (Object.keys(ALL).every((name) => old[name])) for (const [name, list] of Object.entries(ALL)) list.splice(0, list.length, ...old[name]);
};

class Refused extends Error {}
const no = (text) => { throw new Refused(text); };
/** Good or fair: only these are lent (BR8). */
export const usable = (code) => ['Good', 'Fair'].includes(find(code).condition);
const find = (code) => items.find((i) => i.code.toUpperCase() === String(code || '').trim().toUpperCase()) || no(`${code || 'That'} is not in the instrument list.`);
/** The approved loan an instrument is on, until it is back (v_open_items). */
export const openLoan = (code) => LOANS.find((l) => l.code === code && l.status === 'Approved' && !l.ret);
/** How many instruments a student holds, or has been promised. */
export const held = (name) => LOANS.filter((l) => l.name === name && l.status === 'Approved' && !l.ret).length;
/** The club loan an instrument is out on, or none. */
export const clubWith = (code) => CLUB_LOANS.find((c) => c.items.some((x) => x.code === code && !x.returned_on));
export const staysAtSchool = (code) => CLOSED.includes(find(code).section);
const dayName = (iso) => `${+iso.slice(8)} ${MON[iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
export const feeOf = (l) => FEE(Math.floor(monthsBetween(l.due, l.decided || l.request)));
export const state = (i) => {
  if (clubWith(i.code)) return 'club';
  const l = openLoan(i.code);
  if (l) return !l.borrow ? 'collect' : l.due < today() ? 'late' : 'out';
  if (i.condition === 'Written Off') return 'gone';
  if (i.condition === 'Damaged') return 'damaged';
  return LOANS.some((x) => x.code === i.code && x.status === 'Pending') ? 'waiting' : 'free';
};
export const late = (due) => Math.max(0, daysBetween(due, today()));

function itemOf(i) {
  const l = openLoan(i.code);
  const c = clubWith(i.code);
  const seen = damage.filter((d) => d.code === i.code).sort((a, b) => b.reported_on.localeCompare(a.reported_on));
  return { ...i, state: state(i), school_only: staysAtSchool(i.code),
    ...(c && { club: [{ club_loan_id: c.club_loan_id, club: c.club, person: c.person, purpose: c.purpose, lent_on: c.lent_on, due_date: c.due_date, days_late: late(c.due_date) }] }),
    loan: l ? [{ loan_id: l.loan, name: l.name, class_name: l.class_name, borrow_date: l.borrow, due_date: l.due, days_late: late(l.due), fee_rm: feeOf(l), fee_paid: l.paid ? 1 : 0 }] : [],
    asked: LOANS.filter((x) => x.code === i.code && x.status === 'Pending').map((x) => ({ loan_id: x.loan, name: x.name, class_name: x.class_name, request_date: x.request })),
    history: [...LOANS.filter((x) => x.code === i.code && x.ret).map((x) => ({ name: x.name, class_name: x.class_name, borrow_date: x.borrow, return_date: x.ret })),
      ...clubsAfter(i.code).map((x) => ({ name: x.club, class_name: x.person, borrow_date: x.lent_on, return_date: x.returned_on }))]
      .sort((a, b) => b.return_date.localeCompare(a.return_date)).slice(0, 5),
    damage: seen.slice(0, 5).map(({ code, ...d }) => d) };
}
/** Every time a club had this instrument and brought it back, since that day. */
const clubsAfter = (code, day = '') => CLUB_LOANS.flatMap((c) => c.items.filter((x) => x.code === code && x.returned_on && x.returned_on >= day).map((x) => ({ ...c, ...x })));
/** Brings an open check up to date, as stso_store.catch_up does. */
function catchUp(c) {
  for (const x of c.items) {
    const now = isOut(x.code) ? 'Loan' : 'Store';
    if (now !== x.expected) { x.seen_at = now === 'Store' ? x.seen_at || myt(true) : null; x.expected = now; }
    x.condition = find(x.code).condition;
  }
  c.items = c.items.filter((x) => x.condition !== 'Written Off');
}
const isOut = (code) => !!(openLoan(code)?.borrow || clubWith(code));
const checkOf = (c) => ({ ...c, items: c.items.map((x) => ({ ...x, holder: !c.finished_at && x.expected === 'Loan' ? openLoan(x.code)?.name || clubWith(x.code)?.club || null : null })) });
function report(i, what, teacher, lastWith = clubsAfter(i.code, LOANS.filter((l) => l.code === i.code && l.ret).map((l) => l.ret).sort().at(-1)).length ? null : before(i.code)) {
  if (damage.some((d) => d.code === i.code && !d.closed_on)) return;
  damage.push({ code: i.code, what, reported_on: today(), reported_by: teacher, last_with: lastWith, closed_on: null, outcome: null, cost_rm: null, repair_note: null });
}

/* ---------- the jobs club_* ---------- */
/** An answer of the database leaves empty columns out of its lists. */
const filled = (row) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && v !== ''));
const isOpen = (c) => c.items.some((x) => !x.returned_on);
/** One loan as the list shows it: write_loan in sql/18. */
function clubLoan({ person_signature, signed_at, how, signature, items: own, ...c }) {
  const out = own.filter((x) => !x.returned_on).length;
  return { ...c, person_signed: !!person_signature, out_now: out, days_late: out ? late(c.due_date) : 0,
    items: own.map((x) => { const { section, brand, serial_no, remark } = find(x.code); return filled({ code: x.code, section, brand, serial_no, remark, ...x }); })
      .sort((a, b) => a.section.localeCompare(b.section) || a.code.length - b.code.length || (a.code < b.code ? -1 : 1)) };
}
const tidy = (s) => String(s || '').trim().replace(/\s+/g, ' ');
const isDay = (s) => /^\d{4}-\d\d-\d\d$/.test(s || '') && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && addDays(s, 0) === s;
const untilDay = (s) => (isDay(s) && s >= today() && s <= addMonths(today(), 12) ? s : no('Choose a return date between today and a year from now.'));
const asJson = (text) => { try { return JSON.parse(text) || {}; } catch { return no('This page is out of date. Refresh it and try again.'); } };

function clubLend(d, teacher) {
  const form = asJson(d.x08);
  const [club, person, purpose] = [form.club, form.person, form.purpose].map(tidy);
  if (club.length < 2 || club.length > 80) no('Type the name of the club, with at most 80 letters.');
  if (person.length < 2 || person.length > 80 || /[0-9<>]/.test(person)) no('Type the name of the person who collects them.');
  if (purpose.length < 2 || purpose.length > 120) no('Write what the club needs them for, with at most 120 letters.');
  if (!isDay(form.from) || form.from > today() || form.from < addMonths(today(), -12)) no('Choose the day the club got them: today, or a day in the past year.');
  const until = untilDay(form.until);
  const own = [...new Map(String(d.x03 || '').split(',').filter((c) => c.trim()).map((c) => { const i = find(c); return [i.code, i]; })).values()].sort((a, b) => (a.code < b.code ? -1 : 1));
  if (own.length > 40) no('One slip holds at most 40 instruments. Record the others on a second one.');
  if (!own.length) no('Choose at least one instrument.');
  if (!d.x04 && !tidy(d.x07)) no('Sign in the box first.');
  if (d.x04 && !isSigned(d.x04)) no('That does not look like a signature. Clear it and sign again.');
  if (!d.x04 && tidy(d.x07).toUpperCase() !== teacher.toUpperCase()) no(`Type your full name exactly like this: ${teacher}`);
  if (d.x09 && !isSigned(d.x09)) no(`The signature of ${person} is very short. Clear it and sign again, or leave the box empty.`);
  for (const i of own) {
    if (clubWith(i.code)) no(`${i.code} is already with ${clubWith(i.code).club}.`);
    if (openLoan(i.code)) no(`${i.code} is on loan to a student.`);
    if (!usable(i.code)) no(`${i.code} is ${i.condition.toLowerCase()} and cannot be lent.`);
  }
  const c = { club_loan_id: CLUB_LOANS.length + 1, club, person, purpose, lent_on: form.from, due_date: until, first_due: until, moved_on: null, moved_by: null, lent_by: teacher,
    person_signature: d.x09 || null, signed_at: `${myt(true).replace(' ', 'T')}:00+08:00`, how: d.x04 ? 'Drawn' : 'Typed', signature: d.x04 || null,
    items: own.map((i) => ({ code: i.code, price_rm: i.price_rm, condition_out: i.condition, returned_on: null, returned_to: null, condition_in: null, note: null })) };
  CLUB_LOANS.push(c);
  return { ok: true, message: `Lent to ${club} until ${dayName(until)}.`, club_loan_id: c.club_loan_id };
}

function clubBack(c, d, teacher) {
  const back = [].concat(asJson(d.x08)).filter((x) => x.code).map((x) => ({ ...x, note: tidy(x.note) || null, row: c.items.find((i) => i.code === x.code && !i.returned_on) }))
    .sort((a, b) => (a.code < b.code ? -1 : 1));
  if (!back.length) no('Tick the instruments that are back.');
  for (const x of back) {
    if (!['Good', 'Fair', 'Damaged'].includes(x.condition)) no(`Choose Good, Fair or Damaged for ${x.code}.`);
    if (x.condition === 'Damaged' && !x.note) no(`Write what is wrong with ${x.code}.`);
    if (!x.row) no(`${x.code} is not out with this club any more. The list has been refreshed.`);
  }
  for (const x of back) {
    Object.assign(x.row, { returned_on: today(), returned_to: teacher, condition_in: x.condition, note: x.note });
    find(x.code).condition = x.condition;
    if (x.condition === 'Damaged') report(find(x.code), `${x.note} (came back from ${c.club})`, teacher, null);
  }
  const left = c.items.filter((i) => !i.returned_on).length;
  return { ok: true, message: `${back.length === 1 ? `${back[0].code} is` : `${back.length} instruments are`} back from ${c.club}. ${left ? `Still out: ${left}.` : 'That was everything.'}` };
}

/** The slip of a request, signed or not: write_slip in sql/15. */
function slipOf(id) {
  const own = LOANS.filter((l) => l.loan === id);
  const [l] = own;
  if (!l) no('That request no longer exists. Refresh the list.');
  const p = PROOFS.find((x) => x.loan_id === id && x.status !== 'Rejected');
  const signedFor = l.how ? [...own, ...LEFT.filter((x) => x.loan === id)].sort((a, b) => (a.code < b.code ? -1 : 1)) : own;
  return { loan_id: l.loan, name: l.name, class_name: l.class_name, status: l.status,
    request_date: l.request, decided_by: l.by, decision_date: l.decided, paid_date: l.paid,
    signed_name: l.how && l.name, signed_at: l.how && `${l.request}T16:20:05+08:00`, how: l.how, signature: l.how === 'Drawn' ? scribble(l.seed) : null,
    parent_name: l.parent && l.parent.name, parent_signed_at: l.parent && `${l.request}T16:24:40+08:00`, parent_how: l.parent && l.parent.how,
    parent_signature: l.parent?.how === 'Drawn' ? scribble(l.seed + 2.6) : null, parent_relation: l.parent && l.parent.relation, adult: l.adult,
    teacher_name: l.signed && l.by, teacher_signed_at: l.signed && l.signed.at, teacher_how: l.signed && l.signed.how, teacher_signature: l.signed && l.signed.ink,
    due_date: l.due, fee_rm: feeOf(l), terms: { version: TERMS.version, en: TERMS.en.join('\n'), ms: TERMS.ms.join('\n') },
    items: signedFor.map((x) => { const i = find(x.code); return { instrument_code: x.code, price_rm: i.price_rm, section_name: i.section, brand: i.brand, serial_no: i.serial_no, condition: i.condition, borrow_date: x.borrow, return_date: x.ret, returned_to: x.returned_to,
      ...(!x.borrow && (l.status === 'Closed' || !own.includes(x)) ? { not_collected: 1 } : {}) }; }),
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
  const undecided = () => { if (own[0]?.status !== 'Pending') no(`Request ${id} ${own.length ? 'has already been decided.' : 'is not there any more. The student may have withdrawn it.'} The list has been refreshed.`); };
  const free = () => { if (PROOFS.some((p) => p.loan_id === id && p.status === 'Submitted')) no('Review the submitted DuitNow receipt first.'); };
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
          if (!usable(l.code)) no(`BR8: ${l.code} is not in usable condition and cannot be lent.`);
          if (staysAtSchool(l.code)) no(`${l.code} stays at school. ${find(l.code).section} is not lent to students.`);
          if (clubWith(l.code)) no(`${l.code} is with ${clubWith(l.code).club} until ${dayName(clubWith(l.code).due_date)}.`);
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
        if (!usable(d.x03)) no(`${d.x03} is ${find(d.x03).condition.toLowerCase()}, so it stays here. Have it repaired first, or press Not collected.`);
        loan.borrow = today();
        return say(`${d.x03} handed over.`);
      case 'uncollected': {
        if (!own.length) no('That request is not there any more. The list has been refreshed.');
        free();
        const left = own.filter((l) => l.status === 'Approved' && !l.borrow).sort((a, b) => (a.code < b.code ? -1 : 1));
        if (!left.length) no(`Nothing on request ${id} is waiting to be collected. The list has been refreshed.`);
        const codes = left.map((l) => l.code).join(' and ');
        const kept = own.filter((l) => l.borrow);
        const gone = `ot collected by ${dayName(today())}`;
        if (kept.length) for (const l of left) LEFT.push(...LOANS.splice(LOANS.indexOf(l), 1));
        for (const l of kept.length ? kept : left) l.remark = [kept.length ? `${codes} n${gone}` : `N${gone}`, l.remark].filter(Boolean).join(' | ');
        const over = kept.every((l) => l.ret);
        if (over) (kept.length ? kept : left).forEach((l) => { l.status = 'Closed'; });
        return say(`${codes} ${left.length > 1 ? 'are' : 'is'} no longer reserved. ${over ? `Request ${id} is closed.` : `The rest of request ${id} stays on loan.`}`);
      }
      case 'paid':
        free();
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
            out_now: these.filter((x) => x.borrow && !x.ret).length, request_date: l.request, paid_date: l.paid,
            ...(l.status === 'Closed' && !these.some((x) => x.borrow) ? { not_collected: 1 } : {}) };
        });
        return { ok: true, items: all.filter((r) => words.every((w) => `${r.name} ${r.class_name} ${r.codes} STSO${r.loan_id}`.toUpperCase().includes(w))).slice(0, 51) };
      }
      case 'store_codes': return { ok: true, items: items.map(({ code, section }) => ({ code, section })) };
      case 'store_find': return { ok: true, item: itemOf(find(d.x03)) };
      case 'store_damage': {
        const i = find(d.x03);
        if (['out', 'late', 'club'].includes(state(i))) no(`${i.code} is out on loan. Take it back first, and choose Damaged there.`);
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
            items: items.filter((i) => i.condition !== 'Written Off').sort((a, b) => a.section.localeCompare(b.section) || a.code.length - b.code.length || (a.code < b.code ? -1 : 1)).map((i) => ({ code: i.code, section: i.section, brand: i.brand, condition: i.condition, expected: isOut(i.code) ? 'Loan' : 'Store', seen_at: null })) };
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
      case 'club_now': return { ok: true, open: CLUB_LOANS.filter(isOpen).sort((a, b) => a.due_date.localeCompare(b.due_date)).map(clubLoan) };
      case 'club_list': return { ok: true, open: store({ x01: 'club_now' }).open, past: CLUB_LOANS.filter((c) => !isOpen(c)).sort((a, b) => b.lent_on.localeCompare(a.lent_on)).map(clubLoan),
        sections: SECTIONS.map((section, k) => ({ section_id: k + 1, section, instruments: items.filter((i) => i.section === section && i.condition !== 'Written Off').length, school_only: CLOSED.includes(section) ? 1 : 0 })),
        clubs: [...new Map(CLUB_LOANS.map((c) => [c.club.toUpperCase(), c])).values()].sort((a, b) => b.club_loan_id - a.club_loan_id).map(({ club, person }) => ({ club, person })), terms: CLUB_TERMS };
      case 'club_free': return { ok: true, items: items.filter((i) => ['Good', 'Fair'].includes(i.condition) && !openLoan(i.code) && !clubWith(i.code))
        .sort((a, b) => a.section.localeCompare(b.section) || a.code.length - b.code.length || (a.code < b.code ? -1 : 1))
        .map(({ code, section, brand, remark, condition, price_rm }) => filled({ code, section, brand, remark, condition, price_rm, asked: LOANS.filter((l) => l.code === code && l.status === 'Pending').length })) };
      case 'club_lend': return clubLend(d, teacher);
      case 'club_back': case 'club_until': case 'club_slip': {
        const c = CLUB_LOANS.find((x) => x.club_loan_id === id) || no('That club loan is not there. Refresh the list.');
        if (d.x01 === 'club_back') return clubBack(c, d, teacher);
        if (d.x01 === 'club_slip') return { ok: true, ...clubLoan(c), person_signature: c.person_signature, signed_at: c.signed_at, how: c.how, signature: c.signature, terms: CLUB_TERMS };
        const until = untilDay(d.x06);
        if (!isOpen(c)) no('Everything on this slip is back. The list has been refreshed.');
        Object.assign(c, { due_date: until, moved_on: today(), moved_by: teacher });
        return say(`${c.club} may keep them until ${dayName(until)}.`);
      }
      case 'club_sections': {
        if (!/^[0-9, ]+$/.test(d.x03 || '')) no('This page is out of date. Refresh it and try again.');
        const ids = d.x03.split(',').map(Number);
        CLOSED.splice(0, CLOSED.length, ...SECTIONS.filter((_, k) => ids.includes(k + 1)));
        return say(CLOSED.length ? `Saved. These stay at school: ${CLOSED.join(', ')}.` : 'Saved. Students can ask for every instrument now.');
      }
      case 'store_check_view': return { ok: true, check: checkOf(checks.find((x) => x.check_id === Number(d.x02))) };
      case 'asset_list': return { ok: true, items: [...items].sort((a, b) => a.section.localeCompare(b.section) || a.code.length - b.code.length || (a.code < b.code ? -1 : 1))
        .map(({ code, section, brand, serial_no, price_rm, condition, remark }) => { const o = ORIGIN.find((x) => x.code === code); return filled({ code, section, brand, serial_no, price_rm, condition, remark, paid_by: o?.paid_by ?? null, came_in: o?.came_in ?? null }); }) };
      case 'asset_note': return assetNote(d);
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
  return { instruments: own.length, available: n('free', 'waiting'), on_loan: n('out', 'late', 'collect', 'club'), pending_requests: new Set(LOANS.filter((l) => l.status === 'Pending').map((l) => l.loan)).size,
    overdue: n('late') + own.filter((i) => state(i) === 'club' && late(clubWith(i.code).due_date)).length, asset_value_rm: own.reduce((t, i) => t + i.price_rm, 0), fees_collected_rm: paid.reduce((t, l) => t + feeOf(l), 0) };
}
