/* What STSO prints on its own paper: the letterhead, the instrument loan slip with
   the agreement on its second page and the payment receipt on its third, the slip of
   a loan to another club, and the preview they are printed from.

   web/js/slip.js and apex/stso-slip.js are the same file, for the student website and
   for the teachers' app (tests/slip.test.mjs compares them). So it imports nothing.
   The name, the Malay and Chinese names and the address are the letterhead of the
   school's own paper form ("Borang Peminjaman Instrumen"). */

const CLUB = {
  en: 'Sam Tet Symphony Orchestra',
  ms: 'Orkestra Simfoni SMJK Sam Tet, Ipoh',
  zh: '怡保三德国民型中学交响乐团',
  address: '5, Jalan Gereja, 30300 Ipoh, Perak Darul Ridzuan',
  phone: '05-254 5457',
};
/* The S-clef crest, one outline 121 wide and 200 tall (web/js/crest.js) */
const CREST = 'M71 95.5C72.5 95.5 73 98.6 73.2 99.6 77 118.4 73.5 131.9 57.2 143.3 44.4 152.2 37.7 153.8 34.1 170.5 32.9 176 33.2 182.4 36.1 187.2 39.7 193.1 46.8 198.5 53.7 199.7 66.8 202 92.1 197.2 86.9 178.9 86.1 176.1 85.5 173.2 83.3 171.1 81 169 77.5 167.9 74.4 167.7 71.3 167.6 67.9 168.6 66 171.2 64.9 172.6 64.6 174.5 64.6 176.3 64.9 185 78.5 183.4 72.3 189.2 70.2 191.2 67 191.5 64.2 191.3 56.8 190.8 46.4 186.3 46.4 177.6 46.4 175.8 46.7 174.1 47.7 172.5 53.1 164.2 63.2 160.3 70.8 154.6 75.5 151.1 79.5 147.1 83.6 143 86.9 139.7 90.2 136.5 92.1 132.1 94.7 125.9 93 118.5 93 112 93 107.2 93.8 101.7 92.4 97.1 90.2 89.4 84.9 83.1 79.3 77.6 64.3 63.1 46.3 55.5 25.5 59.5 13.1 61.9 5.4 67.8 2.1 80.2 1.1 84.1 -.6 87.2 0.1 91.4 0.5 93.4 1.7 94.2 3.5 92.9 7.7 89.7 8.1 84.2 10.6 80 12.5 76.8 15.7 74.6 18.7 72.5 21.1 71 23.6 68.9 26.3 67.9 32.3 65.7 42.2 67.9 47.9 70.2 53.1 72.3 58.9 76.9 59.8 82.8 60.3 86.6 58.4 91.8 56.3 94.9 53.8 98.7 49.9 101.4 45.2 101.6 35.8 101.8 25.5 97.2 28.1 85.9 28.8 82.9 30.9 80.6 31.9 77.8 32.2 77.1 32.4 76.3 32 75.6 30.4 72.9 26.6 76.3 25.3 77.4 21.7 80.6 17.2 84.1 16.4 89.1 15.8 92.5 15.7 97.4 17 100.5 20.7 109.5 33 114.5 42.2 114.9 44.3 115 46.4 114.3 48.4 114.1 51.5 113.8 54.5 114.1 57.3 112.6 61.5 110.4 66 105.8 68.3 101.6 68.9 100.6 70 95.6 71 95.5ZM87.5 15.2C86.6 16.6 79.8 15.6 77.5 16.7 75.7 17.6 74.7 19.1 73.9 20.8 71.4 27.1 76.3 31 81.8 32.9 87.9 35 95 30.7 98.3 25.6 100.1 22.8 99.7 19.6 99.6 16.5 99.5 14.5 99.4 12.6 98.7 10.8 96.6 5.9 89.9 1.3 84.9 0.2 80.5 -.7 75.7 -.4 71.2 -.3 67.5 -.3 63.9 -.6 60.3 0.4 49.6 3.5 38.9 9.8 34.8 20.6 32.1 27.5 31.9 33.4 34.1 40.4 34.7 42.2 35.1 44 36.3 45.6 37.7 47.5 39.8 48.6 41.7 50 51.8 57.7 57.2 59.7 68.5 64.7 72.4 66.4 76.6 67.7 80.1 70.2 87.3 75.4 92.6 83.8 97.3 91.2 99.2 94.2 101.1 97.8 101.8 101.3 102.7 105.5 102.5 122.3 101.9 126.8 101.7 128.3 101 129.6 100.5 130.9 99.8 133 96.1 142.5 100.6 142.1 101.3 142 102 141.7 102.5 141.3 107.5 137.7 116.8 119.6 118.8 113.4 121.1 105.9 120.9 98.8 120.1 91.1 119.6 86.9 119.5 81.4 117.9 77.5 113.1 66 91.4 53.5 80.3 47.7 73.3 44.1 70.6 43.6 63.4 38.6 59.4 35.9 52.3 32.4 49.7 28.4 48.5 26.6 48.7 24.3 48.7 22.2 49.1 4.9 76.5 0 86.1 10.7 87.1 11.8 88.5 13.6 87.5 15.2Z';

