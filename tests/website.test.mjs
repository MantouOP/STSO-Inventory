// The official website (website/), checked without a browser: its words in three
// languages, its awards, its music and its files. The pages themselves are opened
// in website-pages.test.mjs.
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { CONTENT } from '../website/js/content.js';
import { PAGE, SAY } from '../website/js/words.js';
import { AWARDS, TOTAL, chordOf } from '../website/js/awards.js';
import { PARTS, BEATS, noteAt } from '../website/js/music.js';
import { FAMILIES } from '../website/js/plan.js';
import { OFFICE } from '../web/js/rules.js';

const SITE = new URL('../website/', import.meta.url);
const read = (f) => readFileSync(new URL(f, SITE), 'utf8');
const PAGES = ['index.html', 'story.html', 'concerts.html', 'join.html', 'support.html', 'privacy.html', 'credits.html', '404.html'];
const html = Object.fromEntries(PAGES.map((p) => [p, read(p)]));
const scripts = readdirSync(new URL('js/', SITE)).map((f) => [f, read(`js/${f}`)]);

it('both websites use the same seating plan, font and office number', () => {
  const same = (a, b) => assert.ok(readFileSync(new URL(`../${a}`, import.meta.url)).equals(readFileSync(new URL(`../${b}`, import.meta.url))), `${a} and ${b} are the same`);
  same('web/js/plan.js', 'website/js/plan.js');
  same('web/assets/fonts/archivo.woff2', 'website/assets/archivo.woff2');
  assert.equal(CONTENT.phone, OFFICE, 'the labels and the website give the same number');
});

it('every page has the same bar at the top and the same footer', () => {
  const part = (p, tag) => html[p].match(new RegExp(`<${tag}[ >][\\s\\S]*</${tag}>`))[0].replace(/\r/g, '');
  for (const p of PAGES) for (const tag of ['header', 'footer']) assert.equal(part(p, tag), part('index.html', tag), `${p}: <${tag}>`);
});

it('every word is there in English, Chinese and Malay', () => {
  const used = PAGES.flatMap((p) => [...html[p].matchAll(/data-w(?:-alt|-aria-label)?="([^"]+)"/g)].map((m) => m[1]));
  for (const k of new Set(used)) assert.ok(PAGE[k]?.length === 2 && PAGE[k].every(Boolean), `PAGE['${k}'] has both languages`);
  assert.deepEqual(Object.keys(PAGE).filter((k) => !used.includes(k)), [], 'no words are left over');
  for (const [k, w] of Object.entries(SAY)) assert.ok(w.length === 3 && w.every(Boolean), `SAY['${k}'] has all three languages`);

  // Words the scripts ask for, by name or by the start of the name.
  const code = scripts.filter(([f]) => f !== 'words.js').map(([, s]) => s).join('\n');
  const asked = [...code.matchAll(/say\((?:music\.on \? |together \? |done \? )?'([^']+)'(?: : '([^']+)')?/g)].flatMap((m) => [m[1], m[2]]).filter(Boolean);
  for (const k of asked) assert.ok(SAY[k], `the scripts say '${k}'`);
  const instruments = Object.keys(CONTENT.instruments);
  const built = [
    ...instruments, ...instruments.map((n) => `about.${n}`), ...FAMILIES.map(([f]) => f), 'Everyone',
    ...[...html['support.html'].matchAll(/name="how" value="(\w+)"/g)].map((m) => `msg.${m[1]}`),
    ...['before', 'after'].flatMap((s) => ['h', 'p', 'go'].map((x) => `podium.${s}.${x}`)),
    ...AWARDS.flatMap((a) => [...a.results.map((r) => `group.${r.group}`), ...a.notes.map((n) => `medal.${n}`), ...(a.extra ? [`extra.${a.extra}`] : [])]),
    ...CONTENT.recordings.flatMap((g) => [`listen.${g.group}`, ...g.items.filter((i) => i[2]).map((i) => `by.${i[2].split(' ')[0]}`)]),
    ...[...read('js/shows.js').matchAll(/'(show\.\w+|art\.\w+)'/g)].map((m) => m[1]),
  ];
  for (const k of new Set(built)) assert.ok(SAY[k], `the scripts say '${k}'`);
  assert.deepEqual(Object.keys(SAY).filter((k) => !asked.includes(k) && !built.includes(k)), [], 'no words are left over');

  const walk = (x, at) => { if (!x || typeof x !== 'object') return; if ('en' in x) assert.ok(x.en && x.zh && x.ms, `CONTENT.${at} has all three languages`); else Object.entries(x).forEach(([k, v]) => walk(v, `${at}.${k}`)); };
  walk({ news: CONTENT.news, photos: CONTENT.photos, nextConcert: CONTENT.nextConcert, parking: CONTENT.parking }, '');
});

it('the founding year is the same everywhere, and the headings count from it', () => {
  const years = [...html['story.html'].matchAll(/data-year="(\d{4})"/g)].map((m) => Number(m[1]));
  const said = (page, key) => [html[page].match(new RegExp(`data-w="${key}"[^>]*>([^<]+)`))[1], ...PAGE[key]];
  assert.ok(years.includes(CONTENT.founded), 'the story has a chapter for it');
  for (const text of [...said('index.html', 'home.grew.p'), ...said('support.html', 'whom.p'), html['story.html'].match(/name="description" content="([^"]+)/)[1]]) assert.ok(text.includes(CONTENT.founded), text);
  assert.equal(years.at(-1) - CONTENT.founded, 8, 'from then to the last chapter, when the stage is full');
  for (const [page, key] of [['index.html', 'home.grew'], ['story.html', 'story.h1']]) said(page, key).forEach((text, i) => assert.match(text, [/eight years/, /八年/, /Lapan tahun/][i]));
});

