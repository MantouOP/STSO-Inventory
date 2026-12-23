/* Starts, repeats and stops the orchestra's piece. A timer hands the next beats
   to the sound card a little early, so the music keeps time even when the page
   is busy drawing. */

import { makeBand, BPM, BEATS } from './music.js';

export function makePlayer({ loop = false, ready = () => {}, end = () => {} } = {}) {
  let ctx = null;
  let band = null;
  let zero = 0;
  let sent = 0;
  let timer = 0;
  let clock = 0; // for devices without sound: the players still play
  const spb = 60 / BPM;
  const beat = () => (ctx ? (ctx.currentTime - zero) / spb : (performance.now() - clock) / 1000 / spb);

  function stop(quiet = 0.5) {
    clearInterval(timer);
    timer = 0;
    if (band) { const c = ctx; band.hush(quiet); setTimeout(() => c.close(), quiet * 1000 + 400); }
    ctx = null; band = null;
  }
  function start(schedule = null, length = BEATS) {
    stop(0.1);
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      ctx.resume().catch(() => {}); // stopped before it could start
      band = makeBand(ctx);
      zero = ctx.currentTime + 0.3;
    } catch { ctx = null; band = null; }
    clock = performance.now() + 300;
    sent = 0;
    ready(band);
    const send = () => {
      while (sent < beat() + 1.2 && (loop || sent < length)) {
        const turn = Math.floor(sent / length);
        if (band) (schedule || ((b, from, to, z) => b.schedule(from, to, z)))(band, sent - turn * length, sent - turn * length + 1, zero + turn * length * spb);
        sent += 1;
      }
      if (!loop && beat() > length + 1.8) { stop(1); end(); }
    };
    send();
    timer = setInterval(send, 120);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && timer) { stop(); end(); } });
  return { start, stop, beat: () => (loop ? Math.max(0, beat()) % BEATS : beat()), get on() { return Boolean(timer); }, get band() { return band; } };
}
