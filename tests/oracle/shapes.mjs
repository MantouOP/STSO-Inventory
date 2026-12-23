// The browser tests run on pretend databases (tests/teachers/mock-store.js and
// web/js/demo.js). This compares their answers with what the real database gave:
// the lines starting with JSON in the output of ajax_tests.sql. A pretend answer
// may leave something out, but whatever it gives must also come from the real one,
// under the same name, of the same kind and with dates written the same way.
//
//   node tests/oracle/shapes.mjs <output of ajax_tests.sql>
import { readFileSync } from 'node:fs';

const kind = (v) => {
  if (Array.isArray(v)) return 'list';
  if (typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v)) return `date like ${v.replace(/\d/g, '9')}`;
  return typeof v;
};
/** Adds every key of an answer to a Map: '.items[].code' → the kinds of value seen there. */
function collect(value, into, at = '') {
  if (Array.isArray(value)) value.forEach((x) => collect(x, into, `${at}[]`));
  else if (value && typeof value === 'object') {
    for (const [key, x] of Object.entries(value)) {
      if (x === null) continue; // an empty value is left out by the real one
      const path = `${at}.${key}`;
      if (!into.has(path)) into.set(path, new Set());
      into.get(path).add(kind(x));
      collect(x, into, path);
    }
  }
  return into;
}

const real = new Map();
const pretend = new Map();
// These three answer with the same instrument card (stso_store.write_item).
const SAME = { store_damage: 'store_find', store_fixed: 'store_find' };
const note = (all, name, answer) => {
  const job = SAME[name] || name;
  collect(answer, all.get(job) || all.set(job, new Map()).get(job));
};

for (const [, job, , json] of readFileSync(process.argv[2], 'utf8').matchAll(/^JSON (\S+)( [a-z ]+)? (\{.*\})\s*$/gm)) note(real, job, JSON.parse(json));

// The teachers' page: the same steps as in ajax_tests.sql.
const { store } = await import('../teachers/mock-store.js');
const ask = (x01, rest = {}) => { const a = store({ x01, ...rest }); note(pretend, x01, a); return a; };
ask('sign_list');
ask('sign_view', { x02: 41 });
ask('sign_view', { x02: 42 });
ask('store_codes');
for (const x03 of ['Violin-7', 'Flute-2', 'Trumpet-1', 'Violin-1', 'Cello-2']) ask('store_find', { x03 });
ask('store_damage', { x03: 'Violin-1', x04: 'Crack near the bridge' });
ask('store_repairs');
ask('store_fixed', { x03: 'Violin-1', x04: 'Glued', x06: 'Good', x07: '45.50' });
const { check } = ask('store_check_start');
ask('store_check_tick', { x02: check.check_id, x03: 'Violin-1', x04: '1' });
ask('store_check');
ask('store_check_finish', { x02: check.check_id });
ask('store_check_view', { x02: check.check_id });
ask('store_check');

// The students' website: the demo, and the samples that the other tests use.
const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
globalThis.sessionStorage = globalThis.localStorage;
const { demoPost } = await import('../../web/js/demo.js');
const { PROMISE } = await import('../../web/js/promise.js');
for (const email of ['m-1004@moe-dl.edu.my', 'm-1001@moe-dl.edu.my']) {
  const { body: { token } } = await demoPost('auth/login', { email, password: 'Bow-and-Strings' });
  const { body: data } = await demoPost('me/data', { token });
  note(pretend, 'me/data', data);
  const code = data.instruments.find((i) => i.state === 'Available').code;
  const { body: sent } = await demoPost('me/request', { token, codes: code, due_month: data.summary.as_of.slice(0, 4) - -1 + '-01',
    terms: PROMISE.version, agree: '1', signature: 'M10 120L40 60L80 150L120 70L160 140L220 90L300 130' });
  note(pretend, 'me/request', sent);
  note(pretend, 'me/signature', (await demoPost('me/signature', { token, loan_id: sent.loan_id })).body);
}
for (const f of ['member', 'committee']) {
  const { note: about, ...data } = JSON.parse(readFileSync(new URL(`../fixtures/me-data-${f}.json`, import.meta.url), 'utf8'));
  note(pretend, 'me/data', data);
}

let bad = 0;
for (const [job, keys] of pretend) {
  if (!real.has(job)) { bad += 1; console.log(`FAIL  ${job}: the real database was not asked`); continue; }
  const wrong = [];
  for (const [path, kinds] of keys) {
    const known = real.get(job).get(path);
    if (!known) wrong.push(`${path} never comes from the real database`);
    else for (const k of kinds) if (!known.has(k)) wrong.push(`${path} is ${k}, but really ${[...known].join(' or ')}`);
  }
  const extra = [...real.get(job).keys()].filter((p) => !keys.has(p));
  bad += wrong.length;
  console.log(wrong.length ? `FAIL  ${job}: ${wrong.join('; ')}` : `PASS  ${job}: ${keys.size} keys as in the real database`);
  if (extra.length) console.log(`      only the real one gives ${extra.join(', ')}`);
}
if (bad) { console.log(`${bad} differences between the real and the pretend databases.`); process.exit(1); }
