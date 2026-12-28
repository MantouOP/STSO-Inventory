// Makes the three files that somebody carries into Oracle APEX by hand
// (README.md, "Putting the new version live"):
//
//   install/database.sql   the scripts of step 2, as one script for SQL Workshop
//   install/app-files.zip  every file for Static Application Files
//   install/way-back.sql   the packages and routes of the version that is live now, to undo step 2
//
//   npm run build
//
// It also writes the list of the files in the zip into sql/25_security_check.sql, which then
// says which one is missing or old in the app.
//
// sql/, apex/ and web/ stay the source. Never edit the three files: change the source and
// run this again. tests/install.test.mjs says when one of them is out of date.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';

const ROOT = new URL('../', import.meta.url);
/** Text as it is in the repository. A checkout on Windows has other line ends. */
const lf = (text) => text.replace(/\r\n/g, '\n');
const read = (path) => lf(readFileSync(new URL(path, ROOT), 'utf8'));

// ---------------------------------------------------------------------------
// The database
// ---------------------------------------------------------------------------

/** Step 2, in the order in which the scripts run. */
export const PARTS = [
  ['09_rest_api.sql', 'the routes of the website'],
  ['10_teacher_todo.sql', "the teachers' page"],
  ['12_payment_proofs.sql', 'DuitNow receipts'],
  ['13_student_login.sql', 'student logins'],
  ['15_loan_signature.sql', 'signatures'],
  ['16_store_checks.sql', 'damage and stock checks'],
  ['18_club_loans.sql', 'loans to clubs'],
  ['20_instrument_record.sql', 'the instrument record'],
  ['28_real_lists.sql', 'students and instruments from a list'],
  ['26_emails.sql', 'emails to students, switched off'],
];

/** The version that is live now, for the way back. When the next version is live: put its
 *  commit and its scripts here, with an empty hash, and run the build. It says the hashes.
 *  Then look at install/way-back-first.sql, which knows what that version does not know. */
export const LIVE = {
  release: '208b8b6',
  parts: [
    ['09_rest_api.sql', 'the routes of the website', '3fb668db94173d38d5fc2dce83fafcc8baf7aadbef6c6ff2b20ea9c8859cb592'],
    ['10_teacher_todo.sql', "the teachers' page", 'ca1176b15ab51dfc6b14a014c62c9dba582d94cb3f2cbaafbc5e8dbc9fd30755'],
    ['12_payment_proofs.sql', 'DuitNow receipts', '09e9afe844985f01e70fa126c1347e1ddf9c0963d239a48c1818729bf56750ce'],
    ['13_student_login.sql', 'student logins', '0678c9d482f32d72419ea8e72d7e9804045dc9073b77b6331d0f90b49413b189'],
    ['15_loan_signature.sql', 'signatures', 'd381ab3a88432be9819cf37dfef16e73e64e39257626bed52d20886961842bc3'],
    ['16_store_checks.sql', 'damage and stock checks', 'c001e2f27bd5b9eec994f62c6f23e598732cc24997df75174f220fb4f22bc771'],
  ],
};

/** SQL Workshop takes no script above this (SQL Scripts > Show Quotas). An administrator can change it. */
export const MOST_BYTES = 500000;

/** The statements of a script: the line where each begins, its text, and what it creates. */
export function statements(text, file) {
  const lines = text.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!lines[i].trim() || /^\s*--/.test(lines[i])) continue;
    const from = i;
    const makes = lines[i].match(/^CREATE OR REPLACE (PACKAGE BODY|PACKAGE|PROCEDURE|FUNCTION|TRIGGER|VIEW) (\w+)/);
    if (/^(DECLARE|BEGIN)\s*$/.test(lines[i]) || (makes && makes[1] !== 'VIEW')) {
      while (lines[i] !== '/') { i += 1; if (i >= lines.length) throw new Error(`${file}:${from + 1} has no / at the end`); }
      out.push({ line: from + 1, text: lines.slice(from, i).join('\n'), makes: makes?.slice(1) });
    } else if (/^(CREATE|INSERT|UPDATE|DELETE|ALTER|MERGE|COMMIT)\b/.test(lines[i])) {
      while (!/;$/.test(lines[i])) { i += 1; if (i >= lines.length) throw new Error(`${file}:${from + 1} has no ; at the end`); }
      const sql = lines.slice(from, i + 1).join('\n').slice(0, -1);
      if (sql !== 'COMMIT') out.push({ line: from + 1, text: sql }); // every statement is saved anyway
    } else {
      throw new Error(`${file}:${i + 1}: SQL Workshop leaves this line out, or it begins a statement that install/build.mjs does not know: ${lines[i]}`);
    }
  }
  return out;
}

