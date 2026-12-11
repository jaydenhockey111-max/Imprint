// Render each composed mood (and a few seeds) to PNGs for visual review. Usage: node --experimental-strip-types tools/mood-sheet.ts outDir [format]
import { writeFileSync, mkdirSync } from 'node:fs';
import { generateFlow2 } from '../src/engine/families/flow2.ts';
import { rasterize } from '../src/engine/raster.ts';
import { MOODS } from '../src/engine/studio/moods.ts';
import { newProject, toConfig } from '../src/engine/studio/project.ts';
import { getFormat } from '../src/engine/studio/formats.ts';
import { encodePNG } from './png.ts';
const out = process.argv[2] || 'tmp-moods';
const fmt = (process.argv[3] || 'poster') as any;
const seeds = (process.argv[4] || '1407').split(',');
mkdirSync(out, { recursive: true });
const f = getFormat(fmt);
const W = 480, H = Math.round(480 * f.H / f.W);
for (const m of MOODS) for (const seed of seeds) {
  const p = { ...newProject(seed, m.id), format: fmt };
  const cfg = toConfig(p);
  const t0 = performance.now();
  const scene = generateFlow2(cfg, W / H);
  const t1 = performance.now();
  const px = rasterize(scene, W, H);
  const t2 = performance.now();
  writeFileSync(`${out}/${fmt}-${m.id}-${seed}.png`, encodePNG(px, W, H));
  console.log(m.id, seed, `gen ${Math.round(t1 - t0)}ms raster ${Math.round(t2 - t1)}ms strands ${scene.stats.strands}`);
}
