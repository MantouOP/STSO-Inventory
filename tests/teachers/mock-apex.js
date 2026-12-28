/* Runs the practice page of the teachers' app (index.html) without APEX and without Oracle.
   It stands in for the few pieces of APEX that page 1 uses, asks mock-store.js and the login
   jobs below instead of the database, draws the To do list with mock-todo.js, and then starts
   the real scripts: the one inside sql/10_teacher_todo.sql, and apex/stso-teachers.js.

   What is changed stays until the tab is closed or Start again is pressed.
   Addresses: ?page=payments and the other pages of the menu, ?who=choose for an account that
   is not on the Teachers list, ?allnone for a school where nobody has a login yet, and
   ?guard=start, code, phone or blocked for the second step of signing in (mock-guard.js).
   For the tests: window.mockLog (every job, message and question), window.mockNext (the next
   answer, 'network', or a function that gives every answer), window.mockYes (answers every question with OK). Made-up names only. */
import { LOANS, store, summary, keep, bringBack } from './mock-store.js';
import { todoList, lockedList, stockReport, PAGES } from './mock-todo.js';
import { guard, guardState, noted, resetGuard, keepGuard, bringGuardBack, totp, stepNow, PRACTICE } from './mock-guard.js';
import { mail, mailed, keepMail, bringMailBack } from './mock-mail.js';
import { lists, sections } from './mock-lists.js';

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const classes = { '4 Cemerlang': ['Ahmad Faris', 'Chong Mei Ling', 'Daniel Raj', 'Lee Wen Xin', 'Muhammad Aiman', 'Nur Aisyah', 'Ong Kai Jie', 'Tan Wei Ming', 'Vanessa Lim', 'Yap Zi Hao'],
  '5 Bestari': ['Lim Jia Hui', 'Goh Shu Fen', 'Hafiz Rahman', 'Kavitha Devi', 'Koh Jun Wei', 'Ng Pei Shan', 'Siti Nurhaliza binti Abdullah Rahman', 'Teo Kah Seng', 'Wong Li Ying', 'Zulkifli Hassan'],
  '5 Dinamik': ['Alicia Tan', 'Bryan Chew', 'Chloe Ho', 'Elaine Foo', 'Gavin Loh', 'Isaac Yeoh', 'Joanne Kok', 'Marcus Low', 'Priya Nair', 'Shawn Leong'] };
const posts = { 'Lim Jia Hui': 'President', 'Tan Wei Ming': 'Secretary', 'Alicia Tan': 'Treasurer' };
const states = ['active', 'none', 'temp', 'active', 'none', 'locked', 'expired', 'active', 'off', 'none'];
const db = []; let id = 1;
for (const [cls, names] of Object.entries(classes)) {
  names.forEach((name, i) => {
    let state = states[i];
    if (cls === '5 Dinamik') state = i < 7 ? 'none' : states[i];
    if (location.search.includes('allnone')) state = 'none';
    const row = { member_id: id, name, class_name: cls, post: posts[name] || null, email: null, state, locked_until: null, last_login: null,
      section: LOANS.find((l) => l.name === name)?.section || sections()[id % sections().length] };
    if (state !== 'none') row.email = 'm-' + (1000000 + id * 137) + '@moe-dl.edu.my';
    if (state === 'active' || state === 'locked') row.last_login = addDays(today, -(id % 9)) + ' 0' + (id % 9) + ':15';
    if (state === 'locked') row.locked_until = today + ' 14:32';
    db.push(row); id++;
  });
}
db.find(r => r.name === 'Tan Wei Ming').email = 'tanweiming@moe-dl.edu.my';
const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const pw = () => { let s = ''; for (let i = 0; i < 8; i++) s += A[Math.floor(Math.random() * A.length)]; return s.slice(0, 4) + '-' + s.slice(4); };
const ok = (extra, message) => Object.assign({ ok: true, message: message || 'Done.' }, extra);
const no = message => ({ ok: false, message });
const RE = /^[a-z0-9._%+-]+@moe-dl\.edu\.my$/;

