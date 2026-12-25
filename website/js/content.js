/* Everything on the official website that changes, in one place.
   Change the words between the quotes, save, and publish.

   Words that visitors read come in three languages: en (English), zh (中文) and
   ms (Bahasa Melayu). If one is missing, the page shows the English.

   `null` means "not known yet": the page then leaves it out or says so
   honestly. Open any page with ?draft at the end of the address to see a list
   of what is still missing or needs checking.

   Before adding a name or a photo that shows a student's face, get the school's
   and the parents' permission (PDPA). */

export const CONTENT = {
  /* The year the orchestra was founded, as Sin Chew Daily wrote on 25 May 2023. Search engines
     read it from here. If it changes, npm test shows which words on the pages have to follow. */
  founded: 2006,

  /* The next concert. Example:
     { title: 'Our Concert', date: '2027-07-17', doors: '19:00', start: '19:30', end: '21:30',
       venue: 'Brother John Moh Hall, SMJK Sam Tet, Ipoh', tickets: 'Free entry', link: 'https://…' }
     Times are Malaysia time. Without doors, the page says they open half an hour before the start.
     If the venue mentions neither Sam Tet nor John Moh, the map and the car parks around the school are left out.
     After the date has passed, the page says the next one isn't set. */
  nextConcert: null,

  /* News, newest first. On the home page, the two newest with an award or a photo are
     big. Under them come three without a photo and two with one.
     photo is optional: { src, alt, width, height }, saved in website/assets/photos/.
     award is optional: a year in awards.js. Its latest results are drawn as a chord people can play. */
  news: [
    {
      date: '2026-06-29',
      title: { en: 'Thank you, seniors', zh: '谢谢你们，学长学姐', ms: 'Terima kasih, para senior' },
      text: {
        en: 'The orchestra ended its season with thanks to its oldest players, and a promise to everyone else: “See you next year.”',
        zh: '乐团在本季结束时向最年长的团员致谢，并与大家相约：“明年见。”',
        ms: 'Orkestra menutup musimnya dengan ucapan terima kasih kepada ahli paling senior, dan janji kepada semua: “Jumpa lagi tahun depan.”',
      },
      link: 'https://www.instagram.com/samtet_symphony/reel/DaKLOaCzjnO/',
    },
    {
      date: '2026-06-07',
      title: { en: 'Gold with Honour at the national festival', zh: '全国音乐节荣获特优金奖', ms: 'Emas Kepujian di festival kebangsaan' },
      text: {
        en: 'At the Festival Kesenian Muzik Sekolah-Sekolah Malaysia 2026, the senior strings won Gold with Honour and third place. The wind orchestra won gold and the junior strings silver.',
        zh: '在 2026 年马来西亚学校音乐艺术节（Festival Kesenian Muzik）中，高级弦乐团荣获特优金奖兼第三名，管乐团获金奖，初级弦乐团获银奖。',
        ms: 'Di Festival Kesenian Muzik Sekolah-Sekolah Malaysia 2026, orkestra tali senior memenangi Emas Kepujian dan tempat ketiga. Orkestra tiup memenangi emas dan orkestra tali junior memenangi perak.',
      },
      link: 'https://www.instagram.com/samtet_symphony/p/DZSJ5akk9Nr/',
      award: 2026,
    },
    {
      date: '2026-04-11',
      title: { en: 'Céleste, music inspired by the stars', zh: '《星溯乐章》：以星空为灵感的音乐会', ms: 'Céleste, muzik berilhamkan bintang' },
      text: {
        en: 'An afternoon at Brother John Moh Hall with Sam Tet Voices, the school’s choir.',
        zh: '与三德合唱团 Sam Tet Voices 在 Bro. John Moh 礼堂共度的一个音乐下午。',
        ms: 'Satu petang di Dewan Brother John Moh bersama Sam Tet Voices, koir sekolah.',
      },
      link: 'https://www.instagram.com/samtetvoices/p/DUdCvgsEjEI/',
      photo: { src: 'assets/photos/celeste-tickets.webp', width: 1080, height: 750, alt: { en: 'A hand holding three Céleste tickets in front of the school', zh: '在学校前手持三张《Céleste》门票', ms: 'Tangan memegang tiga tiket Céleste di hadapan sekolah' } },
    },
    {
      date: '2026-03-27',
      title: { en: 'An exchange with Kuen Cheng High School', zh: '与坤成中学交流', ms: 'Pertukaran dengan Kuen Cheng High School' },
      text: {
        en: 'We met the school’s Philharmonic Orchestra from Kuala Lumpur for an exchange session, and hope to meet again.',
        zh: '我们与吉隆坡坤成中学的管弦乐团举行了一场交流会，期待再次相聚。',
        ms: 'Kami bertemu Philharmonic Orchestra sekolah itu dari Kuala Lumpur untuk sesi pertukaran, dan berharap dapat bertemu lagi.',
      },
      link: 'https://www.instagram.com/samtet_symphony/reel/DWX61dCk2m4/',
    },
    {
      date: '2025-07-21',
      title: { en: 'Gold with Honour and third place in Penang', zh: '槟城比赛荣获特优金奖兼第三名', ms: 'Emas Kepujian dan tempat ketiga di Pulau Pinang' },
      text: {
        en: 'At the Festival Kesenian Muzik in June 2025, string orchestra A won Gold with Honour playing Serenade for Strings. Team B won gold with Music from Brave, and the wind orchestra won silver with Blue Sky Horizon.',
        zh: '在 2025 年 6 月的 Festival Kesenian Muzik 中，弦乐团 A 队以《Serenade for Strings》荣获特优金奖，B 队以《Music from Brave》获金奖，管乐团以《Blue Sky Horizon》获银奖。',
        ms: 'Di Festival Kesenian Muzik pada Jun 2025, orkestra tali A memenangi Emas Kepujian dengan Serenade for Strings. Pasukan B memenangi emas dengan Music from Brave, dan orkestra tiup memenangi perak dengan Blue Sky Horizon.',
      },
      link: 'https://www.instagram.com/samtet_symphony/p/DMXsO0cziDJ/',
      photo: { src: 'assets/photos/certificate.webp', width: 960, height: 960, alt: { en: 'A hand holding two certificates under the lamps of a concert stage. The top one says Emas Dengan Kepujian, Gold with Honour', zh: '在音乐厅舞台灯光下手持两张奖状，上面一张写着 Emas Dengan Kepujian（特优金奖）', ms: 'Tangan memegang dua sijil di bawah lampu pentas konsert. Sijil di atas tertulis Emas Dengan Kepujian' } },
    },
    {
      date: '2025-01-12',
      title: { en: 'Chinese New Year at the Octagon', zh: '八角楼的新春音乐', ms: 'Tahun Baharu Cina di Octagon' },
      text: {
        en: 'The orchestra played festive music at the Chinese New Year bazaar, a few streets from the school.',
        zh: '乐团在八角楼新春步行街演奏贺岁音乐，离学校只有几条街。',
        ms: 'Orkestra memainkan muzik perayaan di bazar Tahun Baharu Cina, beberapa jalan dari sekolah.',
      },
      link: 'https://www.instagram.com/samtet_symphony/p/DEsUH6qzMWI/',
      photo: { src: 'assets/photos/octagon.webp', width: 1200, height: 675, alt: { en: 'The strings and their conductor on an outdoor stage hung with red lanterns. The screen behind them says Symphony Orchestra by SMJK Sam Tet', zh: '弦乐手与指挥在挂满红灯笼的户外舞台上演出，背后的屏幕写着三德中学交响乐团', ms: 'Pemain alat tali dan konduktor di pentas luar yang dihiasi tanglung merah. Skrin di belakang mereka tertulis Symphony Orchestra by SMJK Sam Tet' } },
    },
  ],

  /* Where the orchestra tells people to park, nearest first. These come from its guides
     for the 2025 and 2026 concerts, like the other advice in "Before you come". Those guides
     say SMJK Yuk Choy by mistake: the car park is the one beside SJK(C) Yuk Choy (confirmed
     in December 2026).
     find is what Google Maps looks for when someone asks for directions. The last three
     place the pin on the map: at is metres east and south of the school (js/streets.js),
     high is how tall the building is, and zone is what lights up. */
  parking: [
    { name: 'Ipoh Soho', hint: { en: 'next door to the school', zh: '就在学校隔壁', ms: 'di sebelah sekolah' }, find: 'Boulevard Business Park (SOHO), Ipoh', at: [48, 196], high: 14, zone: 1 },
    { name: 'Ipoh Parade', hint: { en: 'over the footbridge', zh: '走过行人天桥', ms: 'melalui jejantas' }, find: 'Ipoh Parade, Ipoh', at: [112, -215], high: 17, zone: 2 },
    { name: { en: 'Yuk Choy car park', zh: '育才华小旁的停车场', ms: 'Parkir Yuk Choy' }, hint: { en: 'beside SJK(C) Yuk Choy, down Jalan Gereja', zh: '沿 Jalan Gereja 往前走', ms: 'di sebelah SJK(C) Yuk Choy, Jalan Gereja' }, find: '4.59265,101.08703', at: [-222, 175], high: 0, zone: 3 },
    { name: 'Palo 101', hint: { en: 'also down Jalan Gereja', zh: '同样在 Jalan Gereja 上', ms: 'juga di Jalan Gereja' }, find: 'Palo 101, Ipoh', at: [-300, 100], high: 14, zone: 4 },
  ],

  /* How a student joins, one short sentence each. Example: ['Come to …', 'Bring …'] */
  howToJoin: null,

  /* When and where practice is. Example: 'Fridays, 2.30 pm, music room' */
  practice: null,

  /* Contact. Use an address or account that belongs to the orchestra, not to a person.
     The 2024 draft shows two different email addresses, so none is used until someone checks. */
  email: null,
  instagram: 'https://www.instagram.com/samtet_symphony/',
  facebook: 'https://www.facebook.com/SamTetSymphonyOrchestra/',
  youtube: 'https://www.youtube.com/@SamTetSymphonyOrchestra',
  /* The school's office, as on the school's own website. The case labels carry the same number (web/js/rules.js). */
  phone: '05-254 5457',

  /* People and businesses that support the orchestra, with their permission. As long as
     the list is empty, the page about support leaves it out. link is optional. Example:
     { name: 'A shop in Ipoh', link: 'https://…' } */
  sponsors: [],

  /* Photos the committee has approved, saved in website/assets/photos/. They appear on the story page.
     { src: 'assets/photos/hall.webp', alt: 'What the photo shows', width: 1600, height: 1067, caption: 'Where and when' } */
  photos: [],

  /* One seat on the stage for each instrument in the store.
     Counted from the orchestra's records (sql/11_prod_seed_data.sql). */
  instruments: {
    Violin: 39, Viola: 17, Cello: 18, 'Double Bass': 6,
    Piccolo: 1, Flute: 11, Oboe: 5, Clarinet: 10, 'Bass Clarinet': 1, Bassoon: 4, 'Alto Saxophone': 4, 'Tenor Saxophone': 2, 'Baritone Saxophone': 1,
    'Double French Horn': 7, Trumpet: 10, Trombone: 6, 'Bass Trombone': 1, Euphonium: 4, Tuba: 4,
    Percussion: 42,
  },

  /* The orchestra's own recordings on its YouTube channel. id is the part of the
     address after "watch?v=". The last part says who plays: one of the 'by.…' words
     in words.js, then a year or a group. A video loads only when a visitor presses play. */
  recordings: [
    { group: 'full', items: [
      ['oc2dHji9VKA', 'Rêverie', 'full 2024'],
      ['epF9Vg3bqpE', 'Bella Vista', 'full 2023'],
      ['x_sYXe6WDtg', 'Mémoire, part 1', 'full 2019'],
      ['HysBgFh0WJY', 'Mémoire, part 2', 'full 2019'],
    ] },
    { group: 'strings', items: [
      ['y8fHJXcXF5M', 'Egmont Overture', 'group A'],
      ['ixx4q5NRk3U', 'Star Wars: The Last Jedi', 'group B'],
      ['Eprjqx8vUGo', 'Iditarod', 'group B'],
      ['nVUF477eJ4w', 'Music from Brave', 'group C'],
      ['9oqx0vh75v8', 'Love Potion No. 9', 'group D'],
    ] },
    { group: 'winds', items: [
      ['s2mUe70y2N0', 'Sunrise March', ''],
      ['C6V4olwWr7A', 'Princess Mononoke', ''],
      ['A4zerm2oT_0', 'Tales of the Sea', ''],
    ] },
    { group: 'small', items: [
      ['1k_GIZQMmoA', 'Chopin, Étude Op. 25 No. 1', 'percussion'],
      ['DX8re_MlYg8', '到此一遊 / Everything I Need', 'percussion'],
      ['-WSlmh3Nu6I', 'Choco Fest!', 'flutes'],
      ['ynZOu-p85LI', 'Jingle Bell Rock', 'trio'],
    ] },
    { group: 'school', items: [
      ['zA4RSVNu5xw', 'You Raise Me Up', 'voices'],
      ['DBoP75nYx9o', 'Always With Me', 'joyous'],
      ['N63iir9KvzE', '天天好天', 'newyear 2023'],
    ] },
  ],
};

