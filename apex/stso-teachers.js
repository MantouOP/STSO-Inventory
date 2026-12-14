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
    display: 'M2 18 8 4l6 14M4 13h8M16 10h6m-3 0v8'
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

  async function receiptRequest(job, proof = {}, reason = '') {
    const result = await apex.server.process('TODO_ACTION', {
      x01: job, x02: proof.loan_id, x03: proof.proof_id, x04: proof.revision, x06: reason
    }, { dataType: 'json' });
    if (!result?.ok) throw new Error('Refresh the list and check the receipt again.');
    return result;
  }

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
      const actBtn = event.target.closest('[data-todo="approve"], [data-todo="reject"], [data-todo="return"], [data-todo="handover"]');
      if (!actBtn) return;
      if (actBtn.dataset.stsoBusy === '1') {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      actBtn.dataset.stsoBusy = '1';
      setTimeout(() => { delete actBtn.dataset.stsoBusy; }, 2500);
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
    header.append(grid);
    region.before(header);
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

  function mount() {
    addTextControl();
    const main = document.querySelector('.t-Body-contentInner');
    const region = main?.querySelector('#todo');
    if (!region) return;
    let grid, previous, selected;
    function render() {
      const todo = region.querySelector('.todo');
      if (!todo || previous === todo || !tasks.slice(0, 3).every(([key]) => todo.querySelector('#todo-' + key))) return;
      previous = todo;
      simplifyForms(todo);
      payments(todo);
      attachPaymentProofs(todo);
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
        const detail = element('span', 'stso-task-count', count + ' ' + unit);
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
    bar.append(status, details, refresh, printBtn);
    content.append(bar);

    async function load() {
      if (refresh.disabled) return;
      refresh.disabled = true;
      status.textContent = 'Updating…';
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch('/ords/stso-inventory/api/summary', {
          cache: 'no-store', credentials: 'omit', signal: controller.signal
        });
        if (!response.ok) throw new Error('Summary unavailable');
        const [data] = (await response.json()).items;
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
        status.textContent = 'Updated ' + new Date().toLocaleTimeString('en-GB', {
          timeZone: 'Asia/Kuala_Lumpur', hour: 'numeric', minute: '2-digit', hour12: true
        });
      } catch {
        availability.classList.remove('is-ready');
        availability.textContent = 'View stock report';
        status.textContent = 'Counts unavailable right now';
        details.replaceChildren();
      } finally {
        clearTimeout(timeout);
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