it('the awards add up, and each one can be played', () => {
  const all = AWARDS.flatMap((a) => a.notes);
  assert.deepEqual([AWARDS.length, all.length, TOTAL.H + TOTAL.G, TOTAL.S, TOTAL.B], [25, 115, 45, 37, 33]);
  assert.ok(all.every((n) => 'HGSB'.includes(n)));
  AWARDS.forEach((a, k) => {
    if (k) assert.ok(a.year >= AWARDS[k - 1].year, 'oldest first');
    const chord = chordOf(k);
    assert.equal(chord.length, a.notes.length, 'one note for each result');
    assert.ok(chord.every(([, pitch, loud]) => pitch >= 36 && pitch <= 108 && loud > 0 && loud < 0.3), `${a.year} ${a.name}`);
  });
  for (const n of CONTENT.news.filter((x) => x.award)) assert.ok(AWARDS.some((a) => a.year === n.award), `news of ${n.date} has results to play`);
});

it('every section on the stage has a part, and each part fits the piece', () => {
  const placed = FAMILIES.flatMap(([, n]) => n);
  for (const name of Object.keys(CONTENT.instruments)) {
    assert.ok(PARTS[name], `${name} has something to play`);
    assert.ok(placed.includes(name), `${name} has a place`);
  }
  for (const [name, [, part]] of Object.entries(PARTS)) {
    part.forEach(([at, len, notes], i) => {
      assert.ok(at >= 0 && at + len <= BEATS + 0.001, `${name} note ${i} ends in time`);
      assert.ok(notes.every((m) => m >= 28 && m <= 100), `${name} note ${i} can be played: ${notes}`);
      if (i) assert.ok(at >= part[i - 1][0], `${name} is in order`);
    });
  }
  assert.equal(PARTS.Violin[1].reduce((t, n) => t + n[1], 0), BEATS, 'the tune fills all 16 bars');
  assert.deepEqual([noteAt('Violin', 0.5).k, noteAt('Violin', 1).k, noteAt('Piccolo', 3).on], [0, 1, 0]);
});

it('the pages name only files that exist, and every photo in the folder is used', () => {
  const everything = [...Object.values(html), ...scripts.map(([, s]) => s)].join('\n');
  const files = [...everything.matchAll(/["'(]((?:assets|css|js)\/[\w./-]+\.\w+)["')]/g)].map((m) => m[1]);
  const links = PAGES.flatMap((p) => [...html[p].matchAll(/href="(\w+\.html)"/g)].map((m) => m[1]));
  assert.ok(files.length > 20);
  for (const f of new Set([...files, ...links])) if (!f.includes('hall.webp')) assert.ok(existsSync(new URL(f, SITE)), f); // hall.webp is an example in a comment
  for (const f of readdirSync(new URL('assets/photos/', SITE))) assert.ok(files.includes(`assets/photos/${f}`), `assets/photos/${f} is shown somewhere`);
});

it('the privacy notice says what the website really does', () => {
  const code = scripts.map(([f, s]) => [f, s.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')]);
  const uses = (what) => code.filter(([, s]) => what.test(s)).map(([f]) => f);
  assert.deepEqual(uses(/document\.cookie|sessionStorage|indexedDB|sendBeacon|XMLHttpRequest|\bfetch\(|navigator\.serviceWorker/), [], 'nothing is sent or kept');
  assert.deepEqual(code.flatMap(([, s]) => [...s.matchAll(/localStorage\.\w+\('([^']+)'/g)].map((m) => m[1])).filter((k) => k !== 'stso-lang'), [], 'only the language is remembered');
  for (const p of PAGES) assert.doesNotMatch(html[p], /<(script|link|img|iframe)[^>]+(src|href)="https?:/, `${p} asks no other website for anything`);
  assert.match(html['privacy.html'], new RegExp(`href="tel:\\+60${OFFICE.replace(/\D/g, '').slice(1)}">${OFFICE}<`), 'the number of the school office');
  const dates = [html['privacy.html'].match(/last changed on (\d+) (\w+) (\d{4})/).slice(1), PAGE['privacy.ask.p2'][0].match(/(\d{4}) 年 (\d+) 月 (\d+) 日/).slice(1), PAGE['privacy.ask.p2'][1].match(/(\d+) (\w+) (\d{4})/).slice(1)];
  assert.deepEqual([dates[0][0], dates[0][2]], [dates[1][2], dates[1][0]]);
  assert.deepEqual([dates[0][0], dates[0][2]], [dates[2][0], dates[2][2]], 'the same date in every language');
});

it('both websites and the teachers’ app name the people who built them', () => {
  const teachers = readFileSync(new URL('../apex/stso-teachers.js', import.meta.url), 'utf8');
  const members = readFileSync(new URL('../web/js/shell.js', import.meta.url), 'utf8');
  for (const name of ['Chew Wei Jian', 'Emmanuel Heng Zi Teng']) {
    for (const p of PAGES) assert.ok(html[p].includes(`<b>${name}</b>`), `${p}: ${name}`);
    for (const w of PAGE['foot.made']) assert.ok(w.includes(`<b>${name}</b>`), w);
    assert.ok(members.includes(`<b>${name}</b>`) && teachers.includes(`'${name}'`), name);
  }
});

it('the credits name everybody in the course group', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const group = [...readme.split('### The course project')[1].matchAll(/^- (.+)$/gm)].map((m) => m[1].trim());
  const named = [...html['credits.html'].match(/<ul class="names">[\s\S]*?<p /)[0].matchAll(/<b>([^<]+)<\/b>/g)].map((m) => m[1]);
  assert.equal(group.length, 6);
  assert.deepEqual(named.toSorted(), group.toSorted());
});
