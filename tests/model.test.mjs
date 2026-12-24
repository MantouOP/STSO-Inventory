// Run with node --test tests/. Checks that build() in web/js/model.js accepts the
// me/data answer and that every console.assert in it passes, for an ordinary
// member (no names) and a committee member (holders and the loan register).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from '../web/js/model.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));

function buildStrict(j, committee) {
  const failures = [];
  const original = console.assert;
  console.assert = (ok, ...msg) => { if (!ok) failures.push(msg.join(' ')); };
  try {
    return { m: build({ summary: j.summary, stock: j.stock, instruments: j.instruments, loans: committee ? j.loans : [] }), failures };
  } finally {
    console.assert = original;
  }
}

test('ordinary member: counts agree and no names are present', () => {
  const j = fixture('me-data-member.json');
  const { m, failures } = buildStrict(j, false);
  assert.deepEqual(failures, []);
  assert.equal(m.full, false);
  assert.ok(m.instruments.every((i) => i.holder === null));
  assert.doesNotMatch(JSON.stringify(j.instruments), /"holder"/);
});

test('committee member: holders and register agree with the summary', () => {
  const j = fixture('me-data-committee.json');
  const { m, failures } = buildStrict(j, true);
  assert.deepEqual(failures, []);
  assert.equal(m.full, true);
  assert.ok(m.loans.length > 0);
});
