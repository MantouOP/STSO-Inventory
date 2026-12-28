/* Emails, for the teachers' practice page: the jobs mail_* of sql/26_emails.sql with the same
   rules and the same words (docs/EMAILS.md). Nothing is sent from here. The emails that it shows
   are the real ones: tests/oracle/emails.mjs compares tests/fixtures/emails.json with the database.
   Made-up names only. */
import { LOANS, TEACHERS, today } from './mock-store.js';

const file = new URL('../fixtures/emails.json', import.meta.url);
const MAILS = typeof document === 'undefined' ? JSON.parse((await import('node:fs')).readFileSync(file, 'utf8')) : await (await fetch(file)).json();
/** The pictures of the emails are on the students' website. Here they come from this folder. */
const near = (html) => (typeof document === 'undefined' ? html
  : html.replaceAll('https://stso-inventory.vercel.app/assets/', new URL('../../web/assets/', import.meta.url).href));

const ME = 'tan.meiling@stso.example.com';
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const between = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
const stamp = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date());
const own = (loan) => LOANS.filter((l) => l.loan === loan);

let now;
let nextId = 1;
/** A line of the outbox. */
function line(kind, { name = null, class_name = null, loan_id = null, for_date = null }, at = stamp(), state = 'given', problem = null) {
  now.lines.push({ mail_id: nextId, kind, name, class_name, loan_id, for_date, made_on: at, state, problem });
  nextId += 1;
}
const about = (loan) => { const [l] = own(loan); return { name: l.name, class_name: l.class_name, loan_id: loan }; };

/** Who gets a reminder today: with something that goes back soon or is late, and not told yet. */
function reminders() {
  const seen = new Set(now.lines.filter((l) => l.for_date).map((l) => `${l.kind} ${l.name} ${l.for_date}`));
  const all = new Map();
  for (const l of LOANS) {
    const late = between(today(), l.due);
    if (l.status !== 'Approved' || !l.borrow || l.ret || late > 28 || late < -9) continue;
    const kind = late > 0 ? 'late' : 'due';
    if (!seen.has(`${kind} ${l.name} ${l.due}`)) all.set(`${l.name} ${l.due}`, { kind, name: l.name, class_name: l.class_name, for_date: l.due });
  }
  return [...all.values()];
}

/** Starts again: switched on nine days ago, with what went out since then. */
export function resetMail() {
  now = { on: true, from_name: 'Sam Tet Symphony Orchestra', from_address: 'dbtools-apexext-noreply@oracleapex.com', reply_to: null,
    last_daily: today(), changed_on: `${addDays(today(), -14)} 10:12`, changed_by: TEACHERS[1], lines: [] };
  nextId = 1;
  const past = [];
  for (const [first] of Object.values(Object.groupBy(LOANS, (l) => l.loan))) {
    if (first.request >= addDays(today(), -14)) past.push([`${first.request} 19:05`, 'received', about(first.loan)]);
    if (first.decided >= addDays(today(), -14)) past.push([`${first.decided} 10:06`, 'approved', about(first.loan)]);
    if (first.status === 'Closed' && !first.borrow) past.push([`${addDays(today(), -4)} 12:26`, 'lapsed', about(first.loan)]);
  }
  for (const l of LOANS.filter((x) => x.status === 'Approved' && x.borrow && !x.ret && x.due < today())) {
    for (const after of [1, 8, 15, 22]) past.push([`${addDays(l.due, after)} 08:07`, 'late', { name: l.name, class_name: l.class_name, for_date: l.due }]);
  }
  past.filter(([at]) => at < stamp() && at >= now.changed_on).sort((a, b) => (a[0] < b[0] ? -1 : 1)).forEach(([at, kind, whom]) => line(kind, whom, at, 'sent'));
  const back = now.lines.findLast((l) => l.kind === 'approved');
  if (back) Object.assign(back, { state: 'failed', problem: 'The mail server said: SMTP permanent error: 550 5.2.2 The inbox of (address) is full.' });
}
resetMail();
export const keepMail = () => ({ now, nextId });
export const bringMailBack = (old) => { if (old?.now?.lines) ({ now, nextId } = old); };

