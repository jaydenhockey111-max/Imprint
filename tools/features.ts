// Analyse the synthetic test recordings in Node and store their feature vectors.
import { writeFileSync } from 'node:fs';
import { readWav } from './wav.ts';
import { analyzeSamples } from '../src/engine/features/analyze.ts';
import { RECORDINGS } from '../src/data/recordings.ts';

const out: Record<string, unknown> = {};
for (const r of RECORDINGS) {
  const { samples, sampleRate } = readWav(`public/audio/${r.id}.wav`);
  out[r.id] = analyzeSamples(samples, sampleRate);
}
writeFileSync('src/data/features.json', JSON.stringify(out));
console.log('wrote', Object.keys(out).join(', '));
