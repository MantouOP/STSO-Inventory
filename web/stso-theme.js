/* Shared by the public website and Oracle APEX. Load before paint where possible. */
(() => {
  'use strict';
  const key = 'stso-inventory-theme';
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const bar = document.querySelector('meta[name="theme-color"]');
  let mode = 'auto';
  let picker;

  function apply(value) {
    mode = value === 'light' || value === 'dark' ? value : 'auto';
    const dark = mode === 'dark' || (mode === 'auto' && system.matches);
    const theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.stsoTheme = theme;
    if (bar) bar.content = bar.dataset[theme] || (dark ? '#111113' : '#f9fafb');
    if (picker) picker.querySelector('input[value="' + mode + '"]').checked = true;
  }

  try { mode = localStorage.getItem(key); } catch { /* Storage may be blocked. */ }
  apply(mode);
  system.addEventListener('change', () => apply(mode));
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });

  function mount() {
    const slot = document.getElementById('stso-theme-slot');
    const tree = document.querySelector('.t-Body-nav .t-TreeNav');
    if (!slot && !tree) return; // APEX login or modal page
    picker = document.createElement('div');
    picker.className = 'stso-theme-picker';
    picker.setAttribute('role', 'radiogroup');
    picker.setAttribute('aria-label', 'Theme');
    picker.innerHTML = `
      <label title="Light">
        <input type="radio" name="stso-theme" value="light">
        <span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>Light</span>
      </label>
      <label title="Dark">
        <input type="radio" name="stso-theme" value="dark">
        <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/></svg>Dark</span>
      </label>
      <label title="Follow your device theme">
        <input type="radio" name="stso-theme" value="auto" checked>
        <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v2M5 5l1.5 1.5m11 0L19 5M2 12h2m16 0h2M7 12a5 5 0 0 1 10 0M3 16h18M8 20h8"/></svg>Auto</span>
      </label>
    `;
    if (slot) slot.replaceWith(picker);
    else tree.after(picker);
    apply(mode);
    picker.addEventListener('change', (event) => {
      apply(event.target.value);
      try { localStorage.setItem(key, mode); } catch { /* Keep this page's choice. */ }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
