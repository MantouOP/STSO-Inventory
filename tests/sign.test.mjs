// Signing for a loan (web/js/sign.js, web/js/agreement.js) without a browser: what is
// sent, what counts as a signature, and that the website, the teachers' app and the
// database (sql/15) agree on the words and the rules. The pad itself is tested in
// e2e-demo.test.mjs.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOX, strokesOf, pack, isSigned, inkLength, smooth, signatureSvg } from '../web/js/sign.js';
import { TERMS, agreementBlock } from '../web/js/agreement.js';
import { clausesOf } from '../web/js/slip.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const SQL = read('sql/15_loan_signature.sql');

/** A long, busy signature, as a fast finger draws it: a point every pixel or two. */
const scribble = (points = 900) => [
  Array.from({ length: points }, (_, i) => { const t = i / points; return [40 + t * 480 + Math.sin(t * 95) * 22, 120 + Math.cos(t * 95) * 60 * (1 - t * 0.5)]; }),
  Array.from({ length: 80 }, (_, i) => [500 - i * 5.2, 205 + Math.sin(i / 9) * 6]),
];

describe('signing for a loan', () => {
  it('sends a drawing that fits the database and keeps its shape', () => {
    const drawn = scribble();
    const d = pack(drawn);
    assert.ok(d.length <= 3900, `${d.length} characters`);
    assert.match(d, /^(M\d{1,3} \d{1,3}(L\d{1,3} \d{1,3})+)+$/, 'only whole numbers, as sql/15 wants them');
    assert.equal(strokesOf(d).length, 2);
    const kept = strokesOf(d)[0];
    const gap = ([x, y], [a, b], [c, e]) => { // from a point to a piece of line
      const [dx, dy] = [c - a, e - b];
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - a - t * dx, y - b - t * dy);
    };
    const worst = Math.max(...drawn[0].map((p) => Math.min(...kept.slice(1).map((q, i) => gap(p, kept[i], q)))));
    assert.ok(worst < 4, `no point moved more than 4 of ${BOX.w}: ${worst.toFixed(1)}`);
  });

  it('squeezes even a page of scribbles into the space there is', () => {
    const { length } = pack(Array.from({ length: 12 }, () => scribble(1500)[0]));
    assert.ok(length > 0 && length <= 3900, `${length} characters`);
  });

  it('keeps the ink inside the box', () => {
    const all = strokesOf(pack([[[-50, 20], [300, 900], [900, -4], [100, 100], [700, 300]]])).flat();
    assert.ok(all.every(([x, y]) => x >= 0 && x <= BOX.w && y >= 0 && y <= BOX.h));
  });

  it('does not take a dot, a slip of the finger or nothing for a signature', () => {
    assert.equal(isSigned(''), false);
    assert.equal(isSigned(pack([[[300, 100]]])), false, 'a dot');
    assert.equal(isSigned(pack([[[10, 100], [500, 100]]])), false, 'one straight line');
    assert.equal(isSigned(pack([[[10, 10], [12, 14], [10, 18], [13, 20], [10, 24], [14, 28]]])), false, 'a tiny mark');
    assert.equal(isSigned(pack(scribble())), true);
    assert.ok(inkLength('M0 0L30 40') === 50);
  });

  it('draws nothing but ink, whatever the text says', () => {
    for (const bad of ['', null, '<script>alert(1)</script>', 'M1 2L3 4"><img src=x onerror=alert(1)>', 'M1 2L3', 'L1 2', 'M1 2C3 4 5 6 7 8']) {
      assert.deepEqual(strokesOf(bad), [], String(bad));
      assert.doesNotMatch(signatureSvg(bad), /<path|script|onerror/);
    }
    assert.match(smooth('M0 0L10 10L20 0'), /^M0 0Q10 10 20 0$/);
  });

  it('the teachers\' app draws what the website sends', () => {
    const rule = read('apex/stso-teachers.js').match(/if \(!(\/\^M\[.*?\/)\.test\(d \|\| ''\)\) return svg/);
    assert.ok(rule, 'signature() in apex/stso-teachers.js checks the text first');
    assert.match(pack(scribble()), new RegExp(rule[1].slice(1, -1)));
  });

  it('the teachers sign in the same box as the students', () => {
    const box = read('web/js/sign.js');
    assert.equal(read('apex/stso-sign.js'), box, 'copy web/js/sign.js to apex/stso-sign.js after every change');
    assert.doesNotMatch(box, /^\s*import\b/m, 'APEX has only this one file, so it can import nothing');
  });

  it('the database keeps the same agreement, word for word', () => {
    const [, version, en, ms] = SQL.match(/SELECT '([\w-]+)',\n([\s\S]*?),\n(\s+'Perjanjian[\s\S]*?)\n\s+FROM dual/);
    const lines = (text) => [...text.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replace(/''/g, "'"));
    assert.equal(version, TERMS.version);
    assert.deepEqual(lines(en), TERMS.en);
    assert.deepEqual(lines(ms), TERMS.ms);
    for (const text of [TERMS.en, TERMS.ms]) assert.ok(new TextEncoder().encode(text.join('\n')).length <= 4000);
  });

  it('clause 5 is clause 5 in both languages, and each has a heading', () => {
    const [en, ms] = [clausesOf(TERMS.en)[1], clausesOf(TERMS.ms.join('\n'))[1]]; // as a list, and as the database sends it
    assert.equal(en.length, ms.length);
    for (const [heading, text] of [...en, ...ms]) assert.ok(heading.length > 2 && heading.length < 40 && text.length > 20, `${heading}: ${text}`);
    const at = (clauses, word) => clauses.findIndex(([heading]) => heading === word);
    for (const [e, m] of [['Loss and damage', 'Kehilangan dan kerosakan'], ['Personal data', 'Data peribadi'], ['Parent or guardian', 'Ibu bapa atau penjaga']]) {
      assert.ok(at(en, e) >= 0 && at(en, e) === at(ms, m), e);
    }
    const about = (clauses, word) => clauses[at(clauses, word)][1];
    assert.match(about(en, 'Personal data'), /kept permanently/, 'and says that the slip is kept');
    assert.match(about(ms, 'Data peribadi'), /disimpan secara kekal/);
    assert.match(agreementBlock('ms', { ms: TERMS.ms.join('\n') }), /<b>Kehilangan dan kerosakan\.<\/b>/, 'an older version is shown the same way');
  });

  it('both sides use the same version', () => {
    assert.equal(SQL.match(/c_terms\s+CONSTANT VARCHAR2\(12\) := '([\w-]+)'/)[1], TERMS.version);
  });

  it('a signed slip is kept for good: nothing in the database changes or deletes one', () => {
    const code = SQL.replace(/--.*$/gm, '');
    assert.doesNotMatch(code, /(UPDATE|DELETE FROM)\s+loan_agreement/i);
    for (const table of ['loan_agreement', 'loan_agreement_item', 'loan_agreement_parent', 'loan_agreement_teacher']) {
      assert.match(code, new RegExp(`BEFORE UPDATE OR DELETE ON ${table}\\nFOR EACH ROW`), `${table} has a guard`);
    }
  });
});
