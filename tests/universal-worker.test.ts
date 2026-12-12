import { afterEach, describe, expect, it, vi } from 'vitest';
import { detect, imageHeader, MAX_DATA_BYTES } from '../src/engine/inputs/detect.ts';
import { imageStats } from '../src/engine/inputs/image-stats.ts';
import { analyzeInput } from '../src/studio/universal.ts';

const bytes = (value: string) => Uint8Array.from(value, (c) => c.charCodeAt(0));
function png(w: number, h: number) {
  const buffer = new Uint8Array(33);
  buffer.set(bytes('\x89PNG\r\n\x1a\n\0\0\0\rIHDR'));
  const view = new DataView(buffer.buffer);
  view.setUint32(16, w);
  view.setUint32(20, h);
  return buffer;
}

describe('decoder admission', () => {
  it('never uses a MIME label or extension alone to authorize decoding', () => {
    const svg = bytes('<svg onload="alert(0)">');
    for (const mode of ['image', 'auto', 'audio'] as const) {
      expect(() => detect(svg, mode, 'image/jpeg', 'a.png')).toThrow(
        expect.objectContaining({ code: 'unsupported' })
      );
    }
    expect(detect(svg, 'file', 'image/svg+xml', 'a.svg').kind).toBe('file');
    expect(detect(svg, 'text').kind).toBe('text');
    expect(detect(bytes('PK\x03\x04'), 'image', 'image/jpeg', 'image.jpg')).toMatchObject({
      kind: 'file',
      warnings: [expect.any(String)],
    });
    expect(detect(bytes('%PDF'), 'auto', 'application/pdf').kind).toBe('file');
    expect(detect(bytes('RIFF1234WAVE'), 'auto').kind).toBe('audio');
    expect(detect(bytes('a,b'), 'auto', 'text/csv').kind).toBe('data');
    expect(detect(png(10, 10), 'file').kind).toBe('file');
  });

  it('validates signatures, dimensions and malformed segments before native decoding', () => {
    const cases = [
      png(32, 16),
      bytes('\xff\xd8\xff\xe0\0\x04ab\xff\xc2\0\x08\x08\0\x10\0\x20\x03'),
      bytes('GIF89a\x20\0\x10\0\0\0\0,\0\0\0\0\x20\0\x10\0\0'),
      bytes('RIFF1234WEBPVP8X1234\0\0\0\0\x1f\0\0\x0f\0\0'),
      bytes('RIFF1234WEBPVP8 1234\0\0\0\x9d\x01\x2a\x20\0\x10\0'),
      bytes('RIFF1234WEBPVP8L1234\x2f\x1f\xc0\x03\0'),
    ];
    for (const header of cases) {
      expect(imageHeader(header)).toEqual({ width: 32, height: 16 });
      expect(() => imageHeader(header.slice(0, 13))).toThrow(expect.objectContaining({ code: 'corrupt' }));
    }
    expect(() => imageHeader(png(0, 10))).toThrow(expect.objectContaining({ code: 'corrupt' }));
    expect(() => imageHeader(png(10_000, 5_001))).toThrow(expect.objectContaining({ code: 'too-large' }));
    expect(() => imageHeader(bytes('\xff\xd8\xff\xe1\0\0'))).toThrow(expect.objectContaining({ code: 'corrupt' }));
    expect(() => detect(new Uint8Array(), 'auto')).toThrow(expect.objectContaining({ code: 'empty' }));
  });
});

