// Phase 2B: personal inputs, three mediums, wallpaper text layout, PNG metadata.
import { describe, expect, it } from 'vitest';
import { artworkId } from '../src/engine/config.ts';
import { generateEcho } from '../src/engine/families/echo.ts';
import { generateMatter } from '../src/engine/families/matter.ts';
import { generateFlow2 } from '../src/engine/families/flow2.ts';
import { composeFeatures, dateDigits, hasPersonal, MOODS, wordNotes } from '../src/engine/studio/moods.ts';
import { decodeRecipe, encodeRecipe, newProject, provenanceLabel, roomForWords, sanitizeProject, toConfig, type Project } from '../src/engine/studio/project.ts';
import { scoresOf } from '../src/engine/studio/score.ts';
import { PngStream } from '../src/engine/png.ts';
import { hashHex } from '../src/engine/prng.ts';

const P = (x: Partial<Project> = {}): Project => ({ ...newProject('1407-1', 'serene'), ...x });

describe('personal inputs', () => {
  it('leave the Phase 2A composition untouched when absent or neutral', () => {
    for (const m of MOODS) {
      const base = JSON.stringify(composeFeatures(m.id, '7'));
      expect(JSON.stringify(composeFeatures(m.id, '7', {}))).toBe(base);
      expect(JSON.stringify(composeFeatures(m.id, '7', { intensity: 0.5 }))).toBe(base);
      expect(JSON.stringify(composeFeatures(m.id, '7', { words: '  ', date: 'not a date' }))).toBe(base);
    }
    // and the config of a plain project is byte-identical to Phase 2A's (no new keys in `source`)
    expect(toConfig(P()).source).toEqual({ kind: 'composed', mood: 'serene', composeVersion: 1 });
  });
  it('read dates and words with fixed, explainable rules', () => {
    expect(dateDigits('2025-06-14')).toEqual([1, 4, 0, 6, 2, 0, 2, 5]);
    expect(dateDigits('14/06/2025')).toEqual([]);
    expect(wordNotes('Aé z')).toEqual([0, 4 / 25, null, 1]);
    expect(hasPersonal({ words: '123' })).toBe(false);
  });
  it('are deterministic and change the features', () => {
    const a = composeFeatures('serene', '7', { words: 'juniper' });
    expect(JSON.stringify(a)).toBe(JSON.stringify(composeFeatures('serene', '7', { words: 'juniper' })));
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(composeFeatures('serene', '7', { words: 'junipes' })));
    // a word of high letters sits higher in pitch than one of low letters
    expect(composeFeatures('serene', '7', { words: 'zzz' }).pitch).toBeGreaterThan(composeFeatures('serene', '7', { words: 'abc' }).pitch);
    // a date of nines is louder through its envelope than a date of zeros and ones
    const loud = composeFeatures('serene', '7', { date: '1999-09-29' }), quiet = composeFeatures('serene', '7', { date: '1000-01-01' });
    const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
    expect(mean(loud.envelope)).toBeGreaterThan(mean(quiet.envelope));
    const strong = composeFeatures('intense', '7', { intensity: 1 }), gentle = composeFeatures('intense', '7', { intensity: 0 });
    expect(strong.loudness).toBeGreaterThan(gentle.loudness);
    for (const f of [a, loud, quiet, strong, gentle]) for (const v of [...f.envelope, ...f.spectro.flat(), ...f.bands, ...f.onsets]) expect(v >= 0 && v <= 1).toBe(true);
  });
  it('are recorded in the provenance and the artwork ID', () => {
    const p = P({ personal: { words: 'juniper', date: '2025-06-14' } });
    const cfg = toConfig(p);
    // the config records which kinds of input shaped it, never the word or the date
    expect(cfg.source).toEqual({ kind: 'composed', mood: 'serene', composeVersion: 1, inputs: ['date', 'word'] });
    expect(JSON.stringify(cfg)).not.toMatch(/juniper|2025|06-14/);
    expect(artworkId(cfg)).not.toBe(artworkId(toConfig(P())));
    expect(artworkId(cfg)).not.toBe(artworkId(toConfig(P({ personal: { words: 'rosa', date: '2025-06-14' } }))));
    expect(provenanceLabel(p)).toBe('Composed · Serene · the date 14.06.2025 · the word “juniper” · not made from audio');
  });
  it('produce honest scores', () => {
    const p = P({ personal: { words: 'ab c' } });
    const s = scoresOf(p, toConfig(p).features);
    expect(s[0]).toMatchObject({ kind: 'word', values: [0, 1 / 25, null, 2 / 25], marks: ['a', 'b', ' ', 'c'] });
    expect(s.at(-1)!.kind).toBe('feeling');
  });
  it('are sanitized from storage and links', () => {
    const p = sanitizeProject({ personal: { intensity: 9, date: '<script>', words: 'x'.repeat(200) }, medium: 'laser', words: { show: 1, text: 'y'.repeat(99), place: 'nowhere' } });
    expect(p.personal).toEqual({ intensity: 1, words: 'x'.repeat(24) });
    expect(p.medium).toBe('flow');
    expect(p.words).toEqual({ show: true, text: 'y'.repeat(40), kind: 'phrase', place: 'low' });
  });
});

