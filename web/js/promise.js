/* What a student promises when they sign for an instrument. The words come from
   the school's paper form ("Borang Peminjaman Instrumen"): ms keeps the form's own
   sentences, with "on this slip" where the form points at its table, and en says
   the same in plain English.
   A signed loan remembers which version it was signed under. So to change even one
   word, give it a new version here and add that version in sql/15_loan_signature.sql.
   tests/sign.test.mjs checks that both places say the same. */

import { esc } from './ui.js';

export const PROMISE = {
  version: '2027-1',
  en: [
    'Every instrument on this slip belongs to STSO. I may take it home to practise, and I am fully responsible for it until I return it.',
    'If it is damaged or lost, I must pay for it, based on the price on this slip.',
    'I will bring it back on time, in good condition and with no parts missing.',
    'If STSO asks for it back early, for example to count its stock, I will return it.',
    'I will pay the rental fee on this slip.',
  ],
  ms: [
    'Pelajar yang nama tertera pada slip ini diberi kebenaran khas untuk meminjam instrumen milik Kelab Orkestra Simfoni untuk dibawa pulang ke rumah dengan tujuan menjalani latihan. Pelajar tersebut bertanggungjawab sepenuhnya terhadap instrumen yang dipinjam.',
    'Sebarang kerosakan atau kehilangan pada instrumen tersebut adalah tanggungjawab peminjam tersebut dan peminjam MESTI membayar ganti rugi berdasarkan harga yang dipaparkan pada slip ini.',
    'Pelajar yang memulangkan instrumen yang dipinjamkan perlulah memastikan instrumen tersebut dalam keadaan yang baik tanpa sebarang kerosakan atau kehilangan mana-mana bahagian.',
    'Kelab Orkestra Simfoni berhak untuk menarik balik peminjaman instrumen tersebut dan penyerahan balik instrumen untuk tujuan penyemakan stok.',
    'Peminjam dikenakan bayaran sewa yang dipaparkan pada slip ini.',
  ],
};

/** The promise as a list, with a switch between the two languages. lines defaults to the version signed now. */
export function promiseBlock(lang, { lines = PROMISE, id = 'promise-h', title = ['My promise to STSO', 'Janji saya kepada STSO'], data = '' } = {}) {
  const tab = (l, name) => `<button type="button" data-action="lang" data-lang="${l}"${data} lang="${l}" aria-pressed="${lang === l}">${name}</button>`;
  return `<section class="promise" aria-labelledby="${id}">
    <div class="promise-head">
      <h3 id="${id}" lang="${lang}">${title[lang === 'ms' ? 1 : 0]}</h3>
      <div class="seg" role="group" aria-label="Language of the promise">${tab('en', 'English')}${tab('ms', 'Bahasa Malaysia')}</div>
    </div>
    <ol lang="${lang}">${lines[lang].map((line) => `<li>${esc(line)}</li>`).join('')}</ol>
  </section>`;
}

/** How long the drawing of a signature is kept after everything on the loan is back (stso_sign.c_keep_days). */
export const KEEP_DAYS = 90;
