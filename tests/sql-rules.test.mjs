// Static checks of the SQL rules in AGENTS.md, so they hold even when nobody
// can run the scripts on Oracle. These read the files only; they do not
// prove the SQL compiles. tests/oracle/run.sh does that on a real Oracle.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const DIR = new URL('../sql/', import.meta.url);
const FILES = readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
const read = (f) => readFileSync(new URL(f, DIR), 'utf8').replace(/\r\n/g, '\n');
const TESTS = ['07_tests.sql', '10_committee_tests.sql', '14_login_tests.sql', '17_sign_and_store_tests.sql', '19_club_tests.sql', '21_instrument_record_tests.sql', '23_teacher_sign_in_tests.sql', '27_email_tests.sql', '29_real_lists_tests.sql'];
const CLOSE = { '[': ']', '{': '}', '(': ')', '<': '>' };

const blank = (s) => s.replace(/[^\n]/g, ' ');

/** The SQL with comments and string contents blanked out. Line numbers stay the same. */
function code(sql, inString = blank) {
  let out = '';
  let i = 0;
  while (i < sql.length) {
    const two = sql.slice(i, i + 2);
    let end = -1;
    if (two === '--') end = sql.indexOf('\n', i) < 0 ? sql.length : sql.indexOf('\n', i);
    else if (two === '/*') end = sql.indexOf('*/', i + 2) + 2;
    else if (/[qQ]/.test(sql[i]) && sql[i + 1] === "'" && !/\w/.test(sql[i - 1] || '')) {
      const close = (CLOSE[sql[i + 2]] || sql[i + 2]) + "'";
      end = sql.indexOf(close, i + 3) + 2;
      out += "q'" + inString(sql.slice(i + 2, end - 1)) + "'";
      i = end;
      continue;
    } else if (sql[i] === "'") {
      let j = i + 1;
      while (j < sql.length && !(sql[j] === "'" && sql[j + 1] !== "'")) j += sql[j] === "'" ? 2 : 1;
      out += "'" + inString(sql.slice(i + 1, j)) + "'";
      i = j + 1;
      continue;
    }
    if (end > i) { out += blank(sql.slice(i, end)); i = end; continue; }
    out += sql[i];
    i += 1;
  }
  return out;
}

const where = (text, index) => text.slice(0, index).split('\n').length;

/** The HTML that a piece of PL/SQL writes, with § for everything that is not fixed text. */
function writes(sql) {
  const fixed = [...sql.replace(/^\s*--.*$/gm, '').matchAll(/'((?:[^']|'')*)'|([^']+)/g)];
  return fixed.map(([, text]) => (text === undefined ? '§' : text.replace(/''/g, "'"))).join('');
}

