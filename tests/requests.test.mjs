// Requests that are withdrawn, that others want too, or that nobody collected: what the
// student website makes of the database's answers (web/js/model.js, api.js, pages/status.js).
// Every answer comes from here. tests/e2e-demo.test.mjs does the same in a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import page from '../web/js/pages/status.js';
import { session, store, loadData, onStore } from '../web/js/api.js';
import { build, groupRequests } from '../web/js/model.js';
import { demoPost } from '../web/js/demo.js';
import { TERMS } from '../web/js/agreement.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/me-data-${name}.json`, import.meta.url)));
const TOKEN = 'A'.repeat(64);

/** Builds the records and fails when a check inside build() does. */
function records(j) {
  const wrong = [];
  const real = console.assert;
  console.assert = (ok, ...words) => { if (!ok) wrong.push(words.join(' ')); };
  try { const m = build(j); assert.deepEqual(wrong, []); return m; } finally { console.assert = real; }
}

test('what others have asked for is counted, for a student and for the committee', () => {
  const committee = fixture('committee');
  const waits = (code, name) => new Set(committee.loans.filter((l) => l.instrument_code === code && l.status === 'Pending' && l.member_name !== name).map((l) => l.member_name)).size;
  for (const j of [committee, fixture('member')]) {
    const m = records({ ...j, loans: j.loans || [] });
    for (const i of m.instruments) assert.equal(i.asked, waits(i.code, j.me.name), `${i.code}, seen by ${j.me.name}`);
    assert.ok(m.instruments.some((i) => i.asked));
  }
});

test('approved and never collected: over for the student, and a kind of its own for the committee', () => {
  const j = fixture('committee');
  for (const l of j.loans.filter((x) => x.loan_id === 16)) Object.assign(l, { status: 'Closed', item_state: 'Closed', decision_date: '2026-12-10', remark: 'Not collected by 24 Dec 2026' });
  j.summary.pending_requests -= 1;
  const m = records(j);
  assert.equal(m.reqs.find((r) => r.id === 16).kind, 'Not collected');
  assert.equal(m.byCode['Trumpet-2'].state, 'Available', 'others can have it');
  const item = (loan_id, item_state) => ({ loan_id, item_state });
  const { open, past } = groupRequests([item(5, 'Pending'), item(4, 'Closed'), item(3, 'Returned'), item(3, 'Out'), item(2, 'Rejected')]);
  assert.deepEqual([open.map((g) => g[0].loan_id), past.map((g) => g[0].loan_id)], [[5, 3], [4, 2]]);
});

/** My Request with one request that waits. answers: what the database says next, by route. */
function signedIn(t, answers) {
  const asked = [];
  globalThis.document = { querySelector: () => ({ focus() {} }) };
  globalThis.location = { hash: '#/my-request' };
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (url, { body }) => {
    const route = url.split('/api/')[1];
    asked.push(`${route} ${new URLSearchParams(body).get('loan_id') || ''}`.trim());
    return answers[route]();
  });
  t.after(() => { page.reset(); session.clear(); delete globalThis.document; delete globalThis.location; });
  session.save({ token: TOKEN, until: Date.now() + 3600e3, remember: false, me: fixture('member').me });
  return asked;
}
const WAITS = { loan_id: 901, instrument_code: 'Violin-1', section_name: 'Violin', brand: 'Yamaha', status: 'Pending', item_state: 'Pending', request_date: '2026-12-14', due_date: '2027-06-30' };
const data = (requests) => Response.json({ ...fixture('member'), requests });
const press = (action) => page.onAction(action, { dataset: { loan: '901' } });