const RELATIONS = { Mother: 'Ibu / mother', Father: 'Bapa / father', Guardian: 'Penjaga / guardian' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** An element: el('p.big', 'text', another element, …). Text stays text, so nothing in it can become HTML. */
function el(name, ...inside) {
  const [tag, ...classes] = name.split('.');
  const node = document.createElement(tag);
  if (classes.length) node.className = classes.join(' ');
  node.append(...inside.flat().filter((x) => x != null && x !== '' && x !== false));
  return node;
}
function drawing(viewBox, d, label) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', viewBox);
  if (label) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label); } else svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
}

/** "2026-12-12T16:20:05+08:00" or "2026-12-12 16:20" as "12 Dec 2026, 16:20". Malaysia time, as the database writes it. */
export function when(text) {
  const [, y, m, d, time] = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d:\d\d))?/.exec(text || '') || [];
  return y ? `${Number(d)} ${MONTHS[m - 1]} ${y}${time ? `, ${time}` : ''}` : '';
}
const now = () => when(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'short', timeStyle: 'short' }).format(new Date()));
const rm = (n) => `RM${Number(n).toLocaleString('en-MY', { minimumFractionDigits: Number(n) % 1 ? 2 : 0 })}`;

/** The words of an agreement: its introduction, and its clauses as [heading, text]. */
export function clausesOf(lines) {
  const [intro, ...rest] = Array.isArray(lines) ? lines : lines.split('\n').filter(Boolean);
  return [intro, rest.map((line) => { const at = line.indexOf(': '); return at < 0 ? ['', line] : [line.slice(0, at), line.slice(at + 2)]; })];
}

/** A drawn signature. It is kept as "M12 80L14 78": whole numbers in a box of 600 by 240. */
export function ink(d, name) {
  const strokes = /^M[ML0-9 ]+$/.test(d || '') ? d.slice(1).split('M').map((s) => s.split('L').map((p) => p.split(' ').map(Number))) : [];
  // Corners rounded off, as on the website (smooth in web/js/sign.js)
  const line = strokes.map((p) => {
    const end = p[p.length - 1];
    if (p.length < 3) return `M${p[0]}L${end}`;
    return `M${p[0]}${p.slice(1, -1).map((q, i) => { const next = p[i + 2]; return `Q${q} ${next === end ? end : [(q[0] + next[0]) / 2, (q[1] + next[1]) / 2]}`; }).join('')}`;
  }).join('');
  const svg = drawing('0 0 600 240', line, `Signature of ${name}`);
  svg.setAttribute('class', 'paper-ink');
  return svg;
}

const crest = () => el('span.paper-crest', drawing('0 0 121 200', CREST));
const inLang = (lang, node) => { node.lang = lang; return node; };

export function letterhead() {
  return el('header.paper-head', crest(), el('div', el('p.paper-club', CLUB.en),
    el('p.paper-names', inLang('ms', el('span', CLUB.ms)), inLang('zh-Hans', el('span.paper-zh', CLUB.zh))),
    el('p', `${CLUB.address}. `, el('span.paper-tel', `Tel ${CLUB.phone}`))));
}

/** A label in Malay, the language of the school's forms, with the English after it. */
const both = (ms, en) => [inLang('ms', el('span.paper-ms', ms)), el('span.paper-gloss', en)];
const line = () => el('span.paper-line');

function facts(rows) {
  return el('dl.paper-facts', rows.map(([ms, en, value]) => el('div', el('dt', both(ms, en)), el('dd', value || line()))));
}
function table(name, heads, rows, foot) {
  const cell = (tag, x) => { const [value, cls] = Array.isArray(x) ? x : [x]; return el(cls ? `${tag}.${cls}` : tag, value); };
  return el(`table.paper-table.${name}`, el('thead', el('tr', heads.map(([ms, en, cls]) => { const th = cell('th', [null, cls]); th.scope = 'col'; th.append(...both(ms, en)); return th; }))),
    el('tbody', rows.map((r) => el('tr', r.map((x) => cell('td', x))))), foot);
}
function signature(ms, en, how, name, date, note) {
  return el('div.paper-sign', el('div.paper-sign-box', how), el('p.paper-sign-who', both(ms, en)),
    el('p', el('span', both('Nama', 'Name')), name ? el('b', name) : line()), el('p', el('span', both('Tarikh', 'Date')), date ? el('b', date) : line()), note);
}