function handle(d) {
  const job = d.x01; const m = db.find(r => r.member_id === Number(d.x02));
  if (job === 'todo_summary') return ok(summary());
  if (job === 'login_list') return ok({ items: db.map(({ section, ...r }) => r) });
  if (!job.startsWith('login_')) return no('Unknown job.');
  if (!m) return no('That member no longer exists. Refresh the list.');
  const slip = () => ({ name: m.name, class_name: m.class_name, email: m.email, temp_password: pw(), expires: addDays(today, 7) });
  const email = String(d.x03 || '').trim().toLowerCase();
  const dupe = () => db.find(r => r.email === email && r !== m);
  switch (job) {
    case 'login_create':
      if (m.state !== 'none') return no(m.name + ' already has a login. Use Reset password instead.');
      if (!RE.test(email)) return no('Use the student\'s MOE email, ending in @moe-dl.edu.my.');
      if (dupe()) return no('That email is already used by ' + dupe().name + '.');
      Object.assign(m, { email, state: 'temp' });
      return ok({ slip: slip() }, 'Login made for ' + m.name + '. Give them the slip.');
    case 'login_reset':
      if (m.state === 'none') return no(m.name + ' has no login yet. Use Create login.');
      Object.assign(m, { state: 'temp', locked_until: null });
      return ok({ slip: slip() }, 'New temporary password made for ' + m.name + '. Their old sessions have ended.');
    case 'login_email':
      if (!RE.test(email)) return no('Use the student\'s MOE email, ending in @moe-dl.edu.my.');
      if (dupe()) return no('That email is already used by ' + dupe().name + '.');
      m.email = email; return ok({}, 'Email changed for ' + m.name + '. They have been signed out.');
    case 'login_unlock':
      if (m.state !== 'locked') return no(m.name + ' is not locked.');
      Object.assign(m, { state: m.last_login ? 'active' : 'temp', locked_until: null });
      return ok({}, m.name + ' is unlocked.');
    case 'login_off':
      m.state = 'off'; return ok({}, m.name + '\'s login is turned off.');
  }
  return no('Unknown job.');
}

/* ---------- staying the same while the page is left and opened again ---------- */
const asked = /[?&]guard=(\w+)/.exec(location.search)?.[1] || '';
const KEPT = `stso-practice${location.search.includes('allnone') ? '-none' : ''}${asked && `-${asked}`}`;
resetGuard(location.search);
try {
  const old = JSON.parse(sessionStorage.getItem(KEPT));
  if (old && old.today === today) { bringBack(old.store); db.splice(0, db.length, ...old.db); bringGuardBack(old.guard); bringMailBack(old.mail); }
} catch { /* start with the usual people */ }
const save = () => { try { sessionStorage.setItem(KEPT, JSON.stringify({ today, store: keep(), db, guard: keepGuard(), mail: keepMail() })); } catch { /* only for this page then */ } };

/* ---------- APEX ---------- */
const $ = (sel) => document.querySelector(sel);
const make = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild; };
const log = (what) => window.mockLog.push(what);
const region = $('#todo');
const known = !/[?&]who=choose/.test(location.search);
window.mockLog = [];
window.mockNext = null;

/** The green or red bar at the top right. */
function bar(kind, text) {
  document.querySelectorAll('.t-Alert--page').forEach((b) => b.remove());
  const box = make(`<div class="t-Alert t-Alert--page t-Alert--${kind}" role="alert"><span class="t-Alert-title"></span><button type="button" class="t-Button t-Button--noUI">Close</button></div>`);
  box.firstChild.textContent = text;
  box.lastChild.onclick = () => box.remove();
  document.body.append(box);
}
/** The question with Cancel and OK. */
function question(text, answer) {
  const box = make('<dialog class="mock-ask" aria-labelledby="mock-ask"><p id="mock-ask"></p><div class="todo-acts"><button type="button" class="t-Button">Cancel</button><button type="button" class="t-Button t-Button--hot">OK</button></div></dialog>');
  box.firstChild.textContent = text;
  const [cancel, ok] = box.querySelectorAll('button');
  let yes = false;
  cancel.onclick = () => box.close();
  ok.onclick = () => { yes = true; box.close(); };
  box.onclose = () => { box.remove(); answer(yes); };
  document.body.append(box);
  box.showModal();
  ok.focus();
}

