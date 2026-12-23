/* The lights leave the stage and become a photograph.

   The photo is cut into a grid; each part that isn't black becomes one point of
   light. Every point starts at the head of a player drawn on the stage and flies
   to its own place in the photo. Drawn with WebGL, without a library. If a device
   has no WebGL, makeDots returns null and the page simply shows the photo. */

const VERTEX = `
attribute vec2 a_from; attribute vec2 a_to; attribute vec3 a_tint; attribute vec2 a_luck;
uniform float u_t; uniform vec2 u_size; uniform float u_cell; uniform float u_dpr; uniform vec4 u_box;
varying vec4 v_tint; varying float v_square;
void main() {
  float t = clamp(u_t * 1.55 - a_luck.x * 0.55, 0.0, 1.0);
  float e = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  float up = sin(e * 3.14159265);
  vec2 to = u_box.xy + a_to * u_box.zw;
  vec2 p = mix(a_from, to, e);
  float turn = e * 4.0 + a_luck.y * 6.2831;
  p += up * vec2(sin(turn) * (50.0 + 90.0 * a_luck.x), cos(turn * 0.8) * 46.0 - 0.17 * u_size.y * (0.3 + a_luck.y));
  gl_Position = vec4(p.x / u_size.x * 2.0 - 1.0, 1.0 - p.y / u_size.y * 2.0, 0.0, 1.0);
  gl_PointSize = u_dpr * mix(1.6 + 1.8 * a_luck.y, u_cell * 1.06, smoothstep(0.55, 1.0, e));
  vec3 lamp = vec3(1.0, 0.74 + 0.2 * a_luck.y, 0.22 + 0.3 * a_luck.y);
  v_tint = vec4(mix(lamp, a_tint, smoothstep(0.35, 0.95, e)), smoothstep(0.0, 0.06, u_t));
  v_square = smoothstep(0.8, 1.0, e);
}`;
const FRAGMENT = `
precision mediump float;
varying vec4 v_tint; varying float v_square;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = max(v_square, 1.0 - smoothstep(0.34, 0.5, d));
  gl_FragColor = vec4(v_tint.rgb * v_tint.a * a, v_tint.a * a);
}`;

/** The photo as points: where each one is (x, y in 0..1) and its colour. Dark parts are left out. */
function sample(img, cols) {
  const rows = Math.round((cols * img.naturalHeight) / img.naturalWidth);
  const c = document.createElement('canvas');
  c.width = cols; c.height = rows;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, cols, rows);
  const { data } = g.getImageData(0, 0, cols, rows);
  const to = [];
  const tint = [];
  for (let i = 0; i < cols * rows; i += 1) {
    const [r, gr, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
    if (r * 0.3 + gr * 0.59 + b * 0.11 < 9) continue;
    to.push(((i % cols) + 0.5) / cols, (Math.floor(i / cols) + 0.5) / rows);
    tint.push(r / 255, gr / 255, b / 255);
  }
  return { to: new Float32Array(to), tint: new Float32Array(tint) };
}

/** Getting ready takes a moment, so it is done in steps. `pause` lets the page keep moving between them. */
export async function makeDots(canvas, img, cols, pause) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const make = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); return s; };
  const program = gl.createProgram();
  gl.attachShader(program, make(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, make(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  await pause();
  const { to, tint } = sample(img, cols);
  const n = to.length / 2;
  await pause();
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const from = new Float32Array(n * 2);
  const luck = new Float32Array(n * 2).map(() => Math.random());
  const buffer = (name, size, data) => {
    const b = gl.createBuffer(); const at = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
    return b;
  };
  buffer('a_to', 2, to);
  buffer('a_tint', 3, tint);
  buffer('a_luck', 2, luck);
  const start = buffer('a_from', 2, from);
  const u = Object.fromEntries(['u_t', 'u_size', 'u_cell', 'u_dpr', 'u_box'].map((k) => [k, gl.getUniformLocation(program, k)]));
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let W = 0;
  let H = 0;
  let dpr = 1;
  return {
    count: n,
    /** Returns whether the size has changed. */
    resize() {
      const b = canvas.getBoundingClientRect();
      const sharp = Math.min(2, window.devicePixelRatio || 1);
      if (b.width === W && b.height === H && sharp === dpr) return false;
      W = b.width; H = b.height; dpr = sharp;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      return true;
    },
    /** heads: where the players are on the screen. Each point belongs to the player it is nearest to in order, so sections stay together. */
    leave(heads) {
      const sorted = [...heads].sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < n * 2; i += 2) {
        const h = sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((to[i] + (luck[i] - 0.5) * 0.3) * sorted.length)))];
        from[i] = h[0] + (luck[i] - 0.5) * 9; from[i + 1] = h[1] + (luck[i + 1] - 0.5) * 9;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, start); gl.bufferData(gl.ARRAY_BUFFER, from, gl.DYNAMIC_DRAW);
    },
    /** t: 0 on the stage, 1 in the photo. box: [left, top, width, height] of the photo on the screen. */
    draw(t, box) {
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (t <= 0) return;
      gl.uniform1f(u.u_t, t); gl.uniform2f(u.u_size, W, H); gl.uniform1f(u.u_dpr, dpr);
      gl.uniform1f(u.u_cell, box[2] / cols); gl.uniform4f(u.u_box, ...box);
      gl.drawArrays(gl.POINTS, 0, n);
    },
  };
}
