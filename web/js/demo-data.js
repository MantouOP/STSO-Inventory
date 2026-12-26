/* Made-up sample data for demo mode (web/js/demo.js). Every name is invented.
   Dates are as of 14 Dec 2026; demo.js moves them so they stay relative to today.

   The first 30 instruments and the loans written out by hand are the ones the
   tests use. The rest fill the store up to the size of the real one (about
   190 instruments, sql/11_prod_seed_data.sql), so the demo looks like the
   real thing: same sections and makes, invented people. */

// [code before the number, section, first, last, makes, price_rm]
const MORE = [
  ['Violin', 'Violin', 9, 39, ['Yamaha V5', 'Suzuki 220', 'Cremona SV-175', 'Hofner AS-060'], 700],
  ['Viola', 'Viola', 5, 17, ['Eastman VA100', 'Cremona SVA-175', 'Yamaha VA5S'], 2500],
  ['Cello', 'Cello', 5, 18, ['Eastman VC100', 'Gewa Pure', 'Yamaha VC5S'], 3500],
  ['DoubleBass', 'Double Bass', 3, 6, ['Yamaha SLB200', 'Gewa Student'], 10000],
  ['Piccolo', 'Piccolo', 1, 1, ['Yamaha YPC-32'], 6000],
  ['Flute', 'Flute', 4, 11, ['Yamaha YFL-222', 'Pearl PF-505'], 3450],
  ['Oboe', 'Oboe', 1, 5, ['Yamaha YOB-241', 'Buffet Prodige'], 8500],
  ['Clarinet', 'Clarinet', 4, 10, ['Buffet B12', 'Yamaha YCL-255'], 3200],
  ['BassClarinet', 'Bass Clarinet', 1, 1, ['Yamaha YCL-221II'], 5000],
  ['Bassoon', 'Bassoon', 1, 4, ['Schreiber D12', 'Fox Renard 222'], 17000],
  ['AltoSax', 'Alto Saxophone', 1, 4, ['Yamaha YAS-280', 'Yamaha YAS-480'], 4000],
  ['TenorSax', 'Tenor Saxophone', 1, 2, ['Yamaha YTS-280', 'Jupiter JTS700'], 4500],
  ['BariSax', 'Baritone Saxophone', 1, 1, ['Yamaha YBS-32'], 6000],
  ['FrenchHorn', 'Double French Horn', 1, 7, ['Yamaha YHR-567', 'Holton H378', 'Conn 6D'], 5000],
  ['Trumpet', 'Trumpet', 4, 10, ['Yamaha YTR-2330', 'Bach TR300'], 2000],
  ['Trombone', 'Trombone', 1, 6, ['Yamaha YSL-354', 'Bach TB301', 'King 606'], 2500],
  ['BassTrombone', 'Bass Trombone', 1, 1, ['Yamaha YBL-421G'], 5550],
  ['Euphonium', 'Euphonium', 1, 4, ['Yamaha YEP-321', 'Besson BE165'], 5700],
  ['Tuba', 'Tuba', 1, 4, ['Yamaha YBB-321', 'Besson BE187'], 20000],
];
// What a percussion instrument is stands in its make, as in the real list: [make, price_rm], from Percussion-4 on
const PERCUSSION = [
  ['Adams Concert Marimba', 75000], ['Adams Concert Bass Drum', 40000], ['Adams Concert Vibraphone', 38000], ['Adams Concert Xylophone', 26000],
  ['Yamaha Concert Glockenspiel', 8500], ['Adams Concert Timpani 32"', 21250], ['Adams Concert Timpani 29"', 21250], ['Adams Concert Timpani 26"', 21250],
  ['Adams Concert Timpani 23"', 21250], ['Adams Tubular Bells', 35000], ['Pearl Drum Set', 10000], ['Dixon Drum Set', 7000], ['Jinbao Drum Set', 3500],
  ['Dixon Floor Tom', 1500], ['Jinbao Floor Tom', 1500], ['LP Concert Conga 1', 3500], ['LP Concert Conga 2', 3500], ['LP Concert Bongos', 1500],
  ['Istanbul Concert Crash', 2500], ['Istanbul Hi-Hat Pair', 2500], ['Istanbul Crash Cymbal', 2500], ['Istanbul Ride Cymbal', 2500], ['Zildjian Suspended Cymbal', 2500],
  ['Meinl Concert Wind Chimes', 1500], ['LP Vibratone', 1500], ['LP Cabasa 1', 350], ['LP Cabasa 2', 350], ['Remo Tambourine 1', 350], ['Remo Tambourine 2', 350],
  ['Concert Castanets 1', 350], ['Concert Castanets 2', 350], ['Concert Castanets 3', 350], ['Concert Castanets 4', 350], ['Orchestral Triangle', 350],
  ['LP Shaker', 350], ['LP Maracas', 350], ['LP Claves', 350], ['Concert Sleigh Bells', 350], ['LP Cowbell', 350],
];
const BROKEN = {
  'Violin-37': 'Bridge cracked, waiting for a new one', 'Flute-11': 'Sticky G key, sent for servicing', 'Oboe-5': 'Upper joint cork loose',
  'FrenchHorn-7': 'Second valve is slow', 'Trombone-6': 'Slide dented near the crook', 'AltoSax-4': 'Neck cork worn',
};

