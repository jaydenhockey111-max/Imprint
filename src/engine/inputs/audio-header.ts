// Read an audio file's declared length, channel count and sample rate before any
// decoding, so the caller can bound the PCM that a native decoder will allocate.
// Compressed size alone predicts nothing: an hour of 24 kbps Opus is 10 MB and
// decodes to gigabytes. Pure functions over byte ranges: no DOM, runs in Node.
//
// Supported: WAV, FLAC, MP3 (Xing/Info/VBRI or constant bitrate), Ogg Vorbis/Opus,
// WebM/Matroska and MP4/M4A. Anything else, or a missing length, is reported as
// unknown so the caller can refuse it or cap it conservatively.

export type Read = (start: number, end: number) => Promise<Uint8Array>;

export interface AudioHeader {
  format: 'wav' | 'flac' | 'mpeg' | 'ogg' | 'webm' | 'mp4' | 'unknown';
  /** Seconds. Undefined when the file does not declare a usable length. */
  duration?: number;
  /** True when the length comes from a header field, not an estimate. */
  exact: boolean;
  channels?: number;
  sampleRate?: number;
  /** WAV only: byte range of the sample data and the bytes per frame. */
  pcm?: { start: number; bytes: number; frame: number };
  /** MP4 only: the sample table precedes the media data, so a prefix is decodable. */
  moovFirst?: boolean;
}

const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const finite = (x: number) => (Number.isFinite(x) && x > 0 ? x : undefined);

export async function audioHeader(read: Read, size: number): Promise<AudioHeader> {
  const head = await read(0, Math.min(size, 1 << 20));
  if (ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 4) === 'WAVE') return wav(head, size);
  if (ascii(head, 0, 4) === 'fLaC') return flac(head);
  if (ascii(head, 0, 4) === 'OggS') return ogg(head, read, size);
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return webm(head);
  if (ascii(head, 4, 4) === 'ftyp') return mp4(read, size);
  if (ascii(head, 0, 3) === 'ID3' || (head[0] === 255 && (head[1] & 0xe0) === 0xe0)) return mpeg(head, size);
  return { format: 'unknown', exact: false };
}

function wav(b: Uint8Array, size: number): AudioHeader {
  const v = view(b);
  let channels: number | undefined, sampleRate: number | undefined, frame: number | undefined;
  for (let i = 12; i + 8 <= b.length; ) {
    const id = ascii(b, i, 4);
    const len = v.getUint32(i + 4, true);
    if (id === 'fmt ' && i + 24 <= b.length) {
      channels = v.getUint16(i + 10, true);
      sampleRate = v.getUint32(i + 12, true);
      frame = v.getUint16(i + 20, true);
    }
    if (id === 'data') {
      if (!channels || !sampleRate || !frame) break;
      const start = i + 8;
      // A streaming writer may leave 0 or 0xFFFFFFFF here. Trust the file size then.
      const bytes = Math.min(len === 0 || len === 0xffffffff ? Infinity : len, size - start);
      return {
        format: 'wav',
        duration: finite(Math.floor(bytes / frame) / sampleRate),
        exact: true,
        channels,
        sampleRate,
        pcm: { start, bytes, frame },
      };
    }
    i += 8 + len + (len & 1);
  }
  return { format: 'wav', exact: false, channels, sampleRate };
}

function flac(b: Uint8Array): AudioHeader {
  // STREAMINFO is always the first metadata block.
  if (b.length < 26 || (b[4] & 0x7f) !== 0) return { format: 'flac', exact: false };
  const sampleRate = (b[18] << 12) | (b[19] << 4) | (b[20] >> 4);
  const channels = ((b[20] >> 1) & 7) + 1;
  const total = (b[21] & 15) * 2 ** 32 + view(b).getUint32(22);
  return { format: 'flac', duration: total && sampleRate ? total / sampleRate : undefined, exact: !!total, channels, sampleRate };
}

