/* A fake of the few APEX pieces page 1 uses, for tests/teachers/index.html.
   apex.server.process('TODO_ACTION') answers the Student logins jobs the way
   docs/LOGIN_API.md says, asks mock-store.js about signatures and the scanner, and
   says "Saved." for the other to-do jobs. Made-up names only.
   The click handler at the end copies the to-do script in sql/10_teacher_todo.sql. */
(() => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
  const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const classes = { '4 Cemerlang': ['Ahmad Faris', 'Chong Mei Ling', 'Daniel Raj', 'Lee Wen Xin', 'Muhammad Aiman', 'Nur Aisyah', 'Ong Kai Jie', 'Tan Wei Ming', 'Vanessa Lim', 'Yap Zi Hao'],
    '5 Bestari': ['Lim Jia Hui', 'Goh Shu Fen', 'Hafiz Rahman', 'Kavitha Devi', 'Koh Jun Wei', 'Ng Pei Shan', 'Siti Nurhaliza binti Abdullah Rahman', 'Teo Kah Seng', 'Wong Li Ying', 'Zulkifli Hassan'],
    '5 Dinamik': ['Alicia Tan', 'Bryan Chew', 'Chloe Ho', 'Elaine Foo', 'Gavin Loh', 'Isaac Yeoh', 'Joanne Kok', 'Marcus Low', 'Priya Nair', 'Shawn Leong'] };
  const posts = { 'Lim Jia Hui': 'President', 'Tan Wei Ming': 'Secretary', 'Alicia Tan': 'Treasurer' };
  const states = ['active', 'none', 'temp', 'active', 'none', 'locked', 'expired', 'active', 'off', 'none'];
  const db = []; let id = 1;
  for (const [cls, names] of Object.entries(classes)) {
    names.forEach((name, i) => {
      let state = states[i];
      if (cls === '5 Dinamik') state = i < 7 ? 'none' : states[i];
      if (location.search.includes('allnone')) state = 'none';
      const row = { member_id: id, name, class_name: cls, post: posts[name] || null, email: null, state, locked_until: null, last_login: null };
      if (state !== 'none') row.email = 'm-' + (1000000 + id * 137) + '@moe-dl.edu.my';
      if (state === 'active' || state === 'locked') row.last_login = addDays(today, -(id % 9)) + ' 0' + (id % 9) + ':15';
      if (state === 'locked') row.locked_until = today + ' 14:32';
      db.push(row); id++;
    });
  }
  db.find(r => r.name === 'Tan Wei Ming').email = 'tanweiming@moe-dl.edu.my';
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const pw = () => { let s = ''; for (let i = 0; i < 8; i++) s += A[Math.floor(Math.random() * A.length)]; return s.slice(0, 4) + '-' + s.slice(4); };
  const ok = (extra, message) => Object.assign({ ok: true, message: message || 'Done.' }, extra);
  const no = message => ({ ok: false, message });
  const RE = /^[a-z0-9._%+-]+@moe-dl\.edu\.my$/;
  const store = import('./mock-store.js');
  const original = document.querySelector('#todo .todo').cloneNode(true); // the list before the page's script changes it
  window.mockLog = [];
  window.mockNext = null; // 'network' | {ok:false,...}
  function handle(d) {
    const job = d.x01; const m = db.find(r => r.member_id === Number(d.x02));
    if (job === 'proof_list') return ok({ items: [] });
    if (job === 'login_list') return ok({ items: db.map(r => ({ ...r })) });
    if (!job.startsWith('login_')) return ok({}, 'Saved.');
    if (!m) return no('That member no longer exists. Refresh the list.');
    const slip = () => ({ name: m.name, class_name: m.class_name, email: m.email, temp_password: pw(), expires: addDays(today, 7) });
    const email = String(d.x03 || '').trim().toLowerCase();
    const dupe = () => db.find(r => r.email === email && r !== m);
    switch (job) {
      case 'login_create':
        if (m.state !== 'none') return no(m.name + ' already has a login. Use Reset password instead.');
        if (!RE.test(email)) return no('Use the student\'s MOE email, ending in @moe-dl.edu.my.');
        if (dupe()) return no('That email is already used by ' + dupe().name + '.');
        Object.assign(m, { email, state: 'temp' });
        return ok({ slip: slip() }, 'Login made for ' + m.name + '. Give them the slip.');
      case 'login_reset':
        if (m.state === 'none') return no(m.name + ' has no login yet. Use Create login.');
        Object.assign(m, { state: 'temp', locked_until: null });
        return ok({ slip: slip() }, 'New temporary password made for ' + m.name + '. Their old sessions have ended.');
      case 'login_email':
        if (!RE.test(email)) return no('Use the student\'s MOE email, ending in @moe-dl.edu.my.');
        if (dupe()) return no('That email is already used by ' + dupe().name + '.');
        m.email = email; return ok({}, 'Email changed for ' + m.name + '. They have been signed out.');
      case 'login_unlock':
        if (m.state !== 'locked') return no(m.name + ' is not locked.');
        Object.assign(m, { state: m.last_login ? 'active' : 'temp', locked_until: null });
        return ok({}, m.name + ' is unlocked.');
      case 'login_off':
        m.state = 'off'; return ok({}, m.name + '\'s login is turned off.');
    }
    return no('Unknown job.');
  }
  window.apex = {
    server: { process(name, data) {
      window.mockLog.push({ name, ...data });
      const p = new Promise((resolve, reject) => setTimeout(async () => {
        const next = window.mockNext; window.mockNext = null;
        if (next === 'network') return reject(new Error('net'));
        if (next) return resolve(next);
        const answer = (await store).store(data) || handle(data);
        resolve(JSON.parse(JSON.stringify(answer)));
      }, 120));
      // APEX returns a jQuery promise: .done() and .fail() as well as .then()
      p.done = (f) => { p.then(f, () => {}); return p; };
      p.fail = (f) => { p.catch(f); return p; };
      return p;
    } },
    region() {
      return { async refresh() {
        const { prune } = await store;
        document.querySelector('#todo .todo').replaceWith(prune(original));
      } };
    },
    message: {
      showPageSuccess(m) { window.mockLog.push({ success: m }); },
      showErrors(e) { window.mockLog.push({ errors: e }); },
      clearErrors() {},
      confirm(q, cb) { window.mockLog.push({ confirm: q }); cb(true); }
    }
  };
  window.mockDb = db;

  // The to-do buttons, as in sql/10_teacher_todo.sql.
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-todo]');
    if (!btn || !btn.closest('.todo')) return;
    const job = btn.dataset.todo;
    const box = btn.closest('li, .todo-card');
    const panel = box && box.querySelector('.todo-panel');
    if (job === 'open') {
      btn.closest('.todo').querySelectorAll('.todo-panel').forEach((p) => { p.hidden = true; });
      panel.hidden = false;
      const first = panel.querySelector('select, input');
      if (first) first.focus();
      return;
    }
    if (job === 'close') { btn.closest('.todo-panel').hidden = true; return; }
    window.apex.server.process('TODO_ACTION', { x01: job, x02: btn.dataset.loan, x03: btn.dataset.code || '' });
  });
})();
