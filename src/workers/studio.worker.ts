// Studio worker: previews, exports and audio analysis, all off the main thread.
// Nothing here makes a network request; audio samples arrive as a transferred buffer and are dropped after analysis.
import { generateFlow2 } from '../engine/families/flow2.ts';
import { rasterize } from '../engine/raster.ts';
import { exportPng, type Overlay } from '../engine/export.ts';
import { analyzeSamples } from '../engine/features/analyze.ts';
import type { ImprintConfig } from '../engine/config.ts';

export type StudioJob =
  | { type: 'render'; id: number; cfg: ImprintConfig; W: number; H: number; budget?: number }
  | { type: 'export'; id: number; cfg: ImprintConfig; W: number; H: number; overlays: Overlay[]; ppi?: number }
  | { type: 'analyze'; id: number; samples: Float32Array; rate: number };

const post = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);

self.onmessage = async (e: MessageEvent<StudioJob>) => {
  const job = e.data;
  const t0 = performance.now();
  try {
    if (job.type === 'render') {
      const scene = generateFlow2(job.cfg, job.W / job.H, { budget: job.budget });
      const px = rasterize(scene, job.W, job.H);
      post({ id: job.id, kind: 'done', px, W: job.W, H: job.H, ms: performance.now() - t0 }, [px.buffer]);
    } else if (job.type === 'export') {
      const scene = generateFlow2(job.cfg, job.W / job.H);
      post({ id: job.id, kind: 'progress', p: 0.05 });
      const parts = await exportPng(scene, job.W, job.H, { overlays: job.overlays, ppi: job.ppi, onProgress: (p) => post({ id: job.id, kind: 'progress', p: 0.05 + 0.95 * p }) });
      const blob = new Blob(parts as BlobPart[], { type: 'image/png' });
      post({ id: job.id, kind: 'done', blob, ms: performance.now() - t0 });
    } else if (job.type === 'analyze') {
      const features = analyzeSamples(job.samples, job.rate, { onProgress: (p) => post({ id: job.id, kind: 'progress', p }) });
      post({ id: job.id, kind: 'done', features, ms: performance.now() - t0 });
    }
  } catch (err) {
    const e2 = err as Error & { code?: string };
    post({ id: job.id, kind: 'error', message: e2.message || String(err), code: e2.code, name: e2.name });
  }
};
