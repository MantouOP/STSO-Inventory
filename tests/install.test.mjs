// The three files that somebody carries into Oracle APEX by hand (install/): they are made
// from sql/, apex/ and web/ as these are now, they hold the same statements and the same
// files, and SQL Workshop takes them. tests/oracle/run.sh runs them on a real Oracle.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { crc32 } from 'node:zlib';
import { MADE, PARTS, LIVE, MOST_BYTES, appFiles, shorter, statements, unwrap } from '../install/build.mjs';

const at = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(at(path), 'utf8').replace(/\r\n/g, '\n');
const SCRIPTS = ['install/database.sql', 'install/way-back.sql'];

/** What a zip holds, read from the list at its end, as every program does it. */
function unzip(zip) {
  const end = zip.lastIndexOf('PK\x05\x06', undefined, 'latin1');
  const files = {};
  let p = zip.readUInt32LE(end + 16);
  for (let n = 0; n < zip.readUInt16LE(end + 10); n += 1) {
    const [crc, size, , name, extra, comment] = [16, 20, 24, 28, 30, 32].map((o) => (o < 28 ? zip.readUInt32LE(p + o) : zip.readUInt16LE(p + o)));
    const start = zip.readUInt32LE(p + 42);
    const from = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28);
    const path = zip.toString('utf8', p + 46, p + 46 + name);
    files[path] = zip.subarray(from, from + size);
    assert.equal(zip.readUInt16LE(p + 10), 0, `${path} is not compressed`);
    assert.equal(crc32(files[path]), crc, path);
    p += 46 + name + extra + comment;
  }
  assert.equal(p, end, 'the list ends where it should');
  return files;
}

