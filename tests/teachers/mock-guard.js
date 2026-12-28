/* The second step of signing in, for the teachers' practice page: the jobs guard_* of
   sql/22_teacher_sign_in.sql with the same rules and the same words (docs/TEACHER_SIGN_IN.md).
   The numbers of a real authenticator app work here too: scan the square with your phone.
   Everybody is in from the start. These addresses show the step itself:
     ?guard=start    a teacher who signs in for the first time
     ?guard=code     a teacher with a printed page
     ?guard=phone    a teacher with a phone
     ?guard=blocked  after 15 wrong codes in a row
   Made-up names only. */
import { TEACHERS, LOANS } from './mock-store.js';

const ME = 1;
/** Codes for trying it out. The yellow bar of the practice page shows them. */
export const PRACTICE = { start: 'STAR-T234', page: ['PAGE-A234', 'PAGE-B345', 'PAGE-C456', 'PAGE-D567', 'PAGE-E678', 'PAGE-F789'], key: 'STSOPRACTICEKEYFORTHETEACHERSAPP' };
const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const random = (n, from = A) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => from[x % from.length]).join('');
const newCode = () => { const c = random(8); return /[A-Z]/.test(c) ? `${c.slice(0, 4)}-${c.slice(4)}` : newCode(); };
const tidy = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40);
const stamp = (ms = Date.now()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
const DAY = 864e5;

/* ---------- RFC 6238, without waiting for crypto.subtle: the answers here are given at once ---------- */
function sha1(bytes) {
  const words = [];
  const size = bytes.length;
  const all = [...bytes, 0x80];
  while (all.length % 64 !== 56) all.push(0);
  for (let i = 7; i >= 0; i -= 1) all.push(Math.floor((size * 8) / 2 ** (8 * i)) & 255);
  const roll = (x, n) => ((x << n) | (x >>> (32 - n))) >>> 0;
  let h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  for (let at = 0; at < all.length; at += 64) {
    for (let i = 0; i < 16; i += 1) words[i] = ((all[at + i * 4] << 24) | (all[at + i * 4 + 1] << 16) | (all[at + i * 4 + 2] << 8) | all[at + i * 4 + 3]) >>> 0;
    for (let i = 16; i < 80; i += 1) words[i] = roll(words[i - 3] ^ words[i - 8] ^ words[i - 14] ^ words[i - 16], 1);
    let [a, b, c, d, e] = h;
    for (let i = 0; i < 80; i += 1) {
      const [f, k] = i < 20 ? [(b & c) | (~b & d), 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1] : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6];
      [a, b, c, d, e] = [(roll(a, 5) + (f >>> 0) + e + k + words[i]) >>> 0, a, roll(b, 30), c, d];
    }
    h = [a, b, c, d, e].map((x, i) => (x + h[i]) >>> 0);
  }
  return h.flatMap((x) => [x >>> 24, (x >>> 16) & 255, (x >>> 8) & 255, x & 255]);
}
function hmac(key, text) {
  const block = [...key, ...new Array(64 - key.length).fill(0)];
  return sha1([...block.map((b) => b ^ 0x5c), ...sha1([...block.map((b) => b ^ 0x36), ...text])]);
}
function fromBase32(text) {
  const bits = [...text].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  return bits.match(/.{8}/g).map((b) => parseInt(b, 2));
}
export const stepNow = () => Math.floor(Date.now() / 30000);
/** The six numbers that a phone shows for this key. */
export function totp(key, step = stepNow()) {
  const mac = hmac(fromBase32(key), Array.from({ length: 8 }, (_, i) => Math.floor(step / 256 ** (7 - i)) & 255));
  const at = mac[19] & 15;
  return String((((mac[at] & 127) << 24) | (mac[at + 1] << 16) | (mac[at + 2] << 8) | mac[at + 3]) % 1e6).padStart(6, '0');
}