/** A text for PL/SQL holds 32,767 bytes at most, so a long statement goes in pieces, cut between two lines. */
function pieces(text, most = 30000) {
  const out = [''];
  for (const line of text.split(/(?<=\n)/)) {
    if (Buffer.byteLength(out.at(-1) + line) > most) out.push('');
    out[out.length - 1] += line;
  }
  return out;
}
const quoted = (text) => {
  const sign = [...'~^|!#%@$'].find((c) => !text.includes(`${c}'`));
  if (!sign) throw new Error(`no sign left to quote this with: ${text.slice(0, 80)}`);
  return `q'${sign}${text}${sign}'`;
};

/** One block that runs every statement of these parts, and stops at the first error. */
function script({ head, parts, done }) {
  const width = Math.max(...parts.map(([file]) => file.length));
  const body = parts.map(([file, what, all]) => [
    `    part('${file}', '${what.replaceAll("'", "''")}');`,
    ...all.flatMap((s) => [
      ...pieces(s.text).map((piece) => `    add(${quoted(piece)});`),
      `    run(${s.line}${s.makes ? `, '${s.makes[0]}', '${s.makes[1].toUpperCase()}'` : ''});`,
    ]),
  ].join('\n')).join('\n\n');
  return `-- =====================================================================
-- STSO Inventory & Loan Database
${head.map((l) => `-- ${l}`.trimEnd()).join('\n')}
--
-- MADE BY install/build.mjs, so do not change anything here. The parts, in this order:
${parts.map(([file, what], n) => `--   ${String(n + 1).padStart(2)}  ${file.padEnd(width)}  ${what}`).join('\n')}
--
-- It is one block, because SQL Workshop goes on after an error. This stops at the first
-- one, says in which part and what Oracle says, and leaves out everything after it. What
-- was done before stays. Safe to run again.
-- =====================================================================
DECLARE
    c_parts  CONSTANT PLS_INTEGER := ${parts.length};
    v_part   PLS_INTEGER := 0;
    v_file   VARCHAR2(100);
    v_what   VARCHAR2(100);
    v_text   CLOB;           -- the statement that comes next
    v_n      PLS_INTEGER;

    PROCEDURE say (p_text IN VARCHAR2) IS
    BEGIN
        DBMS_OUTPUT.PUT_LINE(p_text);
    END say;

    PROCEDURE part (p_file IN VARCHAR2, p_what IN VARCHAR2) IS
    BEGIN
        v_part := v_part + 1;
        v_file := p_file;
        v_what := p_what;
        say('Part ' || v_part || ' of ' || c_parts || ': ' || p_what || ' (' || p_file || ')');
    END part;

    PROCEDURE add (p_text IN VARCHAR2) IS
    BEGIN
        v_text := v_text || p_text;
    END add;

    -- Oracle says only that something does not compile. This says what is wrong with it.
    FUNCTION why (p_line IN PLS_INTEGER, p_type IN VARCHAR2, p_name IN VARCHAR2) RETURN VARCHAR2 IS
        v_out VARCHAR2(4000);
    BEGIN
        FOR e IN (SELECT line, text FROM user_errors
                   WHERE type = p_type AND name = p_name AND attribute = 'ERROR'
                   ORDER BY sequence FETCH FIRST 3 ROWS ONLY) LOOP
            v_out := SUBSTR(v_out || CHR(10) || 'line ' || (p_line + e.line - 1) || ': ' || e.text, 1, 1000);
        END LOOP;
        RETURN LOWER(p_type || ' ' || p_name) || ' does not compile' || v_out;
    END why;

    -- Runs the statement that begins in line p_line of the script
    PROCEDURE run (p_line IN PLS_INTEGER, p_type IN VARCHAR2 DEFAULT NULL, p_name IN VARCHAR2 DEFAULT NULL) IS
        v_why VARCHAR2(4000);
    BEGIN
        EXECUTE IMMEDIATE v_text;
        COMMIT;
        v_text := NULL;
    EXCEPTION
        WHEN OTHERS THEN
            v_why := CASE WHEN SQLCODE = -24344 THEN why(p_line, p_type, p_name) ELSE SUBSTR(DBMS_UTILITY.FORMAT_ERROR_STACK, 1, 1000) END;
            ROLLBACK;
            RAISE_APPLICATION_ERROR(-20990, 'STOPPED in part ' || v_part || ' of ' || c_parts || ', ' || v_what || ' (' || v_file
                || ', the statement in line ' || p_line || '). ' || CASE v_part WHEN 1 THEN NULL WHEN 2 THEN 'Part 1 is in. ' ELSE 'Parts 1 to ' || (v_part - 1) || ' are in. ' END
                || 'Nothing after this statement was done. Oracle says: ' || v_why);
    END run;
BEGIN
    SELECT COUNT(*) INTO v_n FROM user_tables WHERE table_name IN ('MEMBER', 'TEACHER', 'INSTRUMENT', 'LOAN', 'LOAN_ITEM', 'PAYMENT');
    IF v_n < 6 THEN
        RAISE_APPLICATION_ERROR(-20990, 'STOPPED before part 1, nothing was changed: this is not the database of STSO. Choose its schema at the top right of the page Run Script.');
    END IF;

${body}

    -- What was built on something that is new now. DBMS_DDL.ALTER_COMPILE takes no views.
    FOR r IN (SELECT object_type, object_name FROM user_objects WHERE status <> 'VALID') LOOP
        BEGIN
            EXECUTE IMMEDIATE 'ALTER ' || REPLACE(r.object_type, ' BODY') || ' ' || r.object_name || ' COMPILE'
                || CASE WHEN r.object_type LIKE '% BODY' THEN ' BODY' END;
        EXCEPTION
            WHEN OTHERS THEN NULL;   -- the list below says it
        END;
    END LOOP;
    FOR r IN (SELECT LOWER(object_type || ' ' || object_name) AS name FROM user_objects WHERE status <> 'VALID' ORDER BY 1) LOOP
        say('LOOK: ' || r.name || ' does not compile');
    END LOOP;
    say('${done.replaceAll("'", "''")}');
END;
/

-- After an error SQL Workshop shows the lines from above only with the next statement. This is it.
BEGIN
    DBMS_OUTPUT.PUT_LINE('The end of the script.');
END;
/
`;
}

