// MATTER — "Cast Sound".
// A recording turned into a single sculpted object, read from top to bottom as time.
// The amplitude envelope swells and narrows the body; four spectral band groups raise lobes and flutes
// of increasing fineness, changing along the form as the sound changes; onsets cut growth rings; a steady
// pulse twists the flutes into a helix; noisy recordings leave a granular skin. Concave areas collect a
// darker glaze. Geometry is pure data, so it is deterministic and testable without a GPU.

import type { ImprintConfig } from '../config.ts';
import { num, rngSeed, str } from '../config.ts';
import { createRng } from '../prng.ts';
import { createNoise } from '../noise.ts';
import { getPalette } from '../palettes.ts';
import { BAND_COUNT, SPECTRO_TIME } from '../features/analyze.ts';

export type MatterForm = 'ribbon' | 'ring' | 'stone' | 'vessel';
export interface MatterScene {
  kind: 'matter';
  form: MatterForm;
  positions: Float32Array;
  indices: Uint32Array;
  pool: Float32Array; // 0..1 per vertex: how much darker glaze collects there
  U: number; V: number;
  ground: string;
  material: ReturnType<typeof getPalette>['material'];
  dark: boolean;
  view: { yaw: number; pitch: number; lightAz: number; lightEl: number };
  bounds: { minY: number; maxY: number; maxR: number };
  stats: { vertices: number; triangles: number; rings: number };
}

export const MATTER_DEFAULTS = { form: 'ribbon' as MatterForm, sculpt: 1, detail: 1, twist: 1 };

