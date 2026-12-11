// Client helpers shared by the prototypes: render a family into a canvas from a sample recording's features.
import features from '../data/features.json';
import { makeConfig, renderArtwork } from '../render/artwork.ts';
import type { AudioFeatures } from '../engine/features/analyze.ts';
import type { Family } from '../engine/config.ts';
import { artworkId, serialize } from '../engine/config.ts';

export const FEATURES = features as unknown as Record<string, AudioFeatures>;

export interface ArtSpec { family: Family; recording?: string; features?: AudioFeatures; seed: string; palette: string; params?: Record<string, number | string | boolean> }

export const dpr = () => Math.min(2, window.devicePixelRatio || 1);
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).get('motion') === 'reduce';

/** Render a spec into a canvas sized to its CSS box. Returns the effective config. */
export async function paint(canvas: HTMLCanvasElement, spec: ArtSpec, opts: { progress?: number; scale?: number } = {}) {
  const rect = canvas.getBoundingClientRect();
  const k = (opts.scale ?? 1) * dpr();
  const w = Math.max(2, Math.round(rect.width * k)), h = Math.max(2, Math.round(rect.height * k));
  const f = spec.features ?? FEATURES[spec.recording ?? 'voice'];
  const cfg = makeConfig(spec.family, f, spec.seed, spec.palette, spec.params ?? {});
  const res = await renderArtwork(cfg, canvas, w, h, { progress: opts.progress });
  return { config: res.config, id: artworkId(res.config), json: serialize(res.config), ms: res.ms };
}

/** Animate a FLOW or ECHO piece drawing itself (progress 0..1). MATTER renders whole. */
export function drawIn(canvas: HTMLCanvasElement, spec: ArtSpec, duration = 2600): Promise<void> {
  if (reducedMotion() || spec.family === 'matter') return paint(canvas, spec).then(() => undefined);
  return new Promise((resolve) => {
    const t0 = performance.now();
    const step = async (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      await paint(canvas, spec, { progress: eased });
      if (p < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });
}
