// Phase 1.5 FLOW contact sheets, rendered in Node with the production engine and ink rasterizer.
// Writes raw PNGs + a manifest to /tmp/imprint-p15; tools/compose-p15.py lays them out.
// node --experimental-strip-types tools/flow2-sheets.ts
import { writeFileSync, mkdirSync } from 'node:fs';
import features from '../src/data/features.json' with { type: 'json' };
import { generateFlow2 } from '../src/engine/families/flow2.ts';
import { rasterize } from '../src/engine/raster.ts';
import { encodePNG } from './png.ts';
import { createHash } from 'node:crypto';
const RAW = '/tmp/imprint-p15';
mkdirSync(RAW, { recursive: true });
const F = features as Record<string, any>;
const sheets: any[] = [];
const timings: number[] = [];
function one(name: string, rec: string, seed: string, pal: string, params: Record<string, unknown> = {}, W = 480, H = 600) {
  const cfg = { algorithmVersion: 'flow@2', seed, features: F[rec], palette: pal, params: { ...params, aspect: Math.round((W / H) * 1e4) / 1e4 } };
  const t = performance.now();
  const s = generateFlow2(cfg as any, W / H);
  const img = rasterize(s, W, H, { bandRows: 1024 });
  const ms = performance.now() - t;
  timings.push(ms);
  const file = `${RAW}/${name}.png`;
  writeFileSync(file, encodePNG(img, W, H));
  return { file, ms: Math.round(ms), hash: createHash('sha1').update(img).digest('hex').slice(0, 12), stats: s.stats };
}
const RECS = ['voice', 'lullaby', 'heartbeat', 'piano', 'rain', 'groove'];
// 1. The three rendering approaches compared
const styles: any[] = [];
for (const [rec, seed, pal] of [['voice', '7', 'bone'], ['piano', '7', 'nocturne'], ['groove', '7', 'indigo']]) for (const st of ['silk', 'tress', 'vapour'])
  styles.push({ ...one(`styles-${rec}-${st}`, rec, seed, pal, { style: st }), label: `${st} · ${rec} · ${pal}` });
sheets.push({ id: 'flow2-styles', title: 'FLOW v2: three rendering approaches (silk selected)', cols: 9, items: styles });
// 2. Seeds
const seeds: any[] = [];
for (let i = 1; i <= 12; i++) seeds.push({ ...one(`seed-${i}`, 'voice', String(i), i % 2 ? 'nocturne' : 'bone'), label: `seed ${i}` });
sheets.push({ id: 'flow2-seeds', title: 'FLOW v2: twelve seeds of one voice note (seed sets the gesture; audio sets everything inside it)', cols: 6, items: seeds });
// 3. Audio
const audio: any[] = [];
for (const r of RECS) audio.push({ ...one(`audio-${r}`, r, '7', 'bone'), label: r });
for (const r of RECS) audio.push({ ...one(`audio-n-${r}`, r, '21', 'nocturne'), label: r });
sheets.push({ id: 'flow2-audio', title: 'FLOW v2: six recordings, same seed and palette (two seeds)', cols: 6, items: audio });
// 4. Palettes
const pals: any[] = [];
for (const p of ['bone', 'nocturne', 'celadon', 'oxblood', 'indigo', 'ember', 'dune', 'mineral']) pals.push({ ...one(`pal-${p}`, 'lullaby', '21', p), label: p });
sheets.push({ id: 'flow2-palettes', title: 'FLOW v2: eight palettes', cols: 8, items: pals });
// 5. Customization
const cust: any[] = [];
for (const [l, pr] of [['default', {}], ['density 1.6', { density: 1.6 }], ['calm (turbulence 0.4)', { flow: 0.4 }], ['wild (turbulence 1.8)', { flow: 1.8 }], ['heavier ink', { weight: 1.7 }], ['long strands', { length: 1.6 }], ['no sheen', { sheen: 0 }], ['more air', { air: 0.95 }]] as const)
  cust.push({ ...one(`custom-${l.replace(/[^a-z0-9]+/g, '-')}`, 'heartbeat', '9', 'oxblood', pr as any), label: l });
sheets.push({ id: 'flow2-custom', title: 'FLOW v2: customization (heartbeat, oxblood)', cols: 8, items: cust });
// 6. Determinism
const a = one('det-a', 'voice', '42', 'bone', {}, 600, 750), b = one('det-b', 'voice', '42', 'bone', {}, 600, 750), c = one('det-c', 'voice', '43', 'bone', {}, 600, 750);
// 7. High resolution
const hr = one('hires', 'lullaby', '21', 'indigo', {}, 4800, 6000);
const med = [...timings].sort((x, y) => x - y)[Math.floor(timings.length / 2)];
writeFileSync(`${RAW}/manifest.json`, JSON.stringify({ sheets, determinism: { sameHash: a.hash === b.hash, a: a.hash, b: b.hash, seedChange: c.hash, differs: c.hash !== a.hash }, hires: { w: 4800, h: 6000, ms: hr.ms, stats: hr.stats }, thumbMedianMs: Math.round(med), node: process.version }, null, 1));
console.log('det', a.hash, b.hash, c.hash, 'hires', hr.ms, 'ms', 'median thumb', Math.round(med));
