// Main-thread client for the FLOW worker.
import type { ImprintConfig } from '../engine/config.ts';
import type { FlowJob } from '../workers/flow.worker.ts';

let worker: Worker | null = null;
let seq = 0;
const handlers = new Map<number, (m: any) => void>();
function get() {
  if (!worker) {
    worker = new Worker(new URL('../workers/flow.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => handlers.get(e.data.id)?.(e.data);
  }
  return worker;
}

/** Render FLOW off the main thread. `onFrame` receives draw-in frames (ImageData) as ink is deposited. */
export function renderFlow(cfg: ImprintConfig, W: number, H: number, opts: { frames?: number; extras?: FlowJob['extras']; onFrame?: (img: ImageData, progress: number) => void } = {}): Promise<any> {
  const id = ++seq;
  return new Promise((resolve) => {
    handlers.set(id, (m) => {
      const img = new ImageData(new Uint8ClampedArray(m.px.buffer), m.W, m.H);
      opts.onFrame?.(img, m.progress);
      if (m.kind === 'done') { handlers.delete(id); resolve({ ...m, img }); }
    });
    get().postMessage({ id, cfg, W, H, frames: opts.frames, extras: opts.extras } satisfies FlowJob);
  });
}