// [code, section, brand, condition, price_rm, remark, fixed state]
export const INSTRUMENTS = [
  ["Cello-1", "Cello", "Yamaha", "Fair", 3500, "Endpin loose, check before the next loan", null],
  ["Cello-2", "Cello", "Yamaha", "Good", 3500, "", null],
  ["Cello-3", "Cello", "Stentor", "Fair", 3200, "", null],
  ["Cello-4", "Cello", "Eastman", "Good", 4800, "", null],
  ["Clarinet-1", "Clarinet", "Buffet", "Good", 3000, "", null],
  ["Clarinet-2", "Clarinet", "Yamaha", "Good", 2600, "", null],
  ["Clarinet-3", "Clarinet", "Yamaha", "Damaged", 2600, "Cracked barrel", "Damaged"],
  ["DoubleBass-1", "Double Bass", "Yamaha", "Good", 8500, "", null],
  ["DoubleBass-2", "Double Bass", "Stentor", "Good", 7800, "", null],
  ["Flute-1", "Flute", "Yamaha", "Good", 2200, "", null],
  ["Flute-2", "Flute", "Yamaha", "Good", 2200, "", null],
  ["Flute-3", "Flute", "Pearl", "Fair", 1800, "Sticky G key", null],
  ["Percussion-1", "Percussion", "Majestic", "Good", 18000, "Timpani 29 inch", null],
  ["Percussion-2", "Percussion", "Pearl", "Good", 1500, "Snare drum 14 inch", null],
  ["Percussion-3", "Percussion", "Yamaha", "Good", 2800, "Glockenspiel", null],
  ["Trumpet-1", "Trumpet", "Yamaha", "Good", 2400, "", null],
  ["Trumpet-2", "Trumpet", "Yamaha", "Good", 2400, "", null],
  ["Trumpet-3", "Trumpet", "Bach", "Good", 3100, "", null],
  ["Viola-1", "Viola", "Yamaha", "Good", 900, "", null],
  ["Viola-2", "Viola", "Yamaha", "Good", 900, "", null],
  ["Viola-3", "Viola", "Stentor", "Fair", 850, "Pegs slip in humid weather", null],
  ["Viola-4", "Viola", "Eastman", "Good", 1500, "Reserved for concerts", null],
  ["Violin-1", "Violin", "Yamaha", "Good", 700, "", null],
  ["Violin-2", "Violin", "Yamaha", "Good", 700, "", null],
  ["Violin-3", "Violin", "Yamaha", "Fair", 700, "Small scratch on the back", null],
  ["Violin-4", "Violin", "Stentor", "Good", 650, "", null],
  ["Violin-5", "Violin", "Stentor", "Written Off", 650, "Bridge and top cracked, repair not worth the cost", "Written off"],
  ["Violin-6", "Violin", "Eastman", "Good", 1200, "", null],
  ["Violin-7", "Violin", "Eastman", "Good", 1200, "", null],
  ["Violin-8", "Violin", "Yamaha", "Written Off", 700, "Neck broken in 2025", "Written off"],
  ...MORE.flatMap(([pre, section, from, to, makes, price]) => Array.from({ length: to - from + 1 }, (_, k) => {
    const code = `${pre}-${from + k}`;
    return [code, section, makes[k % makes.length], BROKEN[code] ? 'Damaged' : k % 6 === 4 ? 'Fair' : 'Good', price, BROKEN[code] || '', BROKEN[code] ? 'Damaged' : null];
  })),
  ...PERCUSSION.map(([make, price], k) => [`Percussion-${k + 4}`, 'Percussion', make, k % 13 === 12 ? 'Fair' : 'Good', price, '', null]),
];

/** The sections that are not lent to students (sql/18_club_loans.sql). */
export const SCHOOL_ONLY = ['Double Bass', 'Percussion', 'Tuba'];

