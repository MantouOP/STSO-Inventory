/* STSO teachers' Universal Theme pages. The dashboard filters the existing APEX list. */
(() => {
  'use strict';

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function button(className, text, action) {
    const node = element('button', className, text);
    node.type = 'button'; // APEX wraps the page in a form.
    node.addEventListener('click', action);
    return node;
  }

  const here = document.currentScript?.src; // the scanner's file sits next to this one
  const sizeKey = 'stso-teachers-large';
  const teacherKey = 'stso-teachers-name';
  const root = document.documentElement;
  try {
    root.classList.toggle('stso-large', localStorage.getItem(sizeKey) === 'true');
  } catch { /* Browser storage is optional. */ }

  function addTextControl() {
    const picker = document.querySelector('.t-Body-nav .stso-theme-picker');
    if (!picker || document.querySelector('.stso-size')) return;
    const toggle = button('stso-size', 'A+ Bigger Text', () => {
      const large = root.classList.toggle('stso-large');
      toggle.setAttribute('aria-pressed', String(large));
      try { localStorage.setItem(sizeKey, String(large)); } catch { /* Current page only. */ }
      window.dispatchEvent(new Event('resize'));
    });
    toggle.setAttribute('aria-pressed', String(root.classList.contains('stso-large')));
    picker.after(toggle);
  }

  // Line icons (decorative). Built with DOM methods, so no HTML strings reach the page.
  const ICONS = {
    approve: 'M9 12l2 2 4-4M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z',
    handover: 'M15 6l6 6-6 6M21 12H5M3 4v16',
    payment: 'M3 7h18v10H3zM3 11h18M7 15h3',
    return: 'M9 6l-6 6 6 6M3 12h16M21 4v16',
    arrow: 'M5 12h14m-6-6 6 6-6 6',
    menu: 'M4 6h16M4 12h16M4 18h16',
    display: 'M2 18 8 4l6 14M4 13h8M16 10h6m-3 0v8',
    scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9v6M11 9v6M13.5 9v6M16 9v6',
    slip: 'M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h4',
    drum: 'M3 8c0-2 4-3.5 9-3.5S21 6 21 8s-4 3.5-9 3.5S3 10 3 8zM3 8v8.5C3 18.500 7 20 12 20s9-1.500 9-3.500V8M7.500 11v8.300M16.500 11v8.300',
    key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4'
  };
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', ICONS[name]);
    svg.append(path);
    return svg;
  }

  // Work with the signed-in region. APEX still checks permissions and saves each action.
  const tasks = [
    ['decide', 'Approve Requests', 'approve', 'waiting'],
    ['handover', 'Hand Over', 'handover', 'to collect'],
    ['out', 'Return Instrument', 'return', 'on loan'],
    ['pay', 'Record Payment', 'payment', 'unpaid']
  ];

  function payments(todo) {
    const section = element('section', 'todo-sec');
    section.id = 'todo-pay';
    const heading = element('h2', 'todo-h', 'Unpaid fees');
    section.append(heading, element('p', 'todo-hint',
      'Check the name and amount. Only mark a fee paid after you receive the money.'));
    // A partly collected request can appear in both lists. It has just one fee.
    const loans = new Map();
    for (const paid of todo.querySelectorAll('[data-todo="paid"]')) {
      const card = paid.closest('.todo-card');
      const id = paid.dataset.loan;
      if (!loans.has(id)) loans.set(id, { card, codes: [] });
      for (const code of card.querySelectorAll('.todo-rows b')) {
        loans.get(id).codes.push(code.textContent);
      }
    }
    for (const { card, codes } of loans.values()) {
      const row = element('article', 'todo-card');
      const info = element('div', 'todo-main');
      const itemSummary = codes.length
        ? codes.join(', ')
        : (card.querySelector('.todo-items')?.textContent.trim() || '');
      info.append(card.querySelector('.todo-name')?.cloneNode(true) || element('p', 'todo-name', 'Student'),
        card.querySelector('.todo-meta')?.cloneNode(true) || element('p', 'todo-meta', ''),
        element('p', 'todo-items', itemSummary));
      // The region's delegated click handler reads the original data-loan and data-what.
      const fee = card.querySelector('.todo-fee').cloneNode(true);
      fee.querySelector('button').classList.add('t-Button--hot');
      row.append(info, fee);
      section.append(row);
    }
    if (!loans.size) section.append(element('p', 'todo-empty', 'No unpaid fees on active loans.'));
    heading.append(element('span', 'todo-n', loans.size));
    const ledger = [...document.querySelectorAll('.t-TreeNav .a-TreeView-label')]
      .find(link => link.textContent.trim() === 'Payments');
    if (ledger) section.append(button('stso-action', 'Open full Payments page', () => ledger.click()));
    todo.append(section);
  }

  function addCardFilter(section, placeholder, allowOverdue) {
    const cards = [...section.querySelectorAll(':scope > .todo-card')];
    if (!cards.length) return;
    const bar = element('div', 'stso-filterbar');
    const input = document.createElement('input');
    input.type = 'search';
    input.className = 'todo-input stso-search';
    input.placeholder = placeholder;
    input.setAttribute('aria-label', placeholder);
    let onlyLate = false;
    let emptyMsg = section.querySelector('.stso-filter-empty');
    if (!emptyMsg) {
      emptyMsg = element('p', 'todo-empty stso-filter-empty', 'No matching records.');
      emptyMsg.hidden = true;
      section.append(emptyMsg);
    }
    function apply() {
      const q = input.value.trim().toLowerCase();
      let shown = 0;
      for (const card of cards) {
        const matchText = !q || card.textContent.toLowerCase().includes(q);
        const matchLate = !onlyLate || card.classList.contains('is-late');
        const visible = matchText && matchLate;
        card.hidden = !visible;
        if (visible) shown++;
      }
      emptyMsg.hidden = shown > 0;
    }
    input.addEventListener('input', apply);
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') event.preventDefault(); // Never submit the outer APEX form.
    });
    bar.append(input);
    if (allowOverdue) {
      const lateCount = cards.filter(c => c.classList.contains('is-late')).length;
      if (lateCount > 0) {
        const lateBtn = button('t-Button stso-late-filter', 'Overdue only (' + lateCount + ')', () => {
          onlyLate = !onlyLate;
          lateBtn.setAttribute('aria-pressed', String(onlyLate));
          apply();
        });
        lateBtn.setAttribute('aria-pressed', 'false');
        bar.append(lateBtn);
      }
    }
    const hint = section.querySelector('.todo-hint');
    if (hint) hint.after(bar);
    else section.prepend(bar);
  }

  function addWhatsAppReminders(todo) {
    for (const card of todo.querySelectorAll('#todo-out .todo-card.is-late')) {
      const name = card.querySelector('.todo-name')?.textContent.trim() || 'student';
      const meta = card.querySelector('.todo-meta')?.textContent.trim() || '';
      const codes = [...card.querySelectorAll('.todo-rows b')].map(b => b.textContent.trim()).join(', ');
      const msg = `Hi ${name}, gentle reminder from STSO that your loaned instrument (${codes || 'STSO instrument'}) is overdue (${meta}). Please return it to the band room or update Cikgu soon. Thank you!`;
      const copyBtn = button('t-Button stso-wa-copy', 'Copy WhatsApp reminder', async () => {
        try {
          await navigator.clipboard.writeText(msg);
          copyBtn.textContent = 'Copied!';
          setTimeout(() => { copyBtn.textContent = 'Copy WhatsApp reminder'; }, 2000);
        } catch {
          window.prompt('Copy this reminder message:', msg);
        }
      });
      const main = card.querySelector('.todo-main') || card;
      main.append(copyBtn);
    }
  }

  /** Sends one job to TODO_ACTION and gives the answer as it is, also when that is a no. */
  async function send(job, fields = {}) {
    let result;
    try {
      result = await apex.server.process('TODO_ACTION', { x01: job, ...fields }, { dataType: 'json' });
    } catch {
      result = null;
    }
    if (!result || typeof result !== 'object') {
      const error = new Error('Could not reach the database. Check the connection and try again.');
      error.network = true;
      throw error;
    }
    return result;
  }

  /** Asks TODO_ACTION for one job. An error carries words that can be shown as they are. */
  async function ask(job, fields = {}, missing = 'This is not installed on the database yet.') {
    let result = await send(job, fields);
    if (!result.ok && result.guard) { // the sign-in code comes first, then the same job again
      await passStep(result.guard);
      result = await send(job, fields);
    }
    if (!result.ok) {
      const error = new Error(result.message === 'Unknown job.' ? missing : result.message || 'That did not work. Try again.');
      error.missing = result.message === 'Unknown job.';
      throw error;
    }
    return result;
  }

  // ---------- The second step of signing in (stso-guard.js, docs/TEACHER_SIGN_IN.md) ----------
  let lastTime = null; // what the database said about the sign-in before this one, for the first page

  /** Opens the window that asks for a code, and waits until the database lets this teacher in. */
  async function passStep(state) {
    const kit = await import(new URL('stso-guard.js', here).href).catch(() => {
      throw new Error('The sign-in window did not open. Check the connection and try again.');
    });
    lastTime = kit.welcome(small(), await kit.passStep(small(), state));
    welcome(document.querySelector('.todo'));
  }
  /** What the sign-in window needs of this file. */
  const small = () => ({ element, button, ask, send, field, problem, dateTime, today: mytToday, printSheet });

  let unlocked = 0;
  /** The first page before the code: the database sends no list, only the word that says what it wants. */
  async function unlock(list) {
    try {
      if (Date.now() - unlocked < 5000) throw new Error('The list did not open. Wait a moment and try again.'); // never round in circles
      await passStep(list.dataset.guard);
      unlocked = Date.now();
      const region = window.apex.region('todo');
      if (region?.refresh) region.refresh(); else location.reload();
    } catch (error) {
      list.replaceChildren(element('p', 'todo-empty', error.message), button('t-Button t-Button--hot', 'Try again', () => unlock(list)));
    }
  }

  /** "Last here: …" under the name, so that a teacher notices when it was somebody else. */
  function welcome(todo) {
    const who = todo?.querySelector('.todo-who');
    if (!who || !lastTime || todo.querySelector('.stso-welcome')) return;
    who.after(...lastTime.map(([words, isWarning]) => {
      const line = element('p', 'stso-welcome' + (isWarning ? ' is-warning' : ''), words);
      if (isWarning) line.setAttribute('role', 'alert');
      return line;
    }));
  }

  const receiptRequest = (job, proof = {}, reason = '') => ask(job, {
    x02: proof.loan_id, x03: proof.proof_id, x04: proof.revision,
    x05: document.getElementById('todo-teacher')?.value || '', x06: reason
  });

  async function showReceiptModal(proof) {
    const readOnly = proof.status === 'Verified';
    const dlg = element('dialog', 'stso-receipt-modal');
    const title = 'DuitNow receipt · Request ' + proof.loan_id;
    dlg.setAttribute('aria-label', title);
    const status = element('p', 'todo-hint', 'Loading receipt…');
    status.setAttribute('role', 'status');
    const image = element('img', '');
    image.alt = 'DuitNow receipt';
    image.hidden = true;
    const actions = element('div', 'todo-acts');
    const close = button('t-Button', 'Close', () => dlg.close());
    const verify = button('t-Button t-Button--hot', 'Verify & Mark paid', () => {
      if (window.confirm('Confirmed RM ' + proof.amount_rm + ' in the STSO account for request ' + proof.loan_id + '?')) {
        decide('proof_verify');
      }
    });
    const reject = button('t-Button t-Button--danger', 'Reject receipt…', () => {
      const reason = window.prompt('Reason for the student (1–200 characters, no banking details)')?.trim();
      if (!reason) return;
      if (reason.length > 200) {
        status.textContent = 'Shorten the reason to 200 characters.';
        return;
      }
      decide('proof_reject', reason);
    });
    async function decide(job, reason) {
      close.disabled = verify.disabled = reject.disabled = true;
      status.textContent = 'Saving…';
      try {
        await receiptRequest(job, proof, reason);
        dlg.close();
        apex.region('todo').refresh();
        apex.message.showPageSuccess(job === 'proof_verify' ? 'Payment recorded.' : 'Receipt rejected.');
      } catch {
        close.disabled = false;
        status.textContent = 'Could not confirm the result. Close and refresh before trying again.';
      }
    }
    verify.disabled = reject.disabled = true;
    if (readOnly) actions.append(close);
    else actions.append(close, reject, verify);
    dlg.append(element('h3', '', title), element('p', 'todo-meta', 'RM ' + proof.amount_rm +
      (proof.reference_note ? ' · Reference ' + proof.reference_note : '') +
      (proof.verified_at ? ' · Verified ' + proof.verified_at : '')), status, image, actions);
    dlg.addEventListener('cancel', event => { if (close.disabled) event.preventDefault(); });
    dlg.addEventListener('close', () => dlg.remove(), { once: true });
    document.body.append(dlg);
    dlg.showModal();
    try {
      const { image: data } = await receiptRequest('proof_image', proof);
      if (!data?.startsWith('data:image/jpeg;base64,')) throw new Error('Invalid image');
      image.src = data;
      await image.decode();
      image.hidden = false;
      if (!readOnly) verify.disabled = reject.disabled = false;
      status.textContent = readOnly
        ? 'Verified DuitNow receipt (saved for reference).'
        : 'Match the amount and reference with the STSO bank statement before verifying.';
    } catch {
      status.textContent = readOnly
        ? 'Receipt unavailable.'
        : 'Receipt unavailable. Refresh the list or reject an unreadable receipt.';
      if (!readOnly) reject.disabled = false;
    }
  }

  async function attachPaymentProofs(todo) {
    const section = todo.querySelector('#todo-pay');
    const cash = [...todo.querySelectorAll('[data-todo="paid"]')];
    const paidTags = [...todo.querySelectorAll('.todo-fee.is-paid[data-loan]')];
    cash.forEach(btn => { btn.disabled = true; });
    try {
      const { items } = await receiptRequest('proof_list');
      if (!todo.isConnected) return;
      const verified = [];
      for (const proof of items) {
        if (proof.status === 'Verified') {
          verified.push(proof);
          for (const tag of paidTags.filter(el => el.dataset.loan === String(proof.loan_id))) {
            if (!tag.querySelector('.stso-view-proof')) {
              tag.append(' ', element('span', 'stso-proof-badge', 'DuitNow verified'),
                ' ', button('t-Button stso-view-proof', 'View receipt', () => showReceiptModal(proof)));
            }
          }
          continue;
        }
        const matches = cash.filter(btn => btn.dataset.loan === String(proof.loan_id));
        if (proof.status === 'Rejected') {
          for (const btn of matches) btn.before(element('span', 'stso-proof-badge is-rejected', 'Receipt rejected'));
          continue;
        }
        const controls = () => [
          element('span', 'stso-proof-badge', 'DuitNow receipt uploaded'),
          button('t-Button stso-view-proof', 'View receipt', () => showReceiptModal(proof))
        ];
        for (const btn of matches) btn.replaceWith(...controls());
        // Returned instruments leave the active list before review in some cases.
        if (!matches.length) {
          const row = element('article', 'todo-card');
          row.append(element('p', 'todo-name', 'Request ' + proof.loan_id + ' · RM ' + proof.amount_rm), ...controls());
          section.querySelector('.todo-empty:not(.stso-filter-empty)')?.remove();
          section.append(row);
          const count = section.querySelector('.todo-n');
          count.textContent = String(Number(count.textContent) + 1);
          const tile = document.querySelector('[aria-controls="todo-pay"] .stso-task-count');
          if (tile) tile.textContent = count.textContent + ' unpaid';
        }
      }
      if (verified.length && section) {
        const archive = element('details', 'stso-verified-proofs');
        archive.append(element('summary', '', 'Verified DuitNow receipts (' + verified.length + ')'));
        for (const proof of verified) {
          const row = element('article', 'todo-card');
          row.append(
            element('div', 'todo-main', ''),
            button('t-Button stso-view-proof', 'View receipt', () => showReceiptModal(proof))
          );
          row.firstChild.append(
            element('p', 'todo-name', 'Request ' + proof.loan_id + ' · RM ' + proof.amount_rm),
            element('p', 'todo-meta',
              (proof.verified_at ? 'Verified ' + proof.verified_at : 'Verified') +
              (proof.reference_note ? ' · Ref: ' + proof.reference_note : ''))
          );
          archive.append(row);
        }
        section.append(archive);
      }
    } catch {
      section.querySelector('.todo-hint').textContent = 'Could not check DuitNow receipts. Refresh before taking cash.';
    } finally {
      cash.forEach(btn => { btn.disabled = false; });
      addCardFilter(section, 'Search student name, class, or instrument…', false);
    }
  }

  function simplifyForms(todo) {
    const teacher = todo.querySelector('#todo-teacher');
    const label = todo.querySelector('label[for="todo-teacher"]');
    if (teacher) {
      try {
        const saved = localStorage.getItem(teacherKey);
        if (saved && [...teacher.options].some(o => o.value === saved)) {
          teacher.value = saved;
        }
      } catch { /* Browser storage is optional. */ }
      teacher.addEventListener('change', () => {
        try { localStorage.setItem(teacherKey, teacher.value); } catch { /* Optional. */ }
      });
    }
    if (label) {
      label.textContent = 'Acting as (your name for the record)';
      todo.addEventListener('click', event => {
        const t = todo.querySelector('#todo-teacher');
        if (t && !t.value && event.target.closest('[data-todo="approve"], [data-todo="reject"], [data-todo="return"]')) {
          event.preventDefault();
          event.stopImmediatePropagation();
          t.focus();
          t.setCustomValidity('Choose your name at the top before saving.');
          t.reportValidity();
          t.setCustomValidity('');
        }
      }, true);
    }
    // Guard against accidental double-clicks by older users on action buttons.
    todo.addEventListener('click', event => {
      const actBtn = event.target.closest('[data-todo="approve"], [data-todo="reject"], [data-todo="return"], [data-todo="handover"], [data-todo="uncollected"]');
      if (!actBtn || actBtn.dataset.stsoPlain) return;
      if (actBtn.dataset.stsoBusy === '1') {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      actBtn.dataset.stsoBusy = '1';
      // A double-click takes half a second. Any longer, and the button seems dead after Cancel.
      setTimeout(() => { delete actBtn.dataset.stsoBusy; }, 600);
    }, true);
    todo.addEventListener('click', event => {
      const approve = event.target.closest('[data-todo="approve"]');
      if (!approve || approve.dataset.stsoPlain) return;
      event.stopPropagation(); // The list's own script would only ask "Approve request 41?"
      approvePressed(approve, todo);
    }, true);

    for (const paid of todo.querySelectorAll('[data-todo="paid"]')) paid.textContent = 'Mark paid…';
    // Disable Approve on conflicted cards so older teachers cannot trigger Oracle errors.
    for (const card of todo.querySelectorAll('#todo-decide .todo-card')) {
      if (card.querySelector('.todo-warn')) {
        const app = card.querySelector('[data-todo="approve"]');
        if (app) {
          app.disabled = true;
          app.textContent = 'Cannot approve (conflict)';
          app.classList.remove('t-Button--hot');
          app.title = 'Resolve or reject this request — see the warning below.';
        }
      }
    }
    addCardFilter(todo.querySelector('#todo-decide'), 'Search student, class, or instrument…', false);
    addCardFilter(todo.querySelector('#todo-handover'), 'Search student, class, or instrument…', false);
    addCardFilter(todo.querySelector('#todo-out'), 'Search student, class, or instrument…', true);
    addWhatsAppReminders(todo);

    for (const panel of todo.querySelectorAll('#todo-decide .todo-panel')) {
      const input = panel.querySelector('input');
      const panelLabel = panel.querySelector('label');
      if (!input || !panelLabel) continue;
      panelLabel.textContent = 'Reason for the student. Choose one or type your own.';
      const choices = element('div', 'todo-acts');
      for (const reason of ['Already on loan', 'Needed for a performance', 'Needs repair']) {
        choices.append(button('t-Button', reason, () => {
          input.value = reason;
          input.focus();
        }));
      }
      input.before(choices);
    }
  }

  // ---------- What the student signed on the website (docs/LOGIN_API.md) ----------
  /** The signature as a drawing. It is kept as "M12 80L14 78": whole numbers in a 600 by 240 box. */
  function signature(d, name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'stso-ink');
    svg.setAttribute('viewBox', '0 0 600 240');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Signature of ' + name);
    if (!/^M[ML0-9 ]+$/.test(d || '')) return svg;
    const path = document.createElementNS(ns, 'path');
    // Corners rounded off, as on the website (smooth in web/js/sign.js)
    path.setAttribute('d', d.slice(1).split('M').map(stroke => {
      const p = stroke.split('L').map(point => point.split(' ').map(Number));
      const end = p[p.length - 1];
      if (p.length < 3) return 'M' + p[0] + 'L' + end;
      return 'M' + p[0] + p.slice(1, -1).map((q, i) => {
        const next = p[i + 2];
        return 'Q' + q + ' ' + (next === end ? end : [(q[0] + next[0]) / 2, (q[1] + next[1]) / 2]);
      }).join('');
    }).join(''));
    svg.append(path);
    return svg;
  }

  /** "12 Dec 2026, 15:05" from the database's own text. */
  function dateTime(text) {
    const s = stamp(text);
    return s ? dayName(s, true) + (s.time ? ', ' + s.time : '') : '';
  }

  /** "Updated 1:47 pm": what Refresh leaves behind, so nobody wonders if it worked. */
  const updatedNow = () => 'Updated ' + new Date().toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur', hour: 'numeric', minute: '2-digit', hour12: true
  });

  /**
   * What is known about the signatures of one request, and its slip behind a button.
   * item is a row of sign_list or the answer of sign_view, or null when nothing was signed
   * on the website. where: 'decide', 'handover' or 'out'.
   */
  function signedLine(item, loanId, where) {
    const box = element('div', 'stso-signed');
    const words = element('div', 'stso-signed-words');
    const say = (strong, rest, missing) => {
      const line = element('p', missing ? 'is-missing' : '');
      line.append(element('b', '', strong), ' ' + rest);
      words.append(line);
    };
    const signed = !!item?.signed_at;
    const parent = !!item?.parent_signed_at;
    if (item?.signature) box.append(signature(item.signature, item.signed_name));
    if (signed) say(item.how === 'Typed' ? 'Signed by typing their name' : 'Signed on the website', dateTime(item.signed_at));
    if (parent) say(item.parent_relation + ' signed too.', item.parent_name + ', ' + dateTime(item.parent_signed_at));
    else if (signed && item.adult) say('No parent needed.', 'They say they are 18 or older.');
    // Once it is collected, a teacher has seen the signed paper.
    else if (signed && where === 'handover') say('No parent or guardian has signed yet.', 'Print the slip and have one sign it before the instrument leaves.', true);
    else if (signed && where === 'decide') say('No parent or guardian has signed yet.', 'They can still do it on the website, or on the printed slip.');
    else if (where === 'handover') say('Not signed on the website.', 'Print the slip and have it signed before the instrument leaves.', true);
    else if (where === 'decide') say('Not signed on the website.', 'They sign the printed slip when they collect it.');
    if (words.childElementCount) box.append(words);
    const toSign = where === 'handover' && !(parent || (signed && item.adult));
    box.append(button('t-Button stso-view-proof', toSign ? 'Print the slip to sign' : 'See or print the slip', () => showSlip(loanId)));
    return box;
  }

  let signatures = null; // what sign_list answers for the cards on the page
  async function attachSignatures(todo) {
    let items;
    signatures = ask('sign_list');
    try {
      ({ items } = await signatures);
    } catch {
      return; // Not installed, or no connection. The cards work without it.
    }
    signKit(); // The box to sign in is ready before somebody presses Approve
    paper().catch(() => {}); // and the slip opens at the first press
    if (!todo.isConnected || !Array.isArray(items)) return;
    const signed = new Map(items.map(item => [String(item.loan_id), item]));
    for (const where of ['decide', 'handover', 'out']) {
      for (const card of todo.querySelectorAll('#todo-' + where + ' .todo-card')) {
        const id = card.querySelector('[data-loan]')?.dataset.loan;
        if (id) card.querySelector('.todo-main')?.append(signedLine(signed.get(id) || null, id, where));
      }
    }
  }

  // ---------- A teacher signs: a request (docs/LOGIN_API.md, sign_approve) or a loan to a club ----------
  let lastInk = null; // What this teacher drew last. Only in this page's memory, never saved in the browser.
  const signKit = () => import(new URL('stso-sign.js', here).href).catch(() => null);
  const plainName = name => name.trim().replace(/\s+/g, ' ').toUpperCase();

  /** Approve was pressed: a window to sign in opens, or the list's own question where signing is not installed. */
  async function approvePressed(approve, todo) {
    approve.disabled = true;
    let old = false;
    let kit;
    try {
      await signatures.catch(error => {
        if (error.missing) throw error;
        return (signatures = ask('sign_list')); // No connection a moment ago
      });
      kit = await signKit();
    } catch (error) {
      old = error.missing;
      if (!old) complain(error);
    }
    approve.disabled = false;
    if (old) {
      approve.dataset.stsoPlain = '1';
      approve.click();
      delete approve.dataset.stsoPlain;
    } else if (kit !== undefined && approve.isConnected) {
      signToApprove(approve, kit);
    }
  }

  function signToApprove(approve, kit) {
    const loan = approve.dataset.loan;
    signWindow(kit, {
      title: 'Approve request ' + loan,
      facts: [...approve.closest('.todo-card').querySelectorAll('.todo-main > :is(.todo-name, .todo-meta, .todo-items, .todo-also)')]
        .map(node => node.cloneNode(true)),
      go: 'Sign and approve',
      note: 'STSO keeps your signature with the loan slip for good. Students see your name there, but not your signature.',
      opener: approve,
      save: signed => ask('sign_approve', { x02: loan, x05: acting().id(), ...signed }),
      done({ message }) {
        apex.message.clearErrors();
        apex.message.showPageSuccess(message);
        apex.region('todo').refresh();
      },
      refused: () => apex.region('todo').refresh() // Somebody else may have decided it
    });
  }

  /** The box to sign in. kit is stso-sign.js; onInk gets the drawing after every stroke. */
  function signPad(kit, ink, label, onInk) {
    const ns = 'http://www.w3.org/2000/svg';
    const box = element('div', 'stso-pad' + (ink ? ' has-ink' : ''));
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + kit.BOX.w + ' ' + kit.BOX.h);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('class', 'ink-now');
    path.setAttribute('d', kit.smooth(ink));
    svg.append(path);
    const hint = element('span', 'stso-pad-hint', window.matchMedia('(pointer: fine)').matches ? 'Draw with your mouse' : 'Use your finger');
    hint.setAttribute('aria-hidden', 'true');
    box.append(svg, hint);
    kit.startPad(box, ink, onInk);
    return box;
  }

  /**
   * The window a teacher signs in. kit is stso-sign.js, or null when it did not load: then there
   * is only typing. what: title, facts (what they sign for), go (the button that saves), note,
   * opener, save(signed), done(answer) after it closed, and refused() when the database said no.
   * signed holds x04, the drawing, or x07, the typed name.
   */
  function signWindow(kit, what) {
    if (document.querySelector('.stso-sign')) return;
    const name = acting().name();
    let typing = !kit;
    let ink = '';
    let saving = false;

    const dlg = element('dialog', 'stso-sign');
    const title = element('h2', '', what.title);
    title.id = 'stso-sign-title';
    title.tabIndex = -1;
    dlg.setAttribute('aria-labelledby', title.id);
    const facts = element('div', 'stso-sign-facts');
    facts.append(...what.facts);

    const place = element('div', 'stso-sign-place'); // The box to draw in, or the field to type in
    const input = element('input', 'todo-input');
    Object.assign(input, { type: 'text', maxLength: 80, autocomplete: 'off', spellcheck: false });
    input.addEventListener('keydown', event => { if (event.key === 'Enter') save(); });
    const clear = button('t-Button', 'Clear', () => { ink = ''; show(); });
    const again = button('t-Button', 'Use my last signature', () => { ink = lastInk.ink; show(); });
    const how = button('t-Button', '', () => { typing = !typing; show(); (typing ? input : how).focus(); });
    const problem = element('p', 'stso-login-msg is-error');
    problem.setAttribute('role', 'alert');
    const say = text => { problem.textContent = text; problem.hidden = !text; };

    const pad = () => signPad(kit, ink, 'Box to sign in. Draw in it, or press Type my name instead.', drawn => {
      ink = drawn;
      clear.hidden = false;
      again.hidden = true;
      say('');
    });
    function show() {
      say('');
      clear.hidden = typing || !ink;
      again.hidden = typing || !!ink || lastInk?.name !== name;
      how.hidden = !kit;
      how.textContent = typing ? 'Draw my signature instead' : 'Type my name instead';
      if (typing) {
        const field = element('label', 'stso-logins-field');
        field.append(element('span', '', 'Type your full name to sign'),
          element('span', 'stso-login-note', 'Exactly like this: ' + name), input);
        place.replaceChildren(field);
        return;
      }
      const top = element('div', 'stso-sign-top');
      top.append(element('h3', '', 'Sign here for STSO'), clear);
      place.replaceChildren(top, pad(), element('p', 'stso-sign-name', name));
    }

    async function save() {
      if (saving) return;
      const wrong = typing ? (plainName(input.value) === plainName(name) ? '' : 'Type your full name exactly like this: ' + name)
        : kit.isSigned(ink) ? '' : ink ? 'That is very short. Please sign your full signature.' : 'Sign in the box first.';
      say(wrong);
      if (wrong) return;
      saving = true;
      const all = [...dlg.querySelectorAll('button, input')];
      all.forEach(one => { one.disabled = true; });
      go.textContent = 'Saving…';
      try {
        const answer = await what.save({ x04: typing ? '' : ink, x07: typing ? input.value : '' });
        if (!typing) lastInk = { name, ink };
        saving = false;
        dlg.close();
        what.done(answer);
      } catch (error) {
        saving = false;
        all.forEach(one => { one.disabled = false; });
        go.textContent = what.go;
        say(error.message);
        if (!error.network) what.refused?.();
      }
    }

    const acts = element('div', 'todo-acts');
    const go = button('t-Button t-Button--hot', what.go, save);
    acts.append(button('t-Button', 'Cancel', () => dlg.close()), go);
    const others = element('div', 'stso-sign-how');
    others.append(how, again);
    dlg.append(title, facts, place, problem, others, element('p', 'stso-sign-note', what.note), acts);
    dlg.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
    dlg.addEventListener('close', () => {
      dlg.remove();
      delete what.opener.dataset.stsoBusy; // After Cancel it can be pressed again at once
      if (what.opener.isConnected) what.opener.focus();
    }, { once: true });
    show();
    document.body.append(dlg);
    dlg.showModal();
    title.focus();
  }

  /** The pages STSO prints on its own paper: the same file as on the student website. */
  let paperFile = null; // asked for once: two presses are then answered in their order, and the last one stays
  const paper = () => (paperFile ||= import(new URL('stso-slip.js', here).href).catch(() => {
    paperFile = null;
    throw new Error('Could not open the page to print. Check the connection and try again.');
  }));
  function complain(error) {
    apex.message.clearErrors();
    apex.message.showErrors([{ type: 'error', location: 'page', unsafe: false, message: error.message }]);
  }

  /** The loan slip on STSO's letterhead: first as it will look on paper, then to the printer. */
  async function showSlip(loanId) {
    try {
      const { showPaper, loanSlip } = await paper();
      showPaper('Loan slip STSO' + loanId, async () => {
        const slip = await ask('sign_view', { x02: String(loanId) });
        const open = ['Pending', 'Approved'].includes(slip.status) && !slip.items.some(item => item.borrow_date);
        const waits = [!slip.signed_at && 'the student', !slip.parent_signed_at && !slip.adult && 'a parent or guardian',
          slip.status === 'Approved' && !slip.teacher_signed_at && 'a teacher'].filter(Boolean);
        return { pages: loanSlip(slip), note: open && waits.length ? 'Still to sign on paper: ' + waits.join(', ').replace(/, (?=[^,]*$)/, ' and ') + '.' : '' };
      });
    } catch (error) {
      complain(error);
    }
  }

  /** The slip of a loan to another club (docs/CLUB_LOANS.md). */
  async function showClubSlip(id) {
    try {
      const { showPaper, clubSlip } = await paper();
      showPaper('Club loan slip CLUB' + id, async () => {
        const slip = await ask('club_slip', { x02: String(id) });
        return { pages: clubSlip(slip), note: slip.person_signed || !slip.out_now ? '' : 'Still to sign on paper: ' + slip.person + ', for ' + slip.club + '.' };
      });
    } catch (error) {
      complain(error);
    }
  }

  /** A report on the letterhead, over as many sheets as it needs. */
  async function printReport(title, content) {
    try {
      const { showPaper, letterhead } = await paper();
      const page = element('article', 'paper stso-paper');
      page.append(letterhead(), content);
      showPaper(title, async () => ({ pages: [page] }),
        { flowing: true, page: 'size: A4 portrait; margin: 12mm 0', css: '.paper-copy .stso-paper { min-height: 0; padding-block: 0; }' });
    } catch (error) {
      complain(error);
    }
  }

  /** Pages that a screen makes itself. make gets what stso-slip.js has, and gives { pages, note }. */
  async function printPages(title, make, options) {
    try {
      const file = await paper();
      file.showPaper(title, async () => make(file), options);
    } catch (error) {
      complain(error);
    }
  }
  /** Files made in the browser, such as Excel. */
  const files = () => import(new URL('stso-files.js', here).href).catch(() => {
    throw new Error('Could not make the file. Check the connection and try again.');
  });

  // ---------- Pieces that the screens share ----------
  /**
   * Who does it. An account that is not on the Teachers list says so on the To do list, and
   * field asks the same on a screen of its own. named() is true when there is a name for the
   * record; otherwise it asks for one.
   */
  function acting() {
    const list = () => document.getElementById('todo-teacher');
    const id = () => list()?.value || '';
    const name = () => (list() ? list().selectedOptions[0] : document.querySelector('.todo-who strong')).textContent.trim();
    if (!list()) return { field: '', id, name, named: () => true };
    const field = element('label', 'stso-logins-field');
    const mine = list().cloneNode(true);
    mine.id = 'stso-who';
    mine.className = '';
    mine.value = list().value;
    mine.addEventListener('change', () => {
      list().value = mine.value;
      list().dispatchEvent(new Event('change', { bubbles: true }));
    });
    field.append(element('span', '', 'Acting as (your name for the record)'), mine);
    return {
      field, id, name,
      named() {
        if (mine.value) return true;
        mine.focus();
        mine.setCustomValidity('Choose your name first.');
        mine.reportValidity();
        mine.setCustomValidity('');
        return false;
      }
    };
  }

  /** A line to type in, with its label. type 'money' is a number like 45.50. */
  function field(label, { hint = '', max = 150, type = 'text' } = {}) {
    const wrap = element('label', 'stso-logins-field');
    const input = element('input', '');
    input.type = type === 'money' ? 'text' : type;
    input.maxLength = max;
    input.autocomplete = 'off';
    if (type === 'money') { input.inputMode = 'decimal'; input.placeholder = '0.00'; }
    const name = element('span', '', label);
    wrap.append(name);
    if (hint) wrap.append(element('small', 'stso-login-note', hint));
    wrap.append(input);
    return { wrap, input, name };
  }
  /** What is wrong with a line, between its label and the box. Without words it is all right again. */
  function problem(input, text) {
    input.parentElement.querySelector('.is-error')?.remove();
    input.toggleAttribute('aria-invalid', false);
    if (!text) return;
    const msg = element('span', 'stso-login-msg is-error', text);
    msg.setAttribute('role', 'alert');
    input.before(msg);
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  }
  let choices = 0;
  /** A few words to choose one of, as big buttons. */
  function choice(legend, options, value) {
    const set = element('fieldset', 'stso-choice');
    set.append(element('legend', '', legend));
    choices += 1;
    for (const option of options) {
      const label = element('label', '');
      const radio = element('input', '');
      Object.assign(radio, { type: 'radio', name: 'stso-choice-' + choices, value: option, checked: option === value });
      label.append(radio, element('span', '', option));
      set.append(label);
    }
    return { set, get value() { return set.querySelector('input:checked')?.value || ''; } };
  }

  // ---------- Screens of their own: the scanner (docs/SCANNER.md), Loan slips, Club loans, the Instrument record,
  // Add a list, Emails, Teachers' sign-in and Activity ----------
  // Each is a file next to this one, loaded when somebody opens it. It fills the screen and has an
  // address, so the phone's Back button closes it and a bookmark opens it.
  const SCREENS = {
    '#scan': ['stso-scan.js', 'openScanner', 'the scanner', '.stso-open-scan'],
    '#loan-slips': ['stso-records.js', 'openSlips', 'the loan slips', '.stso-open-slips'],
    '#club-loans': ['stso-clubs.js', 'openClubs', 'the club loans', '.stso-open-clubs'],
    '#instrument-record': ['stso-assets.js', 'openRecord', 'the instrument record', '.stso-open-record'],
    '#add-list': ['stso-lists.js', 'openLists', 'the lists', '.stso-menu summary'],
    '#emails': ['stso-mail.js', 'openEmails', 'the emails', '.stso-menu summary'],
    '#sign-in': ['stso-guard.js', 'openSignIn', 'Teachers\u2019 sign-in', '.stso-menu summary'],
    '#activity': ['stso-guard.js', 'openActivity', 'the activity list', '.stso-menu summary']
  };
  const pageUrl = (hash = '') => location.pathname + location.search + hash;
  let screen = null; // the one that is open

  /** first: what the screen starts with, for example an instrument to lend. */
  async function openScreen(hash, opener = document.querySelector(SCREENS[hash][3]), first) {
    if (screen) return;
    screen = 'loading';
    const [file, start, what] = SCREENS[hash];
    try {
      const kit = await import(new URL(file, here).href);
      const onBack = () => {
        if (location.hash === hash) return;
        const top = document.querySelector('.paper-view[open], .stso-sign[open]');
        if (top) top.close(); // Only the window on top
        else if (!screen?.back?.()) { screen?.close?.(); return; } // or one step back inside the screen
        history.pushState({ stsoScreen: true }, '', pageUrl(hash));
      };
      screen = kit[start]({
        element, button, ask, send, acting, field, choice, problem, dateTime, today: mytToday, signedLine, showSlip, showClubSlip, printReport, printPages, printSheet, files,
        signKit, signPad, signWindow, choose: (...task) => openTask(...task),
        lendToClub(code) { // from the scanner. The address changes in place, so Back still leads Home
          history.replaceState(history.state, '', pageUrl('#club-loans'));
          screen.close();
          openScreen('#club-loans', undefined, code);
        }
      }, () => {
        screen = null;
        window.removeEventListener('popstate', onBack);
        root.classList.remove('stso-modal-open');
        if (location.hash === hash) {
          if (history.state?.stsoScreen) history.back();
          else history.replaceState(history.state, '', pageUrl());
        }
        if (opener?.isConnected) opener.focus();
      }, first);
      window.addEventListener('popstate', onBack);
      paper().catch(() => {}); // So a slip opens at the first press, also when the server is far away
      root.classList.add('stso-modal-open');
      if (location.hash !== hash) history.pushState({ stsoScreen: true }, '', pageUrl(hash));
    } catch {
      screen = null;
      complain(new Error('Could not open ' + what + '. Check the connection and try again.'));
    }
  }
  const openScan = opener => openScreen('#scan', opener);
  const openSlips = opener => openScreen('#loan-slips', opener);
  const openClubs = opener => openScreen('#club-loans', opener);
  const openRecord = opener => openScreen('#instrument-record', opener);
  const openLists = opener => openScreen('#add-list', opener);
  const openEmails = opener => openScreen('#emails', opener);
  const openSignIn = opener => openScreen('#sign-in', opener);
  const openActivity = opener => openScreen('#activity', opener);
  const clubsNote = element('span', 'stso-task-count', 'Lend to another club, for example for a concert');

  /** What other clubs have, beside the Club loans button and on the list of what is out. */
  async function countClubs(todo) {
    let open;
    try {
      ({ open } = await ask('club_now'));
    } catch {
      return; // Not installed, or no connection. The screen says so when it is opened.
    }
    const out = open.reduce((n, loan) => n + loan.out_now, 0);
    const late = open.filter(loan => loan.days_late > 0).reduce((n, loan) => n + loan.out_now, 0);
    clubsNote.replaceChildren(element('span', 'stso-open-note', out ? out + ' with other clubs' : 'No instrument is with another club now'),
      ...(late ? [' ', element('span', 'stso-overdue', late + ' late')] : []));
    const section = todo.querySelector('#todo-out');
    if (!out || !todo.isConnected || section.querySelector('.stso-clubs-line')) return;
    const line = element('p', 'stso-clubs-line');
    line.append(element('span', '', 'Other clubs have ' + (out === 1 ? '1 instrument' : out + ' instruments') + '. They are not on this list.'),
      button('t-Button', 'Open Club loans', event => openClubs(event.currentTarget)));
    section.append(line);
  }

  // ---------- Student logins (docs/LOGIN_API.md, "Teachers' app actions") ----------
  // Temporary passwords live only in the open panel's memory. Nothing is saved in the browser,
  // and everything is dropped when the panel closes.
  const LOGIN_DOMAIN = '@moe-dl.edu.my';
  const LOGIN_EMAIL = /^[a-z0-9._%+-]+@moe-dl\.edu\.my$/;
  const LOGIN_SITE = 'stso-inventory.vercel.app';
  const LOGIN_PILLS = [
    ['all', 'All', () => true],
    ['none', 'No login yet', state => state === 'none'],
    ['temp', 'Temporary', state => state === 'temp' || state === 'expired'],
    ['locked', 'Locked', state => state === 'locked'],
    ['off', 'Off', state => state === 'off']
  ];
  const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  let loginPanel = null;
  let slipSheet = null;

  function tidyEmail(value) {
    const email = String(value || '').trim().toLowerCase();
    // Many teachers type only the part before @. Add the one domain the database accepts.
    return email && !email.includes('@') && /^[a-z0-9._%+-]+$/.test(email) ? email + LOGIN_DOMAIN : email;
  }

  function emailProblem(email) {
    if (!email) return "Type the student's MOE email first.";
    return LOGIN_EMAIL.test(email) ? '' : 'Check the email. It must end in @moe-dl.edu.my, for example name@moe-dl.edu.my.';
  }

  // Server dates are MYT text: YYYY-MM-DD or YYYY-MM-DD HH24:MI. Read them as text, not as Date.
  function stamp(text) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(text || '');
    return m && { year: +m[1], month: +m[2], day: +m[3], time: m[4] || '', date: m[1] + '-' + m[2] + '-' + m[3] };
  }
  function mytToday() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date());
  }
  function dayName(s, withYear) {
    return s.day + ' ' + MONTHS[s.month - 1] + (withYear ? ' ' + s.year : '');
  }

  function loginStatus(item) {
    const today = mytToday();
    switch (item.state) {
      case 'none': return 'No login yet';
      case 'temp': return 'Waiting for first sign-in';
      case 'expired': return 'Temporary password expired';
      case 'off': return 'Turned off';
      case 'active': {
        const s = stamp(item.last_login);
        return s ? 'Active · last signed in ' + dayName(s, String(s.year) !== today.slice(0, 4)) : 'Active';
      }
      case 'locked': {
        const s = stamp(item.locked_until);
        if (!s) return 'Locked';
        return 'Locked until ' + (s.date === today ? s.time : dayName(s, false) + ', ' + s.time);
      }
      default: return 'Unknown';
    }
  }

  // The slip wording is fixed in docs/LOGIN_PLAN.md ("What teachers see").
  function slipLines(slip) {
    const s = stamp(slip.expires);
    return {
      title: 'STSO Instruments — your login',
      name: slip.name + (slip.class_name ? ' (' + slip.class_name + ')' : ''),
      email: slip.email,
      password: slip.temp_password,
      go: 'Go to ' + LOGIN_SITE + ', sign in, and choose your own password.',
      expires: 'This password stops working on ' + (s ? dayName(s, true) : slip.expires) + '.'
    };
  }
  function slipText(slip) {
    const t = slipLines(slip);
    return [t.title, 'Name: ' + t.name, 'Email: ' + t.email, 'Temporary password: ' + t.password, t.go, t.expires].join('\n');
  }
  function slipCard(slip) {
    const t = slipLines(slip);
    const card = element('article', 'stso-slip');
    const rows = element('dl', 'stso-slip-rows');
    for (const [label, value, className] of [['Name:', t.name, ''], ['Email:', t.email, ''],
      ['Temporary password:', t.password, 'stso-slip-code']]) {
      const row = element('div', '');
      row.append(element('dt', '', label), element('dd', className, value));
      rows.append(row);
    }
    card.append(element('p', 'stso-slip-title', t.title), rows, element('p', '', t.go),
      element('p', 'stso-slip-expiry', t.expires));
    return card;
  }

  // Only this sheet prints (see @media print in stso.css). It is removed after printing.
  function printSheet(nodes) {
    clearSlipSheet();
    slipSheet = element('div', 'stso-slip-sheet');
    slipSheet.setAttribute('aria-hidden', 'true');
    slipSheet.append(...nodes);
    document.body.append(slipSheet);
    document.body.classList.add('stso-printing-slips');
    window.addEventListener('afterprint', clearSlipSheet, { once: true });
    window.print();
  }
  function clearSlipSheet() {
    slipSheet?.remove();
    slipSheet = null;
    document.body.classList.remove('stso-printing-slips');
  }
  const printSlips = list => printSheet(list.map(slipCard));

  const loginRequest = (job, memberId, email) => ask(job, {
    x02: memberId == null ? '' : String(memberId), x03: email || ''
  }, 'Student logins are not installed on the database yet.');

  // Student logins fills the screen like a page of its own. It has its own address
  // (#student-logins), so the browser's Back button closes it and the address can
  // be bookmarked; Home opens it again from that address.
  const LOGINS_HASH = '#student-logins';

  function openStudentLogins(opener) {
    if (loginPanel) {
      loginPanel.querySelector('h2')?.focus();
      return;
    }
    const dlg = element('dialog', 'stso-logins');
    dlg.setAttribute('aria-labelledby', 'stso-logins-title');
    loginPanel = dlg;

    let items = [];
    let filter = 'all';
    let className = '';
    let query = '';
    let running = false;
    let stopping = false;
    let loadSeq = 0;
    let bulk = null; // { slips, skipped, classes, kept }
    let paste = null; // the window to paste a list, on top of this one
    const drafts = new Map(); // member_id -> email in the box of a "No login yet" row
    const fromList = new Map(); // member_id -> email that a pasted list put there. Another one in the box is typed
    const notes = new Map(); // member_id -> { mode, text, kind }
    const slips = new Map(); // member_id -> { slip, kept }
    const pinned = new Set(); // rows acted on stay in view until the filter changes
    const busy = new Set(); // the double-click guard: one request per member at a time

    const lbtn = (text, variant, action) => button('stso-lbtn' + (variant ? ' ' + variant : ''), text, action);

    const head = element('header', 'stso-logins-head');
    const titles = element('div', 'stso-logins-titles');
    const title = element('h2', '', 'Student logins');
    title.id = 'stso-logins-title';
    title.tabIndex = -1;
    titles.append(title, element('p', '', 'Website sign-in for orchestra members'));
    const back = lbtn('Back to Home', 'stso-logins-back', requestClose);
    back.prepend(element('span', '', '\u2190 '));
    back.firstChild.setAttribute('aria-hidden', 'true');
    head.append(back, titles);

    const main = element('div', 'stso-logins-main');
    const intro = element('p', 'stso-logins-hint',
      "To give a student a login, type their MOE email and press Create login. Print the slip and hand it to them. Each new password is shown once only.");
    const status = element('p', 'stso-logins-status');
    status.setAttribute('role', 'status');
    status.hidden = true;

    const tools = element('div', 'stso-logins-tools');
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Name or email';
    search.autocomplete = 'off';
    search.spellcheck = false;
    const classSelect = document.createElement('select');
    function field(label, control) {
      const wrap = element('label', 'stso-logins-field');
      wrap.append(element('span', '', label), control);
      return wrap;
    }
    const refresh = lbtn('Refresh list', '', async () => {
      if (running || refresh.disabled) return;
      pinned.clear();
      if (!(await load())) return;
      renderAll();
      setStatus(updatedNow());
    });
    tools.append(field('Search', search), field('Class', classSelect), refresh);

    const pills = element('div', 'stso-logins-pills');
    pills.setAttribute('role', 'group');
    pills.setAttribute('aria-label', 'Show');
    const pillButtons = new Map();
    for (const [key, label] of LOGIN_PILLS) {
      const pill = button('stso-pill', label, () => {
        filter = key;
        pinned.clear();
        renderAll();
      });
      pill.append(element('span', 'stso-pill-n', ''));
      pill.setAttribute('aria-pressed', String(key === filter));
      pillButtons.set(key, pill);
      pills.append(pill);
    }
    const count = element('p', 'stso-logins-count');
    count.setAttribute('aria-live', 'polite');
    const classTip = element('p', 'stso-logins-tip');
    const pasteGo = lbtn('Paste emails from a list', '', openPaste);
    const fillRow = element('div', 'stso-logins-fill');
    fillRow.append(classTip, pasteGo);
    const results = element('section', 'stso-bulk-result');
    results.setAttribute('aria-label', 'New logins');
    const list = element('div', 'stso-logins-list');
    const bulkBar = element('div', 'stso-logins-bulk');

    search.addEventListener('input', () => {
      query = search.value.trim().toLowerCase();
      pinned.clear();
      renderAll();
    });
    for (const control of [search, classSelect]) {
      control.addEventListener('keydown', event => {
        if (event.key === 'Enter') event.preventDefault();
      });
    }
    classSelect.addEventListener('change', () => {
      className = classSelect.value;
      pinned.clear();
      renderAll();
    });

    function setStatus(text, isError) {
      status.textContent = text;
      status.hidden = !text;
      status.classList.toggle('is-error', !!isError);
    }

    async function load(quiet) {
      const seq = ++loadSeq;
      if (!quiet) {
        setStatus('Loading members…');
        refresh.disabled = true;
      }
      try {
        const result = await loginRequest('login_list');
        if (!Array.isArray(result.items)) throw new Error('The list came back empty. Press Refresh list to try again.');
        if (seq !== loadSeq || !dlg.isConnected) return false;
        items = result.items.map(item => ({
          member_id: Number(item.member_id),
          name: String(item.name || ''),
          class_name: String(item.class_name || ''),
          post: item.post || '',
          email: item.email || '',
          state: item.state,
          locked_until: item.locked_until || null,
          last_login: item.last_login || null
        }));
        const classes = [...new Set(items.map(item => item.class_name).filter(Boolean))];
        if (className && !classes.includes(className)) className = '';
        const all = document.createElement('option');
        all.value = '';
        all.textContent = 'All classes';
        classSelect.replaceChildren(all, ...classes.map(name => {
          const option = document.createElement('option');
          option.value = option.textContent = name;
          return option;
        }));
        classSelect.value = className;
        setStatus('');
        return true;
      } catch (error) {
        if (seq === loadSeq && dlg.isConnected) {
          setStatus((quiet ? 'Could not refresh the list. ' : 'Could not load the members. ') + error.message, true);
        }
        return false;
      } finally {
        if (!quiet) refresh.disabled = running;
      }
    }

    const inClass = item => !className || item.class_name === className;
    const inSearch = item => !query || item.name.toLowerCase().includes(query) || item.email.includes(query);
    const pillTest = () => LOGIN_PILLS.find(([key]) => key === filter)[2];
    function visibleItems() {
      const test = pillTest();
      return items.filter(item => (inClass(item) && inSearch(item) && test(item.state))
        || slips.has(item.member_id) || pinned.has(item.member_id));
    }

    function renderControls() {
      const scope = items.filter(inClass);
      const searched = scope.filter(inSearch);
      for (const [key, , test] of LOGIN_PILLS) {
        const pill = pillButtons.get(key);
        pill.setAttribute('aria-pressed', String(key === filter));
        pill.disabled = running;
        pill.querySelector('.stso-pill-n').textContent = searched.filter(item => test(item.state)).length;
      }
      search.disabled = classSelect.disabled = running;
      refresh.disabled = running;
      const have = scope.filter(item => item.state !== 'none' && item.state !== 'off').length;
      count.replaceChildren();
      if (items.length) {
        const line = element('span', '');
        line.append(element('b', '', have + ' of ' + scope.length), ' have a login' + (className ? ' in ' + className : ''));
        count.append(line);
        const shown = visibleItems().length;
        if (shown !== scope.length) count.append(element('span', 'stso-logins-shown', 'Showing ' + shown));
      }
      const waiting = scope.filter(item => item.state === 'none').length;
      classTip.hidden = !waiting;
      classTip.textContent = className
        ? 'To make many logins at once, type each email in its row or paste them from a list. Then press Create logins for all filled rows at the bottom.'
        : 'To make logins for a whole class at once, choose the class first.';
      fillRow.hidden = !items.some(item => item.state === 'none');
      pasteGo.disabled = running;
      renderBulkBar();
    }

    function bulkRows() {
      return className ? items.filter(item => item.class_name === className && item.state === 'none') : [];
    }
    // Updated in place: an email box tidies itself on blur, which must not swap the button mid-click.
    const bulkNote = element('p', 'stso-bulk-note');
    const bulkGo = lbtn('', 'is-hot', runBulk);
    function renderBulkBar() {
      if (running) return; // The progress display owns the bar during a run.
      const rows = bulkRows();
      bulkBar.hidden = !rows.length;
      if (!rows.length) return;
      const filled = rows.filter(item => (drafts.get(item.member_id) || '').trim()).length;
      bulkNote.textContent = filled + ' of ' + rows.length + ' rows in ' + className + ' have an email typed in.';
      bulkGo.textContent = 'Create logins for all filled rows (' + filled + ')';
      bulkGo.disabled = !filled;
      bulkBar.classList.toggle('is-idle', !filled); // Sticks to the bottom only once there is something to send.
      if (bulkGo.parentNode !== bulkBar) bulkBar.replaceChildren(bulkNote, bulkGo);
    }

    function renderResults(focus) {
      results.replaceChildren();
      results.hidden = !bulk;
      if (!bulk) return;
      const made = bulk.slips.length;
      const heading = element('h3', '', made
        ? (made === 1 ? '1 login made' : made + ' logins made') + (bulk.classes.size === 1 ? ' for ' + [...bulk.classes][0] : '')
        : 'No logins made');
      heading.tabIndex = -1;
      results.append(heading);
      const acts = element('div', 'stso-login-acts');
      if (made) {
        results.append(element('p', 'stso-slip-warn',
          'Print the slips now. These passwords will not be shown again once you hide them or close this panel.'));
        acts.append(lbtn('Print all slips (' + made + ')', 'is-hot', () => {
          bulk.kept = true;
          printSlips(bulk.slips);
        }), lbtn('Done, hide passwords', '', () => {
          if (!bulk.kept && !window.confirm('Hide these ' + made + ' passwords without printing? They will not be shown again. You would need to press Reset password for each student.')) return;
          bulk = null;
          renderAll();
          title.focus();
        }));
        results.append(acts);
        const slipList = element('ol', 'stso-bulk-slips');
        for (const slip of bulk.slips) {
          const row = element('li', '');
          const who = element('div', '');
          who.append(element('b', '', slip.name + (slip.class_name ? ' (' + slip.class_name + ')' : '')),
            element('span', '', slip.email));
          row.append(who, element('span', 'stso-slip-pass is-small', slip.temp_password));
          slipList.append(row);
        }
        results.append(slipList);
      }
      if (bulk.skipped.length) {
        const skipped = element('div', 'stso-bulk-skipped');
        skipped.append(element('h4', '', bulk.skipped.length === 1 ? '1 row skipped' : bulk.skipped.length + ' rows skipped'));
        const ul = element('ul', '');
        for (const skip of bulk.skipped) {
          const li = element('li', '');
          li.append(element('b', '', skip.name + ':'), ' ', skip.text);
          ul.append(li);
        }
        skipped.append(ul);
        if (!made) {
          acts.append(lbtn('Close this report', '', () => {
            bulk = null;
            renderAll();
            title.focus();
          }));
          skipped.append(acts);
        }
        results.append(skipped);
      }
      if (focus) {
        heading.focus({ preventScroll: true });
        results.scrollIntoView({ block: 'start' });
      }
    }

    function renderList(focus) {
      const shown = visibleItems();
      list.replaceChildren(...shown.map(card));
      if (!shown.length && items.length) {
        const empty = element('div', 'stso-logins-empty');
        empty.append(element('p', '', 'No members match.'), lbtn('Show everyone', '', () => {
          filter = 'all';
          className = query = search.value = classSelect.value = '';
          renderAll();
          search.focus();
        }));
        list.append(empty);
      }
      if (focus) list.querySelector('[data-member="' + focus.id + '"] ' + focus.sel)?.focus();
    }

    function renderAll(focus) {
      renderControls();
      renderResults(focus === 'results');
      renderList(focus === 'results' ? null : focus);
    }

    function redraw(id, sel) {
      const old = list.querySelector('[data-member="' + id + '"]');
      const item = items.find(entry => entry.member_id === id);
      if (!old || !item) return;
      const fresh = card(item);
      old.replaceWith(fresh);
      if (sel) fresh.querySelector(sel)?.focus();
    }

    function card(item) {
      const id = item.member_id;
      const note = notes.get(id) || {};
      const node = element('article', 'stso-login-card is-' + item.state);
      node.dataset.member = id;
      const who = element('div', 'stso-login-who');
      const name = element('h3', 'stso-login-name', item.name);
      name.id = 'stso-login-name-' + id;
      node.setAttribute('aria-labelledby', name.id);
      const meta = element('p', 'stso-login-meta', item.class_name || 'No class');
      if (item.post) meta.append(' ', element('span', 'stso-login-post', item.post));
      who.append(name, meta);
      if (item.email) who.append(element('p', 'stso-login-email', item.email));
      node.append(who, element('span', 'stso-login-badge is-' + item.state, loginStatus(item)));
      const entry = slips.get(id);
      if (entry) node.append(slipBox(id, entry));
      else if (note.mode) node.append(confirmBox(item, note.mode));
      else node.append(actions(item));
      if (note.text) {
        const msg = element('p', 'stso-login-msg is-' + note.kind, note.text);
        msg.id = 'stso-login-msg-' + id;
        msg.tabIndex = -1;
        msg.setAttribute('role', note.kind === 'error' ? 'alert' : 'status');
        const input = node.querySelector('input');
        if (input && note.kind === 'error') {
          // The message goes with its field, between the label and the box.
          msg.prepend(element('span', 'stso-sr', 'Error: '));
          input.before(msg);
          input.setAttribute('aria-invalid', 'true');
          input.setAttribute('aria-describedby', msg.id);
        } else {
          node.append(msg);
        }
      }
      const off = busy.has(id) || running;
      for (const control of node.querySelectorAll('button, input')) control.disabled ||= off;
      return node;
    }

    function emailInput(id, value) {
      const input = document.createElement('input');
      input.type = 'email';
      input.id = 'stso-login-email-' + id;
      input.className = 'stso-login-input';
      input.placeholder = 'name' + LOGIN_DOMAIN;
      input.value = value || '';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.inputMode = 'email';
      input.setAttribute('autocapitalize', 'none');
      input.addEventListener('blur', () => {
        const tidy = tidyEmail(input.value);
        if (tidy !== input.value.trim()) {
          input.value = tidy;
          input.dispatchEvent(new Event('input'));
        }
      });
      return input;
    }

    function actions(item) {
      const id = item.member_id;
      const ask = mode => () => {
        notes.set(id, { mode });
        redraw(id, mode === 'email' ? 'input' : '.stso-login-confirm button');
      };
      if (item.state === 'none') {
        const box = element('div', 'stso-login-create');
        const input = emailInput(id, drafts.get(id));
        const label = element('label', 'stso-login-label', 'MOE email');
        label.htmlFor = input.id;
        const create = lbtn('Create login', 'is-hot', () => {
          const email = tidyEmail(input.value);
          input.value = email;
          drafts.set(id, email);
          const problem = emailProblem(email);
          if (problem) {
            notes.set(id, { text: problem, kind: 'error' });
            redraw(id, 'input');
            return;
          }
          act(item, 'login_create', email);
        });
        input.addEventListener('input', () => {
          drafts.set(id, input.value);
          if (input.getAttribute('aria-invalid')) {
            input.removeAttribute('aria-invalid');
          }
          renderBulkBar();
        });
        input.addEventListener('keydown', event => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          create.click();
        });
        const row = element('div', 'stso-login-row');
        row.append(input, create);
        box.append(label, row);
        return box;
      }
      const box = element('div', 'stso-login-acts');
      if (item.state === 'off') {
        box.append(lbtn('Reset password', 'is-hot', ask('reset')),
          element('p', 'stso-login-note', 'Reset password turns this login back on with a new temporary password.'));
        return box;
      }
      if (item.state === 'locked') box.append(lbtn('Unlock', 'is-hot', () => act(item, 'login_unlock')));
      box.append(lbtn('Reset password', item.state === 'expired' ? 'is-hot' : '', ask('reset')),
        lbtn('Change email', '', ask('email')),
        lbtn('Turn off login', 'is-danger', ask('off')));
      return box;
    }

    function confirmBox(item, mode) {
      const id = item.member_id;
      const cancel = lbtn('Cancel', '', () => {
        notes.delete(id);
        redraw(id, 'button');
      });
      const box = element('div', 'stso-login-confirm');
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', 'Confirm for ' + item.name);
      const acts = element('div', 'stso-login-acts');
      if (mode === 'email') {
        const input = emailInput(id, item.email);
        const label = element('label', 'stso-login-label', 'New MOE email for ' + item.name);
        label.htmlFor = input.id;
        const save = lbtn('Save email', 'is-hot', () => {
          const email = tidyEmail(input.value);
          input.value = email;
          const problem = emailProblem(email);
          if (problem || email === item.email) {
            notes.set(id, { mode, text: problem || 'That is already their email.', kind: 'error' });
            redraw(id, 'input');
            return;
          }
          act(item, 'login_email', email);
        });
        input.addEventListener('keydown', event => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          save.click();
        });
        acts.append(save, cancel);
        box.append(label, input, element('p', 'stso-login-note',
          'They will be signed out and must sign in with the new email. Their password does not change.'), acts);
        return box;
      }
      const question = element('p', '');
      if (mode === 'off') {
        question.append(element('strong', '', 'Turn off ' + item.name + "'s login?"),
          ' They are signed out at once and cannot sign in. Their loan history stays. To turn it back on later, press Reset password.');
        acts.append(lbtn('Yes, turn off login', 'is-danger-solid', () => act(item, 'login_off')), cancel);
      } else {
        const back = item.state === 'off';
        question.append(element('strong', '', back
          ? 'Turn ' + item.name + "'s login back on?"
          : 'Make a new password for ' + item.name + '?'),
        back
          ? ' The system makes a new temporary password. You will get a slip to give them.'
          : ' Their old password stops working and they are signed out on every device. Any lock is cleared. You will get a new slip to give them.');
        acts.append(lbtn(back ? 'Yes, turn it back on' : 'Yes, reset password', 'is-hot', () => act(item, 'login_reset')), cancel);
      }
      box.append(question, acts);
      return box;
    }

    function copyButton(slip, mark) {
      const copy = lbtn('Copy', '', async () => {
        const text = slipText(slip);
        try {
          await navigator.clipboard.writeText(text);
          copy.textContent = 'Copied';
          setTimeout(() => { copy.textContent = 'Copy'; }, 2000);
        } catch {
          window.prompt('Copy this slip:', text);
        }
        mark();
      });
      return copy;
    }

    function slipBox(id, entry) {
      const { slip } = entry;
      const t = slipLines(slip);
      const box = element('div', 'stso-slip-box');
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', 'New temporary password');
      const label = element('p', 'stso-slip-label', 'Temporary password for ' + slip.name);
      label.tabIndex = -1;
      const pass = element('p', 'stso-slip-pass', slip.temp_password);
      const acts = element('div', 'stso-login-acts');
      acts.append(lbtn('Print slip', 'is-hot', () => {
        entry.kept = true;
        printSlips([slip]);
      }), copyButton(slip, () => { entry.kept = true; }), lbtn('Done, hide password', '', () => {
        if (!entry.kept && !window.confirm('Hide the password without printing or copying it? It will not be shown again.')) return;
        slips.delete(id);
        notes.delete(id);
        redraw(id, 'button');
      }));
      box.append(label, pass,
        element('p', 'stso-slip-warn', 'Shown once only. Print the slip or copy it now.'),
        element('p', 'stso-slip-info', 'Email: ' + t.email + ' · ' + t.expires), acts);
      return box;
    }

    function updateLocal(item, job, email) {
      if (job === 'login_create') {
        item.state = 'temp';
        item.email = email;
      } else if (job === 'login_reset') {
        item.state = 'temp';
        item.locked_until = null;
      } else if (job === 'login_email') {
        item.email = email;
      } else if (job === 'login_unlock') {
        item.state = item.last_login ? 'active' : 'temp';
        item.locked_until = null;
      } else if (job === 'login_off') {
        item.state = 'off';
      }
    }

    const DONE = {
      login_create: 'Login made.', login_reset: 'New password made.', login_email: 'Email changed.',
      login_unlock: 'Unlocked.', login_off: 'Login turned off.'
    };

    async function act(item, job, email) {
      const id = item.member_id;
      if (busy.has(id) || running) return;
      busy.add(id);
      pinned.add(id);
      const mode = notes.get(id)?.mode;
      notes.set(id, { mode, text: 'Saving…', kind: 'wait' });
      redraw(id, '.stso-login-msg');
      let focus = '.stso-login-msg';
      try {
        const result = await loginRequest(job, id, email);
        if (!dlg.isConnected) return;
        updateLocal(item, job, result.slip?.email || email);
        if (job === 'login_create') drafts.delete(id);
        if (result.slip) {
          slips.set(id, { slip: result.slip, kept: false });
          focus = '.stso-slip-label';
        }
        notes.set(id, { text: result.message || DONE[job], kind: 'ok' });
      } catch (error) {
        const unsure = error.network && (job === 'login_create' || job === 'login_reset');
        notes.set(id, {
          mode: job === 'login_email' ? mode : undefined,
          kind: 'error',
          text: unsure
            ? 'Could not confirm the result. Press Refresh list. If the login now shows, press Reset password to get a new slip.'
            : error.message
        });
      } finally {
        busy.delete(id);
      }
      if (!dlg.isConnected) return;
      await load(true);
      renderAll({ id, sel: focus });
    }

    async function runBulk() {
      if (running) return;
      const rows = bulkRows().filter(item => (drafts.get(item.member_id) || '').trim());
      if (!rows.length) return;
      running = true;
      stopping = false;
      const report = bulk || { slips: [], skipped: [], classes: new Set(), kept: false };
      const before = report.slips.length;
      report.skipped = [];
      report.classes.add(className);
      const progressText = element('p', 'stso-bulk-note');
      progressText.setAttribute('role', 'status');
      const bar = document.createElement('progress');
      bar.max = rows.length;
      bar.value = 0;
      const stop = lbtn('Stop after this one', '', () => {
        stopping = true;
        stop.disabled = true;
        stop.textContent = 'Stopping…';
      });
      bulkBar.classList.remove('is-idle');
      bulkBar.replaceChildren(progressText, bar, stop);
      renderAll();
      for (let n = 0; n < rows.length; n++) {
        const item = rows[n];
        const id = item.member_id;
        if (stopping) {
          for (const rest of rows.slice(n)) {
            report.skipped.push({ name: rest.name, text: 'Not tried, because the run stopped. The email is still in the row.' });
          }
          break;
        }
        progressText.textContent = 'Creating login ' + (n + 1) + ' of ' + rows.length + ': ' + item.name;
        const email = tidyEmail(drafts.get(id));
        drafts.set(id, email);
        const problem = emailProblem(email);
        if (problem) {
          report.skipped.push({ name: item.name, text: problem });
          notes.set(id, { text: problem, kind: 'error' });
        } else {
          try {
            const result = await loginRequest('login_create', id, email);
            if (!dlg.isConnected) return;
            updateLocal(item, 'login_create', result.slip?.email || email);
            drafts.delete(id);
            notes.delete(id);
            if (result.slip) report.slips.push(result.slip);
          } catch (error) {
            if (!dlg.isConnected) return;
            const text = error.network
              ? 'Could not confirm this one, so the run stopped. Press Refresh list before trying again.'
              : error.message;
            report.skipped.push({ name: item.name, text });
            notes.set(id, { text, kind: 'error' });
            if (error.network) stopping = true;
          }
        }
        pinned.add(id);
        bar.value = n + 1;
        redraw(id);
      }
      running = false;
      if (report.slips.length > before) report.kept = false;
      bulk = report;
      await load(true);
      if (!dlg.isConnected) return;
      renderAll('results');
    }

    // ---------- The boxes, filled from a list out of Excel (stso-lists.js, docs/REAL_LISTS.md) ----------
    // It only fills them. The logins are made with the same buttons as for an email that somebody types.
    const inBox = item => tidyEmail(drafts.get(item.member_id));
    const typed = item => !!inBox(item) && inBox(item) !== fromList.get(item.member_id);

    async function openPaste() {
      if (paste || running) return;
      paste = 'loading';
      try {
        const { openLists } = await import(new URL('stso-lists.js', here).href);
        if (!dlg.isConnected) return;
        setStatus('');
        paste = openLists({ element, button, problem }, () => {
          paste = null;
          pasteGo.focus();
        }, {
          tidyEmail, emailProblem, className, fill: fillBoxes,
          classes: [...classSelect.options].map(option => option.value).filter(Boolean),
          students: () => items.map(item => ({
            id: item.member_id, name: item.name, class_name: item.class_name,
            login: item.state !== 'none', email: item.email, box: inBox(item), typed: typed(item)
          }))
        });
      } catch {
        paste = null;
        setStatus('Could not open the list. Check the connection and try again.', true);
        status.scrollIntoView({ block: 'nearest' });
      }
    }

    /** rows: [{ id, email }]. A login, and an email that somebody typed, stay as they are.
        Gives a Map of each class -> how many of its boxes were filled. */
    function fillBoxes(rows) {
      const emails = new Map(rows.map(row => [row.id, row.email]));
      const classes = new Map();
      for (const item of items) {
        const id = item.member_id;
        if (!emails.has(id) || item.state !== 'none' || typed(item)) continue;
        drafts.set(id, emails.get(id));
        fromList.set(id, emails.get(id));
        notes.delete(id);
        classes.set(item.class_name, (classes.get(item.class_name) || 0) + 1);
      }
      if (!classes.has(className)) className = classes.size === 1 ? [...classes.keys()][0] : '';
      classSelect.value = className;
      query = search.value = '';
      filter = 'none';
      pinned.clear();
      renderAll();
      return classes;
    }

    function unshown() {
      return [...slips.values()].filter(entry => !entry.kept).length + (bulk && !bulk.kept ? bulk.slips.length : 0);
    }
    /** Closes the panel unless work would be lost; true when it closed. */
    function requestClose() {
      if (running) {
        setStatus('Wait until the logins are finished, or press Stop after this one.', true);
        return false;
      }
      const n = unshown();
      if (n && !window.confirm((n === 1 ? '1 new password has' : n + ' new passwords have')
        + ' not been printed or copied. Close anyway? They will not be shown again.')) return false;
      dlg.close();
      return true;
    }
    dlg.addEventListener('cancel', event => {
      event.preventDefault();
      requestClose();
    });
    // The browser's Back button: close, or stay (and keep the address) if work would be lost.
    const onBack = () => {
      if (location.hash === LOGINS_HASH || !dlg.open) return;
      if (paste?.close) { if (!paste.back()) paste.close(); } // only the window on top, or one step in it
      else if (requestClose()) return;
      history.pushState({ stsoLogins: true }, '', pageUrl(LOGINS_HASH));
    };
    window.addEventListener('popstate', onBack);
    dlg.addEventListener('close', () => {
      window.removeEventListener('popstate', onBack);
      if (location.hash === LOGINS_HASH) {
        if (history.state?.stsoLogins) history.back();
        else history.replaceState(history.state, '', pageUrl());
      }
      loadSeq++;
      items = [];
      bulk = null;
      drafts.clear();
      fromList.clear();
      notes.clear();
      slips.clear();
      pinned.clear();
      clearSlipSheet();
      dlg.remove();
      loginPanel = null;
      root.classList.remove('stso-modal-open');
      if (opener?.isConnected) opener.focus();
    }, { once: true });

    main.append(intro, status, tools, pills, count, fillRow, results, list, bulkBar);
    dlg.append(head, main);
    results.hidden = bulkBar.hidden = fillRow.hidden = true;
    document.body.append(dlg);
    root.classList.add('stso-modal-open');
    dlg.showModal();
    if (location.hash !== LOGINS_HASH) history.pushState({ stsoLogins: true }, '', pageUrl(LOGINS_HASH));
    title.focus();
    load().then(ok => { if (ok) renderAll(); });
  }

  function disclosure(label, target, expanded) {
    const toggle = button('stso-action', label, () => {
      target.hidden = !target.hidden;
      toggle.setAttribute('aria-expanded', String(!target.hidden));
      window.dispatchEvent(new Event('resize'));
    });
    if (target.id) toggle.setAttribute('aria-controls', target.id);
    toggle.setAttribute('aria-expanded', String(expanded));
    target.hidden = !expanded;
    target.before(toggle);
    return toggle;
  }

  // Use the same menu entries APEX has authorised for this signed-in user.
  function homeControls(header) {
    const tree = document.querySelector('.t-Body-nav .t-TreeNav');
    const links = tree?.querySelectorAll('.a-TreeView-label');
    const picker = document.querySelector('.t-Body-nav .stso-theme-picker');
    const size = document.querySelector('.t-Body-nav .stso-size');
    if (!links?.length || !picker || !size) return;
    const tools = element('div', 'stso-tools');
    function panel(label, symbol) {
      const details = element('details', 'stso-menu');
      const trigger = element('summary', '');
      trigger.append(icon(symbol), label);
      const body = element('div', 'stso-popover');
      details.append(trigger, body);
      tools.append(details);
      details.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || !details.open) return;
        details.open = false;
        trigger.focus();
      });
      return body;
    }
    const linkNotes = {
      'Stock Dashboard': 'Availability & condition',
      'Loan Requests': 'Pending & past forms',
      'Hand-over and Returns': 'Issue & check-in items',
      'Loan Register': 'Full borrowing history',
      'Payments': 'RM 10 / RM 20 fee ledger',
      'Instruments': 'All 193 items & prices',
      'Members': 'Student profiles',
      'Committee Members': 'PINs & student posts',
      'Committee Loans': 'Read-only committee view',
      'Teachers': 'Teacher advisor list',
      'Sections': '20 orchestra sections',
      'Rental Rates': 'SHORT / LONG fee bands'
    };
    const menu = panel('All Records', 'menu');
    for (const [title, note, open] of [['Scan a label', 'Hand over, take back, count the store', openScan],
      ['Loan slips', 'Signatures and receipts, also of old loans', openSlips],
      ['Club loans', 'What other clubs have, and what stays at school', openClubs],
      ['Instrument record', 'Every instrument and the total worth, to print for the school', openRecord],
      ['Add a list', 'Many students or instruments at once, copied from Excel', openLists],
      ['Student logins', 'Website passwords for members', openStudentLogins],
      ['Emails', 'What students get by email, and whether it went out', openEmails],
      ['Teachers\u2019 sign-in', 'Your codes, and start codes for other teachers', openSignIn],
      ['Activity', 'Who did what in this app, and when', openActivity]]) {
      const link = button('stso-page-link', null, () => {
        const details = menu.parentElement;
        details.open = false;
        open(details.querySelector('summary'));
      });
      link.setAttribute('aria-haspopup', 'dialog');
      link.append(element('span', 'stso-link-title', title), element('span', 'stso-link-sub', note));
      menu.append(link);
    }
    for (const link of links) {
      const name = link.textContent.trim();
      const itemBtn = button('stso-page-link', null, () => link.click());
      itemBtn.append(element('span', 'stso-link-title', name));
      if (linkNotes[name]) itemBtn.append(element('span', 'stso-link-sub', linkNotes[name]));
      menu.append(itemBtn);
    }
    const rightTools = element('div', 'stso-tools-right');
    const quickSize = button('stso-quick-size', 'A+ Bigger Text', () => size.click());
    quickSize.setAttribute('aria-pressed', String(root.classList.contains('stso-large')));
    size.addEventListener('click', () => {
      quickSize.setAttribute('aria-pressed', String(root.classList.contains('stso-large')));
    });
    rightTools.append(quickSize);
    tools.append(rightTools);
    const display = panel('Display', 'display');
    rightTools.append(display.parentElement);
    display.append(element('strong', '', 'Colour'), picker, element('strong', '', 'Text size'), size);
    for (const event of ['click', 'focusin']) {
      document.addEventListener(event, e => {
        for (const item of tools.querySelectorAll('.stso-menu')) {
          if (!item.contains(e.target)) item.open = false;
        }
      });
    }
    header.append(tools);
    const logo = document.querySelector('.t-Header-logo-link .apex-logo-text');
    if (logo?.textContent.trim() === 'STSO Instruments · Teachers') {
      logo.replaceChildren('STSO ', element('span', 'stso-long-name', 'Instruments · '), 'Teachers');
    }
    document.body.classList.add('stso-home');
  }

  function addDashboard(main, region) {
    main.classList.add('stso-dashboard');
    const title = document.querySelector('.t-Body-title .stso-hero-photo');
    if (title) {
      const parent = title.parentElement;
      title.remove();
      if (!parent.childElementCount) parent.classList.add('stso-empty-title');
    }
    const header = element('div', 'stso-jobs');
    homeControls(header);
    const intro = element('div', 'stso-intro');
    const crest = element('div', 'stso-crest');
    crest.setAttribute('aria-hidden', 'true');
    intro.append(crest, element('p', 'stso-orchestra', 'Sam Tet Symphony Orchestra'),
      element('h1', '', 'Manage instrument loans'));
    header.append(intro);
    const grid = element('div', 'stso-tasks');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Choose a task');
    // These sit beside the title: each fills the screen when it is open.
    const more = element('div', 'stso-more');
    const openers = [
      ['stso-open-scan', 'scan', 'Scan a label', 'Hand over, take back or count with your phone', openScan],
      ['stso-open-slips', 'slip', 'Loan slips', 'Find any slip again, with its receipt', openSlips],
      ['stso-open-clubs', 'drum', 'Club loans', clubsNote, openClubs],
      ['stso-open-logins', 'key', 'Student logins', 'Create, reset or unlock website passwords', openStudentLogins]
    ].map(([name, symbol, title, note, open]) => {
      const opener = button('stso-open ' + name, null, () => open(opener));
      opener.setAttribute('aria-haspopup', 'dialog');
      const badge = element('span', 'stso-task-icon');
      badge.append(icon(symbol));
      const words = element('span', 'stso-task-words');
      words.append(element('span', 'stso-task-title', title), typeof note === 'string' ? element('span', 'stso-task-count', note) : note);
      opener.append(badge, words);
      return opener;
    });
    more.append(...openers);
    header.append(more, grid);
    region.before(header);
    // A bookmark or the Forward button can bring an address back while Home is open.
    const byAddress = () => {
      if (location.hash === LOGINS_HASH && !loginPanel) openStudentLogins(openers[openers.length - 1]);
      if (SCREENS[location.hash]) openScreen(location.hash);
    };
    byAddress();
    window.addEventListener('hashchange', byAddress);
    const report = main.querySelector('.t-IRR-region');
    if (report) {
      const stock = element('div', 'stso-stock');
      report.before(stock);
      stock.id = 'stso-stock';
      const toggle = disclosure('Stock report', stock, false);
      const availability = button('stso-live', 'Checking the instrument store…', () => {
        if (stock.hidden) toggle.click();
        toggle.focus({ preventScroll: true });
        toggle.scrollIntoView({ block: 'center' });
      });
      availability.setAttribute('aria-controls', stock.id);
      availability.setAttribute('title', 'View stock report');
      intro.append(availability);
      addSummary(stock, availability);
      stock.append(report);
    }
    window.dispatchEvent(new Event('resize'));
    return grid;
  }

  let openTask = () => {}; // set by mount: shows one of the four lists, filtered

  /** Who built this, at the end of every page. */
  function addCredits(main) {
    if (!main || document.querySelector('.stso-credits')) return;
    const line = element('p', 'stso-credits', 'Built free of charge by a team of Universiti Malaya undergraduates: ');
    line.append(element('b', '', 'Chew Wei Jian'), ', a former member of the orchestra who started the project, and ', element('b', '', 'Emmanuel Heng Zi Teng'), '. ');
    const notice = element('a', '', 'Privacy notice');
    notice.href = 'https://' + LOGIN_SITE + '/#/privacy';
    notice.target = '_blank';
    notice.rel = 'noopener';
    line.append(notice);
    main.after(line);
  }

  function mount() {
    addTextControl();
    const main = document.querySelector('.t-Body-contentInner');
    addCredits(main);
    const region = main?.querySelector('#todo');
    if (!region) return;
    let grid, previous, selected;
    function render() {
      const todo = region.querySelector('.todo');
      if (todo?.dataset.guard && previous !== todo) { previous = todo; unlock(todo); return; }
      if (!todo || previous === todo || !tasks.slice(0, 3).every(([key]) => todo.querySelector('#todo-' + key))) return;
      previous = todo;
      simplifyForms(todo);
      payments(todo);
      attachPaymentProofs(todo);
      attachSignatures(todo);
      countClubs(todo);
      welcome(todo);
      if (!grid) grid = addDashboard(main, region);
      const views = tasks.map(([key, title, symbol, unit]) => {
        const section = todo.querySelector('#todo-' + key);
        const count = section.querySelector('.todo-n').textContent;
        const tile = button('stso-task', null, () => {
          choose(key);
          // Keep the task switcher and the first record together on small screens.
          if (region.getBoundingClientRect().top > window.innerHeight / 2) {
            grid.scrollIntoView({ block: 'start' });
          }
        });
        tile.setAttribute('aria-controls', section.id);
        const badge = element('span', 'stso-task-icon');
        badge.append(icon(symbol));
        const words = element('span', 'stso-task-words');
        const detail = element('span', 'stso-task-count');
        detail.append(element('b', '', count), ' ' + unit);
        const late = section.querySelector('.todo-n.is-late');
        if (late) detail.append(' ', element('span', 'stso-overdue', late.textContent));
        words.append(element('span', 'stso-task-title', title), detail);
        const arrow = element('span', 'stso-arrow');
        arrow.append(icon('arrow'));
        tile.append(badge, words, arrow);
        return { key, tile, section, count };
      });
      function choose(key) {
        selected = key;
        for (const view of views) {
          view.tile.setAttribute('aria-pressed', String(view.key === key));
          view.section.hidden = view.key !== key;
        }
        const who = todo.querySelector('.todo-who');
        if (who) who.hidden = false;
      }
      grid.replaceChildren(...views.map(view => view.tile));
      choose(selected || views.find(view => Number(view.count) > 0)?.key || 'decide');
      openTask = (key, search) => {
        choose(key);
        const box = todo.querySelector('#todo-' + key + ' .stso-search');
        if (!box) return;
        box.value = search;
        box.dispatchEvent(new Event('input'));
        box.focus();
      };
    }
    // Dynamic Content replaces the whole list after a save. Keep the chosen job open.
    new MutationObserver(render).observe(region, { childList: true, subtree: true });
    render();
  }

  function addSummary(content, availability) {
    const bar = element('div', 'stso-summary');
    const status = element('span', 'stso-status');
    status.setAttribute('role', 'status');
    const details = element('div', 'stso-totals');
    const refresh = button('stso-refresh', 'Refresh', load);
    refresh.setAttribute('aria-label', 'Refresh stock totals');
    const printBtn = button('stso-print', 'Print summary', () => window.print());
    // Used about once a year, so it stands here and in All Records, not among the big buttons.
    const record = button('stso-print stso-open-record', 'Instrument record and worth', () => openRecord(record));
    record.setAttribute('aria-haspopup', 'dialog');
    bar.append(status, details, refresh, printBtn, record);
    content.append(bar);

    async function load(event) {
      if (refresh.disabled) return;
      refresh.disabled = true;
      status.textContent = 'Updating…';
      // Within the same minute the words end up the same, so let a person see this for a moment.
      const seen = new Promise(done => setTimeout(done, event?.type === 'click' ? 500 : 0));
      try {
        const data = await ask('todo_summary');
        await seen;
        const counts = ['instruments', 'available', 'on_loan', 'pending_requests', 'overdue'];
        if (!counts.every(key => Number.isInteger(data[key]) && data[key] >= 0)
            || data.available > data.instruments) throw new Error('Invalid counts');

        details.replaceChildren();
        const free = data.available + ' of ' + data.instruments + ' instruments free';
        availability.replaceChildren(element('b', '', data.available), ' of ' + data.instruments + ' instruments free', icon('arrow'));
        availability.classList.add('is-ready');
        details.append(element('span', '', free));
        for (const [key, label] of [['asset_value_rm', 'Store Value'], ['fees_collected_rm', 'Fees Collected']]) {
          if (!Number.isFinite(data[key])) continue;
          const item = element('span', 'stso-amount', label + ' ');
          item.append(element('b', '', 'RM' + data[key].toLocaleString('en-MY')));
          details.append(item);
        }
        status.textContent = updatedNow();
      } catch {
        availability.classList.remove('is-ready');
        availability.textContent = 'View stock report';
        status.textContent = 'Counts unavailable right now';
        details.replaceChildren();
      } finally {
        refresh.disabled = false;
      }
    }
    // The To do region refreshes after a teacher saves an action.
    window.apex?.jQuery?.('#todo').on('apexafterrefresh.stsoSummary', load);
    load();
  }

  // Wait for APEX to build the navigation tree before looking up shortcuts.
  if (document.readyState === 'complete') mount();
  else window.addEventListener('load', mount, { once: true });
})();