function swatch(paint: (x: number, y: number) => number[], n = 64) {
  const pixels = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < n * n; i++) pixels.set(paint(i % n, Math.floor(i / n)), i * 4);
  return imageStats(pixels, n, n);
}
describe('image@1', () => {
  it('tracks axis, spatial balance, and colour separately and reproducibly', () => {
    const split = (x: number) => (x < 16 ? [0, 0, 0, 255] : [255, 0, 0, 255]);
    const vertical = swatch(split);
    const grey = swatch((x) => (x < 16 ? [0, 0, 0, 255] : [137, 137, 137, 255]));
    const horizontal = swatch((_, y) => split(y));
    expect(vertical.axisStrength).toBe(1);
    expect(vertical.dominantAxis).toBeCloseTo(0.5);
    expect(vertical.balance.x).toBeCloseTo(0.25, 1);
    expect(horizontal.dominantAxis).toBe(0);
    expect(vertical.field).toHaveLength(96 * 16);
    expect(vertical.columnEnergy).toHaveLength(96);
    expect(vertical.palette[0].hex).toBe('#ff0000');
    expect(grey.saturation).toBe(0);
    expect(grey.field).toEqual(vertical.field);
    expect(grey.columnEnergy).toEqual(vertical.columnEnergy);
    expect(vertical).toEqual(swatch(split));
    expect(vertical).toEqual(swatch(split));
  });
  it('handles transparent, uniform, and noisy samples', () => {
    const blank = swatch(() => [255, 20, 30, 0], 1);
    expect(blank.palette[0]).toEqual({ hex: '#f3efe6', share: 1 });
    expect(blank.uniformity).toBe(1);
    expect(blank.edgeDensity).toBe(0);
    expect(blank.warnings.length).toBeGreaterThan(0);
    const noise = swatch((x, y) => [(197 * x * y) % 256, (19 * x + 7 * y) % 256, (243 * y) % 256, 255]);
    expect(noise.edgeDensity).toBeGreaterThan(0.2);
    expect(noise.uniformity).toBeLessThan(0.5);
    expect(() => imageStats(new Uint8ClampedArray(), 100, 100)).toThrow(
      expect.objectContaining({ code: 'corrupt' })
    );
    expect(() => imageStats(new Uint8ClampedArray(4), 1, 1, AbortSignal.abort())).toThrow(
      expect.objectContaining({ code: 'cancelled' })
    );
  });
});

// Fault injection without a browser. Browser QA separately exercises the real worker.
const fake = vi.hoisted(() => ({ post: vi.fn(), terminate: vi.fn() }));
vi.mock('../src/studio/universal.worker.ts?worker&inline', () => ({
  default: class {
    terminate = fake.terminate;
    postMessage() {
      fake.post(this);
    }
  },
}));
afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});
describe('one-shot analysis worker', () => {
  it('rejects pre-cancelled and oversized input before starting a worker', async () => {
    await expect(analyzeInput('text', 'a', AbortSignal.abort())).rejects.toMatchObject({ code: 'cancelled' });
    await expect(analyzeInput('data', '0'.repeat(MAX_DATA_BYTES + 1))).rejects.toMatchObject({
      code: 'too-large',
    });
    expect(fake.post).not.toHaveBeenCalled();
  });
  it('terminates immediately during synchronous work', async () => {
    const c = new AbortController();
    fake.post.mockImplementationOnce(() => c.abort());
    await expect(analyzeInput('text', 'a', c.signal)).rejects.toMatchObject({ code: 'cancelled' });
    expect(fake.terminate).toHaveBeenCalledOnce();
  });
  it('surfaces errors, releases workers and allows a fresh request', async () => {
    fake.post.mockImplementationOnce((w) => w.onerror({ preventDefault() {} }));
    await expect(analyzeInput('text', 'a')).rejects.toMatchObject({ code: 'worker' });
    fake.post.mockImplementationOnce((w) => w.onmessageerror());
    await expect(analyzeInput('text', 'a')).rejects.toMatchObject({ code: 'worker' });
    fake.post.mockImplementationOnce((w) => w.onmessage({ data: { kind: 'done', result: { warnings: [] } } }));
    await expect(analyzeInput('text', 'a')).resolves.toMatchObject({ warnings: [] });
    expect(fake.terminate).toHaveBeenCalledTimes(3);
  });
  it('kills an unresponsive worker', async () => {
    vi.useFakeTimers();
    const error = expect(analyzeInput('text', 'a')).rejects.toMatchObject({ code: 'worker' });
    await vi.advanceTimersByTimeAsync(90_000);
    await error;
    expect(fake.terminate).toHaveBeenCalledOnce();
  });
});
