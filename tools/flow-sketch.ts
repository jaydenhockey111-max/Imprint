// Node-side FLOW v2 renders for iteration and contact sheets.
// node --experimental-strip-types tools/flow-sketch.ts <out.png> <recording> <seed> <palette> <W>x<H> [paramsJSON]
import { writeFileSync } from 'node:fs';
import features from '../src/data/features.json' with { type: 'json' };
import { generateFlow2 } from '../src/engine/families/flow2.ts';
import { rasterize } from '../src/engine/raster.ts';
import { encodePNG } from './png.ts';
const [out, rec, seed, pal, size, params] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
const cfg = { algorithmVersion: 'flow@2', seed, features: (features as any)[rec], palette: pal, params: params ? JSON.parse(params) : {} };
let t = performance.now();
const s = generateFlow2(cfg as any, W / H);
const tg = performance.now() - t; t = performance.now();
const img = rasterize(s, W, H, { bandRows: 1024 });
const tr = performance.now() - t;
writeFileSync(out, encodePNG(img, W, H));
console.log(out, `gen ${tg.toFixed(0)}ms raster ${tr.toFixed(0)}ms`, JSON.stringify(s.stats));
