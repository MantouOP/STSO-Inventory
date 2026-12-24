// Run with node --test tests/. All API responses are local fixtures.
// My Request after sign-in: the receipt upload goes to me/payment-proof with the
// session token only (no name, class or IC digits), and the card follows the
// receipt through Submitted, Rejected, resubmitted and Verified.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import page from '../web/js/pages/status.js';
import { session, loadData } from '../web/js/api.js';

const base = JSON.parse(readFileSync(new URL('./fixtures/me-data-member.json', import.meta.url)));
const TOKEN = 'A'.repeat(64);

test('one transfer per request, including correction and refresh', async (t) => {
  const item = {
    loan_id: 901, instrument_code: 'Test-1', section_name: 'Violin',
    status: 'Approved', item_state: 'Approved', fee_due_rm: 10,
    request_date: '2026-12-01', decision_date: '2026-12-02', due_date: '2027-01-31'
  };
  const file = new Blob(['fixture'], { type: 'image/png' });
  const canvas = {
    getContext: () => ({ fillRect() {}, drawImage() {} }),
    toDataURL: () => 'data:image/jpeg;base64,/9j/fixture'
  };
  globalThis.document = {
    createElement: () => canvas,
    querySelector: () => ({ focus() {} })
  };
  globalThis.location = { hash: '#/my-request' };
  globalThis.Image = class {
    width = 100;
    height = 200;
    set src(value) { queueMicrotask(() => this.onload()); }
  };
  t.after(() => { delete globalThis.document; delete globalThis.location; delete globalThis.Image; session.clear(); });

  session.save({ token: TOKEN, until: Date.now() + 3600e3, remember: false, me: base.me });

  const uploads = [];
  const routes = [];
  t.mock.method(globalThis, 'fetch', async (url, { body }) => {
    const fields = Object.fromEntries(body);
    routes.push(url.split('/api/')[1]);
    assert.equal(fields.token, TOKEN);
    assert.ok(!('ic4' in fields) && !('full_name' in fields) && !('class_name' in fields));
    if (url.endsWith('/me/payment-proof')) {
      uploads.push(fields);
      item.proof_status = 'Submitted';
      return Response.json({ ok: true, message: 'Receipt sent for review.' });
    }
    assert.ok(url.endsWith('/me/data'));
    return Response.json({ ...base, requests: [item] });
  });

  const refresh = () => page.onAction('refresh-status');
  // Choosing the picture shrinks it at once; Send uses the kept copy.
  const choose = () => page.onChange({ target: { matches: (s) => s === '.proof-input', dataset: { loan: '901' }, files: [file] } });
  const upload = () => page.onAction('upload-proof', { dataset: { loan: '901', amount: '10' } });
  await loadData();
  assert.match(page.render(), /stso-duitnow-qr\.png/);
  await upload();
  assert.match(page.render(), /Choose your receipt picture first/);
  assert.equal(uploads.length, 0, 'nothing is sent without a picture');
  await choose();
  assert.match(page.render(), /class="proof-thumb" src="data:image\/jpeg;base64,/);
  assert.doesNotMatch(page.render(), /Choose your receipt picture first/);
  await upload();
  assert.equal(uploads[0].reference_note, 'STSO901', 'the suggested reference is sent unless changed');
  assert.match(page.render(), /Waiting for a teacher/);
  assert.doesNotMatch(page.render(), /upload-proof|stso-duitnow-qr/);
  item.proof_status = 'Rejected';
  item.proof_reject_reason = 'Clearer image <please>';
  await refresh();
  assert.match(page.render(), /Clearer image &lt;please&gt;/);
  assert.match(page.render(), /upload-proof/);
  assert.doesNotMatch(page.render(), /Receipt sent for review|stso-duitnow-qr|proof-thumb/);
  await choose();
  await upload();
  assert.equal(uploads.length, 2);
  assert.deepEqual(Object.keys(uploads[1]).sort(), ['amount_rm', 'loan_id', 'receipt_data', 'reference_note', 'token']);
  assert.equal(uploads[1].amount_rm, '10');
  item.proof_status = 'Verified';
  item.fee_paid_rm = 10;
  await refresh();
  assert.match(page.render(), /RM10 paid/);
  assert.doesNotMatch(page.render(), /upload-proof|stso-duitnow-qr|Clearer image/);
  assert.ok(routes.every((r) => r === 'me/data' || r === 'me/payment-proof'));
});
