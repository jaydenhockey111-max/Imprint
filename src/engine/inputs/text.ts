import { InputError } from './errors.ts';

import { wordNotes } from '../studio/moods.ts';

const q = (x: number) => Math.round(255 * Math.min(1, Math.max(0, x))) / 255;
const groups = ['aeiou', 'tns', 'hrd', 'lcm', 'fwyp', 'vbg', 'kjxqz'];
function category(c: string) {
  if (/[a-z]/.test(c)) return groups.findIndex((s) => s.includes(c));
  if (/\p{N}/u.test(c)) return 7;
  if (/\s/.test(c)) return 8;
  if (/[.!?。！？…]/.test(c)) return 9;
  if (/\p{P}/u.test(c)) return 10;
  if (/\p{Extended_Pictographic}/u.test(c)) return 11;
  if (/\p{Script=Han}/u.test(c)) return 12;
  if (/\p{Script=Latin}/u.test(c)) return 13;
  if (/\p{L}/u.test(c)) return 14;
  return 15;
}

// Count the bits of one fixed-Huffman DEFLATE block with a greedy, single-candidate
// 32 KiB dictionary. Platform compressors would make identical input browser-dependent.
function repetition(bytes: Uint8Array) {
  const last = new Int32Array(65536).fill(-1);
  let bits = 10;
  for (let i = 0; i < bytes.length;) {
    const hash = ((bytes[i] * 257 + bytes[i + 1]) * 257 + bytes[i + 2]) & 65535;
    const j = last[hash],
      d = i - j;
    last[hash] = i;
    let n = 0;
    if (j >= 0 && d <= 32768) {
      while (n < 258 && i + n < bytes.length && bytes[i + n] === bytes[j + n]) n++;
    }
    if (n < 3) bits += bytes[i++] < 144 ? 8 : 9;
    else {
      bits += (n >= 115 ? 8 : 7) + (n === 258 ? 0 : Math.max(0, Math.floor(Math.log2(n - 3)) - 2));
      bits += 5 + Math.max(0, Math.floor(Math.log2(d - 1)) - 1);
      i += n;
    }
  }
  return q(1 - Math.ceil(bits / 8) / bytes.length);
}

export function text(value: string, signal?: AbortSignal) {
  function check() {
    if (signal?.aborted) throw new InputError('cancelled', 'Text analysis cancelled.');
  }
  check();
  const warnings = value.length > 1_000_000 ? ['Only the first million UTF-16 units were analysed.'] : [];
  const bounded = value.slice(0, 1_000_000);
  // Pathologically long runs of combining marks can make NFC reordering quadratic.
  if (/\p{M}{256}/u.test(bounded)) throw new InputError('too-large', 'Too many consecutive combining marks.');
  const s = bounded.normalize('NFC').replace(/\r\n?/g, '\n').trim();
  if (!s) throw new InputError('empty', 'Enter some text.');
  let words = 0,
    letters = 0,
    squares = 0,
    diversity = 0,
    longest = 1;
  let questions = 0,
    exclamations = 0,
    count = 0,
    punct = 0;
  const lengths: number[] = [],
    window = new Map<string, number>(),
    queue: string[] = [];
  for (const [token] of s.matchAll(/[\p{L}\p{N}]+|[.!?…。！？\n]+/gu)) {
    if (/^[.!?…。！？\n]/.test(token)) {
      if (count) {
        lengths.push(count);
        questions += +/[?？]/.test(token);
        exclamations += +/[!！]/.test(token);
        count = 0;
      }
      continue;
    }
    if ((words & 4095) === 0) check();
    const word = token.toLowerCase(),
      pos = words % 50;
    if (words >= 50) {
      const old = queue[pos],
        left = window.get(old)! - 1;
      if (!left) window.delete(old);
      else window.set(old, left);
    }
    queue[pos] = word;
    window.set(word, (window.get(word) || 0) + 1);
    if (++words >= 50) diversity += window.size / 50;
    longest = Math.max(longest, ++count);
    let size = 0;
    for (const _ of word) size++;
    letters += size;
    squares += size * size;
  }
  if (count) lengths.push(count);

  let lines = 0,
    width = 0,
    width2 = 0;
  for (const [line] of s.matchAll(/[^\n]+/g)) {
    lines++;
    width += line.length;
    width2 += line.length ** 2;
  }
  const paragraphBreaks = new Set<number>();
  for (const m of s.matchAll(/\n(?:[^\S\n]*\n)+/g)) paragraphBreaks.add(q(m.index / s.length));
  const punctuation = Array(8).fill(0),
    hist = Array(16).fill(0);
  const bins = Array(96 * 16).fill(0),
    totals = Array(96).fill(0);
  const pairs = new Map<number, number>();
  let previous = -1,
    repeatedCount = 0,
    characters = 0,
    offset = 0;
  for (const c of s) {
    if ((characters++ & 4095) === 0) check();
    const k = category(c.toLowerCase()),
      i = Math.floor((offset * 96) / s.length);
    hist[k]++;
    bins[i * 16 + k]++;
    totals[i]++;
    offset += c.length;
    if (k === 9 || k === 10) punct++;
    const p = [',，', '.。', '!！', '?？', ';；', ':：', '—…', '"“”‘’\''].findIndex((g) => g.includes(c));
    if (p >= 0) punctuation[p]++;
    const code = c.codePointAt(0)!;
    if (previous >= 0) {
      const key = previous * 0x110000 + code;
      if (pairs.size < 65536 || pairs.has(key)) {
        const freq = (pairs.get(key) || 0) + 1;
        pairs.set(key, freq);
        repeatedCount = Math.max(repeatedCount, freq);
      }
    }
    previous = code;
  }
  // Carry a short word's notes across empty slices.
  const letterField = bins.map((_, i) => {
    let slice = i >> 4;
    while (!totals[slice]) slice--;
    return q(bins[slice * 16 + (i % 16)] / totals[slice]);
  });
  const mean = letters / Math.max(1, words);
  return {
    wordNotes:
      words === 1 && characters <= 24
        ? wordNotes(s)
            .filter((n): n is number => n !== null)
            .map(q)
        : [],
    warnings,
    characters,
    words,
    sentences: lengths.length,
    lines,
    repeatedCount,
    sentenceLengths: Array.from({ length: 96 }, (_, i) =>
      q((lengths[Math.floor((i * lengths.length) / 96)] || 0) / longest)
    ),
    paragraphBreaks: [...paragraphBreaks],
    lineRegularity: lines < 2 ? 0 : q(1 - Math.sqrt(Math.max(0, (lines * width2) / (width * width) - 1))),
    punctuation: punctuation.map((x) => q(x / characters)),
    punctuationDensity: q(punct / characters),
    charClasses: hist.map((x) => q(x / characters)),
    letterField,
    lexicalDiversity: q(words >= 50 ? diversity / (words - 49) : window.size / Math.max(1, words)),
    repetition: repetition(new TextEncoder().encode(s)),
    wordLengthMean: q(mean / 16),
    wordLengthSpread: q(Math.sqrt(Math.max(0, squares / Math.max(1, words) - mean * mean)) / 16),
    questionShare: q(questions / Math.max(1, lengths.length)),
    exclaimShare: q(exclamations / Math.max(1, lengths.length)),
    length: q(Math.log1p(characters) / Math.log1p(1e6)),
  };
}
