/* STSO teachers' app: Club loans. Records which instruments other clubs of the school have, for
   example a bass drum for a concert of the brass band, and which sections are not lent to
   students (docs/CLUB_LOANS.md). stso-teachers.js loads this file only when a teacher opens it. */

const NOT_YET = 'Club loans need one more step on the database (18_club_loans.sql). Ask the person who looks after the system.';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const wordsOf = text => String(text).toLowerCase().match(/[a-z]+|\d+/g) || [];
/** The instruments somebody may mean by "bass drum" or "perc 5": code, section, brand and remark count. */
export function search(query, items) {
  const asked = wordsOf(query);
  if (!asked.length) return [];
  const has = item => wordsOf([item.code, item.section, item.brand, item.remark].filter(Boolean).join(' '));
  const exact = item => (asked.every(w => has(item).includes(w)) ? 0 : 1);
  return items.filter(item => asked.every(w => has(item).some(h => h.startsWith(w)))).sort((a, b) => exact(a) - exact(b));
}

/** The date some days or months after another one, both as 2026-12-31. A month that is too short gives its last day. */
export function later(iso, days, months = 0) {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last) + days)).toISOString().slice(0, 10);
}

/** What the badge of a loan says, and its colour. */
export function dueWords(loan, today) {
  if (loan.days_late > 0) return [loan.days_late === 1 ? '1 day late' : loan.days_late + ' days late', 'locked'];
  const left = Math.round((Date.parse(loan.due_date) - Date.parse(today)) / 864e5);
  return [left <= 0 ? 'Due today' : left === 1 ? 'Due tomorrow' : 'Due in ' + left + ' days', left < 3 ? 'temp' : 'plain'];
}

const count = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
const list = words => words.join(', ').replace(/, (?=[^,]*$)/, ' and ');

/** Opens the screen over the page. t: tools from stso-teachers.js. onClosed runs once, after it
    closes. first: the code of an instrument to lend, when the scanner sent the teacher here. */
