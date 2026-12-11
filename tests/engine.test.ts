// Engine tests: determinism, quantization, edge-case audio, and that different audio gives different geometry.
import { describe, expect, it } from 'vitest';
import { readWav } from '../tools/wav.ts';
import { analyzeSamples, AnalysisError } from '../src/engine/features/analyze.ts';
import type { AudioFeatures } from '../src/engine/features/analyze.ts';
import { ALGORITHM_VERSION, artworkId, parseConfig, serialize, type Family, type ImprintConfig } from '../src/engine/config.ts';
import { generateFlow2 } from '../src/engine/families/flow2.ts';
import { rasterize } from '../src/engine/raster.ts';
import { generateEcho } from '../src/engine/families/echo.ts';
import { generateMatter } from '../src/engine/families/matter.ts';
import { hashHex } from '../src/engine/prng.ts';
import shipped from '../src/data/features.json';

const load = (id: string) => { const w = readWav(`public/audio/${id}.wav`); return analyzeSamples(w.samples, w.sampleRate); };
const FEAT: Record<string, AudioFeatures> = Object.fromEntries(['voice', 'piano', 'groove', 'rain'].map((id) => [id, load(id)]));
const cfg = (family: Family, f: AudioFeatures, seed = '1', params: ImprintConfig['params'] = {}): ImprintConfig => ({ algorithmVersion: ALGORITHM_VERSION[family], seed, features: f, palette: 'bone', params });

function geometryHash(c: ImprintConfig): string {
  const fam = c.algorithmVersion.split('@')[0] as Family;
  const parts: string[] = [];
  const push = (a: ArrayLike<number>) => { let s = ''; for (let i = 0; i < a.length; i += Math.max(1, Math.floor(a.length / 4000))) s += a[i].toFixed(5) + ','; parts.push(String(a.length), s); };
  if (fam === 'flow') { const s = generateFlow2(c, 0.8); push(s.pts); push(s.alpha); }
  if (fam === 'echo') { const s = generateEcho(c, 0.8); push(s.dots); }
  if (fam === 'matter') { const s = generateMatter(c, 'preview'); push(s.positions); }
  return hashHex(parts.join('|'));
}
const hasNaN = (c: ImprintConfig) => {
  const fam = c.algorithmVersion.split('@')[0];
  const arr = fam === 'flow' ? Array.from(generateFlow2(c, 0.8).pts) : fam === 'echo' ? Array.from(generateEcho(c, 0.8).dots) : Array.from(generateMatter(c, 'preview').positions);
  return arr.some((v) => !Number.isFinite(v));
};

describe('feature extraction', () => {
  it('is deterministic and matches the shipped Node features', () => {
    expect(load('voice')).toEqual(FEAT.voice);
    expect(FEAT.piano).toEqual((shipped as Record<string, AudioFeatures>).piano);
  });
  it('quantizes every number to at most three decimals', () => {
    const nums = JSON.stringify(FEAT.groove).match(/-?\d+\.\d+/g) ?? [];
    expect(nums.length).toBeGreaterThan(100);
    for (const n of nums) expect(n.split('.')[1].length).toBeLessThanOrEqual(3);
  });
  it('reads silence as silent, not as noise', () => {
    const f = load('silence');
    expect(f.silence).toBeGreaterThan(0.9);
    expect(f.onsets.length).toBe(0);
    expect(f.tempo).toBe(0);
  });
  it('rejects empty and too-short input with a clear error', () => {
    expect(() => analyzeSamples(new Float32Array(0), 22050)).toThrow(AnalysisError);
    expect(() => analyzeSamples(new Float32Array(22050 * 0.3), 22050)).toThrow(AnalysisError);
  });
  it('finds the groove tempo near its true 118 BPM', () => {
    expect(Math.abs(FEAT.groove.tempo - 118)).toBeLessThan(4);
  });
});

describe('canonical config', () => {
  it('serializes independent of key order and round-trips', () => {
    const a = cfg('flow', FEAT.voice, '7', { density: 1.2, air: 0.3 });
    const b = { ...a, params: { air: 0.3, density: 1.2 } };
    expect(serialize(a)).toBe(serialize(b));
    expect(serialize(parseConfig(serialize(a)))).toBe(serialize(a));
    expect(artworkId(a)).toBe(artworkId(b));
    expect(artworkId(a)).not.toBe(artworkId({ ...a, seed: '8' }));
  });
});

describe.each(['flow', 'echo', 'matter'] as Family[])('%s engine', (family) => {
  it('gives identical geometry for identical config', () => {
    expect(geometryHash(cfg(family, FEAT.voice, '3'))).toBe(geometryHash(parseConfig(serialize(cfg(family, FEAT.voice, '3')))));
  });
  it('changes with the seed', () => {
    expect(geometryHash(cfg(family, FEAT.voice, '3'))).not.toBe(geometryHash(cfg(family, FEAT.voice, '4')));
  });
  it('gives different geometry for different audio with the same seed', () => {
    const hashes = new Set(['voice', 'piano', 'groove', 'rain'].map((id) => geometryHash(cfg(family, FEAT[id], '3'))));
    expect(hashes.size).toBe(4);
  });
  it('produces finite coordinates, including for silence', () => {
    expect(hasNaN(cfg(family, FEAT.rain, '5'))).toBe(false);
    expect(hasNaN(cfg(family, load('silence'), '5'))).toBe(false);
  });
});

describe('flow@2 ink rasterizer', () => {
  const c = cfg('flow', FEAT.voice, '11');
  const scene = generateFlow2(c, 0.8);
  it('gives identical pixels for an identical config', () => {
    expect(hashHex(Array.from(rasterize(scene, 160, 200)).join(','))).toBe(hashHex(Array.from(rasterize(generateFlow2(parseConfig(serialize(c)), 0.8), 160, 200)).join(',')));
  });
  it('gives the same pixels whether rendered whole or in bands (print exports use bands)', () => {
    const whole = rasterize(scene, 160, 200), banded = rasterize(scene, 160, 200, { bandRows: 37 });
    expect(Buffer.from(banded).equals(Buffer.from(whole))).toBe(true);
  });
  it('leaves silence as bare paper', () => {
    const quiet = generateFlow2(cfg('flow', load('silence'), '11'), 0.8);
    const px = rasterize(quiet, 80, 100);
    let inked = 0;
    for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - 236) > 12) inked++;
    expect(inked / (px.length / 4)).toBeLessThan(0.05);
  });
});