/** What other clubs have now: [instrument, club, since, until]. */
export const CLUBS = [
  ['Percussion-5', 'Brass Band', '2026-12-10', '2026-12-19'],
  ['Percussion-10', 'Brass Band', '2026-12-10', '2026-12-19'],
  ['DoubleBass-2', 'Chinese Orchestra', '2026-12-01', '2026-12-12'],
];

/** More invented members, with their classes. */
export const EXTRA = [
  ['Chin Yi Xuan', '1 Amanah'], ['Aiman Hakim bin Zulkifli', '1 Bestari'], ['Lau Jing Wen', '1 Cemerlang'], ['Kavin a/l Suresh', '2 Amanah'], ['Foo Mei Yee', '2 Bestari'],
  ['Tee Jun Kai', '2 Dedikasi'], ['Nadia binti Hashim', '3 Amanah'], ['Khoo Ee Lin', '3 Bestari'], ['Loh Zhi Hao', '3 Cemerlang'], ['Priya a/p Mohan', '3 Dedikasi'],
  ['Yeoh Sze Ying', '4 Amanah'], ['Danish bin Roslan', '4 Bestari'], ['Gan Hui Min', '4 Cemerlang'], ['Mah Wai Lun', '4 Dedikasi'], ['Chua Li Ting', '5 Amanah'],
  ['Irfan bin Azman', '5 Bestari'], ['Soh Kai Xin', '5 Cemerlang'], ['Liew Jia Wei', '5 Dedikasi'], ['Hana binti Yusof', '1 Dedikasi'], ['Ho Yong Sheng', '2 Cemerlang'],
  ['Teh Xin Rou', '3 Amanah'], ['Arjun a/l Kumar', '4 Bestari'], ['Quek Jia En', '5 Bestari'], ['Low Zi Han', '2 Amanah'],
];

