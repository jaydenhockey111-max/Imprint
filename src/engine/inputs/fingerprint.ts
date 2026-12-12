import { InputError } from './errors.ts';
import { magic } from './detect.ts';

const MiB = 1024 * 1024;
const q = (x: number) => Math.round(x * 255) / 255;
const rotate = (x: number, n: number) => (x >>> n) | (x << (32 - n));

// WebCrypto.digest requires retaining the entire message. Compress aligned
// SHA-256 blocks as they arrive so even a 1 GiB file uses bounded scratch space.
const K = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98,
  0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8,
  0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819,
  0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
  0xc67178f2,
]);
function compressor() {
  const state = new Int32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Int32Array(64);
  function absorb(bytes: Uint8Array) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let pos = 0; pos + 64 <= bytes.length; pos += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getInt32(pos + 4 * i);
      for (let i = 16; i < 64; i++) {
        const x = w[i - 15],
          y = w[i - 2];
        w[i] =
          w[i - 16] +
          (rotate(x, 7) ^ rotate(x, 18) ^ (x >>> 3)) +
          w[i - 7] +
          (rotate(y, 17) ^ rotate(y, 19) ^ (y >>> 10));
      }
      let a = state[0],
        b = state[1],
        c = state[2],
        d = state[3],
        e = state[4],
        f = state[5],
        g = state[6],
        h = state[7];
      for (let i = 0; i < 64; i++) {
        const u = h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i];
        const v = (rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (b & c) ^ (a & c));
        h = g;
        g = f;
        f = e;
        e = (d + u) | 0;
        d = c;
        c = b;
        b = a;
        a = (u + v) | 0;
      }
      state[0] += a;
      state[1] += b;
      state[2] += c;
      state[3] += d;
      state[4] += e;
      state[5] += f;
      state[6] += g;
      state[7] += h;
    }
  }
  return { absorb, hex: () => Array.from(state, (n) => (n >>> 0).toString(16).padStart(8, '0')).join('') };
}

export function* sampleRanges(size: number) {
  const limit = Math.min(size, 256 * MiB);
  for (let offset = 0; offset < limit; offset += MiB) {
    const start =
      size <= limit || offset < 64 * MiB
        ? offset
        : offset >= 192 * MiB
          ? size - limit + offset
          : offset + Math.floor((size - limit) * ((offset / MiB - 64 + 0.5) / 128));
    yield { offset, start, stop: Math.min(size, start + MiB) };
  }
}

export async function fingerprint(file: Blob, signal?: AbortSignal, progress?: (fraction: number) => void) {
  function check() {
    if (signal?.aborted) throw new InputError('cancelled', 'File analysis cancelled.');
  }
  check();
  const size = file.size,
    limit = Math.min(size, 256 * MiB);
  if (!size) throw new InputError('empty', 'This file is empty.');
  const sampled = size > limit;
  const warnings = sampled ? ['Sampled 256 MiB across this file. Changes outside the samples may be missed.'] : [];
  const sha = compressor(),
    events = new Set<number>();
  const counts = new Uint32Array(96 * 256),
    hist = new Uint32Array(16);
  // Bounded direct-mapped cache of FNV-1a block hashes. Evictions can
  // underestimate distant repeats. These hashes never provide the seed.
  const blocks = new Uint32Array(1 << Math.min(20, Math.ceil(Math.log2(Math.max(1, limit / 32)))));
  let ascii = 0,
    runs = 0,
    runLength = 0,
    last = -1,
    repeats = 0,
    tag = 'unknown',
    end = 0;
  // Keep the hot loop synchronous, one window at a time. ASCII and nibble
  // frequencies are marginals of these counts, so compute them only once below.
  function scan(bytes: Uint8Array, offset: number) {
    let hash = 2166136261;
    let i = 0;
    while (i < bytes.length) {
      const bin = Math.floor(((offset + i) * 96) / limit);
      const stop = Math.min(bytes.length, Math.ceil(((bin + 1) * limit) / 96) - offset);
      let duplicate = false;
      while (i < stop) {
        const v = bytes[i];
        counts[(bin << 8) + v]++;
        runLength = v === last ? runLength + 1 : 1;
        last = v;
        if (runLength === 8) {
          runs += 8;
          events.add(q((offset + i - 7) / limit));
        } else if (runLength > 8) runs++;
        hash = Math.imul(hash ^ v, 16777619) >>> 0;
        if ((i & 63) === 63) {
          const slot = (hash ^ (hash >>> 16)) & (blocks.length - 1);
          if (blocks[slot] === (hash || 1)) {
            repeats++;
            duplicate = true;
          }
          blocks[slot] = hash || 1;
          hash = 2166136261;
        }
        i++;
      }
      if (duplicate) events.add(q(bin / 96));
    }
  }

  for (const { offset, start, stop } of sampleRanges(size)) {
    check();
    if (end !== start) {
      runLength = 0;
      last = -1;
    }
    end = stop;
    const bytes = new Uint8Array(await file.slice(start, end).arrayBuffer());
    if (bytes.length !== end - start) throw new InputError('corrupt', 'Could not read the entire sample.');
    check();
    if (!offset) tag = magic(bytes) ?? tag;
    sha.absorb(bytes);
    if (offset + bytes.length === limit) {
      // SHA-256(scanned bytes || original byte length as unsigned big endian uint64).
      const n = bytes.length % 64;
      const tail = new Uint8Array(n + 17 <= 64 ? 64 : 128),
        view = new DataView(tail.buffer);
      tail.set(bytes.subarray(bytes.length - n));
      view.setBigUint64(n, BigInt(size));
      tail[n + 8] = 128;
      view.setUint32(tail.length - 4, (limit + 8) * 8);
      sha.absorb(tail);
    }
    scan(bytes, offset);
    progress?.((offset + bytes.length) / limit);
  }
  check();
  const entropy: number[] = [],
    byteField: number[] = [];
  for (let i = 0; i < 96; i++) {
    const row = counts.subarray(i * 256, i * 256 + 256);
    const total = row.reduce((a, b) => a + b, 0);
    if (!total) {
      entropy.push(entropy[i - 1]);
      byteField.push(...byteField.slice(-16));
      continue;
    }
    let bits = 0;
    for (let j = 0; j < 256; j += 16) {
      let band = 0;
      for (let k = j; k < j + 16; k++)
        if (row[k]) {
          band += row[k];
          if (k >= 32 && k <= 126) ascii += row[k];
          const p = row[k] / total;
          bits -= p * Math.log2(p);
        }
      hist[j >> 4] += band;
      byteField.push(q(band / total));
    }
    entropy.push(q(bits / 8));
  }
  return {
    warnings,
    size,
    magic: tag,
    digest: sha.hex(),
    entropy,
    byteField,
    byteHistogram: Array.from(hist, (x) => q(x / limit)),
    events: [...events].sort((a, b) => a - b),
    runs: q(runs / limit),
    repeats: q(repeats / Math.max(1, Math.floor(limit / 64))),
    asciiShare: q(ascii / limit),
  };
}