async function ogg(b: Uint8Array, read: Read, size: number): Promise<AudioHeader> {
  const packet = 27 + b[26]; // first page: 27-byte header plus its segment table
  let channels: number | undefined, sampleRate: number | undefined, clock: number | undefined;
  if (ascii(b, packet, 7) === '\x01vorbis') {
    channels = b[packet + 11];
    sampleRate = clock = view(b).getUint32(packet + 12, true);
  } else if (ascii(b, packet, 8) === 'OpusHead') {
    channels = b[packet + 9];
    sampleRate = 48000; // Opus always decodes at 48 kHz
    clock = 48000;
  }
  if (!clock) return { format: 'ogg', exact: false, channels, sampleRate };
  // The last page's granule position is the stream length in samples.
  const tail = await read(Math.max(0, size - 65536), size);
  for (let i = tail.length - 14; i >= 0; i--) {
    if (tail[i] !== 0x4f || ascii(tail, i, 4) !== 'OggS') continue;
    const v = view(tail);
    const granule = v.getUint32(i + 6, true) + v.getUint32(i + 10, true) * 2 ** 32;
    if (granule > 0 && granule < 2 ** 52) return { format: 'ogg', duration: granule / clock, exact: true, channels, sampleRate };
  }
  return { format: 'ogg', exact: false, channels, sampleRate };
}

function webm(b: Uint8Array): AudioHeader {
  const v = view(b);
  const out: AudioHeader = { format: 'webm', exact: false };
  let scale = 1e6;
  let raw: number | undefined;
  const vint = (i: number, mask: boolean) => {
    const first = b[i];
    let len = 1;
    while (len <= 8 && !(first & (0x80 >> (len - 1)))) len++;
    if (len > 8 || i + len > b.length) return undefined;
    let value = mask ? first & (0xff >> len) : first;
    let unknown = value === (0xff >> len);
    for (let k = 1; k < len; k++) {
      value = value * 256 + b[i + k];
      unknown &&= b[i + k] === 255;
    }
    return { value: mask && unknown ? Infinity : value, len };
  };
  const float = (i: number, n: number) => (n === 4 ? v.getFloat32(i) : n === 8 ? v.getFloat64(i) : NaN);
  const uint = (i: number, n: number) => {
    let x = 0;
    for (let k = 0; k < n; k++) x = x * 256 + b[i + k];
    return x;
  };
  // Containers to enter: Segment, Info, Tracks, TrackEntry, Audio. Stop at the first Cluster.
  const enter = new Set([0x18538067, 0x1549a966, 0x1654ae6b, 0xae, 0xe1]);
  for (let i = 0; i < b.length; ) {
    const id = vint(i, false);
    if (!id) break;
    const len = vint(i + id.len, true);
    if (!len) break;
    const body = i + id.len + len.len;
    if (id.value === 0x1f43b675) break;
    if (id.value === 0x1a45dfa3) i = body + len.value;
    else if (enter.has(id.value)) i = body;
    else {
      if (body + len.value > b.length) break;
      if (id.value === 0x2ad7b1) scale = uint(body, len.value);
      if (id.value === 0x4489) raw = float(body, len.value);
      if (id.value === 0xb5) out.sampleRate = finite(float(body, len.value));
      if (id.value === 0x9f) out.channels = uint(body, len.value);
      i = body + len.value;
    }
  }
  if (raw && Number.isFinite(raw) && raw > 0) {
    out.duration = (raw * scale) / 1e9;
    out.exact = true;
  }
  return out;
}

async function mp4(read: Read, size: number): Promise<AudioHeader> {
  const out: AudioHeader = { format: 'mp4', exact: false };
  // Walk top-level boxes by their headers only. The sample table (moov) may sit after the media data.
  let seenMdat = false;
  for (let at = 0, n = 0; at + 8 <= size && n < 64; n++) {
    const h = await read(at, Math.min(size, at + 16));
    const v = view(h);
    let len = v.getUint32(0);
    const type = ascii(h, 4, 4);
    if (len === 1 && h.length >= 16) len = v.getUint32(8) * 2 ** 32 + v.getUint32(12);
    else if (len === 0) len = size - at;
    if (len < 8) break;
    if (type === 'mdat') seenMdat = true;
    if (type === 'moov') {
      if (len > 16 << 20) break; // implausibly large sample table: refuse rather than read it
      const moov = await read(at, Math.min(size, at + len));
      out.moovFirst = !seenMdat;
      const mv = view(moov);
      const mvhd = find(moov, 'mvhd');
      if (mvhd >= 0) {
        // size, type, version, flags, then creation and modification times of 4 or 8 bytes.
        const version = moov[mvhd + 8];
        const timescale = mv.getUint32(mvhd + (version === 1 ? 28 : 20));
        const duration =
          version === 1
            ? mv.getUint32(mvhd + 32) * 2 ** 32 + mv.getUint32(mvhd + 36)
            : mv.getUint32(mvhd + 24);
        if (timescale && duration) {
          out.duration = duration / timescale;
          out.exact = true;
        }
      }
      // First audio sample entry: channel count at +24 and 16.16 sample rate at +32 from the box start.
      for (const entry of ['mp4a', 'alac', 'Opus', 'fLaC', 'ac-3', 'ec-3']) {
        const i = find(moov, entry);
        if (i >= 0 && i + 36 <= moov.length) {
          out.channels = mv.getUint16(i + 24);
          out.sampleRate = mv.getUint32(i + 32) >>> 16;
          break;
        }
      }
      return out;
    }
    at += len;
  }
  return out;
}