/** The picture of a DuitNow receipt, exactly as the database keeps it. Anything else is not shown. */
function picture(data) {
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(data || '')) return null;
  const img = el('img.paper-picture');
  img.alt = 'DuitNow receipt';
  img.src = data;
  return img;
}

/** The title of a page, with the reference in its box on the right. */
const topOf = (ref, name = ['No. rujukan', 'Reference']) => (ms, en, before) => el('div.paper-top', before, el('div.paper-title', inLang('ms', el('h2', ms)), el('p', en)),
  el('dl.paper-ref', el('div', el('dt', both(...name)), el('dd', ref))));
const wide = (n, node) => { node.colSpan = n; return node; };
/** What pages are made of. The teachers' app makes the instrument record with it (apex/stso-assets.js). */
export const pieces = { el, both, inLang, crest, facts, table, signature, topOf, wide, rm, now };
/** How somebody signed: the drawing, or the name they typed. */
const mark = (d, how, name) => (d ? ink(d, name) : how === 'Typed' ? el('span.paper-typed', name) : null);
/** The words of an agreement side by side, as pieces of a page. */
function agreement(terms) {
  const sides = ['ms', 'en'].map((l) => [l, ...clausesOf(terms[l])]);
  return [el('div.paper-intro', sides.map(([l, intro]) => inLang(l, el('p', intro)))), el('ol.paper-clauses', sides[0][2].map((_, k) => el('li', sides.map(([l, , clauses]) => {
    const [name, text] = clauses[k] || ['', ''];
    return inLang(l, el('p', el('b', `${k + 1}.${name && ` ${name}.`}`), ' ', text));
  }))))];
}

/**
 * The slip of one request: two A4 pages, and a third one with the DuitNow receipt once a
 * teacher has checked it. s is what me/signature and sign_view answer (docs/LOGIN_API.md).
 * What the database does not know yet is left as a line to write on.
 */
