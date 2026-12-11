// Minimal 16-bit PCM WAV reader for Node tests and tools.
import { readFileSync } from 'node:fs';
export function readWav(path: string): { samples: Float32Array; sampleRate: number } {
  const b = readFileSync(path);
  const sampleRate = b.readUInt32LE(24);
  const channels = b.readUInt16LE(22);
  let off = 12;
  while (off < b.length) {
    const id = b.toString('ascii', off, off + 4), size = b.readUInt32LE(off + 4);
    if (id === 'data') {
      const n = size / 2 / channels;
      const s = new Float32Array(n);
      for (let i = 0; i < n; i++) s[i] = b.readInt16LE(off + 8 + i * 2 * channels) / 32768;
      return { samples: s, sampleRate };
    }
    off += 8 + size;
  }
  throw new Error('no data chunk');
}
