// Banded export: generate once, rasterize in horizontal bands, composite small overlays (title plate,
// optional mark) and stream rows into a PNG. Memory stays bounded by the band size, not the poster size.

import type { StrandSet } from './raster.ts';
import { InkBuffer } from './raster.ts';
import { PngStream } from './png.ts';

/** A small pre-rendered RGBA patch (straight alpha), placed at pixel (x, y) of the output. */
export interface Overlay { x: number; y: number; w: number; h: number; rgba: Uint8ClampedArray }

export function compositeOverlays(band: Uint8ClampedArray, W: number, y0: number, y1: number, overlays: Overlay[]) {
  for (const o of overlays) {
    const a0 = Math.max(y0, o.y), a1 = Math.min(y1, o.y + o.h);
    for (let y = a0; y < a1; y++) {
      for (let x = Math.max(0, o.x); x < Math.min(W, o.x + o.w); x++) {
        const s = ((y - o.y) * o.w + (x - o.x)) * 4;
        const a = o.rgba[s + 3] / 255;
        if (a <= 0) continue;
        const d = ((y - y0) * W + x) * 4;
        for (let c = 0; c < 3; c++) band[d + c] = Math.round(o.rgba[s + c] * a + band[d + c] * (1 - a));
      }
    }
  }
}

export async function exportPng(
  scene: StrandSet, W: number, H: number,
  opts: { overlays?: Overlay[]; ppi?: number; text?: Record<string, string>; bandRows?: number; onProgress?: (p: number) => void; signal?: { aborted: boolean } } = {},
): Promise<Uint8Array[]> {
  const bandRows = opts.bandRows ?? 256;
  const png = new PngStream(W, H, { ppi: opts.ppi, text: opts.text });
  for (let y0 = 0; y0 < H; y0 += bandRows) {
    if (opts.signal?.aborted) throw new Error('Export cancelled.');
    const y1 = Math.min(H, y0 + bandRows);
    const buf = new InkBuffer(W, H, y0, y1);
    buf.deposit(scene);
    const px = new Uint8ClampedArray(W * (y1 - y0) * 4);
    buf.toRGBA(scene, 1, px);
    if (opts.overlays?.length) compositeOverlays(px, W, y0, y1, opts.overlays);
    await png.addRows(px, y1 - y0);
    opts.onProgress?.(y1 / H);
  }
  return png.finish();
}
