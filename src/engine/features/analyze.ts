// Audio feature extraction. Pure TypeScript: runs in a Worker, the main thread or Node.
// Input: mono PCM samples (Float32Array, -1..1) and their sample rate.
// Output: a small, quantized feature object. Raw audio is never part of the output.

import { fft } from './fft.ts';

export const FEATURE_VERSION = 1;
export const ENVELOPE_LEN = 96;
export const BAND_COUNT = 16;
export const SPECTRO_TIME = 96;
const FMIN = 50;
const FMAX = 10000;

export interface AudioFeatures {
  v: number;
  duration: number; // seconds
  loudness: number; // 0..1, overall RMS mapped from -60..0 dBFS
  dynamics: number; // 0..1, spread between quiet and loud passages
  envelope: number[]; // ENVELOPE_LEN values, 0..1, dB relative to the loudest moment (48 dB range)
  bands: number[]; // BAND_COUNT log-spaced bands 50 Hz–10 kHz, 0..1 relative to the strongest band (60 dB range)
  spectro: number[][]; // SPECTRO_TIME x BAND_COUNT, 0..1 relative to global max (60 dB range)
  centroid: number; // 0..1 brightness, position of the spectral centroid on a log axis 50 Hz–10 kHz
  flatness: number; // 0..1, tonal (0) to noise-like (1)
  flux: number; // 0..1, how quickly the spectrum changes
  onsetRate: number; // detected onsets per second
  onsets: number[]; // onset times, 0..1 of the duration (at most 96)
  tempo: number; // beats per minute, 0 when no confident pulse
  tempoConfidence: number; // 0..1
  silence: number; // 0..1 share of frames that are effectively silent
  pitch: number; // 0..1 dominant fundamental on a log axis 60–1000 Hz, 0 when unpitched
}

const q = (x: number, d = 3) => {
  const m = 10 ** d;
  const r = Math.round(x * m) / m;
  return Object.is(r, -0) ? 0 : r;
};
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const db = (p: number) => 10 * Math.log10(p + 1e-12);

export class AnalysisError extends Error {
  code: 'empty' | 'too-short';
  constructor(code: 'empty' | 'too-short', message: string) {
    super(message);
    this.code = code;
  }
}

export interface AnalyzeOptions {
  onProgress?: (p: number) => void;
  signal?: { aborted: boolean };
}

