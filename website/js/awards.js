/* Competition results since 2011, oldest first, from the orchestra's own list
   (the 2024 draft website) and its Instagram posts of 25 August 2024, 7 June and
   21 July 2025, and 7 June 2026. The orchestra calls the 2024 competition and the
   one in Penang in 2025 "Chun Lei"; the certificate of 2025 says Festival Kesenian Muzik.

   H = Gold with Honour, G = gold, S = silver, B = bronze.
   Add a new competition at the end. The score on the story page draws, counts
   and plays whatever is here.

   Two notes on the 2024 list: one 2018 result was headed "Malaysia International
   Music Arts Festival", but the certificate in the photo beside it says it was the
   national schools' music festival. The first-round results of single players in
   2022 are left out, because the finals are listed. */

const NATIONAL = 'National String Orchestra Competition';
const MIMAF = 'Malaysia International Music Arts Festival';
const CENTURY = '21st Century International Arts Festival';

export const AWARDS = [
  [2011, CENTURY, { stringsA: 'G', stringsB: 'S' }],
  [2011, NATIONAL, { stringsA: 'G', stringsB: 'B', stringsC: 'B' }],
  [2012, CENTURY, { stringsA: 'G', stringsB: 'B', stringsC: 'B' }],
  [2012, NATIONAL, { stringsA: 'G', stringsB: 'B', stringsC: 'B' }],
  [2013, CENTURY, { stringsA: 'G', stringsB: 'S', stringsC: 'B' }],
  [2014, NATIONAL, { stringsA: 'G', stringsB: 'B', stringsC: 'B', percussion: 'S' }],
  [2014, MIMAF, { stringsA: 'H', stringsB: 'G', stringsC: 'B', cellos: 'S' }],
  [2014, '6th Hong Kong International Youth Music Festival', { orchestra: 'S' }],
  [2015, MIMAF, { stringsA: 'H', stringsB: 'G', stringsC: 'B', winds: 'B', cellos: 'S' }],
  [2015, NATIONAL, { stringsA: 'H', stringsB: 'G', stringsC: 'S', stringsD: 'S' }, 'conductor'],
  [2016, NATIONAL, { stringsA: 'H', stringsB: 'G', stringsC: 'B', stringsD: 'B', winds: 'B' }, 'conductor'],
  [2016, 'Osaka International Music and Arts Festival', { orchestra: 'S' }],
  [2016, MIMAF, { stringsA: 'H', stringsB: 'G', stringsC: 'S', stringsD: 'B', winds: 'B', cellos: 'B', percussion: 'B' }],
  [2017, NATIONAL, { stringsA: 'H', stringsB: 'G', stringsC: 'S', stringsD: 'S', winds: 'B' }],
  [2017, MIMAF, { stringsA: 'H', stringsB: 'S', stringsC: 'S', stringsD: 'B', percussion: 'S' }],
  [2018, 'Festival Kesenian Muzik Sekolah-Sekolah Menengah Malaysia', { stringsA: 'G', stringsB: 'G', stringsC: 'B', winds: 'B' }, 'conductor'],
  [2018, MIMAF, { stringsA: 'H', flutes: 'H', saxophones: 'H', stringsB: 'G', cellos: 'G', winds: 'G', stringsC: 'S', brass: 'S', clarinets: 'S', percussion: 'S', stringsD: 'B' }],
  [2019, NATIONAL, { stringsA: 'H', stringsB: 'G', stringsC: 'G', winds: 'G', stringsD: 'S' }],
  [2019, MIMAF, { saxophones: 'H', stringsA: 'G', cellos: 'G', winds: 'G', clarinets: 'G', flutes: 'G', brass: 'G', stringsB: 'S', stringsC: 'S' }],
  [2022, 'Malaysia International Virtual Band Championship', { percussion: 'G', strings: 'S', mixed: 'S', windEnsemble: 'S', quartet: 'B', solos: 'SSSSSBBBBBBBB' }],
  [2023, 'He Yue International Arts Festival', { strings: 'S', winds: 'S' }],
  [2024, 'Chun Lei competition', { stringsA: 'G', stringsB: 'S', winds: 'S' }],
  [2025, 'He Yue International Arts Festival', { strings: 'G', winds: 'S' }],
  [2025, 'Festival Kesenian Muzik, Penang', { stringsA: 'H', stringsB: 'G', winds: 'S' }],
  [2026, 'Festival Kesenian Muzik Sekolah-Sekolah Malaysia', { seniorStrings: 'H', winds: 'G', juniorStrings: 'S' }],
].map(([year, name, results, extra]) => ({
  year, name, extra,
  results: Object.entries(results).map(([group, medals]) => ({ group, medals })),
  notes: Object.values(results).join('').split('').sort((a, b) => 'BSGH'.indexOf(a) - 'BSGH'.indexOf(b)), // lowest first
}));

export const TOTAL = AWARDS.flatMap((a) => a.notes).reduce((t, m) => ({ ...t, [m]: (t[m] || 0) + 1 }), {});

/* ---- how it sounds: every competition is a chord, every result one note in it.
   Bronze is played by low brass, silver by clarinets, gold by bells. */

const CHORDS = [[38, 42, 45], [43, 47, 50], [45, 49, 52], [47, 50, 54], [43, 47, 50], [38, 42, 45], [40, 43, 47], [45, 49, 52]]; // D G A Bm G D Em A
const VOICE = { B: ['brass', 50, 0.2], S: ['clarinet', 62, 0.13], G: ['bell', 74, 0.2], H: ['bell', 86, 0.22] };

/** The notes of one competition: [voice, pitch, loudness], lowest first. */
export function chordOf(k) {
  const last = k === AWARDS.length - 1;
  const chord = last ? CHORDS[0] : CHORDS[k % CHORDS.length];
  const used = {};
  return AWARDS[k].notes.map((m) => {
    const [voice, from, level] = VOICE[m];
    const n = used[m] || 0;
    used[m] = n + 1;
    const pitches = chord.flatMap((c) => [0, 12, 24, 36, 48, 60, 72].map((o) => c + o)).filter((p) => p >= from).sort((a, b) => a - b);
    return [voice, pitches[n % 5], level / (1 + 0.12 * AWARDS[k].notes.length)];
  });
}
