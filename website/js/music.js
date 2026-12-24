/* The music on the podium: the tune of "Ode to Joy" (Beethoven, 1824, in the
   public domain), arranged here for this orchestra's sections and played by
   the browser itself. There is no recording and nothing to download.

   PARTS is the score, as [beat, length, [notes]] for each section. The page
   uses the same score to move the bows, so what you see is what is played. */

export const BPM = 112;
export const BEATS = 64;
const BAR = 4;

const N = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const A1 = 'F#5 F#5 G5 A5 A5 G5 F#5 E5 D5 D5 E5 F#5 F#5:1.5 E5:.5 E5:2 ';
const A2 = 'F#5 F#5 G5 A5 A5 G5 F#5 E5 D5 D5 E5 F#5 E5:1.5 D5:.5 D5:2 ';
const B = 'E5 E5 F#5 D5 E5 F#5:.5 G5:.5 F#5 D5 E5 F#5:.5 G5:.5 F#5 E5 D5 E5 A4:2 ';
const tune = [];
(A1 + A2 + B + A2).trim().split(' ').reduce((at, w) => {
  const [, name, oct, len] = w.match(/^([A-G]#?)(\d)(?::([\d.]+))?$/);
  const d = Number(len || 1);
  tune.push([at, d, [N[name] + 12 * (Number(oct) + 1)]]);
  return at + d;
}, 0);

const CHORD = { D: [38, 54, 57, 62], A: [45, 52, 57, 61], A7: [45, 55, 57, 61], Bm: [47, 54, 59, 62], F7: [42, 58, 61, 64] };
const HALVES = 'D D D A7 Bm D D A D D D A7 Bm A7 A7 D A7 D A7 D A7 F7 Bm A D D D A7 Bm A7 A7 D'.split(' ').map((c) => CHORD[c]);
const chordAt = (beat) => HALVES[Math.min(HALVES.length - 1, Math.floor(beat / 2))];

const up = (n) => tune.map(([b, d, m]) => [b, d, m.map((x) => x + n)]);
/** The same rhythm as the tune, on the nearest chord note at least a third below. */
const under = tune.map(([b, d, [m]]) => {
  const low = chordAt(b).slice(1).flatMap((x) => [x, x + 12, x + 24]).filter((x) => x <= m - 3);
  return [b, d, [Math.max(...low)]];
});
const halves = (pick) => HALVES.map((c, k) => [k * 2, 2, pick(c)]);
const steps = (len, pick) => Array.from({ length: BEATS / len }, (_, k) => [k * len, len, [pick(chordAt(k * len), k)]]);

/** From the third line on, the high parts join; before that they rest. */
const late = (part, from = 32) => part.filter(([b]) => b >= from);

const DRUMS = [...steps(2, (c) => (c[0] === 45 ? 45 : 38)), ...[56, 57, 58, 59, 60, 61].map((b) => [b, 1, [b % 2 ? 45 : 38]])].sort((a, b) => a[0] - b[0]);
export const CRASHES = [32, 48, 62];

export const PARTS = {
  Violin: ['bow', tune, 0.2], Viola: ['bow', halves((c) => [c[2], c[3]]), 0.13], Cello: ['bow', steps(1, (c, k) => (k % 2 ? c[1] : c[0])), 0.24], 'Double Bass': ['bow', halves((c) => [c[0] - 12 < 28 ? c[0] : c[0] - 12]), 0.3],
  Piccolo: ['flute', late(up(12)), 0.09], Flute: ['flute', tune, 0.17], Oboe: ['reed', under, 0.14], Clarinet: ['clarinet', steps(0.5, (c, k) => c[[1, 2, 3, 2][k % 4]]), 0.13], 'Bass Clarinet': ['clarinet', steps(1, (c) => c[0]), 0.12], Bassoon: ['reed', steps(1, (c, k) => (k % 2 ? c[1] : c[0])), 0.17],
  'Alto Saxophone': ['reed', halves((c) => [c[3]]), 0.13], 'Tenor Saxophone': ['reed', halves((c) => [c[2]]), 0.13], 'Baritone Saxophone': ['reed', halves((c) => [c[0]]), 0.13],
  'Double French Horn': ['brass', halves((c) => [c[1], c[3]]), 0.15], Trumpet: ['brass', up(-12), 0.17], Trombone: ['brass', halves((c) => [c[1], c[2]]), 0.11], 'Bass Trombone': ['brass', halves((c) => [c[0]]), 0.16], Euphonium: ['brass', halves((c) => [c[0] + 12]), 0.15], Tuba: ['brass', halves((c) => [c[0] - 12 < 28 ? c[0] : c[0] - 12]), 0.22],
  Percussion: ['drum', DRUMS, 0.5],
};

/** What a section is doing at a beat: which note, how far into it, and how strongly (0 to 1). */
export function noteAt(name, beat) {
  const part = (PARTS[name] || PARTS.Percussion)[1];
  let lo = 0;
  let hi = part.length - 1;
  if (beat < part[0][0]) return { k: -1, t: 0, on: 0, pitch: 60 };
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (part[mid][0] <= beat) lo = mid; else hi = mid - 1; }
  const [at, len, notes] = part[lo];
  const t = (beat - at) / len;
  return { k: lo, t: Math.min(1, t), on: t <= 1 ? 1 : 0, pitch: notes[0] };
}

/** Semitones from the tune as the violins play it to where each instrument would play it. */
const RANGE = { Viola: -12, Cello: -24, 'Double Bass': -36, Piccolo: 12, Clarinet: -12, 'Bass Clarinet': -24, Bassoon: -24, 'Alto Saxophone': -12, 'Tenor Saxophone': -12, 'Baritone Saxophone': -24, 'Double French Horn': -12, 'French Horn': -12, Trombone: -24, 'Bass Trombone': -24, Euphonium: -24, Tuba: -36 };

const hz = (m) => 440 * 2 ** ((m - 69) / 12);

function noiseBuffer(ctx, seconds, shape) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c += 1) { const d = buf.getChannelData(c); for (let i = 0; i < n; i += 1) d[i] = (Math.random() * 2 - 1) * shape(i / n); }
  return buf;
}

