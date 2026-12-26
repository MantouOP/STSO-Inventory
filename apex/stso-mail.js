/* STSO teachers' app: Emails. What students get by email and when, a look at each of them,
   a test, and what went out (docs/EMAILS.md). The words of the emails stand in the database
   (sql/26_emails.sql), so this shows them exactly as they arrive.
   stso-teachers.js loads this file only when a teacher opens it. */
import { screen } from './stso-guard.js';

const NOT_YET = 'Emails need one more step on the database (26_emails.sql). Ask the person who looks after the system.';

/** Every email: its name here, and when it goes out. */
export const KINDS = [
  ['received', 'Request received', 'When a student asks for an instrument'],
  ['approved', 'Approved', 'When you approve it, with the fee and what to do next'],
  ['declined', 'Not approved', 'When you turn it down, with your reason'],
  ['lapsed', 'Not collected', 'When you press Not collected, because nobody came'],
  ['receipt', 'Receipt not accepted', 'When you turn down a payment receipt'],
  ['due', 'Goes back soon', 'A week before and a day before, counted to a school day'],
  ['late', 'Late', 'A day after the date, then every week, 4 times in all'],
  ['returned', 'Returned', 'When everything of a request is back'],
  ['welcome', 'First password', 'When a student has chosen their own password'],
  ['password', 'New password', 'Every time a student changes it']
];
const NAMES = Object.fromEntries([...KINDS.map(([kind, name]) => [kind, name]), ['test', 'Test']]);

/** What became of an email: the words, and the colour of a badge. */
const STATES = { waiting: ['Waiting', 'temp'], given: ['On its way', 'temp'], sent: ['Sent', 'active'], failed: ['Not sent', 'locked'], dropped: ['Not needed any more', 'off'] };
const students = n => n + (n === 1 ? ' student' : ' students');