export function loanSlip(s) {
  const ref = `STSO${s.loan_id}`;
  const signed = !!s.signed_at;
  const receipt = s.receipt && s.receipt.status === 'Verified' ? s.receipt : null; // a teacher has checked it
  const proof = receipt ? picture(receipt.image) : null;
  const decided = s.status === 'Approved' || s.status === 'Closed';
  const total = s.items.reduce((sum, i) => sum + Number(i.price_rm), 0);
  const foot = (page) => el('footer.paper-foot', el('span', `${ref}, muka surat / page ${page} of ${proof ? 3 : 2}`), el('span', `Perjanjian / agreement ${s.terms.version}. Dicetak / printed ${now()}`));
  const top = topOf(ref);
  const online = 'Laman web STSO / STSO website';
  const parent = s.parent_signed_at
    ? [mark(s.parent_signature, s.parent_how, s.parent_name), s.parent_name, when(s.parent_signed_at), el('p.paper-note', `${RELATIONS[s.parent_relation] || ''}. ${online}`)]
    : s.adult ? [el('span.paper-note', 'Tidak perlu: peminjam menyatakan umurnya 18 tahun ke atas / not needed, the borrower says they are 18 or older'), '-', '-'] : [];
  // Only teachers get the drawing of a teacher. Students read here that it is there.
  const teacher = s.teacher_signed_at
    ? [mark(s.teacher_signature, s.teacher_how, s.teacher_name) || el('span.paper-note', 'Telah ditandatangani. Tandatangan disimpan oleh STSO. / Signed. STSO keeps the signature.'),
      s.teacher_name, when(s.teacher_signed_at), el('p.paper-note', "Aplikasi guru STSO / STSO teachers' app")]
    : [null, decided ? s.decided_by : null];
  const nobody = s.items.length > 0 && s.items.every((i) => i.not_collected); // the loan ended without anybody coming for it
  const paid = s.paid_date ? `dibayar / paid ${when(s.paid_date)}` : s.receipt ? 'resit sedang disemak / receipt being checked' : nobody ? 'tidak perlu dibayar / nothing to pay' : 'belum dibayar / not paid yet';

  const front = el('article.paper', letterhead(),
    top('Slip Peminjaman Instrumen', 'Instrument Loan Slip'),
    s.changed ? el('p.paper-warn', 'The request was changed after it was signed. Check the instruments and the return date.') : null,
    facts([
      ['Nama peminjam', 'Borrower', s.name || s.signed_name],
      ['Kelas', 'Class', s.class_name],
      ['Tarikh permohonan', 'Requested on', when(s.request_date)],
      s.status === 'Rejected' ? ['Keputusan', 'Decision', `Tidak diluluskan / not approved, ${when(s.decision_date)}`]
        : ['Diluluskan oleh', 'Approved by', decided && s.decided_by ? `${s.decided_by}, ${when(s.decision_date)}` : null],
      ['Tarikh pemulangan', 'Return by', when(s.due_date)],
      ['Bayaran sewa', 'Rental fee', `${rm(s.fee_rm)}, ${paid}`],
    ]),
    table('is-items', [['Kod', 'Code'], ['Instrumen', 'Instrument'], ['Jenama', 'Brand'], ['No. siri', 'Serial no.'], ['Keadaan', 'Condition'], ['Harga', 'Price', 'num']],
      s.items.map((i) => [el('b', i.instrument_code), i.section_name || '', i.brand || '', i.serial_no || '-', i.condition || '', [rm(i.price_rm), 'num']]),
      el('tfoot', el('tr', wide(5, el('th', both('Jumlah harga', 'Total price'))), el('td.num', rm(total))))),
    el('p.paper-agree', inLang('ms', el('span', 'Saya telah membaca dan memahami perjanjian di halaman 2 dan bersetuju untuk mematuhinya.')),
      el('span.paper-gloss', 'I have read and understood the agreement on page 2 and I agree to be bound by it.')),
    el('div.paper-signs',
      signature('Tandatangan peminjam', 'Borrower', mark(s.signature, s.how, s.signed_name), signed ? s.signed_name : s.name, signed ? when(s.signed_at) : null,
        signed ? el('p.paper-note', online) : null),
      signature('Tandatangan ibu bapa atau penjaga', 'Parent or guardian, if under 18', ...parent),
      signature('Tandatangan guru', 'Teacher, for STSO', ...teacher)),
    el('h3.paper-sub', both('Untuk kegunaan guru', 'For the teacher')),
    table('is-log', [['Kod', 'Code'], ['Tarikh diambil', 'Collected on'], ['T/t peminjam', 'Borrower signs'], ['Tarikh dipulangkan', 'Returned on'], ['Keadaan', 'Condition'], ['T/t guru', 'Teacher signs']],
      s.items.map((i) => [el('b', i.instrument_code), i.not_collected ? el('span.paper-gloss', 'Tidak diambil / not collected') : when(i.borrow_date), '', when(i.return_date), '', i.return_date ? el('span.paper-gloss', i.returned_to || '') : '']),
      el('tfoot', el('tr', wide(2, el('th', both('Bayaran sewa', 'Rental fee'), ` ${rm(s.fee_rm)}`)), wide(3, el('td', both('Diterima pada', 'Received on'), ' ', s.paid_date ? el('b', when(s.paid_date)) : '',
          s.paid_date && receipt ? ` DuitNow${proof ? ', muka surat / page 3' : ''}` : '')),
        el('td', s.paid_date && receipt && receipt.checked_by ? el('span.paper-gloss', receipt.checked_by) : '')))),
    foot(1));

  const back = el('article.paper.is-back', top('Perjanjian Peminjaman Instrumen', 'Instrument Loan Agreement', crest()), agreement(s.terms), foot(2));
  if (!proof) return [front, back];

  return [front, back, el('article.paper.is-proof', top('Bukti Pembayaran', 'Payment Receipt', crest()),
    facts([
      ['Nama peminjam', 'Borrower', s.name],
      ['Kelas', 'Class', s.class_name],
      ['Bayaran sewa', 'Rental fee', rm(receipt.amount_rm)],
      ['Dibayar pada', 'Paid on', when(s.paid_date)],
      ['Rujukan pembayar', "Payer's reference", receipt.reference || '-'],
      ['Disemak oleh', 'Checked by', [receipt.checked_by, when(receipt.checked_at)].filter(Boolean).join(', ')],
    ]),
    el('p.paper-agree', inLang('ms', el('span', `Resit DuitNow yang dihantar oleh peminjam pada ${when(receipt.sent_at)}.`)),
      el('span.paper-gloss', `The DuitNow receipt that the borrower sent on ${when(receipt.sent_at)}.`)),
    proof, foot(3))];
}

/**
 * The slip of a loan to another club: the instruments and the signatures, then the conditions
 * on a page of their own, so both can be printed on one sheet. More instruments than fit on
 * the front get pages in between. s is what club_slip answers (docs/CLUB_LOANS.md).
 */
