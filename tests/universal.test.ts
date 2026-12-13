import { describe, expect, it } from 'vitest';
import { artworkId, isAudioDerived, serialize } from '../src/engine/config.ts';
import { generateFlow2 } from '../src/engine/families/flow2.ts';
import { generateMatter } from '../src/engine/families/matter.ts';
import { generateEcho } from '../src/engine/families/echo.ts';
import { data } from '../src/engine/inputs/data.ts';
import { text } from '../src/engine/inputs/text.ts';
import { imageStats } from '../src/engine/inputs/image-stats.ts';
import { fingerprint } from '../src/engine/inputs/fingerprint.ts';
import { mapInput } from '../src/engine/inputs/mapping.ts';
import { defaultRoles, inactiveParts, projectFor } from '../src/engine/inputs/mix.ts';
import {
  encodeRecipe,
  newProject,
  provenanceLabel,
  sanitizeProject,
  toConfig,
  type Project,
} from '../src/engine/studio/project.ts';

const id = (p: Project) => artworkId(toConfig(p));
const swatch = imageStats(new Uint8ClampedArray([70, 20, 120, 255]), 1, 1);
const privateText = 'private_fixture_19';
const blob = new Blob([privateText]);
async function fixtures() {
  return Promise.all([
    mapInput('text', text(privateText)),
    mapInput('image', swatch),
    mapInput('data', data('1\n2\n4\n8')),
    mapInput('file', await fingerprint(blob)),
    mapInput('audio', { drive: toConfig(newProject()).features, warnings: [] }),
  ]);
}
describe('map@2', () => {
  it('keeps base commit IDs (mood, word, date, file with fixed drive)', () => {
    const p = newProject(),
      features = toConfig(p).features;
    expect([
      id(p),
      id({ ...p, personal: { words: 'Rosa' } }),
      id({ ...p, personal: { date: '2025-06-14' } }),
      id({ ...p, mode: 'audio', audio: { features, kind: 'file', durationSec: 12 } }),
    ]).toEqual(['f92534761926', '5a7efc93e717', '9fcdc5ef580f', '3a5e019d3518']);
  });
  it('pins each adapter ID and preserves validated derived-only projects', async () => {
    for (let run = 0; run < 3; run++) {
      const signals = await fixtures();
      expect(signals.map((s) => id(projectFor([s])))).toMatchSnapshot();
      for (const s of signals) {
        const p = projectFor([s]);
        expect(isAudioDerived(toConfig(p))).toBe(s.kind === 'audio');
        expect(id(sanitizeProject(JSON.parse(JSON.stringify(p))))).toBe(id(p));
        expect(s.drive.spectro.flat()).toHaveLength(1536);
      }
    }
  });
  it('discards unrecognized versions and invalid or private fields', async () => {
    const [s] = await fixtures();
    const p = projectFor([s]),
      i = p.inputs!;
    const bad = (extra: object) => sanitizeProject({ ...p, inputs: { ...i, ...extra } });
    expect(bad({ source: { ...i.source, map: 'map@3' } }).inputs).toBeUndefined();
    // Phase 3A projects stay valid and keep their recorded version.
    expect(bad({ source: { ...i.source, map: 'map@1' } }).inputs?.source.map).toBe('map@1');
    expect(bad({ features: { ...i.features, bands: [NaN] } }).inputs).toBeUndefined();
    expect(bad({ features: { ...i.features, spectro: Array(96).fill(null) } }).inputs).toBeUndefined();
    expect(bad({ inks: 'url(unsafe)' }).inputs?.inks).toBeUndefined();
    expect(JSON.stringify(bad({ features: { ...i.features, original: privateText } }))).not.toContain(privateText);
    expect(
      id({ ...p, inputs: { ...i, source: { ...i.source, parts: [{ type: 'text', adapter: 'text@2' }] } } })
    ).not.toBe(id(p));
  });
  it('normalizes trivial edits and doubles the number of swells', async () => {
    const make = async (v: string) => projectFor([await mapInput('text', text(v))]);
    const count = (p: Project) =>
      toConfig(p).features.envelope.filter((x, i, a) => x > 0.9 && a[i - 1] <= 0.9).length;
    expect(id(await make('Café.'))).toBe(id(await make('Cafe\u0301. \n')));
    expect(count(await make('One. Two.'))).toBe(2);
    expect(count(await make('One. Two. One. Two.'))).toBe(4);
    const csv = async (v: string) => projectFor([await mapInput('data', data(v))]);
    expect(id(await csv('x\n1\n2'))).toBe(id(await csv('x\r\n1.0\r\n2.0\r\n')));
    expect(toConfig(await csv('1\n2\n4')).features.envelope).toEqual(
      toConfig(await csv('4\n2\n1')).features.envelope.reverse()
    );
  });
  it('separates image colour from placement and preserves geometry across ink changes', async () => {
    const a = projectFor([await mapInput('image', swatch)]);
    const b = projectFor([
      await mapInput('image', { ...swatch, saturation: 0, palette: [{ hex: '#505050', share: 1 }] }),
    ]);
    expect(a.seed).toBe(b.seed);
    expect(a.inputs?.inks).not.toBe(b.inputs?.inks);
    expect(generateFlow2(toConfig(a), 0.8, { budget: 0.02 }).spine).toEqual(
      generateFlow2(toConfig(b), 0.8, { budget: 0.02 }).spine
    );
  });
  it('changes the three geometries with identical seed and paper', async () => {
    const config = async (v: string) => ({
      ...projectFor([await mapInput('data', data(v))]),
      seed: 'same',
      palette: 'bone',
    });
    const a = await config('1\n2\n3\n4'),
      b = await config('4\n3\n2\n1');
    expect(generateFlow2(toConfig({ ...a, medium: 'flow' }), 0.8, { budget: 0.02 }).spine.pts[0]).not.toBe(
      generateFlow2(toConfig({ ...b, medium: 'flow' }), 0.8, { budget: 0.02 }).spine.pts[0]
    );
    expect(generateEcho(toConfig({ ...a, medium: 'echo' }), 0.8).dots.slice(0, 20)).not.toEqual(
      generateEcho(toConfig({ ...b, medium: 'echo' }), 0.8).dots.slice(0, 20)
    );
    expect(generateMatter(toConfig({ ...a, medium: 'matter' }), 'preview').positions.slice(0, 100)).not.toEqual(
      generateMatter(toConfig({ ...b, medium: 'matter' }), 'preview').positions.slice(0, 100)
    );
  });
});
describe('mix@1', () => {
  it('owns role properties even when the seed is fixed', async () => {
    const [t, i, d, f] = await fixtures();
    const all = [t, i, d, f];
    expect(defaultRoles(all)).toEqual(['line', 'colour', 'structure', 'texture']);
    const p = projectFor(all);
    expect(p.inputs?.features.envelope).toEqual(t.drive.envelope);
    expect(p.inputs?.features.spectro).toEqual(f.drive.spectro);
    expect(p.inputs?.inks).toEqual(i.structure.inks);
    expect(p.inputs?.form).toEqual(d.structure.form);
    for (let j = 0; j < 4; j++) {
      const q = projectFor(
        all.filter((_, k) => k !== j),
        defaultRoles(all).filter((_, k) => k !== j)
      );
      expect(id({ ...q, seed: p.seed })).not.toBe(id(p));
    }
    expect(id(sanitizeProject(p))).toBe(id(p));
    expect(() => projectFor([])).toThrow();
    expect(() => projectFor([...all, t])).toThrow();
  });
  it('keeps effective line and texture roles for two sources of the same kind', async () => {
    const a = await mapInput('text', text('Two. Lines.')),
      b = await mapInput('text', text('Still there?'));
    const p = projectFor([a, b], ['line', 'texture']);
    const drive = toConfig(p).features;
    expect(drive.envelope).not.toEqual(b.drive.envelope);
    expect(drive.spectro).not.toEqual(a.drive.spectro);
    expect(toConfig(p, 'different').features).toEqual(drive);
  });
  it('identifies redundant roles and manual colour overrides', async () => {
    const [t, i, d, f] = await fixtures();
    const all = [t, i, d, f],
      roles = defaultRoles(all);
    expect(inactiveParts(all, roles)).toEqual([]);
    expect(inactiveParts(all, roles, true)).toEqual([1]);
    expect(inactiveParts([t, t], ['line', 'structure'])).toEqual([0, 1]);
  });
  it('uses successive segments for competing lines', async () => {
    const [t, , d] = await fixtures();
    expect(projectFor([t, d], ['line', 'line']).inputs?.features.envelope).toEqual([
      ...t.drive.envelope.slice(0, 48),
      ...d.drive.envelope.slice(48),
    ]);
  });
  it('strips originals, digests and names and blocks universal recipe links', async () => {
    const all = await fixtures(),
      p = projectFor(all.slice(0, 4));
    const serialized = serialize(toConfig(p));
    for (const secret of [privateText, (await fingerprint(blob)).digest, 'wordNotes', 'warnings', 'explain'])
      expect(serialized).not.toContain(secret);
    expect(provenanceLabel(p)).toContain('no meaning read');
    await expect(encodeRecipe(p, { includePersonal: true })).rejects.toThrow(/image-only/);
  });
});

