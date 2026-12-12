// ECHO — "Halftone Orbits".
// The spectrogram set as a halftone score. Each ring is one frequency band, each angular slot one
// moment (snapped to the beat when a steady pulse is detected). Dot size is that band's energy at
// that moment. Strong events leave echo trails between the rings; their length follows how sustained
// the sound is. Onsets are marked as radial ticks. The seed only decides arrangement (arc span, start
// angle, ring order, core size, echo direction); it never decides what is loud.

import type { ImprintConfig } from '../config.ts';
import { num, rngSeed, str } from '../config.ts';
import { createRng } from '../prng.ts';
import { getPalette } from '../palettes.ts';
import { BAND_COUNT, SPECTRO_TIME } from '../features/analyze.ts';

export type EchoLayout = 'orbit' | 'score';
export interface EchoArc {
  kind: 'arc' | 'line';
  cx: number; cy: number; r: number; a0: number; a1: number; // for 'line': (cx,cy)->(r,a0)
  width: number; color: string; alpha: number; t: number;
}
export interface EchoScene {
  kind: 'echo';
  w: number; h: number; ground: string;
  dots: Float32Array; // x, y, r, style (stride 4; style 1 = open ring)
  dotT: Float32Array; // time 0..1 of each dot (for progressive reveal)
  dotColorIdx: Uint8Array;
  dotColor: string[];
  arcs: EchoArc[];
  trace: { path: number[]; closed: boolean; color: string; width: number } | null;
  stats: { dots: number; slots: number; snappedToBeat: boolean };
}

export const ECHO_DEFAULTS = { layout: 'orbit' as EchoLayout, density: 1, echoes: 1, dot: 1, margin: 0.08, trace: false };