export function openClubs(t, onClosed, first) {
  const { element: el, button, ask, dateTime: day, field, choice, problem } = t;
  const lbtn = (text, kind, action) => button('stso-lbtn' + (kind ? ' ' + kind : ''), text, action);
  const line = (cls, ...bits) => { const p = el('p', cls); p.append(...bits); return p; };
  const strong = text => el('b', '', text);
  const who = t.acting();
  const job = (name, fields) => ask(name, { x05: who.id(), ...fields }, NOT_YET);
  const weekday = iso => DAYS[new Date(iso + 'T00:00:00Z').getUTCDay()] + ' ' + day(iso);

  let data = null; // what club_list answered
  let open = true;
  let busy = false;
  let changed = false; // the page behind is out of date
  let form = null; // the open form: { filled() }

  const dlg = el('dialog', 'stso-logins stso-clubs');
  dlg.setAttribute('aria-labelledby', 'stso-clubs-title');
  const head = el('header', 'stso-logins-head');
  const titles = el('div', 'stso-logins-titles');
  const title = el('h2', '', 'Club loans');
  title.id = 'stso-clubs-title';
  title.tabIndex = -1;
  const under = el('p', '');
  titles.append(title, under);
  const back = lbtn('', 'stso-logins-back', () => { if (!stepBack()) close(); });
  const arrow = el('span', '', '\u2190 ');
  arrow.setAttribute('aria-hidden', 'true');
  head.append(back, titles);
  const main = el('div', 'stso-logins-main');
  const body = el('div', 'stso-clubs-body');
  main.append(who.field, body);
  dlg.append(head, main);

  function heading(text, note, backTo) {
    title.textContent = text;
    under.textContent = note;
    back.replaceChildren(arrow, backTo);
  }

  /** A message at the top: what was saved, or why not. act: a button that belongs to it. */
  function say([text, kind], act) {
    body.querySelector('.stso-found-say')?.remove();
    const p = el('p', 'stso-login-msg stso-found-say is-' + kind, text);
    p.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    p.tabIndex = -1;
    if (act) p.append(' ', act);
    body.prepend(p);
    p.scrollIntoView({ block: 'center' });
    p.focus({ preventScroll: true });
  }

  /** Gets the list again and shows it. */
  async function load(note, act) {
    form = null;
    heading('Club loans', 'What other clubs have, and what stays at school', 'Back to Home');
    if (!data) body.replaceChildren(line('stso-logins-status', 'Loading\u2026'));
    try {
      data = await job('club_list');
    } catch (error) {
      if (!open) return;
      body.replaceChildren(line('stso-logins-status is-error', error.message), ...(error.missing ? [] : [lbtn('Try again', '', () => load())]));
      if (note) say(note, act); // it was saved, only the list did not come
      return;
    }
    if (!open) return;
    showList();
    if (note) say(note, act);
  }

  /** Saves one job, with words on its button while it runs. True when it worked. */
  async function save(from, name, fields) {
    if (busy || !who.named()) return false;
    busy = true;
    const words = from.textContent;
    from.disabled = true;
    from.textContent = 'Saving\u2026';
    try {
      const { message } = await job(name, fields);
      changed = true;
      busy = false;
      if (open) await load([message, 'ok']);
      return true;
    } catch (error) {
      busy = false;
      if (!open) return false;
      if (error.network) {
        from.disabled = false;
        from.textContent = words;
        say([error.message, 'error']);
      } else {
        await load([error.message, 'error']); // somebody else may have been faster
      }
      return false;
    }
  }

  /* ---------- the list ---------- */
  function showList() {
    const out = data.open.reduce((n, loan) => n + loan.out_now, 0);
    const now = el('section', 'stso-clubs-now');
    now.append(el('p', '', out ? count(out, 'instrument') + (out === 1 ? ' is' : ' are') + ' with other clubs now.' : 'No instrument is with another club now.'),
      lbtn('Lend to a club', 'is-hot', () => showForm()));
    body.replaceChildren(now, ...data.open.map(card), closedSections());
    if (data.past.length) body.append(earlier());
    dlg.scrollTop = 0;
  }

  function instruments(loan) {
    const rows = el('ul', 'stso-club-items');
    for (const item of loan.items) {
      const li = el('li', item.returned_on ? 'is-back' : '');
      li.append(strong(item.code), el('span', '', [item.brand, item.remark].filter(Boolean).join(', ')));
      if (item.returned_on) li.append(el('small', '', 'Came back ' + day(item.returned_on) + ', ' + item.condition_in.toLowerCase() + (item.note ? '. ' + item.note : '')));
      rows.append(li);
    }
    return rows;
  }

  function card(loan) {
    const box = el('article', 'stso-found stso-club' + (loan.days_late > 0 ? ' is-late' : ''));
    const top = el('header', 'stso-found-head');
    const [words, colour] = dueWords(loan, t.today());
    top.append(el('h3', '', loan.club), el('span', 'stso-login-badge is-' + colour, words),
      line('stso-found-what', loan.purpose));
    const facts = el('div', 'stso-club-facts');
    facts.append(line('', strong(loan.person), ' collected ' + (loan.items.length === 1 ? 'it' : 'them') + ' on ' + day(loan.lent_on) + '.'),
      line('', 'Due ' + weekday(loan.due_date) + (loan.moved_on ? ', moved from ' + day(loan.first_due) + ' by ' + loan.moved_by : '') + '.'));
    if (!loan.person_signed) facts.append(line('stso-found-what', 'The club did not sign in this app. Keep the printed slip with their signature.'));
    const acts = el('div', 'stso-login-acts');
    const place = el('div', 'stso-club-form');
    /** One form at a time, in the place of the buttons. */
    const swap = make => () => {
      place.replaceChildren(make(loan, () => { place.replaceChildren(); acts.hidden = false; acts.querySelector('button').focus(); }));
      acts.hidden = true;
      place.querySelector('h4').focus();
    };
    acts.append(lbtn('Take back', 'is-hot', swap(backForm)), lbtn('Change the date', '', swap(dateForm)),
      lbtn('See or print the slip', '', () => t.showClubSlip(loan.club_loan_id)));
    box.append(top, facts, instruments(loan), acts, place);
    return box;
  }

  /** A form in a card: its title, what is in it, and its two buttons. */
  function small(words, inside, go, cancel) {
    const box = el('section', 'stso-found-job');
    const name = el('h4', '', words);
    name.tabIndex = -1;
    const acts = el('div', 'stso-login-acts');
    acts.append(go, lbtn('Cancel', '', cancel));
    box.append(name, ...inside, acts);
    return box;
  }

  function backForm(loan, cancel) {
    const out = loan.items.filter(item => !item.returned_on);
    const one = out.length === 1;
    const go = lbtn('', 'is-hot', () => {
      const all = rows.filter(row => row.here());
      if (!all.length) { say(['Tick the instruments that are back.', 'error']); return; }
      const wrong = all.find(row => row.now.value === 'Damaged' && !row.why.input.value.trim());
      if (wrong) { problem(wrong.why.input, 'Write what is wrong with it.'); return; }
      save(go, 'club_back', { x02: String(loan.club_loan_id),
        x08: JSON.stringify(all.map(row => ({ code: row.code, condition: row.now.value, note: row.why.input.value.trim() }))) });
    });
    const rows = out.map(item => {
      const box = el('div', 'stso-club-back');
      const name = el('span', '');
      name.append(strong(item.code), ' ' + (item.brand || ''));
      const tick = el('input', '');
      Object.assign(tick, { type: 'checkbox', checked: true });
      const label = el(one ? 'p' : 'label', 'stso-tick');
      label.append(...(one ? [name] : [tick, name]));
      const now = choice('Condition of ' + item.code + ' now', ['Good', 'Fair', 'Damaged'], item.condition_out);
      const why = field('Note (optional)', { max: 200 });
      now.set.addEventListener('change', () => { why.name.textContent = now.value === 'Damaged' ? 'What is wrong with it?' : 'Note (optional)'; });
      tick.addEventListener('change', () => { now.set.hidden = why.wrap.hidden = !tick.checked; words(); });
      box.append(label, now.set, why.wrap);
      return { box, code: item.code, here: () => tick.checked, now, why };
    });
    const words = () => {
      const all = rows.filter(row => row.here());
      go.textContent = all.length === 1 ? 'Take back ' + all[0].code : 'Take back ' + all.length + ' instruments';
      go.disabled = !all.length;
    };
    words();
    return small(one ? 'Take back from ' + loan.club : 'Which ones are back?', rows.map(row => row.box), go, cancel);
  }

  function dateForm(loan, cancel) {
    const until = dateField('Back by', loan.due_date);
    const go = lbtn('Save the date', 'is-hot', () => {
      const wrong = until.wrong();
      if (wrong) { problem(until.input, wrong); return; }
      save(go, 'club_until', { x02: String(loan.club_loan_id), x06: until.input.value });
    });
    return small('Until when may they keep ' + (loan.out_now === 1 ? 'it' : 'them') + '?', [until.wrap], go, cancel);
  }

  /** A return date: today or later, at most a year. picks: buttons for the usual lengths. */
  function dateField(label, value, picks = []) {
    const { wrap, input } = field(label, { type: 'date' });
    const [least, most] = [t.today(), later(t.today(), 0, 12)];
    Object.assign(input, { value, min: least, max: most });
    const said = el('span', 'stso-login-note', '');
    said.setAttribute('role', 'status');
    const tell = () => { said.textContent = input.value ? weekday(input.value) : ''; problem(input, ''); };
    input.addEventListener('change', tell);
    const box = el('div', 'stso-club-date');
    const quick = el('div', 'stso-type-list');
    quick.append(...picks.map(([words, days, months]) => lbtn(words, '', () => { input.value = later(t.today(), days, months); tell(); })));
    box.append(wrap, ...(picks.length ? [quick] : []), said);
    tell();
    return { wrap: box, input, wrong: () => (input.value >= least && input.value <= most ? '' : 'Choose a return date between today and a year from now.') };
  }

  function closedSections() {
    const box = el('section', 'stso-found stso-club-closed');
    const closed = data.sections.filter(one => one.school_only);
    const chips = el('div', 'stso-count-row');
    const show = () => {
      chips.replaceChildren(...closed.map(one => { const chip = el('span', 'stso-chip is-still', one.section); chip.append(el('small', '', String(one.instruments))); return chip; }));
      box.replaceChildren(el('h3', '', 'Instruments that stay at school'),
        line('', closed.length ? 'Students see these, but cannot ask for them. Another club can still borrow them.' : 'Students can ask for every instrument.'),
        ...(closed.length ? [chips] : []), change);
    };
    const change = lbtn('Change this list', '', () => {
      const picked = new Set(closed.map(one => one.section_id));
      chips.replaceChildren(...data.sections.map(one => {
        const chip = button('stso-chip', one.section, () => {
          if (!picked.delete(one.section_id)) picked.add(one.section_id);
          chip.setAttribute('aria-pressed', String(picked.has(one.section_id)));
        });
        chip.setAttribute('aria-pressed', String(picked.has(one.section_id)));
        chip.append(el('small', '', String(one.instruments)));
        return chip;
      }));
      const go = lbtn('Save this list', 'is-hot', () => save(go, 'club_sections', { x03: [...picked].join(',') || '0' }));
      const inside = small('Tick what stays at school', [
        line('', 'What a student already has stays with them until they bring it back.'), chips], go, () => { show(); change.focus(); });
      box.replaceChildren(el('h3', '', 'Instruments that stay at school'), inside);
      inside.querySelector('h4').focus();
    });
    show();
    return box;
  }

  function earlier() {
    const box = el('section', 'stso-count');
    const more = el('details', 'stso-found-more');
    const rows = el('div', 'stso-rows');
    for (const loan of data.past) {
      const row = button('stso-row', null, () => t.showClubSlip(loan.club_loan_id));
      const last = loan.items.map(item => item.returned_on).sort().pop();
      row.append(strong(loan.club), el('span', '', list(loan.items.map(item => item.code)) + '. ' + loan.purpose),
        el('small', '', day(loan.lent_on) + ' to ' + day(last) + ', collected by ' + loan.person));
      rows.append(row);
    }
    more.append(el('summary', '', 'Earlier club loans (' + data.past.length + ')'), rows);
    box.append(more);
    return box;
  }

  /* ---------- lending ---------- */
  /** What the club agrees to when it signs, as on the back of the slip. The Malay text counts, so it comes first. */
  function conditions(terms) {
    const box = el('details', 'stso-club-terms');
    const both = el('div', '');
    for (const lang of ['ms', 'en']) {
      const part = el('div', '');
      part.lang = lang;
      part.append(...terms[lang].split('\n').map((words, k) => {
        const at = words.indexOf(': ');
        return k ? line('', strong(k + '. ' + words.slice(0, at) + '. '), words.slice(at + 2)) : line('', words);
      }));
      both.append(part);
    }
    box.append(el('summary', '', 'Read the conditions'), both);
    return box;
  }

  async function showForm(code) {
    heading('Lend to a club', 'Record what another club takes, and until when', 'Club loans');
    form = { filled: () => false };
    body.replaceChildren(line('stso-logins-status', 'Loading\u2026'));
    let free;
    let kit;
    try {
      [{ items: free }, kit] = await Promise.all([job('club_free'), t.signKit()]);
      data ||= await job('club_list'); // the scanner opened the form directly
    } catch (error) {
      if (!open) return;
      body.replaceChildren(line('stso-logins-status is-error', error.message), ...(error.missing ? [] : [lbtn('Try again', '', () => showForm(code))]));
      return;
    }
    if (!open || !form) return;

    const chosen = new Map(); // code -> instrument
    let ink = ''; // what the person who collects them drew
    const box = el('section', 'stso-found stso-club-lend');

    /* which instruments */
    const which = field('Which instruments?', { hint: 'Type a name, a code or a brand, for example bass drum or percussion 5', type: 'search' });
    which.input.spellcheck = false;
    const found = el('div', 'stso-club-found');
    const picked = el('ul', 'stso-club-picked');
    picked.setAttribute('aria-label', 'Chosen instruments');
    const add = item => {
      chosen.set(item.code, item);
      which.input.value = '';
      problem(which.input, '');
      find();
      draw();
      which.input.focus();
    };
    function find() {
      const all = search(which.input.value, free).filter(item => !chosen.has(item.code));
      found.replaceChildren(...all.slice(0, 6).map(item => {
        const row = button('stso-club-pick', null, () => add(item));
        row.append(strong(item.code), el('span', '', [item.brand, item.remark].filter(Boolean).join(', ')),
          el('small', '', item.condition + ' condition' + (item.asked ? '. ' + (item.asked === 1 ? 'A student has' : item.asked + ' students have') + ' asked for it' : '')));
        return row;
      }));
      if (all.length > 6) found.append(line('stso-login-note', all.length - 6 + ' more. Type another word or the number.'));
      else if (!all.length && which.input.value.trim()) found.append(line('stso-login-note', 'Nothing that is free now has this name.'));
    }
    function draw() {
      picked.replaceChildren(...[...chosen.values()].map(item => {
        const li = el('li', '');
        const words = el('span', '');
        words.append(strong(item.code), ' ' + [item.brand, item.remark].filter(Boolean).join(', '));
        const off = lbtn('Remove', '', () => { chosen.delete(item.code); draw(); find(); which.input.focus(); });
        off.setAttribute('aria-label', 'Remove ' + item.code);
        li.append(words, off);
        return li;
      }));
      picked.hidden = !chosen.size;
    }
    which.input.addEventListener('input', () => find());
    which.input.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      found.querySelector('button')?.click();
    });

    /* who and what for */
    const club = field('Which club?', { max: 80 });
    const person = field('Who collects them?', { hint: 'If possible, the teacher in charge of that club', max: 80 });
    const purpose = field('What for?', { hint: 'For example Year-end concert', max: 120 });
    const known = el('div', 'stso-type-list');
    known.append(...data.clubs.slice(0, 6).map(one => lbtn(one.club, '', () => {
      club.input.value = one.club;
      if (!person.input.value.trim() || data.clubs.some(c => c.person === person.input.value)) person.input.value = one.person;
      problem(club.input, '');
      problem(person.input, '');
    })));
    const clubBox = el('div', 'stso-club-date');
    clubBox.append(club.wrap, ...(data.clubs.length ? [known] : []));

    /* when */
    const from = field('They have them from', { type: 'date' });
    Object.assign(from.input, { value: t.today(), max: t.today(), min: later(t.today(), 0, -12) });
    const until = dateField('Back by', '', [['1 week', 7], ['2 weeks', 14], ['1 month', 0, 1]]);
    const dates = el('div', 'stso-club-dates');
    dates.append(from.wrap, until.wrap);

    /* the club signs here, or on the printed slip */
    const sign = el('details', 'stso-found-more');
    const place = el('div', 'stso-found-job');
    const terms = [line('', 'Whoever signs accepts the conditions for the club.'), conditions(data.terms)];
    const clear = lbtn('Clear', '', () => { ink = ''; pad(); });
    const pad = () => {
      clear.hidden = !ink;
      place.replaceChildren(...terms, t.signPad(kit, ink, 'Box for the signature of the person who collects them', drawn => { ink = drawn; clear.hidden = false; }), clear);
    };
    sign.append(el('summary', '', 'The person who collects them signs here'), place);
    if (kit) pad();

    const go = lbtn('Next: your signature', 'is-hot is-wide', () => {
      if (!who.named()) return;
      for (const one of [which, club, person, purpose, from, until]) problem(one.input, '');
      const [c, p, w] = [club, person, purpose].map(one => one.input.value.trim().replace(/\s+/g, ' '));
      const wrong = !chosen.size ? [which, 'Choose at least one instrument.']
        : c.length < 2 ? [club, 'Type the name of the club.']
          : p.length < 2 || /[0-9<>]/.test(p) ? [person, 'Type the name of the person who collects them.']
            : w.length < 2 ? [purpose, 'Write what the club needs them for.']
              : !from.input.value || from.input.value > t.today() || from.input.value < from.input.min ? [from, 'Choose the day the club got them: today, or a day in the past year.']
                : until.wrong() ? [until, until.wrong()] : null;
      if (wrong) { problem(wrong[0].input, wrong[1]); return; }
      if (ink && !kit.isSigned(ink)) { sign.open = true; say(['The signature of ' + p + ' is very short. Clear it and sign again, or leave the box empty.', 'error']); return; }
      t.signWindow(kit, {
        title: 'Lend to ' + c,
        facts: [line('stso-found-who', strong([...chosen.keys()].join(', '))), line('', p + ' collects ' + (chosen.size === 1 ? 'it' : 'them') + '. Back by ' + weekday(until.input.value) + '.')],
        go: 'Sign and lend',
        note: 'STSO keeps your signature with this slip for good.',
        opener: go,
        save: signed => job('club_lend', { x03: [...chosen.keys()].join(','), ...signed,
          x08: JSON.stringify({ club: c, person: p, purpose: w, from: from.input.value, until: until.input.value }), x09: ink }),
        done({ message, club_loan_id: id }) {
          changed = true;
          if (open) load([message + (ink ? '' : ' Print the slip and have ' + p + ' sign it.'), 'ok'], lbtn('Print the slip', '', () => t.showClubSlip(id)));
        }
      });
    });

    form.filled = () => chosen.size > 0 || [club, person, purpose].some(one => one.input.value.trim());
    box.append(which.wrap, found, picked, clubBox, person.wrap, purpose.wrap, dates, ...(kit ? [sign] : []), go);
    body.replaceChildren(box);
    dlg.scrollTop = 0;
    const start = free.find(item => item.code === code);
    if (start) { chosen.set(start.code, start); club.input.focus(); } else which.input.focus();
    draw();
    if (code && !start) say([code + ' cannot be lent now. Look for another one.', 'error']);
  }

  /* ---------- opening and closing ---------- */
  /** From the form back to the list. False when there is no form, so the screen closes. */
  function stepBack() {
    if (!form) return false;
    if (!form.filled() || window.confirm('Leave without recording this loan?')) load();
    return true;
  }
  function close() {
    if (!open) return;
    open = false;
    dlg.close();
    dlg.remove();
    onClosed();
    if (changed) window.apex?.region('todo').refresh();
  }
  dlg.addEventListener('cancel', event => { event.preventDefault(); if (!stepBack()) close(); });
  document.body.append(dlg);
  dlg.showModal();
  title.focus();
  if (first) showForm(first); else load();
  return { close, back: stepBack };
}