// [loan_id, member, instrument, status, requested, decided, decided_by, borrowed, due, returned, remark, fee paid]
export const LOANS = [
  [18, "Lee Kai Wen", "Trumpet-2", "Pending", "2026-12-11", null, null, null, "2027-04-30", null, null, false],
  [16, "Hafiz bin Osman", "Trumpet-2", "Pending", "2026-12-09", null, null, null, "2027-06-30", null, null, false],
  [14, "Siti Aisyah binti Kamal", "Flute-2", "Rejected", "2026-12-07", "2026-12-09", "Wong Kah Hoe", null, "2027-02-28", null, "Rejected: Flute-2 is booked for the school concert", false],
  [13, "Low Pei Shan", "Viola-1", "Pending", "2026-12-04", null, null, null, "2027-06-30", null, null, false],
  [12, "Lim Jia Hui", "Violin-4", "Pending", "2026-12-03", null, null, null, "2027-05-31", null, null, false],
  [11, "Chan Hao Ran", "Violin-2", "Approved", "2026-12-01", "2026-12-09", "Tan Mei Ling", "2026-12-10", "2027-11-30", null, null, false],
  [10, "Teoh Zhen Yu", "Viola-3", "Approved", "2026-11-16", "2026-11-17", "Nurul Aina binti Hassan", "2026-11-18", "2027-01-31", null, null, true],
  [9, "Ng Shu Qi", "Flute-1", "Approved", "2026-11-02", "2026-11-03", "Wong Kah Hoe", "2026-11-04", "2026-12-31", null, null, true],
  [8, "Goh Xin Yi", "Cello-2", "Approved", "2026-10-05", "2026-10-06", "Tan Mei Ling", "2026-10-07", "2027-03-31", null, null, true],
  [8, "Goh Xin Yi", "Cello-3", "Approved", "2026-10-05", "2026-10-06", "Tan Mei Ling", "2026-10-07", "2027-03-31", "2026-11-20", "Returned early, only needs one cello", true],
  [7, "Muhammad Haziq bin Rahman", "Trumpet-1", "Approved", "2026-09-01", "2026-09-02", "Nurul Aina binti Hassan", "2026-09-03", "2026-10-31", null, null, false],
  [6, "Ong Wei Xiang", "Cello-1", "Closed", "2026-08-03", "2026-08-04", "Wong Kah Hoe", "2026-08-05", "2026-11-30", "2026-12-11", "Returned 11 days late; endpin loose", true],
  [5, "Lim Jia Hui", "Viola-1", "Approved", "2026-07-01", "2026-07-02", "Tan Mei Ling", "2026-07-03", "2027-06-30", null, "For viola section practice", true],
  [5, "Lim Jia Hui", "Violin-7", "Approved", "2026-07-01", "2026-07-02", "Tan Mei Ling", "2026-07-03", "2027-06-30", null, null, true],
  [4, "Lee Kai Wen", "Viola-4", "Rejected", "2026-03-02", "2026-03-04", "Nurul Aina binti Hassan", null, "2026-08-31", null, "Rejected: kept for concerts", false],
  [2, "Tan Zi Xuan", "Violin-1", "Closed", "2026-02-02", "2026-02-03", "Wong Kah Hoe", "2026-02-04", "2026-03-31", "2026-03-30", null, true],
  [3, "Yap Jun Hao", "Cello-4", "Closed", "2026-01-10", "2026-01-12", "Tan Mei Ling", "2026-01-13", "2026-12-31", "2026-10-30", "Returned early before SPM", true],
  [1, "Lim Jia Hui", "Violin-6", "Closed", "2026-01-05", "2026-01-07", "Tan Mei Ling", "2026-01-08", "2026-06-30", "2026-06-26", null, true],
  [17, "Muhammad Haziq bin Rahman", "Clarinet-2", "Closed", "2026-05-04", "2026-05-05", "Wong Kah Hoe", null, "2026-07-31", null, "Not collected by 2026-05-19", false],
  [15, "Muhammad Haziq bin Rahman", "Clarinet-1", "Closed", "2026-02-10", "2026-02-11", "Tan Mei Ling", "2026-02-12", "2026-04-30", "2026-04-28", null, true],
  // Loans that fill the year: [instrument, who (index in EXTRA), asked, due, returned]
  ...[
    ['Violin-9', 0, '2026-01-12', '2026-12-31', null], ['Violin-10', 1, '2026-01-15', '2026-06-30', '2026-06-29'], ['Viola-5', 2, '2026-01-19', '2026-12-31', null],
    ['Cello-5', 3, '2026-01-20', '2027-01-31', null], ['FrenchHorn-1', 4, '2026-01-26', '2026-11-30', '2026-11-27'], ['Euphonium-2', 5, '2026-02-03', '2027-01-31', null],
    ['Violin-11', 6, '2026-02-09', '2026-10-31', null], ['Bassoon-1', 7, '2026-02-16', '2027-02-28', null], ['Violin-12', 8, '2026-03-04', '2026-08-31', '2026-08-28'],
    ['Flute-4', 9, '2026-03-05', '2027-02-28', null], ['Trombone-1', 10, '2026-03-11', '2026-12-31', null], ['Oboe-1', 11, '2026-03-18', '2027-03-31', null],
    ['Violin-13', 12, '2026-04-02', '2026-12-31', null], ['Clarinet-4', 13, '2026-04-14', '2026-10-31', '2026-10-30'], ['Viola-6', 14, '2026-05-06', '2027-04-30', null],
    ['Cello-6', 15, '2026-05-12', '2026-10-31', null], ['Violin-14', 16, '2026-06-08', '2026-12-31', null], ['AltoSax-1', 17, '2026-06-15', '2027-05-31', null],
    ['Violin-15', 18, '2026-07-01', '2027-06-30', null], ['Violin-16', 19, '2026-07-03', '2027-06-30', null], ['Viola-7', 20, '2026-07-06', '2027-01-31', null],
    ['Trumpet-4', 21, '2026-07-08', '2026-12-31', null], ['FrenchHorn-2', 22, '2026-07-13', '2027-06-30', null], ['Cello-7', 23, '2026-07-20', '2027-03-31', null],
    ['Euphonium-1', 0, '2026-08-04', '2026-12-31', null], ['Violin-17', 1, '2026-08-11', '2027-07-31', null], ['Clarinet-5', 4, '2026-08-19', '2027-02-28', null],
    ['Violin-18', 8, '2026-09-07', '2027-02-28', null], ['Flute-5', 12, '2026-09-15', '2026-10-31', null], ['Violin-19', 13, '2026-10-01', '2027-03-31', null],
    ['TenorSax-1', 15, '2026-10-12', '2027-01-31', null], ['Viola-8', 16, '2026-10-19', '2027-04-30', null], ['Violin-20', 21, '2026-11-04', '2027-01-31', null],
    ['Trombone-2', 23, '2026-11-09', '2027-05-31', null], ['Bassoon-2', 9, '2026-11-23', '2027-02-28', null], ['Violin-21', 11, '2026-12-02', '2027-06-30', null],
  ].map(([code, who, asked, due, back], k) => {
    const next = (n) => new Date(Date.parse(`${asked}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
    return [101 + k, EXTRA[who][0], code, back ? 'Closed' : 'Approved', asked, next(1), k % 2 ? 'Wong Kah Hoe' : 'Tan Mei Ling', next(2), due, back, null, k % 5 !== 0];
  }),
];
