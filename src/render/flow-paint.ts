// Browser adapter for FLOW v2: rasterizes strands with our own ink engine and blits them to a canvas.
// Draw-in animation deposits strands in recording order, incrementally, so each frame only adds ink.
import type { FlowScene2 } from '../engine/families/flow2.ts';
import { InkBuffer } from '../engine/raster.ts';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export class FlowPainter {
  private buf: InkBuffer | null = null;
  private done = 0;
  private img: ImageData | null = null;
  readonly index: Uint32Array;
  constructor(readonly scene: FlowScene2, readonly W: number, readonly H: number) {
    const n = scene.alpha.length;
    this.index = new Uint32Array(n).map((_, i) => i);
    this.index.sort((a, b) => scene.order[a] - scene.order[b]);
  }
  /** Deposit strands up to `progress` (0..1 of the recording) and paint. */
  paint(ctx: Ctx, progress = 1) {
    const n = this.scene.alpha.length;
    const target = Math.max(0, Math.min(n, Math.round(n * progress)));
    if (!this.buf || target < this.done) { this.buf = new InkBuffer(this.W, this.H, 0, this.H); this.done = 0; }
    if (target > this.done) { this.buf.deposit(this.scene, this.done, target, this.index); this.done = target; }
    if (!this.img) this.img = new ImageData(this.W, this.H);
    this.buf.toRGBA(this.scene, 1, this.img.data);
    ctx.putImageData(this.img, 0, 0);
  }
}

/** One-shot render in bands of rows: bounded memory for print-size exports. */
export function paintFlowBanded(ctx: Ctx, scene: FlowScene2, W: number, H: number, bandRows = 512) {
  for (let y0 = 0; y0 < H; y0 += bandRows) {
    const y1 = Math.min(H, y0 + bandRows);
    const buf = new InkBuffer(W, H, y0, y1);
    buf.deposit(scene);
    const img = new ImageData(W, y1 - y0);
    buf.toRGBA(scene, 1, img.data);
    ctx.putImageData(img, 0, y0);
  }
}
