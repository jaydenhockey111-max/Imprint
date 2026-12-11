import { describe, expect, it } from 'vitest';
import { inflateSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { artworkId, serialize, isAudioDerived } from '../src/engine/config.ts';
import { generateFlow2 } from '../src/engine/families/flow2.ts';
import { rasterize } from '../src/engine/raster.ts';
import { hashHex } from '../src/engine/prng.ts';
import { composeFeatures, MOODS } from '../src/engine/studio/moods.ts';
import { decodeRecipe, encodeRecipe, newProject, provenanceLabel, quantizeFeatures, sanitizeProject, toConfig } from '../src/engine/studio/project.ts';
import { FORMATS } from '../src/engine/studio/formats.ts';
import { PngStream, pngSize } from '../src/engine/png.ts';
import { exportPng } from '../src/engine/export.ts';
import type { AudioFeatures } from '../src/engine/features/analyze.ts';

const FEAT: Record<string, AudioFeatures> = JSON.parse(readFileSync(new URL('../src/data/features.json', import.meta.url), 'utf8'));
const geo = (s: ReturnType<typeof generateFlow2>) => hashHex(Array.from(s.pts.subarray(0, 4000), (v) => v.toFixed(4)).join(','));

describe('composed moods', () => {
  it('are deterministic and shaped like analysed features', () => {
    for (const m of MOODS) {
      const a = composeFeatures(m.id, '7'), b = composeFeatures(m.id, '7');
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      expect(a.envelope).toHaveLength(96);
      expect(a.spectro).toHaveLength(96);
      expect(a.spectro[0]).toHaveLength(16);
      for (const v of [...a.envelope, ...a.spectro.flat(), ...a.bands]) expect(v >= 0 && v <= 1).toBe(true);
    }
  });
  it('give six different compositions for the same seed', () => {
    const hashes = new Set(MOODS.map((m) => geo(generateFlow2(toConfig(newProject('5', m.id)), 0.8, { budget: 0.2 }))));
    expect(hashes.size).toBe(6);
  });
  it('are always labelled as composed, never as audio', () => {
    const p = newProject('5', 'euphoric');
    expect(toConfig(p).source).toEqual({ kind: 'composed', mood: 'euphoric', composeVersion: 1 });
    expect(isAudioDerived(toConfig(p))).toBe(false);
    expect(provenanceLabel(p)).toMatch(/not made from audio/);
  });
});

describe('provenance and formats', () => {
  it('make provenance part of the artwork ID', () => {
    const f = quantizeFeatures(FEAT.piano);
    const p = { ...newProject('5'), mode: 'audio' as const, audio: { kind: 'file' as const, features: f, durationSec: 24 } };
    const c = toConfig(p);
    expect(isAudioDerived(c)).toBe(true);
    const relabelled = { ...c, source: { kind: 'composed' as const, mood: 'serene', composeVersion: 1 } };
    expect(artworkId(relabelled)).not.toBe(artworkId(c));
  });
  it('recompose per format rather than crop', () => {
    const base = newProject('5', 'serene');
    const spines = FORMATS.map((f) => { const cfg = toConfig({ ...base, format: f.id }); return geo(generateFlow2(cfg, f.W / f.H, { budget: 0.15 })); });
    expect(new Set(spines).size).toBe(FORMATS.length);
  });
  it('keeps lab configs unchanged when the gesture is left on auto', () => {
    const c = { algorithmVersion: 'flow@2', seed: '12', features: FEAT.voice, palette: 'nocturne', params: {} };
    expect(geo(generateFlow2({ ...c, params: { gesture: 'auto' } }, 0.8))).toBe(geo(generateFlow2(c, 0.8)));
  });
});

describe('recipe links', () => {
  it('round-trip a composed piece without its personal text', async () => {
    const p = { ...newProject('99-3', 'intense'), format: 'story' as const, texture: 0.4, plate: { show: true, title: 'Ours', date: '1 May', inscription: 'private' } };
    const r = await decodeRecipe(await encodeRecipe(p));
    expect(serialize(toConfig({ ...r, plate: p.plate }))).toBe(serialize(toConfig(p)));
    expect(r.plate.title + r.plate.inscription + r.plate.date).toBe('');
  });
  it('round-trip an audio piece exactly, with no audio in it', async () => {
    const f = quantizeFeatures(FEAT.groove);
    const p = { ...newProject('4'), mode: 'audio' as const, audio: { kind: 'file' as const, features: f, durationSec: 210.4, segment: [30, 60] as [number, number] } };
    const s = await encodeRecipe(p);
    expect(s.length).toBeLessThan(4000);
    const r = await decodeRecipe(s);
    expect(serialize(toConfig(r))).toBe(serialize(toConfig(p)));
  });
  it('sanitizes hostile or broken input', () => {
    const p = sanitizeProject({ palette: '<script>', texture: 9, format: 'x', mode: 'audio', plate: { title: 'x'.repeat(500) } });
    expect(p.palette).toBe(newProject().palette);
    expect(p.texture).toBe(1);
    expect(p.format).toBe('phone');
    expect(p.mode).toBe('compose');
    expect(p.plate.title.length).toBe(60);
  });
});

describe('streaming PNG export', () => {
  it('writes a valid PNG whose pixels match the banded render', async () => {
    const cfg = toConfig({ ...newProject('8', 'ethereal'), format: 'square' });
    const scene = generateFlow2(cfg, 1, { budget: 0.3 });
    const W = 96, H = 96;
    const parts = await exportPng(scene, W, H, { bandRows: 17, ppi: 300 });
    const bytes = new Uint8Array(Buffer.concat(parts.map((p) => Buffer.from(p))));
    expect(pngSize(bytes)).toEqual({ W, H });
    // decode IDAT (filter 2 = Up) and compare with the in-memory rasterization
    let o = 8; const idat: Buffer[] = [];
    while (o < bytes.length) {
      const len = new DataView(bytes.buffer, bytes.byteOffset + o).getUint32(0);
      const type = String.fromCharCode(...bytes.subarray(o + 4, o + 8));
      if (type === 'IDAT') idat.push(Buffer.from(bytes.subarray(o + 8, o + 8 + len)));
      o += 12 + len;
    }
    const raw = inflateSync(Buffer.concat(idat));
    const out = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) for (let i = 0; i < W * 4; i++) {
      const up = y ? out[(y - 1) * W * 4 + i] : 0;
      expect(raw[y * (W * 4 + 1)]).toBe(2);
      out[y * W * 4 + i] = (raw[y * (W * 4 + 1) + 1 + i] + up) & 255;
    }
    expect(hashHex(Array.from(out).join(','))).toBe(hashHex(Array.from(rasterize(scene, W, H)).join(',')));
  });
  it('rejects an incomplete image', async () => {
    const s = new PngStream(4, 4);
    await s.addRows(new Uint8Array(4 * 4 * 2), 2);
    await expect(s.finish()).rejects.toThrow(/2 of 4/);
  });
});