/* ---------- what the tables hold ---------- */
const ago = (days, time) => `${stamp(Date.now() - days * DAY).slice(0, 10)} ${time}`;
const fresh = () => ({
  state: 'in',        // of this browser: start, setup, code or in
  me: { app: null, newKey: null, step: 0, codes: PRACTICE.page.map((code) => ({ code, used: false })), ready: true, failed: 0, row: 0, locks: 0, until: 0, last_in: ago(1, '08:15'), last_from: 'Firefox on Windows', wrong: 0,
    devices: [{ label: 'Firefox on Windows', added: ago(12, '09:02'), used: ago(1, '08:15'), until: stamp(Date.now() + 29 * DAY).slice(0, 10), key: null, old: null },
      { label: 'Chrome on Android', added: ago(9, '16:40'), used: ago(6, '10:21'), until: stamp(Date.now() + 24 * DAY).slice(0, 10), key: null, old: null }] },
  others: { 2: { state: 'ready', app: 1, last_in: ago(2, '13:05') }, 3: { state: 'none' } },
  starts: {},
  log: [],
  errors: [{ id: 3, at: ago(4, '14:20'), place: 'store_find', words: 'ORA-00060: deadlock detected while waiting for resource' }],
});
let now = fresh();
let nextId = 1;
const line = (at, kind, what, more = {}) => now.log.push({ id: nextId++, at, kind, what, who: TEACHERS[ME], ...more });

/** The days before today, out of the pretend loans. */
function past() {
  const lines = [];
  for (const l of LOANS) {
    const about = { loan_id: l.loan, person: l.name };
    if (l.decided && l.status !== 'Rejected') lines.push([`${l.decided} 10:05`, 'job', l.signed ? 'sign_approve' : 'approve', { ...about, who: l.by }]);
    if (l.borrow) lines.push([`${l.borrow} 10:20`, 'job', 'handover', { ...about, codes: l.code }]);
    if (l.ret) lines.push([`${l.ret} 13:40`, 'job', 'return', { ...about, codes: l.code, who: l.returned_to }]);
    if (l.status === 'Closed' && !l.borrow) lines.push([ago(4, '12:25'), 'job', 'uncollected', { ...about, codes: l.code }]);
  }
  lines.push([ago(12, '09:01'), 'sign', 'in_start'], [ago(12, '09:02'), 'sign', 'codes_new'], [ago(12, '09:02'), 'sign', 'in_code', { detail: 'Firefox on Windows' }],
    [ago(9, '16:40'), 'sign', 'in_code', { detail: 'Chrome on Android' }], [ago(8, '08:55'), 'sign', 'give_start', { detail: TEACHERS[2] }],
    [ago(7, '12:10'), 'sign', 'app_set', { who: TEACHERS[2] }], [ago(3, '11:12'), 'record', 'row_change', { detail: 'member 6: class_name, phone_no', person: 'Koh Jun Wei' }],
    [ago(2, '21:47'), 'sign', 'locked', { who: TEACHERS[2] }], [ago(2, '13:05'), 'sign', 'in_device', { who: TEACHERS[2], detail: 'Chrome on Windows' }],
    [ago(1, '08:15'), 'sign', 'in_device', { detail: 'Firefox on Windows' }], [ago(1, '15:30'), 'sign', 'student_locked', { who: null, person: 'Koh Jun Wei' }],
    [ago(1, '17:52'), 'job', 'withdraw', { who: null, person: 'Wong Jia Le', loan_id: 40, codes: 'Flute-3,Violin-9' }]);
  lines.filter(([at]) => at < stamp()).sort((a, b) => (a[0] < b[0] ? -1 : 1)).forEach((l) => line(...l));
}

/** Starts again, as the address says. */
export function resetGuard(search = '') {
  now = fresh();
  nextId = 1;
  past();
  const how = /[?&]guard=(\w+)/.exec(search)?.[1];
  if (!how) return;
  now.state = how === 'start' ? 'start' : 'code';
  if (how === 'start') Object.assign(now.me, { ready: false, codes: [], devices: [], last_in: null, last_from: null });
  if (how === 'phone') Object.assign(now.me, { app: PRACTICE.key });
  if (how === 'blocked') Object.assign(now.me, { row: 15 });
  if (how === 'start' || how === 'blocked') now.starts[ME] = { code: PRACTICE.start, until: Date.now() + 7 * DAY };
}
resetGuard();
export const keepGuard = () => ({ now, nextId });
export const bringGuardBack = (old) => { if (old?.now?.me) { ({ now, nextId } = old); } };
export const guardState = () => (now.state === 'code' && now.me.row >= 15 ? 'start' : now.state);

