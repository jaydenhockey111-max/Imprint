// FLOW v2 — "Silk Current".
// The recording is laid along one long gesture (the spine) that sweeps across the sheet: distance
// along the spine is time, the side-to-side position across it is pitch (low bands on one side,
// high on the other). Thousands of hair-fine translucent strands are seeded where the recording has
// energy and traced through a field that the recording shapes: loudness widens the current, spectral
// flux and noisiness fray it, onsets open vortices at their moment. Ink accumulates like pigment,
// so dense passages go deep and quiet ones stay as breath.
// Three rendering styles share the field: 'silk' (long fibres), 'tress' (a braided bundle) and
// 'vapour' (short grains, like smoke). Geometry is in units (shorter side = 1).

import type { ImprintConfig } from '../config.ts';
import { num, rngSeed, str } from '../config.ts';
import { createRng, type Rng } from '../prng.ts';
import { createNoise, type Noise } from '../noise.ts';
import { getPalette, type Palette } from '../palettes.ts';
import { BAND_COUNT, SPECTRO_TIME, type AudioFeatures } from '../features/analyze.ts';
import { absorbanceFor, hexToUnit, type StrandSet } from '../raster.ts';

export type FlowStyle = 'silk' | 'tress' | 'vapour';
export type FlowTrace = 'none' | 'engraved';

export const FLOW2_DEFAULTS = { style: 'silk' as FlowStyle, density: 1, flow: 1, weight: 1, length: 1, margin: 0.07, air: 0.5, sheen: 0.6, trace: 'none' as FlowTrace };

export interface FlowScene2 extends StrandSet {
  kind: 'flow2';
  style: FlowStyle;
  /** Spine samples (x, y) in units and the half-width there: for the transformation and the waveform layer. */
  spine: { pts: Float32Array; half: Float32Array };
  focus: { x: number; y: number };
  stats: { strands: number; points: number; vortices: number };
}

export function flowUnits(aspect: number) {
  return aspect >= 1 ? { w: aspect, h: 1 } : { w: 1, h: 1 / aspect };
}

// ---------- audio helpers ----------
function audioLookups(f: AudioFeatures) {
  const E = f.envelope;
  const sm = E.map((_, i) => {
    let s = 0, c = 0;
    for (let k = -2; k <= 2; k++) { const j = i + k; if (j < 0 || j >= E.length) continue; const wk = 3 - Math.abs(k); s += E[j] * wk; c += wk; }
    return s / c;
  });
  const env = (t: number) => {
    const x = Math.min(0.99999, Math.max(0, t)) * (sm.length - 1);
    const i = Math.floor(x), fr = x - i;
    return sm[i] * (1 - fr) + sm[Math.min(sm.length - 1, i + 1)] * fr;
  };
  const bandPeak = Array.from({ length: BAND_COUNT }, (_, b) => Math.max(...f.spectro.map((r) => r[b])));
  let bLo = 0, bHi = BAND_COUNT - 1;
  while (bLo < BAND_COUNT - 4 && bandPeak[bLo] < 0.45) bLo++;
  while (bHi > bLo + 3 && bandPeak[bHi] < 0.45) bHi--;
  /** spectral energy at time t (0..1) and normalized band position v (0 = lowest active band, 1 = highest) */
  const spec = (t: number, v: number) => {
    const bb = bLo + Math.min(1, Math.max(0, v)) * (bHi - bLo);
    const tx = Math.min(SPECTRO_TIME - 1.001, Math.max(0, t * SPECTRO_TIME - 0.5));
    const ti = Math.floor(tx), ft = tx - ti;
    const b = Math.min(BAND_COUNT - 2, Math.floor(bb)), fr = bb - b;
    const r0 = f.spectro[ti], r1 = f.spectro[ti + 1];
    return (r0[b] * (1 - fr) + r0[b + 1] * fr) * (1 - ft) + (r1[b] * (1 - fr) + r1[b + 1] * fr) * ft;
  };
  // spectral flux over time: how fast the timbre changes (drives fraying)
  const fluxT = f.spectro.map((row, i) => {
    if (i === 0) return 0;
    let s = 0; const p = f.spectro[i - 1];
    for (let b = 0; b < BAND_COUNT; b++) s += Math.abs(row[b] - p[b]);
    return s / BAND_COUNT;
  });
  const fmax = Math.max(1e-3, ...fluxT);
  const flux = (t: number) => fluxT[Math.min(SPECTRO_TIME - 1, Math.max(0, Math.floor(t * SPECTRO_TIME)))] / fmax;
  const centroidAt = (t: number) => {
    const row = f.spectro[Math.min(SPECTRO_TIME - 1, Math.max(0, Math.floor(t * SPECTRO_TIME)))];
    let s = 0, sw = 0;
    for (let b = bLo; b <= bHi; b++) { const w = row[b] * row[b]; s += w * (b - bLo); sw += w; }
    return sw > 0 ? s / sw / Math.max(1, bHi - bLo) : 0.5;
  };
  return { env, spec, flux, centroidAt };
}

