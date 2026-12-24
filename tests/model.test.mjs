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
    return { m: build({ ...j, loans: committee ? j.loans : [] }), failures };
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

test('sections that stay at school are in the store, but not free to borrow', () => {
  for (const name of ['member', 'committee']) {
    const j = fixture(`me-data-${name}.json`);
    const { m } = buildStrict(j, name === 'committee');
    assert.deepEqual(m.stays.map((s) => s.name), j.school_only.filter((name) => j.instruments.some((i) => i.section === name)));
    const closed = m.instruments.filter((i) => j.school_only.includes(i.section));
    assert.ok(closed.some((i) => i.state === 'Available') && closed.every((i) => i.stays && !i.free));
    assert.equal(m.c.free, m.instruments.filter((i) => i.free).length);
    assert.equal(m.c.inStore, j.summary.available, 'the store still counts them');
    // A database without sql/18 closes nothing
    const { school_only: _, club_items: __, ...old } = j;
    const before = buildStrict(old, name === 'committee');
    assert.deepEqual([before.failures, before.m.stays, before.m.c.free], [[], [], j.summary.available]);
  }
});

test('what another club has is not a member\'s loan, and only the committee sees which club', () => {
  const { m } = buildStrict(fixture('me-data-committee.json'), true);
  const bass = m.instruments.find((i) => i.code === 'DoubleBass-2');
  assert.deepEqual([bass.state, bass.club, bass.holder, bass.holderClass], ['On loan', 'Brass Band', 'Brass Band', 'Other clubs']);
  assert.deepEqual(m.withClubs, [bass]);
  const j = fixture('me-data-member.json');
  assert.equal(j.club_items, undefined);
  assert.doesNotMatch(JSON.stringify(buildStrict(j, false).m), /Brass Band|Another club/);
  assert.equal(j.instruments.find((i) => i.code === 'DoubleBass-2').state, 'On loan');
});
