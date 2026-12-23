/* The page for addresses that don't exist: everyone is seated, except in one chair. */

import { $, ready } from './site.js';
import { CONTENT } from './content.js';
import { makeStage } from './stage.js';

const stage = makeStage($('#stage'), CONTENT.instruments);
const seat = stage.chair('Viola');

function draw() {
  stage.resize();
  const [W, H] = stage.size;
  const room = $('h1').getBoundingClientRect().top - $('.lost').getBoundingClientRect().top;
  const zoom = Math.min(W * (W < 760 ? 0.62 : 0.43), (room - 90) * 0.98);
  stage.draw({ tilt: 90, turn: 0, x: 0, z: 0, far: 6, zoom, ax: W / 2, ay: Math.min(room - 6, 90 + zoom), lights: 1 }, { still: true, you: seat, empty: true });
}
window.addEventListener('resize', draw);
window.addEventListener('scroll', () => document.body.classList.toggle('lights-up', window.scrollY < 8), { passive: true }); // the bar at the top turns black
document.fonts.ready.then(draw);
draw();
ready();