// ---------- spine: the gesture the recording is laid along ----------
export type FlowGesture = 'auto' | 'sweep' | 'wave' | 'arc';
const GESTURE_SHAPE: Record<FlowGesture, number> = { auto: -1, sweep: 0, wave: 1, arc: 2 };

function buildSpine(rng: Rng, w: number, h: number, margin: number, N: number, region: [number, number, number, number] = [0, 0, 1, 1], gesture: FlowGesture = 'auto', bend = 1, direction = NaN) {
  // 5 control points along a seeded direction, wandering to either side of it: a sweep, an S or an arc
  const ctrl: [number, number][] = [];
  const k = 5;
  const randomAngle = rng.range(0, Math.PI);
  const theta = Number.isFinite(direction) ? direction : randomAngle;
  const dx = Math.cos(theta), dy = Math.sin(theta);
  // The seeded draws always happen, so a gesture override never shifts the rest of the stream.
  const seededShape = rng.int(0, 2); // 0 sweep, 1 S-curve, 2 arc
  const shape = GESTURE_SHAPE[gesture] >= 0 ? GESTURE_SHAPE[gesture] : seededShape;
  const amp = rng.range(0.18, 0.42) * bend;
  const ph = rng.range(0, Math.PI * 2);
  for (let i = 0; i < k; i++) {
    const u = i / (k - 1) - 0.5;
    const side = shape === 0 ? Math.sin(u * 2.2 + ph) * amp * 0.6 : shape === 1 ? Math.sin(u * Math.PI * 2 + ph * 0.2) * amp : (0.25 - u * u) * amp * 3;
    ctrl.push([u * dx - side * dy + rng.gauss() * 0.04, u * dy + side * dx + rng.gauss() * 0.04]);
  }
  // Catmull–Rom through the control points
  const raw: [number, number][] = [];
  const P = [ctrl[0].map((v, i) => 2 * v - ctrl[1][i]) as [number, number], ...ctrl, ctrl[k - 1].map((v, i) => 2 * v - ctrl[k - 2][i]) as [number, number]];
  for (let s = 1; s < P.length - 2; s++) {
    for (let j = 0; j < 80; j++) {
      const t = j / 80, t2 = t * t, t3 = t2 * t;
      const c = (i: number) => 0.5 * (2 * P[s][i] + (-P[s - 1][i] + P[s + 1][i]) * t + (2 * P[s - 1][i] - 5 * P[s][i] + 4 * P[s + 1][i] - P[s + 2][i]) * t2 + (-P[s - 1][i] + 3 * P[s][i] - 3 * P[s + 1][i] + P[s + 2][i]) * t3);
      raw.push([c(0), c(1)]);
    }
  }
  raw.push(ctrl[k - 1]);
  // fit into the sheet (inside the margin, leaving room for the current's width)
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of raw) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const pad = margin + 0.13;
  // the composition region (fractions of the sheet) lets a layout reserve calm space, e.g. for a headline
  const RX0 = region[0] * w, RY0 = region[1] * h, RW = (region[2] - region[0]) * w, RH = (region[3] - region[1]) * h;
  const sx = (RW - 2 * pad) / Math.max(1e-3, maxX - minX), sy = (RH - 2 * pad) / Math.max(1e-3, maxY - minY);
  const sc = Math.min(sx, sy) * 1.02;
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const fit = raw.map(([x, y]) => [RX0 + RW / 2 + (x - cx) * Math.min(sc, sx), RY0 + RH / 2 + (y - cy) * Math.min(sc * 1.15, sy)] as [number, number]);
  // resample by arc length
  const cum = [0];
  for (let i = 1; i < fit.length; i++) cum.push(cum[i - 1] + Math.hypot(fit[i][0] - fit[i - 1][0], fit[i][1] - fit[i - 1][1]));
  const L = cum[cum.length - 1];
  const pts = new Float32Array(N * 2), tan = new Float32Array(N * 2);
  let j = 0;
  for (let i = 0; i < N; i++) {
    const d = (i / (N - 1)) * L;
    while (j < cum.length - 2 && cum[j + 1] < d) j++;
    const f = (d - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]);
    pts[i * 2] = fit[j][0] + (fit[j + 1][0] - fit[j][0]) * f;
    pts[i * 2 + 1] = fit[j][1] + (fit[j + 1][1] - fit[j][1]) * f;
  }
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 2), b = Math.min(N - 1, i + 2);
    const dx = pts[b * 2] - pts[a * 2], dy = pts[b * 2 + 1] - pts[a * 2 + 1];
    const m = Math.hypot(dx, dy) || 1;
    tan[i * 2] = dx / m; tan[i * 2 + 1] = dy / m;
  }
  return { pts, tan, length: L };
}