/* ---------- the rules ---------- */
const WRONG = 'That code is not right. Check it and try again.';
const BLOCKED = 'Too many wrong codes in a row. Ask another teacher for a new start code. They find it under Teachers\u2019 sign-in.';
const USED = 'That code was used already. Take the next one.';
const FORGOT = 'This computer is not remembered any more. Type a code.';
const waitWords = (until) => { const m = Math.ceil((until - Date.now()) / 60000); return `Too many wrong tries. Try again in ${m === 1 ? '1 minute' : `${m} minutes`}.`; };

function countWrong() {
  const { me } = now;
  me.row += 1;
  if (me.row === 15 && me.ready) { me.failed = 0; me.until = 0; line(stamp(), 'sign', 'blocked'); return BLOCKED; }
  me.failed += 1;
  if (me.failed >= 5) {
    me.locks += 1;
    me.failed = 0;
    me.until = Date.now() + (me.locks > 1 ? 60 : 15) * 60000;
    line(stamp(), 'sign', 'locked');
    return waitWords(me.until);
  }
  return me.failed === 4 ? `${WRONG} One more wrong code, and you have to wait ${me.locks ? 60 : 15} minutes.` : WRONG;
}
/** Uses up a code. Gives the words when it was wrong. */
function check(typed) {
  const { me } = now;
  const code = tidy(typed);
  if (me.row >= 15) return BLOCKED;
  if (me.until > Date.now()) return waitWords(me.until);
  if (!code) return 'Type a code.';
  if (me.app && /^\d{6}$/.test(code)) {
    for (let s = stepNow() - 1; s <= stepNow() + 1; s += 1) {
      if (totp(me.app, s) !== code) continue;
      if (s <= me.step) return 'That code was used already. Wait until your phone shows the next one.';
      me.step = s;
      return null;
    }
  }
  const own = me.codes.find((c) => tidy(c.code) === code);
  if (own && !own.used) { own.used = true; return null; }
  return own ? USED : countWrong();
}
function letIn(how, label) {
  const { me } = now;
  Object.assign(me, { ready: true, last_in: stamp(), last_from: label || null, failed: 0, row: 0, until: 0 });
  now.state = 'in';
  line(stamp(), 'sign', how, label ? { detail: label } : {});
}
function newCodes(n) {
  now.me.codes = Array.from({ length: n }, () => ({ code: newCode(), used: false }));
  line(stamp(), 'sign', 'codes_new');
  return now.me.codes.map((c) => c.code);
}
const READS = /^(todo_summary|proof_(list|image)|login_list|sign_(list|view|find)|store_(codes|find|repairs|check|check_view|check_tick)|club_(now|list|free|slip)|asset_list|mail_(list|look)|list_(start|check))$/;

/** Writes a job in the log when it changed something. about: the student of a login job. */
export function noted(d, answer, about) {
  if (!answer?.ok || READS.test(d.x01) || d.x01.startsWith('guard_')) return;
  const loan = /^(approve|reject|handover|uncollected|paid|return|sign_approve|proof_verify|proof_reject)$/.test(d.x01) && Number(d.x02);
  line(stamp(), 'job', d.x01, { ...(loan ? { loan_id: loan, person: LOANS.find((l) => l.loan === loan)?.name } : {}), ...(about ? { person: about } : {}),
    ...(/^(handover|return|store_damage|store_fixed|club_lend|asset_note)$/.test(d.x01) && d.x03 ? { codes: d.x03 } : {}),
    ...(d.x01 === 'uncollected' ? { codes: answer.message.replace(/ (is|are) no longer.*/, '').replace(' and ', ',') } : {}), // the page does not send them
    ...(/^club_/.test(d.x01) && Number(d.x02) ? { detail: `club loan ${d.x02}` } : {}),
    ...(d.x01 === 'list_save' ? { detail: `${d.x04} ${d.x02}` } : {}) });
}

