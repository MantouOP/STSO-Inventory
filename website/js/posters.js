/* Three drawings for three real concerts, all made from the orchestra's
   seating plan. They are illustrations for this website, not the original
   posters. */

const f = (n) => Math.round(n * 10) / 10;
const svg = (label, inner) => `<svg viewBox="0 0 600 800" role="img" aria-label="${label}" preserveAspectRatio="xMidYMid slice">${inner}</svg>`;

/** Half-circles of seats, the way the orchestra sits. */
function rows(cx, cy, from, step, n, size, fill, wave = () => 1) {
  let out = '';
  for (let k = 0; k < n; k += 1) {
    const r = from + k * step;
    const count = Math.round((Math.PI * r) / (step * 1.02));
    for (let i = 0; i <= count; i += 1) {
      const t = (i / count) * Math.PI;
      const s = size * wave(k, t);
      if (s > 0.4) out += `<circle cx="${f(cx - r * Math.cos(t))}" cy="${f(cy - r * Math.sin(t))}" r="${f(s)}"/>`;
    }
  }
  return `<g fill="${fill}">${out}</g>`;
}

/** Sound of Music: a sound wave passing through the seats. */
const sound = () => svg('Drawing: rows of seats swelling like a sound wave', `<path fill="#ffc629" d="M0 0h600v800H0z"/>${rows(300, 640, 74, 31, 22, 13.4, '#000', (k, t) => 0.2 + 0.86 * (0.5 + 0.5 * Math.cos(k * 0.78 - 1.2 + Math.sin(t * 2) * 0.9)) ** 1.4)}<path fill="#ffc629" d="M0 640h600v160H0z"/><path fill="#000" d="M0 652h600v4H0z"/>`);

/** Istanbul: the seating plan turned into a skyline of domes. */
const istanbul = () => {
  const dome = (cx, cy, r, n) => `<path d="M${cx - r} ${cy}a${r} ${r} 0 0 1 ${2 * r} 0z" fill="#fff"/>${rows(cx, cy, r * 0.3, (r * 0.62) / (n - 0.5), n, (r * 0.62) / (n - 0.5) * 0.31, '#000')}<path fill="#fff" d="M${cx - 2} ${cy - r - r * 0.24}h4v${r * 0.26}h-4z"/>`;
  const tower = (x, top) => `<path fill="#fff" d="M${x - 7} 660V${top + 34}l7-34 7 34V660z"/><path fill="#000" d="M${x - 12} ${top + 88}h24v6h-24z"/><path fill="#fff" d="M${x - 11} ${top + 78}h22v10h-22z"/>`;
  return svg('Drawing: domes and towers made from the seating plan, under a big sun', `<path fill="#000" d="M0 0h600v800H0z"/><circle cx="430" cy="214" r="104" fill="#f7941d"/>
    ${tower(70, 250)}${tower(530, 250)}${tower(170, 330)}${tower(430, 330)}
    ${dome(300, 470, 150, 7)}<path fill="#fff" d="M150 474h300v80H150z"/>${dome(168, 566, 92, 5)}${dome(432, 566, 92, 5)}<path fill="#fff" d="M40 570h520v90H40z"/>
    <g fill="#000">${[80, 140, 200, 260, 320, 380, 440, 500].map((x) => `<path d="M${x} 660v-44a10 10 0 0 1 20 0v44z"/>`).join('')}</g>
    <g stroke="#f7941d" stroke-width="3">${Array.from({ length: 7 }, (_, i) => `<path d="M${40 + i * 22} ${684 + i * 16}H${560 - i * 22}"/>`).join('')}</g>`);
};

/** Le Voyage: the seats as a setting sun. The sea is 1,000 dots, about one for each person who came. */
const voyage = () => {
  let sea = '';
  for (let i = 0; i < 1000; i += 1) {
    const row = Math.floor(i / 40);
    const x = (i % 40) * 15.4 + (row % 2) * 7.7 - 4;
    const y = 508 + row * 12 + 7 * Math.sin(x / 58 + row * 0.7);
    sea += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(2.1 + row * 0.11)}"/>`;
  }
  return svg('Drawing: the seating plan as a sun setting over a sea of 1,000 dots, with a small sailing boat', `<path fill="#f7941d" d="M0 0h600v800H0z"/><path d="M60 492a240 240 0 0 1 480 0z" fill="#ffdc52"/>${rows(300, 492, 76, 25, 7, 8.2, '#000')}
    <path fill="#f7941d" d="M0 494h600v306H0z"/><g fill="#000">${sea}</g>
    <g transform="translate(398 452)"><path fill="#fff" d="M4 34V-70l58 98zM-4 34V-48l-38 76z"/><path fill="#000" d="M-52 40H76l-20 26h-86z"/></g>`);
};

export const POSTERS = { sound, istanbul, voyage };
