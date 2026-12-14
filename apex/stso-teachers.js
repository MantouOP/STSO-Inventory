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
  const root = document.documentElement;
  try {
    root.classList.toggle('stso-large', localStorage.getItem(sizeKey) === 'true');
  } catch { /* Browser storage is optional. */ }

  function addTextControl() {
    const picker = document.querySelector('.t-Body-nav .stso-theme-picker');
    if (!picker || document.querySelector('.stso-size')) return;
    const toggle = button('stso-size', 'Larger Text', () => {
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
    return: 'M9 6l-6 6 6 6M3 12h16M21 4v16'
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
    ['decide', 'Approve Requests', 'approve'],
    ['handover', 'Hand Over', 'handover'],
    ['out', 'Return Instrument', 'return'],
    ['pay', 'Record Payment', 'payment']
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
      info.append(card.querySelector('.todo-name').cloneNode(true),
        card.querySelector('.todo-meta').cloneNode(true), element('p', 'todo-items', codes.join(', ')));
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

  function simplifyForms(todo) {
    const label = todo.querySelector('label[for="todo-teacher"]');
    if (label) {
      label.textContent = 'Choose your name for the record';
      todo.addEventListener('click', event => {
        const teacher = todo.querySelector('#todo-teacher');
        if (teacher && !teacher.value && event.target.closest('[data-todo="approve"], [data-todo="reject"], [data-todo="return"]')) {
          event.stopPropagation();
          teacher.focus();
          teacher.setCustomValidity('Choose your name before saving.');
          teacher.reportValidity();
          teacher.setCustomValidity('');
        }
      });
    }
    for (const paid of todo.querySelectorAll('[data-todo="paid"]')) paid.textContent = 'Mark paid';
    for (const panel of todo.querySelectorAll('#todo-decide .todo-panel')) {
      const input = panel.querySelector('input');
      panel.querySelector('label').textContent = 'Reason for the student. Choose one or type your own.';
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

  function addDashboard(main, region) {
    main.classList.add('stso-dashboard');
    const title = document.querySelector('.t-Body-title .stso-hero-photo');
    if (title) {
      const parent = title.parentElement;
      title.remove();
      if (!parent.childElementCount) parent.classList.add('stso-empty-title');
    }
    const tree = document.querySelector('.t-Body-nav .t-TreeNav');
    if (tree) disclosure('More Settings', tree, false).classList.add('stso-settings');

    const header = element('div', 'stso-jobs');
    header.append(element('h1', '', 'Instrument loans'));
    const grid = element('div', 'stso-tasks');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Choose a task');
    header.append(grid);
    region.before(header);
    const report = main.querySelector('.t-IRR-region');
    if (report) {
      const stock = element('div', 'stso-stock');
      report.before(stock);
      disclosure('Stock report', stock, false);
      addSummary(stock);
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
      if (!grid) grid = addDashboard(main, region);
      const views = tasks.map(([key, title, symbol]) => {
        const section = todo.querySelector('#todo-' + key);
        const count = section.querySelector('.todo-n').textContent;
        const tile = button('stso-task', null, () => choose(key));
        tile.setAttribute('aria-controls', section.id);
        tile.append(icon(symbol), element('span', 'stso-task-count', count), element('span', 'stso-task-title', title));
        const late = section.querySelector('.todo-n.is-late');
        if (late) tile.append(element('span', 'todo-n is-late', late.textContent));
        return { key, tile, section, count };
      });
      function choose(key) {
        selected = key;
        for (const view of views) {
          view.tile.setAttribute('aria-pressed', String(view.key === key));
          view.section.hidden = view.key !== key;
        }
        const who = todo.querySelector('.todo-who');
        if (who) who.hidden = key === 'handover' || key === 'pay';
      }
      grid.replaceChildren(...views.map(view => view.tile));
      choose(selected || views.find(view => Number(view.count) > 0)?.key || 'decide');
    }
    // Dynamic Content replaces the whole list after a save. Keep the chosen job open.
    new MutationObserver(render).observe(region, { childList: true, subtree: true });
    render();
  }

  function addSummary(content) {
    const bar = element('div', 'stso-summary');
    const status = element('span', 'stso-status');
    status.setAttribute('role', 'status');
    const details = element('div', 'stso-totals');
    const refresh = button('stso-refresh', 'Refresh', load);
    refresh.setAttribute('aria-label', 'Refresh stock totals');
    bar.append(status, details, refresh);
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
        if (data.instruments) {
          details.append(element('span', '', data.available + ' of ' + data.instruments + ' free'));
        }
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