/** The statements that a made file holds, for each script. */
export function unwrap(text) {
  const out = {};
  let list; let held = '';
  for (const m of text.matchAll(/^ {4}(?:part\('([^']+)', '(?:[^']|'')*'\)|add\(q'(.)([\s\S]*?)\2'\)|run\((\d+)(?:, '([A-Z ]+)', '(\w+)')?\));$/gm)) {
    if (m[1]) { list = out[m[1]] = []; continue; }
    if (m[2]) { held += m[3]; continue; }
    list.push({ line: Number(m[4]), text: held, makes: m[5] && [m[5], m[6].toLowerCase()] });
    held = '';
  }
  return out;
}

export const hash = (all) => createHash('sha256').update(all.map((s) => `${s.line}\n${s.text}\n/\n`).join('')).digest('hex');

/** The scripts of the live version: from git, or from install/way-back.sql in a checkout
 *  without the history, as on GitHub. The hashes say that they are the right ones. */
function live() {
  let kept;
  const wrong = [];
  const parts = LIVE.parts.map(([file, what, is]) => {
    let all;
    try {
      all = statements(lf(execFileSync('git', ['show', `${LIVE.release}:sql/${file}`], { cwd: fileURLToPath(ROOT), encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] })), file);
    } catch {
      kept ??= unwrap(read('install/way-back.sql'));
      all = kept[file] || [];
    }
    if (hash(all) !== is) wrong.push(`${file} ${hash(all)}`);
    return [file, what, all];
  });
  if (wrong.length) throw new Error(`these scripts of ${LIVE.release} are not as LIVE says. Their hashes are:\n${wrong.join('\n')}`);
  return parts;
}

const HOW = 'In SQL Workshop > SQL Scripts: Upload, then Run.';

export function database() {
  return script({
    head: ['install/database.sql  (step 2 of "Putting the new version live", README.md)', '', `Every script of that step in one. ${HOW}`],
    parts: PARTS.map(([file, what]) => [file, what, statements(read(`sql/${file}`), file)]),
    done: `DONE. All ${PARTS.length} parts are in. Go on with the next step in README.md.`,
  });
}

