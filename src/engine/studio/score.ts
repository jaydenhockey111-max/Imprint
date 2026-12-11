// The "score": a small, honest picture of what shaped a piece, shown beside the artwork and on share cards.
// It only restates the fixed mappings in moods.ts (or the measured loudness of a recording). It never
// interprets what an input means.
import type { AudioFeatures } from '../features/analyze.ts';
import { dateDigits, getMood, wordNotes } from './moods.ts';
import { formatDate, type Project } from './project.ts';

export interface Score {
  kind: 'word' | 'date' | 'feeling' | 'sound';
  /** Values 0..1 in order, one per mark. null is a rest (a space in a phrase). */
  values: (number | null)[];
  /** Label under each mark (letters or digits); empty for continuous lines. */
  marks: string[];
  /** The input in the person's own terms, e.g. “juniper” or 14.06.2025. */
  title: string;
  /** One plain sentence: how the input became the shape. */
  how: string;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** The scores for a project, most specific first (a piece can carry a word and a date at once). */
export function scoresOf(p: Project, features: AudioFeatures): Score[] {
  if (p.mode === 'audio' && p.audio) {
    return [{
      kind: 'sound', values: features.envelope.filter((_, i) => i % 2 === 0), marks: [], title: 'Your sound',
      how: 'The loudness of the sound, left to right, sets the width of the shape; its pitch sets where it sits; its attacks become the knots.',
    }];
  }
  const out: Score[] = [];
  const x = p.personal ?? {};
  const notes = wordNotes(x.words);
  if (notes.some((n) => n !== null)) {
    const letters = (x.words ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, '').replace(/ +/g, ' ').trim().slice(0, 24).split('');
    out.push({ kind: 'word', values: notes, marks: letters, title: `“${x.words!.trim()}”`, how: 'Each letter, in order, sets where the line sits: a low, z high. Each letter also starts a new accent.' });
  }
  const digits = dateDigits(x.date);
  if (digits.length) out.push({ kind: 'date', values: digits.map((d) => d / 9), marks: digits.map(String), title: formatDate(x.date!), how: 'Each digit, in order, is one swell of the shape: 0 quiet, 9 strong. Sevens, eights and nines add accents.' });
  const m = getMood(p.mood);
  const k = x.intensity ?? 0.5;
  out.push({
    kind: 'feeling', values: features.envelope.filter((_, i) => i % 2 === 0), marks: [], title: m.name,
    how: `${m.line} Intensity ${pct(k)}${Math.abs(k - 0.5) < 0.01 ? ', as designed' : k > 0.5 ? ': louder, busier, more turbulent' : ': quieter and calmer'}.`
      + (out.length === 0 && p.sealed ? ` Its maker also used ${p.sealed.inputs.map((i) => `a ${i}`).join(' and ')} and kept ${p.sealed.inputs.length > 1 ? 'them' : 'it'} private.` : ''),
  });
  return out;
}
