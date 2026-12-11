// FLOW v2 in a Web Worker: geometry, ink rasterization and the transformation's data never block the page.
import { generateFlow2 } from '../engine/families/flow2.ts';
import { InkBuffer } from '../engine/raster.ts';
import type { ImprintConfig } from '../engine/config.ts';

export interface FlowJob {
  id: number;
  cfg: ImprintConfig;
  W: number; H: number;
  /** Post intermediate frames while ink is deposited in recording order (draw-in). */
  frames?: number;
  /** Also return data the transformation needs (spine, strand midpoints, a low-res time map). */
  extras?: { mids: number; tmW: number; tmH: number };
}

self.onmessage = (e: MessageEvent<FlowJob>) => {
  const job = e.data;
  const t0 = performance.now();
  const scene = generateFlow2(job.cfg, job.W / job.H);
  const n = scene.alpha.length;
  const index = new Uint32Array(n).map((_, i) => i).sort((a, b) => scene.order[a] - scene.order[b]);
  const buf = new InkBuffer(job.W, job.H, 0, job.H);
  const frames = Math.max(1, job.frames ?? 1);
  let done = 0;
  for (let f = 1; f <= frames; f++) {
    const target = Math.round((n * f) / frames);
    buf.deposit(scene, done, target, index);
    done = target;
    const px = buf.toRGBA(scene);
    const msg: Record<string, unknown> = { id: job.id, kind: f === frames ? 'done' : 'frame', progress: f / frames, W: job.W, H: job.H, px, ms: performance.now() - t0, stats: scene.stats };
    if (f === frames && job.extras) Object.assign(msg, extras(scene, index, job.extras));
    (self as unknown as Worker).postMessage(msg, [px.buffer]);
  }
};

function extras(scene: ReturnType<typeof generateFlow2>, index: Uint32Array, o: NonNullable<FlowJob['extras']>) {
  const n = index.length;
  // strand midpoints in recording order, with their colour (as emitted light / absorbed ink) and time
  const M = Math.min(o.mids, n);
  const mids = new Float32Array(M * 2), mcol = new Float32Array(M * 3), mt = new Float32Array(M);
  for (let i = 0; i < M; i++) {
    const s = index[Math.floor((i / M) * n)];
    const a = scene.start[s], b = scene.start[s + 1];
    const m = (a + b) >> 1;
    mids[i * 2] = scene.pts[m * 2] / scene.w; mids[i * 2 + 1] = scene.pts[m * 2 + 1] / scene.h;
    for (let c = 0; c < 3; c++) {
      const g = scene.ground[c], k = Math.exp(-scene.absorb[s * 3 + c]);
      mcol[i * 3 + c] = scene.dark ? 1 - (1 - g) * k : g * k;
    }
    mt[i] = scene.order[s];
  }
  // time map: where each moment of the recording lands on the sheet (ink-weighted mean time per cell)
  const TW = o.tmW, TH = o.tmH;
  const sum = new Float32Array(TW * TH), wsum = new Float32Array(TW * TH);
  for (let s = 0; s < n; s++) {
    const a = scene.start[s], b = scene.start[s + 1], t = scene.order[s], w = scene.alpha[s];
    for (let i = a; i < b; i += 3) {
      const x = Math.floor((scene.pts[i * 2] / scene.w) * TW), y = Math.floor((scene.pts[i * 2 + 1] / scene.h) * TH);
      if (x < 0 || y < 0 || x >= TW || y >= TH) continue;
      sum[y * TW + x] += t * w; wsum[y * TW + x] += w;
    }
  }
  let tm = new Float32Array(TW * TH).map((_, i) => (wsum[i] > 0 ? sum[i] / wsum[i] : -1));
  for (let it = 0; it < 40; it++) {
    const nx = tm.slice();
    let empty = 0;
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
      const i = y * TW + x;
      if (tm[i] >= 0) continue;
      let s = 0, c = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < TW && Y < TH && tm[Y * TW + X] >= 0) { s += tm[Y * TW + X]; c++; } }
      if (c) nx[i] = s / c; else empty++;
    }
    tm = nx;
    if (!empty) break;
  }
  for (let i = 0; i < tm.length; i++) if (tm[i] < 0) tm[i] = 1;
  for (let pass = 0; pass < 2; pass++) {
    const nx = tm.slice();
    for (let y = 1; y < TH - 1; y++) for (let x = 1; x < TW - 1; x++) {
      let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += tm[(y + dy) * TW + x + dx];
      nx[y * TW + x] = s / 9;
    }
    tm = nx;
  }
  const sp = new Float32Array(scene.spine.pts.length);
  for (let i = 0; i < sp.length; i += 2) { sp[i] = scene.spine.pts[i] / scene.w; sp[i + 1] = scene.spine.pts[i + 1] / scene.h; }
  const half = new Float32Array(scene.spine.half).map((v) => v / scene.h);
  return { mids, mcol, mt, timemap: tm, tmW: TW, tmH: TH, spine: sp, half, ground: scene.ground, dark: scene.dark };
}