/** One job. Gives the answer, or undefined when the job is for somebody else and the step was done. */
export function guard(d) {
  const { me } = now;
  const job = d.x01;
  const before = { last_in: me.last_in, last_from: me.last_from, wrong: me.row };
  const state = guardState();
  if (!job.startsWith('guard_')) return state === 'in' ? undefined : { ok: false, guard: state, message: 'Type your sign-in code first.' };
  const label = String(d.x07 || '').replace(/[^A-Za-z0-9 ._()-]/g, '').slice(0, 60);
  const more = {};
  let error = null;
  let said = null;
  const refuse = (message) => ({ ok: false, ...(guardState() !== 'in' && message.startsWith('Type your sign-in') ? { guard: guardState() } : {}), message });
  const needIn = () => state === 'in';
  const mustBeIn = 'Type your sign-in code first.';
  switch (job) {
    case 'guard_state': break;
    case 'guard_start': {
      const code = tidy(d.x04);
      if (me.until > Date.now()) { error = waitWords(me.until); break; }
      if (!code) { error = 'Type your start code.'; break; }
      const whose = Object.keys(now.starts).find((id) => tidy(now.starts[id].code) === code && now.starts[id].until > Date.now());
      if (!whose) error = countWrong();
      else if (Number(whose) !== ME) error = `This account belongs to ${TEACHERS[ME]}. Sign out, and sign in with your own account to use that code.`;
      else {
        Object.assign(me, { app: null, newKey: null, step: 0, codes: [], devices: [], ready: false, failed: 0, row: 0, locks: 0, until: 0 });
        now.state = 'setup';
        line(stamp(), 'sign', 'in_start');
      }
      break;
    }
    case 'guard_device': {
      if (state === 'in') break;
      const own = me.devices.find((x) => x.key && x.key === d.x04);
      const old = me.devices.find((x) => x.old && x.old === d.x04);
      if (own) {
        Object.assign(own, { old: own.key, key: random(64, '0123456789ABCDEF'), used: stamp(), swapped: Date.now() });
        more.device = own.key;
        letIn('in_device', label);
      } else if (old && Date.now() - old.swapped < 60000) letIn('in_device', label);
      else {
        error = FORGOT;
        if (old) { me.devices.splice(me.devices.indexOf(old), 1); line(stamp(), 'sign', 'device_old'); }
      }
      break;
    }
    case 'guard_code': {
      if (state === 'in') break;
      if (state === 'start' && !me.ready) { error = 'Type your start code first.'; break; }
      error = check(d.x04);
      if (error) break;
      delete now.starts[ME];
      letIn('in_code', label);
      if (d.x06 === '1') {
        more.device = random(64, '0123456789ABCDEF');
        me.devices.unshift({ label, added: stamp(), used: stamp(), until: stamp(Date.now() + 30 * DAY).slice(0, 10), key: more.device, old: null });
      }
      break;
    }
    case 'guard_app_new':
      if (state !== 'setup') { if (!needIn()) return refuse(mustBeIn); error = check(d.x03); }
      if (!error) { me.newKey = random(32, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'); more.key = me.newKey; }
      break;
    case 'guard_app_ok': {
      if (state !== 'setup' && !needIn()) return refuse(mustBeIn);
      if (!me.newKey) { error = 'Start again: scan the square with your phone first.'; break; }
      const step = [stepNow() - 1, stepNow(), stepNow() + 1].find((s) => totp(me.newKey, s) === tidy(d.x04));
      if (step === undefined) { error = 'Those 6 numbers do not match. Type the ones your phone shows now. If it goes on, check that the phone sets its clock by itself.'; break; }
      Object.assign(me, { app: me.newKey, newKey: null, step });
      line(stamp(), 'sign', 'app_set');
      if (state === 'setup') { more.codes = newCodes(10); delete now.starts[ME]; letIn('in_code', label); } else said = 'Your phone is connected. Use its codes from now on.';
      break;
    }
    case 'guard_codes':
      if (state !== 'setup') { if (!needIn()) return refuse(mustBeIn); error = check(d.x03); }
      if (!error) more.codes = newCodes(me.app ? 10 : 20);
      break;
    case 'guard_forget':
      if (!needIn()) return refuse(mustBeIn);
      me.devices = [];
      line(stamp(), 'sign', 'forget');
      said = 'Done. Every computer asks for a code the next time, this one too.';
      break;
    case 'guard_give': case 'guard_off': {
      if (!needIn()) return refuse(mustBeIn);
      const id = Number(d.x02);
      if (job === 'guard_off' && id === ME) return refuse('You cannot turn off your own sign-in. Another teacher can.');
      error = check(d.x03);
      if (error) break;
      if (job === 'guard_off') {
        delete now.starts[id];
        now.others[id] = { state: 'none' };
        said = `${TEACHERS[id] || 'That teacher'} is signed out and needs a new start code to come back.`;
        line(stamp(), 'sign', 'turn_off', { detail: TEACHERS[id] });
      } else {
        if (!TEACHERS[id]) return refuse('That teacher is not on the Teachers list. Refresh the list.');
        now.starts[id] = { code: newCode(), until: Date.now() + 7 * DAY };
        Object.assign(more, { start_code: now.starts[id].code, start_for: TEACHERS[id], expires: stamp(now.starts[id].until) });
        line(stamp(), 'sign', 'give_start', { detail: TEACHERS[id] });
      }
      if (!error) Object.assign(me, { failed: 0, row: 0 });
      break;
    }
    case 'guard_me':
      if (!needIn()) return refuse(mustBeIn);
      more.account = 'TAN.MEILING@STSO.EXAMPLE.COM';
      more.devices = me.devices.map(({ label: l, added, used, until }) => ({ label: l, added, used, until }));
      break;
    case 'guard_people':
      if (!needIn()) return refuse(mustBeIn);
      more.items = Object.entries(TEACHERS).map(([id, name]) => {
        const own = Number(id) === ME;
        const p = own ? { state: 'ready', app: me.app ? 1 : null, last_in: me.last_in } : now.others[id];
        const start = now.starts[id]?.until > Date.now() ? stamp(now.starts[id].until) : null;
        return { teacher_id: Number(id), name, account: p.state === 'none' ? null : own ? 'TAN.MEILING@STSO.EXAMPLE.COM' : 'WONG.KAHHOE@STSO.EXAMPLE.COM',
          state: p.state === 'none' && start ? 'given' : p.state, app: p.app || null, last_in: p.last_in || null, start_until: start, you: own ? 1 : null };
      }).sort((a, b) => (a.name < b.name ? -1 : 1));
      break;
    case 'guard_log':
      if (!needIn()) return refuse(mustBeIn);
      more.items = [...now.log].reverse().filter((l) => (!Number(d.x02) || l.id < Number(d.x02)) && (!d.x04 || l.kind === d.x04)).slice(0, 51);
      break;
    case 'guard_errors':
      if (!needIn()) return refuse(mustBeIn);
      more.items = now.errors;
      break;
    default: return refuse('Unknown job.');
  }
  const after = guardState();
  const wait = me.until > Date.now() ? Math.ceil((me.until - Date.now()) / 1000) : 0;
  return { ok: !error, message: error || said, state: after, app: !!me.app, ...(after === 'start' && me.ready ? { blocked: true } : {}), ...(wait ? { wait } : {}),
    ...(after !== 'start' ? { name: TEACHERS[ME] } : {}),
    ...(['guard_code', 'guard_device', 'guard_app_ok', 'guard_me'].includes(job) && after === 'in' ? { codes_left: me.codes.filter((c) => !c.used).length, ...before } : {}),
    ...(more.device ? { device_days: 30 } : {}), ...more };
}