const ok = (message, more = {}) => ({ ok: true, ...more, ...(message ? { message } : {}) });
class Refused extends Error {}
const no = (message) => { throw new Refused(message); };
function mailbox(text, what) {
  const a = String(text || '').trim().toLowerCase();
  if (a.length > 100 || !/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(a)) no(`Check the ${what}. It must be one email address, like name@school.edu.my.`);
  return a;
}

function answer(d) {
  switch (d.x01) {
    case 'mail_list': {
      const find = String(d.x04 || '').trim().toLowerCase();
      const { lines, ...set } = now;
      return ok(null, { ...set, me: ME, reminders: reminders().length, every_hour: true,
        items: lines.filter((l) => !find || l.name?.toLowerCase().includes(find)).slice(-60).reverse() });
    }
    case 'mail_look': {
      const mail = MAILS[d.x03] || no('There is no email with that name.');
      return ok(null, { ...mail, html: near(mail.html) });
    }
    case 'mail_on': case 'mail_off':
      Object.assign(now, { on: d.x01 === 'mail_on', changed_on: stamp(), changed_by: TEACHERS[1] });
      if (now.on) reminders().forEach(({ kind, ...whom }) => line(kind, whom));
      return ok(now.on ? 'Emails are on. Students get them from now on.' : 'Emails are off. Nobody gets one until you switch them on again.');
    case 'mail_save':
      Object.assign(now, { from_address: mailbox(d.x03, 'sender address'), from_name: String(d.x04 || '').replace(/["\\<>]/g, '').trim() || null,
        reply_to: String(d.x06 || '').trim() ? mailbox(d.x06, 'address for answers') : null, changed_on: stamp(), changed_by: TEACHERS[1] });
      return ok('Saved. Send yourself a test to see whether it still arrives.');
    case 'mail_test': {
      const to = String(d.x04 || '').trim() ? mailbox(d.x04, 'address for the test') : ME;
      if (to !== ME && !to.endsWith('@moe-dl.edu.my')) no('A test can go to your own address, or to one that ends in @moe-dl.edu.my.');
      if (!MAILS[d.x03]) no('There is no email with that name.');
      if (now.lines.filter((l) => l.kind === 'test' && l.made_on.startsWith(today())).length >= 20) no('That is enough tests for one day. Try again tomorrow.');
      line('test', {});
      return ok(`The test is on its way to ${to}. It can take 10 minutes. Look under Spam, too.`);
    }
    case 'mail_again': {
      const one = now.lines.find((l) => l.mail_id === Number(d.x02) && l.state === 'failed' && l.kind !== 'test')
        || no('That email does not wait for another try any more. The list has been refreshed.');
      Object.assign(one, { state: 'given', problem: null, made_on: stamp() });
      return ok('We try again now.');
    }
    default: return no('Unknown job.');
  }
}

/** One job, or undefined when it is for somebody else. */
export function mail(d) {
  if (!d.x01.startsWith('mail_')) return undefined;
  try { return answer(d); } catch (error) { if (error instanceof Refused) return { ok: false, message: error.message }; throw error; }
}

/** What goes out after a job of a teacher. */
export function mailed(d, given) {
  const loan = Number(d.x02);
  const all = own(loan);
  const over = all[0]?.status === 'Closed' && (all.some((l) => l.borrow) ? 'returned' : 'lapsed');
  const kind = { approve: 'approved', sign_approve: 'approved', reject: 'declined', proof_reject: 'receipt', return: over, uncollected: over }[d.x01];
  if (!now.on || !given?.ok || !kind || !all.length) return;
  line(kind, about(loan));
}