export function openEmails(t, onClosed) {
  const { element: el, button, ask, field, problem, dateTime: day } = t;
  const lbtn = (words, variant, action) => button('stso-lbtn' + (variant ? ' ' + variant : ''), words, action);
  const page = screen(t, 'stso-mail', 'Emails', 'What students get by email, and whether it went out', onClosed);
  let kind = 'approved';
  let turn = 0;

  // ---------- on or off ----------
  const power = el('section', 'stso-mail-power');
  function drawPower(now) {
    const words = el('div', '');
    const reminders = now.reminders ? ' ' + students(now.reminders) + (now.reminders === 1 ? ' gets' : ' get') + ' a reminder at once, because the date is near or over.' : '';
    words.append(el('h3', '', now.on ? 'Emails are on' : 'Emails are off'),
      el('p', '', now.on ? 'Students with a login get an email when something happens with their loan. Reminders go out from 8 in the morning.'
        : 'Nobody gets an email. Send yourself a test first, then switch them on.' + reminders));
    if (now.on && !now.every_hour) words.append(el('p', 'stso-login-note', 'The hourly job of the database does not run. Emails still go out whenever somebody uses the app or the website.'));
    const press = lbtn(now.on ? 'Switch emails off' : 'Switch emails on', now.on ? '' : 'is-hot', async () => {
      press.disabled = true;
      try { const { message } = await ask(now.on ? 'mail_off' : 'mail_on'); await load(message); }
      catch (error) { page.say(error.message, true); press.disabled = false; }
    });
    power.classList.toggle('is-on', now.on);
    power.replaceChildren(words, press);
  }

  // ---------- the emails, and one of them as it arrives ----------
  const box = el('section', 'stso-mail-box');
  const list = el('ul', 'stso-mail-kinds');
  list.setAttribute('aria-label', 'Choose an email to look at');
  for (const [id, name, when] of KINDS) {
    const press = button('stso-mail-kind', null, async () => {
      await look(id);
      if (letter.getBoundingClientRect().top > innerHeight * 0.6) letter.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); // on a phone it is below the list
    });
    press.dataset.kind = id;
    press.append(el('b', '', name), el('span', '', when));
    const li = el('li', '');
    li.append(press);
    list.append(li);
  }
  const letter = el('article', 'stso-mail-letter');
  const sender = el('p', 'stso-mail-from');
  const subject = el('h3', '');
  const frame = el('iframe', '');
  frame.title = 'The email';
  frame.setAttribute('sandbox', 'allow-same-origin'); // nothing in it can run; this page only reads how tall it is
  const paper = () => frame.contentDocument?.body;
  const fit = () => { const height = paper()?.offsetHeight; if (height) frame.style.height = height + 'px'; };
  frame.addEventListener('load', () => {
    for (const link of frame.contentDocument?.querySelectorAll('a[href]') || []) link.removeAttribute('href'); // to look at, not to press
    fit();
  });
  new ResizeObserver(fit).observe(letter);
  letter.append(sender, subject, frame);

  /** Shows one of the emails, with a student who does not exist. */
  async function look(id) {
    kind = id;
    const mine = ++turn;
    for (const press of list.querySelectorAll('button')) press.setAttribute('aria-pressed', String(press.dataset.kind === id));
    test.name.textContent = 'Send \u201c' + NAMES[id] + '\u201d as a test to';
    letter.setAttribute('aria-busy', 'true');
    try {
      const mail = await ask('mail_look', { x03: id }, NOT_YET);
      if (mine !== turn) return;
      subject.textContent = mail.subject;
      frame.srcdoc = mail.html;
    } catch (error) {
      if (mine === turn) page.say(error.message, true);
    } finally {
      if (mine === turn) letter.removeAttribute('aria-busy');
    }
  }

  // ---------- a test ----------
  const trial = el('form', 'stso-mail-test');
  const test = field('Send as a test to', { hint: 'Your own address, or a school mailbox that ends in @moe-dl.edu.my.', max: 100, type: 'email' });
  const said = el('p', 'stso-login-note');
  said.setAttribute('role', 'status');
  const go = button('stso-lbtn', 'Send the test');
  go.type = 'submit';
  trial.append(test.wrap, go, said);
  trial.noValidate = true;
  trial.addEventListener('submit', async event => {
    event.preventDefault();
    problem(test.input, '');
    said.textContent = '';
    go.disabled = true;
    try {
      const { message } = await ask('mail_test', { x03: kind, x04: test.input.value.trim() }, NOT_YET);
      said.textContent = message;
      await load();
    } catch (error) {
      problem(test.input, error.message);
    } finally {
      go.disabled = false;
    }
  });
  box.append(list, letter, trial);

  // ---------- what went out ----------
  const out = el('section', 'stso-mail-out');
  const who = field('Find a student', { max: 80, type: 'search' });
  const rows = el('ul', 'stso-signin-list');
  let wait = 0;
  who.input.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(load, 350); });
  out.append(el('h3', '', 'What went out'), who.wrap, rows);
  function drawRows(items) {
    rows.replaceChildren(...items.map(mail => {
      const li = el('li', '');
      const [words, colour] = STATES[mail.state];
      li.append(el('b', '', mail.name ? mail.name + (mail.class_name ? ', ' + mail.class_name : '') : 'A teacher\u2019s test'), el('span', 'stso-login-badge is-' + colour, words),
        el('small', '', (NAMES[mail.kind] || mail.kind) + (mail.loan_id ? ', request ' + mail.loan_id : mail.for_date ? ', back by ' + day(mail.for_date) : '') + '. ' + day(mail.made_on)));
      if (mail.problem) li.append(el('small', 'stso-mail-why', mail.problem));
      if (mail.state === 'failed' && mail.kind !== 'test') {
        const acts = el('div', 'stso-signin-acts');
        const again = lbtn('Try again', '', async () => {
          again.disabled = true;
          try { const { message } = await ask('mail_again', { x02: String(mail.mail_id) }); await load(message); }
          catch (error) { await load(); page.say(error.message, true); }
        });
        again.setAttribute('aria-label', 'Try again: ' + (NAMES[mail.kind] || mail.kind) + ' to ' + mail.name);
        acts.append(again);
        li.append(acts);
      }
      return li;
    }));
    if (!items.length) rows.append(el('li', 'stso-login-note', who.input.value.trim() ? 'No email to a student with that name.' : 'Nothing went out yet.'));
  }

  // ---------- the sender ----------
  const from = el('details', 'stso-errors stso-mail-sender');
  from.append(el('summary', '', 'Sender, for the person who looks after the system'));
  const form = el('form', 'stso-mail-form');
  const name = field('Name of the sender', { hint: 'Leave it empty if emails do not arrive with a name.', max: 60 });
  const address = field('Address of the sender', { hint: 'The hosting only sends from an address that it knows.', max: 100, type: 'email' });
  const reply = field('Where answers go', { hint: 'Leave it empty if nobody reads answers. The emails then say so.', max: 100, type: 'email' });
  const save = button('stso-lbtn', 'Save the sender');
  save.type = 'submit';
  form.noValidate = true;
  form.append(name.wrap, address.wrap, reply.wrap, save);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    for (const f of [address, reply]) problem(f.input, '');
    save.disabled = true;
    try {
      const { message } = await ask('mail_save', { x03: address.input.value.trim(), x04: name.input.value.trim(), x06: reply.input.value.trim() }, NOT_YET);
      filled = false;
      await load(message);
    } catch (error) {
      problem(/for answers/.test(error.message) ? reply.input : address.input, error.message);
    } finally {
      save.disabled = false;
    }
  });
  const changed = el('p', 'stso-login-note');
  from.append(form, changed);

  let filled = false;
  async function load(message = '') {
    const words = who.input.value.trim();
    try {
      const now = await ask('mail_list', words ? { x04: words } : {}, NOT_YET);
      if (!page.dlg.isConnected || words !== who.input.value.trim()) return;
      drawPower(now);
      drawRows(now.items);
      sender.textContent = 'From ' + (now.from_name || now.from_address);
      if (!filled) {
        filled = true;
        name.input.value = now.from_name || '';
        address.input.value = now.from_address || '';
        reply.input.value = now.reply_to || '';
        if (!test.input.value) test.input.value = now.me || '';
      }
      changed.textContent = now.changed_on ? 'Last changed ' + day(now.changed_on) + (now.changed_by ? ' by ' + now.changed_by : '') + '.' : '';
      if (!box.isConnected) {
        page.main.append(power, box, out, from);
        look(kind);
      }
      page.say(typeof message === 'string' ? message : '');
    } catch (error) {
      page.say(error.message, true);
    }
  }
  load();
  return { close: () => page.dlg.close() };
}
