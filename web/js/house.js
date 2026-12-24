/* The seats behind Sign in: rings around the podium the form stands on.
   Decoration only (nobody is signed in, so no real numbers are shown). */

let played = false;

export function houseSeats() {
  const C = 800;
  const rings = [];
  for (let k = 0; k < 9; k += 1) {
    const r = 322 + k * 56;
    const n = Math.round((2 * Math.PI * r) / 58);
    let seats = '';
    for (let j = 0; j < n; j += 1) {
      const t = ((j + (k % 2) / 2) / n) * Math.PI * 2;
      const y = Math.round(C - r * Math.cos(t));
      if (y > 1500) continue;
      const out = (j * 7 + k * 11) % 9 === 0;
      seats += `<circle class="seat${out ? ' out' : ''}" cx="${Math.round(C - r * Math.sin(t))}" cy="${y}" r="${out ? 16.5 : 17.5}"/>`;
    }
    rings.push(`<g class="ring" style="--k:${k}">${seats}</g>`);
  }
  const enter = !played;
  played = true;
  return `<div class="house${enter ? ' enter' : ''}" aria-hidden="true"><svg viewBox="0 0 1600 1600">${rings.join('')}</svg></div>`;
}
