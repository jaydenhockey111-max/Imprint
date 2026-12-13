// Reproducible beta build: a normal `astro build`, then remove the internal routes and assets the beta doesn't use.
// Source code and the regular `npm run build` are untouched. Usage: npm run build:beta  (output: dist/)
import { execSync } from 'node:child_process';
import { rmSync, existsSync } from 'node:fs';
execSync('npx astro build', { stdio: 'inherit' });
const drop = [
  'legacy', 'studio', 'creative-lab', 'directions', 'dev', 'transformation', // internal routes
  'art', 'art2', 'art3', // legacy landing artwork
  'lab/hires', 'lab/p15', 'lab/sheets', 'lab/shots', 'lab/files', 'lab/photos', 'lab/tf', 'lab/tiles', // lab-only fixtures (examples use /lab/apollo17.jpg and /audio/piano.wav)
  'audio/groove.wav', 'audio/heartbeat.wav', 'audio/lullaby.wav', 'audio/rain.wav', 'audio/silence.wav', 'audio/voice.wav',
];
for (const p of drop) if (existsSync(`dist/${p}`)) rmSync(`dist/${p}`, { recursive: true });
console.log('Beta build ready in dist/. Removed:', drop.join(', '));