export function analyzeSamples(samples: Float32Array, sampleRate: number, opts: AnalyzeOptions = {}): AudioFeatures {
  const duration = samples.length / sampleRate;
  if (samples.length === 0) throw new AnalysisError('empty', 'The recording contains no audio samples.');
  if (duration < 0.5) throw new AnalysisError('too-short', 'The recording is shorter than half a second.');

  const N = 2048;
  // Keep the analysis bounded for long recordings: at most ~3000 frames.
  const maxFrames = 3000;
  let hop = 512 * Math.max(1, Math.ceil((samples.length - N) / 512 / maxFrames));
  if (sampleRate > 30000) hop *= 2;
  const frames = Math.max(1, Math.floor((samples.length - N) / hop) + 1);

  // Hann window
  const win = new Float64Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));

  // Band edges (log spaced) in FFT bins
  const binHz = sampleRate / N;
  const edges: number[] = [];
  for (let b = 0; b <= BAND_COUNT; b++) {
    const f = FMIN * Math.pow(FMAX / FMIN, b / BAND_COUNT);
    edges.push(Math.max(1, Math.min(N / 2 - 1, Math.round(f / binHz))));
  }
  const kMin = edges[0], kMax = edges[BAND_COUNT];

  const frameRms = new Float64Array(frames);
  const frameBands = new Float64Array(frames * BAND_COUNT);
  const centroidNum = new Float64Array(frames);
  const centroidDen = new Float64Array(frames);
  const flatArr = new Float64Array(frames);
  const fluxArr = new Float64Array(frames);
  const pitchArr = new Float64Array(frames);
  let prevMag: Float64Array | null = null;

  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const mag = new Float64Array(N / 2);

  for (let f = 0; f < frames; f++) {
    if (opts.signal?.aborted) throw new DOMExceptionLike('Analysis cancelled.');
    const off = f * hop;
    let sum2 = 0;
    for (let i = 0; i < N; i++) {
      const s = samples[off + i] ?? 0;
      sum2 += s * s;
      re[i] = s * win[i];
      im[i] = 0;
    }
    frameRms[f] = Math.sqrt(sum2 / N);
    fft(re, im);
    let total = 0;
    for (let k = 0; k < N / 2; k++) {
      const p = re[k] * re[k] + im[k] * im[k];
      mag[k] = p;
      total += p;
    }
    // bands
    for (let b = 0; b < BAND_COUNT; b++) {
      let s = 0;
      const a = edges[b], e = Math.max(edges[b + 1], a + 1);
      for (let k = a; k < e; k++) s += mag[k];
      frameBands[f * BAND_COUNT + b] = s / (e - a);
    }
    // centroid on log axis, flatness, in analysis range
    let num = 0, den = 0, logSum = 0, linSum = 0, cnt = 0;
    for (let k = kMin; k < kMax; k++) {
      const p = mag[k];
      const lf = Math.log2((k * binHz) / FMIN) / Math.log2(FMAX / FMIN);
      num += p * lf; den += p;
      logSum += Math.log(p + 1e-12); linSum += p; cnt++;
    }
    centroidNum[f] = num; centroidDen[f] = den;
    flatArr[f] = Math.exp(logSum / cnt) / (linSum / cnt + 1e-12);
    // spectral flux on loudness-normalized magnitude
    const norm = total > 0 ? 1 / Math.sqrt(total) : 0;
    let flux = 0;
    if (prevMag) {
      for (let k = kMin; k < kMax; k++) {
        const m = Math.sqrt(mag[k]) * norm;
        const d = m - prevMag[k];
        if (d > 0) flux += d;
      }
    } else prevMag = new Float64Array(N / 2);
    for (let k = kMin; k < kMax; k++) prevMag[k] = Math.sqrt(mag[k]) * norm;
    fluxArr[f] = flux;
    // crude pitch: strongest peak 60-1000 Hz via harmonic sum
    let best = 0, bestK = 0;
    const k0 = Math.max(2, Math.round(60 / binHz)), k1 = Math.round(1000 / binHz);
    for (let k = k0; k <= k1; k++) {
      let hs = mag[k];
      if (2 * k < N / 2) hs += 0.6 * mag[2 * k];
      if (3 * k < N / 2) hs += 0.4 * mag[3 * k];
      if (hs > best) { best = hs; bestK = k; }
    }
    pitchArr[f] = total > 0 && best / total > 0.08 ? bestK * binHz : 0;
    if (opts.onProgress && f % 64 === 0) opts.onProgress(f / frames);
  }

  // Loudness and silence
  const rmsDb = Array.from(frameRms, (r) => 20 * Math.log10(r + 1e-9));
  const peakDb = Math.max(...rmsDb);
  const silentFrame = rmsDb.map((d) => d < -55 || d < peakDb - 45);
  const silence = silentFrame.filter(Boolean).length / frames;
  let allSum2 = 0;
  for (let i = 0; i < samples.length; i++) allSum2 += samples[i] * samples[i];
  const overallDb = 20 * Math.log10(Math.sqrt(allSum2 / samples.length) + 1e-9);
  const loudness = clamp01((overallDb + 60) / 60);

  if (peakDb < -60) {
    // Near-silent recording: a defined "quiet" feature set rather than noise amplification.
    return quietFeatures(duration);
  }

  // Envelope buckets (RMS per bucket, dB relative to peak bucket)
  const envelope: number[] = [];
  const bucketDb: number[] = [];
  for (let i = 0; i < ENVELOPE_LEN; i++) {
    const a = Math.floor((i / ENVELOPE_LEN) * frames);
    const b = Math.max(a + 1, Math.floor(((i + 1) / ENVELOPE_LEN) * frames));
    let s = 0;
    for (let f = a; f < b; f++) s += frameRms[Math.min(f, frames - 1)] ** 2;
    bucketDb.push(10 * Math.log10(s / (b - a) + 1e-18));
  }
  const maxB = Math.max(...bucketDb);
  for (const d of bucketDb) envelope.push(q(clamp01((d - (maxB - 48)) / 48)));
  const sortedDb = [...bucketDb].sort((x, y) => x - y);
  const p10 = sortedDb[Math.floor(0.1 * (sortedDb.length - 1))];
  const p95 = sortedDb[Math.floor(0.95 * (sortedDb.length - 1))];
  const dynamics = clamp01((p95 - p10) / 40);

  // Bands (average over non-silent frames)
  const bandsP = new Float64Array(BAND_COUNT);
  let voiced = 0;
  for (let f = 0; f < frames; f++) {
    if (silentFrame[f]) continue;
    voiced++;
    for (let b = 0; b < BAND_COUNT; b++) bandsP[b] += frameBands[f * BAND_COUNT + b];
  }
  const bandDb = Array.from(bandsP, (p) => db(p / Math.max(1, voiced)));
  const maxBand = Math.max(...bandDb);
  const bands = bandDb.map((d) => q(clamp01((d - (maxBand - 60)) / 60)));

  // Spectrogram (time slices x bands)
  const spectroDb: number[][] = [];
  let gMax = -Infinity;
  for (let t = 0; t < SPECTRO_TIME; t++) {
    const a = Math.floor((t / SPECTRO_TIME) * frames);
    const b = Math.max(a + 1, Math.floor(((t + 1) / SPECTRO_TIME) * frames));
    const row: number[] = [];
    for (let k = 0; k < BAND_COUNT; k++) {
      let s = 0;
      for (let f = a; f < b; f++) s += frameBands[Math.min(f, frames - 1) * BAND_COUNT + k];
      const d = db(s / (b - a));
      row.push(d);
      if (d > gMax) gMax = d;
    }
    spectroDb.push(row);
  }
  const spectro = spectroDb.map((row) => row.map((d) => q(clamp01((d - (gMax - 60)) / 60))));

  // Centroid, flatness (power-weighted over non-silent frames)
  let cn = 0, cd = 0, fl = 0;
  for (let f = 0; f < frames; f++) {
    if (silentFrame[f]) continue;
    cn += centroidNum[f]; cd += centroidDen[f]; fl += flatArr[f];
  }
  const centroid = clamp01(cd > 0 ? cn / cd : 0.5);
  const flatness = clamp01(Math.sqrt(fl / Math.max(1, voiced)) * 1.6);

  // Flux and onsets (adaptive threshold peak picking)
  const hopSec = hop / sampleRate;
  const fluxMean = fluxArr.reduce((s, x) => s + x, 0) / frames;
  const flux = clamp01(Math.log2(1 + fluxMean) / Math.log2(9));
  const onsetsIdx: number[] = [];
  const W = Math.max(3, Math.round(0.25 / hopSec));
  const minGap = Math.max(1, Math.round(0.08 / hopSec));
  let last = -minGap;
  for (let f = 1; f < frames - 1; f++) {
    if (silentFrame[f]) continue;
    const v = fluxArr[f];
    if (v < fluxArr[f - 1] || v < fluxArr[f + 1]) continue;
    let s = 0, c = 0;
    for (let k = Math.max(0, f - W); k <= Math.min(frames - 1, f + W); k++) { s += fluxArr[k]; c++; }
    const local = s / c;
    if (v > local * 1.5 + 0.05 && f - last >= minGap) { onsetsIdx.push(f); last = f; }
  }
  const onsetRate = onsetsIdx.length / duration;
  const onsets = onsetsIdx.slice(0, 96).map((f) => q((f * hop + N / 2) / samples.length));

  // Tempo: autocorrelation of the flux curve, 60–180 BPM
  let tempo = 0, tempoConfidence = 0;
  if (duration >= 3 && onsetsIdx.length >= 6) {
    // Smoothed onset train (more robust than raw flux on percussive and tonal material alike)
    const train = new Float64Array(frames);
    for (const f of onsetsIdx) for (let d = -2; d <= 2; d++) if (f + d >= 0 && f + d < frames) train[f + d] += Math.exp(-(d * d) / 2) * fluxArr[f];
    const tm = train.reduce((a, b) => a + b, 0) / frames;
    const x = Array.from(train, (v) => v - tm);
    const lagMin = Math.round(60 / 180 / hopSec), lagMax = Math.round(60 / 60 / hopSec);
    let bestLag = 0, bestV = -Infinity, sumV = 0, cnt = 0;
    let zero = 0;
    for (let i = 0; i < x.length; i++) zero += x[i] * x[i];
    const ac = (lag: number) => {
      if (lag >= x.length - 1) return 0;
      let s = 0;
      for (let i = 0; i + lag < x.length; i++) s += x[i] * x[i + lag];
      return s / (x.length - lag);
    };
    const acCache = new Map<number, number>();
    const A = (lag: number) => { let v = acCache.get(lag); if (v === undefined) { v = ac(lag); acCache.set(lag, v); } return v; };
    for (let lag = lagMin; lag <= Math.min(lagMax, x.length - 2); lag++) {
      // Comb over the beat and its multiples (bar-level periodicity), with a mild log-Gaussian prior near 110 BPM.
      const s = A(lag) + 0.5 * A(2 * lag) + 0.33 * A(4 * lag);
      sumV += Math.max(0, A(lag)); cnt++;
      const bpm = 60 / (lag * hopSec);
      const w = Math.exp(-0.5 * (Math.log2(bpm / 110) / 1.0) ** 2);
      if (s * w > bestV) { bestV = s * w; bestLag = lag; }
    }
    bestV = A(bestLag);
    const meanV = sumV / Math.max(1, cnt);
    const conf = zero > 0 ? clamp01((bestV / (zero / x.length)) * 2) : 0;
    tempoConfidence = conf * clamp01(bestV / (meanV * 2 + 1e-12));
    if (tempoConfidence > 0.2 && bestLag > 0) tempo = Math.round(60 / (bestLag * hopSec));
  }

  // Dominant pitch (median of voiced pitched frames)
  const pitched = Array.from(pitchArr).filter((p, i) => p > 0 && !silentFrame[i]).sort((a, b) => a - b);
  const pitchHz = pitched.length > frames * 0.15 ? pitched[Math.floor(pitched.length / 2)] : 0;
  const pitch = pitchHz > 0 ? clamp01(Math.log2(pitchHz / 60) / Math.log2(1000 / 60)) : 0;

  opts.onProgress?.(1);
  return {
    v: FEATURE_VERSION,
    duration: q(duration, 2),
    loudness: q(loudness),
    dynamics: q(dynamics),
    envelope,
    bands,
    spectro,
    centroid: q(centroid),
    flatness: q(flatness),
    flux: q(flux),
    onsetRate: q(onsetRate, 2),
    onsets,
    tempo,
    tempoConfidence: q(tempoConfidence),
    silence: q(silence),
    pitch: q(pitch),
  };
}

