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
    const menu = panel('More Settings', 'menu');
    for (const link of links) {
      menu.append(button('stso-page-link', link.textContent.trim(), () => link.click()));
    }
    const display = panel('Display', 'display');
    display.append(element('strong', '', 'Colour'), picker, element('strong', '', 'Text size'), size);
    for (const event of ['click', 'focusin']) {
      document.addEventListener(event, e => {
        for (const item of tools.children) {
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
        if (who) who.hidden = key === 'handover' || key === 'pay';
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
