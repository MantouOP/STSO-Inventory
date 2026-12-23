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
  /* The next concert. Example:
     { title: 'Our Concert', date: '2027-07-17', start: '19:30', end: '21:30',
       venue: 'Brother John Moh Hall, SMJK Sam Tet, Ipoh', tickets: 'Free entry', link: 'https://…' }
     Times are Malaysia time. After the date has passed, the page says the next one isn't set. */
  nextConcert: null,

  /* News, newest first. The home page shows the first two.
     photo is optional: { src, alt, width, height }, saved in website/assets/photos/.
     award is optional: a year in awards.js. Its latest results are drawn as a chord people can play. */
  news: [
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
  'The start: the 2024 draft says both 2004 (Our Story) and 2006 (home page). The site uses 2004.',
  'The award totals: the draft says 61 gold, 50 silver and 44 bronze in one place, and 62, 48 and 44 in another. The results it lists add up to fewer, so the site counts only the listed ones.',
  'Speranza (the tickets are on Instagram): the date and what was played, so it can be added.',
  'The names of the four teachers and coaches in Our Story.',
  'Showing how many instruments the orchestra owns.',
  'The Chinese and Malay text, by someone who speaks each well.',
  'The six photos in website/assets/photos/. They come from the draft and the orchestra’s Instagram, and the players’ faces are blurred. The school still has to agree to them.',
];
