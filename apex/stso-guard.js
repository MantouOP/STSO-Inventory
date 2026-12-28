/* STSO teachers' app: the second step of signing in, and the two screens about it, Teachers'
   sign-in and Activity (docs/TEACHER_SIGN_IN.md). stso-teachers.js loads this file when the
   database asks for a code, or when a teacher opens one of the screens.
   The database decides who gets in (sql/22_teacher_sign_in.sql). This only asks. */

const NOT_YET = 'This needs one more step on the database (22_teacher_sign_in.sql). Ask the person who looks after the system.';
const ACCOUNT = 'STSO'; // what the app on the phone calls it

/* ---------- small things ---------- */
/** "Firefox on Windows": what the list of remembered computers says. */
export function deviceName(ua = navigator.userAgent) {
  const first = pairs => (pairs.find(([pattern]) => pattern.test(ua)) || [])[1];
  const browser = first([[/Edg/, 'Edge'], [/OPR|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']]) || 'A browser';
  const system = first([[/Android/, 'Android'], [/iPad/, 'iPad'], [/iPhone/, 'iPhone'], [/Windows/, 'Windows'], [/CrOS/, 'Chromebook'], [/Mac OS X/, 'Mac'], [/Linux/, 'Linux']]);
  return system ? browser + ' on ' + system : browser;
}

/** What the phone app reads from the square: RFC 6238 codes, six numbers, a new one every 30 seconds. */
export const phoneAddress = (name, key) => 'otpauth://totp/' + ACCOUNT + ':' + encodeURIComponent(name) + '?secret=' + key + '&issuer=' + ACCOUNT;

/** ABCD EFGH IJKL: easier to type than 32 letters in a row. */
const inFours = text => text.replace(/(.{4})(?=.)/g, '$1 ');

/* This computer's key. It only works together with the teacher's password, and the database
   changes it every time. One for every teacher who uses this computer. */
const place = name => 'stso-computer-' + [...name].reduce((sum, c) => Math.imul(sum ^ c.codePointAt(0), 16777619) >>> 0, 2166136261).toString(36);
const computer = {
  get(name) { try { return localStorage.getItem(place(name)); } catch { return null; } },
  set(name, key) { try { localStorage.setItem(place(name), key); } catch { /* It asks for a code the next time. */ } },
  drop(name) { try { localStorage.removeItem(place(name)); } catch { /* Nothing was kept. */ } }
};

const minutes = seconds => { const n = Math.max(1, Math.ceil(seconds / 60)); return n === 1 ? '1 minute' : n + ' minutes'; };

const ICONS = {
  phone: 'M8 2.500h8a1.500 1.500 0 0 1 1.500 1.500v16a1.500 1.500 0 0 1-1.500 1.500H8a1.500 1.500 0 0 1-1.500-1.500V4A1.500 1.500 0 0 1 8 2.500zM10.500 18.500h3',
  paper: 'M6 3h8l4.500 4.500V21H6zM14 3v4.500h4.500M9 12h2.500M9 15.500h2.500M13.500 12h2.500M13.500 15.500h2.500'
};
function icon(name) {
  const make = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
  const svg = make('svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = make('path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

/* ---------- pieces that the step and the screen share ---------- */
/** One line for a code, and the button below it. go(code) does the work and can throw. */
function codeForm(t, { label, hint, go, action, numbers = false, less = false }) {
  const { element: el } = t;
  const form = el('form', 'stso-step-form');
  form.noValidate = true;
  const { wrap, input } = t.field(label, { hint, max: 20 });
  input.className = 'stso-code';
  input.spellcheck = false;
  input.setAttribute('autocapitalize', 'characters');
  input.autocomplete = 'one-time-code';
  if (numbers) input.inputMode = 'numeric';
  const press = el('button', less ? 't-Button' : 't-Button t-Button--hot', action);
  press.type = 'submit';
  form.append(wrap, press);
  let until = 0;
  /** No more tries for some time. The database would refuse them anyway. */
  function wait(seconds) {
    if (!seconds) return;
    until = Date.now() + seconds * 1000;
    press.disabled = true;
    setTimeout(() => { if (Date.now() >= until - 500) { press.disabled = false; t.problem(input, ''); } }, seconds * 1000);
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (press.disabled) return;
    if (!input.value.trim()) { t.problem(input, 'Type the code first.'); return; }
    t.problem(input, '');
    press.disabled = true;
    press.textContent = 'Checking\u2026';
    try {
      await go(input.value.trim());
    } catch (error) {
      input.value = '';
      t.problem(input, error.message);
      if (error.wait) wait(error.wait);
    } finally {
      press.textContent = action;
      if (Date.now() >= until) press.disabled = false;
    }
  });
  return { form, input, wait };
}

/** The three steps that connect a phone. key: from guard_app_new. go(code) sends the first six numbers. */
function phoneSteps(t, { name, key, go }) {
  const { element: el } = t;
  const list = el('ol', 'stso-steps');
  const step = (title, ...more) => { const li = el('li', ''); li.append(el('b', '', title), ...more); list.append(li); return li; };
  step('Open an authenticator app on your phone', el('p', '', 'For example Google Authenticator or Microsoft Authenticator. Both are free in the app store of your phone.'));
  const square = el('div', 'stso-qr');
  square.textContent = 'Drawing the square\u2026';
  import(new URL('stso-qr.js', import.meta.url).href).then(({ qrMatrix }) => {
    const make = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
    const rows = qrMatrix(phoneAddress(name, key), 'M');
    const size = rows.length + 8;
    const svg = make('svg');
    svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Square to scan with the authenticator app');
    svg.setAttribute('shape-rendering', 'crispEdges');
    const path = make('path');
    path.setAttribute('d', rows.map((row, y) => row.map((on, x) => (on ? 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z' : '')).join('')).join(''));
    svg.append(path);
    square.replaceChildren(svg);
  }).catch(() => { square.textContent = 'The square could not be drawn. Type the key below instead.'; typed.open = true; });
  const typed = el('details', 'stso-key');
  typed.append(el('summary', '', 'Cannot scan it? Type a key instead'),
    el('p', '', 'In the app choose to enter a setup key. Account: ' + ACCOUNT + '. Key:'), el('code', '', inFours(key)));
  const here = el('a', 't-Button', 'It is this phone: open the app'); // nobody can scan the phone they hold
  here.href = phoneAddress(name, key);
  here.hidden = !matchMedia('(pointer: coarse)').matches;
  step('Press + in that app and scan this square', square, here, typed);
  const { form, input } = codeForm(t, { label: 'The 6 numbers', action: 'Connect this phone', numbers: true, go });
  step('Type the 6 numbers that the phone shows', form);
  return { list, input };
}

/** The codes on the screen, with the button that prints them. */
function codeList(t, { name, codes, spare }) {
  const { element: el, button } = t;
  const list = el('ol', 'stso-codes');
  for (const code of codes) list.append(el('li', '', code));
  const print = button('t-Button t-Button--hot', 'Print this page', () => t.printSheet([codesPaper(t, { name, codes, spare })]));
  return { list, print };
}

/** What comes out of the printer. */
function codesPaper(t, { name, codes, spare }) {
  const { element: el } = t;
  const paper = el('article', 'stso-codepage');
  const list = el('ol', '');
  for (const code of codes) { const li = el('li', ''); li.append(el('b', '', code)); list.append(li); }
  paper.append(el('h1', '', 'STSO teachers\u2019 app'), el('h2', '', spare ? 'Spare codes for signing in' : 'Codes for signing in'),
    el('p', '', name + ', ' + t.dateTime(t.today())), list,
    el('p', '', 'Use one code each time. Cross it out after you use it.' + (spare ? ' They are for a day without your phone.' : '')),
    el('p', '', 'Keep this page at home or in your wallet, not next to the computer. Lost it? Open All Records, then Teachers\u2019 sign-in, and make a new page. The old one stops working at once.'));
  return paper;
}

/* ---------- the second step ---------- */
let open = null; // the window that asks, as a promise: two buttons pressed at once ask only once

/**
 * Asks for the second step until the database lets this account in. state: start, setup or code.
 * Resolves with what the database said about the last time, for the first page.
 */
export function passStep(t, state) {
  open ||= new Promise(resolve => step(t, state, resolve)).finally(() => { open = null; });
  return open;
}

function step(t, first, done) {
  const { element: el, button } = t;
  const dlg = el('dialog', 'stso-step');
  dlg.setAttribute('aria-labelledby', 'stso-step-title');
  const ticket = el('div', 'stso-ticket');
  const stub = el('div', 'stso-ticket-stub');
  stub.setAttribute('aria-hidden', 'true');
  stub.append(el('b', '', 'STSO'), el('span', '', 'Teachers'));
  const main = el('div', 'stso-ticket-main');
  ticket.append(stub, main);
  dlg.append(ticket);
  let name = '';
  let app = false;

  /** Sends one guard job. An answer that is not ok becomes an error with the words of the database. */
  async function send(job, fields) {
    const answer = await t.send(job, fields);
    if (answer.message === 'Unknown job.') throw new Error(NOT_YET);
    name = answer.name || name;
    app = !!answer.app;
    if (answer.ok) return answer;
    if (answer.blocked && first !== 'blocked') { first = 'blocked'; startView(true, answer.message); }
    throw Object.assign(new Error(answer.message || 'That did not work. Try again.'), { wait: answer.wait, state: answer.state });
  }

  /** Puts something else on the ticket. focus: the line to type in, or the title. */
  function show(title, nodes, focus) {
    const heading = el('h2', '', title);
    heading.id = 'stso-step-title';
    heading.tabIndex = -1;
    const out = document.querySelector('.todo[data-out]')?.dataset.out; // the database sends the address with the empty list
    main.replaceChildren(heading, ...nodes.filter(Boolean), ...(out ? [button('stso-plain', 'Sign out', () => location.assign(out))] : []));
    dlg.scrollTop = 0;
    if (dlg.open) (focus || heading).focus();
  }
  const text = words => el('p', '', words);
  const who = () => (name ? el('p', 'stso-step-who', name) : null);

  function passed(answer) {
    if (answer.device) computer.set(name, answer.device);
    const { last_in, last_from, wrong, codes_left } = answer;
    dlg.classList.add('is-in'); // the stub comes off, as at the door of a concert
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => dlg.close(), still ? 0 : 420);
    dlg.addEventListener('close', () => { dlg.remove(); done({ last_in, last_from, wrong, codes_left, app }); }, { once: true });
  }

  /** Four letters, a line and four more, from another teacher or from the person who looks after the system. */
  const startForm = (label, less) => codeForm(t, {
    label, hint: 'It looks like ABCD-2345.', action: 'Go on', less,
    async go(code) {
      const answer = await send('guard_start', { x04: code });
      if (answer.state === 'setup') setupView(); else passed(answer);
    }
  });

  function startView(blocked, message) {
    const start = startForm('Start code');
    show(blocked ? 'Your account is blocked' : 'Set up your sign-in', [
      text(blocked ? message || 'Too many wrong codes in a row. Ask another teacher for a new start code. They find it under Teachers\u2019 sign-in.'
        : 'The app now asks for a code after your password, so a password alone opens nothing. Setting it up takes about three minutes, once.'),
      start.form,
      el('p', 'stso-step-note', blocked ? 'If it was not you who typed them, change your password too.'
        : 'No start code? A teacher who is set up can make one for you: All Records, then Teachers\u2019 sign-in. If nobody is set up yet, ask the person who looks after the system.')
    ], start.input);
  }

  function setupView() {
    first = 'setup';
    const way = (symbol, title, note, go) => {
      const press = button('stso-way', null, async () => {
        press.disabled = true;
        wrong.hidden = true;
        try { await go(); } catch (error) { press.disabled = false; failed(error); }
      });
      const words = el('span', '');
      words.append(el('b', '', title), el('span', '', note));
      press.append(icon(symbol), words);
      return press;
    };
    const wrong = el('p', 'stso-login-msg is-error');
    wrong.setAttribute('role', 'alert');
    wrong.hidden = true;
    const failed = error => { wrong.textContent = error.message; wrong.hidden = false; };
    show('How do you want to get your codes?', [who(),
      way('phone', 'With an app on my phone', 'The phone shows 6 numbers. There is nothing to print or to lose.', async () => phoneView(await send('guard_app_new'))),
      way('paper', 'From a printed page', '20 codes on paper. Use one each time you sign in.', async () => paperView(await send('guard_codes'))),
      wrong, el('p', 'stso-step-note', 'You can change this later.')]);
  }

  const back = () => button('stso-plain', 'Choose the other way', setupView);

  function phoneView({ key }) {
    const { list, input } = phoneSteps(t, { name, key, async go(code) {
      const answer = await send('guard_app_ok', { x04: code, x07: deviceName() });
      spareView(answer);
    } });
    show('Connect your phone', [list, back()]);
    input.autocomplete = 'one-time-code';
  }

  function spareView(answer) {
    const { list, print } = codeList(t, { name, codes: answer.codes, spare: true });
    const acts = el('div', 'todo-acts');
    acts.append(print, button('t-Button', 'I have them, open the app', () => passed(answer)));
    show('Your phone is connected', [text('These 10 codes are for a day without your phone. Print them, or write them down. They are shown only now.'), list, acts]);
  }

  function paperView({ codes }) {
    const { list, print } = codeList(t, { name, codes, spare: false });
    const acts = el('div', 'todo-acts');
    acts.append(print);
    const { form } = codeForm(t, {
      label: 'Then type the first code, to try it', hint: 'Cross it out on your page after that.', action: 'Sign in', go: code => enter(code, remember.checked)
    });
    const [tick, remember] = rememberTick();
    form.lastChild.before(tick);
    show('Print your codes', [text('Print this page now, or write the codes down. They are shown only now.'), list, acts, form, back()]);
  }

  function rememberTick() {
    const tick = el('label', 'stso-tick');
    const box = el('input', '');
    box.type = 'checkbox';
    const words = el('span', '');
    words.append(el('b', '', 'Remember this computer for 30 days'), el('small', '', 'Only when nobody else uses it. Your password is still needed.'));
    tick.append(box, words);
    return [tick, box];
  }

  async function enter(code, remember) {
    passed(await send('guard_code', { x04: code, x06: remember ? '1' : '', x07: deviceName() }));
  }

  /** paper: the teacher has a phone, but wants to use a printed code this time. */
  function codeView(paper, { message, wait } = {}) {
    const phone = app && !paper;
    const { form, input, wait: hold } = codeForm(t, {
      label: 'Sign-in code', hint: phone ? 'The 6 numbers that the app on your phone shows for STSO.' : 'The next code on your printed page that is not crossed out. Cross it out after you use it.',
      action: 'Sign in', numbers: phone, go: code => enter(code, remember.checked)
    });
    const [tick, remember] = rememberTick();
    form.lastChild.before(tick);
    const other = el('details', 'stso-other');
    other.append(el('summary', '', 'I have no code with me'),
      text('Ask another teacher for a start code: All Records, then Teachers\u2019 sign-in. Type it here.'), startForm('Start code', true).form);
    show('Type your sign-in code', [who(), form, app ? button('stso-plain', paper ? 'Use the numbers on my phone' : 'Use a code from my printed page', () => codeView(!paper)) : null, other], input);
    if (message) t.problem(input, message);
    hold(wait);
  }

  /** What the database wants now. A computer that is remembered needs no typing. */
  async function begin() {
    show('One moment', [text('Checking this computer\u2026')]);
    try {
      let answer = await send('guard_state');
      if (answer.state === 'code' && computer.get(name)) {
        try {
          answer = await send('guard_device', { x04: computer.get(name), x07: deviceName() });
        } catch (error) {
          if (!error.state) throw error; // no connection: the key is still good
          computer.drop(name);
          answer = { state: error.state, message: error.message, wait: error.wait };
        }
      }
      if (answer.state === 'in') passed(answer);
      else if (answer.state === 'setup') setupView();
      else if (answer.state === 'code') codeView(false, answer.wait ? { wait: answer.wait, message: answer.message || 'Too many wrong tries. Try again in ' + minutes(answer.wait) + '.' } : answer);
      else startView(answer.blocked);
    } catch (error) {
      show('The sign-in did not start', [text(error.message), button('t-Button t-Button--hot', 'Try again', begin)]);
    }
  }

  dlg.addEventListener('cancel', event => event.preventDefault()); // Escape opens nothing here
  document.body.append(dlg);
  dlg.showModal();
  begin();
}

/** What the first page says after signing in, or nothing: [text, isWarning]. */
export function welcome(t, { last_in, last_from, wrong, codes_left, app } = {}) {
  const lines = [];
  if (wrong) lines.push([(wrong === 1 ? 'One wrong code was' : wrong + ' wrong codes were') + ' typed for your account since you were last here. If that was not you, change your password today and tell the other teachers.', true]);
  if (codes_left != null && codes_left <= 3) lines.push([(codes_left ? 'Only ' + codes_left + (app ? ' spare' : '') + (codes_left === 1 ? ' code is' : ' codes are') : 'No ' + (app ? 'spare codes are' : 'codes are')) + ' left on your printed page. Make a new page in All Records, Teachers\u2019 sign-in.', true]);
  if (last_in) lines.push(['Last here: ' + t.dateTime(last_in) + (last_from ? ', ' + last_from : '') + '.', false]);
  return lines;
}

/* ---------- the head that every screen has, also Emails (stso-mail.js) ---------- */
export function screen(t, name, titleText, note, onClosed, backTo = 'Home') {
  const { element: el, button } = t;
  const dlg = el('dialog', 'stso-logins ' + name);
  dlg.setAttribute('aria-labelledby', name + '-title');
  const head = el('header', 'stso-logins-head');
  const titles = el('div', 'stso-logins-titles');
  const title = el('h2', '', titleText);
  title.id = name + '-title';
  title.tabIndex = -1;
  titles.append(title, el('p', '', note));
  const back = button('stso-lbtn stso-logins-back', 'Back to ' + backTo, () => dlg.close());
  back.prepend(el('span', '', '\u2190 '));
  back.firstChild.setAttribute('aria-hidden', 'true');
  head.append(back, titles);
  const main = el('div', 'stso-logins-main');
  const status = el('p', 'stso-logins-status', 'Loading\u2026');
  status.setAttribute('role', 'status');
  main.append(status);
  dlg.append(head, main);
  dlg.addEventListener('close', () => { dlg.remove(); onClosed(); }, { once: true });
  document.body.append(dlg);
  dlg.showModal();
  title.focus();
  return {
    dlg, main,
    say(words, isError) {
      status.textContent = words;
      status.hidden = !words;
      status.classList.toggle('is-error', !!isError);
      if (words) status.scrollIntoView({ block: 'nearest' });
    }
  };
}

/** A small window on top of a screen. Resolves when it is closed. */
function small(t, title, nodes) {
  const { element: el } = t;
  const dlg = el('dialog', 'stso-sign stso-small');
  const heading = el('h2', '', title);
  heading.id = 'stso-small-title';
  dlg.setAttribute('aria-labelledby', heading.id);
  dlg.append(heading, ...nodes);
  document.body.append(dlg);
  dlg.showModal();
  dlg.closed = new Promise(resolve => dlg.addEventListener('close', () => { dlg.remove(); resolve(); }, { once: true }));
  return dlg;
}

/* ---------- Teachers' sign-in ---------- */
export function openSignIn(t, onClosed) {
  const { element: el, button, ask, dateTime: day } = t;
  const lbtn = (words, variant, action) => button('stso-lbtn' + (variant ? ' ' + variant : ''), words, action);
  const page = screen(t, 'stso-signin', 'Teachers\u2019 sign-in', 'Your codes, the computers that know you, and start codes for other teachers', onClosed);
  const mine = el('section', 'stso-signin-box');
  const others = el('section', 'stso-signin-box');
  let me = null;

  /** Asks for a code before something that must be done by the teacher in person. run(code) gives the answer. */
  function fresh(title, why, action, run) {
    return new Promise(resolve => {
      const { form, input } = codeForm(t, {
        label: 'Sign-in code', hint: me.app ? 'The 6 numbers on your phone, or a printed code.' : 'The next code on your printed page.', action,
        async go(code) { answer = await run(code); dlg.close(); }
      });
      let answer = null;
      const acts = el('div', 'todo-acts');
      acts.append(form.lastChild, button('t-Button', 'Cancel', () => dlg.close()));
      form.append(acts);
      const dlg = small(t, title, [el('p', 'stso-step-note', why), form]);
      input.focus();
      dlg.closed.then(() => resolve(answer));
    });
  }

  async function newCodes() {
    const answer = await fresh('Make a new page of codes', 'The codes you have now stop working as soon as the new page is there.', 'Make the page', code => ask('guard_codes', { x03: code }));
    if (!answer) return;
    const { list, print } = codeList(t, { name: me.name, codes: answer.codes, spare: me.app });
    const acts = el('div', 'todo-acts');
    const dlg = small(t, 'Your new codes', [el('p', 'stso-step-note', 'Print them, or write them down. They are shown only now.'), list, acts]);
    acts.append(print, button('t-Button', 'I have them', () => dlg.close()));
    await dlg.closed;
    load('Your new codes work from now on.');
  }

  async function newPhone() {
    const answer = await fresh(me.app ? 'Connect another phone' : 'Connect a phone', me.app ? 'The phone you use now stops working for this.' : 'Your printed codes go on working.', 'Go on', code => ask('guard_app_new', { x03: code }));
    if (!answer) return;
    let said = '';
    const { list, input } = phoneSteps(t, { name: me.name, key: answer.key, async go(code) {
      said = (await ask('guard_app_ok', { x04: code, x07: deviceName() })).message;
      dlg.close();
    } });
    const acts = el('div', 'todo-acts');
    const dlg = small(t, 'Connect your phone', [list, acts]);
    acts.append(button('t-Button', 'Cancel', () => dlg.close()));
    input.autocomplete = 'one-time-code';
    await dlg.closed;
    if (said) load(said);
  }

  async function forgetAll() {
    try {
      const { message } = await ask('guard_forget');
      computer.drop(me.name);
      load(message);
    } catch (error) { page.say(error.message, true); }
  }

  async function give(teacher) {
    const answer = await fresh('Give ' + teacher.name + ' a start code', teacher.state === 'ready' ? 'Do this when the phone or the printed page is lost. Codes from before stop working when the new one is used.'
      : 'Give it only to ' + teacher.name + ' in person.', 'Make the start code', code => ask('guard_give', { x02: String(teacher.teacher_id), x03: code }));
    if (!answer) return;
    const acts = el('div', 'todo-acts');
    const dlg = small(t, 'Start code for ' + answer.start_for, [el('p', 'stso-slip-pass', answer.start_code),
      el('p', 'stso-step-note', 'It works once, until ' + day(answer.expires) + ', and only for ' + answer.start_for + '. It is shown only now.'), acts]);
    acts.append(button('t-Button t-Button--hot', 'Print a slip', () => t.printSheet([startPaper(answer)])), button('t-Button', 'Done', () => dlg.close()));
    await dlg.closed;
    load('Start code made for ' + answer.start_for + '.');
  }

  function startPaper(answer) {
    const paper = el('article', 'stso-codepage is-start');
    paper.append(el('h1', '', 'STSO teachers\u2019 app'), el('h2', '', 'Your start code'), el('p', '', answer.start_for), el('p', 'stso-codepage-start', answer.start_code),
      el('p', '', 'Open the teachers\u2019 app and sign in with your own account and password. Then type this code. The app shows you the rest.'),
      el('p', '', 'It works once, until ' + day(answer.expires) + '. Do not give it to anybody else.'));
    return paper;
  }

  async function turnOff(teacher) {
    const answer = await fresh('Turn off the sign-in of ' + teacher.name, 'For somebody who does not look after STSO any more. ' + teacher.name + ' is signed out at once and needs a new start code to come back.',
      'Turn it off', code => ask('guard_off', { x02: String(teacher.teacher_id), x03: code }));
    if (answer) load(answer.message);
  }

  const heading = words => el('h3', '', words);
  function fact(name, value) {
    const row = el('div', '');
    const dd = el('dd', '');
    dd.append(...value.split(/(?=@)/).flatMap((part, i) => (i ? [document.createElement('wbr'), part] : [part]))); // a long account breaks before the @
    row.append(el('dt', '', name), dd);
    return row;
  }

  function drawMine() {
    const facts = el('dl', 'stso-facts');
    facts.append(fact('Phone', me.app ? 'Connected' : 'Not connected'),
      fact(me.app ? 'Spare codes on paper' : 'Codes on paper', me.codes_left ? me.codes_left + ' left' : 'None left'),
      fact('Account', me.account));
    const acts = el('div', 'stso-signin-acts');
    acts.append(lbtn('New page of codes', me.codes_left <= 3 ? 'is-hot' : '', newCodes), lbtn(me.app ? 'Connect another phone' : 'Connect a phone', '', newPhone));
    const list = el('ul', 'stso-signin-list');
    for (const c of me.devices) {
      const li = el('li', '');
      li.append(el('b', '', c.label || 'A computer'), el('small', '', 'Last used ' + day(c.used) + '. Remembered until ' + day(c.until) + '.'));
      list.append(li);
    }
    mine.replaceChildren(heading(me.name), facts, acts, heading('Computers that know you'),
      me.devices.length ? list : el('p', 'stso-login-note', 'None. Every sign-in asks for a code.'),
      ...(me.devices.length ? [lbtn('Forget them all', '', forgetAll)] : []));
  }

  const STATES = {
    none: () => ['Not set up yet', 'temp'],
    given: p => ['Start code works until ' + day(p.start_until), 'temp'],
    ready: p => [p.last_in ? 'Last here ' + day(p.last_in) : 'Set up', 'active'],
    blocked: () => ['Blocked after 15 wrong codes', 'expired']
  };
  function drawOthers(items) {
    const list = el('ul', 'stso-signin-list');
    for (const p of items.filter(item => !item.you)) {
      const li = el('li', '');
      const [words, colour] = STATES[p.state](p);
      const acts = el('div', 'stso-signin-acts');
      acts.append(lbtn('Give a start code', p.state === 'blocked' ? 'is-hot' : '', () => give(p)));
      if (p.state !== 'none') acts.append(lbtn('Turn off', 'is-danger', () => turnOff(p)));
      for (const press of acts.children) press.setAttribute('aria-label', press.textContent + ': ' + p.name);
      li.append(el('b', '', p.name), el('span', 'stso-login-badge is-' + colour, words), acts);
      list.append(li);
    }
    others.replaceChildren(heading('The other teachers'), list,
      el('p', 'stso-login-note', 'Only people on the Teachers list are here. Add a new teacher in All Records, Teachers.'));
  }

  async function load(said = '') {
    try {
      const [own, people] = [await ask('guard_me', {}, NOT_YET), await ask('guard_people', {}, NOT_YET)];
      if (!page.dlg.isConnected) return;
      me = own;
      drawMine();
      drawOthers(people.items);
      page.main.append(mine, others);
      page.say(said);
    } catch (error) {
      page.say(error.message, true);
    }
  }
  load();
  return { close: () => page.dlg.close() };
}

/* ---------- Activity ---------- */
const plural = codes => (codes.includes(',') ? 'the instruments ' : '') + codes;
/** One line of the log in words. The name of the teacher stands before it. */
const listed = codes => (codes || 'an instrument').split(',').join(' and ');
const SENTENCES = {
  in_code: l => 'signed in with a code' + (l.detail ? ' on ' + l.detail : ''),
  in_device: l => 'signed in on a remembered computer' + (l.detail ? ', ' + l.detail : ''),
  in_start: () => 'used a start code',
  app_set: () => 'connected a phone',
  codes_new: () => 'made a new page of codes',
  forget: () => 'made every computer forget them',
  give_start: l => 'gave ' + (l.detail || 'a teacher') + ' a start code',
  turn_off: l => 'turned off the sign-in of ' + (l.detail || 'a teacher'),
  locked: () => 'typed 5 wrong codes and had to wait',
  blocked: () => 'typed 15 wrong codes in a row and was blocked',
  device_old: () => 'came with the old key of a computer, so it was forgotten',
  student_locked: l => 'The login of ' + (l.person || 'a student') + ' was locked after wrong passwords',
  approve: l => 'approved request ' + l.loan_id + ofStudent(l),
  sign_approve: l => 'approved and signed request ' + l.loan_id + ofStudent(l),
  reject: l => 'turned down request ' + l.loan_id + ofStudent(l),
  handover: l => 'handed over ' + l.codes + (l.person ? ' to ' + l.person : ''),
  uncollected: l => 'freed ' + listed(l.codes) + ', not collected, from request ' + l.loan_id + ofStudent(l),
  withdraw: l => (l.person || 'A student') + ' withdrew request ' + l.loan_id + ' for ' + listed(l.codes),
  paid: l => 'marked the fee of request ' + l.loan_id + ' as paid' + ofStudent(l),
  return: l => 'took back ' + l.codes + (l.person ? ' from ' + l.person : ''),
  proof_verify: l => 'checked the receipt for request ' + l.loan_id + ofStudent(l),
  proof_reject: l => 'turned down the receipt for request ' + l.loan_id + ofStudent(l),
  login_create: l => 'made a login for ' + (l.person || 'a student'),
  login_reset: l => 'gave ' + (l.person || 'a student') + ' a new password',
  login_email: l => 'changed the email of ' + (l.person || 'a student'),
  login_unlock: l => 'unlocked the login of ' + (l.person || 'a student'),
  login_off: l => 'turned off the login of ' + (l.person || 'a student'),
  store_damage: l => 'reported damage on ' + l.codes,
  store_fixed: l => 'noted the repair of ' + l.codes,
  store_check_start: () => 'started a stock check',
  store_check_finish: () => 'finished a stock check',
  store_check_cancel: () => 'cancelled a stock check',
  club_lend: l => 'lent ' + plural(l.codes || '') + ' to another club',
  club_back: () => 'took back instruments from another club',
  club_until: () => 'gave another club a later date',
  club_sections: () => 'changed which sections stay at school',
  asset_note: l => 'noted who paid for ' + plural(l.codes || 'an instrument'),
  mail_on: () => 'switched the emails to students on',
  mail_off: () => 'switched the emails to students off',
  mail_save: () => 'changed the sender of the emails',
  mail_test: () => 'sent a test email',
  mail_again: () => 'let an email go out again',
  list_save: l => 'added ' + (l.detail || 'a list').replace(/^(1 \w+)s$/, '$1') + ' from a list',
  samples_out: l => 'took the made-up rows out: ' + (l.detail || 'all of them'),
  row_add: l => 'added ' + record(l),
  row_change: l => 'changed ' + record(l),
  row_remove: l => 'deleted ' + record(l)
};
const COLUMNS = {
  full_name: 'name', class_name: 'class', phone_no: 'phone number', ic_no: 'IC number', committee_post: 'committee post', serial_no: 'serial number',
  condition_grade: 'condition', price_rm: 'price', instrument_code: 'code', section_id: 'section', section_name: 'name', member_id: 'member', teacher_id: 'teacher',
  due_date: 'date to bring it back', borrow_date: 'date of the hand-over', return_date: 'date it came back', decision_date: 'date of the decision',
  paid_date: 'date paid', borrow_sign: 'signature at the hand-over', return_sign: 'signature at the return', fee_rm: 'fee'
};
/** "member 9: class_name, phone_no" is what the database wrote down: which record, and which boxes. Never what was in them. */
function record(l) {
  const [, table, key, columns] = /^(\w+) ([^:]*)(?:: (.+))?$/.exec(l.detail || '') || [];
  if (!table) return 'a record';
  const what = table === 'member' && l.person ? 'the record of ' + l.person : table === 'loan' ? 'request ' + key + ofStudent(l) : table.replaceAll('_', ' ') + ' ' + key;
  return what + (columns ? ': ' + columns.split(', ').map(c => COLUMNS[c] || c.replaceAll('_', ' ')).join(', ') : '');
}
const ofStudent = l => (l.person ? ' of ' + l.person : '');
export const sentence = line => (SENTENCES[line.what] || (() => line.what.replaceAll('_', ' ')))(line).trim();

export function openActivity(t, onClosed) {
  const { element: el, button, ask, dateTime: day } = t;
  const MOST = 50; // the database sends one more when there are older ones
  const page = screen(t, 'stso-activity', 'Activity', 'Who did what in this app. Nobody can change it, and it is kept for two years', onClosed);
  const KINDS = [['', 'Everything'], ['sign', 'Signing in'], ['job', 'Loans and instruments'], ['record', 'Record pages']];
  let kind = '';
  let last = null;  // the oldest line on the screen
  let shown = '';   // the day of the last heading
  let turn = 0;

  const pills = el('div', 'stso-logins-pills');
  pills.setAttribute('role', 'group');
  pills.setAttribute('aria-label', 'Show');
  for (const [key, words] of KINDS) {
    const pill = button('stso-pill', words, () => { kind = key; load(true); });
    pill.dataset.kind = key;
    pills.append(pill);
  }
  const list = el('div', 'stso-log');
  const older = button('stso-lbtn', 'Show older', () => load(false));
  const wrong = el('details', 'stso-errors');
  wrong.append(el('summary', '', 'Errors, for the person who looks after the system'));
  wrong.addEventListener('toggle', () => { if (wrong.open) loadErrors(); });
  page.main.append(pills, list, older, wrong);
  older.hidden = true;

  function dayName(at) {
    const date = at.slice(0, 10);
    const now = t.today();
    const before = new Date(Date.parse(now + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
    return date === now ? 'Today' : date === before ? 'Yesterday' : day(date);
  }
  function row(line) {
    const p = el('p', 'stso-log-row is-' + (['locked', 'blocked', 'device_old', 'student_locked', 'turn_off'].includes(line.what) ? 'look' : line.kind));
    const words = el('span', '');
    if (['student_locked', 'withdraw'].includes(line.what)) words.append(sentence(line)); // nobody of the teachers did this
    else words.append(el('b', '', line.who || 'Somebody'), ' ' + sentence(line));
    p.append(el('time', '', line.at.slice(11)), words);
    return p;
  }

  async function load(again) {
    const mine = ++turn;
    for (const pill of pills.children) pill.setAttribute('aria-pressed', String(pill.dataset.kind === kind));
    older.disabled = true;
    try {
      const { items } = await ask('guard_log', { x02: again || !last ? '' : String(last), x04: kind }, NOT_YET);
      if (mine !== turn || !page.dlg.isConnected) return;
      if (again) { list.replaceChildren(); shown = ''; }
      for (const line of items.slice(0, MOST)) {
        if (dayName(line.at) !== shown) { shown = dayName(line.at); list.append(el('h3', '', shown)); }
        list.append(row(line));
        last = line.id;
      }
      if (!list.childElementCount) list.append(el('p', 'stso-login-note', 'Nothing here yet.'));
      older.hidden = items.length <= MOST;
      page.say('');
    } catch (error) {
      if (mine === turn) page.say(error.message, true);
    } finally {
      older.disabled = false;
    }
  }

  async function loadErrors() {
    const box = el('div', 'stso-log');
    try {
      const { items } = await ask('guard_errors', {}, NOT_YET);
      for (const e of items) {
        const p = el('p', 'stso-log-row');
        p.append(el('time', '', 'E' + e.id), el('span', '', day(e.at) + ', ' + e.place + ': ' + e.words));
        box.append(p);
      }
      if (!items.length) box.append(el('p', 'stso-login-note', 'No errors in the last 90 days.'));
    } catch (error) {
      box.append(el('p', 'stso-login-msg is-error', error.message));
    }
    wrong.replaceChildren(wrong.firstChild, box);
  }
  load(true);
  return { close: () => page.dlg.close() };
}