export function clubSlip(s) {
  const ref = `CLUB${s.club_loan_id}`;
  const top = topOf(ref);
  const words = (i) => [i.section, i.brand, i.remark, i.serial_no && `no. siri ${i.serial_no}`].filter(Boolean).join(', ');
  const parts = [[]];
  let room = 29; // em left in the table: 8 instruments with two lines each, and 18 on the pages after it
  for (const i of s.items) {
    const lines = Math.max(i.code.length / 14, words(i).length / 21, (i.returned_to || '').length / 11);
    const height = 0.9 + 1.35 * Math.ceil(lines);
    if (height > room && parts.at(-1).length) { parts.push([]); room = 65; }
    parts.at(-1).push(i);
    room -= height;
  }
  const last = parts.length + 1;
  const foot = (page) => el('footer.paper-foot', el('span', `${ref}, muka surat / page ${page} of ${last}`), el('span', `Syarat / conditions ${s.terms.version}. Dicetak / printed ${now()}`));
  const items = (own, sum) => table('is-club', [['Kod', 'Code'], ['Instrumen', 'Instrument'], ['Keadaan', 'Condition'], ['Harga', 'Price', 'num'], ['Dipulangkan pada', 'Returned on'], ['Keadaan', 'Condition'], ['Diterima oleh', 'Received by']],
    own.map((i) => [el('b', i.code), words(i), i.condition_out, [rm(i.price_rm), 'num'],
      when(i.returned_on), i.condition_in || '', i.returned_on ? el('span.paper-gloss', i.returned_to || '') : '']), sum);
  const total = s.items.reduce((sum, i) => sum + Number(i.price_rm), 0);

  const front = el('article.paper', letterhead(), top('Slip Pinjaman Kelab', 'Club Loan Slip'),
    facts([
      ['Kelab peminjam', 'Borrowing club', s.club],
      ['Diambil oleh', 'Collected by', s.person],
      ['Tujuan', 'Purpose', s.purpose],
      ['Tarikh diambil', 'Collected on', when(s.lent_on)],
      ['Tarikh pemulangan', 'Return by', `${when(s.due_date)}${s.moved_on ? `, asalnya / first ${when(s.first_due)}` : ''}`],
      ['Dipinjamkan oleh', 'Lent by', s.lent_by],
    ]),
    items(parts[0], el('tfoot', el('tr', wide(3, el('th', both('Jumlah harga', 'Total price'), parts.length > 1 ? ` (${s.items.length} instrumen / instruments)` : '')), el('td.num', rm(total)), wide(3, el('td'))))),
    el('p.paper-agree', inLang('ms', el('span', `Kelab bersetuju mematuhi syarat-syarat di halaman ${last}.`)), el('span.paper-gloss', `The club agrees to the conditions on page ${last}.`)),
    el('div.paper-signs.is-two',
      signature('Tandatangan wakil kelab', 'For the club', s.person_signature ? ink(s.person_signature, s.person) : null, s.person, s.person_signature ? when(s.signed_at) : null),
      signature('Tandatangan guru', 'Teacher, for STSO', mark(s.signature, s.how, s.lent_by), s.lent_by, when(s.signed_at), el('p.paper-note', "Aplikasi guru STSO / STSO teachers' app"))),
    foot(1));
  return [front, ...parts.slice(1).map((own, k) => el('article.paper', top('Slip Pinjaman Kelab, sambungan', 'Club Loan Slip, continued', crest()), items(own), foot(k + 2))),
    el('article.paper.is-back.is-few', top('Syarat Pinjaman Kelab', 'Conditions of the Club Loan', crest()), agreement(s.terms), foot(last))];
}

/* Everything is sized in em, so one font size makes a page bigger on the screen and
   true to size on paper (A4 is 59.5em wide at 10pt). On a phone the page folds up. */
