/* Add a list, for the teachers' practice page: the jobs list_* of sql/28_real_lists.sql with the
   same rules and the same words (docs/REAL_LISTS.md). tests/lists.test.mjs plays the cases of
   sql/29_real_lists_tests.sql on judge(), so the two cannot drift apart. Made-up names only. */
import { items } from './mock-store.js';

const MOST = 500;
const EMPTY = ['-', '--', '\u2013', '\u2014', 'N/A', 'NA', 'NIL', 'NONE', 'NULL', 'TIADA'];
const bytes = (text) => new TextEncoder().encode(text).length;
/** A cell as it is kept: clean text, and nothing for "-" and "n/a" (stso_secure.plain_text). */
const cell = (value) => {
  const text = String(value ?? '').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, 400);
  return EMPTY.includes(text.toUpperCase()) ? '' : text;
};
/** Only for comparing: without spaces and signs, in capitals. */
const plain = (text) => text.toUpperCase().replace(/[ .,;:'"`()/\\@_\-\u2018\u2019\u201c\u201d\u2013\u2014\u00a0]/g, '') || '?';
const plainCode = (code) => code.toUpperCase().replace(/[ ._/-]+/g, '-').replace(/([^0-9])-/g, '$1').replace(/-([^0-9]|$)/g, '$1').replace(/(^|[^0-9])0+([0-9])/g, '$1$2') || '?';

const no = (code, message) => { throw Object.assign(new Error(message), { code }); };
const BROKEN = 'The list did not arrive in one piece. Paste it again.';

/** What becomes of every row: [{ state, why, row }]. text is the list as it was sent, with its brackets.
    here: what is in the app, { sections, students: [{ name, class_name, section }], instruments: [{ code, brand, serial_no }] }. */
export function judge(kind, text, count, here) {
  if (!['students', 'instruments'].includes(kind)) no(-20901, 'Choose students or instruments first.');
  if (count > MOST) no(-20902, `That is too much at once. Paste at most ${MOST} lines, and the rest afterwards.`);
  const sections = new Map(here.sections.map((name) => [plain(name), name]));
  const there = new Map();   // a student or a code -> what is in the app, or {7} for row 7 of this list
  const names = new Map();
  const serials = new Map();
  for (const s of here.students) { there.set(`${plain(s.name)}|${plain(s.class_name)}`, s.section); names.set(plain(s.name), s.class_name); }
  if (kind === 'instruments') there.clear();
  for (const i of kind === 'instruments' ? here.instruments : []) {
    there.set(plainCode(i.code), i.brand + (i.serial_no ? `, ${i.serial_no}` : ''));
    if (i.serial_no) serials.set(i.serial_no.toUpperCase(), i.code);
  }
  const onLine = (words) => words?.startsWith('{');

  function student(n, [name, cls, section]) {
    const key = `${plain(name)}|${plain(cls)}`;
    const bad = !name ? 'There is no name.'
      : /[0-9]{4}|[^ ]@[^ ]+[.][A-Za-z]{2}|^[=+#0-9-]|^[0-9 .,/()-]+$/.test(name) || plain(name).length < 2 ? 'This is not a name.'
        : bytes(name) > 80 ? 'The name is too long.'
          : !cls ? 'There is no class.'
            : /[0-9]{5}|@|^[=+#-]/.test(cls) ? 'This is not a class.'
              : bytes(cls) > 20 ? 'The class is too long.'
                : !section ? 'There is no section.'
                  : !sections.has(plain(section)) ? `There is no section ${section.slice(0, 40)}.` : '';
    if (bad) return { state: 'bad', why: bad };
    if (there.has(key)) {
      const is = there.get(key);
      return { state: 'there', why: onLine(is) ? `The same student is on line ${is}.` : plain(is) === plain(section) ? null : `Is here in the section ${is}.` };
    }
    if (names.has(plain(name))) return { state: 'look', why: `Somebody with this name is in ${names.get(plain(name))} already.` };
    there.set(key, `{${n}}`);
    return { state: 'new', why: null, row: { name, class_name: cls, section: sections.get(plain(section)) } };
  }

  function instrument(n, [code, section, brand, serial, price, condition, remark]) {
    const key = plainCode(code);
    const is = (brand || 'Not known') + (serial ? `, ${serial}` : '');
    const bad = !code ? 'There is no code.'
      : !/^[A-Za-z0-9][A-Za-z0-9 ._/-]*$/.test(code) ? 'A code has only letters, numbers, spaces and - . / _'
        : bytes(code) > 20 ? 'The code is too long.'
          : !section ? 'There is no section.'
            : !sections.has(plain(section)) ? `There is no section ${section.slice(0, 40)}.`
              : bytes(brand) > 40 ? 'The brand is too long.'
                : bytes(serial) > 40 ? 'The serial number is too long.'
                  : bytes(remark) > 200 ? 'The remark is too long.'
                    : !price ? 'There is no price.'
                      : !/^[0-9]{1,7}([.][0-9]{1,2})?$/.test(price) ? 'The price is not a number.'
                        : /^[0.]+$/.test(price) ? 'The price is 0.'
                          : !['Good', 'Fair', 'Damaged', 'Written Off'].includes(condition || 'Good') ? 'The condition is not Good, Fair, Damaged or Written Off.' : '';
    if (bad) return { state: 'bad', why: bad };
    if (onLine(there.get(key))) return { state: 'bad', why: `The same code is on line ${there.get(key)}.` };
    if (there.has(key)) return { state: 'there', why: plain(there.get(key)) === plain(is) ? null : `Is here as ${there.get(key)}.` };
    const other = serial && serials.get(serial.toUpperCase());
    if (other) return { state: 'bad', why: onLine(other) ? `The same serial number is on line ${other}.` : `The serial number belongs to ${other}.` };
    there.set(key, `{${n}}`);
    if (serial) serials.set(serial.toUpperCase(), `{${n}}`);
    return { state: 'new', why: null, row: { code, section: sections.get(plain(section)), brand: brand || 'Not known', serial_no: serial || null, price_rm: Number(price), condition: condition || 'Good', remark: remark || null } };
  }

  let rows;
  try { rows = JSON.parse(text); } catch { no(-20903, BROKEN); }
  if (!Array.isArray(rows)) rows = [];
  if (!rows.length || rows.length !== Number(count || 0)) no(-20903, BROKEN);
  const one = kind === 'students' ? student : instrument;
  return rows.map((row, k) => one(k + 1, Array.from({ length: 7 }, (_, i) => cell(Array.isArray(row) ? row[i] : ''))));
}

const SECTIONS = [...new Set(items.map((i) => i.section))].sort();
export const sections = () => SECTIONS;

/** One job. students: the pretend students of mock-apex.js, which get the new ones. */
export function lists(d, students) {
  if (!d.x01?.startsWith('list_')) return undefined;
  const text = `[${[d.x03, d.x07, d.x08, d.x09].filter(Boolean).join(',')}]`;
  try {
    if (d.x01 === 'list_start') return { ok: true, students: students.length, instruments: items.length, sections: SECTIONS };
    if (d.x01 !== 'list_check' && d.x01 !== 'list_save') return { ok: false, message: 'Unknown job.' };
    const all = judge(d.x02, text, d.x06, { sections: SECTIONS, students, instruments: items });
    const fresh = all.filter((one) => one.state === 'new').map((one) => one.row);
    if (d.x01 === 'list_check') return { ok: true, rows: all.flatMap(({ state, why }, k) => (state === 'new' ? [] : [{ n: k + 1, state, why }])), new: fresh.length };
    if (fresh.length !== Number(d.x04 || -1)) no(-20904, 'Something changed in the meantime, so nothing was added. Look at the list again.');
    if (!fresh.length) no(-20905, 'There is nothing new on this list.');
    let id = Math.max(0, ...students.map((s) => s.member_id));
    if (d.x02 === 'students') for (const row of fresh) students.push({ member_id: id += 1, ...row, post: null, email: null, state: 'none', locked_until: null, last_login: null });
    else items.push(...fresh);
    return { ok: true, message: `${fresh.length} ${fresh.length === 1 ? d.x02.slice(0, -1) : d.x02} added.`, added: fresh.length };
  } catch (error) {
    if (!error.code) throw error;
    return { ok: false, message: error.message };
  }
}
