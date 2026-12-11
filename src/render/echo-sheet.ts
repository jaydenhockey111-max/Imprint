// ECHO on a whole sheet: the ground fills the sheet and the scene is fitted into the format's composition
// region, so wallpapers keep the clock and dock areas calm. Works on any 2D context (main thread, Worker
// OffscreenCanvas) and draws one horizontal band at a time for exports.
import type { ImprintConfig } from '../engine/config.ts';
import { str } from '../engine/config.ts';
import { generateEcho, type EchoScene } from '../engine/families/echo.ts';
import { drawEcho } from './canvas2d.ts';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function regionOf(cfg: ImprintConfig): [number, number, number, number] {
  const r = str(cfg.params, 'region', '0,0,1,1').split(',').map(Number);
  return (r.length === 4 && r.every(Number.isFinite) ? r : [0, 0, 1, 1]) as [number, number, number, number];
}

export function echoSceneFor(cfg: ImprintConfig, W: number, H: number): { scene: EchoScene; x: number; y: number; scale: number } {
  const [a, b, c, d] = regionOf(cfg);
  const rw = (c - a) * W, rh = (d - b) * H;
  const scene = generateEcho(cfg, rw / rh);
  return { scene, x: a * W, y: b * H, scale: rw / scene.w };
}

/** Draw rows [y0, y0 + ctx height) of a W × H sheet. */
export function drawEchoBand(ctx: Ctx, fit: ReturnType<typeof echoSceneFor>, W: number, rows: number, y0: number) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = fit.scene.ground;
  ctx.fillRect(0, 0, W, rows);
  ctx.setTransform(1, 0, 0, 1, fit.x, fit.y - y0);
  drawEcho(ctx, fit.scene, fit.scale);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
