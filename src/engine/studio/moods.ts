// Composed moods: the no-audio way to make an artwork.
// A mood is a pure function from (mood, seed) to a feature vector with the same shape the audio
// analysis produces, plus a starting point for the visible controls. Nothing here is measured from
// sound, and the config that uses these features is always labelled `source.kind = 'composed'`.

import { createRng } from '../prng.ts';
import { BAND_COUNT, ENVELOPE_LEN, FEATURE_VERSION, SPECTRO_TIME, type AudioFeatures } from '../features/analyze.ts';
import type { FlowGesture } from '../families/flow2.ts';

export const COMPOSE_VERSION = 1;

export type MoodId = 'serene' | 'euphoric' | 'melancholic' | 'energetic' | 'ethereal' | 'intense';

interface Shape {
  duration: number;
  /** Envelope over time t in 0..1, before seeded variation. */
  env: (t: number, r: number) => number;
  /** Centre (0..1 across the bands) and width of the spectral body; drift is how far the centre wanders. */
  centre: number; width: number; drift: number;
  /** Spectral change per frame (0..1): steady sound combs strands straight, changing sound frays them. */
  change: number;
  onsets: number; onsetBias: number; // count, and where they cluster (0 = early, 1 = late, 0.5 = even)
  flatness: number; tempo: number; loudness: number; dynamics: number; pitch: number;
}

export interface Mood {
  id: MoodId;
  name: string;
  line: string;
  shape: Shape;
  /** Starting controls; the person can change all of them. */
  start: { palette: string; texture: number; movement: number; gesture: FlowGesture; bend: number; air: number; sheen: number; weight: number };
}

const smooth = (a: number, b: number, x: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

export const MOODS: Mood[] = [
  {
    id: 'serene', name: 'Serene', line: 'One slow current, combed smooth, with room to breathe.',
    shape: {
      duration: 48, env: (t) => 0.55 + 0.35 * Math.sin(Math.PI * t) ** 1.5, centre: 0.38, width: 0.22, drift: 0.05,
      change: 0.03, onsets: 2, onsetBias: 0.5, flatness: 0.04, tempo: 0, loudness: 0.6, dynamics: 0.6, pitch: 0.35,
    },
    start: { palette: 'celadon', texture: 0.3, movement: 0.12, gesture: 'sweep', bend: 0.55, air: 0.85, sheen: 0.5, weight: 0.85 },
  },
  {
    id: 'euphoric', name: 'Euphoric', line: 'A rising arc that blooms into light at its peak.',
    shape: {
      duration: 36, env: (t, r) => 0.25 + 0.75 * smooth(0, 0.72, t) * (1 - 0.35 * smooth(0.86, 1, t)) + 0.08 * Math.sin(t * 40 + r * 6),
      centre: 0.62, width: 0.42, drift: 0.12, change: 0.22, onsets: 22, onsetBias: 0.7, flatness: 0.12, tempo: 126, loudness: 0.8, dynamics: 0.7, pitch: 0.6,
    },
    start: { palette: 'ember', texture: 0.6, movement: 0.5, gesture: 'arc', bend: 1.25, air: 0.4, sheen: 0.9, weight: 1.05 },
  },
  {
    id: 'melancholic', name: 'Melancholic', line: 'A long fall in deep blue, thinning to almost nothing.',
    shape: {
      duration: 60, env: (t) => 0.95 * Math.exp(-2.4 * t) + 0.18 * Math.exp(-((t - 0.78) ** 2) / 0.006), centre: 0.24, width: 0.16, drift: 0.04,
      change: 0.07, onsets: 4, onsetBias: 0.2, flatness: 0.06, tempo: 0, loudness: 0.4, dynamics: 0.85, pitch: 0.22,
    },
    start: { palette: 'indigo', texture: 0.35, movement: 0.28, gesture: 'sweep', bend: 0.35, air: 0.7, sheen: 0.45, weight: 1.1 },
  },
  {
    id: 'energetic', name: 'Energetic', line: 'A tight, pulsing wave with short, quick strands.',
    shape: {
      duration: 24, env: (t, r) => 0.45 + 0.5 * Math.abs(Math.sin(t * Math.PI * 9 + r)) ** 3, centre: 0.5, width: 0.5, drift: 0.25,
      change: 0.38, onsets: 40, onsetBias: 0.5, flatness: 0.28, tempo: 132, loudness: 0.85, dynamics: 0.6, pitch: 0.5,
    },
    start: { palette: 'oxblood', texture: 0.82, movement: 0.62, gesture: 'wave', bend: 1.3, air: 0.3, sheen: 0.6, weight: 1.1 },
  },
  {
    id: 'ethereal', name: 'Ethereal', line: 'Faint, high and weightless, mostly air.',
    shape: {
      duration: 52, env: (t, r) => 0.3 + 0.25 * Math.sin(Math.PI * t) + 0.1 * Math.sin(t * 7 + r * 3), centre: 0.78, width: 0.2, drift: 0.08,
      change: 0.05, onsets: 1, onsetBias: 0.5, flatness: 0.42, tempo: 0, loudness: 0.45, dynamics: 0.65, pitch: 0.75,
    },
    start: { palette: 'bone', texture: 0.12, movement: 0.34, gesture: 'arc', bend: 0.7, air: 1, sheen: 0.95, weight: 0.62 },
  },
  {
    id: 'intense', name: 'Intense', line: 'A wide, loud sweep torn open by deep vortices.',
    shape: {
      duration: 30, env: (t, r) => 0.7 + 0.3 * Math.abs(Math.sin(t * 23 + r * 2)) * smooth(0.05, 0.3, t), centre: 0.45, width: 0.7, drift: 0.3,
      change: 0.6, onsets: 30, onsetBias: 0.55, flatness: 0.45, tempo: 148, loudness: 0.95, dynamics: 0.45, pitch: 0.4,
    },
    start: { palette: 'nocturne', texture: 0.9, movement: 0.95, gesture: 'sweep', bend: 1.6, air: 0.12, sheen: 0.75, weight: 1.3 },
  },
];

export function getMood(id: string): Mood {
  return MOODS.find((m) => m.id === id) ?? MOODS[0];
}

const q = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 1000) / 1000;

