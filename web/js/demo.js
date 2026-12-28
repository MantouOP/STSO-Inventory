/* Demo mode's pretend database. It answers the website routes of
   docs/LOGIN_API.md inside this browser, using the made-up data in
   demo-data.js, so the whole site can be tried with no Oracle at all.
   api.js loads it only when demo-flag.js says DEMO, so the real site never
   downloads it. What you do (sign-ins, requests, receipts) is kept in
   localStorage "stso-demo" until you press Reset demo.

   The rules follow sql/13_student_login.sql and the borrowing rules:
   5 wrong passwords lock an email (1 minute here instead of 15), whether it
   has a login or not, a
   temporary password must be changed first, a request covers 1 or 2 free
   instruments and ends on a month-end within 12 months. The big instruments
   stay at school, and other clubs have some of them (sql/18_club_loans.sql). */

import { CLUBS, EXTRA, INSTRUMENTS, LOANS, SCHOOL_ONLY } from './demo-data.js';
import { FEE, LIMIT, TZ, addMonths, daysBetween, fmtDate, lastDay, monthsBetween, pad, todayMYT } from './rules.js';
import { session, loadData, signOut } from './api.js';
import { toast } from './ui.js';
import { passwordProblem } from './password.js';
import { TERMS } from './agreement.js';
import { isSigned } from './sign.js';

const KEY = 'stso-demo';
const VERSION = 9;
const BASE = '2026-12-14'; // the day the sample data describes
const TEACHER = 'Tan Mei Ling';
const LOCK_SECONDS = 60;
const MAX_TRIES = 5;
const MAX_SESSIONS = 10;
const MAX_WITHDRAWALS = 5; // on one day

const CLASSES = {
  'Hafiz bin Osman': '1 Dedikasi', 'Siti Aisyah binti Kamal': '3 Dedikasi', 'Low Pei Shan': '2 Amanah', 'Lim Jia Hui': '5 Bestari',
  'Chan Hao Ran': '1 Bestari', 'Teoh Zhen Yu': '1 Cemerlang', 'Ng Shu Qi': '2 Cemerlang', 'Goh Xin Yi': '2 Bestari',
  'Muhammad Haziq bin Rahman': '4 Dedikasi', 'Ong Wei Xiang': '5 Cemerlang', 'Lee Kai Wen': '3 Bestari', 'Tan Zi Xuan': '3 Amanah',
  'Yap Jun Hao': '5 Dedikasi', 'Nur Aisyah binti Rahman': '1 Cemerlang', 'Wong Jia Le': '2 Amanah',
  ...Object.fromEntries(EXTRA),
};
const POSTS = { 'Lim Jia Hui': 'President' };
const MEMBERS = Object.keys(CLASSES);

/* Temporary passwords are stored the way the server compares them: upper case, no spaces or hyphens. */
const START_ACCOUNTS = {
  'm-1004@moe-dl.edu.my': { name: 'Muhammad Haziq bin Rahman', password: 'Bow-and-Strings' },
  'm-1001@moe-dl.edu.my': { name: 'Lim Jia Hui', password: 'Bow-and-Strings' },
  'm-1020@moe-dl.edu.my': { name: 'Nur Aisyah binti Rahman', temp: 'KM7Q4RTP' },
  'm-1030@moe-dl.edu.my': { name: 'Wong Jia Le', temp: 'ZZZZ2222', expired: true },
};

const norm = (s) => String(s || '').toUpperCase().replace(/[\s-]/g, '');
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const monthEnd = (iso) => { const [y, m] = iso.split('-').map(Number); return `${y}-${pad(m)}-${pad(lastDay(y, m))}`; };
const emailOf = (name) => Object.keys(START_ACCOUNTS).find((e) => START_ACCOUNTS[e].name === name) || null;
const byCode = Object.fromEntries(INSTRUMENTS.map(([code, section, brand, condition, price, remark, fixed]) => [code, { code, section, brand, condition, price, remark, fixed }]));

function me(st, name) {
  const browsers = Object.values(st.sessions).filter((s) => s.name === name && s.until > Date.now()).length;
  return { member_id: MEMBERS.indexOf(name) + 1, name, class_name: CLASSES[name], email: emailOf(name), committee: !!POSTS[name], post: POSTS[name] || null, browsers, emails: true };
}