test('without internet nothing is lost, and a second try finds out what became of the first', async (t) => {
  let rows = [WAITS];
  const answers = { 'me/data': () => data(rows), 'me/withdraw': () => { throw new TypeError('Failed to fetch'); } };
  const asked = signedIn(t, answers);
  await loadData();
  assert.match(page.render(), /Withdraw this request/);
  await press('withdraw');
  assert.match(page.render(), /Withdraw request 901\?/);
  assert.deepEqual(asked, ['me/data'], 'only a question so far');

  await press('withdraw-yes');
  assert.match(page.render(), /The school database didn&#39;t answer\. Try again in a minute\./);
  assert.match(page.render(), /data-action="withdraw-yes"/, 'the question is still there');

  // That one did arrive, only its answer did not.
  rows = [];
  answers['me/withdraw'] = () => Response.json({ ok: false, message: 'You have no request with that number.' }, { status: 404 });
  await Promise.all([press('withdraw-yes'), press('withdraw-yes')]); // pressed twice
  assert.match(page.render(), /Request 901 for Violin-1 is withdrawn\./);
  assert.doesNotMatch(page.render(), /You have no request|t answer|Waiting for a teacher/);
  assert.equal(asked.filter((a) => a === 'me/withdraw 901').length, 2, 'once for each try');
});

test('a refusal is shown in the words of the database', async (t) => {
  const answers = { 'me/data': () => data([WAITS]), 'me/withdraw': () => Response.json({ ok: false, message: 'You have withdrawn 5 requests <today>.' }, { status: 400 }) };
  signedIn(t, answers);
  await loadData();
  await press('withdraw');
  await press('withdraw-yes');
  assert.match(page.render(), /role="alert"[^]*You have withdrawn 5 requests &lt;today&gt;\./);
  assert.match(page.render(), /Waiting for a teacher/);
  assert.doesNotMatch(page.render(), /withdraw-yes|is withdrawn/);
  await press('withdraw');
  assert.doesNotMatch(page.render(), /You have withdrawn 5/, 'gone when they ask again');
});

test('a database without this route is not taken for a yes', async (t) => {
  const answers = { 'me/data': () => data([WAITS]), 'me/withdraw': () => Response.json({ code: 'NotFound', message: 'The request could not be mapped to any database.' }, { status: 404 }) };
  signedIn(t, answers);
  await loadData();
  await press('withdraw');
  await press('withdraw-yes');
  assert.match(page.render(), /role="alert"[^]*The request could not be withdrawn\. Ask an orchestra teacher to turn it down\./);
  assert.match(page.render(), /Waiting for a teacher/);
  assert.doesNotMatch(page.render(), /is withdrawn|mapped/);
});

test('a list that was asked for before the change is never shown after it', async (t) => {
  let rows = [WAITS];
  let release = null;
  const answers = {
    'me/data': async () => { const then = rows; if (release === false) await new Promise((go) => { release = go; }); return data(then); },
    'me/withdraw': () => { rows = []; return Response.json({ ok: true }); },
  };
  const asked = signedIn(t, answers);
  await loadData();
  await press('withdraw');
  release = false; // from now on the list takes its time
  const slow = loadData();
  await new Promise((go) => { setTimeout(go, 0); });
  const seen = [];
  onStore(() => seen.push(store.requests.length));
  await press('withdraw-yes');
  const answer = release;
  release = null;
  answer();
  await slow;
  assert.deepEqual([...new Set(seen)], [0]);
  assert.equal(store.busy, false);
  assert.deepEqual(asked, ['me/data', 'me/data', 'me/withdraw 901', 'me/data']);
});

test('the demo keeps the rules of the database: one request at a time, five withdrawals on one day', async (t) => {
  const kept = new Map();
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  t.after(() => { delete globalThis.localStorage; });
  const { body: { token } } = await demoPost('auth/login', { email: 'm-1004@moe-dl.edu.my', password: 'Bow-and-Strings' });
  const month = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 7);
  const send = () => demoPost('me/request', { token, codes: 'Violin-1', due_month: month, terms: TERMS.version, agree: '1', typed_name: 'Muhammad Haziq bin Rahman', parent: 'adult' });
  for (let k = 1; k <= 6; k += 1) {
    const { body: { ok, loan_id: id } } = await send();
    assert.ok(ok, `request ${k}`);
    if (k === 1) {
      assert.equal((await send()).body.message, `Your request ${id} is still waiting for a teacher. To ask for something else, withdraw it under My Request first.`);
      assert.equal((await demoPost('me/withdraw', { token, loan_id: 16 })).status, 404, 'somebody else\'s');
    }
    const { status, body } = await demoPost('me/withdraw', { token, loan_id: id });
    if (k <= 5) assert.deepEqual([status, body], [200, { ok: true }]);
    else assert.deepEqual([status, body.message], [400, 'You have withdrawn 5 requests today, and that is the most for one day. Ask an orchestra teacher to turn this one down.']);
  }
});
