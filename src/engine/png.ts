// Streaming PNG encoder (RGBA8, sRGB) built on the platform's CompressionStream. No dependencies, no DOM:
// runs in a Worker and in Node 18+. Rows are fed band by band, so a 4800 × 6000 poster never needs one
// giant canvas or a full-size pixel buffer.

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(parts: Uint8Array[]) {
  let c = 0xffffffff;
  for (const b of parts) for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32([out.subarray(4, 8 + data.length)]));
  return out;
}

/** iTXt payload: keyword, no compression, no language tag, UTF-8 text. */
export function itxt(key: string, text: string): Uint8Array {
  const k = new TextEncoder().encode(key.replace(/[^\x20-\x7e]/g, '').slice(0, 79));
  const t = new TextEncoder().encode(text);
  const out = new Uint8Array(k.length + 5 + t.length);
  out.set(k, 0); // then: NUL, flag 0, method 0, empty language NUL, empty translated keyword NUL
  out.set(t, k.length + 5);
  return out;
}

export class PngStream {
  private writer: WritableStreamDefaultWriter<Uint8Array>;
  private collected: Promise<Uint8Array[]>;
  private rows = 0;
  private prev: Uint8Array;
  readonly head: Uint8Array[];
  constructor(readonly W: number, readonly H: number, opts: { ppi?: number; text?: Record<string, string> } = {}) {
    const cs = new CompressionStream('deflate'); // zlib format, as PNG's IDAT requires
    this.writer = cs.writable.getWriter() as WritableStreamDefaultWriter<Uint8Array>;
    this.collected = (async () => {
      const parts: Uint8Array[] = [];
      const reader = cs.readable.getReader();
      for (;;) { const { value, done } = await reader.read(); if (done) break; parts.push(value as Uint8Array); }
      return parts;
    })();
    this.prev = new Uint8Array(W * 4);
    const ihdr = new Uint8Array(13);
    const dv = new DataView(ihdr.buffer);
    dv.setUint32(0, W); dv.setUint32(4, H); ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
    this.head = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', ihdr), chunk('sRGB', Uint8Array.of(0))];
    if (opts.ppi) {
      const ppm = Math.round(opts.ppi / 0.0254);
      const p = new Uint8Array(9); const pv = new DataView(p.buffer);
      pv.setUint32(0, ppm); pv.setUint32(4, ppm); p[8] = 1;
      this.head.push(chunk('pHYs', p));
    }
    // Source information travels as PNG text metadata (iTXt, UTF-8), not as words painted on the wallpaper.
    for (const [k, v] of Object.entries(opts.text ?? {})) this.head.push(chunk('iTXt', itxt(k, v)));
  }
  /** Add `rows` rows of RGBA pixels (top to bottom). Uses the Up filter, which suits smooth artwork. */
  async addRows(rgba: Uint8Array | Uint8ClampedArray, rows: number) {
    const stride = this.W * 4;
    const out = new Uint8Array(rows * (stride + 1));
    for (let y = 0; y < rows; y++) {
      const o = y * (stride + 1);
      out[o] = 2; // Up
      const row = rgba.subarray(y * stride, (y + 1) * stride);
      for (let i = 0; i < stride; i++) out[o + 1 + i] = (row[i] - this.prev[i]) & 255;
      this.prev.set(row);
    }
    this.rows += rows;
    await this.writer.write(out);
  }
  /** Finish the stream and return the file as byte parts (ready for `new Blob(parts)`). */
  async finish(): Promise<Uint8Array[]> {
    if (this.rows !== this.H) throw new Error(`PNG has ${this.rows} of ${this.H} rows.`);
    await this.writer.close();
    const z = await this.collected;
    const idat: Uint8Array[] = [];
    // group compressed output into IDAT chunks of up to 1 MiB
    let buf: Uint8Array[] = [], size = 0;
    const flush = () => { if (!size) return; const d = new Uint8Array(size); let o = 0; for (const b of buf) { d.set(b, o); o += b.length; } idat.push(chunk('IDAT', d)); buf = []; size = 0; };
    for (const b of z) { buf.push(b); size += b.length; if (size >= 1 << 20) flush(); }
    flush();
    return [...this.head, ...idat, chunk('IEND', new Uint8Array(0))];
  }
}

/** Read width and height from a PNG's IHDR (for tests and QA). */
export function pngSize(bytes: Uint8Array): { W: number; H: number } {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!sig.every((v, i) => bytes[i] === v)) throw new Error('Not a PNG.');
  const dv = new DataView(bytes.buffer, bytes.byteOffset);
  return { W: dv.getUint32(16), H: dv.getUint32(20) };
}
