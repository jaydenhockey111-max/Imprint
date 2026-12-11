// Renders curated artworks used by the landing prototypes (public/art/*.webp via PIL).
import { withHarness } from './render.mjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
export const CURATED = [
  { name: 'flow-piano-bone', family: 'flow', recording: 'piano', seed: '1407', palette: 'bone', width: 1600, height: 2000 },
  { name: 'flow-voice-nocturne', family: 'flow', recording: 'voice', seed: '12', palette: 'nocturne', width: 1600, height: 2000 },
  { name: 'flow-lullaby-celadon', family: 'flow', recording: 'lullaby', seed: '3', palette: 'celadon', width: 1600, height: 2000 },
  { name: 'flow-heartbeat-oxblood', family: 'flow', recording: 'heartbeat', seed: '8', palette: 'oxblood', width: 1600, height: 2000 },
  { name: 'flow-voice-wide-nocturne', family: 'flow', recording: 'voice', seed: '12', palette: 'nocturne', width: 2400, height: 1350 },
  { name: 'echo-piano-indigo', family: 'echo', recording: 'piano', seed: '7', palette: 'indigo', width: 1600, height: 2000 },
  { name: 'echo-heartbeat-bone', family: 'echo', recording: 'heartbeat', seed: '4', palette: 'bone', width: 1600, height: 2000 },
  { name: 'echo-lullaby-ember', family: 'echo', recording: 'lullaby', seed: '9', palette: 'ember', width: 1600, height: 2000 },
  { name: 'echo-groove-score-dune', family: 'echo', recording: 'groove', seed: '2', palette: 'dune', width: 2400, height: 1350, params: { layout: 'score', trace: true } },
  { name: 'matter-lullaby-bone', family: 'matter', recording: 'lullaby', seed: '2', palette: 'bone', width: 1600, height: 2000 },
  { name: 'matter-voice-nocturne', family: 'matter', recording: 'voice', seed: '8', palette: 'nocturne', width: 1600, height: 2000 },
  { name: 'matter-groove-ember', family: 'matter', recording: 'groove', seed: '6', palette: 'ember', width: 1600, height: 2000 },
  { name: 'matter-piano-celadon', family: 'matter', recording: 'piano', seed: '18', palette: 'celadon', width: 1600, height: 2000 },
  { name: 'matter-rain-oxblood', family: 'matter', recording: 'rain', seed: '22', palette: 'oxblood', width: 1600, height: 2000 },
  { name: 'matter-heartbeat-indigo', family: 'matter', recording: 'heartbeat', seed: '13', palette: 'indigo', width: 1600, height: 2000 },
  ...['voice', 'lullaby', 'heartbeat', 'piano', 'rain', 'groove'].map((rec) => ({ name: `matter-${rec}-mineral`, family: 'matter', recording: rec, seed: '6', palette: 'mineral', width: 1000, height: 1250 })),
  { name: 'matter-groove-mineral-hero', family: 'matter', recording: 'groove', seed: '6', palette: 'mineral', width: 1600, height: 2000 },
  { name: 'flow-groove-mineral', family: 'flow', recording: 'groove', seed: '6', palette: 'mineral', width: 1000, height: 1250 },
  { name: 'echo-groove-mineral', family: 'echo', recording: 'groove', seed: '6', palette: 'mineral', width: 1000, height: 1250 },
];
const only = process.argv[2];
mkdirSync('/tmp/imprint-curated', { recursive: true });
mkdirSync('public/art', { recursive: true });
await withHarness(async ({ render, save }) => {
  for (const c of CURATED) {
    if (only && !c.name.includes(only)) continue;
    const r = await render(c);
    const png = `/tmp/imprint-curated/${c.name}.png`;
    save(png, r.url);
    execFileSync('python3', ['-c', `from PIL import Image; im=Image.open('${png}').convert('RGB'); im.save('public/art/${c.name}.webp','WEBP',quality=86); im.resize((im.width//2, im.height//2), Image.LANCZOS).save('public/art/${c.name}-sm.webp','WEBP',quality=84)`]);
    console.log(c.name, Math.round(r.ms) + 'ms', r.id);
  }
});
