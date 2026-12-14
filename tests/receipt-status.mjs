// Run with node --test tests/receipt-status.mjs. All API responses are local fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import page from '../web/js/pages/status.js';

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
    querySelector: selector => selector.startsWith('#proof-file-') ? { files: [file] } : null
  };
  globalThis.Image = class {
    width = 100;
    height = 200;
    set src(value) { queueMicrotask(() => this.onload()); }
  };
  t.after(() => { delete globalThis.document; delete globalThis.Image; });
  const uploads = [];
  t.mock.method(globalThis, 'fetch', async (url, { body }) => {
    if (url.endsWith('/payment-proof')) {
      uploads.push(Object.fromEntries(body));
      item.proof_status = 'Submitted';
      return Response.json({ ok: true, message: 'Receipt sent for review.' });
    }
    assert.ok(url.endsWith('/status'));
    return Response.json({ ok: true, items: [item] });
  });
  for (const [name, value] of Object.entries({ name: 'Fixture', cls: 'Demo', ic4: '0000' })) {
    page.onInput({ target: { name, value } });
  }
  const refresh = () => page.onAction('refresh-status');
  const upload = () => page.onAction('upload-proof', { dataset: { loan: '901', amount: '10' } });
  await refresh();
  assert.match(page.render(), /stso-duitnow-qr\.png/);
  await upload();
  assert.match(page.render(), /Waiting for a teacher/);
  assert.doesNotMatch(page.render(), /upload-proof|stso-duitnow-qr/);
  item.proof_status = 'Rejected';
  item.proof_reject_reason = 'Clearer image <please>';
  await refresh();
  assert.match(page.render(), /Clearer image &lt;please&gt;/);
  assert.match(page.render(), /upload-proof/);
  assert.doesNotMatch(page.render(), /Receipt sent for review|stso-duitnow-qr/);
  await upload();
  assert.equal(uploads.length, 2);
  assert.equal(uploads[1].amount_rm, '10');
  item.proof_status = 'Verified';
  item.fee_paid_rm = 10;
  await refresh();
  assert.match(page.render(), /RM10 paid/);
  assert.doesNotMatch(page.render(), /upload-proof|stso-duitnow-qr|Clearer image/);
});
