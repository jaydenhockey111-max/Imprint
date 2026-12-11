// Promise wrapper around the studio worker. Each lane keeps only the newest pending request, so fast
// slider moves never queue up stale renders. A crashed worker is replaced and its requests rejected.
import type { StudioJob } from '../workers/studio.worker.ts';

type Pending = { resolve: (m: any) => void; reject: (e: Error) => void; onProgress?: (p: number) => void };
type JobInput = StudioJob extends infer J ? (J extends { id: number } ? Omit<J, 'id'> : never) : never;

export class StudioWorker {
  private w: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, Pending>();
  private worker() {
    if (this.w) return this.w;
    const w = new Worker(new URL('../workers/studio.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e) => {
      const m = e.data, p = this.pending.get(m.id);
      if (!p) return;
      if (m.kind === 'progress') return p.onProgress?.(m.p);
      this.pending.delete(m.id);
      if (m.kind === 'error') { const err = new Error(m.message); (err as any).code = m.code; p.reject(err); } else p.resolve(m);
    };
    w.onerror = (e) => {
      e.preventDefault?.();
      const err = new Error('The renderer stopped unexpectedly. This can happen when a device runs out of memory.');
      (err as any).code = 'worker';
      for (const p of this.pending.values()) p.reject(err);
      this.pending.clear();
      w.terminate();
      this.w = null;
    };
    return (this.w = w);
  }
  run(job: JobInput, onProgress?: (p: number) => void, transfer: Transferable[] = []): Promise<any> {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onProgress });
      this.worker().postMessage({ ...job, id }, transfer);
    });
  }
  terminate() { this.w?.terminate(); this.w = null; this.pending.clear(); }
}

/** Runs at most one job at a time; while busy, only the newest request waits. Superseded requests resolve to null. */
export class Latest<T> {
  private busy = false;
  private next: { fn: () => Promise<T>; resolve: (v: T | null) => void; reject: (e: unknown) => void } | null = null;
  /** Resolves null when a newer request replaced this one before it started; rejects if the job itself fails. */
  request(fn: () => Promise<T>): Promise<T | null> {
    return new Promise((resolve, reject) => {
      if (this.next) this.next.resolve(null);
      this.next = { fn, resolve, reject };
      this.pump();
    });
  }
  private async pump() {
    if (this.busy || !this.next) return;
    const job = this.next; this.next = null;
    this.busy = true;
    try { job.resolve(await job.fn()); } catch (e) { job.reject(e); }
    this.busy = false;
    this.pump();
  }
}