const afterRefresh = [];
const draw = () => { region.querySelector('.t-Region-body').innerHTML = guardState() === 'in' ? todoList(known) : lockedList(guardState()); };
window.apex = {
  server: { process(name, data) {
    log({ name, ...data });
    const p = new Promise((resolve, reject) => {
      setTimeout(() => {
        let next = window.mockNext;
        if (typeof next === 'function') next = next(data); else window.mockNext = null;
        if (next === 'network') { reject(new Error('net')); return; }
        const answer = next || guard(data) || mail(data) || lists(data, db) || store(data) || handle(data);
        if (!next) { noted(data, answer, data.x01.startsWith('login_') ? db.find((r) => r.member_id === Number(data.x02))?.name : null); mailed(data, answer); }
        save();
        resolve(JSON.parse(JSON.stringify(answer)));
      }, 120);
    });
    // APEX returns a jQuery promise: .done() and .fail() as well as .then()
    p.done = (f) => { p.then(f, () => {}); return p; };
    p.fail = (f) => { p.catch(f); return p; };
    return p;
  } },
  region: () => ({ refresh() { setTimeout(() => { draw(); afterRefresh.forEach((f) => f()); }, 60); } }),
  jQuery: () => ({ on(event, f) { if (event.startsWith('apexafterrefresh')) afterRefresh.push(f); } }),
  message: {
    showPageSuccess(text) { log({ success: text }); bar('success', text); },
    showErrors(list) { log({ errors: list }); bar('danger', [].concat(list).map((e) => e.message).join(' ')); },
    clearErrors() { document.querySelectorAll('.t-Alert--danger').forEach((b) => b.remove()); },
    confirm(text, answer) { log({ confirm: text }); if (window.mockYes) answer(true); else question(text, answer); },
  },
};

/* ---------- the page ---------- */
$('#practice-again').onclick = () => { sessionStorage.removeItem(KEPT); location.assign(location.pathname); };
if (asked) { // what somebody would have on paper or on a phone
  const hint = make('<b></b>');
  const show = () => { const n = totp(PRACTICE.key, stepNow()); hint.textContent = asked === 'phone' ? `The phone of this practice shows ${n.slice(0, 3)} ${n.slice(3)}` : asked === 'code' ? `The printed page of this practice: ${PRACTICE.page.join(', ')}` : `The start code of this practice: ${PRACTICE.start}`; };
  show();
  if (asked === 'phone') setInterval(show, 1000);
  $('.practice').append(hint);
}
const page = PAGES[new URLSearchParams(location.search).get('page')];
if (page) {
  const [name, rows] = page;
  document.title = `${name} - STSO teachers (practice)`;
  $('.t-Body-contentInner').replaceChildren(make(`<div><h1 class="mock-title">${name}</h1><p class="todo-hint">In the real app this is an APEX report that can also be searched, filtered and downloaded.</p><p><a href="./">Back to the Stock Dashboard</a></p><div class="t-IRR-region">${rows(db)}</div></div>`));
} else {
  draw();
  $('.t-IRR-region').innerHTML = stockReport();
  // The buttons of the list: the script that render adds to it.
  const sql = await (await fetch('../../sql/10_teacher_todo.sql')).text();
  const buttons = document.createElement('script');
  buttons.textContent = sql.slice(sql.indexOf("add(q'~<script>") + 15, sql.indexOf("</script>~');"));
  document.body.append(buttons);
}
for (const link of document.querySelectorAll('.t-TreeNav a')) link.classList.toggle('is-current', link.href.replace(/#.*/, '') === location.href.replace(/#.*/, '') || (!page && link.getAttribute('href') === './'));
const app = document.createElement('script');
app.src = '../../apex/stso-teachers.js';
document.body.append(app);