// Offset of the 4-byte type field of the first box with this type, minus 4 (the box start).
function find(b: Uint8Array, type: string) {
  const t = [...type].map((c) => c.charCodeAt(0));
  for (let i = 4; i + 4 <= b.length; i++)
    if (b[i] === t[0] && b[i + 1] === t[1] && b[i + 2] === t[2] && b[i + 3] === t[3]) return i - 4;
  return -1;
}

const MPEG_RATES = [
  [11025, 12000, 8000],
  [0, 0, 0],
  [22050, 24000, 16000],
  [44100, 48000, 32000],
];
const L3_KBPS = {
  v1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  v2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};

function mpegFrame(b: Uint8Array, i: number) {
  if (i + 4 > b.length || b[i] !== 255 || (b[i + 1] & 0xe0) !== 0xe0) return undefined;
  const version = (b[i + 1] >> 3) & 3; // 3: MPEG-1, 2: MPEG-2, 0: MPEG-2.5
  const layer = (b[i + 1] >> 1) & 3; // 1: Layer III
  const bitrateIndex = b[i + 2] >> 4;
  const rateIndex = (b[i + 2] >> 2) & 3;
  if (version === 1 || layer !== 1 || bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) return undefined;
  const sampleRate = MPEG_RATES[version][rateIndex];
  const kbps = (version === 3 ? L3_KBPS.v1 : L3_KBPS.v2)[bitrateIndex];
  const samples = version === 3 ? 1152 : 576;
  const length = Math.floor(((samples / 8) * kbps * 1000) / sampleRate) + ((b[i + 2] >> 1) & 1);
  const channels = b[i + 3] >> 6 === 3 ? 1 : 2;
  return { version, sampleRate, kbps, samples, length, channels };
}

function mpeg(b: Uint8Array, size: number): AudioHeader {
  let i = 0;
  if (ascii(b, 0, 3) === 'ID3' && b.length >= 10) {
    i = 10 + ((b[6] & 127) << 21) + ((b[7] & 127) << 14) + ((b[8] & 127) << 7) + (b[9] & 127) + (b[5] & 16 ? 10 : 0);
  }
  const audioStart = i;
  // Require two consecutive frames to reject a false sync inside metadata.
  let first;
  for (; i + 4 <= b.length; i++) {
    const f = mpegFrame(b, i);
    if (f && mpegFrame(b, i + f.length)) {
      first = f;
      break;
    }
  }
  if (!first) return { format: 'mpeg', exact: false };
  const base = { format: 'mpeg' as const, channels: first.channels, sampleRate: first.sampleRate };
  const side = first.version === 3 ? (first.channels === 1 ? 17 : 32) : first.channels === 1 ? 9 : 17;
  const x = i + 4 + side;
  const v = view(b);
  if (['Xing', 'Info'].includes(ascii(b, x, 4)) && b[x + 7] & 1) {
    const frames = v.getUint32(x + 8);
    if (frames) return { ...base, duration: (frames * first.samples) / first.sampleRate, exact: true };
  }
  if (ascii(b, i + 36, 4) === 'VBRI') {
    const frames = v.getUint32(i + 50);
    if (frames) return { ...base, duration: (frames * first.samples) / first.sampleRate, exact: true };
  }
  // No length header. Walk a few frames and divide by the lowest bitrate seen, which
  // overestimates the length of a variable-bitrate file rather than underestimating it.
  let kbps = first.kbps;
  for (let j = i, n = 0; n < 32; n++) {
    const f = mpegFrame(b, j);
    if (!f) break;
    kbps = Math.min(kbps, f.kbps);
    j += f.length;
  }
  return { ...base, duration: ((size - audioStart) * 8) / (kbps * 1000), exact: false };
}