/** Many short claps at random moments: more at first, thinning out. */
function applauseBuffer(ctx, seconds) {
  const sr = ctx.sampleRate;
  const buf = ctx.createBuffer(2, Math.floor(sr * seconds), sr);
  for (let c = 0; c < 2; c += 1) {
    const d = buf.getChannelData(c);
    for (let k = 0; k < 2600; k += 1) {
      const at = Math.floor(Math.random() ** 1.6 * (d.length - 900));
      const loud = 0.04 + Math.random() * 0.12;
      for (let i = 0; i < 700; i += 1) d[at + i] += (Math.random() * 2 - 1) * loud * Math.exp(-i / 90);
    }
  }
  return buf;
}

/** A player for one audio context (a real one, or an offline one in the tests). */
export function makeBand(ctx) {
  // On an iPhone set to silent, a web page's music is silent too, unless it says that music is what was asked for.
  if (globalThis.navigator?.audioSession) navigator.audioSession.type = 'playback';
  const out = ctx.createDynamicsCompressor();
  out.threshold.value = -16; out.ratio.value = 5; out.attack.value = 0.004; out.release.value = 0.2;
  const master = ctx.createGain();
  master.gain.value = 0.5;
  const top = ctx.createDynamicsCompressor(); // a limiter: even with everyone leading, nothing distorts
  top.threshold.value = -8; top.knee.value = 0; top.ratio.value = 20; top.attack.value = 0.001; top.release.value = 0.12;
  const last = ctx.createGain();
  last.gain.value = 0.95;
  const hall = ctx.createConvolver();
  hall.buffer = noiseBuffer(ctx, 2.6, (x) => (1 - x) ** 3.2);
  const wet = ctx.createGain();
  wet.gain.value = 0.28;
  master.connect(out); master.connect(hall); hall.connect(wet); wet.connect(out); out.connect(top); top.connect(last); last.connect(ctx.destination);

  const seats = {};
  for (const [name, [, , level]] of Object.entries(PARTS)) {
    const g = ctx.createGain();
    g.gain.value = level * 0.3;
    const side = ctx.createStereoPanner();
    g.connect(side); side.connect(master);
    seats[name] = { g, level, side };
  }
  const hiss = noiseBuffer(ctx, 1.2, () => 1);

  function envelope(t, dur, attack, release) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + attack);
    g.gain.setTargetAtTime(0.72, t + attack, 0.15);
    g.gain.setTargetAtTime(0, t + dur, release);
    return g;
  }
  function osc(type, freq, detune, t, end, to) {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    o.connect(to); o.start(t); o.stop(end);
    return o;
  }
  function filter(type, freq, q = 0.7) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; }

  function note(kind, t, dur, midi, to) {
    const f = hz(midi);
    if (kind === 'bow') {
      const g = envelope(t, dur * 0.94, 0.07, 0.09); const lp = filter('lowpass', Math.min(5200, 900 + f * 3));
      const end = t + dur + 0.6;
      const vib = ctx.createOscillator(); const depth = ctx.createGain();
      vib.frequency.value = 5.3; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(9, t + 0.35);
      vib.connect(depth); vib.start(t); vib.stop(end);
      [-9, 0, 8].forEach((d) => depth.connect(osc('sawtooth', f, d, t, end, lp).detune));
      lp.connect(g); g.connect(to);
    } else if (kind === 'flute') {
      const g = envelope(t, dur * 0.9, 0.05, 0.05); const end = t + dur + 0.4;
      osc('sine', f, 0, t, end, g);
      const h = ctx.createGain(); h.gain.value = 0.18; h.connect(g); osc('sine', f * 2, 3, t, end, h);
      const air = ctx.createBufferSource(); air.buffer = hiss; const bp = filter('bandpass', f * 2, 2); const a = ctx.createGain(); a.gain.value = 0.05;
      air.connect(bp); bp.connect(a); a.connect(g); air.start(t); air.stop(Math.min(end, t + 1.1));
      g.connect(to);
    } else if (kind === 'clarinet' || kind === 'reed') {
      const g = envelope(t, dur * 0.88, 0.035, 0.05); const lp = filter('lowpass', kind === 'reed' ? 2600 : 1500);
      osc(kind === 'reed' ? 'sawtooth' : 'square', f, 0, t, t + dur + 0.4, lp);
      if (kind === 'reed') { const nose = filter('peaking', 1100, 1.2); nose.gain.value = 8; lp.connect(nose); nose.connect(g); } else lp.connect(g);
      g.connect(to);
    } else if (kind === 'brass') {
      const g = envelope(t, dur * 0.92, 0.045, 0.07); const lp = filter('lowpass', 400, 0.9); const end = t + dur + 0.5;
      lp.frequency.setValueAtTime(f * 1.2, t); lp.frequency.linearRampToValueAtTime(Math.min(4200, f * 5), t + 0.09); lp.frequency.setTargetAtTime(Math.min(3000, f * 3.2), t + 0.12, 0.2);
      osc('sawtooth', f, -4, t, end, lp); osc('sawtooth', f, 5, t, end, lp);
      lp.connect(g); g.connect(to);
    } else if (kind === 'bell') { // a glockenspiel, for the gold awards
      [[1, 1, 1.6], [2.76, 0.4, 0.7], [5.4, 0.16, 0.3]].forEach(([k, loud, long]) => {
        const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + long);
        osc('sine', f * k, 0, t, t + long + 0.05, g); g.connect(to);
      });
    } else { // timpani
      const g = ctx.createGain(); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
      const o = osc('sine', f * 1.5, 0, t, t + 1.2, g); o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
      const s = ctx.createBufferSource(); s.buffer = hiss; const lp = filter('lowpass', 700); const k = ctx.createGain(); k.gain.setValueAtTime(0.5, t); k.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      s.connect(lp); lp.connect(k); k.connect(g); s.start(t); s.stop(t + 0.1);
      g.connect(to);
    }
  }
  function crash(t, to) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuffer(ctx, 2.2, (x) => (1 - x) ** 4); const hp = filter('highpass', 4200); const g = ctx.createGain(); g.gain.value = 0.22;
    s.connect(hp); hp.connect(g); g.connect(to); s.start(t);
  }

  return {
    /** Schedules every note that starts in [from, to) beats; beat 0 is at `zero` on the context's clock. */
    schedule(from, to, zero) {
      const spb = 60 / BPM;
      for (const [name, [kind, part]] of Object.entries(PARTS)) {
        for (const [b, len, notes] of part) {
          if (b < from || b >= to) continue;
          // The last chord is held.
          const d = (b + len >= BEATS ? len + 1.5 : len) * spb;
          notes.forEach((m) => note(kind, zero + b * spb, d, m, seats[name].g));
        }
      }
      CRASHES.filter((b) => b >= from && b < to).forEach((b) => crash(zero + b * spb, seats.Percussion.g));
    },
    /** One note on its own: the awards score, and an instrument introducing itself. */
    play(kind, t, dur, midi, loud) { const g = ctx.createGain(); g.gain.value = loud; g.connect(master); note(kind, t, dur, midi, g); },
    /** The tune played by one instrument, in its own range. */
    solo(name, zero, beats = 16) {
      const spb = 60 / BPM; const [kind] = PARTS[name];
      if (name === 'Percussion') { [0, 1, 2, 3, 3.5, 4, 5, 6, 7, 7.5, 8, 9, 10, 11, 11.5, 12, 13, 14, 14.25, 14.5, 14.75, 15].filter((b) => b < beats).forEach((b, i) => note(kind, zero + b * spb, 1, i % 4 === 3 ? 45 : 38, seats[name].g)); return; }
      tune.filter(([b]) => b < beats).forEach(([b, len, [m]]) => note(kind, zero + b * spb, len * spb, m + (RANGE[name] || 0), seats[name].g));
    },
    /** Which side a section is on, -1 (left) to 1 (right). */
    side(name, x) { const s = seats[name]; if (s) s.side.pan.setTargetAtTime(Math.max(-1, Math.min(1, x)), ctx.currentTime, 0.1); },
    /** How loud a section is, 0 (barely there) to 1 (leading). */
    lead(name, x) { const s = seats[name]; if (s) s.g.gain.setTargetAtTime(s.level * (0.16 + 0.84 * x), ctx.currentTime, 0.1); },
    /** A section that hasn't joined yet is silent. */
    mute(name, off) { const s = seats[name]; if (s) s.g.gain.setTargetAtTime(off ? 0 : s.level * 0.62, ctx.currentTime, 0.25); },
    hush(seconds = 0.4) { master.gain.setTargetAtTime(0, ctx.currentTime, seconds / 3); },
    applaud() {
      const s = ctx.createBufferSource(); s.buffer = applauseBuffer(ctx, 5); const bp = filter('bandpass', 1500, 0.5); const g = ctx.createGain();
      const t = ctx.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.8, t + 0.7); g.gain.setTargetAtTime(0, t + 2.6, 0.9);
      s.connect(bp); bp.connect(g); g.connect(out); s.start();
    },
  };
}
