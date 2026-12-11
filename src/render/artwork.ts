// One entry point to render any family's artwork to a canvas. Browser only.
import { ALGORITHM_VERSION, type Family, type ImprintConfig, familyOf, serialize } from '../engine/config.ts';
import type { AudioFeatures } from '../engine/features/analyze.ts';
import { generateFlow } from '../engine/families/flow.ts';
import { generateEcho } from '../engine/families/echo.ts';
import { generateMatter } from '../engine/families/matter.ts';
import { drawFlow, drawEcho } from './canvas2d.ts';
import type { MatterRenderer } from './matter-three.ts';

export function makeConfig(family: Family, features: AudioFeatures, seed: string, palette: string, params: ImprintConfig['params'] = {}): ImprintConfig {
  return { algorithmVersion: ALGORITHM_VERSION[family], seed, features, palette, params };
}

let matter: MatterRenderer | null = null;
export async function getMatterRenderer(): Promise<MatterRenderer> {
  if (!matter) {
    const mod = await import('./matter-three.ts');
    matter = new mod.MatterRenderer({ pixelRatio: 1 });
  }
  return matter;
}

/** Render into `target` (resized to width x height device pixels). */
export async function renderArtwork(cfg: ImprintConfig, target: HTMLCanvasElement, width: number, height: number, opts: { progress?: number; tiled?: boolean } = {}) {
  // The output's aspect ratio is part of the artwork's identity: record it in the config.
  cfg = withAspect(cfg, width / height);
  const fam = familyOf(cfg);
  target.width = width; target.height = height;
  const ctx = target.getContext('2d')!;
  const aspect = width / height;
  const t0 = performance.now();
  const key = serialize(cfg);
  if (fam === 'flow') {
    const s = cached(key, () => generateFlow(cfg, aspect));
    drawFlow(ctx, s, width / s.w, opts);
    return { ms: performance.now() - t0, stats: s.stats, config: cfg };
  }
  if (fam === 'echo') {
    const s = cached(key, () => generateEcho(cfg, aspect));
    drawEcho(ctx, s, width / s.w, opts);
    return { ms: performance.now() - t0, stats: s.stats, config: cfg };
  }
  const r = await getMatterRenderer();
  const s = generateMatter(cfg, width * height > 500 * 600 ? 'full' : 'preview');
  r.setScene(s);
  if (opts.tiled || width > 2048 || height > 2048) {
    const big = r.renderTiled(width, height);
    ctx.drawImage(big, 0, 0);
  } else {
    r.render(width, height);
    ctx.drawImage(r.renderer.domElement, 0, 0, width, height);
  }
  return { ms: performance.now() - t0, stats: s.stats, config: cfg };
}

export function withAspect(cfg: ImprintConfig, aspect: number): ImprintConfig {
  return { ...cfg, params: { ...cfg.params, aspect: Math.round(aspect * 1e4) / 1e4 } };
}

// Keep the last few generated scenes so animation frames redraw without regenerating geometry.
const sceneCache = new Map<string, unknown>();
function cached<T>(key: string, make: () => T): T {
  if (sceneCache.has(key)) return sceneCache.get(key) as T;
  const v = make();
  sceneCache.set(key, v);
  if (sceneCache.size > 6) sceneCache.delete(sceneCache.keys().next().value as string);
  return v;
}
