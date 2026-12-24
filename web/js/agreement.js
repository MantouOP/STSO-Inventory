/* The instrument loan agreement that students sign on the website, and that is
   printed on the back of the slip (slip.js). It says what the school's paper form
   ("Borang Peminjaman Instrumen") says, in full clauses, in both languages.

   The first line is the introduction. Every other line is one clause,
   "Heading: text", and clause 5 is clause 5 in both languages.

   A signed loan remembers which version it was signed under. So to change even one
   word, give it a new version here and put that version in sql/15_loan_signature.sql.
   tests/sign.test.mjs checks that both places say the same. */

import { esc } from './ui.js';
import { clausesOf } from './slip.js';

export const TERMS = {
  version: '2027-4',
  en: [
    'This agreement is between the Symphony Orchestra Club of SMJK Sam Tet, Ipoh (STSO) and the student named on this slip (the borrower). It covers every instrument on this slip, with its case, bow and other parts. It starts when a teacher approves the request and signs for STSO.',
    'Ownership: The instruments belong to STSO at all times. The borrower may not sell, pawn, lend or give them to anyone else.',
    'Use: The borrower has special permission to take the instruments home to practise. They may be used only for that and for STSO rehearsals, lessons and performances.',
    'Care: The borrower must look after the instruments as carefully as their own, keep them in their cases when nobody is playing them, and never leave them unattended in a public place or in a vehicle.',
    'Reporting and repairs: The borrower must tell an STSO teacher at once about any damage, loss or theft. A theft must also be reported to the police. Only STSO may arrange repairs or changes to an instrument.',
    'Loss and damage: The borrower is fully responsible for the instruments from the day they are collected until STSO has received them back, whatever the cause of the loss or damage. The borrower MUST pay the cost of repair or, if an instrument is lost, stolen or cannot be repaired, compensation based on the price on this slip. The amount is never more than that price for each instrument. Normal wear from playing is not damage.',
    'Rental fee: The borrower must pay the rental fee on this slip once, after the request is approved. It is not a deposit and does not cover loss or damage.',
    'Return: The borrower must return every instrument on or before the return date on this slip without being asked, in good condition and with no parts missing. The loan ends only when a teacher has checked the instrument and recorded its return.',
    'Early return: STSO may take back the loan at any time, for example for a stock check, a performance or a repair. The borrower must then return the instruments by the date STSO gives.',
    'Late return and breach: If the borrower returns an instrument late or breaks this agreement, STSO may end the loan at once and refuse new requests. The borrower stays responsible for the instruments until they are returned.',
    'Personal data: STSO uses the names, signatures and payment receipt on this slip and the borrower\'s class only to manage this loan and to keep a record of it. The signed slip is kept permanently as a record of STSO, also after the loan is over. Anyone named on this slip may ask a teacher to see or correct their data. The parent or guardian agrees to this for a borrower under 18.',
    'Electronic signature: Whoever signs on the STSO website or in the STSO teachers\' app agrees to sign electronically. A signature drawn or typed there counts the same as one on paper.',
    'Parent or guardian: If the borrower is under 18, a parent or guardian must also sign before the instruments are collected. By signing, they accept this agreement and promise, as a debt of their own, to pay STSO for any loss, damage or fee under it.',
    'Law and language: The laws of Malaysia apply to this agreement. If the two languages differ, the Bahasa Malaysia text is followed.',
  ],
  ms: [
    'Perjanjian ini dibuat antara Kelab Orkestra Simfoni SMJK Sam Tet, Ipoh (STSO) dengan pelajar yang namanya tertera pada slip ini (peminjam). Perjanjian ini meliputi setiap instrumen pada slip ini berserta bekas, penggesek dan bahagian-bahagiannya yang lain. Perjanjian ini bermula apabila guru meluluskan permohonan dan menandatanganinya bagi pihak STSO.',
    'Pemilikan: Instrumen kekal sebagai hak milik STSO pada setiap masa. Peminjam tidak boleh menjual, menggadai, meminjamkan atau memberikannya kepada orang lain.',
    'Kegunaan: Peminjam diberi kebenaran khas untuk membawa pulang instrumen dengan tujuan menjalani latihan. Instrumen hanya boleh digunakan untuk latihan itu serta raptai, kelas dan persembahan STSO.',
    'Penjagaan: Peminjam mesti menjaga instrumen seperti barang miliknya sendiri, menyimpannya di dalam bekas apabila tidak dimainkan, dan tidak meninggalkannya tanpa pengawasan di tempat awam atau di dalam kenderaan.',
    'Laporan dan pembaikan: Peminjam mesti memberitahu guru STSO dengan segera tentang sebarang kerosakan, kehilangan atau kecurian. Kecurian mesti juga dilaporkan kepada polis. Hanya STSO boleh menguruskan pembaikan atau pengubahsuaian instrumen.',
    'Kehilangan dan kerosakan: Peminjam bertanggungjawab sepenuhnya terhadap instrumen dari hari instrumen diambil sehingga STSO menerimanya semula, walau apa pun punca kehilangan atau kerosakan. Peminjam MESTI membayar kos pembaikan atau, jika instrumen hilang, dicuri atau tidak dapat dibaiki, ganti rugi berdasarkan harga yang dipaparkan pada slip ini. Jumlahnya tidak akan melebihi harga tersebut bagi setiap instrumen. Haus dan lusuh biasa akibat permainan tidak dikira sebagai kerosakan.',
    'Bayaran sewa: Peminjam mesti membayar sewa yang dipaparkan pada slip ini sekali sahaja, selepas permohonan diluluskan. Bayaran ini bukan deposit dan tidak meliputi kehilangan atau kerosakan.',
    'Pemulangan: Peminjam mesti memulangkan setiap instrumen pada atau sebelum tarikh pemulangan pada slip ini tanpa perlu diminta, dalam keadaan yang baik dan tanpa kehilangan mana-mana bahagian. Pinjaman tamat hanya selepas guru memeriksa instrumen dan merekodkan pemulangannya.',
    'Penarikan balik: STSO berhak menarik balik peminjaman pada bila-bila masa, contohnya untuk penyemakan stok, persembahan atau pembaikan. Peminjam mesti memulangkan instrumen pada tarikh yang ditetapkan oleh STSO.',
    'Kelewatan dan pelanggaran: Jika peminjam lewat memulangkan instrumen atau melanggar perjanjian ini, STSO boleh menamatkan pinjaman serta-merta dan menolak permohonan baharu. Peminjam kekal bertanggungjawab terhadap instrumen sehingga instrumen dipulangkan.',
    'Data peribadi: STSO menggunakan nama, tandatangan dan resit bayaran pada slip ini serta kelas peminjam hanya untuk menguruskan pinjaman ini dan menyimpan rekodnya. Slip yang telah ditandatangani disimpan secara kekal sebagai rekod STSO, termasuk selepas pinjaman tamat. Sesiapa yang namanya tertera pada slip ini boleh meminta guru menunjukkan atau membetulkan datanya. Bagi peminjam di bawah 18 tahun, ibu bapa atau penjaga bersetuju bagi pihaknya.',
    'Tandatangan elektronik: Sesiapa yang menandatangani di laman web STSO atau dalam aplikasi guru STSO bersetuju menandatangani secara elektronik. Tandatangan yang dilukis atau ditaip di situ sama kesannya dengan tandatangan di atas kertas.',
    'Ibu bapa atau penjaga: Jika peminjam berumur di bawah 18 tahun, ibu bapa atau penjaga mesti turut menandatangani sebelum instrumen diambil. Dengan menandatanganinya, mereka menerima perjanjian ini dan berjanji, sebagai hutang mereka sendiri, untuk membayar STSO bagi sebarang kehilangan, kerosakan atau bayaran di bawahnya.',
    'Undang-undang dan bahasa: Perjanjian ini tertakluk kepada undang-undang Malaysia. Jika terdapat perbezaan antara kedua-dua bahasa, teks Bahasa Malaysia diguna pakai.',
  ],
};

export const TITLE = { en: 'Instrument loan agreement', ms: 'Perjanjian peminjaman instrumen' };

/** The agreement on the screen, with a switch between the two languages. A request that
    was signed earlier keeps the words it was signed with (terms of me/signature). */
export function agreementBlock(lang, terms = TERMS) {
  const tab = (l, name) => `<button type="button" data-action="lang" data-lang="${l}" lang="${l}" aria-pressed="${lang === l}">${name}</button>`;
  const [intro, clauses] = clausesOf(terms[lang]);
  return `<section class="agreement" aria-labelledby="agreement-h">
    <div class="agreement-head">
      <h3 id="agreement-h" lang="${lang}">${TITLE[lang]}</h3>
      <div class="seg" role="group" aria-label="Language of the agreement">${tab('en', 'English')}${tab('ms', 'Bahasa Malaysia')}</div>
    </div>
    <div lang="${lang}">
      <p>${esc(intro)}</p>
      <ol>${clauses.map(([name, text]) => `<li><b>${esc(name)}.</b> ${esc(text)}</li>`).join('')}</ol>
    </div>
  </section>`;
}