const CSS = `
.paper { box-sizing: border-box; display: flex; flex-direction: column; gap: 1.05em; margin: 0; padding: 3.2em 4.2em 2.2em; background: #fff; color: #000;
  font: 400 10pt/1.35 Archivo, "Helvetica Neue", Arial, sans-serif; font-stretch: normal; letter-spacing: 0; text-align: left; color-scheme: light; }
.paper, .paper * { transition: none !important; animation: none !important; } /* or fit() below reads the size of a moment ago */
/* The page around it (APEX has a style for every heading, table and list) must not show through. */
.paper * { box-sizing: border-box; max-width: none; margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; letter-spacing: 0; text-transform: none; }
.paper b { font-weight: 700; }
.paper svg { display: block; width: auto; height: auto; max-width: none; fill: currentColor; stroke: none; }
.paper-head { display: flex; align-items: center; gap: 1.5em; padding-bottom: 1.05em; border-bottom: .28em solid #000; }
.paper-crest { flex: none; display: grid; place-items: center; width: 6.6em; height: 6.6em; border-radius: 50%; background: #000; color: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.paper-crest svg { height: 4.9em; }
.paper-club { font-size: 2.15em; font-weight: 800; font-stretch: 116%; line-height: 1.1; }
.paper-names { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 .9em; margin: .3em 0 .1em; font-size: 1.12em; font-weight: 700; }
.paper .paper-zh { font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Noto Sans SC", sans-serif; }
.paper-tel { white-space: nowrap; }
.paper-top { display: flex; align-items: center; justify-content: space-between; gap: 1.4em; }
.paper-title { flex: 1; }
.paper-title h2 { font-size: 1.9em; font-weight: 800; font-stretch: 100%; line-height: 1.15; }
.paper-title p { font-size: 1.15em; }
.paper-ref { flex: none; padding: .5em 1em; border: .13em solid #000; }
.paper-ref dd { font-size: 1.5em; font-weight: 800; line-height: 1.1; }
.paper-gloss { color: #333; font-size: .9em; font-weight: 400; }
.paper-ms + .paper-gloss::before { content: " / "; }
.paper-warn { padding: .6em .9em; border: .13em solid #000; font-weight: 700; }
.paper-facts { display: grid; grid-template-columns: 1fr 1fr; column-gap: 2.4em; }
.paper-facts div { display: flex; flex-direction: column; justify-content: flex-end; min-height: 3.1em; padding: .4em 0 .3em; border-bottom: .07em solid #777; }
.paper-facts dt { font-size: .9em; }
.paper-facts dd { min-height: 1.4em; font-size: 1.12em; font-weight: 700; overflow-wrap: anywhere; }
.paper-facts .paper-line { display: none; }
.paper-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.paper-table :is(th, td) { padding: .45em .6em; border: .07em solid #555; text-align: left; vertical-align: middle; font-size: 1em; overflow-wrap: anywhere; }
.paper-table thead th { font-weight: 700; font-size: .92em; line-height: 1.25; background: #eee; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.paper-table thead .paper-gloss { display: block; }
.paper-table thead .paper-gloss::before { content: none; }
.paper-table tfoot :is(th, td) { font-weight: 700; }
.paper-table .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.is-items thead th:nth-child(1), .is-log thead th:nth-child(1) { width: 20%; }
.is-items thead th:nth-child(5), .is-log thead th:nth-child(5) { width: 13%; }
.is-items thead th:nth-child(6) { width: 15%; }
.is-log :is(tbody, tfoot) td { height: 3.1em; }
.is-club thead th:nth-child(1) { width: 16.5%; }
.is-club thead th:is(:nth-child(3), :nth-child(6)) { width: 10.5%; }
.is-club thead th:is(:nth-child(4), :nth-child(7)) { width: 12.7%; }
.is-club thead th:nth-child(5) { width: 13.5%; }
.is-club tbody td { height: 2.9em; }
.paper-agree { font-size: 1.02em; }
.paper-agree span { display: block; }
.paper-signs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.6em; }
.paper-signs.is-two { grid-template-columns: repeat(2, 1fr); gap: 3em; }
.paper-sign-box { display: flex; align-items: flex-end; height: 5.4em; padding: 0 .3em .15em; border-bottom: .1em solid #000; }
.paper-ink { width: 100%; height: 100%; }
.paper .paper-ink { max-width: 15.5em; fill: none; }
.paper-ink path { fill: none; stroke: #000; stroke-width: 6; stroke-linecap: round; stroke-linejoin: round; }
.paper-typed { font-size: 1.35em; font-style: italic; overflow-wrap: anywhere; }
.paper-sign p { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0 .5em; min-height: 1.75em; padding-top: .3em; font-size: .92em; }
.paper-sign p.paper-note { font-size: .85em; }
.paper-sign p.paper-sign-who { min-height: 3em; align-content: flex-start; align-items: flex-start; font-weight: 700; gap: 0; }
.paper-sign .paper-sign-who .paper-gloss { flex-basis: 100%; }
.paper-sign .paper-sign-who .paper-gloss::before { content: none; }
.paper-line { flex: 1; min-width: 4em; border-bottom: .08em solid #555; }
.paper-sub { padding-top: .2em; font-size: 1.05em; font-weight: 800; }
.paper-intro, .paper-clauses li { display: grid; grid-template-columns: 1fr 1fr; gap: 0 2em; }
.is-back { padding: 2.2em 2.9em 1.8em; gap: .8em; }
.is-back .paper-crest { width: 4.2em; height: 4.2em; }
.is-back .paper-crest svg { height: 3.1em; }
.paper-intro p, .paper-clauses p { font-size: .84em; line-height: 1.29; }
.paper-clauses { display: grid; gap: .45em; list-style: none; }
.paper-intro > :last-child, .paper-clauses li > :last-child { padding-left: 1.2em; border-left: .07em solid #999; }
.is-back.is-few :is(.paper-intro p, .paper-clauses p) { font-size: 1.05em; line-height: 1.4; }
.is-back.is-few { gap: 1.6em; }
.is-few .paper-clauses { gap: 1.1em; }
.paper .paper-picture { display: block; align-self: center; width: auto; height: auto; max-width: 100%; max-height: 53em; border: .07em solid #555; }
.is-proof { padding-top: 2.6em; }
.paper-foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1.5em; margin-top: auto; padding-top: .55em; border-top: .07em solid #555; font-size: .8em; }

.paper-view { width: 100vw; height: 100dvh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; overflow: auto; background: #5b5f66; color: #000; font: 400 18px/1.4 Archivo, "Helvetica Neue", Arial, sans-serif; }
.paper-view::backdrop { background: #5b5f66; }
.paper-bar { position: sticky; top: 0; z-index: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; padding: 12px max(16px, calc(50vw - 595px)); background: #fff; border-bottom: 1px solid #000; }
.paper-bar h2 { flex: 1 1 12em; margin: 0; outline: none; color: #000; font: 800 20px/1.25 Archivo, "Helvetica Neue", Arial, sans-serif; letter-spacing: 0; }
.paper-bar button { min-height: 48px; padding: 0 22px; border: 2px solid #000; border-radius: 8px; background: #fff; color: #000; font: 700 17px/1.2 Archivo, "Helvetica Neue", Arial, sans-serif; cursor: pointer; }
.paper-bar .is-main { background: #000; color: #fff; }
.paper-bar button:focus-visible { outline: 3px solid #2563eb; outline-offset: 2px; }
.paper-bar .paper-say { flex-basis: 100%; margin: 0; font-size: 17px; }
.paper-pages { display: grid; justify-content: center; gap: 24px; padding: 24px 0 48px; }
.paper-pages .paper { width: 59.5em; min-height: 84.1em; font-size: 20px; box-shadow: 0 3px 18px #0006; }
.paper-copy { display: none; }
@media screen and (max-width: 1240px) {
  .paper-pages { display: block; padding: 0; }
  .paper-pages .paper { width: auto; min-height: 0; padding: 1.6em max(1.1em, calc(50vw - 25em)); margin-bottom: 14px; box-shadow: none; }
  .paper-pages .paper-picture { max-height: none; }
}
@media screen and (max-width: 760px) {
  .paper-bar h2 { flex-basis: 100%; }
  .paper-bar button { flex: 1; }
  .paper-pages .paper { font-size: 18px; }
  .paper-view .paper-head { align-items: flex-start; gap: 1em; }
  .paper-view .paper-crest { width: 4.4em; height: 4.4em; }
  .paper-view .paper-crest svg { height: 3.2em; }
  .paper-view .paper-club { font-size: 1.3em; }
  .paper-view .paper-top { flex-wrap: wrap; }
  .paper-view .paper-title { flex-basis: 60%; }
  .paper-view .paper-title h2 { font-size: 1.45em; }
  .paper-view :is(.paper-facts, .paper-signs, .paper-intro, .paper-clauses li) { grid-template-columns: 1fr; }
  .paper-view :is(.paper-gloss, .paper-facts dt, .paper-intro p, .paper-clauses p, .paper-foot, .paper-sign p, .paper-note, .paper-names, .paper-table thead th) { font-size: 1em; }
  .paper-view .paper-clauses li > :last-child, .paper-view .paper-intro > :last-child { padding: .4em 0 0; border: 0; color: #333; }
  .paper-view .paper-table, .paper-view .paper-table :is(tbody, tfoot, tr, td) { display: block; width: auto; }
  .paper-view .paper-table thead, .paper-view .is-log { display: none; }
  .paper-view .paper-sub { display: none; }
  .paper-view .paper-table tr { padding: .6em 0; border-bottom: .07em solid #777; }
  .paper-view .paper-table :is(td, tfoot th) { display: inline; border: 0; padding: 0 .5em 0 0; }
}
/* the printed copy: true to size, and out of sight until it is printed */
.paper-copy .paper { width: 210mm; min-height: 296mm; }
.paper-copy.is-measured { display: block; position: absolute; left: -400mm; top: 0; visibility: hidden; }
@media print {
  body.is-paper { margin: 0 !important; padding: 0 !important; min-width: 0 !important; background: #fff !important; }
  body.is-paper > :not(.paper-copy) { display: none !important; }
  body.is-paper > .paper-copy { display: block; }
  .paper-copy .paper { break-after: page; }
  .paper-copy .paper:last-child { break-after: auto; }
  .paper-copy .paper :is(tr, li, .paper-signs) { break-inside: avoid; }
}`;

