// Generate the five static portfolio header drawings from a page seed.
function portfolioDrawing(kind, seed) {
  "use strict";
  const { sin, cos, abs, exp, PI } = Math;
  const turn = 2 * PI;
  const bump = (x, center, width) => exp(-(((x - center) / width) ** 2));

  function range(a, b) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return a + (b - a) * seed / 2 ** 32;
  }

  // Neighbouring filaments share the same bends, down to small wrinkles.
  const field = Float32Array.from({ length: 256 * 256 }, () => range(-1, 1));
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y);
    const row = (j & 255) * 256, next = ((j + 1) & 255) * 256;
    const l = i & 255, r = (i + 1) & 255;
    const u = x - i, v = y - j;
    const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return (field[row + l] * (1 - a) + field[row + r] * a) * (1 - b)
      + (field[next + l] * (1 - a) + field[next + r] * a) * b;
  }

  const groups = [];
  function trace(count, steps, curve, ink, roughness) {
    function point(u, t) {
      let [x, y] = curve(u, t);
      const dx = 14 * noise(x / 82, y / 75) + 3.6 * noise(x / 21, y / 26);
      const dy = 17 * noise(x / 83, y / 73 + 50) + 4 * noise(x / 28, y / 30 + 50);
      x += dx * roughness;
      y += (dy + 1.2 * noise(x / 9, y / 13)) * roughness;
      return [x, y];
    }
    groups.push({ count, steps, point, ink });
  }

  // Sound — ridges of pressure rise out of a thin horizontal seam.
  function sound() {
    const peak = range(0.36, 0.65), phase = range(0, turn);
    const tilt = range(-70, 70), fall = range(0.13, 0.22);
    trace(118, 430, (u, t) => {
      const s = t * 2 - 1;
      const x = u * 690 + tilt * s * sin(PI * u);
      const ridge = bump(u, peak + 0.06 * sin(4 * s + phase), fall);
      const shoulder = bump(u, peak + (peak < 0.5 ? 0.29 : -0.29), 0.13);
      const height = 13 + 80 * ridge + 46 * shoulder;
      const folds = 29 * sin(13 * u + 2.4 * s + phase) + 11 * cos(24 * u - 3 * s);
      const y = height * (s + 0.16 * sin(7 * s + 5 * u)) + folds * sin(PI * u);
      return [x, y];
    }, 0.95, 0.82);
  }

  // Visual — a translucent, ruffled membrane curls around an off-centre opening.
  function visual() {
    const phase = range(0, turn), skew = range(-0.85, 0.85);
    const lobes = Math.floor(range(3, 6)), aperture = range(0.28, 0.49);
    trace(110, 630, (u, t) => {
      const a = u * turn, r = aperture + (1 - aperture) * t;
      const lip = sin(lobes * a + phase + 3.7 * t);
      const x = 290 * r * cos(a) + 80 * (1 - t) + 28 * sin(2 * a + 3 * t + phase);
      const y = 93 * r * sin(a + skew * t) + 29 * r * lip + 23 * sin(2 * a - 3 * t);
      return [x, y];
    }, 0.86, 1);
  }

  // Code — two offset fields split, then pull the lines back together.
  function code() {
    const split = range(0.38, 0.62), phase = range(0, turn);
    const fork = range(-0.24, 0.24), slope = range(-0.35, 0.35);
    for (const [start, end, side] of [[0, split, -1], [split, 1, 1]]) {
      trace(122, 224, (u, t) => {
        const s = 2 * t - 1, p = start + (end - start) * u;
        const x = 660 * p + side * 4;
        const y = s - side * fork - slope * (p - 0.5);
        const flow = bump(p, split + 0.19 * side, 0.16);
        const splitEdge = Math.tanh(14 * y) * (1 - abs(s) ** 2);
        const lift = sin(10 * p + phase + 3 * s) * 24;
        return [x, 91 * s + 54 * flow * splitEdge + lift + side * 21 * sin(4 * s)];
      }, 0.92, 0.84);
    }
  }

  // Music — two strands cross and fan apart at independent intervals.
  function music() {
    const phase = range(0, turn), pitch = range(6.6, 10.2);
    for (const side of [-1, 1]) {
      const shift = side * range(1, 1.6), width = range(27, 49);
      trace(63, 440, (u, t) => {
        const s = 2 * t - 1, w = sin(PI * u) ** 0.7;
        const a = pitch * u + phase + shift + 0.68 * s;
        const x = 670 * u + w * (41 * cos(a) + 25 * s * side);
        const y = 68 * sin(a) + 19 * cos(2 * a + side) + width * s * cos(7 * u - shift);
        return [x, w * y + 6 * s + 9 * side * cos(PI * u)];
      }, 0.94, 0.73);
    }
  }

  // About — a pair of tapered forms, drawn in ink on the paper theme.
  function about() {
    const tilt = range(-0.32, 0.32), seam = range(-24, 24);
    for (const side of [-1, 1]) {
      const width = range(216, 270), phase = range(0, turn);
      trace(67, 392, (u, t) => {
        const a = turn * u, r = 0.13 + 0.87 * t;
        const x = width * r * cos(a) + side * (118 + 83 * (1 - r));
        const y = 77 * r * sin(a) * (1 + side * 0.54 * cos(a))
          + 16 * r * sin(3 * a + phase + 2 * t) + x * tilt + side * seam;
        return [x, y];
      }, 0.96, 0.72);
    }
  }

  const originals = { sound, visual, code, music, about };
  if (Object.prototype.hasOwnProperty.call(originals, kind)) originals[kind]();
  return { groups, range };
}

(() => {
  "use strict";
  const canvas = document.querySelector("canvas[data-art]");
  const ctx = canvas?.getContext("2d");
  if (!ctx) return;

  const seed = Math.floor(Math.random() * 2 ** 32);
  canvas.dataset.seed = seed;
  const { groups, range } = portfolioDrawing(canvas.dataset.art, seed);
  const strokes = [];
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const { count, steps, point, ink } of groups) {
    for (let i = 0; i < count; i++) {
      const path = new Path2D();
      const t = (i + range(-0.2, 0.2)) / count;
      const alpha = range(0.38, 0.85) * ink;
      const weight = range(0.55, 0.96);
      for (let j = 0; j <= steps; j++) {
        let [x, y] = point(j / steps, t);
        x += range(-0.22, 0.22);
        y += range(-0.32, 0.32);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        // A little dry ink breaks the otherwise continuous line.
        if (!j || range(0, 1) < 0.055) path.moveTo(x, y);
        else path.lineTo(x, y);
      }
      strokes.push({ path, alpha, weight });
    }
  }

  // The paths stay fixed until refresh. Fit even unusually tall seeds with a
  // margin, and redraw from the same paths when the viewport changes.
  const color = getComputedStyle(canvas).color;
  new ResizeObserver(() => {
    const scale = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
    canvas.width = Math.round(canvas.clientWidth * scale);
    canvas.height = Math.round(canvas.clientHeight * scale);
    ctx.scale(canvas.width / (right - left + 24), canvas.height / (bottom - top + 26));
    ctx.translate(12 - left, 13 - top);
    ctx.strokeStyle = color;
    ctx.lineJoin = "round";
    for (const { path, alpha, weight } of strokes) {
      ctx.globalAlpha = alpha;
      ctx.lineWidth = weight;
      ctx.stroke(path);
    }
  }).observe(canvas);
})();
