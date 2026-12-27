/* Files made in the browser: for the label printer a picture that knows its true size,
   a PDF with one label on each page and an Excel list, and for the teachers the
   instrument record in Excel. There is no library, and nothing is sent anywhere.

   web/js/files.js and apex/stso-files.js are the same file, for the student website and
   for the teachers' app (tests/assets.test.mjs compares them). So it imports nothing. */

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const utf8 = (s) => new TextEncoder().encode(s);
function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
/** Numbers as bytes: [value, how many bytes], smallest byte first. */
const le = (...list) => Uint8Array.from(list.flatMap(([v, n]) => Array.from({ length: n }, (_, i) => (v >>> (8 * i)) & 255)));
const be4 = (v) => le([v, 4]).reverse();

/** Writes the true size into a PNG (dots in a metre), so a computer prints it at 100%. */
export function sizedPng(png, perMetre) {
  const body = join([utf8('pHYs'), be4(perMetre), be4(perMetre), Uint8Array.of(1)]);
  const chunk = join([be4(9), body, be4(crc32(body))]);
  return join([png.subarray(0, 33), chunk, png.subarray(33)]); // 33: straight after the header
}

/** A .zip without compression, which is what an .xlsx file is. files: [[name, text], …] */
function zip(files) {
  const parts = [];
  const list = [];
  let at = 0;
  for (const [name, content] of files) {
    const n = utf8(name);
    const data = utf8(content);
    // version, flags, method, time, date (1 January 1980), checksum, two sizes, name length, no extras
    const about = le([20, 2], [0, 2], [0, 2], [0, 2], [33, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [n.length, 2], [0, 2]);
    parts.push(le([0x04034b50, 4]), about, n, data);
    list.push(le([0x02014b50, 4], [20, 2]), about, le([0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), n);
    at += 30 + n.length + data.length;
  }
  const index = join(list);
  return join([...parts, index, le([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [index.length, 4], [at, 4], [0, 2])]);
}

// Excel refuses a file with control characters, which come along when text is pasted
const xml = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const DOCS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const TYPES = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

const letter = (x) => String.fromCharCode(65 + x);
/** One cell. A number stays a number, { f, v } is a formula and what it gives, everything else is text. */
function cell(value, at, look, words) {
  const style = look ? ` s="${look}"` : '';
  if (value?.f) return `<c r="${at}"${style}><f>${xml(value.f)}</f><v>${value.v}</v></c>`;
  if (typeof value === 'number') return `<c r="${at}"${style}><v>${value}</v></c>`;
  return `<c r="${at}"${style} t="s"><v>${words(String(value ?? ''))}</v></c>`;
}

/**
 * An Excel file. sheets: [{ name, rows, bold, money, freeze, page, wide }]
 * bold: the rows in bold, counted from 0. money: the columns with an amount, counted from 0.
 * freeze: how many rows stay on top. page: 'portrait' or 'landscape', to print it one page wide.
 * wide: how wide the columns are at least, in letters, for a sheet that somebody fills in.
 */
export function workbook(sheets) {
  const known = new Map();
  let used = 0;
  const words = (w) => { used += 1; if (!known.has(w)) known.set(w, known.size); return known.get(w); };
  const shown = (v) => String(v?.f ? v.v : v ?? '').length;
  const pages = sheets.map(({ rows, bold = [], money = [], freeze = 0, page, wide = [] }) => {
    const look = (x, y) => (bold.includes(y) ? 1 : 0) + (money.includes(x) && typeof (rows[y][x]?.f ? rows[y][x].v : rows[y][x]) === 'number' ? 2 : 0);
    const data = rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => cell(v, `${letter(x)}${y + 1}`, look(x, y), words)).join('')}</row>`).join('');
    const across = Math.max(...rows.map((r) => r.length));
    // a line that stands alone in its row runs on over the empty cells beside it
    const widths = Array.from({ length: across }, (_, x) => `<col min="${x + 1}" max="${x + 1}" width="${Math.min(60, Math.max(...rows.filter((r) => r.length > 1).map((r) => shown(r[x])), wide[x] || 4) + (money.includes(x) ? 6 : 3))}" customWidth="1"/>`).join('');
    return `${HEAD}<worksheet xmlns="${MAIN}">${page ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' : ''}${freeze ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${freeze}" topLeftCell="A${freeze + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : ''}<cols>${widths}</cols><sheetData>${data}</sheetData>${page ? `<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${page}" fitToWidth="1" fitToHeight="0"/>` : ''}</worksheet>`;
  });
  const each = (make) => sheets.map((s, k) => make(k + 1, s)).join('');
  const last = sheets.length;
  const font = (more) => `<font>${more}<sz val="11"/><name val="Calibri"/></font>`;
  const looks = [[0, 0], [0, 1], [4, 0], [4, 1]].map(([format, face]) => `<xf numFmtId="${format}" fontId="${face}" fillId="0" borderId="0" xfId="0"${format ? ' applyNumberFormat="1"' : ''}${face ? ' applyFont="1"' : ''}/>`).join(''); // plain, bold, money, bold money
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPES}.sheet.main+xml"/>${each((n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${TYPES}.worksheet+xml"/>`)}<Override PartName="/xl/styles.xml" ContentType="${TYPES}.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${TYPES}.sharedStrings+xml"/></Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${DOCS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${DOCS}"><sheets>${each((n, s) => `<sheet name="${xml(s.name)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${each((n) => `<Relationship Id="rId${n}" Type="${DOCS}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}<Relationship Id="rId${last + 1}" Type="${DOCS}/styles" Target="styles.xml"/><Relationship Id="rId${last + 2}" Type="${DOCS}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
    ...pages.map((sheet, k) => [`xl/worksheets/sheet${k + 1}.xml`, sheet]),
    ['xl/styles.xml', `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="2">${font('')}${font('<b/>')}</fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4">${looks}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ['xl/sharedStrings.xml', `${HEAD}<sst xmlns="${MAIN}" count="${used}" uniqueCount="${known.size}">${[...known.keys()].map((w) => `<si><t xml:space="preserve">${xml(w)}</t></si>`).join('')}</sst>`],
  ]);
}

/** One sheet where everything is text, so 7 never turns into 7.0 in a label app. */
export const xlsx = (name, rows) => workbook([{ name, rows: rows.map((r) => r.map(String)) }]);

/** A PDF with one picture filling each page. pages: [{ mm: [w, h], cols, rows, bits }], bits: 1 is white. */
export function pdf(pages) {
  const parts = [];
  const at = [];
  let size = 0;
  const put = (p) => { const b = typeof p === 'string' ? utf8(p) : p; parts.push(b); size += b.length; };
  const object = (n, about, data) => {
    at[n] = size;
    put(`${n} 0 obj\n${about}\n`);
    if (data) { put('stream\n'); put(data); put('\nendstream\n'); }
    put('endobj\n');
  };
  const pt = (mm) => Number(((mm * 72) / 25.4).toFixed(3));
  put('%PDF-1.4\n%âãÏÓ\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>');
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, k) => `${3 + k * 3} 0 R`).join(' ')}] >>`);
  pages.forEach((p, k) => {
    const n = 3 + k * 3;
    const [w, h] = p.mm.map(pt);
    const draw = utf8(`q ${w} 0 0 ${h} 0 0 cm /L Do Q`);
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /L ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    object(n + 1, `<< /Length ${draw.length} >>`, draw);
    object(n + 2, `<< /Type /XObject /Subtype /Image /Width ${p.cols} /Height ${p.rows} /ColorSpace /DeviceGray /BitsPerComponent 1 /Interpolate false /Length ${p.bits.length} >>`, p.bits);
  });
  const xref = size;
  put(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${at.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return join(parts);
}

/** Puts a file in the person's downloads. */
export function save(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