describe('SQL rules (AGENTS.md)', () => {
  it('dates use Malaysia time, never bare SYSDATE or CURRENT_DATE', () => {
    for (const f of FILES) {
      const c = code(read(f));
      for (const m of c.matchAll(/\b(SYSDATE|CURRENT_DATE)\b/gi)) {
        assert.fail(`${f}:${where(c, m.index)} uses ${m[1]}. Use TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24) for today in MYT.`);
      }
    }
  });

  it('USER never stands for our schema: in APEX it is APEX_PUBLIC_USER', () => {
    const word = '(?<![\\w$.:&])USER(?![\\w$])';
    const found = new Set();
    for (const f of [...FILES, '../install/way-back-first.sql', '../install/database.sql', '../install/way-back.sql']) {
      const sql = read(f).replaceAll("'APP_USER'), USER)", "'APP_USER'), NULL)");   // as the last word on who did something it may stay
      const hits = [...code(sql).matchAll(new RegExp(word, 'gi'))];
      // EXECUTE IMMEDIATE runs what is in a string. The two made files hold whole scripts in strings, and those are looked at here anyway.
      if (!/(database|way-back)\.sql$/.test(f)) hits.push(...code(sql, (s) => s).matchAll(new RegExp(word, 'g')));
      for (const m of hits) found.add(`${f}:${where(sql, m.index)}`);
    }
    assert.deepEqual([...found], [], "Take the schema from SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA').");
  });

  it('SQL inside a package calls no function that only the package body knows', () => {
    // Oracle refuses to compile that (PLS-00231). Put the value in a variable first, or the function in the spec.
    let seen = 0;
    for (const f of FILES) {
      const c = code(read(f));
      for (const pack of c.matchAll(/CREATE OR REPLACE PACKAGE BODY (\w+) (?:AS|IS)\b([\s\S]*?)\nEND \1;/gi)) {
        const [, name, body] = pack;
        const spec = (c.match(new RegExp(`CREATE OR REPLACE PACKAGE ${name} (?:AS|IS)\\b([\\s\\S]*?)\\nEND ${name};`, 'i')) || [])[1];
        assert.ok(spec, `${f}: the spec of ${name}`);
        const own = [...body.matchAll(/\bFUNCTION\s+(\w+)(\s*\()?/gi)].filter(([, fn]) => !new RegExp(`\\bFUNCTION\\s+${fn}\\b`, 'i').test(spec));
        seen += own.length;
        let at = pack.index + pack[0].indexOf(body);
        for (const statement of body.split(';')) {
          const start = statement.search(/\b(SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM|MERGE\s+INTO)\b/i);
          const sql = start < 0 ? '' : statement.slice(start).split(/\)\s*LOOP\b/i)[0];
          for (const [, fn, args] of own) {
            const m = sql.match(new RegExp(`(?<![.\\w])${fn}${args ? '\\s*\\(' : '\\b'}`, 'i'));
            assert.equal(m, null, `${f}:${m && where(c, at + start + m.index)} calls ${fn} inside SQL, but it is not in the spec of ${name}`);
          }
          at += statement.length + 1;
        }
      }
    }
    assert.ok(seen > 10, `${seen} functions checked`);
  });

  it('the test scripts make no ORDS calls', () => {
    for (const f of TESTS) {
      const c = code(read(f));
      const m = c.match(/\bORDS(_METADATA)?\s*\./i);
      assert.equal(m, null, `${f}:${m && where(c, m.index)} calls ORDS. Keep ORDS out of the test scripts.`);
    }
  });

  it('ORDS modules are never deleted, and only defined when missing', () => {
    for (const f of FILES) {
      const c = code(read(f));
      assert.doesNotMatch(c, /ORDS\s*\.\s*DELETE_MODULE/i, `${f} deletes an ORDS module`);
      for (const m of c.matchAll(/ORDS\s*\.\s*DEFINE_MODULE/gi)) {
        const before = c.slice(Math.max(0, m.index - 400), m.index);
        assert.match(before, /user_ords_modules[\s\S]*IF\s+\w+\s*=\s*0\s+THEN\s*$/i,
          `${f}:${where(c, m.index)} defines the module without first checking that it is missing`);
      }
    }
  });

  it('every table, view, package, procedure, function and sequence is in 00_drop_all.sql', () => {
    // Raw text: 00 drops everything through drop_if_exists('DROP ...') strings.
    const drops = new Set([...read('00_drop_all.sql').matchAll(/DROP\s+(?:TABLE|VIEW|PACKAGE|PROCEDURE|FUNCTION|SEQUENCE|TYPE)\s+(\w+)/gi)]
      .map((m) => m[1].toLowerCase()));
    const missing = [];
    for (const f of FILES.filter((x) => x !== '00_drop_all.sql' && !x.startsWith('08_'))) {
      // Raw text: 09 and 13 create their tables inside EXECUTE IMMEDIATE strings.
      for (const m of read(f).matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?(?:EDITIONABLE\s+)?(TABLE|VIEW|PACKAGE(?:\s+BODY)?|PROCEDURE|FUNCTION|SEQUENCE|TYPE)\s+(\w+)/gi)) {
        if (!drops.has(m[2].toLowerCase())) missing.push(`${f}: ${m[1]} ${m[2]}`);
      }
    }
    for (const f of FILES) {
      for (const [, job] of read(f).matchAll(/DBMS_SCHEDULER\.CREATE_JOB\(\s*job_name\s*=>\s*'(\w+)'/gi)) {
        if (!read('00_drop_all.sql').includes(`DBMS_SCHEDULER.DROP_JOB(''${job}''`)) missing.push(`${f}: job ${job}`);
      }
    }
    assert.deepEqual(missing, [], 'add these to sql/00_drop_all.sql (indexes and triggers go with their tables)');
  });

  it('every PL/SQL unit ends with a / line before the next statement', () => {
    const problems = [];
    for (const f of FILES) {
      const lines = code(read(f)).split('\n');
      let open = null;
      lines.forEach((l, i) => {
        const unit = /^(CREATE\s+(OR\s+REPLACE\s+)?(EDITIONABLE\s+)?(PACKAGE|PROCEDURE|FUNCTION|TRIGGER|TYPE)\b|DECLARE\b|BEGIN\b)/i.test(l);
        const statement = /^(CREATE|INSERT|UPDATE|DELETE|SELECT|ALTER|DROP|COMMIT|ROLLBACK|GRANT|REVOKE|MERGE|SET\s|PROMPT|SPOOL|@)/i.test(l);
        if (open !== null && statement) { problems.push(`${f}:${open + 1} has no / before line ${i + 1}`); open = null; }
        if (open === null && unit) open = i;
        else if (l.trim() === '/') open = null;
      });
      if (open !== null) problems.push(`${f}:${open + 1} has no / at the end`);
    }
    assert.deepEqual(problems, []);
  });

  it('the API and teacher packages never return IC, phone or address', () => {
    // They may compare them (the old IC-digits check) but never select them.
    for (const f of ['09_rest_api.sql', '10_teacher_todo.sql', '12_payment_proofs.sql', '13_student_login.sql', '15_loan_signature.sql', '16_store_checks.sql', '18_club_loans.sql', '20_instrument_record.sql', '22_teacher_sign_in.sql', '24_close_old_routes.sql', '25_security_check.sql', '26_emails.sql', '28_real_lists.sql']) {
      const c = code(read(f));
      for (const m of c.matchAll(/\b(ic_no|phone_no|address)\b/gi)) {
        const line = c.split('\n')[where(c, m.index) - 1].trim();
        assert.match(line, /^(AND|WHERE|OR)\b/i, `${f}:${where(c, m.index)} uses ${m[1]} outside a WHERE filter: ${line}`);
      }
    }
    // Query text inside q'[...]' strings (ORDS handlers) is checked on the raw text.
    for (const f of ['09_rest_api.sql', '12_payment_proofs.sql', '13_student_login.sql', '15_loan_signature.sql']) {
      const raw = read(f).split('\n');
      raw.forEach((l, i) => {
        if (/^\s*--/.test(l) || !/\b(ic_no|phone_no)\b|\bm\.address\b|\baddress\s+AS\b/i.test(l)) return;
        assert.match(l.trim(), /^(AND|WHERE|OR)\b/i, `${f}:${i + 1} may return a private field: ${l.trim()}`);
      });
    }
  });

  it('30 takes out the rows of 04, 05 and 11, and knows every table that refers to them', () => {
    const own = read('30_remove_samples.sql');
    const quoted = (text) => [...text.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replaceAll("''", "'"));
    const list = (name) => quoted(own.match(new RegExp(`\\b${name} +sys\\.odcivarchar2list := sys\\.odcivarchar2list\\(((?:'(?:[^']|'')*'|[^'()])*)\\);`))[1]).sort();
    /** The values of every row that these scripts put into a table. */
    const rows = (table, ...files) => files.flatMap((f) => [...read(f).matchAll(new RegExp(`INSERT INTO ${table}\\b[^']*?VALUES\\s*\\(((?:'(?:[^']|'')*'|[^'()])*)\\)`, 'gi'))]
      .map((m) => [...m[1].matchAll(/'((?:[^']|'')*)'|[^,'\s]+/g)].map((v) => (v[1] === undefined ? v[0] : v[1].replaceAll("''", "'")))));
    const people = ['04_sample_data.sql', '05_daily_operations.sql', '11_prod_seed_data.sql'].flatMap((f) => [...read(f).matchAll(/INSERT INTO member\b[^']*'(\d{6}-\d\d-\d{4})',\s*'((?:[^']|'')*)'/g)].map((m) => `${m[1]} ${m[2].replaceAll("''", "'")}`));
    assert.equal(people.length, 161);
    assert.deepEqual(list('v_people'), people.sort());
    const things = rows('instrument', '04_sample_data.sql', '11_prod_seed_data.sql').map(([code, section, brand, serial, price, condition, remark]) => [code, section, brand, serial, Number(price), condition, remark === 'NULL' ? '' : remark].join('|'));
    assert.equal(things.length, 193);
    const listed = list('v_things');
    assert.deepEqual(things.filter((one) => !listed.includes(one)), [], 'as they were inserted');
    const changed = listed.filter((one) => !things.includes(one));
    assert.deepEqual(changed.map((one) => one.split('|')[0]), ['Cello-1', 'Violin-5'], 'and as 05 left two of them');
    for (const one of changed) for (const words of one.split('|').slice(5)) assert.ok(read('05_daily_operations.sql').includes(`'${words}'`), words);
    // A table with a line of its own for a student, a loan, a teacher or an instrument. A new one has to be looked at here too.
    const names = new Set();
    for (const f of FILES.filter((x) => !/^(00|08|30)_|_tests/.test(x))) {
      const c = read(f);
      for (const m of c.matchAll(/REFERENCES (member|loan|teacher|instrument) \(/g)) names.add([...c.slice(0, m.index).matchAll(/(?:CREATE|ALTER) TABLE (\w+)/g)].at(-1)[1].toLowerCase());
    }
    assert.ok(names.size > 12, [...names].join(', '));
    assert.deepEqual([...names].filter((name) => !new RegExp(`\\b${name}\\b`, 'i').test(own)), []);
    // It prints names, never an IC number, a phone number or an address
    assert.doesNotMatch(own.split('\n').filter((line) => /\bsay\s*\(|PUT_LINE/.test(line)).join('\n'), /ic_no|phone_no|address/i);
  });

  it('the committee views show IC and phone only masked, and never the address', () => {
    const c = code(read('03_views.sql'));
    assert.doesNotMatch(c, /\baddress\b/i, '03_views.sql selects the address');
    for (const m of c.matchAll(/\b(ic_no|phone_no)\b/gi)) {
      const line = c.split('\n')[where(c, m.index) - 1];
      assert.match(line, /SUBSTR\(\s*\w+\.(ic_no|phone_no)/i, `03_views.sql:${where(c, m.index)} shows ${m[1]} unmasked`);
    }
  });
  it("the practice page draws the teachers' To do list as sql/10 does", () => {
    // tests/teachers/mock-todo.js is a copy of stso_todo.render: every word, style and button of the one is in the other.
    const sql = read('10_teacher_todo.sql');
    const html = writes(sql.slice(sql.lastIndexOf('PROCEDURE fee_line'), sql.indexOf('-- the buttons: one listener')));
    const mock = readFileSync(new URL('teachers/mock-todo.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const copy = mock.slice(mock.indexOf('function feeLine'), mock.indexOf('function table'));
    const flat = (s) => s.replace(/\s+/g, ' ');
    const styles = (s) => [...new Set([...s.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].match(/[\w-]+/g)).filter((c) => /^(todo|is-|t-Button)/.test(c)))].sort();
    const jobs = (s) => [...new Set([...s.matchAll(/data-todo="(\w+)"/g)].map((m) => m[1]))].sort();
    assert.deepEqual(styles(copy), styles(html));
    assert.deepEqual(jobs(copy), jobs(html));
    const words = flat(html).replace(/placeholder="([^"§]*)"/g, '>$1<').split(/<[^<>]*>|§|[<>]/).map((w) => w.trim()).filter((w) => /[a-z]{2}/i.test(w) && !/^(APEX\$SESSION|APP_USER)$/.test(w));
    assert.ok(words.length > 40, `${words.length} pieces of text`);
    assert.deepEqual([...new Set(words)].filter((w) => !flat(copy).includes(w)), [], 'words in sql/10 that the practice page does not have');
  });
});

it('the privacy notice says what the database does', () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const notice = file('web/js/pages/privacy.js');
  const number = (name) => Number(file('sql/13_student_login.sql').match(new RegExp(`${name}\\s+CONSTANT PLS_INTEGER := (\\d+)`))[1]);
  const [days, hours] = [number('c_remember_days'), number('c_session_hrs')];
  for (const words of [`${days} days`, `${hours} hours`, `${days} hari`, `${hours} jam`, `${days} 天`, `${hours} 小时`]) assert.ok(notice.includes(words), `how long a sign-in lasts: ${words}`);
  // The logs of the teachers' app, and the sign-out of a page that nobody uses
  const kept = (name, path) => Number(file(path).match(new RegExp(`${name}\\s+CONSTANT PLS_INTEGER\\s+:= (\\d+)`))[1]);
  assert.equal(kept('c_keep_days', 'sql/22_teacher_sign_in.sql'), 730, 'two years, as the notice says');
  for (const words of ['two years', 'dua tahun', '两年']) assert.ok(notice.includes(words), words);
  // Emails (sql/26): what the list keeps, for how long, and that it has no address and no text
  assert.equal(kept('c_keep_days', 'sql/26_emails.sql'), 365, 'one year, as the notice says');
  for (const words of ['the list of emails after one year', 'senarai e-mel selepas satu tahun', '电邮记录在一年后删除']) assert.ok(notice.includes(words), words);
  const [, columns] = file('sql/26_emails.sql').replace(/\r/g, '').match(/CREATE TABLE mail_out \(([\s\S]*?)\n\)/);
  assert.deepEqual([...columns.matchAll(/^ {4}([a-z]\w*)/gm)].map((m) => m[1]),
    ['mail_id', 'kind', 'member_id', 'loan_id', 'for_date', 'once_key', 'made_on', 'state', 'next_try', 'tries', 'given_on', 'apex_id', 'problem'], 'the list of emails');
  const [errors, computer] = [kept('c_error_days', 'sql/22_teacher_sign_in.sql'), kept('c_device_days', 'sql/22_teacher_sign_in.sql')];
  for (const words of [`errors after ${errors} days`, `ralat selepas ${errors} hari`, `错误记录在 ${errors} 天后`, `computer for ${computer} days`, `komputer selama ${computer} hari`, `电脑 ${computer} 天`]) assert.ok(notice.includes(words), words);
  // sql/28: a student can be on the list without an IC number and a phone number
  assert.match(file('sql/28_real_lists.sql'), /column_name IN \('IC_NO', 'PHONE_NO'\) AND nullable = 'N'\) LOOP\s+EXECUTE IMMEDIATE 'ALTER TABLE member MODIFY/, 'IC and phone are optional');
  for (const words of ['without your name and class', 'tanpa nama dan kelas anda', '没有姓名和班级']) assert.ok(notice.includes(words), words);
  const idle = Number(file('web/js/idle.js').match(/IDLE_MINUTES = (\d+)/)[1]);
  for (const words of [`${idle} minutes`, `${idle} minit`, `${idle} 分钟`]) assert.ok(notice.includes(words), `when a page that nobody uses signs out: ${words}`);
  assert.match(file('sql/12_payment_proofs.sql'), /receipt_data = CASE WHEN v_job = 'proof_verify' THEN receipt_data END/, 'the picture of a receipt that was turned down is deleted, as the notice says');
  const dates = [...notice.matchAll(/28 December 2026|28 Disember 2026|2026 年 12 月 28 日|(\d+ \w+ 20\d\d)\./g)];
  assert.equal(dates.length, 3, 'one date in each language');
});