describe('map@2 palettes', () => {
  it('reach nearly every palette for each non-image kind, deterministically', async () => {
    const seen: Record<string, Set<string>> = { text: new Set(), data: new Set(), file: new Set() };
    for (let i = 0; i < 48; i++) {
      const words = Array.from({ length: i + 2 }, (_, k) => 'w'.repeat(1 + ((k * (i + 1)) % 9))).join(i % 3 ? ' ' : '. ');
      const t = await mapInput('text', text(words));
      const d = await mapInput('data', data(Array.from({ length: 30 }, (_, k) => k + ',' + ((k * (i + 3)) % 17)).join('\n')));
      const f = await mapInput('file', await fingerprint(new Blob([new Uint8Array(512).map((_, k) => (k * (i + 1)) & 255)])));
      seen.text.add(t.structure.palette);
      seen.data.add(d.structure.palette);
      seen.file.add(f.structure.palette);
      expect((await mapInput('text', text(words))).structure.palette).toBe(t.structure.palette);
    }
    // map@1 allowed at most 5 (text), 4 (data) and 3 (file) palettes. Fixed inputs, so this is deterministic.
    for (const kind of Object.keys(seen)) expect(seen[kind].size, kind).toBeGreaterThanOrEqual(7);
  });
  it('keeps measured inks and a lightness-chosen ground for images', async () => {
    const s = await mapInput('image', swatch);
    expect(['bone', 'nocturne']).toContain(s.structure.palette);
    expect(s.structure.inks).toMatch(/^#[0-9a-f]{6}(,#[0-9a-f]{6}){3}$/i);
  });
});