describe('the files for Oracle APEX', () => {
  for (const [path, make] of Object.entries(MADE)) {
    it(`${path} is what the build makes now`, () => {
      const is = path.endsWith('.sql') ? Buffer.from(read(path)) : readFileSync(at(path));
      assert.ok(is.equals(Buffer.from(make())), `${path} is out of date. Run "npm run build" and commit what it writes.`);
    });
  }

  it('every script of sql/ is in the one file, or somebody runs it by itself', () => {
    const alone = ['22_teacher_sign_in.sql', '24_close_old_routes.sql', '25_security_check.sql', '30_remove_samples.sql'];
    const course = /^(0[0-8]|11)_/; // the design of the course and its sample data: long there, and never again on live
    const others = readdirSync(at('sql/')).filter((f) => f.endsWith('.sql') && !course.test(f) && !/_tests\.sql$/.test(f) && !alone.includes(f));
    assert.deepEqual(PARTS.map(([f]) => f).sort(), others.sort(), 'add a new script to PARTS in install/build.mjs, or to the list here and to the steps in README.md');
    const steps = read('README.md').split('## Putting the new version live')[1].split('\n## ')[0];
    for (const f of alone) assert.ok(steps.includes(f), `README.md says when to run ${f}`);
  });

  it('they hold every statement of the scripts, word for word, and nothing else', () => {
    const held = unwrap(read('install/database.sql'));
    assert.deepEqual(Object.keys(held), PARTS.map(([f]) => f), 'in this order');
    let n = 0;
    for (const [f] of PARTS) {
      const source = read(`sql/${f}`);
      for (const s of held[f]) {
        assert.equal(source.split('\n').slice(s.line - 1).join('\n').startsWith(s.text), true, `${f}:${s.line}`);
        n += 1;
      }
      // What the splitting left out: comments between the statements, their ends, COMMIT and empty lines
      let rest = source;
      for (const s of held[f]) rest = rest.replace(s.text, () => '');
      assert.deepEqual(rest.split('\n').filter((l) => !/^\s*(--.*)?$|^\/$|^;$|^COMMIT;$/.test(l)), [], `${f}: this is not in the one file`);
    }
    assert.ok(n > 50, `${n} statements`);
    const back = unwrap(read('install/way-back.sql'));
    assert.deepEqual(Object.keys(back), ['way-back-first.sql', ...LIVE.parts.map(([f]) => f)]);
    assert.deepEqual(back['way-back-first.sql'].map((s) => s.text), statements(read('install/way-back-first.sql'), '').map((s) => s.text));
  });

  it('SQL Workshop takes them: not too long, and one block that ends once', () => {
    for (const path of SCRIPTS) {
      const text = read(path);
      assert.ok(Buffer.byteLength(text) < MOST_BYTES * 0.95, `${path} has ${Buffer.byteLength(text)} bytes`);
      const lines = text.split('\n');
      assert.equal(lines.filter((l) => l.trim() === '/').length, 2, `${path}: the block, and the statement that shows its lines`);
      const top = lines.slice(0, lines.indexOf('DECLARE')).filter((l) => l && !l.startsWith('--'));
      assert.deepEqual(top, [], 'nothing that SQL Workshop leaves out');
      for (const [, sign, piece] of text.matchAll(/^ {4}add\(q'(.)([\s\S]*?)\1'\);$/gm)) {
        assert.ok(Buffer.byteLength(piece) <= 30000, `${path}: a text of ${Buffer.byteLength(piece)} bytes`);
        assert.ok(!piece.includes(`${sign}'`));
      }
      // Two things that must never happen on the live database
      assert.doesNotMatch(text, /ORDS\s*\.\s*DELETE_MODULE|DROP TABLE|TRUNCATE TABLE/i, path);
    }
  });

  it('a script that the build cannot split stops it', () => {
    for (const [bad, why] of [['SET DEFINE OFF\n', /leaves this line out/], ['BEGIN\n    NULL;\nEND;\n', /no \/ at the end/], ['CREATE TABLE a (b NUMBER)\n', /no ; at the end/], ['  DECLARE\n', /leaves this line out/]]) {
      assert.throws(() => statements(bad, 'x.sql'), why, bad);
    }
  });

  it('the zip has every file of the app, as the source has it', () => {
    const zip = readFileSync(at('install/app-files.zip'));
    const files = unzip(zip);
    assert.deepEqual(Object.keys(files), [...appFiles().map(([name]) => name), 'stso.min.css'].sort());
    for (const [name, path] of appFiles()) {
      assert.ok(files[name].equals(/\.(js|css)$/.test(name) ? Buffer.from(read(path)) : readFileSync(at(path))), name);
    }
    // Every file that another one asks for by name
    const asked = new Set(Object.entries(files).filter(([name]) => /\.(js|css)$/.test(name))
      .flatMap(([, data]) => [...data.toString().matchAll(/(?:new URL\(|from |url\(|\[)["']\.?\/?([\w-]+\.(?:js|png|webp|woff2))["']/g)].map((m) => m[1])));
    assert.ok(asked.size > 8, [...asked].join(', '));
    assert.deepEqual([...asked].filter((name) => !files[name]), []);
    // README.md names the files that are not in apex/
    const list = read('README.md').split("### How the teachers' app is put together")[1].split('\n## ')[0];
    for (const [name, path] of appFiles()) if (!path.startsWith('apex/')) assert.ok(list.includes(name), name);
  });
});

describe('stso.min.css', () => {
  it('keeps what stands between quotes, and the spaces that mean something', () => {
    assert.equal(shorter(`/* it's "one" */\n.a::before { content: "a  ;  /* b */  }"; }\n\n.a .b > c, .d :hover { margin: calc(1px + 2px) 0; }\n@media (min-width: 640px) and (hover: hover) {\n  .e { color: red; }\n}\n`),
      '.a::before{content:"a  ;  /* b */  }"}.a .b > c,.d :hover{margin:calc(1px + 2px) 0}@media (min-width:640px) and (hover:hover){.e{color:red}}\n');
  });

  it('has the same rules as stso.css', async (t) => {
    let browser;
    try {
      const { chromium } = createRequire(import.meta.url)('playwright');
      browser = await chromium.launch();
    } catch (err) { return t.skip(`no browser: ${err.message.split('\n')[0]}`); }
    try {
      const page = await browser.newPage();
      /** Every rule as the browser understands it. It keeps the value of a variable as it was written, so spaces go. */
      const rules = (css) => page.evaluate((text) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(text);
        return [...sheet.cssRules].map((r) => r.cssText.replace(/\s+/g, ' ').replace(/ ?([,;:{}]) ?/g, '$1'));
      }, css);
      const [long, short] = [await rules(read('apex/stso.css')), await rules(shorter(read('apex/stso.css')))];
      assert.ok(long.length > 500, `${long.length} rules`);
      assert.deepEqual(short, long);
    } finally { await browser.close(); }
  });
});
