/* Everything on the official website that changes, in one place.
   Change the words between the quotes, save, and publish.

   `null` means "not known yet": the page then leaves it out or says so
   honestly. Open the site with ?draft at the end of the address to see a list
   of what is still missing.

   Before adding a name or a photo of a student, get the school's and the
   parents' permission (PDPA). */

export const CONTENT = {
  /* The next concert. Example:
     { title: 'Our Concert', date: '2027-07-17', start: '19:30', end: '21:30',
       venue: 'Brother John Moh Hall, SMJK Sam Tet, Ipoh', tickets: 'Free entry', link: 'https://…' }
     Times are Malaysia time. After the date has passed, the page says the next one isn't set. */
  nextConcert: null,

  /* How a student joins, one short sentence each. Example: ['Come to …', 'Bring …'] */
  howToJoin: null,

  /* When and where practice is. Example: 'Fridays, 2.30 pm, music room' */
  practice: null,

  /* Contact. Use an address or account that belongs to the orchestra, not to a person. */
  email: null,
  instagram: null, // full address, starting with https://
  facebook: null,
  youtube: null,

  /* Photos the committee has approved, saved in website/assets/photos/.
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
};

/** What the ?draft list asks for. */
export const WANTED = [
  ['nextConcert', 'The next concert: name, date, time, place'],
  ['howToJoin', 'How a student joins'],
  ['practice', 'When and where practice is'],
  ['email', 'An email address that belongs to the orchestra'],
  ['instagram', 'Instagram, Facebook or YouTube, if the orchestra has them'],
  ['photos', 'Photos the committee and parents have approved'],
];