export function quietFeatures(duration: number): AudioFeatures {
  return {
    v: FEATURE_VERSION, duration: q(duration, 2), loudness: 0, dynamics: 0,
    envelope: new Array(ENVELOPE_LEN).fill(0), bands: new Array(BAND_COUNT).fill(0),
    spectro: Array.from({ length: SPECTRO_TIME }, () => new Array(BAND_COUNT).fill(0)),
    centroid: 0.5, flatness: 0, flux: 0, onsetRate: 0, onsets: [], tempo: 0, tempoConfidence: 0, silence: 1, pitch: 0,
  };
}

class DOMExceptionLike extends Error {
  name = 'AbortError';
}

/** Derived scalar summaries used by the art families. */
export function summarize(f: AudioFeatures) {
  const lowBands = f.bands.slice(0, 5).reduce((s, x) => s + x, 0) / 5;
  const midBands = f.bands.slice(5, 11).reduce((s, x) => s + x, 0) / 6;
  const highBands = f.bands.slice(11).reduce((s, x) => s + x, 0) / 5;
  const envMean = f.envelope.reduce((s, x) => s + x, 0) / f.envelope.length;
  const rhythm = clamp01(f.onsetRate / 6);
  return { lowBands, midBands, highBands, envMean, rhythm };
}