export function wayBack() {
  const first = 'way-back-first.sql';
  return script({
    head: [`install/way-back.sql  (the packages and routes of ${LIVE.release} again, README.md, "The way back")`, '',
      'Undoes step 2 of "Putting the new version live". Put the website and the teachers\' app',
      `back first. ${HOW} No table, no column and no line goes.`],
    parts: [[first, 'room for the version before', statements(read(`install/${first}`), first)], ...live()],
    done: `DONE. The packages and routes of ${LIVE.release} are back.`,
  });
}

// ---------------------------------------------------------------------------
// The files of the teachers' app
// ---------------------------------------------------------------------------

/** Name in Static Application Files, and where it comes from: everything in apex/, and four files that the website has too. */
export const appFiles = () => [
  ...readdirSync(new URL('apex/', ROOT)).map((f) => [f, `apex/${f}`]),
  ...['web/stso-theme.js', 'web/sam-tet.webp', 'web/assets/stso-mark.png', 'web/assets/fonts/archivo.woff2'].map((path) => [path.split('/').pop(), path]),
];

/** The same rules without comments and spare spaces. What stands between quotes stays as it is. */
export function shorter(css) {
  const outside = (text, pattern, by) => text.replace(new RegExp(`("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*')|${pattern}`, 'g'), (all, quoted, ...rest) => quoted ?? by(...rest));
  let out = outside(css, '/\\*[\\s\\S]*?\\*/|\\s+', () => ' ');
  out = outside(out, ' +', () => ' ');
  out = outside(out, ' ?([{};,]) ?', (sign) => sign);
  out = outside(out, ': ', () => ':');
  return `${outside(out, ';\\}', () => '}').trim()}\n`;
}

/** A zip that is the same on every computer: no compression, no time, sorted by name. */
export function zip(files) {
  const start = []; const list = [];
  let at = 0;
  for (const [name, data] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const path = Buffer.from(name);
    const both = Buffer.alloc(26);             // the part that stands in front of the file and in the list at the end
    both.writeUInt16LE(10, 0);                 // needs version 1.0
    both.writeUInt16LE(0x21, 8);               // 1 January 1980
    both.writeUInt32LE(crc32(data), 10);
    both.writeUInt32LE(data.length, 14);
    both.writeUInt32LE(data.length, 18);
    both.writeUInt16LE(path.length, 22);
    const more = Buffer.alloc(14);
    more.writeUInt32LE((0o100644 << 16) >>> 0, 6); // an ordinary file that everybody may read
    more.writeUInt32LE(at, 10);
    start.push(Buffer.from('PK\x03\x04', 'latin1'), both, path, data);
    list.push(Buffer.from('PK\x01\x02\x14\x03', 'latin1'), both, more, path);
    at += 30 + path.length + data.length;
  }
  const names = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(names.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...start, names, end]);
}

/** Every file of the app, and stso.min.css, which APEX sends to the browser (File URLs: stso#MIN#.css). */
const inZip = () => [
  ...appFiles().map(([name, path]) => [name, /\.(js|css)$/.test(path) ? Buffer.from(read(path)) : readFileSync(new URL(path, ROOT))]),
  ['stso.min.css', Buffer.from(shorter(read('apex/stso.css')))],
];
export const appZip = () => zip(inZip());

/** The security check, with the files of the zip and their sizes in it. */
export function check() {
  const lines = [''];
  for (const file of inZip().map(([name, data]) => `${name} ${data.length} `).sort()) {
    if (lines.at(-1).length + file.length > 90) lines.push('');
    lines[lines.length - 1] += file;
  }
  const list = /(c_files CONSTANT VARCHAR2\(2000\) :=\n)[\s\S]*?;\n/;
  const text = read('sql/25_security_check.sql');
  if (!list.test(text)) throw new Error('sql/25_security_check.sql has no c_files');
  return text.replace(list, (all, head) => `${head}${lines.map((l) => `        '${l}'`).join(' ||\n')};\n`);
}

export const MADE = { 'install/database.sql': database, 'install/way-back.sql': wayBack, 'install/app-files.zip': appZip, 'sql/25_security_check.sql': check };

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const [path, make] of Object.entries(MADE)) {
    const made = Buffer.from(make());
    if (path.endsWith('.sql') && made.length > MOST_BYTES * 0.95) throw new Error(`${path} would have ${made.length} bytes, and SQL Workshop takes ${MOST_BYTES}. Leave its last part out and run that script by itself.`);
    writeFileSync(new URL(path, ROOT), made);
    console.log(`${path.padEnd(25)} ${made.length.toLocaleString('en').padStart(8)} bytes`);
  }
}
