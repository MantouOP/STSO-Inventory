/* The privacy notice of the loan website and the teachers' app: #/privacy.
   Everybody can read it, signed in or not, in three languages.

   Every sentence here has to stay true. When a table, a page or a route changes what is
   kept about a person, who sees it or for how long, change all three languages and the
   date in the last line. */

import { esc, ICON } from '../ui.js';
import { OFFICE } from '../rules.js';
import { session } from '../api.js';
import { redraw } from '../redraw.js';

const call = `<a class="nowrap" href="tel:+60${OFFICE.replace(/\D/g, '').slice(1)}">${OFFICE}</a>`;

const TEXT = {
  en: {
    tab: 'English', of: 'en',
    h: 'What we keep about you',
    lead: 'This notice is for members who borrow an instrument, and for their parents. It covers this website and the teachers’ app.',
    parts: [
      ['What we keep', [
        'Your name, class, section and committee post, your MOE email, your IC number and your phone number. If the orchestra was given them, also your address and attire size. A teacher enters these.',
        'For each loan: the instrument and its condition, the dates, the fee, and the notes that you or a teacher wrote.',
        'Your signature on the slip, the name and signature of the parent or guardian who signed with you, and the name and signature of the teacher.',
        'The picture of your DuitNow receipt, if you send one.',
        'If the orchestra sends you emails: which one, about which loan, and whether it went out. That list has neither your address nor the words of the email.',
        'When you last signed in, how many wrong passwords were typed for your login since then, and on how many devices you’re signed in. Your password is stored scrambled, so nobody can read it, not even a teacher.',
        'A log of what is done in the teachers’ app: who changed a loan or a record, and when. It also has the teachers’ own sign-ins, and each request that a student withdrew.',
        'For teachers, also what their second sign-in step needs: the key of the code app on their phone or their printed codes, and the computers they asked us to remember.']],
      ['Why we keep it', [
        'To lend you an instrument, to collect the fee, to reach you or your family about the loan, and to know where every instrument is. We use it for nothing else, and we never sell it. Emails are only about your loans and your password.',
        'You don’t have to give it to us. But without your name, class, IC number and phone number, the orchestra can’t lend you an instrument.']],
      ['Who can see it', [
        '<b>You</b> see your own requests, slips and receipts.',
        '<b>The orchestra’s teachers</b> see all of it, except passwords and sign-in codes.',
        '<b>The committee</b> sees who has which instrument, their class, the dates and the notes about the loan. It doesn’t see IC numbers, phone numbers, addresses, signatures or receipts.',
        '<b>Other members</b> see only whether an instrument is free, when it’s due back and how many students have asked for it, without a name.']],
      ['Where it is', [
        'The records are in an Oracle database on the internet (oracleapex.com). The pages of this website come from Vercel, which sees your IP address and the kind of browser you use. Both companies may keep their computers outside Malaysia. Emails leave from Oracle’s computers and go to your MOE mailbox. We don’t see whether you open them.']],
      ['How long we keep it', [
        'Loans, signed slips and accepted receipts are kept permanently, as the orchestra’s record. If a teacher turns a receipt down, its picture is deleted. If you withdraw a request, it is deleted with its signatures.',
        'The log of the teachers’ app is deleted after two years, the list of emails after one year, and notes about errors after 90 days.',
        'Your other details stay until we are asked to remove them. You can ask for that when you leave the orchestra.']],
      ['On your phone or computer', [
        'Your browser remembers that you’re signed in: for 30 days if you tick “Keep me signed in on this phone”. Otherwise it signs you out when you close the tab, when nobody has used the page for 30 minutes, and after 12 hours at most. Signing out ends it at once, and you can also sign out on every device.',
        'It also remembers the colour, text size and effects you chose, and keeps a copy of the pages, so that the website opens with a weak signal. This website has no cookies, no advertising, and it doesn’t count its visitors. The teachers’ app uses a cookie to keep a teacher signed in, and remembers a computer for 30 days if the teacher ticks that.']],
      ['What you can ask for', [
        'You can ask to see what we keep about you, to correct a mistake, to delete what we no longer need, or to stop using your details.',
        `Talk to one of the orchestra’s teachers at SMJK Sam Tet, or call the school office on ${call}. If you’re under 18, a parent or guardian can ask for you.`,
        'This notice was last changed on 25 December 2026.']],
    ],
  },
  ms: {
    tab: 'Bahasa Malaysia', of: 'ms',
    h: 'Apa yang kami simpan tentang anda',
    lead: 'Notis ini untuk ahli yang meminjam instrumen, dan untuk ibu bapa mereka. Ia meliputi laman ini dan aplikasi guru.',
    parts: [
      ['Apa yang kami simpan', [
        'Nama, kelas, seksyen dan jawatan jawatankuasa anda, e-mel KPM, nombor kad pengenalan dan nombor telefon anda. Jika pernah diberikan kepada orkestra, juga alamat dan saiz pakaian anda. Guru memasukkan butiran ini.',
        'Bagi setiap pinjaman: instrumen dan keadaannya, tarikh, bayaran, serta catatan yang ditulis oleh anda atau guru.',
        'Tandatangan anda pada slip, nama dan tandatangan ibu bapa atau penjaga yang menandatangani bersama anda, serta nama dan tandatangan guru.',
        'Gambar resit DuitNow anda, jika anda menghantarnya.',
        'Jika orkestra menghantar e-mel kepada anda: e-mel yang mana, tentang pinjaman yang mana, dan sama ada ia telah dihantar. Senarai itu tidak mengandungi alamat anda atau isi e-mel.',
        'Kali terakhir anda log masuk, berapa kali kata laluan yang salah ditaip untuk akaun anda sejak itu, dan pada berapa peranti anda sedang log masuk. Kata laluan anda disimpan dalam bentuk yang tidak boleh dibaca oleh sesiapa, termasuk guru.',
        'Log tentang apa yang dilakukan dalam aplikasi guru: siapa yang mengubah sesuatu pinjaman atau rekod, dan bila. Log masuk guru sendiri dan setiap permohonan yang ditarik balik oleh pelajar juga dicatat di situ.',
        'Bagi guru, juga apa yang diperlukan untuk langkah kedua log masuk: kunci aplikasi kod pada telefon mereka atau kod bercetak mereka, dan komputer yang mereka minta kami ingati.']],
      ['Mengapa kami menyimpannya', [
        'Untuk meminjamkan instrumen kepada anda, mengutip bayaran, menghubungi anda atau keluarga anda tentang pinjaman itu, dan mengetahui di mana setiap instrumen berada. Kami tidak menggunakannya untuk perkara lain, dan tidak akan menjualnya. E-mel hanya tentang pinjaman dan kata laluan anda.',
        'Anda tidak diwajibkan memberikannya. Tetapi tanpa nama, kelas, nombor kad pengenalan dan nombor telefon anda, orkestra tidak dapat meminjamkan instrumen kepada anda.']],
      ['Siapa yang boleh melihatnya', [
        '<b>Anda</b> melihat permohonan, slip dan resit anda sendiri.',
        '<b>Guru orkestra</b> melihat semuanya, kecuali kata laluan dan kod log masuk.',
        '<b>Jawatankuasa</b> melihat siapa yang memegang instrumen yang mana, kelas mereka, tarikh dan catatan tentang pinjaman. Mereka tidak melihat nombor kad pengenalan, nombor telefon, alamat, tandatangan atau resit.',
        '<b>Ahli lain</b> hanya melihat sama ada sesuatu instrumen boleh dipinjam, bila ia perlu dipulangkan dan berapa orang pelajar telah memohonnya, tanpa nama.']],
      ['Di mana ia disimpan', [
        'Rekod berada dalam pangkalan data Oracle di internet (oracleapex.com). Halaman laman ini datang daripada Vercel, yang melihat alamat IP anda dan jenis pelayar yang anda gunakan. Komputer kedua-dua syarikat itu mungkin berada di luar Malaysia. E-mel dihantar dari komputer Oracle ke peti mel KPM anda. Kami tidak dapat melihat sama ada anda membukanya.']],
      ['Berapa lama kami menyimpannya', [
        'Pinjaman, slip yang ditandatangani dan resit yang diterima disimpan secara kekal sebagai rekod orkestra. Jika guru menolak sesuatu resit, gambarnya dipadam. Jika anda menarik balik sesuatu permohonan, permohonan itu dipadam bersama tandatangannya.',
        'Log aplikasi guru dipadam selepas dua tahun, senarai e-mel selepas satu tahun, dan catatan tentang ralat selepas 90 hari.',
        'Butiran anda yang lain kekal sehingga kami diminta membuangnya. Anda boleh memintanya apabila anda meninggalkan orkestra.']],
      ['Pada telefon atau komputer anda', [
        'Pelayar anda mengingati bahawa anda telah log masuk: selama 30 hari jika anda menanda “Keep me signed in on this phone”. Jika tidak, anda dilog keluar apabila anda menutup tab, apabila tiada sesiapa menggunakan halaman itu selama 30 minit, dan selepas 12 jam paling lama. Log keluar menamatkannya serta-merta, dan anda juga boleh log keluar pada semua peranti.',
        'Ia juga mengingati warna, saiz teks dan kesan yang anda pilih, dan menyimpan salinan halaman supaya laman ini boleh dibuka walaupun isyarat lemah. Laman ini tiada kuki, tiada iklan, dan tidak mengira pelawatnya. Aplikasi guru menggunakan kuki supaya guru kekal log masuk, dan mengingati sesebuah komputer selama 30 hari jika guru menandanya.']],
      ['Apa yang boleh anda minta', [
        'Anda boleh meminta untuk melihat apa yang kami simpan tentang anda, membetulkan kesilapan, memadam apa yang tidak lagi kami perlukan, atau berhenti menggunakan butiran anda.',
        `Berbincanglah dengan guru orkestra di SMJK Sam Tet, atau hubungi pejabat sekolah di ${call}. Jika anda di bawah 18 tahun, ibu bapa atau penjaga boleh meminta bagi pihak anda.`,
        'Notis ini kali terakhir diubah pada 25 Disember 2026.']],
    ],
  },
  zh: {
    tab: '中文', of: 'zh-Hans',
    h: '我们保存了哪些关于你的资料',
    lead: '本声明写给借用乐器的团员和他们的家长，适用于本网站和老师使用的应用程序。',
    parts: [
      ['我们保存什么', [
        '你的姓名、班级、声部、理事职位、教育部电邮、身份证号码和电话号码。如果曾经提供给乐团，也包括地址和演出服尺码。这些资料由老师输入。',
        '每次借用的记录：乐器及其状况、日期、费用，以及你或老师写下的备注。',
        '你在借用单上的签名，与你一起签名的家长或监护人的姓名和签名，以及老师的姓名和签名。',
        '你上传的 DuitNow 收据图片（如有）。',
        '如果乐团给你发电邮：是哪一封、关于哪一次借用，以及是否已发出。这份记录不含你的电邮地址和电邮内容。',
        '你上次登录的时间、此后有人为你的账号输错密码的次数，以及你目前在几台设备上登录。密码以打乱的形式保存，任何人都无法读取，老师也不例外。',
        '老师应用程序的操作日志：谁在什么时候更改了借用记录或资料。老师自己的登录，以及学生撤回的每个申请，也记在其中。',
        '关于老师，还包括第二步登录所需的资料：手机验证码应用程序的密钥或打印的验证码，以及他们要求记住的电脑。']],
      ['为什么保存', [
        '用来把乐器借给你、收取费用、就借用的事联系你或你的家人，以及掌握每件乐器在哪里。我们不作其他用途，也绝不出售。电邮只涉及你的借用和密码。',
        '你可以选择不提供。但没有姓名、班级、身份证号码和电话号码，乐团就无法把乐器借给你。']],
      ['谁能看到', [
        '<b>你</b>能看到自己的申请、借用单和收据。',
        '<b>乐团的老师</b>能看到全部资料，密码和登录验证码除外。',
        '<b>理事</b>能看到谁借了哪件乐器、他们的班级、日期和借用备注，但看不到身份证号码、电话号码、地址、签名或收据。',
        '<b>其他团员</b>只能看到乐器能不能借、什么时候归还，以及有多少名学生申请了它，看不到姓名。']],
      ['存放在哪里', [
        '记录存放在互联网上的 Oracle 数据库（oracleapex.com）。本网站的页面由 Vercel 提供，它能看到你的 IP 地址和浏览器类型。这两家公司的电脑可能不在马来西亚境内。电邮由 Oracle 的电脑发送到你的教育部邮箱。我们看不到你是否打开过。']],
      ['保存多久', [
        '借用记录、已签名的借用单和已接受的收据会永久保存，作为乐团的记录。如果老师退回收据，图片就会被删除。如果你撤回申请，申请会连同签名一起删除。',
        '老师应用程序的日志在两年后删除，电邮记录在一年后删除，错误记录在 90 天后删除。',
        '你的其他资料会一直保留，直到有人要求我们删除。离开乐团时，你可以提出这个要求。']],
      ['在你的手机或电脑上', [
        '浏览器会记住你已登录：如果勾选“Keep me signed in on this phone”，会保留 30 天；否则，关闭标签页、页面 30 分钟无人使用，或最多 12 小时后，你就会被登出。登出后立即失效，你也可以在所有设备上一起登出。',
        '它也会记住你选择的颜色、文字大小和效果，并保存一份页面，让网站在信号弱时也能打开。本网站不使用 Cookie，没有广告，也不统计访客。老师的应用程序使用 Cookie 来保持老师的登录状态；如果老师勾选，还会记住那台电脑 30 天。']],
      ['你可以要求什么', [
        '你可以要求查看我们保存的关于你的资料、更正错误、删除我们不再需要的资料，或停止使用你的资料。',
        `请联系三德国中的乐团老师，或致电学校办公室 ${call}。未满 18 岁的学生，可由家长或监护人代为提出。`,
        '本声明最后更新于 2026 年 12 月 25 日。']],
    ],
  },
};

let lang = 'en';

export default {
  title: () => 'Privacy notice',
  render() {
    const t = TEXT[lang];
    return `<article class="notice-page">
      <a class="back-link" href="#/">${ICON.back}${session.current ? 'Home' : 'Sign in'}</a>
      <div class="seg" role="group" aria-label="Language of this notice">${Object.entries(TEXT).map(([l, w]) => `<button type="button" data-action="lang" data-lang="${l}" lang="${w.of}" aria-pressed="${l === lang}">${w.tab}</button>`).join('')}</div>
      <div lang="${t.of}">
        <h1 class="display">${esc(t.h)}</h1>
        <p class="lead">${esc(t.lead)}</p>
        ${t.parts.map(([h, lines]) => `<section><h2 class="section-title">${esc(h)}</h2><div>${lines.map((l) => `<p>${l}</p>`).join('')}</div></section>`).join('')}
      </div>
    </article>`;
  },
  onAction(action, el) {
    if (action !== 'lang') return;
    lang = el.dataset.lang;
    redraw();
    document.querySelector(`#view [data-lang="${lang}"]`).focus({ preventScroll: true });
  },
};