/** Waits for the fonts of these pages, at most two seconds: other letters are wider or narrower. */
async function lettersReady(pages) {
  if (!document.fonts || !pages.offsetHeight) return; // asking for the height makes the browser fetch them
  await Promise.race([document.fonts.ready, new Promise((go) => { setTimeout(go, 2000); })]);
}

/** Waits for the pictures on these pages, and notes their size: then a copy has room for them from the start. */
const picturesReady = (pages) => Promise.all([...pages.querySelectorAll('img')].map(async (img) => {
  try {
    await img.decode();
    img.width = img.naturalWidth;
    img.height = img.naturalHeight;
  } catch {
    img.replaceWith(el('p.paper-note', 'Gambar tidak dapat dipaparkan / the picture cannot be shown'));
  }
}));

/** Long names or another font must not push a line onto a page of its own: makes the letters a little smaller until it fits. */
function fit(copy) {
  copy.classList.add('is-measured');
  for (const page of copy.querySelectorAll('.paper')) {
    page.style.minHeight = '0';
    page.style.fontSize = '';
    const most = page.offsetWidth * (295 / 210);
    for (let size = 10; page.offsetHeight > most && size > 7; size -= 0.1) page.style.fontSize = `${size.toFixed(1)}pt`;
    page.style.minHeight = '';
  }
  copy.classList.remove('is-measured');
}

