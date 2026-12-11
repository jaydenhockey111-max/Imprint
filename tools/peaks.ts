// Waveform peaks for display only (not part of any artwork config): 720 min/max bins per recording.
import { writeFileSync } from 'node:fs';
import { readWav } from './wav.ts';
import { RECORDINGS } from '../src/data/recordings.ts';
const out: Record<string, number[]> = {};
for (const r of RECORDINGS) {
  const { samples } = readWav(`public/audio/${r.id}.wav`);
  const N = 720, arr: number[] = [];
  let peak = 0;
  for (const v of samples) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < N; i++) {
    const a = Math.floor((i / N) * samples.length), b = Math.floor(((i + 1) / N) * samples.length);
    let mx = 0;
    for (let k = a; k < b; k++) mx = Math.max(mx, Math.abs(samples[k]));
    arr.push(Math.round((mx / peak) * 1000) / 1000);
  }
  out[r.id] = arr;
}
writeFileSync('src/data/peaks.json', JSON.stringify(out));