/**
 * Optional personal inputs layered on a mood. Each one has a fixed, explainable mapping (see `scoreOf`):
 * - intensity scales how loud, busy and changeable the composed sound is (0.5 = the mood as designed);
 * - a date's digits become the swells of the envelope, in order (0 = quiet, 9 = loud);
 * - a word's letters become the melody line across the bands, in order (a = low, z = high).
 * None of this reads meaning into the input: the mapping is the whole story.
 */
export interface Personal { intensity?: number; date?: string; words?: string }

/** Digits of an ISO date (YYYY-MM-DD) in the order people write it here: day, month, year. */
export function dateDigits(date: string | undefined): number[] {
  const m = (date ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return [];
  return (m[3] + m[2] + m[1]).split('').map(Number);
}

/** Letters of a word or short phrase, normalised: accents removed, a–z kept, spaces kept as rests. */
export function wordNotes(words: string | undefined): (number | null)[] {
  const s = (words ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').replace(/ +/g, ' ').trim().slice(0, 24);
  return s.split('').map((c) => (c === ' ' ? null : (c.charCodeAt(0) - 97) / 25));
}

/** True when any personal input actually changes the features. */
export function hasPersonal(x?: Personal) {
  return !!x && ((x.intensity !== undefined && Math.abs(x.intensity - 0.5) > 1e-3) || dateDigits(x.date).length > 0 || wordNotes(x.words).some((n) => n !== null));
}

/** Smooth bump curve through a sequence of values spread evenly over t in 0..1. */
function through(values: number[], t: number) {
  const n = values.length;
  const x = t * n - 0.5;
  let s = 0, w = 0;
  for (let i = 0; i < n; i++) { const k = Math.exp(-((x - i) ** 2) / 0.32); s += values[i] * k; w += k; }
  return w > 0 ? s / w : 0;
}

/** Build a feature vector for a mood. Pure and deterministic for (mood, seed, personal). */
export function composeFeatures(moodId: string, seed: string, personal?: Personal): AudioFeatures {
  if (!hasPersonal(personal)) return composeMood(moodId, seed);
  const base = composeMood(moodId, seed);
  const k = Math.min(1, Math.max(0, personal!.intensity ?? 0.5));
  const gain = 0.55 + 0.9 * k; // 0.55 .. 1.45, 1 at 0.5
  const digits = dateDigits(personal!.date);
  const notes = wordNotes(personal!.words);
  const sung = notes.filter((n): n is number => n !== null);
  // envelope: the date's digits as swells (blended with the mood's own phrasing), then intensity
  const envelope = base.envelope.map((v, i) => {
    const t = i / (ENVELOPE_LEN - 1);
    const d = digits.length ? 0.18 + 0.82 * (through(digits, t) / 9) : v;
    const mixed = digits.length ? 0.72 * d + 0.28 * v : v;
    return q(0.5 + (mixed - 0.5) * (0.6 + 0.8 * k) + (k - 0.5) * 0.25);
  });
  // spectral body: the word's letters steer where the energy sits across the bands, slot by slot
  const spectro = base.spectro.map((row, ti) => {
    const t = ti / (SPECTRO_TIME - 1);
    const slot = Math.min(notes.length - 1, Math.floor(t * notes.length));
    const note = notes.length ? notes[slot] : null;
    const env = envelope[Math.min(ENVELOPE_LEN - 1, Math.round(t * (ENVELOPE_LEN - 1)))];
    return row.map((v, b) => {
      let x = v;
      if (sung.length) {
        const c = 0.08 + 0.84 * (note ?? 0.5);
        const body = Math.exp(-((b / (BAND_COUNT - 1) - c) ** 2) / (2 * 0.09 * 0.09));
        x = note === null ? v * 0.35 : 0.3 * v + 0.7 * (0.15 + 0.85 * body) * (0.3 + 0.7 * env);
      }
      return q(x * (0.75 + 0.25 * gain));
    });
  });
  // onsets: every letter starts a note; the date adds its strongest digits
  let onsets = [...base.onsets];
  if (sung.length) onsets = notes.map((n, i) => (n === null ? -1 : q((i + 0.12) / notes.length))).filter((x) => x >= 0);
  if (digits.length) {
    const strong = digits.map((d, i) => [d, (i + 0.5) / digits.length] as const).filter(([d]) => d >= 7).map(([, t]) => q(t));
    onsets = [...new Set([...onsets, ...strong])].sort((a, b) => a - b);
  }
  // intensity thins or multiplies onsets deterministically
  if (k < 0.45) onsets = onsets.filter((_, i) => i % 2 === 0);
  const bands = Array.from({ length: BAND_COUNT }, (_, b) => q(spectro.reduce((s, row) => s + row[b], 0) / SPECTRO_TIME / 0.9));
  const centroidAcc = sung.length ? 0.08 + 0.84 * (sung.reduce((a, b) => a + b, 0) / sung.length) + 0.1 : base.centroid;
  return {
    ...base,
    envelope, spectro, bands, onsets,
    loudness: q(base.loudness * (0.7 + 0.6 * k)),
    dynamics: q(base.dynamics * (digits.length ? 1.1 : 1)),
    flux: q(base.flux * gain),
    flatness: q(base.flatness * (0.8 + 0.4 * k)),
    centroid: q(centroidAcc),
    pitch: sung.length ? q(sung.reduce((a, b) => a + b, 0) / sung.length) : base.pitch,
    onsetRate: Math.round((onsets.length / base.duration) * 100) / 100,
    tempo: base.tempo ? Math.round(base.tempo * (0.85 + 0.3 * k)) : 0,
  };
}

function composeMood(moodId: string, seed: string): AudioFeatures {
  const m = getMood(moodId).shape;
  const rng = createRng(`compose@${COMPOSE_VERSION}|${moodId}|${seed}`);
  const r = rng.range(0, Math.PI * 2);
  // envelope with a little seeded breath so variations differ in their phrasing, not just their seed
  const wob = [rng.range(0, 6), rng.range(0, 6), rng.range(0.6, 1.4)];
  const envelope = Array.from({ length: ENVELOPE_LEN }, (_, i) => {
    const t = i / (ENVELOPE_LEN - 1);
    const breath = 0.06 * Math.sin(t * 11 * wob[2] + wob[0]) + 0.04 * Math.sin(t * 29 + wob[1]);
    return q(m.env(t, r) + breath);
  });
  const envAt = (t: number) => envelope[Math.min(ENVELOPE_LEN - 1, Math.round(t * (ENVELOPE_LEN - 1)))];
  // onsets, clustered by the mood
  const onsets: number[] = [];
  for (let i = 0; i < m.onsets; i++) {
    const u = rng();
    const t = m.onsetBias === 0.5 ? (i + rng.range(0.1, 0.9)) / m.onsets : Math.pow(u, m.onsetBias < 0.5 ? 2.2 : 0.45);
    onsets.push(q(Math.min(0.97, Math.max(0.03, t))));
  }
  onsets.sort((a, b) => a - b);
  // spectral body: a band of energy whose centre wanders like a melody line
  let c = m.centre;
  const spectro: number[][] = [];
  for (let ti = 0; ti < SPECTRO_TIME; ti++) {
    const t = ti / (SPECTRO_TIME - 1);
    c += rng.gauss() * m.drift * 0.08 + (m.centre - c) * 0.08;
    const hit = onsets.some((o) => Math.abs(o - t) < 0.012);
    const row: number[] = [];
    for (let b = 0; b < BAND_COUNT; b++) {
      const v = b / (BAND_COUNT - 1);
      const body = Math.exp(-((v - c) ** 2) / (2 * m.width * m.width));
      const harm = 0.45 * Math.exp(-((v - Math.min(1, c + 0.25)) ** 2) / (2 * (m.width * 0.5) ** 2));
      const jitter = rng.gauss() * m.change * 0.5;
      const burst = hit ? 0.35 * (0.5 + 0.5 * rng()) : 0;
      row.push(q((0.25 + 0.75 * envAt(t)) * (0.12 + 0.88 * Math.max(body, harm)) + jitter * 0.4 + burst + m.flatness * 0.25));
    }
    spectro.push(row);
  }
  const bands = Array.from({ length: BAND_COUNT }, (_, b) => q(spectro.reduce((s, row) => s + row[b], 0) / SPECTRO_TIME / 0.9));
  return {
    v: FEATURE_VERSION,
    duration: m.duration,
    loudness: q(m.loudness),
    dynamics: q(m.dynamics),
    envelope,
    bands,
    spectro,
    centroid: q(m.centre + 0.1),
    flatness: q(m.flatness),
    flux: q(m.change * 1.2),
    onsetRate: Math.round((m.onsets / m.duration) * 100) / 100,
    onsets,
    tempo: m.tempo,
    tempoConfidence: m.tempo ? 0.6 : 0,
    silence: 0,
    pitch: q(m.pitch),
  };
}
