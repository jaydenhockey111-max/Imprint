import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { audioHeader, audioPlan, AUDIO_BUDGET, AudioLimitError, type AudioHeader } from '../src/engine/inputs/audio-header.ts';

// Three-second 440 Hz tones encoded with ffmpeg 6 (original, generated for these tests).
const dir = new URL('./fixtures/audio/', import.meta.url);
async function header(name: string) {
  const b = new Uint8Array(readFileSync(new URL(name, dir)));
  return audioHeader(async (s, e) => b.subarray(s, e), b.length);
}
const opts = { window: 600, rate: 22050, constrained: false };
const MiB = 1024 * 1024;

describe('audio headers', () => {
  it.each([
    ['tone.wav', 'wav', 1, 8000, true],
    ['tone.flac', 'flac', 1, 8000, true],
    ['tone.mp3', 'mpeg', 2, 44100, true],
    ['tone-noxing.mp3', 'mpeg', 1, 44100, false],
    ['tone.ogg', 'ogg', 2, 44100, true],
    ['tone.opus', 'ogg', 1, 48000, true],
    ['tone.webm', 'webm', 2, 48000, true],
    ['tone-faststart.m4a', 'mp4', 1, 44100, true],
    ['tone-moovlast.m4a', 'mp4', 2, 44100, true],
  ])('%s declares its length, channels and rate', async (name, format, channels, rate, exact) => {
    const h = await header(name);
    expect(h).toMatchObject({ format, channels, sampleRate: rate, exact });
    // Encoder padding and frame rounding allow a small excess; a constant-bitrate estimate may overshoot.
    expect(h.duration).toBeGreaterThan(2.9);
    expect(h.duration).toBeLessThan(exact ? 3.2 : 3.6);
  });

  it('knows where the MP4 sample table sits', async () => {
    expect((await header('tone-faststart.m4a')).moovFirst).toBe(true);
    expect((await header('tone-moovlast.m4a')).moovFirst).toBe(false);
  });

  it('reports unknown formats and truncated headers without throwing', async () => {
    const read = (b: Uint8Array) => async (s: number, e: number) => b.subarray(s, e);
    const junk = new Uint8Array(64).fill(7);
    expect(await audioHeader(read(junk), 64)).toEqual({ format: 'unknown', exact: false });
    const wav = new Uint8Array(readFileSync(new URL('tone.wav', dir))).subarray(0, 30);
    expect((await audioHeader(read(wav), 30)).duration).toBeUndefined();
    const flac = new Uint8Array(readFileSync(new URL('tone.flac', dir))).subarray(0, 12);
    expect((await audioHeader(read(flac), 12)).duration).toBeUndefined();
  });
});

describe('audio decode plan', () => {
  const song: AudioHeader = { format: 'mpeg', duration: 240, exact: true, channels: 2, sampleRate: 44100 };

  it('decodes files within the analysis window whole', () => {
    expect(audioPlan(song, 4 * MiB, opts)).toMatchObject({ bytes: 4 * MiB, seconds: 240 });
  });

  it('takes a prefix of long files that covers the window', () => {
    const hour = { ...song, duration: 3600 };
    const plan = audioPlan(hour, 57 * MiB, opts);
    expect(plan.bytes).toBeLessThan(11 * MiB);
    expect(plan.seconds).toBeGreaterThanOrEqual(600);
    expect(plan.seconds).toBeLessThan(640);
    expect(plan.estimate).toBeLessThan(AUDIO_BUDGET.desktop);
  });

  it('cuts WAV at a frame boundary', () => {
    const wav: AudioHeader = { format: 'wav', duration: 3600, exact: true, channels: 2, sampleRate: 44100, pcm: { start: 44, bytes: 3600 * 44100 * 4, frame: 4 } };
    const plan = audioPlan(wav, 44 + 3600 * 44100 * 4, opts);
    expect(plan.wav!.bytes % 4).toBe(0);
    expect(plan.wav!.bytes / 4 / 44100).toBeGreaterThanOrEqual(600);
  });

  it('refuses a long M4A, which cannot be decoded in part, and accepts a short one whole', () => {
    const m4a: AudioHeader = { format: 'mp4', duration: 3600, exact: true, channels: 1, sampleRate: 44100, moovFirst: true };
    expect(() => audioPlan(m4a, 29 * MiB, opts)).toThrow(AudioLimitError);
    expect(audioPlan({ ...m4a, duration: 300 }, 3 * MiB, opts).bytes).toBe(3 * MiB);
  });

  it('refuses decodes over budget on phone-class devices but not on desktop', () => {
    const wav: AudioHeader = { format: 'wav', duration: 600, exact: true, channels: 2, sampleRate: 48000, pcm: { start: 44, bytes: 600 * 48000 * 4, frame: 4 } };
    expect(() => audioPlan(wav, 44 + 600 * 48000 * 4, { ...opts, constrained: true })).toThrow(/needs about \d+ MB/);
    expect(audioPlan(wav, 44 + 600 * 48000 * 4, opts).estimate).toBeLessThan(AUDIO_BUDGET.desktop);
  });

  it('refuses many-channel audio and large files of unknown length', () => {
    expect(() => audioPlan({ ...song, channels: 12 }, MiB, opts)).toThrow(/mono or stereo/);
    expect(() => audioPlan({ format: 'webm', exact: false }, 8 * MiB, opts)).toThrow(/does not declare its length/);
    expect(audioPlan({ format: 'webm', exact: false }, 256 * 1024, opts).bytes).toBe(256 * 1024);
  });
});