describe('mediums', () => {
  it('give each medium its own algorithm, all deterministic', () => {
    const ids = new Set<string>();
    for (const medium of ['flow', 'echo', 'matter'] as const) {
      const cfg = toConfig(P({ medium, personal: { words: 'rosa' } }));
      expect(cfg.algorithmVersion).toBe({ flow: 'flow@2', echo: 'echo@1', matter: 'matter@2' }[medium]);
      ids.add(artworkId(cfg));
    }
    expect(ids.size).toBe(3);
    const e = toConfig(P({ medium: 'echo' }));
    expect(JSON.stringify(generateEcho(e, 0.6).dots.slice(0, 400))).toBe(JSON.stringify(generateEcho(e, 0.6).dots.slice(0, 400)));
    const m = toConfig(P({ medium: 'matter' }));
    const h = (x: Float32Array) => hashHex(Array.from(x.subarray(0, 3000), (v) => v.toFixed(4)).join(','));
    expect(h(generateMatter(m, 'preview').positions)).toBe(h(generateMatter(m, 'preview').positions));
  });
  it('read the same input differently: changing the word changes every medium', () => {
    for (const medium of ['echo', 'matter'] as const) {
      const a = toConfig(P({ medium, personal: { words: 'juniper' } })), b = toConfig(P({ medium, personal: { words: 'mara' } }));
      const sa = medium === 'echo' ? generateEcho(a, 0.8).dots : generateMatter(a, 'preview').positions;
      const sb = medium === 'echo' ? generateEcho(b, 0.8).dots : generateMatter(b, 'preview').positions;
      expect(hashHex(Array.from(sa.subarray(0, 2000)).join(','))).not.toBe(hashHex(Array.from(sb.subarray(0, 2000)).join(',')));
    }
  });
});

describe('wallpaper text', () => {
  it('is off by default and never in recipe links, but its room is', async () => {
    expect(P().words!.show).toBe(false);
    const p = P({ medium: 'echo', personal: { date: '2019-09-21' }, words: { show: true, text: 'for M.', kind: 'phrase', place: 'high' } });
    const link = await encodeRecipe(p);
    expect(link).not.toContain('for M.');
    const back = await decodeRecipe(link);
    expect(back.words!.text).toBe('');
    expect(back.personal).toEqual({});
    expect(back.medium).toBe('echo');
    // the composition is the same, so the link reproduces the same artwork ID
    expect(artworkId(toConfig(back))).toBe(artworkId(toConfig(p)));
  });
  it('makes room on phone and story formats, not on desktops or posters', () => {
    const w = { show: true, text: 'x', kind: 'phrase' as const, place: 'low' as const };
    expect(roomForWords('phone', [0, 0.24, 1, 0.95], w)).toEqual([0, 0.24, 1, 0.76]);
    expect(roomForWords('phone', [0, 0.24, 1, 0.95], { ...w, place: 'high' })).toEqual([0, 0.42, 1, 0.95]);
    expect(roomForWords('desktop', [0.03, 0.05, 0.97, 0.89], w)).toEqual([0.03, 0.05, 0.97, 0.89]);
    expect(roomForWords('phone', [0, 0.24, 1, 0.95], { ...w, show: false })).toEqual([0, 0.24, 1, 0.95]);
    // and Flow really composes into the smaller region (a few long strand tails may still cross it)
    const depth = (words?: typeof w) => {
      const a = generateFlow2(toConfig(P({ words })), 1290 / 2796, { budget: 0.2 });
      const ys: number[] = []; for (let i = 1; i < a.pts.length; i += 2) ys.push(a.pts[i]);
      ys.sort((x, y) => x - y);
      return ys[Math.floor(ys.length * 0.98)] / (2796 / 1290);
    };
    expect(depth(w)).toBeLessThan(0.75);
    expect(depth()).toBeGreaterThan(0.8);
  });
});