export function generateMatter(cfg: ImprintConfig, quality: 'full' | 'preview' = 'full'): MatterScene {
  const f = cfg.features;
  const p = cfg.params;
  const pal = getPalette(cfg.palette, cfg.params.inks);
  const rng = createRng(rngSeed(cfg, 'matter'));
  const noise = createNoise(rng.fork('noise'));
  const form = str<MatterForm>(p, 'form', 'ribbon');
  const sculpt = num(p, 'sculpt', 1);
  const detail = num(p, 'detail', 1);
  const twistK = num(p, 'twist', 1);

  const U = quality === 'full' ? 288 : 128;
  const V = quality === 'full' ? 220 : 100;

  // Smoothed envelope
  const env = (t: number) => {
    const E = f.envelope;
    const x = Math.min(0.9999, Math.max(0, t)) * (E.length - 1);
    const i = Math.floor(x), fr = x - i;
    let s = 0, c = 0;
    for (let k = -3; k <= 3; k++) {
      const j = Math.min(E.length - 1, Math.max(0, i + k));
      const j2 = Math.min(E.length - 1, j + 1);
      const wk = 4 - Math.abs(k);
      s += (E[j] * (1 - fr) + E[j2] * fr) * wk; c += wk;
    }
    return s / c;
  };
  // Band-group energy over time (smoothed across 3 slices)
  const group = (t: number, g: number) => {
    const ti = Math.min(SPECTRO_TIME - 1, Math.max(0, Math.round(t * (SPECTRO_TIME - 1))));
    let s = 0, c = 0;
    for (let d = -2; d <= 2; d++) {
      const row = f.spectro[Math.min(SPECTRO_TIME - 1, Math.max(0, ti + d))];
      for (let b = g * 4; b < g * 4 + 4 && b < BAND_COUNT; b++) { s += row[b] * (3 - Math.abs(d)); c += 3 - Math.abs(d); }
    }
    return s / c;
  };
  const gWeight = [0, 1, 2, 3].map((g) => f.bands.slice(g * 4, g * 4 + 4).reduce((a, b) => a + b, 0) / 4);
  const gMax = Math.max(1e-3, ...gWeight);
  const K = [3, 5, 9, 16].map((k, g) => Math.round(k * (g >= 2 ? detail : 1)));
  const phase = K.map(() => rng.range(0, Math.PI * 2));
  const twistSign = rng.chance(0.5) ? 1 : -1;
  const twist = twistK * twistSign * (f.tempo > 0 ? Math.min(1.6, f.tempo / 100) * f.tempoConfidence * Math.PI : f.flux * 0.6);

  // Strongest onsets become growth rings
  const onsets = [...f.onsets].sort((a, b) => env(b) - env(a)).slice(0, 40);
  const elong = rng.range(1.05, 1.3) + (form === 'vessel' ? 0.35 : 0);
  const quietBody = 1 - f.silence * 0.4;

  if (form === 'ribbon') return ribbonForm();

  // A pleated ribbon swept through space. Path from the band balance and rhythm, width from loudness,
  // twist from brightness changes and pulse, pleats from high-frequency energy, folds at onsets.
  function ribbonForm(): MatterScene {
    const UW = quality === 'full' ? 40 : 20;
    const VL = quality === 'full' ? 700 : 300;
    const low = Math.pow(gWeight[0] / gMax, 0.8), mid = Math.pow((gWeight[1] + gWeight[2]) / 2 / gMax, 0.8), high = Math.pow(gWeight[3] / gMax, 0.8);
    const rhythm = Math.min(1, f.onsetRate / 5);
    const n = 2 + Math.round(2 * rhythm);
    // matter@2: the path's phases come from the sound (brightness, pitch, band balance), the seed only nudges them
    const TAU = Math.PI * 2;
    const ph = [f.centroid * TAU, f.pitch * TAU + mid * 3, low * 4 + f.dynamics * 2, high * 5 + f.flatness * 3, f.loudness * TAU].map((v) => v + rng.range(-0.35, 0.35));
    // longer recordings with fewer pauses close more of the loop
    const sweep = 0.68 + 0.22 * (1 - f.silence) * Math.min(1, f.duration / 20) + rng.range(-0.02, 0.02);
    // onsets become creases: the ribbon pinches and lifts at each strong attack
    const creaseAt = [...f.onsets].map((o) => ({ o, e: env(o) })).sort((a, b) => b.e - a.e).slice(0, 14);
    const crease = (t: number) => { let c = 0; for (const k of creaseAt) { const d = (t - k.o) / 0.009; if (d > -3 && d < 3) c += Math.exp(-d * d) * k.e; } return Math.min(1, c); };
    const A = 1, B = 0.18 + 0.3 * mid, C = 0.35 + 0.35 * low, D = 0.12 + 0.2 * high;
    const path = (t: number): [number, number, number] => {
      const u = 2 * Math.PI * t * sweep;
      return [
        A * Math.sin(u + ph[0]) + B * Math.sin(n * u + ph[1]),
        C * Math.sin(u * 2 + ph[2]) + D * Math.cos(n * u + ph[3]),
        A * Math.cos(u + ph[0]) + B * Math.cos(n * u + ph[1]),
      ];
    };
    // Centroid over time for twist
    const cent = (t: number) => { const row = f.spectro[Math.min(SPECTRO_TIME - 1, Math.floor(t * SPECTRO_TIME))]; let a = 0, w = 0; row.forEach((v, b) => { a += v * v * b; w += v * v; }); return w > 0 ? a / w / (BAND_COUNT - 1) : 0.5; };
    let cMean = 0; for (let k = 0; k < 64; k++) cMean += cent(k / 64) / 64;
    // Frames by parallel transport
    const P: [number, number, number][] = [], T: number[][] = [], N: number[][] = [];
    for (let j = 0; j <= VL; j++) P.push(path(j / VL));
    for (let j = 0; j <= VL; j++) {
      const a = P[Math.max(0, j - 1)], b = P[Math.min(VL, j + 1)];
      const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const m = Math.hypot(t[0], t[1], t[2]) || 1;
      T.push([t[0] / m, t[1] / m, t[2] / m]);
    }
    let nrm = [0, 1, 0];
    for (let j = 0; j <= VL; j++) {
      const t = T[j];
      const dp = nrm[0] * t[0] + nrm[1] * t[1] + nrm[2] * t[2];
      nrm = [nrm[0] - dp * t[0], nrm[1] - dp * t[1], nrm[2] - dp * t[2]];
      const m = Math.hypot(nrm[0], nrm[1], nrm[2]) || 1;
      nrm = [nrm[0] / m, nrm[1] / m, nrm[2] / m];
      N.push(nrm);
    }
    const steadyTwist = f.tempo > 0 ? (f.tempo / 60) * f.tempoConfidence * 0.9 * twistSign * twistK : 0;
    const pos = new Float32Array((UW + 1) * (VL + 1) * 3);
    const pl = new Float32Array((UW + 1) * (VL + 1));
    let mnY = Infinity, mxY = -Infinity, mxR = 0;
    let twistAcc = rng.range(0, Math.PI);
    for (let j = 0; j <= VL; j++) {
      const t = j / VL;
      let e = 0; for (let d = -4; d <= 4; d++) e += env(Math.min(1, Math.max(0, t + d * 0.006))) / 9;
      const cap = Math.pow(Math.min(1, t / 0.05, (1 - t) / 0.05), 0.7);
      const cr = crease(t);
      const width = (0.04 + 0.4 * Math.pow(sculpt, 1.6) * Math.pow(e, 1.3 * sculpt)) * cap * (1 - 0.32 * cr);
      twistAcc += ((cent(t) - cMean) * 16 * twistK + steadyTwist * Math.PI * 2 + twistK * 2.2) / VL;
      const tn = T[j], nn = N[j];
      const bn = [tn[1] * nn[2] - tn[2] * nn[1], tn[2] * nn[0] - tn[0] * nn[2], tn[0] * nn[1] - tn[1] * nn[0]];
      const ca = Math.cos(twistAcc), sa = Math.sin(twistAcc);
      const side = [nn[0] * ca + bn[0] * sa, nn[1] * ca + bn[1] * sa, nn[2] * ca + bn[2] * sa];
      const out = [bn[0] * ca - nn[0] * sa, bn[1] * ca - nn[1] * sa, bn[2] * ca - nn[2] * sa];
      const pleatAmp = 0.018 * detail * Math.pow(group(t, 3) * 0.6 + group(t, 2) * 0.4, 1.1);
      const pleats = Math.round((5 + 6 * high) * detail);
      for (let i = 0; i <= UW; i++) {
        const u = i / UW - 0.5;
        const pleat = pleatAmp * Math.sin((u + 0.5) * pleats * Math.PI * 2) * Math.cos(u * Math.PI);
        const curl = 0.18 * width * u * u * 4 * (0.5 + e); // gentle cupping across the width
        // bright, noisy moments frill the outer edges; creases lift a ridge across the width
        const edge = Math.pow(Math.abs(u) * 2, 4);
        const frill = edge * width * 0.07 * (group(t, 3) * 0.7 + f.flatness * 0.5) * Math.sin(t * 150 + u * 2);
        const ridge = 0.05 * sculpt * cr * (1 - 4 * u * u) * width * 4;
        const off = pleat + curl + frill + ridge;
        const k = j * (UW + 1) + i;
        const x = P[j][0] + side[0] * u * width + out[0] * off;
        const y = P[j][1] + side[1] * u * width + out[1] * off;
        const z = P[j][2] + side[2] * u * width + out[2] * off;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        pl[k] = -pleat / (pleatAmp + 1e-4) * 0.5 + Math.abs(u) * 0.3;
        if (y < mnY) mnY = y;
        if (y > mxY) mxY = y;
        mxR = Math.max(mxR, Math.abs(x), Math.abs(z));
      }
    }
    let lo2 = Infinity, hi2 = -Infinity;
    for (const v of pl) { if (v < lo2) lo2 = v; if (v > hi2) hi2 = v; }
    for (let k = 0; k < pl.length; k++) pl[k] = hi2 > lo2 ? Math.pow((pl[k] - lo2) / (hi2 - lo2), 2) * 0.8 : 0;
    const idx = new Uint32Array(UW * VL * 6);
    let m = 0;
    for (let j = 0; j < VL; j++) for (let i = 0; i < UW; i++) {
      const a = j * (UW + 1) + i, b = a + 1, c = a + UW + 1, d2 = c + 1;
      idx[m++] = a; idx[m++] = b; idx[m++] = c;
      idx[m++] = b; idx[m++] = d2; idx[m++] = c;
    }
    return {
      kind: 'matter', form, positions: pos, indices: idx, pool: pl, U: UW, V: VL,
      ground: pal.ground, material: pal.material, dark: pal.dark,
      view: { yaw: rng.range(0, Math.PI * 2), pitch: rng.range(0.18, 0.34), lightAz: rng.range(-1.1, -0.4), lightEl: rng.range(0.8, 1.1) },
      bounds: { minY: mnY, maxY: mxY, maxR: mxR },
      stats: { vertices: (UW + 1) * (VL + 1), triangles: UW * VL * 2, rings: 0 },
    };
  }

  if (form === 'ring') return ringForm();

  // An open ring: the recording travels once around the loop, beginning and end facing across a small gap.
  function ringForm(): MatterScene {
    const UR = quality === 'full' ? 96 : 48; // around the tube
    const VR = quality === 'full' ? 520 : 220; // along time
    const gap = rng.range(0.32, 0.5);
    const a0 = -Math.PI / 2 + gap / 2 + rng.range(-0.5, 0.5) * 0; // gap at the bottom... rotated below
    const gapAt = rng.range(0, Math.PI * 2); // where the gap sits
    const tilt = rng.range(0.3, 0.6); // the ring reclines toward the floor
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    const centroidT = (t: number) => { const row = f.spectro[Math.min(SPECTRO_TIME - 1, Math.floor(t * SPECTRO_TIME))]; let a = 0, w = 0; row.forEach((v, b) => { a += v * v * b; w += v * v; }); return w > 0 ? a / w / (BAND_COUNT - 1) : 0.5; };
    let cMean = 0; for (let k = 0; k < 48; k++) cMean += centroidT(k / 48) / 48;
    const R = 1;
    const turns = Math.max(1, Math.round(Math.abs(twist) * 1.2)) * (twist < 0 ? -1 : 1);
    const pos = new Float32Array((UR + 1) * (VR + 1) * 3);
    const pl = new Float32Array((UR + 1) * (VR + 1));
    let mnY = Infinity, mxY = -Infinity, mxR = 0;
    for (let j = 0; j <= VR; j++) {
      const t = j / VR;
      const alpha = gapAt + gap / 2 + t * (Math.PI * 2 - gap);
      // phrase-level swell: the envelope averaged over ~8% of the duration
      let e = 0; for (let d = -6; d <= 6; d++) e += env(Math.min(1, Math.max(0, t + d * 0.007))) / 13;
      const cap = Math.pow(Math.min(1, t / 0.035, (1 - t) / 0.035), 0.5);
      let pinch = 0;
      for (const o of onsets) { const d = (t - o) / 0.012; if (Math.abs(d) < 3) pinch = Math.max(pinch, Math.exp(-d * d) * env(o)); }
      const tube = (0.05 + 0.25 * sculpt * Math.pow(e, 1.5)) * cap * (1 - 0.04 * pinch);
      // pitch/brightness bends the path outward and inward, so the loop is a gesture rather than a circle
      let cs = 0; for (let d = -3; d <= 3; d++) cs += centroidT(Math.min(1, Math.max(0, t + d * 0.01))) / 7;
      const Rt = R * (1 + 0.32 * (cs - cMean));
      let crease = 0;
      for (const o of onsets) {
        const d = (t - o) / 0.0045;
        if (Math.abs(d) < 4) crease += 0; // ring form: onsets become waists below, not cuts
      }
      const gAmp = [0, 1, 2, 3].map((g) => 0.11 * sculpt * Math.pow(group(t, g), 1.5) * Math.pow(gWeight[g] / gMax, 0.8) * (g === 3 ? 0.12 : g === 2 ? 0.3 : g === 1 ? 0.7 : 1));
      const KR = [2, 3, 6, 11];
      const rot = turns * Math.PI * 2 * t;
      const cxp = Math.cos(alpha) * Rt, cyp = Math.sin(alpha) * Rt;
      for (let i = 0; i <= UR; i++) {
        const phi = (i / UR) * Math.PI * 2;
        let d = 0;
        for (let g = 0; g < 4; g++) d += gAmp[g] * Math.sin(KR[g] * (phi + rot) + phase[g]);
        const nx = Math.cos(alpha), ny = Math.sin(alpha);
        const cp = Math.cos(phi), sp = Math.sin(phi);
        const grain = f.flatness * 0.03 * sculpt * noise.n3(cxp * 6 + cp * 2, cyp * 6 + sp * 2, t * 9);
        const r = Math.max(0.002, tube * (1 + d + grain) - crease * cap);
        const k = j * (UR + 1) + i;
        const x = cxp + r * cp * nx, y0r = cyp + r * cp * ny, z0r = r * sp;
        const y = y0r * ct - z0r * st, z = y0r * st + z0r * ct;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        pl[k] = d + grain - crease * 6;
        if (y < mnY) mnY = y;
        if (y > mxY) mxY = y;
        mxR = Math.max(mxR, Math.abs(x), Math.abs(z));
      }
    }
    let lo2 = Infinity, hi2 = -Infinity;
    for (const v of pl) { if (v < lo2) lo2 = v; if (v > hi2) hi2 = v; }
    for (let k = 0; k < pl.length; k++) pl[k] = hi2 > lo2 ? Math.pow(1 - (pl[k] - lo2) / (hi2 - lo2), 2.4) : 0;
    const idx = new Uint32Array(UR * VR * 6);
    let m = 0;
    for (let j = 0; j < VR; j++) for (let i = 0; i < UR; i++) {
      const a = j * (UR + 1) + i, b = a + 1, c = a + UR + 1, d2 = c + 1;
      idx[m++] = a; idx[m++] = b; idx[m++] = c;
      idx[m++] = b; idx[m++] = d2; idx[m++] = c;
    }
    void a0;
    return {
      kind: 'matter', form, positions: pos, indices: idx, pool: pl, U: UR, V: VR,
      ground: pal.ground, material: pal.material, dark: pal.dark,
      view: { yaw: rng.range(-0.6, 0.6), pitch: rng.range(0.22, 0.4), lightAz: rng.range(-1.1, -0.4), lightEl: rng.range(0.75, 1.05) },
      bounds: { minY: mnY, maxY: mxY, maxR: mxR },
      stats: { vertices: (UR + 1) * (VR + 1), triangles: UR * VR * 2, rings: onsets.length },
    };
  }

  const positions = new Float32Array((U + 1) * (V + 1) * 3);
  const pool = new Float32Array((U + 1) * (V + 1));
  const radii = new Float32Array((U + 1) * (V + 1));
  let minY = Infinity, maxY = -Infinity, maxR = 0;

  for (let j = 0; j <= V; j++) {
    const t = j / V; // time: 0 top .. 1 bottom
    const theta = t * Math.PI;
    let prof: number, y: number;
    if (form === 'stone') {
      prof = Math.pow(Math.sin(theta), 0.82);
      y = Math.cos(theta) * elong;
    } else {
      const cap = Math.pow(Math.sin(theta), 0.18);
      prof = cap * (0.42 + 0.58 * Math.pow(Math.sin(theta * 0.92 + 0.12), 1.4));
      y = (1 - 2 * t) * elong;
    }
    const e = env(t);
    const swell = (0.78 + 0.34 * sculpt * e) * quietBody;
    let ring = 0;
    for (const o of onsets) {
      const d = (t - o) / 0.007;
      if (Math.abs(d) < 4) ring += Math.exp(-d * d) * (0.012 + 0.03 * env(o)) * sculpt;
    }
    const fade = Math.pow(Math.sin(theta), 0.6);
    const gAmp = [0, 1, 2, 3].map((g) => 0.05 * sculpt * Math.pow(group(t, g), 1.6) * Math.pow(gWeight[g] / gMax, 0.8) * (g === 3 ? 0.55 : 1));
    for (let i = 0; i <= U; i++) {
      const u = (i / U) * Math.PI * 2;
      let d = 0;
      for (let g = 0; g < 4; g++) d += gAmp[g] * Math.sin(K[g] * (u + twist * t) + phase[g]);
      const cu = Math.cos(u), su = Math.sin(u);
      const grain = f.flatness * 0.014 * sculpt * noise.n3(cu * 9, y * 9, su * 9);
      const r = prof * (swell + (d + grain) * fade) - ring * fade;
      const k = j * (U + 1) + i;
      positions[k * 3] = cu * r;
      positions[k * 3 + 1] = y;
      positions[k * 3 + 2] = su * r;
      radii[k] = r;
      pool[k] = d + grain - ring * 1.4; // signed relief (smaller = deeper)
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (r > maxR) maxR = r;
    }
  }
  // Normalize relief into a pooling factor: deepest 0..1
  let lo = Infinity, hi = -Infinity;
  for (const v of pool) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let k = 0; k < pool.length; k++) pool[k] = hi > lo ? Math.pow(1 - (pool[k] - lo) / (hi - lo), 2.2) : 0;

  const indices = new Uint32Array(U * V * 6);
  let n = 0;
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
    const a = j * (U + 1) + i, b = a + 1, c = a + U + 1, d = c + 1;
    indices[n++] = a; indices[n++] = c; indices[n++] = b;
    indices[n++] = b; indices[n++] = c; indices[n++] = d;
  }

  return {
    kind: 'matter', form, positions, indices, pool, U, V,
    ground: pal.ground, material: pal.material, dark: pal.dark,
    view: { yaw: rng.range(0, Math.PI * 2), pitch: rng.range(0.08, 0.26), lightAz: rng.range(-1.1, -0.4), lightEl: rng.range(0.7, 1.05) },
    bounds: { minY, maxY, maxR },
    stats: { vertices: (U + 1) * (V + 1), triangles: U * V * 2, rings: onsets.length },
  };
}