export function generateEcho(cfg: ImprintConfig, aspect: number): EchoScene {
  const f = cfg.features;
  const p = cfg.params;
  const pal = getPalette(cfg.palette, cfg.params.inks);
  const rng = createRng(rngSeed(cfg, 'echo'));
  const layout = str<EchoLayout>(p, 'layout', aspect > 1.15 ? 'score' : 'orbit');
  const density = num(p, 'density', 1);
  const echoAmt = num(p, 'echoes', 1);
  const dotK = num(p, 'dot', 1);
  const margin = num(p, 'margin', 0.08);
  const showTrace = p.trace === true || p.trace === 'true';
  const w = aspect >= 1 ? aspect : 1, h = aspect >= 1 ? 1 : 1 / aspect;

  // Arrangement decided by the seed
  const span = rng.pick([Math.PI * 2, Math.PI * 2, Math.PI * (5 / 3), Math.PI * (4 / 3)]);
  const start = -Math.PI / 2 + (span < Math.PI * 2 ? (Math.PI * 2 - span) / 2 + Math.PI : 0) + rng.range(-0.25, 0.25);
  const lowInside = rng.chance(0.7);
  const coreK = rng.range(0.2, 0.36);
  const echoDir = rng.chance(0.5) ? 1 : -1;
  const ringCurve = rng.range(0.85, 1.25);

  // Time slots: snap to the beat when a pulse was found with confidence
  let slots = Math.round(84 * density);
  let snapped = false;
  if (f.tempo > 0 && f.tempoConfidence > 0.2) {
    let beats = Math.round((f.duration * f.tempo) / 60);
    while (beats < 40 * density) beats *= 2;
    if (beats <= 180) { slots = beats; snapped = true; }
  }
  // Resample the spectrogram to the slots
  const grid: number[][] = [];
  for (let s = 0; s < slots; s++) {
    const a = (s / slots) * SPECTRO_TIME, b = ((s + 1) / slots) * SPECTRO_TIME;
    const row = new Array(BAND_COUNT).fill(0);
    let wsum = 0;
    for (let t = Math.floor(a); t < Math.ceil(b); t++) {
      const ov = Math.min(b, t + 1) - Math.max(a, t);
      if (ov <= 0) continue;
      wsum += ov;
      for (let k = 0; k < BAND_COUNT; k++) row[k] += f.spectro[Math.min(SPECTRO_TIME - 1, t)][k] * ov;
    }
    grid.push(row.map((v) => (wsum > 0 ? v / wsum : 0)));
  }
  // Fit the active frequency range onto the rings and lift quiet bands so every ring carries its own rhythm
  const bandPeak = Array.from({ length: BAND_COUNT }, (_, b) => Math.max(1e-3, ...grid.map((r) => r[b])));
  let bLo = 0, bHi = BAND_COUNT - 1;
  while (bLo < BAND_COUNT - 6 && bandPeak[bLo] < 0.45) bLo++;
  while (bHi > bLo + 5 && bandPeak[bHi] < 0.45) bHi--;
  for (const row of grid) {
    const src = row.map((v, b) => 0.45 * v + 0.55 * (v / bandPeak[b]) * Math.min(1, bandPeak[b] + 0.3));
    for (let k = 0; k < BAND_COUNT; k++) {
      const x = bLo + (k / (BAND_COUNT - 1)) * (bHi - bLo);
      const i = Math.floor(x), fr = x - i;
      row[k] = src[i] * (1 - fr) + src[Math.min(BAND_COUNT - 1, i + 1)] * fr;
    }
  }
  const envAt = (t: number) => f.envelope[Math.min(f.envelope.length - 1, Math.floor(t * f.envelope.length))];

  const sustain = 1 - f.flux; // sustained sounds echo longer
  const trailLen = Math.max(0, Math.round((1 + 5 * sustain) * echoAmt));
  const dots: number[] = [], dotT: number[] = [], dotC: number[] = [];
  const colors = [pal.inks[0], pal.inks[1], pal.inks[2], pal.accent];
  const toneIdx = (e: number) => (e > 0.72 ? 0 : e > 0.48 ? 1 : 2);
  const arcs: EchoArc[] = [];

  // Accent: the loudest cell at each of the strongest onsets (at most 5)
  const accentCells = new Set<string>();
  [...f.onsets].sort((a, b) => envAt(b) - envAt(a)).slice(0, 5).forEach((t) => {
    const s = Math.min(slots - 1, Math.floor(t * slots));
    const row = grid[s];
    const b = row.indexOf(Math.max(...row));
    accentCells.add(s + ':' + b);
  });

  let trace: EchoScene['trace'] = null;

  if (layout === 'orbit') {
    let cx = w / 2, cy = h / 2;
    const R1 = Math.min(w, h) / 2 - margin - (showTrace ? 0.075 : 0.035);
    const R0 = R1 * coreK;
    // Centre the visual mass: shift by the bounding box of the drawn arc (an open arc is lopsided otherwise)
    {
      let mnx = Infinity, mxx = -Infinity, mny = Infinity, mxy = -Infinity;
      for (let k = 0; k <= 64; k++) {
        const a = start + (k / 64) * span;
        for (const rr of [R1 * 1.08, R0]) {
          const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
          mnx = Math.min(mnx, px); mxx = Math.max(mxx, px); mny = Math.min(mny, py); mxy = Math.max(mxy, py);
        }
      }
      cx -= (mnx + mxx) / 2; cy -= (mny + mxy) / 2;
    }
    const ringR = (b: number) => {
      const u = Math.pow(b / (BAND_COUNT - 1), ringCurve);
      return lowInside ? R0 + (R1 - R0) * u : R1 - (R1 - R0) * u;
    };
    const gap = (R1 - R0) / (BAND_COUNT - 1);
    const dA = span / slots;
    // Faint orbit hairlines every fourth ring
    for (let b = 0; b < BAND_COUNT; b += 4) arcs.push({ kind: 'arc', cx, cy, r: ringR(b), a0: start, a1: start + span, width: 0.0004, color: pal.inks[2], alpha: 0.35, t: 0 });
    for (let s = 0; s < slots; s++) {
      const t = (s + 0.5) / slots;
      const ang = start + (s + 0.5) * dA;
      for (let b = 0; b < BAND_COUNT; b++) {
        const e = grid[s][b];
        if (e < 0.14) continue;
        const r = ringR(b);
        const cell = Math.min(gap, r * dA);
        const dr = cell * 0.46 * dotK * Math.pow(e, 1.5);
        const accent = accentCells.has(s + ':' + b);
        dots.push(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, dr, e > 0.38 && e < 0.62 ? 1 : 0);
        dotT.push(t); dotC.push(accent ? 3 : toneIdx(e));
        if (e > 0.55 && trailLen > 0) {
          for (let k = 1; k <= trailLen; k++) {
            const ek = dr * Math.pow(0.62, k);
            if (ek < 0.0004) break;
            const a2 = ang + echoDir * k * dA * 0.55;
            const r2 = r + gap * 0.5 * (lowInside ? 1 : -1);
            dots.push(cx + Math.cos(a2) * r2, cy + Math.sin(a2) * r2, ek, 0);
            dotT.push(t); dotC.push(2);
          }
        }
      }
    }
    // Onset ticks outside the outer ring
    const tickR = Math.max(ringR(0), ringR(BAND_COUNT - 1)) + gap * 0.9;
    for (const o of f.onsets) {
      const ang = start + o * span;
      const len = gap * (0.6 + 2.2 * envAt(o));
      arcs.push({ kind: 'line', cx: cx + Math.cos(ang) * tickR, cy: cy + Math.sin(ang) * tickR, r: cx + Math.cos(ang) * (tickR + len), a0: cy + Math.sin(ang) * (tickR + len), a1: 0, width: 0.0006, color: pal.inks[1], alpha: 0.8, t: o });
    }
    if (showTrace) {
      const base = tickR + gap * 3.6;
      const path: number[] = [];
      const N = 360;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const e = f.envelope[Math.min(f.envelope.length - 1, Math.floor(t * f.envelope.length))];
        const rr = base + 0.03 * Math.pow(e, 1.3) * (i % 2 ? 1 : -0.35);
        const a = start + t * span;
        path.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      trace = { path, closed: span >= Math.PI * 2 - 1e-6, color: pal.accent, width: 0.0007 };
    }
  } else {
    // Score: rows are bands (high at the top), columns are moments
    const x0 = margin, x1 = w - margin;
    const top = margin + (showTrace ? 0.02 : 0.05), bottom = h - margin - (showTrace ? 0.16 : 0.05);
    const rowH = (bottom - top) / (BAND_COUNT - 1);
    const colW = (x1 - x0) / slots;
    const rowY = (b: number) => (lowInside ? bottom - b * rowH : top + b * rowH);
    for (let b = 0; b < BAND_COUNT; b += 4) arcs.push({ kind: 'line', cx: x0, cy: rowY(b), r: x1, a0: rowY(b), a1: 0, width: 0.0004, color: pal.inks[2], alpha: 0.35, t: 0 });
    for (let s = 0; s < slots; s++) {
      const t = (s + 0.5) / slots;
      const x = x0 + (s + 0.5) * colW;
      for (let b = 0; b < BAND_COUNT; b++) {
        const e = grid[s][b];
        if (e < 0.14) continue;
        const y = rowY(b);
        const dr = Math.min(colW, rowH) * 0.46 * dotK * Math.pow(e, 1.5);
        dots.push(x, y, dr, e > 0.38 && e < 0.62 ? 1 : 0); dotT.push(t); dotC.push(accentCells.has(s + ':' + b) ? 3 : toneIdx(e));
        if (e > 0.55) for (let k = 1; k <= trailLen; k++) {
          const ek = dr * Math.pow(0.62, k);
          if (ek < 0.0004) break;
          dots.push(x + echoDir * k * colW * 0.55, y + rowH * 0.5, ek, 0); dotT.push(t); dotC.push(2);
        }
      }
    }
    for (const o of f.onsets) {
      const x = x0 + o * (x1 - x0);
      arcs.push({ kind: 'line', cx: x, cy: top - rowH * 0.9, r: x, a0: top - rowH * (0.9 + 1.6 * envAt(o)), a1: 0, width: 0.0006, color: pal.inks[1], alpha: 0.8, t: o });
    }
    if (showTrace) {
      const yc = h - margin - 0.07;
      const path: number[] = [];
      const N = 480;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const e = f.envelope[Math.min(f.envelope.length - 1, Math.floor(t * f.envelope.length))];
        path.push(x0 + t * (x1 - x0), yc + 0.05 * Math.pow(e, 1.3) * (i % 2 ? 1 : -1));
      }
      trace = { path, closed: false, color: pal.accent, width: 0.0007 };
    }
  }

  return {
    kind: 'echo', w, h, ground: pal.ground,
    dots: new Float32Array(dots), dotT: new Float32Array(dotT), dotColorIdx: new Uint8Array(dotC), dotColor: colors,
    arcs, trace, stats: { dots: dots.length / 4, slots, snappedToBeat: snapped },
  };
}