/* MYT "now" as the API writes it: 2026-12-18T14:03:22+08:00. */
function stamp(ms = Date.now()) {
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
  const t = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(ms);
  return `${d}T${t}+08:00`;
}

/* ---------------------------------------------------------------- state */

/** A fresh demo: the sample loans moved so they sit the same distance from today as from 14 Dec 2026. */
function fresh() {
  const shift = Math.max(0, daysBetween(BASE, todayMYT()));
  const mv = (iso) => (iso ? addDays(iso, shift) : null);
  return {
    v: VERSION,
    loans: LOANS.map(([id, member, code, status, req, dec, by, bor, due, ret, remark, paid]) => ({
      id, member, code, status, request: mv(req), decided: mv(dec), by, borrow: mv(bor), due: monthEnd(mv(due)), ret: mv(ret),
      remark: remark && remark.replace(/\d{4}-\d\d-\d\d/, (iso) => fmtDate(mv(iso))), paid, proof: null,
    })),
    clubs: CLUBS.map(([code, club, from, until]) => ({ code, club, borrow: mv(from), due: mv(until) })),
    accounts: Object.fromEntries(Object.entries(START_ACCOUNTS).map(([e, a]) => [e, { ...a, last: a.password ? stamp(Date.now() - 2 * 864e5) : null, wrong: 0 }])),
    tries: {}, // email: wrong passwords in a row, also for an email without a login
    sessions: {},
    signed: {}, // loan id: what was signed for it, and what was on the slip that day
    approved: {}, // loan id: the teacher who signed when approving it
    receipts: {}, // loan id: the DuitNow receipt that was sent for it
  };
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v === VERSION) return s;
  } catch { /* blocked or bad JSON */ }
  return fresh();
}

function save(st) {
  try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* the demo still works for this page */ }
}

/* ---------------------------------------------------------------- what the database would work out */

function itemState(l, today) {
  if (l.status === 'Pending') return 'Pending';
  if (l.status === 'Rejected') return 'Rejected';
  if (l.ret) return 'Returned';
  if (l.borrow) return l.due < today ? 'Overdue' : 'Out';
  return l.status === 'Closed' ? 'Closed' : 'Approved'; // Closed: approved, and nobody came for it
}

const openLoanFor = (st, code) => st.loans.find((l) => l.code === code && l.status === 'Approved' && !l.ret);

function feeOf(st, id) {
  const l = st.loans.find((x) => x.id === id);
  return FEE(Math.floor(monthsBetween(l.due, l.decided || l.request)));
}

/** name: who looks at the list. What others have asked for is counted without them. */
function instruments(st, today, full, name) {
  return INSTRUMENTS.map(([code, section, brand, condition, price, remark, fixed]) => {
    const club = st.clubs.find((c) => c.code === code);
    const open = fixed ? null : club || openLoanFor(st, code);
    const state = fixed || (open ? (open.borrow && open.due < today ? 'Overdue' : 'On loan') : 'Available');
    const asked = new Set(st.loans.filter((l) => l.code === code && l.status === 'Pending' && l.member !== name).map((l) => l.member)).size;
    const row = { code, section, brand, condition, price_rm: price, remark, state, due_date: open ? open.due : null, ...(asked && { asked }) };
    if (!full) return { ...row, price_rm: state === 'Available' && !SCHOOL_ONLY.includes(section) ? price : null }; // only of what can be borrowed
    const loan = club ? null : open;
    return { ...row, holder: loan ? loan.member : null, holder_class: loan ? CLASSES[loan.member] : null, loan_id: loan ? loan.id : null, borrow_date: open ? open.borrow : null };
  });
}

function stock(inst) {
  const sections = [...new Set(inst.map((i) => i.section))].sort();
  return sections.map((section, k) => {
    const items = inst.filter((i) => i.section === section && i.state !== 'Written off');
    const n = (...states) => items.filter((i) => states.includes(i.state)).length;
    return { no: k + 1, section, codes: items.map((i) => i.code).join(', '), total: items.length, available: n('Available'), on_loan: n('On loan', 'Overdue'), damaged: n('Damaged') };
  });
}

