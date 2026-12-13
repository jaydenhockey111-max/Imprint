// Canonical artwork configuration. Every artwork is a pure function of this object.
import type { AudioFeatures } from './features/analyze.ts';
import { hashHex } from './prng.ts';

export type Family = 'flow' | 'matter' | 'echo';
export const ALGORITHM_VERSION: Record<Family, string> = { flow: 'flow@2', matter: 'matter@2', echo: 'echo@1' };

export type ParamValue = number | string | boolean;

/**
 * Where the artwork's shape came from. Part of the canonical config (and so of the artwork ID),
 * so a "composed" piece can never be relabelled as audio-derived without becoming a different artwork.
 * It never holds audio, file names or other personal data.
 */
export type PersonalKind = 'date' | 'word';
export type InputKind = 'text' | 'image' | 'audio' | 'data' | 'file';
export type Role = 'line' | 'texture' | 'colour' | 'structure';
export interface InputSource {
  kind: 'input';
  /** map@1: Phase 3A. map@2: palettes chosen across all eight for every input kind (Phase 3A.1). */
  map: 'map@1' | 'map@2';
  mix?: 'mix@1';
  parts: {type: InputKind; adapter: string; role?: Role}[];
}
export type Source =
  | InputSource
  | { kind: 'composed'; mood: string; composeVersion: number; intensity?: number; /** Which personal inputs shaped it, never their values. */ inputs?: PersonalKind[] }
  | { kind: 'file' | 'mic' | 'demo'; durationSec: number; segment?: [number, number]; demo?: string };

export interface ImprintConfig {
  algorithmVersion: string; // e.g. 'flow@1'
  seed: string;
  features: AudioFeatures;
  palette: string;
  params: Record<string, ParamValue>;
  /** Studio configs carry provenance and output format; lab configs from Phase 1–1.5 omit both. */
  source?: Source;
  format?: string;
}

/** True only when the features were measured from real audio. */
export function isAudioDerived(cfg: Pick<ImprintConfig, 'source'>): boolean {
  return cfg.source?.kind === 'input' ? cfg.source.parts.some(p => p.type === 'audio') : !!cfg.source && cfg.source.kind !== 'composed';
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
