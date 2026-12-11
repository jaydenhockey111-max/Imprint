// FLOW — "Current Script".
// A recording read left to right as a body of water. Loudness sets how tightly the currents pack,
// the spectral balance sets the scale of the eddies, each detected onset opens a vortex at its moment
// and pitch height, and the spectrogram is printed into the field as line tone.
// Geometry is computed in resolution-independent units (the shorter side = 1).

import type { ImprintConfig } from '../config.ts';
import { num, rngSeed, str } from '../config.ts';
import { createRng } from '../prng.ts';
import { createNoise } from '../noise.ts';
import { getPalette } from '../palettes.ts';
import { BAND_COUNT, SPECTRO_TIME } from '../features/analyze.ts';

export type FlowTrace = 'none' | 'silhouette' | 'engraved';

export interface FlowLine {
  pts: Float32Array; // x,y pairs in units
  hw: Float32Array; // half-width per point, in units
  color: string;
}
export interface FlowScene {
  kind: 'flow';
  w: number;
  h: number;
  ground: string;
  lines: FlowLine[];
  trace: { kind: FlowTrace; upper: number[]; lower: number[]; color: string; width: number } | null;
  stats: { lines: number; points: number; vortices: number };
}

export const FLOW_DEFAULTS = { density: 1, flow: 1, weight: 1, length: 1, margin: 0.08, air: 0.5, trace: 'none' as FlowTrace };

export function flowUnits(aspect: number) {
  return aspect >= 1 ? { w: aspect, h: 1 } : { w: 1, h: 1 / aspect };
}