// ---------- the field ----------
interface Field { vel(x: number, y: number, out: Float32Array): void; nearT(x: number, y: number): number; dist(x: number, y: number): number }

function buildField(o: {
  w: number; h: number; spine: ReturnType<typeof buildSpine>; half: Float32Array; noise: Noise; rng: Rng;
  turb: (t: number) => number; vort: { x: number; y: number; g: number; rc: number }[]; flowAmt: number;
}): Field {
  const { w, h, spine, half, noise, turb, vort } = o;
  const res = 110;
  const GW = Math.ceil(w * res) + 2, GH = Math.ceil(h * res) + 2;
  const N = spine.pts.length / 2;
  const VX = new Float32Array(GW * GH), VY = new Float32Array(GW * GH), TT = new Float32Array(GW * GH), DD = new Float32Array(GW * GH);
  const wsc = o.rng.range(0.8, 1.3), off = [o.rng.range(0, 50), o.rng.range(0, 50)];
  // stream function: domain-warped noise, so eddies are uneven in size and never repeat on a lattice
  const psi = (x: number, y: number) => {
    const qx = noise.fbm2(x * 1.1 + off[0], y * 1.1, 3), qy = noise.fbm2(x * 1.1, y * 1.1 + off[1], 3);
    return noise.fbm2(x * wsc + 1.1 * qx, y * wsc + 1.1 * qy, 2) / wsc;
  };
  const PS = new Float32Array(GW * GH);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) PS[j * GW + i] = psi(i / res, j / res);
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      const x = i / res, y = j / res;
      // nearest spine sample (coarse then fine)
      let best = 0, bd = Infinity;
      for (let s = 0; s < N; s += 6) { const dx = spine.pts[s * 2] - x, dy = spine.pts[s * 2 + 1] - y; const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = s; } }
      for (let s = Math.max(0, best - 6); s < Math.min(N, best + 7); s++) { const dx = spine.pts[s * 2] - x, dy = spine.pts[s * 2 + 1] - y; const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = s; } }
      const t = best / (N - 1);
      const d = Math.sqrt(bd);
      const hw = Math.max(0.02, half[best]);
      // follow the current strongly inside it; outside, the field relaxes into its own drift
      const pull = Math.exp(-Math.pow(d / (hw * 2.2), 2));
      const tx = spine.tan[best * 2], ty = spine.tan[best * 2 + 1];
      const ip = Math.min(GW - 1, i + 1), im = Math.max(0, i - 1), jp = Math.min(GH - 1, j + 1), jm = Math.max(0, j - 1);
      const cx = (PS[jp * GW + i] - PS[jm * GW + i]) * res / (jp - jm);
      const cy = -(PS[j * GW + ip] - PS[j * GW + im]) * res / (ip - im);
      const tb = turb(t);
      let vx = tx * (0.45 + 0.9 * pull) + cx * tb * (0.3 + 0.9 * (1 - pull));
      let vy = ty * (0.45 + 0.9 * pull) + cy * tb * (0.3 + 0.9 * (1 - pull));
      for (const v of vort) {
        const dx = x - v.x, dy = y - v.y;
        const r2 = dx * dx + dy * dy;
        if (r2 > 30 * v.rc * v.rc) continue;
        const k = (v.g * (1 - Math.exp(-r2 / (v.rc * v.rc)))) / (r2 + 1e-6);
        vx += -dy * k; vy += dx * k;
      }
      const p = j * GW + i;
      VX[p] = vx; VY[p] = vy; TT[p] = t; DD[p] = d / hw;
    }
  }
  const bil = (A: Float32Array, x: number, y: number) => {
    const gx = Math.min(GW - 1.001, Math.max(0, x * res)), gy = Math.min(GH - 1.001, Math.max(0, y * res));
    const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j;
    const a = j * GW + i;
    return (A[a] * (1 - fx) + A[a + 1] * fx) * (1 - fy) + (A[a + GW] * (1 - fx) + A[a + GW + 1] * fx) * fy;
  };
  return {
    vel(x, y, out) { const vx = bil(VX, x, y), vy = bil(VY, x, y); const m = Math.hypot(vx, vy) || 1; out[0] = vx / m; out[1] = vy / m; },
    nearT: (x, y) => bil(TT, x, y),
    dist: (x, y) => bil(DD, x, y),
  };
}

