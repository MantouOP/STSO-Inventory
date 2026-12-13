/* Enhancements for the STSO teachers' Universal Theme pages. */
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

  function addActions(content) {
    // Use the current user's APEX links, including their own session and checksums.
    const links = [...document.querySelectorAll('.t-TreeNav .a-TreeView-label')];
    const actions = element('div', 'stso-actions');
    for (const page of ['Loan Requests', 'Hand-over and Returns', 'Loan Register']) {
      const target = links.find(link => link.textContent.trim() === page);
      if (target) actions.append(button('stso-action', page, () => target.click()));
    }
    if (actions.childElementCount) content.append(actions);
  }

  function addSummary(hero, content) {
    const bar = element('div', 'stso-summary');
    const status = element('span', 'stso-status');
    status.setAttribute('role', 'status');
    const details = element('div', 'stso-totals');
    const refresh = button('stso-refresh', 'Refresh', load);
    refresh.setAttribute('aria-label', 'Refresh stock summary');
    bar.append(status, details, refresh);
    content.append(bar);

    const cards = element('div', 'stso-stats');
    cards.hidden = true;
    hero.after(cards);
    const metrics = [
      ['available', 'Free to Borrow', 'Available in the store'],
      ['on_loan', 'Out on Loan', 'Currently with members'],
      ['pending_requests', 'Waiting Approval', 'Teacher review needed'],
      ['overdue', 'Overdue Loans', 'Past the return date']
    ];

    async function load() {
      if (refresh.disabled) return;
      refresh.disabled = true;
      status.textContent = 'Updating summary…';
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch('/ords/stso-inventory/api/summary', {
          cache: 'no-store', credentials: 'omit', signal: controller.signal
        });
        if (!response.ok) throw new Error('Summary unavailable');
        const [data] = (await response.json()).items;
        const counts = ['instruments', ...metrics.map(([key]) => key)];
        if (!counts.every(key => Number.isInteger(data[key]) && data[key] >= 0)
            || data.available > data.instruments) throw new Error('Invalid counts');

        cards.replaceChildren(...metrics.map(([key, label, hint]) => {
          const card = element('div', 'stso-stat stso-' + key);
          const value = element('strong', '', data[key]);
          if (key === 'available') value.append(element('small', '', ' / ' + data.instruments));
          card.append(element('span', '', label), value, element('small', '', hint));
          return card;
        }));
        details.replaceChildren();
        if (data.instruments) {
          const percent = Math.round(100 * data.available / data.instruments);
          const meter = element('span', 'stso-meter');
          meter.style.setProperty('--free', percent + '%');
          details.append(meter, element('span', '', percent + '% free'));
        }
        for (const [key, label] of [['asset_value_rm', 'Store Value'], ['fees_collected_rm', 'Fees Collected']]) {
          if (!Number.isFinite(data[key])) continue;
          const item = element('span', 'stso-amount', label + ' ');
          item.append(element('b', '', 'RM' + data[key].toLocaleString('en-MY')));
          details.append(item);
        }
        status.textContent = 'Updated ' + new Date().toLocaleTimeString('en-GB', {
          timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit'
        });
        cards.hidden = false;
      } catch {
        status.textContent = 'Summary unavailable';
        details.replaceChildren();
        cards.hidden = true;
      } finally {
        clearTimeout(timeout);
        refresh.disabled = false;
      }
    }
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
    const brand = element('div', 'stso-school', 'SMJK Sam Tet, Ipoh · Est. 2006');
    brand.append(element('small', '', '怡保三德国民型中学交响乐团 · #STSOFOREVER'));
    for (const node of [...content.childNodes]) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
        node.replaceWith(element('p', 'stso-description', node.textContent.trim()));
      }
    }
    content.prepend(brand);
    addActions(content);
    addSummary(hero, content);
    window.dispatchEvent(new Event('resize'));
  }

  // Wait for APEX to build the navigation tree before looking up shortcuts.
  if (document.readyState === 'complete') mount();
  else window.addEventListener('load', mount, { once: true });
})();
