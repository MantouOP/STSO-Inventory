/* Enhancements for the STSO teachers' Universal Theme pages: a dashboard of four
   big task tiles with live counts, and a Larger Text switch under the theme picker. */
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
    handover: 'M7 7h10l-3-3M17 17H7l3 3M4 12h16',
    payment: 'M3 7h18v10H3zM3 11h18M7 15h3',
    register: 'M6 4h12v16H6zM9 8h6M9 12h6M9 16h4'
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

  // The four everyday jobs. Each tile clicks the signed-in teacher's own APEX
  // menu entry, so sessions, checksums and authorisation stay with APEX.
  const TASKS = [
    { page: 'Loan Requests', icon: 'approve', title: 'Approve requests', hint: 'Say yes or no to new requests', count: 'pending_requests' },
    { page: 'Hand-over and Returns', icon: 'handover', title: 'Hand over or return', hint: 'Record a collection or a return', count: 'on_loan' },
    { page: 'Payments', icon: 'payment', title: 'Record a payment', hint: 'RM10 up to 2 months, RM20 longer' },
    { page: 'Loan Register', icon: 'register', title: 'Loan register', hint: 'Every loan, past and present' }
  ];

  function addTasks(content) {
    const links = [...document.querySelectorAll('.t-TreeNav .a-TreeView-label')];
    const grid = element('div', 'stso-tasks');
    const tiles = {};
    for (const task of TASKS) {
      const target = links.find(link => link.textContent.trim() === task.page);
      if (!target) continue;
      const tile = button('stso-task', null, () => target.click());
      const iconBox = element('span', 'stso-task-icon');
      iconBox.append(icon(task.icon));
      const count = element('span', 'stso-task-count');
      tile.append(iconBox, count, element('span', 'stso-task-title', task.title), element('span', 'stso-task-hint', task.hint));
      tile.setAttribute('aria-label', task.title + '. ' + task.hint);
      grid.append(tile);
      tiles[task.page] = { tile, count, task };
    }
    if (grid.childElementCount) content.append(grid);
    return tiles;
  }

  function showCounts(tiles, data) {
    for (const { tile, count, task } of Object.values(tiles)) {
      tile.querySelector('.stso-flag')?.remove();
      if (!task.count) continue;
      const n = data ? data[task.count] : null;
      count.textContent = n == null ? '' : String(n);
      let label = task.title + '. ' + task.hint;
      if (n != null) label += '. ' + n + (task.count === 'on_loan' ? ' out on loan' : ' waiting');
      if (task.count === 'pending_requests') tile.classList.toggle('is-hot', n > 0);
      if (task.count === 'on_loan' && data && data.overdue > 0) {
        tile.append(element('span', 'stso-flag', data.overdue + ' overdue'));
        label += ', ' + data.overdue + ' overdue';
      }
      tile.setAttribute('aria-label', label);
    }
  }

  function addSummary(content, tiles) {
    const bar = element('div', 'stso-summary');
    const status = element('span', 'stso-status');
    status.setAttribute('role', 'status');
    const details = element('div', 'stso-totals');
    const refresh = button('stso-refresh', 'Refresh', load);
    refresh.setAttribute('aria-label', 'Refresh the counts');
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

        showCounts(tiles, data);
        details.replaceChildren();
        if (data.instruments) {
          const percent = Math.round(100 * data.available / data.instruments);
          const meter = element('span', 'stso-meter');
          meter.style.setProperty('--free', percent + '%');
          details.append(meter, element('span', '', data.available + ' of ' + data.instruments + ' free'));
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
        showCounts(tiles, null);
      } finally {
        clearTimeout(timeout);
        refresh.disabled = false;
      }
    }
    // The To do region refreshes after a teacher saves an action.
    window.apex?.jQuery?.('#todo').on('apexafterrefresh.stsoSummary', load);
    load();
  }

  function mount() {
    addTextControl();
    const hero = document.querySelector('.t-Body-title .stso-hero-photo');
    const content = hero?.querySelector('.t-HeroRegion-col--content');
    const main = document.querySelector('.t-Body-contentInner');
    if (!content || !main) return;

    // Keep the dashboard out of APEX's sticky title so the report can scroll.
    const title = hero.parentElement;
    main.prepend(hero);
    if (!title.childElementCount) title.classList.add('stso-empty-title');
    const brand = element('div', 'stso-school', 'Sam Tet Symphony Orchestra');
    brand.append(element('small', '', 'SMJK Sam Tet, Ipoh · Teachers'));
    for (const node of [...content.childNodes]) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
        node.replaceWith(element('p', 'stso-description', node.textContent.trim()));
      }
    }
    content.prepend(brand);
    const tiles = addTasks(content);
    addSummary(content, tiles);
    window.dispatchEvent(new Event('resize'));
  }

  // Wait for APEX to build the navigation tree before looking up shortcuts.
  if (document.readyState === 'complete') mount();
  else window.addEventListener('load', mount, { once: true });
})();
