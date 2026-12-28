// The browser tests run on pretend databases (tests/teachers/mock-store.js, mock-guard.js,
// mock-mail.js, mock-lists.js and web/js/demo.js). This compares their answers with what the real database gave: the lines
// starting with JSON in the output of ajax_tests.sql, guard_tests.sql and mail_tests.sql. A pretend answer
// may leave something out, but whatever it gives must also come from the real one,
// under the same name, of the same kind and with dates written the same way.
//
//   node tests/oracle/shapes.mjs <output of ajax_tests.sql> <output of guard_tests.sql> <output of mail_tests.sql>
import { readFileSync } from 'node:fs';

const kind = (v) => {
  if (Array.isArray(v)) return 'list';
  if (typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v)) return `date like ${v.replace(/\d/g, '9')}`;
  return typeof v;
};
/** Adds every key of an answer to a Map: '.items[].code' → the kinds of value seen there. */
function collect(value, into, at = '') {
  if (Array.isArray(value)) value.forEach((x) => collect(x, into, `${at}[]`));
  else if (value && typeof value === 'object') {
    for (const [key, x] of Object.entries(value)) {
      if (x === null) continue; // an empty value is left out by the real one
      const path = `${at}.${key}`;
      if (!into.has(path)) into.set(path, new Set());
      into.get(path).add(kind(x));
      collect(x, into, path);
    }
  }
  return into;
}

const real = new Map();
const pretend = new Map();
// These answer with the same thing: an instrument's card (stso_store.write_item), a slip (stso_sign.write_slip),
// what clubs have now (stso_clubs.write_open).
const SAME = { store_damage: 'store_find', store_fixed: 'store_find', 'me/signature': 'sign_view', club_now: 'club_list' };
const note = (all, name, answer) => {
  const job = SAME[name] || name;
  collect(answer, all.get(job) || all.set(job, new Map()).get(job));
};

for (const file of process.argv.slice(2)) {
  for (const [, job, , json] of readFileSync(file, 'utf8').matchAll(/^JSON (\S+)( [a-z ]+)? (\{.*\})\s*$/gm)) note(real, job, JSON.parse(json));
}

// The teachers' page: the same steps as in ajax_tests.sql.
const { store } = await import('../teachers/mock-store.js');
const ask = (x01, rest = {}) => { const a = store({ x01, ...rest }); note(pretend, x01, a); return a; };
ask('sign_list');
ask('sign_view', { x02: 41 });
ask('sign_view', { x02: 42 });
ask('sign_view', { x02: 7 }); // not signed on the website
ask('sign_view', { x02: 30 }); // paid, with the receipt
ask('sign_view', { x02: 36 }); // a receipt that waits
ask('sign_find');
ask('sign_approve', { x02: 41, x04: 'M20 200L60 40L90 180L140 60L200 170L260 80' });
ask('sign_view', { x02: 41 });
ask('uncollected', { x02: 38 });
ask('sign_view', { x02: 37 }); // signed for, and nobody came for it
ask('sign_find');
ask('proof_list');
ask('store_codes');
for (const x03 of ['Violin-7', 'Flute-2', 'Trumpet-1', 'Violin-1', 'Cello-2']) ask('store_find', { x03 });
ask('store_damage', { x03: 'Violin-1', x04: 'Crack near the bridge' });
ask('store_repairs');
ask('store_fixed', { x03: 'Violin-1', x04: 'Glued', x06: 'Good', x07: '45.50' });
const { check } = ask('store_check_start');
ask('store_check_tick', { x02: check.check_id, x03: 'Violin-1', x04: '1' });
ask('store_check');
ask('store_check_finish', { x02: check.check_id });
ask('store_check_view', { x02: check.check_id });
ask('store_check');
ask('club_list');
ask('club_free');
const INK = 'M10 120L40 60L80 150L120 70L160 140L220 90L300 130';
const today = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
const lent = ask('club_lend', { x03: 'Percussion-1,DoubleBass-1', x04: INK, x09: INK,
  x08: JSON.stringify({ club: 'Scouts', person: 'Lee Chee Keong', purpose: 'Camp fire', from: today, until: today }) });
if (!lent.ok) throw new Error(`The practice page refused a club loan: ${lent.message}`);
ask('club_until', { x02: lent.club_loan_id, x06: today });
ask('store_find', { x03: 'Percussion-1' });
ask('club_back', { x02: lent.club_loan_id, x08: JSON.stringify([{ code: 'Percussion-1', condition: 'Damaged', note: 'Dent in the bowl' }]) });
ask('club_now');
for (const x02 of [lent.club_loan_id, 3, 2]) ask('club_slip', { x02 }); // half back, signed with a typed name, all back
ask('store_find', { x03: 'Percussion-1' });
ask('club_sections', { x03: '1,2' });
ask('asset_note', { x03: 'Violin-1', x04: 'Gift' });
ask('asset_list');

// The second step of signing in: the same steps as in guard_tests.sql.
const { guard, resetGuard, totp, stepNow, PRACTICE } = await import('../teachers/mock-guard.js');
const pass = (x01, rest = {}) => { const a = guard({ x01, ...rest }); note(pretend, x01, a); return a; };
resetGuard('?guard=start');
pass('guard_state');
pass('guard_start', { x04: 'AAAA-AAAA' });
pass('guard_start', { x04: PRACTICE.start });
const { codes } = pass('guard_codes');
const { device } = pass('guard_code', { x04: codes.shift(), x06: '1', x07: 'Firefox on Windows' });
if (!device) throw new Error('The practice page did not remember the computer.');
pass('guard_me');
pass('guard_people');
pass('guard_give', { x02: '2', x03: codes.shift() });
pass('guard_people');
const { key } = pass('guard_app_new', { x03: codes.shift() });
pass('guard_app_ok', { x04: '12345' });
pass('guard_app_ok', { x04: totp(key, stepNow()) });
pass('guard_off', { x02: '2', x03: codes.shift() });
pass('guard_log');
pass('guard_errors');
pass('guard_forget');
resetGuard('?guard=code');
pass('guard_state');
pass('guard_device', { x04: 'F'.repeat(64) });

