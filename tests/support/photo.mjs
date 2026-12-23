/* Made-up photos of a case label, for the tests of the label scanner: a QR code on
   white tape, on the dark cloth of a case, seen by a camera that is never held
   straight. Grey, one byte a pixel. The same numbers always give the same photo. */
import { writeFileSync } from 'node:fs';
import { qrMatrix } from '../../web/js/qr.js';

/** A little chance that is the same in every run. */
export function dice(seed) {
  let now = seed;
  const next = () => { now = (Math.imul(now, 1664525) + 1013904223) >>> 0; return now / 4294967296; };
  return { next, from: (a, b) => a + (b - a) * next() };
}

/** size: the code's side as a share of the picture's height. spin, tiltX, tiltY: degrees.
    blur: pixels. noise: grain, 0 to 255. light: 1 is bright. shadow: how dark the right half is. */
export function photo(text, { w = 640, h = 480, level = 'Q', spin = 0, tiltX = 0, tiltY = 0, size = 0.5, blur = 0, noise = 0, light = 1, shadow = 0, x: midX = 0.5, y: midY = 0.5 } = {}) {
  const squares = qrMatrix(text, level);
  const n = squares.length;
  const [ss, cs, sx, cx, sy, cy] = [spin, tiltX, tiltY].flatMap((a) => [Math.sin(a * Math.PI / 180), Math.cos(a * Math.PI / 180)]);
  const away = 2.6; // how far the camera is, in code widths
  const scale = size * h * away;
  // Where a point of the label lands: turned in space, then flattened by distance.
  const turn = [[cy * cs, -cy * ss], [sx * sy * cs + cx * ss, -sx * sy * ss + cx * cs], [-cx * sy * cs + sx * ss, cx * sy * ss + sx * cs]];
  const onLabel = (px, py) => {
    const [u, v] = [(px - midX * w) / scale, (py - midY * h) / scale];
    const [a, b, c] = [turn[0][0] - u * turn[2][0], turn[0][1] - u * turn[2][1], u * away];
    const [d, e, f] = [turn[1][0] - v * turn[2][0], turn[1][1] - v * turn[2][1], v * away];
    const det = a * e - b * d;
    return [((c * e - b * f) / det + 0.5) * n, ((a * f - c * d) / det + 0.5) * n];
  };
  const shade = (mx, my) => {
    if (mx >= 0 && my >= 0 && mx < n && my < n) return squares[Math.floor(my)][Math.floor(mx)] ? 20 : 235;
    if (my > n + 4 && my < n + 12 && mx > -2 && mx < n + 2) return 25; // the STSO plate below
    return mx > -4 && my > -4 && mx < n + 4 && my < n + 14 ? 235 : 90; // the tape, the cloth
  };
  let now = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    let sum = 0;
    for (const dy of [0.25, 0.75]) for (const dx of [0.25, 0.75]) sum += shade(...onLabel(x + dx, y + dy));
    now[y * w + x] = sum / 4;
  }
  if (blur) {
    const reach = Math.ceil(blur * 2.5);
    const weights = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * blur * blur)));
    const total = weights.reduce((s, k) => s + k, 0);
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const next = new Float32Array(w * h);
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
        let sum = 0;
        for (let i = -reach; i <= reach; i += 1) sum += now[Math.min(h - 1, Math.max(0, y + dy * i)) * w + Math.min(w - 1, Math.max(0, x + dx * i))] * weights[i + reach];
        next[y * w + x] = sum / total;
      }
      now = next;
    }
  }
  const { next } = dice(Math.round((spin + tiltX * 7 + tiltY * 13 + noise * 17) * 100) >>> 0);
  const grain = () => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(6.2832 * next());
  const grey = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dark = shadow * (x / w > 0.5 + 0.2 * Math.sin(y / 60) ? 1 : (x / w) * 0.6);
    grey[y * w + x] = now[y * w + x] * light * (1 - dark) + (noise ? grain() * noise : 0);
  }
  return grey;
}

/** Writes a picture as a video that Chromium can use as its camera (--use-file-for-fake-video-capture). */
export function cameraFile(path, grey, w = 640, h = 480) {
  const frame = Buffer.concat([Buffer.from('FRAME\n'), Buffer.from(grey), Buffer.alloc((w * h) / 2, 128)]);
  writeFileSync(path, Buffer.concat([Buffer.from(`YUV4MPEG2 W${w} H${h} F10:1 Ip A1:1 C420jpeg\n`), frame, frame]));
}