// ---------- palette → strand colours ----------
function inkRamp(pal: Palette) {
  // deep → mid → accent → pale: a strand's colour slides along this ramp with its pitch band
  const stops = [pal.inks[0], pal.inks[1], pal.accent, pal.inks[2]].map(hexToUnit);
  return (u: number): [number, number, number] => {
    const x = Math.min(0.9999, Math.max(0, u)) * (stops.length - 1);
    const i = Math.floor(x), f = x - i;
    return [0, 1, 2].map((c) => stops[i][c] + (stops[i + 1][c] - stops[i][c]) * f) as [number, number, number];
  };
}

export function generateFlow2(cfg: ImprintConfig, aspect: number, opts: { budget?: number } = {}): FlowScene2 {
  const f = cfg.features;
  const p = cfg.params;
  const pal = getPalette(cfg.palette, cfg.params.inks);
  const rng = createRng(rngSeed(cfg, 'flow2'));
  const noise = createNoise(rng.fork('noise'));
  const style = str<FlowStyle>(p, 'style', FLOW2_DEFAULTS.style);
  const density = num(p, 'density', 1);
  const flowAmt = num(p, 'flow', 1);
  const weight = num(p, 'weight', 1);
  const lengthK = num(p, 'length', 1);
  const margin = num(p, 'margin', FLOW2_DEFAULTS.margin);
  const air = num(p, 'air', 0.5);
  const sheenAmt = num(p, 'sheen', FLOW2_DEFAULTS.sheen);
  const budget = opts.budget ?? 1; // <1 for fast previews on slow devices
  const { w, h } = flowUnits(aspect);
  const A = audioLookups(f);

  // --- spine and current width: loudness sets width, so the recording's shape is the current's silhouette
  const NS = 480;
  const rg = str(p, 'region', '0,0,1,1').split(',').map(Number);
  const region = (rg.length === 4 && rg.every(Number.isFinite) ? rg : [0, 0, 1, 1]) as [number, number, number, number];
  const gesture = str<FlowGesture>(p, 'gesture', 'auto');
  const spine = buildSpine(rng.fork('spine'), w, h, margin, NS, region, GESTURE_SHAPE[gesture] === undefined ? 'auto' : gesture, num(p, 'bend', 1), num(p, 'direction', NaN));
  const minWH = Math.min(w, h);
  const wBase = minWH * (0.07 + 0.09 * f.dynamics + 0.05 * f.loudness) * (0.75 + 0.5 * air) * 0.72;
  const half = new Float32Array(NS);
  const ss = (e0: number, e1: number, x: number) => { const u = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return u * u * (3 - 2 * u); };
  for (let i = 0; i < NS; i++) {
    const t = i / (NS - 1);
    // the current tapers to a point where the recording begins and ends
    const cap = 0.15 + 0.85 * ss(0, 0.12, t) * ss(1, 0.88, t);
    half[i] = wBase * (0.08 + 1.1 * Math.pow(A.env(t), 1.3)) * cap;
  }
  const spineAt = (t: number) => {
    const x = Math.min(NS - 1.001, Math.max(0, t * (NS - 1)));
    const i = Math.floor(x), fr = x - i;
    const P = spine.pts, T = spine.tan;
    return {
      x: P[i * 2] + (P[i * 2 + 2] - P[i * 2]) * fr, y: P[i * 2 + 1] + (P[i * 2 + 3] - P[i * 2 + 1]) * fr,
      nx: -(T[i * 2 + 1]), ny: T[i * 2], hw: half[i] + (half[i + 1] - half[i]) * fr,
    };
  };
  // side of the current for pitch: low bands on one side, high on the other (seeded which side)
  const side = rng.chance(0.5) ? 1 : -1;

  // --- onset vortices: the strongest onsets curl the current at their moment and pitch
  const vort: { x: number; y: number; g: number; rc: number; strength: number }[] = [];
  const onsets = [...f.onsets].map((t) => ({ t, e: A.env(t) })).sort((a, b) => b.e - a.e).slice(0, 4);
  for (const o of onsets) {
    const s = spineAt(o.t);
    const c = A.centroidAt(o.t);
    const off = side * (c * 2 - 1) * s.hw * 0.8;
    const rc = (0.02 + 0.05 * o.e) * Math.sqrt(minWH);
    vort.push({ x: s.x + s.nx * off, y: s.y + s.ny * off, g: (rng.chance(0.5) ? 1 : -1) * flowAmt * (0.25 + 0.6 * o.e) * 0.12, rc, strength: o.e });
  }
  const turb = (t: number) => flowAmt * (0.08 + 0.6 * Math.pow(A.flux(t), 1.5) * (0.4 + 0.6 * A.env(t)) + 0.25 * f.flatness);
  const field = buildField({ w, h, spine, half, noise, rng: rng.fork('field'), turb, vort, flowAmt });

  // --- light: a focal pool at the loudest moment; strands fade with distance from it
  let tPeak = 0, ePeak = -1;
  for (let i = 0; i < 96; i++) { const e = A.env(i / 95) + 0.15 * A.flux(i / 95); if (e > ePeak) { ePeak = e; tPeak = i / 95; } }
  const fp = spineAt(tPeak);
  const focus = { x: fp.x, y: fp.y };
  const poolR = minWH * (0.55 + 0.3 * air);
  const light = (x: number, y: number) => 0.45 + 0.55 * Math.exp(-((x - focus.x) ** 2 + (y - focus.y) ** 2) / (poolR * poolR));

  const ramp = inkRamp(pal);
  const ground = hexToUnit(pal.ground);
  const pts: number[] = [];
  const start: number[] = [0];
  const alpha: number[] = [], width: number[] = [], absorb: number[] = [], order: number[] = [];
  const x0 = margin, x1 = w - margin, y0 = margin, y1 = h - margin;
  const inSheet = (x: number, y: number) => x > x0 && x < x1 && y > y0 && y < y1;
  const v2 = new Float32Array(2);
  const frame = rng.fork('frame');
  const push = (sp: number[], a: number, wd: number, col: [number, number, number], ord: number) => {
    if (sp.length < 6) return;
    for (const v of sp) pts.push(v);
    start.push(pts.length / 2);
    alpha.push(a); width.push(wd);
    const ab = absorbanceFor(col, ground, pal.dark);
    absorb.push(ab[0], ab[1], ab[2]);
    order.push(ord);
  };
  const trace = (sx: number, sy: number, L: number, step: number) => {
    const half1: number[] = [], half2: number[] = [];
    for (const dir of [1, -1]) {
      const out = dir === 1 ? half1 : half2;
      let x = sx, y = sy;
      const n = Math.round(L / 2 / step);
      for (let s = 0; s < n; s++) {
        field.vel(x, y, v2);
        const mx = x + v2[0] * step * 0.5 * dir, my = y + v2[1] * step * 0.5 * dir;
        field.vel(mx, my, v2);
        x += v2[0] * step * dir; y += v2[1] * step * dir;
        if (!inSheet(x, y)) break;
        // soft frame: strands thin out toward the margin instead of being cut by it
        const de = Math.min(x - x0, x1 - x, y - y0, y1 - y);
        if (de < 0.16 && frame() > Math.pow(de / 0.16, 0.7)) break;
        out.push(x, y);
        // stop strands that start orbiting a tiny eddy (avoids small "eyes")
        if (s > 40 && s % 10 === 0) {
          const m = out.length;
          const ddx = out[m - 2] - out[m - 82], ddy = out[m - 1] - out[m - 81];
          if (Math.hypot(ddx, ddy) < step * 40 * 0.35) break;
        }
      }
    }
    const res: number[] = [];
    for (let i = half2.length - 2; i >= 0; i -= 2) res.push(half2[i], half2[i + 1]);
    res.push(sx, sy);
    for (const v of half1) res.push(v);
    return res;
  };

  // importance over time: where (and how much) the recording has energy
  const TS = 400;
  const cdf = new Float64Array(TS + 1);
  for (let i = 0; i < TS; i++) { const t = (i + 0.5) / TS; const e = A.env(t); cdf[i + 1] = cdf[i] + (0.02 + Math.pow(e, 1.6)) * spineAt(t).hw; }
  const sampleT = (u: number) => {
    const target = u * cdf[TS];
    let lo = 0, hi = TS;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cdf[m] <= target) lo = m; else hi = m; }
    return (lo + (target - cdf[lo]) / Math.max(1e-12, cdf[lo + 1] - cdf[lo])) / TS;
  };
  // pitch band at a moment, sampled by spectral energy
  const sampleV = (t: number, u: number) => {
    const ws: number[] = []; let tot = 0;
    for (let k = 0; k < 24; k++) { const e = Math.pow(A.spec(t, (k + 0.5) / 24), 2.2) + 0.002; ws.push(e); tot += e; }
    let acc = 0; const target = u * tot;
    for (let k = 0; k < 24; k++) { acc += ws[k]; if (acc >= target) return (k + (acc - target) / ws[k]) / 24; }
    return 0.5;
  };
  const place = (t: number, v: number, spread: number) => {
    const s = spineAt(t);
    const off = side * (v * 2 - 1) * s.hw * spread;
    return { x: s.x + s.nx * off, y: s.y + s.ny * off, hw: s.hw };
  };

  const wk = weight * (pal.dark ? 1 : 0.85);
  const sr = rng.fork('strands');
  if (style === 'silk' || style === 'vapour') {
    const vap = style === 'vapour';
    // Main current
    const count = Math.round((vap ? 26000 : 9000) * density * budget);
    for (let n = 0; n < count; n++) {
      const t = sampleT(sr());
      const v = sampleV(t, sr());
      const fr = A.flux(t);
      const pos = place(t, v, 1 + sr.gauss() * (0.12 + 0.3 * fr));
      const e = A.env(t);
      // nonuniform length: mostly medium, a long tail of very long fibres
      const u = sr();
      const L = vap ? (0.008 + 0.035 * u * u) * lengthK : (0.08 + 0.75 * Math.pow(u, 1.8) + (sr.chance(0.05) ? 0.7 : 0)) * lengthK;
      const sp = trace(pos.x, pos.y, L, vap ? 0.0016 : 0.0028);
      const lt = light(pos.x, pos.y);
      const col = ramp(v * 0.85 + sr.gauss() * 0.06 + (sr.chance(0.08 * (0.3 + fr)) ? 0.25 : 0));
      const a = (vap ? 0.2 : 0.3) * wk * lt * (0.35 + 0.65 * e) * (0.6 + 0.6 * sr());
      push(sp, Math.min(1, a), (vap ? 0.0016 : 0.00055) * (0.7 + 0.6 * sr()), col, t);
    }
    // Haze: sparse long strands across the whole sheet give depth behind the current
    const haze = Math.round((vap ? 2500 : 1100) * density * budget * (1.2 - air));
    for (let n = 0; n < haze; n++) {
      const x = sr.range(x0, x1), y = sr.range(y0, y1);
      const dd = field.dist(x, y);
      if (dd < 1.2 && sr.chance(0.7)) continue;
      const sp = trace(x, y, (vap ? 0.03 : 0.25 + 0.45 * sr()) * lengthK, vap ? 0.002 : 0.004);
      const t = field.nearT(x, y);
      const a = 0.07 * wk * light(x, y) * (0.3 + 0.7 * A.env(t));
      push(sp, a, vap ? 0.0014 : 0.00045, ramp(0.6 + 0.4 * sr()), t);
    }
  } else {
    // Tress: a bundle of long fibres that braid around one another along the recording.
    const count = Math.round(1400 * density * budget);
    const steps = Math.round(spine.length / 0.003);
    for (let n = 0; n < count; n++) {
      const v0 = sr();
      const ta = Math.pow(sr(), 1.3) * 0.5, tb = 1 - Math.pow(sr(), 1.3) * 0.5;
      const span = (tb - ta) * lengthK;
      const tEnd = Math.min(1, ta + span);
      const ph = sr.range(0, Math.PI * 2), om = sr.range(1.2, 4) * (1 + f.onsetRate * 0.05);
      const amp = sr.range(0.2, 0.6);
      const sp: number[] = [];
      const ns = Math.max(4, Math.round(steps * (tEnd - ta)));
      let alive = true;
      for (let i = 0; i <= ns && alive; i++) {
        const t = ta + (tEnd - ta) * (i / ns);
        // the band this fibre belongs to is loud here: the fibre swells outward; quiet: it tucks in
        const e = A.spec(t, v0);
        const braid = Math.sin(om * t * Math.PI * 2 + ph) * amp * (0.4 + 0.6 * A.flux(t) + 0.3 * flowAmt);
        const vv = Math.min(1.1, Math.max(-0.1, v0 + braid * 0.5));
        const s = spineAt(t);
        let off = side * (vv * 2 - 1) * s.hw * (0.75 + 0.5 * e);
        const nz = noise.fbm2(t * 4 + n * 0.002, v0 * 3, 2) * s.hw * 0.35 * flowAmt;
        off += nz;
        const x = s.x + s.nx * off, y = s.y + s.ny * off;
        if (!inSheet(x, y)) { alive = false; break; }
        sp.push(x, y);
      }
      const tm = (ta + tEnd) / 2;
      const lt = light(spineAt(tm).x, spineAt(tm).y);
      const a = 0.22 * wk * lt * (0.5 + 0.5 * sr());
      push(sp, Math.min(1, a), 0.0006 * (0.6 + 0.8 * sr()), ramp(v0 * 0.85 + sr.gauss() * 0.05), ta);
    }
    // fringe: loose fibres that escape the bundle where the sound is noisy
    const fr = Math.round(1800 * density * budget);
    for (let n = 0; n < fr; n++) {
      const t = sampleT(sr()); const v = sampleV(t, sr());
      const pos = place(t, v, 1.1 + 0.3 * sr.gauss());
      const sp = trace(pos.x, pos.y, (0.05 + 0.25 * Math.pow(sr(), 2)) * lengthK, 0.003);
      push(sp, 0.12 * wk * light(pos.x, pos.y) * (0.3 + A.flux(t)), 0.0005, ramp(v * 0.85), t);
    }
  }

  // Strongest onsets: a few deeper accent strands spiral at the vortex cores (the focal knots)
  const acc = vort.slice(0, 3);
  for (const vv of acc) {
    const nA = Math.round(60 * density * budget * (0.5 + vv.strength));
    for (let n = 0; n < nA; n++) {
      const r = vv.rc * (0.2 + 1.4 * Math.sqrt(sr()));
      const a0 = sr.range(0, Math.PI * 2);
      const sx = vv.x + Math.cos(a0) * r, sy = vv.y + Math.sin(a0) * r;
      if (!inSheet(sx, sy)) continue;
      const sp = trace(sx, sy, 0.08 + 0.2 * sr(), 0.0018);
      push(sp, 0.28 * wk, 0.0006, ramp(0.5 + 0.08 * sr.gauss()), field.nearT(sx, sy));
    }
  }

  const count = alpha.length;
  return {
    kind: 'flow2', style, w, h,
    ground, dark: pal.dark,
    pts: new Float32Array(pts), start: new Uint32Array(start), alpha: new Float32Array(alpha), width: new Float32Array(width),
    absorb: new Float32Array(absorb), order: new Float32Array(order),
    sheen: { angle: rng.range(0, Math.PI) + f.centroid * 1.2, amount: Math.min(0.95, sheenAmt) },
    grain: 2.2,
    spine: { pts: spine.pts, half },
    focus,
    stats: { strands: count, points: pts.length / 2, vortices: vort.length },
  };
}