let ready = null; // takes away the pages that would print now

/**
 * Gets pages ready to print: from now on this document prints only them, also with
 * Ctrl+P. page is the CSS of @page. A page that may run on over several sheets is
 * flowing. Gives a function that takes them away again.
 */
export function layOut(pages, { page = 'size: A4 portrait; margin: 0', css = '', flowing = false } = {}) {
  if (ready) ready(); // one set at a time, or the printer gets both
  const style = el('style', `${CSS}${css}\n@media print { @page { ${page} } }`);
  const copy = el('div.paper-copy', pages.map((p) => p.cloneNode(true)));
  copy.setAttribute('aria-hidden', 'true');
  document.head.append(style);
  document.body.append(copy);
  document.body.classList.add('is-paper');
  if (!flowing) fit(copy);
  const away = () => {
    style.remove();
    copy.remove();
    if (ready !== away) return; // other pages took their place
    ready = null;
    document.body.classList.remove('is-paper');
  };
  ready = away;
  return away;
}

/** What to say when askToPrint() gives false. */
export const NO_PRINTER = 'No print window opened here. Open this page in Chrome, Edge or Safari, then press Print again.';

/** Opens the print window. Gives false when none opened: some apps show web pages without one. */
export function askToPrint() {
  if (typeof window.print !== 'function') return Promise.resolve(false);
  return new Promise((done) => {
    const start = performance.now();
    let began = false;
    let ended = false;
    let back = false; // on a computer print() comes back when its window is closed. Firefox says afterprint long before that
    const begins = () => { began = true; };
    const ends = () => {
      ended = true;
      if (back) finish(performance.now() - start > 250 || !matchMedia('(pointer: fine)').matches); // nobody closes the window that fast
    };
    const finish = (opened) => {
      window.removeEventListener('beforeprint', begins);
      window.removeEventListener('afterprint', ends);
      done(opened);
    };
    window.addEventListener('beforeprint', begins);
    window.addEventListener('afterprint', ends);
    window.print();
    back = true;
    if (ended) ends();
    setTimeout(() => finish(began || performance.now() - start > 1200), 800);
  });
}

/**
 * Shows pages on the screen the way they will look on paper, with a Print button.
 * get fetches them: { pages, note }. When it fails, its message is shown instead.
 * paper is what layOut takes.
 */
export async function showPaper(title, get, paper) {
  // Pressed twice while this file was loading: only the last window stays
  for (const other of document.querySelectorAll('.paper-view[open]')) other.close();
  let done = null;
  const style = el('style', CSS);
  document.head.append(style);
  const heading = el('h2', title);
  heading.tabIndex = -1;
  heading.id = 'paper-title';
  const button = (name, text, run) => { const b = el(name, text); b.type = 'button'; b.addEventListener('click', run); return b; };
  const print = button('button.is-main', 'Print', async () => {
    if (!(await askToPrint())) { say.textContent = NO_PRINTER; say.hidden = false; }
  });
  print.hidden = true;
  const say = el('p.paper-say', 'Getting it…');
  say.setAttribute('role', 'status');
  const pages = el('div.paper-pages');
  const view = el('dialog.paper-view', el('div.paper-bar', heading, print, button('button', 'Close', () => view.close()), say), pages);
  view.setAttribute('aria-labelledby', heading.id);
  view.addEventListener('close', () => { if (done) done(); style.remove(); view.remove(); }, { once: true });
  document.body.append(view);
  view.showModal();
  heading.focus();
  try {
    const { pages: list, note } = await get();
    if (!view.open) return;
    pages.append(...list);
    await Promise.all([lettersReady(pages), picturesReady(pages)]);
    if (!view.open) return;
    done = layOut(list, paper);
    await Promise.all([...document.querySelectorAll('.paper-copy')].map(picturesReady));
    print.hidden = false;
    say.textContent = note || '';
    say.hidden = !note;
  } catch (error) {
    if (error.auth) { view.close(); return; } // signed out: the website asks for the password
    say.textContent = error.message || 'Could not get it. Check your internet, then try again.';
  }
}