export function generateFlow(cfg: ImprintConfig, aspect: number): FlowScene {
  const f = cfg.features;
  const p = cfg.params;
  const pal = getPalette(cfg.palette);
  const rng = createRng(rngSeed(cfg, 'flow'));
  const noise = createNoise(rng.fork('noise'));
  const density = num(p, 'density', FLOW_DEFAULTS.density);
  const flowAmt = num(p, 'flow', FLOW_DEFAULTS.flow);
  const weight = num(p, 'weight', FLOW_DEFAULTS.weight);
  const lengthK = num(p, 'length', FLOW_DEFAULTS.length);
  const margin = num(p, 'margin', FLOW_DEFAULTS.margin);
  const traceKind = str<FlowTrace>(p, 'trace', 'none');

  const { w, h } = flowUnits(aspect);
  const x0 = margin, x1 = w - margin, y0 = margin, y1 = h - margin;
  const W = x1 - x0, H = y1 - y0;

  // --- Envelope, smoothed, as a function of normalized time
  const E = f.envelope;
  const sm = E.map((_, i) => {
    let s = 0, c = 0;
    for (let k = -2; k <= 2; k++) {
      const j = i + k;
      if (j < 0 || j >= E.length) continue;
      const wk = 3 - Math.abs(k);
      s += E[j] * wk; c += wk;
    }
    return s / c;
  });
  const env = (t: number) => {
    const x = Math.min(0.99999, Math.max(0, t)) * (sm.length - 1);
    const i = Math.floor(x), fr = x - i;
    return sm[i] * (1 - fr) + sm[Math.min(sm.length - 1, i + 1)] * fr;
  };
  const tOf = (x: number) => (x - x0) / W;

  // Spectrogram lookup: time t, normalized height v (0 bottom = low band, 1 top = high band)
  // Fit the active frequency range to the composition's height, so every recording fills the sheet
  const bandPeak = Array.from({ length: BAND_COUNT }, (_, b) => Math.max(...f.spectro.map((r) => r[b])));
  let bLo = 0, bHi = BAND_COUNT - 1;
  while (bLo < BAND_COUNT - 4 && bandPeak[bLo] < 0.5) bLo++;
  while (bHi > bLo + 3 && bandPeak[bHi] < 0.5) bHi--;
  const spec = (t: number, vIn: number) => {
    const v = (bLo + vIn * (bHi - bLo)) / (BAND_COUNT - 1);
    const tx = Math.min(SPECTRO_TIME - 1.001, Math.max(0, t * SPECTRO_TIME - 0.5));
    const ti = Math.floor(tx), ft = tx - ti;
    const bx = Math.min(BAND_COUNT - 1.001, Math.max(0, v * (BAND_COUNT - 1)));
    const b = Math.floor(bx), fr = bx - b;
    const r0 = f.spectro[ti], r1 = f.spectro[ti + 1];
    const a = r0[b] * (1 - fr) + r0[b + 1] * fr;
    const c = r1[b] * (1 - fr) + r1[b + 1] * fr;
    return a * (1 - ft) + c * ft;
  };

  // --- Band groups set eddy scales
  const grp = [0, 1, 2, 3].map((g) => f.bands.slice(g * 4, g * 4 + 4).reduce((a, b) => a + b, 0) / 4);
  const gmax = Math.max(1e-3, ...grp);
  const gAmp = grp.map((g, i) => Math.pow(g / gmax, 1.6) * [1, 0.9, 0.6, 0.35][i]);
  const gFreq = [1.0, 2.3, 4.6, 8.0].map((fq) => fq * (0.85 + 0.3 * rng()));
  const gOff = gFreq.map(() => [rng.range(0, 100), rng.range(0, 100)]);

  // --- Onset vortices (strongest 40 by loudness), placed at their moment and spectral height
  type V = { x: number; y: number; g: number; rc: number; strength: number };
  const vort: V[] = [];
  const centroidAt = (t: number) => {
    const ti = Math.min(SPECTRO_TIME - 1, Math.floor(t * SPECTRO_TIME));
    const row = f.spectro[ti];
    let s = 0, sw = 0;
    row.forEach((e, b) => { const ww = e * e; s += ww * b; sw += ww; });
    return sw > 0 ? s / sw / (BAND_COUNT - 1) : 0.5;
  };
  const onsets = [...f.onsets].map((t) => ({ t, e: env(t) })).sort((a, b) => b.e - a.e).slice(0, 14);
  for (const o of onsets) {
    const c = centroidAt(o.t);
    const prev = centroidAt(Math.max(0, o.t - 1 / SPECTRO_TIME));
    const sign = c >= prev ? 1 : -1;
    const rc = (0.03 + 0.06 * o.e) * Math.sqrt(H);
    vort.push({
      x: x0 + o.t * W,
      y: y1 - Math.min(0.92, Math.max(0.08, (c * (BAND_COUNT - 1) - bLo) / Math.max(1, bHi - bLo))) * H + rng.gauss() * 0.02,
      g: sign * flowAmt * (0.35 + 0.9 * o.e) * rc * 7,
      rc,
      strength: o.e,
    });
  }

  // --- Velocity grid
  const res = 200; // cells per unit
  const GW = Math.ceil(w * res) + 1, GH = Math.ceil(h * res) + 1;
  const psi = new Float32Array(GW * GH);
  const turbAt = (x: number) => flowAmt * (0.1 + 1.0 * Math.pow(env(tOf(x)), 2));
  for (let j = 0; j < GH; j++) {
    const y = j / res;
    for (let i = 0; i < GW; i++) {
      const x = i / res;
      let s = 0;
      for (let g = 0; g < 4; g++) {
        if (gAmp[g] < 0.02) continue;
        s += (gAmp[g] / gFreq[g]) * noise.n2(x * gFreq[g] + gOff[g][0], y * gFreq[g] + gOff[g][1]);
      }
      psi[j * GW + i] = s * turbAt(x) * 0.32;
    }
  }
  const theta0 = rng.range(-0.5, 0.5);
  // The seed's own gesture: one or two broad, slow swirls that shape the composition (not the data)
  const gest = Array.from({ length: rng.int(1, 2) }, () => ({ x: x0 + rng.range(0.2, 0.8) * W, y: y0 + rng.range(0.2, 0.8) * H, g: rng.range(0.25, 0.5) * (rng.chance(0.5) ? 1 : -1), rc: rng.range(0.25, 0.4) }));
  const bx = Math.cos(theta0) * 0.7, by = Math.sin(theta0) * 0.7;
  const VX = new Float32Array(GW * GH), VY = new Float32Array(GW * GH);
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      const ip = Math.min(GW - 1, i + 1), im = Math.max(0, i - 1), jp = Math.min(GH - 1, j + 1), jm = Math.max(0, j - 1);
      const dpy = (psi[jp * GW + i] - psi[jm * GW + i]) * res / (jp - jm);
      const dpx = (psi[j * GW + ip] - psi[j * GW + im]) * res / (ip - im);
      let vx = bx + dpy, vy = by - dpx;
      const x = i / res, y = j / res;
      for (const v of gest) {
        const dx = x - v.x, dy = y - v.y;
        const r2 = dx * dx + dy * dy;
        const k = (v.g * Math.exp(-r2 / (v.rc * v.rc))) / v.rc;
        vx += -dy * k; vy += dx * k;
      }
      for (const v of vort) {
        const dx = x - v.x, dy = y - v.y;
        const r2 = dx * dx + dy * dy;
        if (r2 > 25 * v.rc * v.rc) continue;
        const k = (v.g * (1 - Math.exp(-r2 / (v.rc * v.rc)))) / (r2 + 1e-6) * 0.16;
        vx += -dy * k; vy += dx * k;
      }
      VX[j * GW + i] = vx; VY[j * GW + i] = vy;
    }
  }
  const vel = (x: number, y: number): [number, number] => {
    const gx = Math.min(GW - 1.001, Math.max(0, x * res)), gy = Math.min(GH - 1.001, Math.max(0, y * res));
    const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j;
    const a = j * GW + i, b = a + 1, c = a + GW, d = c + 1;
    const vx = (VX[a] * (1 - fx) + VX[b] * fx) * (1 - fy) + (VX[c] * (1 - fx) + VX[d] * fx) * fy;
    const vy = (VY[a] * (1 - fx) + VY[b] * fx) * (1 - fy) + (VY[c] * (1 - fx) + VY[d] * fx) * fy;
    const m = Math.hypot(vx, vy) || 1;
    return [vx / m, vy / m];
  };

  // --- Waveform trace region (optional): mirrored envelope around the centre line
  const yc = y0 + H * 0.5;
  const traceAmp = H * 0.17;
  const traceHalf = (x: number) => 0.004 + traceAmp * Math.pow(env(tOf(x)), 1.4);
  const inTrace = (x: number, y: number) => traceKind !== 'none' && x >= x0 && x <= x1 && Math.abs(y - yc) < traceHalf(x);

  // --- Separation: loud passages pack lines tightly, quiet ones leave air
  const dBase = 0.0125 / density;
  const dsep = (x: number) => dBase * (1.55 - 0.95 * env(tOf(x)));
  const dMin = dBase * 0.6;
  const cell = dBase * 1.6;
  const HX = Math.ceil(w / cell) + 1, HY = Math.ceil(h / cell) + 1;
  const hash: number[][] = Array.from({ length: HX * HY }, () => []);
  const ptsX: number[] = [], ptsY: number[] = [], ptsLine: number[] = [], ptsIdx: number[] = [];
  const addPt = (x: number, y: number, line: number, idx: number) => {
    const k = ptsX.length;
    ptsX.push(x); ptsY.push(y); ptsLine.push(line); ptsIdx.push(idx);
    const hx = Math.floor(x / cell), hy = Math.floor(y / cell);
    if (hx >= 0 && hy >= 0 && hx < HX && hy < HY) hash[hy * HX + hx].push(k);
  };
  const near = (x: number, y: number, r: number, line: number, idx: number, skip: number) => {
    const hx = Math.floor(x / cell), hy = Math.floor(y / cell);
    const rr = Math.ceil(r / cell);
    const r2 = r * r;
    for (let a = -rr; a <= rr; a++) for (let b = -rr; b <= rr; b++) {
      const cx = hx + a, cy = hy + b;
      if (cx < 0 || cy < 0 || cx >= HX || cy >= HY) continue;
      for (const k of hash[cy * HX + cx]) {
        if (ptsLine[k] === line && Math.abs(ptsIdx[k] - idx) < skip) continue;
        const dx = ptsX[k] - x, dy = ptsY[k] - y;
        if (dx * dx + dy * dy < r2) return true;
      }
    }
    return false;
  };
  // Negative space: lines live only where the recording has energy (spectrogram presence),
  // with a soft noise warp so the boundary reads as an organic shoreline rather than a grid.
  const air = num(p, 'air', 0.5);
  const thresh = 0.12 + 0.4 * air;
  const presence = (x: number, y: number) => {
    const wx = 0.012 * noise.n2(x * 7 + 50, y * 7), wy = 0.012 * noise.n2(x * 7, y * 7 + 50);
    const t = tOf(x + wx), v = (y1 - (y + wy)) / H;
    // short pauses (under ~2% of the duration) close up; long silences stay open as negative space
    let m = 0;
    for (let k = -2; k <= 2; k++) m = Math.max(m, spec(t + k * 0.005, v) * (1 - Math.abs(k) * 0.06));
    return m * (0.55 + 0.45 * env(t));
  };
  // Soft edge: separation widens as presence falls toward the threshold
  const edge = (x: number, y: number) => {
    const pr = presence(x, y);
    // and a soft deckle toward the sheet edge, warped by noise so it never reads as a ruled frame
    const db = Math.min(x - x0, x1 - x, y - y0, y1 - y) + 0.02 * noise.n2(x * 5 + 9, y * 5 - 9);
    const border = Math.max(0, 1 - db / 0.07);
    return 1 + 1.8 * Math.max(0, 1 - (pr - thresh) / 0.22) + 1.6 * border * border;
  };
  const inside = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && presence(x, y) > thresh;

  const step = 0.0022;
  const maxSteps = Math.round((0.6 * lengthK) / step);
  const lines: FlowLine[] = [];
  const raw: { pts: number[]; id: number }[] = [];

  // Candidates on a jittered grid, visited in seeded order
  const cand: [number, number][] = [];
  const cs = dMin * 0.9;
  for (let y = y0 + cs / 2; y < y1; y += cs) for (let x = x0 + cs / 2; x < x1; x += cs) cand.push([x + rng.range(-0.3, 0.3) * cs, y + rng.range(-0.3, 0.3) * cs]);
  for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = cand[i]; cand[i] = cand[j]; cand[j] = t; }

  const sil = traceKind === 'silhouette';
  let lineId = 0;
  for (const [sx, sy] of cand) {
    if (!inside(sx, sy) || (sil && inTrace(sx, sy))) continue;
    if (near(sx, sy, dsep(sx) * edge(sx, sy), -1, 0, 0)) continue;
    const id = lineId++;
    const half = (dir: 1 | -1) => {
      const out: number[] = [];
      let x = sx, y = sy;
      let lastEdge = 1;
      for (let s = 0; s < maxSteps; s++) {
        // RK2 (midpoint)
        const [ax, ay] = vel(x, y);
        const mx = x + ax * step * 0.5 * dir, my = y + ay * step * 0.5 * dir;
        const [bx2, by2] = vel(mx, my);
        const nx = x + bx2 * step * dir, ny = y + by2 * step * dir;
        if (!inside(nx, ny)) break;
        if (sil && inTrace(nx, ny)) break;
        const idx = dir * (s + 1);
        if (near(nx, ny, dsep(nx) * 0.5 * (s % 4 === 0 ? (lastEdge = edge(nx, ny)) : lastEdge), id, idx, 8)) break;
        out.push(nx, ny);
        x = nx; y = ny;
      }
      return out;
    };
    const fwd = half(1);
    const bwd = half(-1);
    const pts: number[] = [];
    for (let i = bwd.length - 2; i >= 0; i -= 2) pts.push(bwd[i], bwd[i + 1]);
    pts.push(sx, sy);
    for (let i = 0; i < fwd.length; i += 2) pts.push(fwd[i], fwd[i + 1]);
    const n = pts.length / 2;
    if (n * step < 0.035) continue; // too short to read as a stroke
    for (let i = 0; i < n; i++) addPt(pts[i * 2], pts[i * 2 + 1], id, i);
    raw.push({ pts, id });
  }

  // --- Accent vortices: the six strongest onsets
  const accentV = [...vort].sort((a, b) => b.strength - a.strength).slice(0, 4);

  for (const r of raw) {
    const n = r.pts.length / 2;
    const L = n * step;
    const mid = Math.floor(n / 2);
    const mx = r.pts[mid * 2], my = r.pts[mid * 2 + 1];
    const tone = spec(tOf(mx), (y1 - my) / H);
    let color = tone > 0.62 ? pal.inks[0] : tone > 0.38 ? pal.inks[1] : pal.inks[2];
    if (accentV.some((v) => Math.hypot(mx - v.x, my - v.y) < v.rc * 0.45)) color = pal.accent;
    if (traceKind === 'engraved' && inTrace(mx, my)) color = pal.accent;
    const hw = new Float32Array(n);
    const pts = new Float32Array(r.pts);
    for (let i = 0; i < n; i++) {
      const x = pts[i * 2], y = pts[i * 2 + 1];
      const e = env(tOf(x));
      const toneHere = spec(tOf(x), (y1 - y) / H);
      const end = Math.min(1, (i * step) / 0.025, ((n - 1 - i) * step) / 0.025);
      const base = 0.00085 * weight * (0.55 + 0.6 * e) * (0.6 + 0.7 * toneHere);
      hw[i] = Math.min(base, dsep(x) * 0.3) * Math.pow(Math.max(0.05, end), 0.6);
    }
    lines.push({ pts, hw, color });
    void L;
  }

  let trace: FlowScene['trace'] = null;
  if (traceKind !== 'none') {
    const upper: number[] = [], lower: number[] = [];
    const N = 240;
    for (let i = 0; i <= N; i++) {
      const x = x0 + (i / N) * W;
      const a = traceHalf(x);
      upper.push(x, yc - a); lower.push(x, yc + a);
    }
    trace = { kind: traceKind, upper, lower, color: pal.accent, width: 0.0007 * weight };
  }

  return {
    kind: 'flow', w, h, ground: pal.ground, lines, trace,
    stats: { lines: lines.length, points: ptsX.length, vortices: vort.length },
  };
}
