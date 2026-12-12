// image@1. Pure statistics on an already downscaled sRGB image, never on encoded bytes.
import { InputError } from './errors.ts';

const q = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 255) / 255;
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hex = (c: number) => Math.round(c).toString(16).padStart(2, '0');
const zeros = (n: number) => new Array<number>(n).fill(0);

function check(signal?: AbortSignal) {
  if (signal?.aborted) throw new InputError('cancelled', 'Analysis stopped.');
}

// Deterministic farthest-first initialisation in OKLab followed by Lloyd iterations.
// Output the mean sRGB ink of each cluster, so every ink is in gamut.
function inks(lab: Float64Array, rgb: Uint8ClampedArray, signal?: AbortSignal) {
  const n = lab.length / 3;
  const centres = new Float64Array(15);
  const labels = new Uint8Array(n);
  const counts = zeros(5);
  const sums = new Float64Array(15);
  for (let step = 0, next = 0; step < 11; step++) {
    check(signal);
    if (step < 5) centres.set(lab.subarray(next, next + 3), step * 3);
    let largest = -1;
    sums.fill(0);
    counts.fill(0);
    for (let i = 0; i < n; i++) {
      const p = i * 3;
      let best = Infinity,
        label = 0;
      for (let k = 0; k <= Math.min(step, 4); k++) {
        const a = k * 3;
        const d =
          (lab[p] - centres[a]) ** 2 + (lab[p + 1] - centres[a + 1]) ** 2 + (lab[p + 2] - centres[a + 2]) ** 2;
        if (d < best) {
          best = d;
          label = k;
        }
      }
      if (best > largest) {
        largest = best;
        next = p;
      }
      labels[i] = label;
      counts[label]++;
      for (let c = 0; c < 3; c++) sums[label * 3 + c] += lab[p + c];
    }
    if (step >= 4)
      counts.forEach((count, k) => {
        if (count) for (let c = 0; c < 3; c++) centres[k * 3 + c] = sums[k * 3 + c] / count;
      });
  }
  sums.fill(0);
  labels.forEach((label, i) => {
    for (let c = 0; c < 3; c++) sums[label * 3 + c] += rgb[i * 3 + c];
  });
  return counts
    .map((count, k) => ({
      share: q(count / n),
      hex: '#' + [0, 1, 2].map((c) => hex(count ? sums[k * 3 + c] / count : rgb[c])).join(''),
    }))
    .sort((a, b) => b.share - a.share);
}

export function imageStats(rgba: Uint8ClampedArray, width: number, height: number, signal?: AbortSignal) {
  check(signal);
  const n = width * height;
  if (![width, height].every((d) => Number.isInteger(d) && d > 0 && d <= 256) || rgba.length !== n * 4) {
    throw new InputError('corrupt', 'Expected a complete image sample up to 256 pixels per side.');
  }
  const lab = new Float64Array(3 * n);
  const rgb = new Uint8ClampedArray(3 * n);
  const levels = zeros(64);
  let sum = 0,
    square = 0,
    chroma = 0,
    shadows = 0,
    highlights = 0;
  for (let i = 0; i < n; i++) {
    const p = 3 * i,
      alpha = rgba[4 * i + 3] / 255;
    // A fixed paper precedes palette choice. Fully transparent colours have no effect.
    for (let c = 0; c < 3; c++) rgb[p + c] = rgba[i * 4 + c] * alpha + [243, 239, 230][c] * (1 - alpha);
    const r = linear(rgb[p] / 255),
      g = linear(rgb[p + 1] / 255),
      b = linear(rgb[p + 2] / 255);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = (lab[p] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s);
    lab[p + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    lab[p + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    chroma += Math.hypot(lab[p + 1], lab[p + 2]);
    sum += L;
    square += L * L;
    if (L < 0.35) shadows++;
    if (L > 0.8) highlights++;
    levels[Math.min(63, Math.floor(64 * L))]++;
  }

  const orientation = zeros(16),
    cells = zeros(96 * 16),
    counts = zeros(96 * 16);
  const energy = new Float64Array(n);
  const at = (x: number, y: number) =>
    lab[3 * (Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x)))];
  let total = 0,
    mass = 0,
    mx = 0,
    my = 0;
  for (let y = 0; y < height; y++) {
    check(signal);
    for (let x = 0; x < width; x++) {
      const tl = at(x - 1, y - 1),
        tr = at(x + 1, y - 1),
        bl = at(x - 1, y + 1),
        br = at(x + 1, y + 1);
      const dx = tr + br - tl - bl + 2 * (at(x + 1, y) - at(x - 1, y));
      const dy = bl + br - tl - tr + 2 * (at(x, y + 1) - at(x, y - 1));
      const i = y * width + x;
      const e = (energy[i] = Math.hypot(dx, dy) / 4);
      total += e;
      const w = e * at(x, y);
      mass += w;
      mx += ((x + 0.5) / width) * w;
      my += ((y + 0.5) / height) * w;
      // Tangent modulo pi, not the gradient normal. Horizontal = 0, vertical = .5.
      orientation[(Math.round((Math.atan2(dy, dx) * 16) / Math.PI) + 24) % 16] += e;
      const cell = Math.floor((x * 96) / width) * 16 + Math.floor((y * 16) / height);
      cells[cell] += e;
      counts[cell]++;
    }
  }
  // Nearest neighbour where the image has fewer pixels than the 96 x 16 field.
  const field = cells.map((v, i) =>
    counts[i]
      ? v / counts[i]
      : energy[
          Math.floor((((i % 16) + 0.5) * height) / 16) * width +
            Math.floor(((Math.floor(i / 16) + 0.5) * width) / 96)
        ]
  );
  const columns = zeros(96).map((_, x) => field.slice(x * 16, x * 16 + 16).reduce((a, b) => a + b));
  const peak = Math.max(...orientation),
    fieldMax = Math.max(0.02, ...field),
    colMax = Math.max(0.02, ...columns);
  const threshold = Math.max(0.04, (total / n) * 0.8);
  const entropy = levels.reduce((a, v) => (v ? a - (v / n) * Math.log2(v / n) : a), 0);
  return {
    palette: inks(lab, rgb, signal),
    lightness: q(sum / n),
    contrast: q(Math.sqrt(Math.max(0, square / n - (sum / n) ** 2))),
    saturation: q(chroma / n),
    shadowShare: q(shadows / n),
    highlightShare: q(highlights / n),
    edgeDensity: q(energy.reduce((a, v) => a + Number(v > threshold), 0) / n),
    orientation: orientation.map((v) => q(v / (total || 1))),
    dominantAxis: q(orientation.indexOf(peak) / 16),
    axisStrength: q(peak / (total || 1)),
    uniformity: q(1 - entropy / 6),
    balance: { x: q(mass ? mx / mass : 0.5), y: q(mass ? my / mass : 0.5) },
    field: field.map((v) => q(v / fieldMax)),
    columnEnergy: columns.map((v) => q(v / colMax)),
    warnings: Math.min(width, height) < 32 ? ['Very small image sample. Fine detail may be lost.'] : [],
  };
}
