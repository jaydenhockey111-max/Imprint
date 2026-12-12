import { describe, expect, it } from 'vitest';
import { text } from '../src/engine/inputs/text.ts';
import { data } from '../src/engine/inputs/data.ts';
import { fingerprint, sampleRanges } from '../src/engine/inputs/fingerprint.ts';

describe('text@1', () => {
  it('normalises canonical accents, line endings, outer whitespace and reads multiple scripts', () => {
    const a = text('Café!\n\n月 4 😃?');
    expect(a).toEqual(text('Cafe\u0301!\r\n\r\n月 4 😃?  \n'));
    expect(a.words).toBe(3);
    expect(a.sentences).toBe(2);
    expect(a.paragraphBreaks).toHaveLength(1);
    expect(a.questionShare).toBeCloseTo(0.5);
    expect(a.charClasses[11]).toBeGreaterThan(0);
    expect(a.letterField).toHaveLength(1536);
    expect(a.sentenceLengths[0]).toBeCloseTo(0.5);
    expect(a.sentenceLengths[95]).toBe(1);
    expect(JSON.stringify(a)).not.toContain('Café');
  });
  it('counts rhythm, repetition and short-word notes', () => {
    expect(text('Rosa').wordNotes).toHaveLength(4);
    expect(text('a').wordNotes).toEqual([0]);
    expect(text('a'.repeat(4000)).repetition).toBeGreaterThan(0.95);
    expect(text('a '.repeat(500)).lexicalDiversity).toBeCloseTo(0.02);
    expect(text('a. b. '.repeat(2)).sentences).toBe(4);
    expect(text('!!!').punctuationDensity).toBe(1);
    expect(text('hi\nhi').lineRegularity).toBe(1);
    expect(text('x'.repeat(1_000_001)).warnings).toHaveLength(1);
    expect(() => text('a' + '\u0301'.repeat(256))).toThrow();
    expect(() => text('  ')).toThrow(expect.objectContaining({ code: 'empty' }));
  });
});

describe('data@1', () => {
  it('orders dates, honours quoted commas, quoted newlines and escaped quotes', () => {
    const d = data('day,"label ""x""",n\n2024-02-01,"a\nb","1,000"\n2024-01-01,"b,y",700');
    expect(d.series).toEqual(data('[700,1000]').series);
    expect(d.columns).toBe(1);
    expect(d.rows).toBe(2);
    expect(data('x;y\r\n1;2\r\n2;4\n')).toEqual(data('x\ty\n1\t2\n2\t4'));
  });
  it('preserves trends, guards against false periods and reverses the line', () => {
    const trend = Array.from({ length: 53 }, (_, i) => i);
    const d = data(trend.join('\n'));
    expect(d.trend).toBe(1);
    expect(d.trendStrength).toBe(1);
    expect(d.periodicity).toBe(0);
    const reverse = data(JSON.stringify(trend.reverse()));
    expect(reverse.trend).toBe(-1);
    expect(reverse.series).toEqual(d.series.reverse());
    const wave = data('1\n2\n1\n0\n'.repeat(8));
    expect(wave.periodicity).toBe(1);
    expect(wave.lag).toBe(4);
  });
  it('uses complete pairs only, protects constant columns and retains missing positions', () => {
    const d = data('1,4,0\n2,3,0\n3,,0\n4,1,0\n5,0,0');
    expect(d.correlation).toBe(1);
    expect(d.correlationPairs).toBe(1);
    expect(d.missingShare).toBeCloseTo(1 / 15);
    expect(d.field).toHaveLength(1536);
    expect(data('1,2\n2,4').correlationPairs).toBe(0);
    expect(data('1\n\n3\n').missingShare).toBeCloseTo(1 / 3);
    expect(data('1\nNA\n3').rows).toBe(3);
    expect(data('7').constant).toBe(true);
    expect(data('[2,2,2,2,2]').outliers).toEqual([]);
    expect(data('[1,1,1,1,10]').outliers).toEqual([1]);
    expect(data('[-1e308,1e308]').series.every(Number.isFinite)).toBe(true);
  });
  it('rejects malformed, missing, oversized or executable-looking input', () => {
    for (const bad of ['', '[1,,2]', '[1,]', '[0,null]', 'x,y\n,\n,', 'a,b\n1,2,3', '"bad', '1"1', '=cmd()']) {
      expect(() => data(bad)).toThrow();
    }
    for (const big of ['1\n'.repeat(200001), '0,'.repeat(64) + '0', 'x'.repeat(20 * 1024 * 1024 + 1)]) {
      expect(() => data(big)).toThrow(expect.objectContaining({ code: 'too-large' }));
    }
  });
});

describe('file@1', () => {
  it('limits a 1 GiB input to disjoint 1 MiB samples with contiguous ends', () => {
    const m = 1024 * 1024;
    const ranges = [...sampleRanges(1024 * m)];
    expect(ranges).toHaveLength(256);
    ranges.forEach(({ start, stop }, i) => {
      expect(stop - start).toBe(m);
      if (i) expect(start).toBeGreaterThanOrEqual(ranges[i - 1].stop);
      if (i < 64) expect(start).toBe(i * m);
      if (i >= 192) expect(start).toBe((768 + i) * m);
    });
  });
  it('matches WebCrypto over bytes plus uint64 size across padding and chunk boundaries', async () => {
    for (const n of [1, 47, 48, 64, 1024 * 1024 + 1]) {
      const raw = new Uint8Array(n + 8);
      for (let i = 0; i < n; i++) raw[i] = i % 237;
      new DataView(raw.buffer).setBigUint64(n, BigInt(n));
      const expected = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
      const d = await fingerprint(new Blob([raw.subarray(0, n)]));
      expect(d.digest).toBe(Array.from(expected, (x) => x.toString(16).padStart(2, '0')).join(''));
      expect(d.byteField).toHaveLength(1536);
      expect(d.entropy.every(Number.isFinite)).toBe(true);
    }
  });
  it('locates appended padding and counts block repeats and entropy', async () => {
    const body = Uint8Array.from({ length: 96 * 256 }, (_, i) => i % 256);
    const original = await fingerprint(new Blob([body]));
    expect(original.entropy.every((x) => x === 1)).toBe(true);
    expect(original.runs).toBe(0);
    expect(original.repeats).toBeGreaterThan(0.9);
    const d = await fingerprint(new Blob([body, new Uint8Array(2000)]));
    expect(d.runs).toBeGreaterThan(0);
    expect(d.events.some((x) => Math.abs(x - body.length / d.size) < 0.003)).toBe(true);
    expect(d.digest).not.toBe(original.digest);
    await expect(fingerprint(new Blob())).rejects.toMatchObject({ code: 'empty' });
  });
  it('honours cancellation before and between chunks', async () => {
    const controller = new AbortController();
    const { signal } = controller;
    await expect(
      fingerprint(new Blob([new Uint8Array(2 ** 21)]), signal, () => controller.abort())
    ).rejects.toMatchObject({ code: 'cancelled' });
    expect(() => text('a', signal)).toThrow(expect.objectContaining({ code: 'cancelled' }));
    expect(() => data('1', signal)).toThrow(expect.objectContaining({ code: 'cancelled' }));
  });
});
