// Canonical artwork configuration. Every artwork is a pure function of this object.
import type { AudioFeatures } from './features/analyze.ts';
import { hashHex } from './prng.ts';

export type Family = 'flow' | 'matter' | 'echo';
export const ALGORITHM_VERSION: Record<Family, string> = { flow: 'flow@1', matter: 'matter@1', echo: 'echo@1' };

export type ParamValue = number | string | boolean;
export interface ImprintConfig {
  algorithmVersion: string; // e.g. 'flow@1'
  seed: string;
  features: AudioFeatures;
  palette: string;
  params: Record<string, ParamValue>;
}

export function familyOf(cfg: ImprintConfig): Family {
  return cfg.algorithmVersion.split('@')[0] as Family;
}

function canon(v: unknown): unknown {
  if (typeof v === 'number') {
    const r = Math.round(v * 1e4) / 1e4;
    return Object.is(r, -0) ? 0 : r;
  }
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as object).sort()) out[k] = canon((v as Record<string, unknown>)[k]);
    return out;
  }
  return v;
}

/** Stable serialization: sorted keys, numbers quantized to 4 decimals. */
export function serialize(cfg: ImprintConfig): string {
  return JSON.stringify(canon(cfg));
}

export function parseConfig(json: string): ImprintConfig {
  const c = JSON.parse(json);
  if (!c || typeof c.algorithmVersion !== 'string' || typeof c.seed !== 'string' || !c.features || typeof c.palette !== 'string') {
    throw new Error('Not an Imprint configuration.');
  }
  return c as ImprintConfig;
}

/** Short identifier of an artwork: a hash of its canonical configuration. */
export function artworkId(cfg: ImprintConfig): string {
  return hashHex(serialize(cfg)).slice(0, 12);
}

/** Seed string actually fed to the PRNG: user seed + family, so families never share streams. */
export function rngSeed(cfg: ImprintConfig, label = ''): string {
  return `${cfg.algorithmVersion}|${cfg.seed}|${label}`;
}

export function num(p: Record<string, ParamValue>, k: string, d: number): number {
  const v = p[k];
  return typeof v === 'number' && Number.isFinite(v) ? v : d;
}
export function str<T extends string>(p: Record<string, ParamValue>, k: string, d: T): T {
  const v = p[k];
  return (typeof v === 'string' ? v : d) as T;
}
