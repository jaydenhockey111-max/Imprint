// Studio worker: previews, exports and audio analysis, all off the main thread.
// Nothing here makes a network request; audio samples arrive as a transferred buffer and are dropped after analysis.
import { generateFlow2 } from '../engine/families/flow2.ts';
import { rasterize } from '../engine/raster.ts';
import { exportPng, type Overlay } from '../engine/export.ts';
import { analyzeSamples } from '../engine/features/analyze.ts';
import { familyOf, type ImprintConfig } from '../engine/config.ts';
import { compositeOverlays } from '../engine/export.ts';
import { PngStream } from '../engine/png.ts';
import { drawEchoBand, echoSceneFor } from '../render/echo-sheet.ts';

/** ECHO is vector art drawn with Canvas 2D: render it into an OffscreenCanvas, one band at a time for exports. */
function renderEcho(cfg: ImprintConfig, W: number, H: number) {
  const c = new OffscreenCanvas(W, H);
  const ctx = c.getContext('2d')!;
  drawEchoBand(ctx, echoSceneFor(cfg, W, H), W, H, 0);
  return new Uint8ClampedArray(ctx.getImageData(0, 0, W, H).data.buffer);
}
async function exportEcho(cfg: ImprintConfig, W: number, H: number, overlays: Overlay[], ppi: number | undefined, meta: Record<string, string> | undefined, onProgress: (p: number) => void) {
  const fit = echoSceneFor(cfg, W, H);
  const rows = 256;
  const png = new PngStream(W, H, { ppi, text: meta });
  const c = new OffscreenCanvas(W, rows);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  for (let y0 = 0; y0 < H; y0 += rows) {
    const n = Math.min(rows, H - y0);
    drawEchoBand(ctx, fit, W, rows, y0);
    const px = ctx.getImageData(0, 0, W, n).data;
    if (overlays.length) compositeOverlays(px, W, y0, y0 + n, overlays);
    await png.addRows(px, n);
    onProgress((y0 + n) / H);
  }
  return png.finish();
}

export type StudioJob =
  | { type: 'render'; id: number; cfg: ImprintConfig; W: number; H: number; budget?: number }
  | { type: 'export'; id: number; cfg: ImprintConfig; W: number; H: number; overlays: Overlay[]; ppi?: number; meta?: Record<string, string> }
  | { type: 'analyze'; id: number; samples: Float32Array; rate: number };

const post = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);

self.onmessage = async (e: MessageEvent<StudioJob>) => {
  const job = e.data;
  const t0 = performance.now();
  try {
    if (job.type === 'render' && familyOf(job.cfg) === 'echo') {
      const px = renderEcho(job.cfg, job.W, job.H);
      post({ id: job.id, kind: 'done', px, W: job.W, H: job.H, ms: performance.now() - t0 }, [px.buffer]);
    } else if (job.type === 'export' && familyOf(job.cfg) === 'echo') {
      const parts = await exportEcho(job.cfg, job.W, job.H, job.overlays, job.ppi, job.meta, (p) => post({ id: job.id, kind: 'progress', p }));
      post({ id: job.id, kind: 'done', blob: new Blob(parts as BlobPart[], { type: 'image/png' }), ms: performance.now() - t0 });
    } else if (job.type === 'render') {
      const scene = generateFlow2(job.cfg, job.W / job.H, { budget: job.budget });
      const px = rasterize(scene, job.W, job.H);
      post({ id: job.id, kind: 'done', px, W: job.W, H: job.H, ms: performance.now() - t0 }, [px.buffer]);
    } else if (job.type === 'export') {
      const scene = generateFlow2(job.cfg, job.W / job.H);
      post({ id: job.id, kind: 'progress', p: 0.05 });
      const parts = await exportPng(scene, job.W, job.H, { overlays: job.overlays, ppi: job.ppi, text: job.meta, onProgress: (p) => post({ id: job.id, kind: 'progress', p: 0.05 + 0.95 * p }) });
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
