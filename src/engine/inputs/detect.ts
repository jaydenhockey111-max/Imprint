// Only allow browser decoding of supported binary signatures. MIME and extension
// can select a text parser but cannot grant access to a media decoder.
import { InputError } from './errors.ts';

export type InputKind = 'text' | 'data' | 'image' | 'audio' | 'file';
export type Mode = InputKind | 'auto';
export const MAX_IMAGE_BYTES = 40 * 1024 ** 2;
export const MAX_DATA_BYTES = 20 * 1024 ** 2;
export const HEADER_BYTES = 1024 ** 2;

function matches(b: Uint8Array, start: number, literal: string) {
  for (let i = 0; i < literal.length; i++) if (b[start + i] !== literal.charCodeAt(i)) return false;
  return true;
}

export function magic(b: Uint8Array) {
  if (matches(b, 0, '\x89PNG\r\n\x1a\n')) return 'png';
  if (matches(b, 0, '\xff\xd8\xff')) return 'jpeg';
  if (matches(b, 0, 'GIF87a') || matches(b, 0, 'GIF89a')) return 'gif';
  if (matches(b, 0, 'RIFF') && matches(b, 8, 'WEBP')) return 'webp';
  if (matches(b, 0, 'RIFF') && matches(b, 8, 'WAVE')) return 'wav';
  if (matches(b, 0, 'OggS')) return 'ogg';
  if (matches(b, 0, 'fLaC')) return 'flac';
  if (matches(b, 0, 'ID3') || (b[0] === 255 && (b[1] & 224) === 224)) return 'mpeg';
  if (matches(b, 0, '\x1a\x45\xdf\xa3')) return 'webm';
  if (matches(b, 4, 'ftyp') && ['M4A ', 'mp42', 'isom', 'mp41'].some((brand) => matches(b, 8, brand)))
    return 'mp4';
  if (matches(b, 0, '%PDF')) return 'pdf';
  if (matches(b, 0, 'PK\x03\x04')) return 'zip';
  return undefined;
}

export function detect(b: Uint8Array, mode: Mode, mime = '', name = '') {
  if (!b.length) throw new InputError('empty', 'This file is empty.');
  const tag = magic(b);
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const extension: InputKind | undefined = /^(png|jpe?g|gif|webp|svg|heic|avif)$/.test(ext)
    ? 'image'
    : /^(mp3|wav|flac|ogg|aac|m4a|webm)$/.test(ext)
      ? 'audio'
      : /^(csv|tsv|json)$/.test(ext)
        ? 'data'
        : /^(txt|md|log)$/.test(ext)
          ? 'text'
          : undefined;
  const declared: InputKind | undefined = mime.startsWith('image/')
    ? 'image'
    : mime.startsWith('audio/')
      ? 'audio'
      : /^(text\/(csv|tab-separated-values)|application\/json)/.test(mime)
        ? 'data'
        : mime.startsWith('text/')
          ? 'text'
          : undefined;
  const binary: InputKind | undefined = !tag
    ? undefined
    : ['png', 'jpeg', 'gif', 'webp'].includes(tag)
      ? 'image'
      : ['pdf', 'zip'].includes(tag)
        ? 'file'
        : 'audio';
  const kind = mode === 'file' ? 'file' : (binary ?? (mode === 'auto' ? (declared ?? extension ?? 'file') : mode));
  if ((kind === 'image' || kind === 'audio') && !binary) {
    throw new InputError('unsupported', 'Unrecognized media header. Try it as a digital fingerprint.');
  }
  const mismatch =
    mode !== 'file' && [mode === 'auto' ? undefined : mode, declared, extension].some((k) => k && k !== kind);
  return {
    kind,
    tag,
    warnings: mismatch
      ? ['File type mismatch. Using the detected ' + (kind === 'file' ? 'digital fingerprint' : kind) + ' mode.']
      : [],
  };
}

function invalid(): never {
  throw new InputError('corrupt', 'Missing or invalid image dimensions. Try it as a digital fingerprint.');
}

function dimensions(width: number, height: number) {
  if (!width || !height) invalid();
  if (width * height > 50_000_000 || Math.max(width, height) > 65535) {
    throw new InputError('too-large', 'Use an image up to 50 megapixels and 65,535 pixels per side.');
  }
  return { width, height };
}

// Read at most the first MiB. Refuse long metadata chains rather than decoding blind.
export function imageHeader(b: Uint8Array) {
  const tag = magic(b);
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  if (tag === 'png') {
    if (b.length < 33 || v.getUint32(8) !== 13 || !matches(b, 12, 'IHDR')) invalid();
    return dimensions(v.getUint32(16), v.getUint32(20));
  }
  if (tag === 'gif') {
    if (b.length < 13) invalid();
    const size = dimensions(v.getUint16(6, true), v.getUint16(8, true));
    let i = 13 + (b[10] & 128 ? 6 << (b[10] & 7) : 0);
    while (b[i] === 0x21) {
      i += 2;
      while (b[i]) i += 1 + b[i];
      i++;
    }
    if (b[i] !== 0x2c || i + 10 > b.length) invalid();
    const frame = dimensions(v.getUint16(i + 5, true), v.getUint16(i + 7, true));
    if (frame.width > size.width || frame.height > size.height) invalid();
    return size;
  }
  if (tag === 'webp') {
    if (b.length < 25) invalid();
    if (matches(b, 12, 'VP8L') && b[20] === 0x2f) {
      const packed = v.getUint32(21, true);
      return dimensions((packed & 16383) + 1, ((packed >>> 14) & 16383) + 1);
    }
    if (b.length < 30) invalid();
    if (matches(b, 12, 'VP8X')) {
      const u24 = (i: number) => v.getUint16(i, true) + (b[i + 2] << 16);
      return dimensions(1 + u24(24), 1 + u24(27));
    }
    if (matches(b, 12, 'VP8 ') && matches(b, 23, '\x9d\x01\x2a')) {
      return dimensions(v.getUint16(26, true) & 16383, v.getUint16(28, true) & 16383);
    }
    invalid();
  }
  if (tag === 'jpeg') {
    let i = 2;
    while (i + 4 <= b.length && b[i] === 255) {
      while (b[i] === 255) i++;
      const marker = b[i++];
      if (i + 2 > b.length || marker === 0xda || marker === 0xd9) invalid();
      const len = v.getUint16(i);
      if (len < 2 || i + len > b.length) invalid();
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        if (len < 8) invalid();
        return dimensions(v.getUint16(i + 5), v.getUint16(i + 3));
      }
      i += len;
    }
    invalid();
  }
  throw new InputError('unsupported', 'Use a PNG, JPEG, WebP or GIF, or try a digital fingerprint.');
}
