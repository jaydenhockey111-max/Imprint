// Software ink rasterizer for strand artwork (FLOW). Pure TypeScript: no DOM, runs in a Worker or Node.
// Strands deposit "ink" into a float buffer per colour channel. The buffer is tone-mapped like real
// translucent pigment (Beer–Lambert): one full layer gives exactly the strand's colour, overlaps go deeper.
// On dark grounds the same law runs in inverted space, so strands behave like light instead of ink.
// Because every operation is plain IEEE arithmetic, the result is the same on any JavaScript engine
// for the same canvas size (Math.exp/sin/cos may differ in the last bit between engines; we have not
// tested other engines).

export interface StrandSet {
  w: number; // scene width in units
  h: number;
  ground: [number, number, number]; // 0..1 sRGB
  dark: boolean;
  /** Flattened points of every strand, in units. */
  pts: Float32Array;
  /** Start index (in points, not floats) of each strand; length = count + 1. */
  start: Uint32Array;
  /** Per strand: opacity (0..1 coverage of one hair-fine pass). */
  alpha: Float32Array;
  /** Per strand: width in units. */
  width: Float32Array;
  /** Per strand: absorbance (light ground) or emission (dark ground), 3 per strand. */
  absorb: Float32Array;
  /** Per strand: playback order key 0..1 (time in the recording). */
  order: Float32Array;
  /** Sheen: light direction (radians) and strength 0..1. */
  sheen: { angle: number; amount: number };
  /** Grain amplitude in 1/255 units. */
  grain: number;
}

/** Absorbance for a strand colour so that one opaque pass reproduces that colour on the ground. */
export function absorbanceFor(color: [number, number, number], ground: [number, number, number], dark: boolean): [number, number, number] {
  return color.map((c0, i) => {
    const c = srgbToLin(c0), g = srgbToLin(ground[i]);
    const r = dark ? (1 - c) / Math.max(0.02, 1 - g) : c / Math.max(0.02, g);
    return Math.max(0.03, -Math.log(Math.min(0.98, Math.max(0.004, r))));
  }) as [number, number, number];
}

