// The student password rules in web/js/password.js must match the server's
// (stso_auth.change_password and weak_reason in sql/13_student_login.sql).
// The cases below are the ones sql/14_login_tests.sql (L15) runs on Oracle.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PW_MIN, PW_MAX, BLOCKED, EASY, passwordProblem, hasEmail } from '../web/js/password.js';

const SQL = readFileSync(new URL('../sql/13_student_login.sql', import.meta.url), 'utf8');
const EMAIL = 'zt.priya@moe-dl.edu.my';
const TEMP = 'KM7Q-4RTP';

/** The value of a VARCHAR2 constant: its quoted pieces joined. */
function sqlConstant(name) {
  const m = SQL.match(new RegExp(`${name}\\s+CONSTANT\\s+\\w+(?:\\(\\d+\\))?\\s*:=([\\s\\S]*?);`));
  assert.ok(m, `${name} not found in sql/13`);
  return [...m[1].matchAll(/'([^']*)'/g)].map((x) => x[1]).join('') || m[1].trim();
}

describe('password rules match the server', () => {
  it('same length limits', () => {
    assert.equal(Number(sqlConstant('c_pw_min')), PW_MIN);
    assert.equal(Number(sqlConstant('c_pw_max')), PW_MAX);
  });

  it('same list of easy passwords, in the same order', () => {
    const list = sqlConstant('c_blocked');
    assert.ok(list.startsWith(',') && list.endsWith(','), 'c_blocked must start and end with a comma');
    assert.deepEqual(list.slice(1, -1).split(','), BLOCKED);
    for (const w of BLOCKED) assert.match(w, /^[a-z]+$/, `"${w}" must be lower-case letters only (it is compared on letters)`);
  });

  it('same "too easy" wording', () => {
    assert.ok(SQL.includes(`'${EASY}'`), 'the EASY message differs from sql/13');
  });
});

describe('passwordProblem', () => {
  const why = (pw, temp = TEMP) => passwordProblem(pw, { email: EMAIL, temp });

  it('refuses what L15 refuses, for the same reason', () => {
    assert.match(why('short one'), /12 to 64/);
    assert.match(why('x'.repeat(65)), /12 to 64/);
    assert.match(why('Orchestra2027!'), /too easy/);
    assert.match(why('1234567890123'), /words/);
    assert.match(why('abababababab'), /too easy/);
    assert.match(why('my zt.priya pass'), /email/);
    assert.match(why('k m 7 q 4 r t p '), /temporary password/);
    assert.match(why('ZT.PRIYA@MOE-DL.EDU.MY'), /email/);
  });

  it('accepts ordinary passphrases', () => {
    for (const pw of ['cello strings 9', 'Cello-at-dawn-2027', 'Bow-and-Strings', 'purple bus to ipoh', 'a good password']) {
      assert.equal(why(pw), '', pw);
    }
  });

  it('counts characters, not bytes', () => {
    assert.equal(why('音乐会在星期五晚上七点开始'), ''); // 13 Chinese characters
    assert.match(why('音乐会在星期五'), /12 to 64/);
  });

  it('only checks the temporary password when there is one', () => {
    assert.equal(passwordProblem('k m 7 q 4 r t p x', { email: EMAIL }), '');
  });

  it('a short email name is not a problem', () => {
    assert.equal(hasEmail('my cat and sam', 'sam@moe-dl.edu.my'), false);
    assert.equal(hasEmail('m-1004 plays trumpet', 'm-1004@moe-dl.edu.my'), true);
  });
});