describe('PNG metadata', () => {
  it('writes UTF-8 iTXt chunks with valid layout', async () => {
    const png = new PngStream(2, 1, { text: { Description: 'Composed · the word “juniper”' } });
    await png.addRows(new Uint8Array(8), 1);
    const parts = await png.finish();
    const buf = Buffer.concat(parts.map((p) => Buffer.from(p)));
    const at = buf.indexOf('iTXt');
    expect(at).toBeGreaterThan(0);
    const len = buf.readUInt32BE(at - 4);
    const data = buf.subarray(at + 4, at + 4 + len);
    expect(data.subarray(0, 11).toString()).toBe('Description');
    expect([...data.subarray(11, 16)]).toEqual([0, 0, 0, 0, 0]);
    expect(data.subarray(16).toString('utf8')).toBe('Composed · the word “juniper”');
  });
});

async function rawRecipe(link: string) {
  const b = atob(link.slice(3).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Response(new Blob([Uint8Array.from(b, (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw')));
  return await out.text();
}

describe('private links (founder decision 2)', () => {
  const mine = P({ medium: 'flow', personal: { words: 'juniper', date: '2025-06-14', intensity: 0.7 } });

  it('by default carry the derived shape, not the word or date, and reproduce the same piece', async () => {
    const link = await encodeRecipe(mine);
    const raw = await rawRecipe(link);
    expect(raw).not.toMatch(/juniper|2025|06-14|14\.06/);
    const back = await decodeRecipe(link);
    expect(back.personal).toEqual({ intensity: 0.7 });
    expect(back.sealed?.inputs).toEqual(['date', 'word']);
    expect(artworkId(toConfig(back))).toBe(artworkId(toConfig(mine)));
    expect(toConfig(back).features).toEqual(toConfig(mine).features);
    for (const m of ['echo', 'matter'] as const) expect(artworkId(toConfig({ ...back, medium: m }))).toBe(artworkId(toConfig({ ...mine, medium: m })));
  });
  it('say honestly that a private input shaped the piece', async () => {
    const back = await decodeRecipe(await encodeRecipe(mine));
    expect(provenanceLabel(back)).toBe('Composed · Serene · a date and a word, kept private by its maker · not made from audio');
    expect(provenanceLabel(mine, undefined, { private: true })).toBe('Composed · Serene · a date and a word · not made from audio');
    expect(scoresOf(back, toConfig(back).features).map((s) => s.kind)).toEqual(['feeling']);
  });
  it('keep the seal when re-shared, and drop it for the visitor\'s own word', async () => {
    const back = await decodeRecipe(await encodeRecipe(mine));
    const again = await decodeRecipe(await encodeRecipe({ ...back, palette: 'indigo' }));
    expect(again.sealed).toBeTruthy();
    expect(toConfig(again).features).toEqual(toConfig(mine).features);
    // a project carrying its own word ignores a seal (a hand-made link cannot mix them)
    const mixed = sanitizeProject({ ...back, personal: { words: 'rosa' } });
    expect(mixed.sealed).toBeUndefined();
    expect(sanitizeProject({ ...back, sealed: { ...back.sealed, inputs: ['name'] } }).sealed).toBeUndefined();
  });
  it('include the word and date only when the maker chooses to', async () => {
    const link = await encodeRecipe(mine, { includePersonal: true });
    expect(await rawRecipe(link)).toMatch(/juniper/);
    const back = await decodeRecipe(link);
    expect(back.personal).toEqual(mine.personal);
    expect(back.sealed).toBeUndefined();
    expect(artworkId(toConfig(back))).toBe(artworkId(toConfig(mine)));
  });
  it('leave plain moods and sound pieces as they were', async () => {
    const plain = P();
    expect(toConfig(plain).features).toEqual(composeFeatures('serene', '1407-1'));
    const back = await decodeRecipe(await encodeRecipe(plain));
    expect(back.sealed).toBeUndefined();
    expect(artworkId(toConfig(back))).toBe(artworkId(toConfig(plain)));
  });
});
