/* Past concerts, newest first. Each one lights the page in its own colours.
   To add one: copy a block, change it, and put it at the top. The words are in
   words.js (say: 'show.…'). `ink` must be easy to read on `bg` (a test checks).
   `lights` are the two colours the lamps at the top of the page change to. The
   second is also behind the concert's name there, so black must be easy to read on it. */

import { esc, say } from './site.js';
import { POSTERS } from './posters.js';

export const SHOWS = [
  { id: 'celeste', name: 'Céleste', year: 2026, date: '2026-04-11', bg: '#17143d', ink: '#ffffff', hi: '#ffd57a', lights: ['#5b4dff', '#ffd57a'], words: 'show.celeste',
    photo: { src: 'assets/photos/celeste-tickets.webp', width: 1080, height: 750, alt: { en: 'A hand holding three Céleste tickets in front of the school', zh: '在学校前手持三张《Céleste》门票', ms: 'Tangan memegang tiga tiket Céleste di hadapan sekolah' } },
    link: ['https://www.instagram.com/samtetvoices/p/DUdCvgsEjEI/', 'show.post'] },
  { id: 'speranza', name: 'Speranza', year: 2025, date: '2025-06-14', bg: '#8f2f1d', ink: '#ffffff', hi: '#f0d49a', lights: ['#ff5a2a', '#f0d49a'], words: 'show.speranza',
    photo: { src: 'assets/photos/speranza-poster.webp', width: 1000, height: 985, poster: true, say: 'art.speranza' }, link: ['https://www.instagram.com/samtet_symphony/reel/DKQm71qTU9J/', 'show.post'] },
  { id: 'reverie', name: 'Rêverie', year: 2024, date: '2024-05-25', bg: '#cfe5d3', ink: '#10301d', hi: '#1d5a35', lights: ['#7be39c', '#e6f7c2'], words: 'show.reverie',
    photo: { src: 'assets/photos/reverie-poster.webp', width: 1000, height: 907, poster: true, say: 'art.reverie' }, videos: [['oc2dHji9VKA', 'Rêverie']] },
  { id: 'bella-vista', name: 'Bella Vista', year: 2023, date: '2023-06-03', bg: '#2416a8', ink: '#ffffff', hi: '#ff8fc4', lights: ['#4038ff', '#ff4d6a'], words: 'show.bella',
    photo: { src: 'assets/photos/bella-vista.webp', width: 1440, height: 868, alt: { en: 'The full orchestra on the school stage in red and blue light, under a banner that says Bella Vista', zh: '整个乐团在学校舞台上，沐浴在红蓝灯光中，背后的横幅写着 Bella Vista', ms: 'Seluruh orkestra di pentas sekolah dalam cahaya merah dan biru, di bawah kain rentang Bella Vista' } }, videos: [['epF9Vg3bqpE', 'Bella Vista']] },
  { id: 'memoire', name: 'Mémoire', year: 2019, bg: '#9f0f16', ink: '#ffffff', hi: '#ffd57a', lights: ['#ff2a2a', '#ffd57a'], words: 'show.memoire',
    drawing: 'memoire', videos: [['x_sYXe6WDtg', 'Mémoire, part 1']], link: ['https://www.thestar.com.my/metro/metro-news/2019/07/08/school-orchestras-epic-hollywood-night', 'show.star'] },
  { id: 'le-voyage', name: 'Le Voyage', year: 2017, bg: '#ffdc52', ink: '#000000', hi: '#000000', lights: ['#ffdc52', '#f7941d'], words: 'show.voyage',
    drawing: 'voyage', link: ['https://www.thestar.com.my/metro/community/2017/07/19/orchestra-clubs-annual-concert-proves-to-be-a-big-hit', 'show.star'] },
  { id: 'dream-chimes', name: 'Dream Chimes', year: 2016, date: '2016-06-25', bg: '#0b1738', ink: '#ffffff', hi: '#9fb4ff', lights: ['#5d7cff', '#ffffff'], words: 'show.chimes',
    drawing: 'chimes', link: ['https://www.thestar.com.my/metro/community/2016/07/01/night-of-beautiful-music-for-1200strong-audience', 'show.star'] },
  { id: 'istanbul', name: 'Istanbul', year: 2015, bg: '#f7941d', ink: '#000000', hi: '#000000', lights: ['#f7941d', '#ffffff'], words: 'show.istanbul',
    drawing: 'istanbul', link: ['https://www.thestar.com.my/metro/community/2015/03/18/students-showcase-malaysias-diverse-culture-in-turkey', 'show.star'] },
  { id: 'sound-of-music', name: 'Sound of Music', year: 2012, bg: '#000000', ink: '#ffffff', hi: '#ffc629', lights: ['#ffc629', '#ffffff'], words: 'show.sound',
    drawing: 'sound', link: ['https://www.thestar.com.my/news/community/2012/06/25/beautiful-tunes-and-fastpaced-action-delight-audience-at-concert', 'show.star'] },
];

/** The picture of a concert. With `quiet`, it has no words of its own (the name is written next to it). */
export function art(s, quiet = false, own = (w) => w.en) {
  if (s.drawing) return `<span class="art"${quiet ? ' aria-hidden="true"' : ''}>${POSTERS[s.drawing]()}</span>`;
  const { src, width, height, alt, say: key } = s.photo;
  return `<span class="art"><img src="${esc(src)}" width="${width}" height="${height}" alt="${quiet ? '' : esc(key ? say(key) : own(alt))}" loading="lazy"></span>`;
}