const MiB = 1024 * 1024;
/** Estimated peak bytes a native decode may hold. Desktop and constrained (phone-class) budgets. */
export const AUDIO_BUDGET = { desktop: 1024 * MiB, constrained: 512 * MiB };
/** Assumed bitrate floor when a file does not declare its length (16 kbps). */
const FLOOR_BPS = 16_000;

export interface AudioPlan {
  /** Bytes from the start of the file to hand to the decoder. Equal to the size when no prefix is taken. */
  bytes: number;
  /** WAV prefixes need their RIFF and data sizes rewritten. */
  wav?: { start: number; bytes: number };
  /** Seconds the decoder is expected to produce at most. */
  seconds: number;
  /** Calculated peak in bytes. An estimate calibrated on desktop Chromium, not a measurement. */
  estimate: number;
}

export class AudioLimitError extends Error {
  constructor(readonly code: 'too-large' | 'unsupported', message: string) {
    super(message);
  }
}

/**
 * Decide how much of a file to decode, or refuse it. Files no longer than the analysis
 * window decode whole, exactly as before. Longer files decode a prefix that covers the
 * window, because only the window is analysed. A refusal never depends on the device for
 * a file that fits the smaller budget, so a given file gives one result or a clear error.
 */
export function audioPlan(h: AudioHeader, size: number, opts: { window: number; rate: number; constrained: boolean }): AudioPlan {
  const budget = opts.constrained ? AUDIO_BUDGET.constrained : AUDIO_BUDGET.desktop;
  const channels = h.channels || 2;
  const rate = h.sampleRate || 48000;
  if (channels > 8) throw new AudioLimitError('unsupported', 'Use a mono or stereo recording.');
  // Native-rate decode plus the resampled copy, with 25% headroom (MP4/AAC measured near twice
  // that), the compressed bytes in memory and the mono analysis buffer.
  const factor = h.format === 'mp4' ? 2 : 1.25;
  const estimate = (seconds: number, bytes: number) =>
    seconds * channels * (rate + opts.rate) * 4 * factor + bytes + Math.min(seconds, opts.window) * opts.rate * 4;
  let bytes = size;
  let seconds: number;
  let wav: AudioPlan['wav'];
  if (!h.duration) {
    seconds = (size * 8) / FLOOR_BPS;
  } else if (h.duration <= opts.window + 1) {
    seconds = h.duration;
  } else {
    // Take a prefix that covers the window with a margin, so the analysed samples match a full decode.
    const cover = opts.window * 1.05 + 2;
    if (h.pcm) {
      const frames = Math.ceil(cover * (h.sampleRate ?? rate));
      wav = { start: h.pcm.start, bytes: Math.min(h.pcm.bytes, frames * h.pcm.frame) };
      bytes = wav.start + wav.bytes;
      seconds = Math.min(h.duration, cover);
    } else if (h.format === 'mp4') {
      // A prefix of an MP4 is not a valid file: its sample table still lists the missing media.
      // Measured in Chromium, a decoded prefix did not match a full decode, so refuse instead.
      throw new AudioLimitError(
        'too-large',
        `This M4A is about ${Math.round(h.duration / 60)} minutes long. Trim it to 10 minutes or less, or export it as MP3, WAV or FLAC, which can be read in part.`
      );
    } else {
      bytes = Math.min(size, Math.ceil((size * cover) / h.duration) + 65536);
      seconds = Math.min(h.duration, (h.duration * bytes) / size);
    }
  }
  const peak = estimate(seconds, bytes);
  if (peak > budget) {
    const minutes = Math.max(1, Math.round(seconds / 60));
    throw new AudioLimitError(
      'too-large',
      h.duration
        ? `Decoding this ${channels > 2 ? channels + '-channel ' : ''}recording needs about ${Math.round(peak / MiB)} MB, more than this device can safely use. Try a shorter excerpt or a mono or compressed version.`
        : `This file does not declare its length, so up to ${minutes} minutes could be decoded. Export it as MP3, M4A, WAV or FLAC, or use a shorter excerpt.`
    );
  }
  return { bytes, wav, seconds, estimate: peak };
}