function summary(st, inst, full) {
  const active = inst.filter((i) => i.state !== 'Written off');
  const n = (...states) => active.filter((i) => states.includes(i.state)).length;
  const paid = [...new Set(st.loans.filter((l) => l.paid).map((l) => l.id))];
  return {
    instruments: active.length, available: n('Available'), on_loan: n('On loan', 'Overdue'), overdue: n('Overdue'), damaged: n('Damaged'),
    members: MEMBERS.length, pending_requests: new Set(st.loans.filter((l) => l.status === 'Pending').map((l) => l.id)).size,
    ...(full && { asset_value_rm: active.reduce((t, i) => t + i.price_rm, 0), fees_collected_rm: paid.reduce((t, id) => t + feeOf(st, id), 0) }), as_of: stamp(),
  };
}

const newestFirst = (a, b) => b.request.localeCompare(a.request) || b.id - a.id;

function requests(st, name, today) {
  return st.loans.filter((l) => l.member === name).sort(newestFirst).map((l) => {
    const i = byCode[l.code];
    const fee = feeOf(st, l.id);
    return {
      loan_id: l.id, instrument_code: l.code, section_name: i.section, brand: i.brand, status: l.status, request_date: l.request, decision_date: l.decided,
      borrow_date: l.borrow, due_date: l.due, return_date: l.ret, remark: l.remark, item_state: itemState(l, today),
      fee_paid_rm: l.paid ? fee : null, fee_due_rm: l.status === 'Approved' || (l.status === 'Closed' && l.borrow) ? fee : null,
      proof_status: l.proof, proof_reject_reason: null, needs_parent: needsParent(st, l) ? 1 : null,
    };
  });
}

/** A parent or guardian still has to sign before this one is collected (needs_parent in sql/13). */
function needsParent(st, l) {
  const a = st.signed[l.id];
  return !!a && !a.adult && !a.parent && !l.borrow && (l.status === 'Pending' || l.status === 'Approved');
}

/** Everything on the printed slip of one request (write_slip in sql/15_loan_signature.sql). */
function slipOf(st, id) {
  const rows = st.loans.filter((l) => l.id === id).sort((a, b) => a.code.localeCompare(b.code));
  const [l] = rows;
  const a = st.signed[id];
  const receipt = st.receipts[id];
  const items = a ? a.items : rows.map((r) => ({ instrument_code: r.code, price_rm: byCode[r.code].price, condition: byCode[r.code].condition }));
  return {
    loan_id: id, name: l.member, class_name: CLASSES[l.member], status: l.status, request_date: l.request,
    decided_by: l.by, decision_date: l.decided, paid_date: l.paid ? l.paidOn || l.decided : null,
    signed_name: null, signed_at: null, how: null, signature: null, ...(a && a.by),
    adult: !!(a && a.adult), parent_name: null, parent_relation: null, parent_signed_at: null, parent_how: null, parent_signature: null, ...(a && a.parent),
    teacher_name: null, teacher_signed_at: null, teacher_how: null, teacher_signature: null, ...st.approved[id], // students never get that drawing
    ...(receipt && { receipt: { ...receipt, image: receipt.status === 'Verified' ? receipt.image : null } }),
    due_date: a ? a.due : l.due, fee_rm: feeOf(st, id), changed: !!a && (a.due !== l.due || rows.some((r) => !items.some((i) => i.instrument_code === r.code))),
    terms: { version: TERMS.version, en: TERMS.en.join('\n'), ms: TERMS.ms.join('\n') },
    items: items.map((i) => {
      const r = rows.find((x) => x.code === i.instrument_code) || {};
      const { section, brand } = byCode[i.instrument_code];
      return { ...i, section_name: section, brand, serial_no: null, borrow_date: r.borrow || null, return_date: r.ret || null, returned_to: r.ret ? TEACHER : null,
        not_collected: l.status === 'Closed' && !r.borrow ? 1 : null };
    }),
  };
}