export function hexToUnit(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const srgbToLin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

/**
 * Accumulates strands for one horizontal band of the output image (rows y0..y1), so very large
 * exports can be produced band by band within a fixed memory budget.
 */
export class InkBuffer {
  readonly acc: Float32Array;
  readonly W: number; readonly H: number; readonly y0: number; readonly y1: number;
  constructor(W: number, H: number, y0: number, y1: number) {
    this.W = W; this.H = H; this.y0 = y0; this.y1 = y1;
    this.acc = new Float32Array(W * (y1 - y0) * 3);
  }

  /** Deposit strands [from, to) of the set, ordered by `index` if given. */
  deposit(set: StrandSet, from = 0, to = set.alpha.length, index?: Uint32Array) {
    const { W, y0, y1, acc } = this;
    const scale = W / set.w;
    const pts = set.pts;
    const rows = y1 - y0;
    const sa = set.sheen.angle, sk = set.sheen.amount;
    const cS = Math.cos(sa), sS = Math.sin(sa);
    const yLo = y0 / scale - 0.01, yHi = y1 / scale + 0.01;
    for (let q = from; q < to; q++) {
      const s = index ? index[q] : q;
      const a0 = set.start[s], a1 = set.start[s + 1];
      if (a1 - a0 < 2) continue;
      // quick vertical reject
      let mn = Infinity, mx = -Infinity;
      for (let i = a0; i < a1; i += 4) { const y = pts[i * 2 + 1]; if (y < mn) mn = y; if (y > mx) mx = y; }
      const ly = pts[(a1 - 1) * 2 + 1];
      if (ly < mn) mn = ly; if (ly > mx) mx = ly;
      if (mx < yLo - set.width[s] || mn > yHi + set.width[s]) continue;
      const wpx = set.width[s] * scale;
      const k = wpx > 1.35 ? Math.min(6, Math.round(wpx)) : 1;
      const amp = set.alpha[s] * (k === 1 ? Math.min(1, wpx) : wpx / k);
      const A0 = set.absorb[s * 3] * amp, A1 = set.absorb[s * 3 + 1] * amp, A2 = set.absorb[s * 3 + 2] * amp;
      const n = a1 - a0;
      for (let i = a0; i < a1 - 1; i++) {
        const xa = pts[i * 2] * scale, ya = pts[i * 2 + 1] * scale - y0;
        const xb = pts[i * 2 + 2] * scale, yb = pts[i * 2 + 3] * scale - y0;
        if ((ya < -4 && yb < -4) || (ya > rows + 4 && yb > rows + 4)) continue;
        const dx = xb - xa, dy = yb - ya;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 1e-6) continue;
        const tx = dx / len, ty = dy / len;
        // anisotropic sheen (like light across silk): strands aligned with the light read lighter
        const c = tx * cS + ty * sS;
        const sh = 1 - sk * c * c;
        // taper both ends of every strand
        const u = (i - a0) / (n - 1);
        const taper = Math.min(1, u * 9, (1 - u) * 9);
        const m = sh * (0.25 + 0.75 * taper);
        const steps = Math.max(1, Math.ceil(len / 0.7));
        const wgt = (len / steps) * m;
        const r0 = A0 * wgt, r1 = A1 * wgt, r2 = A2 * wgt;
        const nx = -ty, ny = tx;
        for (let j = 0; j < steps; j++) {
          const f = (j + 0.5) / steps;
          const cx = xa + dx * f, cy = ya + dy * f;
          for (let o = 0; o < k; o++) {
            const off = k === 1 ? 0 : o - (k - 1) / 2;
            splat(acc, W, rows, cx + nx * off - 0.5, cy + ny * off - 0.5, r0, r1, r2);
          }
        }
      }
    }
  }

  /** Tone-map into RGBA bytes (rows y0..y1). */
  toRGBA(set: StrandSet, gain = 1, out?: Uint8ClampedArray): Uint8ClampedArray {
    const { W, y0, y1, acc } = this;
    const rows = y1 - y0;
    const o = out ?? new Uint8ClampedArray(W * rows * 4);
    const [g0, g1, g2] = set.ground;
    const dark = set.dark;
    // Work in linear light so overlaps blend the way pigment and light do
    const G = [srgbToLin(g0), srgbToLin(g1), srgbToLin(g2)];
    const enc = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
    // A small lookup keeps the transfer function cheap at print sizes
    const LUT = new Float32Array(4097);
    for (let i = 0; i <= 4096; i++) LUT[i] = enc(i / 4096) * 255;
    const lut = (v: number) => LUT[(v <= 0 ? 0 : v >= 1 ? 1 : v) * 4096 | 0];
    const grain = set.grain;
    const knee = dark ? 0.12 : 0.3;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < W; x++) {
        const p = (y * W + x) * 3, q = (y * W + x) * 4;
        // gamma-space absorbance mapped through linear light
        // soft knee: dense passages deepen without collapsing into flat black (or blown-out white)
        const a0 = acc[p] * gain, a1 = acc[p + 1] * gain, a2 = acc[p + 2] * gain;
        const e0 = Math.exp(-a0 / (1 + knee * a0)), e1 = Math.exp(-a1 / (1 + knee * a1)), e2 = Math.exp(-a2 / (1 + knee * a2));
        let r: number, g: number, b: number;
        if (!dark) { r = lut(G[0] * e0); g = lut(G[1] * e1); b = lut(G[2] * e2); }
        else { r = lut(1 - (1 - G[0]) * e0); g = lut(1 - (1 - G[1]) * e1); b = lut(1 - (1 - G[2]) * e2); }
        if (grain > 0) {
          // deterministic paper grain tied to the pixel position (breaks up banding in soft gradients)
          let hsh = Math.imul((x + 1) * 374761393 + (y + y0 + 1) * 668265263, 1274126177);
          hsh ^= hsh >>> 13;
          const n = ((hsh & 1023) / 1023 - 0.5) * grain;
          r += n; g += n; b += n;
        }
        o[q] = r; o[q + 1] = g; o[q + 2] = b; o[q + 3] = 255;
      }
    }
    return o;
  }
}

function splat(acc: Float32Array, W: number, H: number, x: number, y: number, a: number, b: number, c: number) {
  const ix = Math.floor(x), iy = Math.floor(y);
  if (ix < -1 || iy < -1 || ix >= W || iy >= H) return;
  const fx = x - ix, fy = y - iy;
  const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
  if (iy >= 0) {
    if (ix >= 0) { const p = (iy * W + ix) * 3; acc[p] += a * w00; acc[p + 1] += b * w00; acc[p + 2] += c * w00; }
    if (ix + 1 < W) { const p = (iy * W + ix + 1) * 3; acc[p] += a * w10; acc[p + 1] += b * w10; acc[p + 2] += c * w10; }
  }
  if (iy + 1 < H) {
    if (ix >= 0) { const p = ((iy + 1) * W + ix) * 3; acc[p] += a * w01; acc[p + 1] += b * w01; acc[p + 2] += c * w01; }
    if (ix + 1 < W) { const p = ((iy + 1) * W + ix + 1) * 3; acc[p] += a * w11; acc[p + 1] += b * w11; acc[p + 2] += c * w11; }
  }
}

/** Render a whole strand set to RGBA in bands of `bandRows` rows (bounded memory). */
export function rasterize(set: StrandSet, W: number, H: number, opts: { bandRows?: number; gain?: number } = {}): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4);
  const band = opts.bandRows ?? H;
  for (let y0 = 0; y0 < H; y0 += band) {
    const y1 = Math.min(H, y0 + band);
    const buf = new InkBuffer(W, H, y0, y1);
    buf.deposit(set);
    buf.toRGBA(set, opts.gain ?? 1, out.subarray(y0 * W * 4, y1 * W * 4));
  }
  return out;
}
