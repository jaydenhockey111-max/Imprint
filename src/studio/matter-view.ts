// MATTER in the Studio. It is a lit 3D object, so it renders with WebGL on the main thread (three.js is loaded
// only when someone picks this medium). Every image, preview or export, is drawn the same way: a 2D studio
// backdrop for the whole sheet, then the object rendered in tiles with a view offset, so a 4800 × 6000 poster
// never needs a canvas or a GPU buffer larger than one tile. Rows stream into the same PNG encoder as FLOW.
import type { ImprintConfig } from '../engine/config.ts';
import { generateMatter } from '../engine/families/matter.ts';
import { getPalette, mix } from '../engine/palettes.ts';
import { compositeOverlays, type Overlay } from '../engine/export.ts';
import { PngStream } from '../engine/png.ts';
import { regionOf } from '../render/echo-sheet.ts';
import type { MatterRenderer } from '../render/matter-three.ts';

let ready: Promise<MatterRenderer> | null = null;
let lastKey = '';

export class MatterUnavailable extends Error {}

function renderer(): Promise<MatterRenderer> {
  if (!ready) {
    ready = import('../render/matter-three.ts').then(({ MatterRenderer }) => {
      const probe = document.createElement('canvas');
      if (!probe.getContext('webgl2') && !probe.getContext('webgl')) throw new MatterUnavailable('This browser cannot draw 3D (WebGL is off or unavailable), so Matter is not available here.');
      return new MatterRenderer({ pixelRatio: 1, transparent: true });
    });
    ready.catch(() => { ready = null; });
  }
  return ready;
}

/** Preload three.js and the renderer, e.g. when the medium picker comes into view. */
export function warmMatter() { renderer().catch(() => {}); }

function setScene(r: MatterRenderer, cfg: ImprintConfig, quality: 'full' | 'preview') {
  const key = JSON.stringify([cfg.seed, cfg.palette, cfg.params, cfg.features.envelope.slice(0, 8), cfg.features.onsets.length, cfg.features.pitch, quality]);
  if (key !== lastKey) { r.setScene(generateMatter(cfg, quality)); lastKey = key; }
}

/** Paint the studio sweep for rows [y0, y0 + rows) of a W × H sheet. Same gradient as the lab's backdrop. */
function backdrop(ctx: CanvasRenderingContext2D, cfg: ImprintConfig, W: number, H: number, y0: number, rows: number) {
  const pal = getPalette(cfg.palette);
  ctx.save();
  ctx.setTransform(W / 512, 0, 0, H / 512, 0, -y0);
  const g = ctx.createRadialGradient(256, 210, 10, 256, 260, 380);
  g.addColorStop(0, mix(pal.ground, '#ffffff', pal.dark ? 0.1 : 0.35));
  g.addColorStop(0.55, pal.ground);
  g.addColorStop(1, mix(pal.ground, '#000000', pal.dark ? 0.35 : 0.1));
  ctx.fillStyle = g;
  ctx.fillRect(0, (y0 / H) * 512, 512, (rows / H) * 512 + 1);
  ctx.restore();
}

/** Render rows [y0, y0 + rows) of the sheet into ctx (sized W × rows), tiling the GPU work. */
function band(r: MatterRenderer, ctx: CanvasRenderingContext2D, cfg: ImprintConfig, W: number, H: number, y0: number, rows: number, tile: number) {
  if (r.contextLost) throw new MatterUnavailable('The 3D renderer was interrupted by the browser. Try again, or choose Flow or Echo.');
  backdrop(ctx, cfg, W, H, y0, rows);
  const [a, b, c, d] = regionOf(cfg);
  const rx = a * W, ry = b * H, rw = (c - a) * W, rh = (d - b) * H;
  r.frame(rw / rh);
  r.pivot.rotation.y = r.current?.view.yaw ?? 0;
  for (let ty = y0; ty < y0 + rows; ty += tile) for (let tx = 0; tx < W; tx += tile) {
    const tw = Math.min(tile, W - tx), th = Math.min(tile, y0 + rows - ty);
    r.renderer.setSize(tw, th, false);
    r.camera.setViewOffset(rw, rh, tx - rx, ty - ry, tw, th);
    r.renderer.render(r.scene, r.camera);
    ctx.drawImage(r.renderer.domElement, 0, 0, tw, th, tx, ty - y0, tw, th);
  }
  r.camera.clearViewOffset();
}

/** A preview or thumbnail as RGBA pixels, like the Worker returns for Flow and Echo. */
export async function renderMatter(cfg: ImprintConfig, W: number, H: number, quality: 'full' | 'preview' = 'preview'): Promise<Uint8ClampedArray> {
  const r = await renderer();
  setScene(r, cfg, quality);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  band(r, ctx, cfg, W, H, 0, H, 1024);
  const px = ctx.getImageData(0, 0, W, H).data;
  c.width = c.height = 0;
  return px;
}

/** Full-size PNG, streamed in bands of tiles. Yields to the page between bands so the UI stays responsive. */
export async function exportMatter(
  cfg: ImprintConfig, W: number, H: number,
  opts: { overlays?: Overlay[]; ppi?: number; text?: Record<string, string>; onProgress?: (p: number) => void; signal?: { aborted: boolean } } = {},
): Promise<Blob> {
  const r = await renderer();
  setScene(r, cfg, 'full');
  const rows = 512, tile = 1024;
  const png = new PngStream(W, H, { ppi: opts.ppi, text: opts.text });
  const c = document.createElement('canvas');
  c.width = W; c.height = rows;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  try {
    for (let y0 = 0; y0 < H; y0 += rows) {
      if (opts.signal?.aborted) throw new Error('Export cancelled.');
      const n = Math.min(rows, H - y0);
      ctx.clearRect(0, 0, W, rows);
      band(r, ctx, cfg, W, H, y0, n, tile);
      const px = ctx.getImageData(0, 0, W, n).data;
      if (opts.overlays?.length) compositeOverlays(px, W, y0, y0 + n, opts.overlays);
      await png.addRows(px, n);
      opts.onProgress?.((y0 + n) / H);
      await new Promise((res) => setTimeout(res, 0));
    }
  } finally { c.width = c.height = 0; }
  return new Blob((await png.finish()) as BlobPart[], { type: 'image/png' });
}
