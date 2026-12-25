// The teachers' practice page and the tests show the emails of tests/fixtures/emails.json.
// This compares them, letter by letter, with what sql/26_emails.sql writes on a real Oracle:
// the lines "JSON mail_look <kind> {...}" in the output of mail_tests.sql.
//
//   node tests/oracle/emails.mjs <output>            compares (tests/oracle/run.sh does this)
//   node tests/oracle/emails.mjs --write <output>    after the words in 26 were changed: writes
//                                                    the new ones into the fixture. The output can
//                                                    be the log of the GitHub run:
//                                                    gh run view <number> --log > run.log
import { readFileSync, writeFileSync } from 'node:fs';

const FIXTURE = new URL('../fixtures/emails.json', import.meta.url);
const args = process.argv.slice(2);
const write = args[0] === '--write';
const file = args[write ? 1 : 0];
if (!file) { console.log('Which output? node tests/oracle/emails.mjs [--write] <file>'); process.exit(1); }

const real = {};
for (const [, kind, json] of readFileSync(file, 'utf8').matchAll(/(?:^|\s)JSON mail_look ([a-z]+) (\{.*\})\s*$/gm)) {
  const { subject, text, html } = JSON.parse(json);
  real[kind] = { subject, text, html };
}

if (write) {
  if (!Object.keys(real).length) { console.log('There is no email in that output.'); process.exit(1); }
  writeFileSync(FIXTURE, `${JSON.stringify(real, null, 1)}\n`);
  console.log(`Wrote ${Object.keys(real).length} emails: ${Object.keys(real).join(', ')}. Look at them in the practice page (npm run demo) before you commit.`);
} else {
  const kept = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  let bad = 0;
  for (const kind of new Set([...Object.keys(kept), ...Object.keys(real)])) {
    const wrong = [];
    for (const part of ['subject', 'text', 'html']) {
      const a = (kept[kind]?.[part] ?? '(not in the fixture)').split('\r\n');
      const b = (real[kind]?.[part] ?? '(not from the database)').split('\r\n');
      const at = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => i).find((i) => a[i] !== b[i]);
      if (at !== undefined) wrong.push(`${part}, line ${at + 1}:\n        fixture   ${a[at]}\n        database  ${b[at]}`);
    }
    bad += wrong.length;
    console.log(wrong.length ? `FAIL  the email "${kind}": ${wrong.join('\n      ')}` : `PASS  the email "${kind}" is the one in tests/fixtures/emails.json`);
  }
  if (bad) { console.log('sql/26_emails.sql and tests/fixtures/emails.json say different things (see the top of tests/oracle/emails.mjs).'); process.exit(1); }
}