/** What the ?draft list asks for: things that are missing... */
export const WANTED = [
  ['nextConcert', 'The next concert: name, date, time, place'],
  ['howToJoin', 'How a student joins'],
  ['practice', 'When and where practice is'],
  ['email', 'The right email address. The 2024 draft shows samtetsymphonyorchestra@gmail.com but links to samtetsymphonyorchestra.mail@gmail.com'],
  ['photos', 'More photos the committee and parents have approved'],
];
/** ...and things that are shown but that someone from the orchestra should check. */
export const TO_CHECK = [
  'The start: founded in 2006, as in Sin Chew Daily (25 May 2023) and on the draft’s home page. The sixth-form band before it dates from July 2003 in the school’s 2004 magazine, but from 2004 in the draft.',
  'The first players: the draft says there were only strings. The school’s 2004 and 2005 magazines also list leaders for trumpets, woodwind, percussion and bass, so the page doesn’t say what the sixth-form band played.',
  'The goal of a full symphony orchestra by 2020. It comes from a committee meeting in March 2011, in slides the orchestra put on SlideShare.',
  'The award totals: the draft says 61 gold, 50 silver and 44 bronze in one place, and 62, 48 and 44 in another. The results it lists add up to fewer, so the site counts only the listed ones.',
  'The 2024 and 2025 competition results, and Speranza. They come from the orchestra’s own Instagram posts.',
  'Before you come: the doors, dress, parking and RM50 come from the orchestra’s guides for its 2025 and 2026 concerts. It would help to know which gate the audience uses.',
  'The names of the four teachers and coaches in Our Story.',
  'Showing how many instruments the orchestra owns.',
  'Support us: the four ways to help (an advertisement, money, an instrument, something else), that the school gives an official receipt, and which teacher answers these messages.',
  'The privacy notice, the copyright line at the end of every page, and the Credits page.',
  'The Chinese and Malay text, by someone who speaks each well.',
  'The nine pictures in website/assets/photos/. They come from the draft and the orchestra’s Instagram, and the players’ faces are blurred. The school still has to agree to them.',
];