// Emails: the same steps as in mail_tests.sql.
const { mail } = await import('../teachers/mock-mail.js');
const post = (x01, rest = {}) => { const a = mail({ x01, ...rest }); note(pretend, x01, a); return a; };
const failed = post('mail_list').items.find((m) => m.state === 'failed');
post('mail_look', { x03: 'approved' });
post('mail_test', { x03: 'approved' });
post('mail_again', { x02: failed.mail_id });
post('mail_save', { x03: 'orchestra@school.example.my', x04: 'STSO', x06: 'office@school.example.my' });
post('mail_off');
post('mail_on');
post('mail_list');

// Add a list: the same steps as in ajax_tests.sql.
const { lists } = await import('../teachers/mock-lists.js');
const pupils = [{ member_id: 1, name: 'Lim Jia Hui', class_name: '5 Bestari', section: 'Violin' }];
const x03 = '["Test Satu","1 Test","Violin"],["Lim Jia Hui","5 Bestari","Cello"],["Lim Jia Hui","1 Test","Violin"],["","1 Test","Violin"]';
for (const d of [{ x01: 'list_start' }, { x01: 'list_check', x02: 'students', x03, x06: '4' }, { x01: 'list_save', x02: 'students', x03, x04: '1', x06: '4' }]) {
  const answer = lists(d, pupils);
  if (!answer.ok) throw new Error(`The practice page did not take the list: ${answer.message}`);
  note(pretend, d.x01, answer);
}

// The students' website: the demo, and the samples that the other tests use.
const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
globalThis.sessionStorage = globalThis.localStorage;
const { demoPost, teacherStep } = await import('../../web/js/demo.js');
const { session } = await import('../../web/js/api.js');
const { TERMS } = await import('../../web/js/agreement.js');
const PARENT = { parent_name: 'Chan Siew Ling', parent_relation: 'Mother', parent_signature: INK, parent_agree: '1' };
for (const [email, parent] of [['m-1004@moe-dl.edu.my', { parent: 'later' }], ['m-1001@moe-dl.edu.my', { parent: 'now', ...PARENT }]]) {
  const { body: { token, me } } = await demoPost('auth/login', { email, password: 'Bow-and-Strings' });
  session.save({ token, me });
  const { body: data } = await demoPost('me/data', { token });
  note(pretend, 'me/data', data);
  const waits = data.requests.find((r) => r.item_state === 'Pending');
  if (waits) note(pretend, 'me/withdraw', (await demoPost('me/withdraw', { token, loan_id: waits.loan_id })).body); // one at a time
  const code = data.instruments.find((i) => i.state === 'Available' && !data.school_only.includes(i.section)).code;
  const [year, month] = data.summary.as_of.split('-').map(Number);
  const soon = new Date(Date.UTC(year, month + 1)).toISOString().slice(0, 7); // two months from now, in every month of the year
  const { body: sent } = await demoPost('me/request', { token, codes: code, due_month: soon,
    terms: TERMS.version, agree: '1', signature: INK, ...parent });
  if (!sent.ok) throw new Error(`The demo refused a request: ${sent.message}`);
  note(pretend, 'me/request', sent);
  const slip = async () => note(pretend, 'me/signature', (await demoPost('me/signature', { token, loan_id: sent.loan_id })).body);
  await slip();
  if (parent.parent === 'later') { // the parent signs a day later
    note(pretend, 'me/data', (await demoPost('me/data', { token })).body);
    note(pretend, 'me/parent-signature', (await demoPost('me/parent-signature', { token, loan_id: sent.loan_id, terms: TERMS.version, ...PARENT })).body);
    await slip();
  }
  if (parent.parent !== 'later') continue; // she has two instruments already: no teacher approves a third
  const said = teacherStep();
  if (!said.includes(`approved request ${sent.loan_id}`)) throw new Error(`The demo teacher did not approve request ${sent.loan_id}: ${said}`);
  await demoPost('me/payment-proof', { token, loan_id: sent.loan_id, receipt_data: 'data:image/jpeg;base64,/9j/' });
  await slip(); // a receipt that waits
  teacherStep();
  await slip(); // and one that a teacher has checked
}
for (const f of ['member', 'committee']) {
  const { note: about, ...data } = JSON.parse(readFileSync(new URL(`../fixtures/me-data-${f}.json`, import.meta.url), 'utf8'));
  note(pretend, 'me/data', data);
}

let bad = 0;
for (const [job, keys] of pretend) {
  if (!real.has(job)) { bad += 1; console.log(`FAIL  ${job}: the real database was not asked`); continue; }
  const wrong = [];
  for (const [path, kinds] of keys) {
    const known = real.get(job).get(path);
    if (!known) wrong.push(`${path} never comes from the real database`);
    else for (const k of kinds) if (!known.has(k)) wrong.push(`${path} is ${k}, but really ${[...known].join(' or ')}`);
  }
  const extra = [...real.get(job).keys()].filter((p) => !keys.has(p));
  bad += wrong.length;
  console.log(wrong.length ? `FAIL  ${job}: ${wrong.join('; ')}` : `PASS  ${job}: ${keys.size} keys as in the real database`);
  if (extra.length) console.log(`      only the real one gives ${extra.join(', ')}`);
}
if (bad) { console.log(`${bad} differences between the real and the pretend databases.`); process.exit(1); }