function register(st, today) {
  return [...st.loans].sort(newestFirst).map((l) => {
    const i = byCode[l.code];
    const s = itemState(l, today);
    return {
      loan_id: l.id, member_name: l.member, class_name: CLASSES[l.member], instrument_code: l.code, section_name: i.section, brand: i.brand,
      status: l.status, request_date: l.request, decided_by: l.by, decision_date: l.decided, borrow_date: l.borrow, borrow_sign: l.borrow ? l.member : null,
      due_date: l.due, return_date: l.ret, return_sign: l.ret ? l.member : null, remark: l.remark, item_state: s,
      days_overdue: s === 'Overdue' ? daysBetween(l.due, today) : null,
    };
  });
}

/* ---------------------------------------------------------------- the routes */

function token() {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function openSession(st, name, remember, mustChange) {
  const t = token();
  const own = Object.keys(st.sessions).filter((k) => st.sessions[k].name === name); // the oldest first
  own.slice(0, Math.max(0, own.length - MAX_SESSIONS + 1)).forEach((k) => { delete st.sessions[k]; });
  const life = remember ? 30 * 864e5 : 12 * 36e5;
  st.sessions[t] = { name, remember, mustChange, until: Date.now() + life };
  return { token: t, expires: stamp(Date.now() + life) };
}

const plain = (x) => String(x || '').trim().replace(/\s+/g, ' ');

/** What is wrong with the part of the parent or guardian, or null (parent_problem in sql/15). */
function parentProblem(f, student) {
  const name = plain(f.parent_name);
  if (name.length < 2 || name.length > 80 || /[0-9<>]/.test(name)) return 'Type the full name of the parent or guardian.';
  if (name.toUpperCase() === student.toUpperCase()) return 'Type the name of the parent or guardian here, not your own.';
  if (!['Mother', 'Father', 'Guardian'].includes(f.parent_relation)) return 'Choose mother, father or guardian.';
  if (f.parent_signature && !isSigned(f.parent_signature)) return 'That does not look like a signature. Clear it and sign again.';
  return f.parent_agree === '1' ? null : 'The parent or guardian has to tick their box too.';
}
const parentOf = (f) => ({ parent_name: plain(f.parent_name), parent_relation: f.parent_relation, parent_signed_at: stamp(), parent_how: f.parent_signature ? 'Drawn' : 'Typed', parent_signature: f.parent_signature || null });

function handle(st, path, f) {
  const ok = (body, status = 200) => ({ status, body });
  const today = todayMYT();

  if (path === 'auth/login') {
    const email = String(f.email || '').trim().toLowerCase();
    if (!email.includes('@')) return ok({ ok: false, message: 'Email or password is wrong.' }, 401); // so that a key of the lists below is always an email
    const a = st.accounts[email];
    const t = (st.tries[email] ||= { fails: 0, lockedUntil: 0 });
    if (t.lockedUntil > Date.now()) {
      return ok({ ok: false, locked_seconds: Math.ceil((t.lockedUntil - Date.now()) / 1000), message: 'Too many wrong tries. Try again in 1 minute.' }, 423);
    }
    const good = a && (a.temp ? norm(f.password) === a.temp : f.password === a.password);
    if (!good) {
      if (a) a.wrong += 1;
      t.fails += 1;
      if (t.fails >= MAX_TRIES) {
        Object.assign(t, { fails: 0, lockedUntil: Date.now() + LOCK_SECONDS * 1000 });
        return ok({ ok: false, locked_seconds: LOCK_SECONDS, message: 'Too many wrong tries. Try again in 1 minute.' }, 423);
      }
      return ok({ ok: false, message: 'Email or password is wrong.' }, 401);
    }
    if (a.expired) return ok({ ok: false, message: 'Your temporary password has expired. Ask an orchestra teacher for a new one.' }, 410);
    const before = { last_login: a.last, wrong_tries: a.wrong };
    delete st.tries[email];
    Object.assign(a, { last: stamp(), wrong: 0 });
    const s = openSession(st, a.name, f.remember === '1', !!a.temp);
    return ok({ ok: true, ...s, must_change: !!a.temp, ...before, me: me(st, a.name) });
  }

  // Only what is really in the list counts: a token like "constructor" is not a session.
  const s = Object.hasOwn(st.sessions, String(f.token)) ? st.sessions[f.token] : null;
  if (path === 'auth/logout') {
    const whose = f.everywhere === '1' && s ? s.name : null;
    st.sessions = Object.fromEntries(Object.entries(st.sessions).filter(([token, one]) => token !== f.token && one.name !== whose));
    return ok({ ok: true });
  }

  if (!s || s.until < Date.now()) return ok({ ok: false, message: 'Please sign in again.' }, 401);
  const email = emailOf(s.name);
  const a = st.accounts[email];

  if (path === 'auth/change-password') {
    const oldOk = a.temp ? norm(f.old) === a.temp : f.old === a.password;
    if (!oldOk) return ok({ ok: false, message: 'Your old password is wrong.' }, 400);
    const n = String(f.new || '');
    // The same rules as stso_auth.change_password (password.js).
    const why = passwordProblem(n, { email, temp: a.temp || '' });
    if (why) return ok({ ok: false, message: why }, 400);
    a.password = n;
    a.temp = null;
    for (const t of Object.keys(st.sessions)) if (st.sessions[t].name === s.name) delete st.sessions[t];
    const fresh2 = openSession(st, s.name, s.remember, false);
    return ok({ ok: true, ...fresh2, me: me(st, s.name) });
  }

  if (s.mustChange) return ok({ ok: false, must_change: true, message: 'Choose your own password first.' }, 403);

  if (path === 'me/data') {
    const m = me(st, s.name);
    const inst = instruments(st, today, m.committee, s.name);
    const body = { ok: true, me: m, summary: summary(st, inst, m.committee), stock: stock(inst), instruments: inst, school_only: SCHOOL_ONLY, requests: requests(st, s.name, today) };
    if (m.committee) Object.assign(body, { club_items: st.clubs.map(({ code, club }) => ({ code, club })), loans: register(st, today) });
    return ok(body);
  }

  if (path === 'me/request') {
    const codes = [...new Set(String(f.codes || '').split(',').map((c) => c.trim()).filter(Boolean))];
    const fail = (message) => ok({ ok: false, loan_id: null, due_date: null, message }, 400);
    if (!codes.length) return fail('Choose at least one instrument.');
    if (codes.length > LIMIT) return fail(`One request can cover at most ${LIMIT} instruments.`);
    const inst = instruments(st, today, false, s.name);
    for (const c of codes) {
      const i = inst.find((x) => x.code === c);
      if (!i) return fail(`We don't have an instrument called ${c}.`);
      if (i.state !== 'Available') return fail(`${c} is not free right now. Choose another one.`);
      if (SCHOOL_ONLY.includes(i.section)) return fail(`${c} stays at school. ${i.section} is not lent to students.`);
    }
    const waits = st.loans.find((l) => l.member === s.name && l.status === 'Pending');
    if (waits) return fail(`Your request ${waits.id} is still waiting for a teacher. To ask for something else, withdraw it under My Request first.`);
    const due = /^\d{4}-\d{2}$/.test(f.due_month || '') ? monthEnd(`${f.due_month}-01`) : null;
    if (!due || due <= today || due > addMonths(today, 12)) return fail('Choose a return month within the next 12 months.');
    // The agreement and the signature (stso_sign.sign_request in sql/15).
    if (f.terms !== TERMS.version) return fail('This page is out of date. Refresh it, then sign and send your request again.');
    if (f.agree !== '1') return fail('Tick the box to agree to the loan agreement first.');
    if (f.signature ? !isSigned(f.signature) : plain(f.typed_name).toUpperCase() !== s.name.toUpperCase()) {
      return fail(f.signature || !f.typed_name ? 'Sign in the box first.' : 'Type your full name exactly as it is on the slip.');
    }
    const wrong = f.parent === 'now' && parentProblem(f, s.name);
    if (wrong) return fail(wrong);
    const id = Math.max(...st.loans.map((l) => l.id)) + 1;
    const remark = String(f.remark || '').trim().slice(0, 200) || null;
    st.signed[id] = {
      by: { signed_name: s.name, signed_at: stamp(), how: f.signature ? 'Drawn' : 'Typed', signature: f.signature || null }, due,
      adult: f.parent === 'adult', parent: f.parent === 'now' ? parentOf(f) : null,
      items: codes.map((c) => ({ instrument_code: c, price_rm: byCode[c].price, condition: byCode[c].condition })),
    };
    for (const c of codes) st.loans.push({ id, member: s.name, code: c, status: 'Pending', request: today, decided: null, by: null, borrow: null, due, ret: null, remark, paid: false, proof: null });
    return ok({ ok: true, loan_id: id, due_date: due, signed: true, message: null }, 201);
  }

  if (path === 'me/withdraw') {
    const id = Number(f.loan_id);
    const l = st.loans.find((x) => x.id === id && x.member === s.name);
    if (!l) return ok({ ok: false, message: 'You have no request with that number.' }, 404);
    if (l.status !== 'Pending') {
      return ok({ ok: false, message: l.status === 'Approved' ? `A teacher has already approved request ${id}. If you do not need it any more, tell an orchestra teacher.`
        : l.status === 'Rejected' ? `A teacher has already turned down request ${id}, so there is nothing to withdraw.` : `Request ${id} is closed, so there is nothing to withdraw.` }, 400);
    }
    const day = (st.withdrawn ||= {})[s.name];
    if (day && day.on === today && day.n >= MAX_WITHDRAWALS) {
      return ok({ ok: false, message: `You have withdrawn ${MAX_WITHDRAWALS} requests today, and that is the most for one day. Ask an orchestra teacher to turn this one down.` }, 400);
    }
    st.withdrawn[s.name] = { on: today, n: day && day.on === today ? day.n + 1 : 1 };
    st.loans = st.loans.filter((x) => x.id !== id);
    delete st.signed[id];
    return ok({ ok: true });
  }

  if (path === 'me/signature') {
    const id = Number(f.loan_id);
    if (!st.loans.some((l) => l.id === id && l.member === s.name)) return ok({ ok: false, message: 'You have no request with that number.' }, 404);
    return ok({ ok: true, ...slipOf(st, id), message: null });
  }

  if (path === 'me/parent-signature') {
    const id = Number(f.loan_id);
    const l = st.loans.find((x) => x.id === id && x.member === s.name);
    const no = (message, status = 400) => ok({ ok: false, loan_id: null, message }, status);
    if (!l) return ok({ ok: false, message: 'You have no request with that number.' }, 404);
    const a = st.signed[id];
    if (!a) return no('This request was not signed on the website. Print the slip and sign it by hand.');
    if (a.parent) return no('A parent or guardian has already signed this request.');
    if (l.status !== 'Pending' && l.status !== 'Approved') return no('This request is over, so nobody has to sign it any more.');
    if (f.terms !== TERMS.version) return no('This page is out of date. Refresh it, then sign again.');
    const wrong = parentProblem(f, s.name);
    if (wrong) return no(wrong);
    a.parent = parentOf(f);
    return ok({ ok: true, loan_id: id, message: null });
  }

  if (path === 'me/payment-proof') {
    const id = Number(f.loan_id);
    const items = st.loans.filter((l) => l.id === id && l.member === s.name);
    if (!items.length || items[0].status !== 'Approved') return ok({ ok: false, message: 'This request has no fee to pay yet.' }, 400);
    if (items[0].paid) return ok({ ok: false, message: 'This fee is already paid.' }, 400);
    if (items[0].proof === 'Submitted') return ok({ ok: false, message: 'A receipt for this request is already waiting for a teacher.' }, 400);
    if (!String(f.receipt_data || '').startsWith('data:image/jpeg;base64,')) return ok({ ok: false, message: 'Could not accept this receipt. Please choose a JPG or PNG screenshot.' }, 400);
    items.forEach((l) => { l.proof = 'Submitted'; });
    st.receipts[id] = { status: 'Submitted', amount_rm: feeOf(st, id), reference: String(f.reference_note || '').trim() || null, sent_at: stamp().slice(0, 16).replace('T', ' '), image: f.receipt_data };
    return ok({ ok: true, message: 'Receipt sent for review.' });
  }

  return ok({ ok: false, message: 'Unknown route' }, 404);
}

/** The demo's answer to a form POST: { status, body }, after a short pause like a real network. */
export async function demoPost(path, fields) {
  await new Promise((r) => { setTimeout(r, 120 + Math.random() * 280); });
  const f = Object.fromEntries(Object.entries(fields || {}).map(([k, v]) => [k, v == null ? '' : String(v)]));
  const st = load();
  const res = handle(st, path, f);
  save(st);
  return res;
}

/* ---------------------------------------------------------------- playing the teacher */

const plural = (n, word) => `${word}${n > 1 ? 's' : ''}`;

/** Moves the signed-in student's newest open request one step on, as a teacher would. Returns what happened. */
export function teacherStep() {
  const cur = session.current;
  const name = cur && cur.me && cur.me.name;
  if (!name) return 'Sign in first, then try the teacher’s next step.';
  const st = load();
  const today = todayMYT();
  const mine = st.loans.filter((l) => l.member === name).sort(newestFirst);
  for (const id of [...new Set(mine.map((l) => l.id))]) {
    const items = mine.filter((l) => l.id === id);
    const first = items[0];
    let said = null;
    if (first.status === 'Pending') {
      const holding = st.loans.filter((l) => l.member === name && l.status === 'Approved' && !l.ret).length;
      const gone = items.find((l) => openLoanFor(st, l.code));
      if (gone) {
        items.forEach((l) => { l.status = 'Rejected'; l.decided = today; l.by = TEACHER; l.remark = `${gone.code} went to somebody else who asked for it.`; });
        said = `A teacher could not approve request ${id}: somebody else has ${gone.code} now.`;
      } else if (holding + items.length > LIMIT) {
        items.forEach((l) => { l.status = 'Rejected'; l.decided = today; l.by = TEACHER; l.remark = `You would hold more than ${LIMIT} instruments. Return one first.`; });
        said = `A teacher could not approve request ${id}: you would hold more than ${LIMIT} instruments.`;
      } else {
        items.forEach((l) => { l.status = 'Approved'; l.decided = today; l.by = TEACHER; });
        st.approved[id] = { teacher_name: TEACHER, teacher_signed_at: stamp(), teacher_how: 'Drawn' };
        said = `A teacher approved request ${id} and signed the slip.`;
      }
    } else if (first.proof === 'Submitted') {
      items.forEach((l) => { l.paid = true; l.paidOn = today; l.proof = 'Verified'; });
      Object.assign(st.receipts[id], { status: 'Verified', checked_by: TEACHER, checked_at: stamp().slice(0, 16).replace('T', ' ') });
      said = `A teacher checked your receipt for request ${id}. The fee is paid.`;
    } else if (first.status === 'Approved') {
      const toGive = items.filter((l) => !l.borrow);
      const out = items.filter((l) => l.borrow && !l.ret);
      if (toGive.length) {
        const paper = needsParent(st, toGive[0]) ? ' A parent or guardian had signed the printed slip.' : '';
        toGive.forEach((l) => { l.borrow = today; });
        said = `You collected the ${plural(toGive.length, 'instrument')} for request ${id}.${paper}`;
      } else if (out.length) {
        out.forEach((l) => { l.ret = today; });
        items.forEach((l) => { l.status = 'Closed'; });
        said = `You returned the ${plural(out.length, 'instrument')} for request ${id}. A teacher checked ${out.length > 1 ? 'them' : 'it'} in.`;
      }
    }
    if (said) { save(st); return said; }
  }
  return 'Nothing to move on. Send a request from Borrow first.';
}

/** Starts the demo again from the sample data, signed out. */
export async function resetDemo() {
  try { localStorage.removeItem(KEY); } catch { /* blocked */ }
  await signOut();
}

/** The strip at the top of every demo page. */
export function mountBanner() {
  if (document.getElementById('demo-bar')) return;
  const bar = document.createElement('div');
  bar.id = 'demo-bar';
  bar.className = 'demo-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Demo mode');
  bar.innerHTML = `<p class="demo-what"><b>Demo</b><span>Made-up data, kept in this browser only. Nothing reaches the school.</span></p>
    <div class="demo-actions">
      <button type="button" class="btn small" data-demo="step">Teacher’s next step</button>
      <button type="button" class="btn small ghost" data-demo="reset">Reset demo</button>
    </div>`;
  const skip = document.querySelector('.skip-link');
  if (skip) skip.after(bar); else document.body.prepend(bar);
  bar.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-demo]');
    if (!b) return;
    if (b.dataset.demo === 'step') {
      toast(teacherStep());
      if (session.current) loadData();
    }
    if (b.dataset.demo === 'reset') {
      await resetDemo();
      toast('Demo reset. Everything is back to the start.');
    }
  });
}
