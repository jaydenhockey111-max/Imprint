// Generates deterministic synthetic test recordings (WAV, 22.05 kHz mono, 16-bit).
// These are synthesized stand-ins for real recordings, written by us, with no licensing restrictions.
// Run: node --experimental-strip-types tools/make-test-audio.ts
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRng } from '../src/engine/prng.ts';

const SR = 22050;
const OUT = 'public/audio';
mkdirSync(OUT, { recursive: true });

function wav(samples: Float32Array): Buffer {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2);
  return buf;
}
const normalize = (s: Float32Array, peak: number) => {
  let m = 0;
  for (const v of s) m = Math.max(m, Math.abs(v));
  if (m > 0) for (let i = 0; i < s.length; i++) s[i] = (s[i] / m) * peak;
  return s;
};
const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// One-pole / biquad helpers
function biquadBP(x: Float32Array, f: number, qv: number): Float32Array {
  const w = (2 * Math.PI * f) / SR, al = Math.sin(w) / (2 * qv);
  const b0 = al, b2 = -al, a0 = 1 + al, a1 = -2 * Math.cos(w), a2 = 1 - al;
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = (b0 * x[i] + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
function lowpass(x: Float32Array, f: number): Float32Array {
  const a = Math.exp((-2 * Math.PI * f) / SR);
  const y = new Float32Array(x.length);
  let p = 0;
  for (let i = 0; i < x.length; i++) { p = (1 - a) * x[i] + a * p; y[i] = p; }
  return y;
}
function reverb(x: Float32Array, mix: number): Float32Array {
  const y = Float32Array.from(x);
  const taps = [1557, 1617, 1491, 1422].map((d) => Math.round(d * 1.6));
  for (const d of taps) {
    const buf = new Float32Array(x.length);
    for (let i = d; i < x.length; i++) buf[i] = x[i - d] + 0.72 * buf[i - d];
    for (let i = 0; i < x.length; i++) y[i] += (mix / taps.length) * buf[i];
  }
  return y;
}

// 1. Lullaby: a hummed melody, slow and soft.
function lullaby() {
  const rng = createRng('lullaby');
  const melody = [64, 67, 69, 67, 64, 62, 60, -1, 62, 64, 67, 64, 62, 60, 59, 60, -1, 64, 67, 72, 71, 69, 67, -1];
  const dur = 1.15;
  const s = new Float32Array(Math.round(SR * dur * melody.length));
  melody.forEach((m, n) => {
    if (m < 0) return;
    const f0 = midi(m - 12);
    const start = Math.round(n * dur * SR), len = Math.round(dur * 1.1 * SR);
    let ph = 0;
    for (let i = 0; i < len && start + i < s.length; i++) {
      const t = i / SR;
      const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 5.2 * t);
      ph += (2 * Math.PI * f0 * vib) / SR;
      const env = Math.min(1, t / 0.18) * Math.exp(-Math.max(0, t - 0.75) * 5);
      s[start + i] += env * (Math.sin(ph) + 0.35 * Math.sin(2 * ph) + 0.12 * Math.sin(3 * ph)) * (0.8 + 0.2 * rng());
    }
  });
  return normalize(reverb(s, 0.25), 0.22);
}

// 2. Voice note: speech-like syllables from a glottal pulse train through formant filters.
function voice() {
  const rng = createRng('voice');
  const total = Math.round(SR * 18);
  const src = new Float32Array(total);
  const amp = new Float32Array(total);
  const vowels = [[730, 1090, 2440], [270, 2290, 3010], [530, 1840, 2480], [570, 840, 2410], [300, 870, 2240]];
  const formantTrack: number[][] = [];
  let t = 0.3;
  while (t < 17.4) {
    const phraseLen = rng.range(1.2, 3.2);
    const phraseEnd = Math.min(17.4, t + phraseLen);
    const baseF0 = rng.range(130, 190);
    while (t < phraseEnd) {
      const syl = rng.range(0.11, 0.28);
      const a = Math.round(t * SR), b = Math.min(total, Math.round((t + syl) * SR));
      const v = rng.pick(vowels);
      const f0 = baseF0 * (1.15 - 0.3 * ((t - (phraseEnd - phraseLen)) / phraseLen)) * rng.range(0.92, 1.1);
      let ph = 0;
      for (let i = a; i < b; i++) {
        ph += f0 / SR;
        if (ph >= 1) { ph -= 1; src[i] = 1; }
        const u = (i - a) / (b - a);
        amp[i] = Math.sin(Math.PI * u) ** 0.6 * rng.range(0.85, 1);
        formantTrack[i] = v;
      }
      t += syl + rng.range(0.01, 0.06);
    }
    t += rng.range(0.35, 0.8);
  }
  // Filter in 3 formant bands with the most common vowel per 2048 block
  const out = new Float32Array(total);
  const block = 1024;
  for (let s0 = 0; s0 < total; s0 += block) {
    const v = formantTrack[s0] || formantTrack[s0 + block / 2] || vowels[0];
    const seg = src.subarray(Math.max(0, s0 - 512), Math.min(total, s0 + block));
    const f1 = biquadBP(seg, v[0], 6), f2 = biquadBP(seg, v[1], 8), f3 = biquadBP(seg, v[2], 10);
    for (let i = 0; i < block && s0 + i < total; i++) {
      const k = i + (s0 - Math.max(0, s0 - 512));
      out[s0 + i] = (f1[k] + 0.6 * f2[k] + 0.25 * f3[k]) * amp[s0 + i];
    }
  }
  const breath = createRng('breath');
  for (let i = 0; i < total; i++) out[i] += 0.002 * (breath() - 0.5);
  return normalize(out, 0.5);
}

// 3. Heartbeat: a fast lub-dub pulse, like a baby's heartbeat on a monitor.
function heartbeat() {
  const rng = createRng('heart');
  const total = Math.round(SR * 16);
  const s = new Float32Array(total);
  const bpm = 138, period = 60 / bpm;
  for (let beat = 0; beat * period < 16; beat++) {
    const t0 = beat * period + rng.range(-0.006, 0.006);
    for (const [off, f, a] of [[0, 55, 1], [0.13, 70, 0.65]] as const) {
      const st = Math.round((t0 + off) * SR);
      for (let i = 0; i < SR * 0.12 && st + i < total; i++) {
        const t = i / SR;
        s[st + i] += a * Math.sin(2 * Math.PI * f * t * (1 - t * 1.5)) * Math.exp(-t * 38) * Math.min(1, t * 400);
      }
    }
  }
  const n = new Float32Array(total);
  for (let i = 0; i < total; i++) n[i] = rng() - 0.5;
  const whoosh = lowpass(lowpass(n, 400), 300);
  for (let i = 0; i < total; i++) {
    const phase = ((i / SR) % period) / period;
    s[i] += 0.5 * whoosh[i] * (0.4 + 0.6 * Math.sin(Math.PI * phase) ** 2);
  }
  return normalize(s, 0.6);
}

// 4. First dance: a slow piano-like chord progression with a melody.
function piano() {
  const rng = createRng('piano');
  const bpm = 72, beat = 60 / bpm;
  const total = Math.round(SR * 24);
  const s = new Float32Array(total);
  const pluck = (m: number, t0: number, vel: number, decay: number) => {
    const f = midi(m);
    const st = Math.round(t0 * SR);
    const len = Math.round(SR * 3.2);
    for (let i = 0; i < len && st + i < total; i++) {
      const t = i / SR;
      let v = 0;
      for (let h = 1; h <= 6; h++) {
        const fh = f * h * Math.sqrt(1 + 0.0004 * h * h);
        if (fh > 9000) break;
        v += Math.sin(2 * Math.PI * fh * t) * Math.exp(-t * decay * (0.6 + 0.5 * h)) / h;
      }
      s[st + i] += vel * v * Math.min(1, t * 300);
    }
  };
  const chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]];
  const tune = [76, 74, 72, 74, 76, 76, 76, -1, 74, 74, 74, -1, 76, 79, 79, -1, 76, 74, 72, 74, 76, 76, 76, 76, 74, 74, 76, 74, 72, -1, -1, -1];
  chords.forEach((c, i) => {
    const t0 = i * 4 * beat * 0.75;
    c.forEach((m, k) => pluck(m - 12, t0 + k * 0.03, 0.5, 1.1));
    pluck(c[0] - 24, t0, 0.55, 0.8);
  });
  tune.forEach((m, i) => { if (m > 0) pluck(m - 12, i * beat * 0.75 + rng.range(-0.01, 0.01), 0.42 * rng.range(0.85, 1.1), 1.6); });
  return normalize(reverb(s, 0.35), 0.55);
}

// 5. Rain on a window: broadband noise texture, drops, a distant roll of thunder.
function rain() {
  const rng = createRng('rain');
  const total = Math.round(SR * 20);
  const s = new Float32Array(total);
  const n = new Float32Array(total);
  for (let i = 0; i < total; i++) n[i] = rng() - 0.5;
  const hiss = biquadBP(n, 3500, 0.5);
  for (let i = 0; i < total; i++) s[i] = 0.35 * hiss[i] * (0.8 + 0.2 * Math.sin(i / SR * 0.7));
  for (let d = 0; d < 520; d++) {
    const st = Math.floor(rng() * (total - 800));
    const f = rng.range(1800, 6000), a = rng.range(0.05, 0.4);
    for (let i = 0; i < 600; i++) s[st + i] += a * Math.sin((2 * Math.PI * f * i) / SR) * Math.exp(-i / 60);
  }
  const rumble = lowpass(lowpass(n, 90), 60);
  const tc = 11.5;
  for (let i = 0; i < total; i++) {
    const t = i / SR;
    const env = t > tc ? Math.exp(-(t - tc) * 0.9) * Math.min(1, (t - tc) * 3) : 0;
    s[i] += 14 * env * rumble[i];
  }
  return normalize(s, 0.5);
}

// 6. Groove: a 118 BPM drum pattern with a bass line.
function groove() {
  const rng = createRng('groove');
  const bpm = 118, step = 60 / bpm / 4;
  const total = Math.round(SR * 16);
  const s = new Float32Array(total);
  const kick = [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0];
  const snare = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1];
  const bass = [40, -1, -1, 40, -1, -1, 43, -1, 45, -1, -1, 43, -1, 40, -1, -1];
  for (let k = 0; k * step < 16; k++) {
    const st = Math.round(k * step * SR);
    const p = k % 16;
    if (kick[p]) for (let i = 0; i < SR * 0.3 && st + i < total; i++) {
      const t = i / SR;
      s[st + i] += 0.9 * Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-t * 30)) * t) * Math.exp(-t * 9);
    }
    if (snare[p]) for (let i = 0; i < SR * 0.2 && st + i < total; i++) {
      const t = i / SR;
      s[st + i] += (0.5 * (rng() - 0.5) + 0.3 * Math.sin(2 * Math.PI * 190 * t)) * Math.exp(-t * 18);
    }
    for (let i = 0; i < SR * 0.05 && st + i < total; i++) {
      const t = i / SR;
      const n = rng() - 0.5;
      s[st + i] += (p % 2 ? 0.08 : 0.16) * n * Math.exp(-t * 90);
    }
    if (bass[p] > 0) {
      const f = midi(bass[p]);
      for (let i = 0; i < SR * step * 2.5 && st + i < total; i++) {
        const t = i / SR;
        s[st + i] += 0.35 * Math.tanh(2 * Math.sin(2 * Math.PI * f * t)) * Math.exp(-t * 4);
      }
    }
  }
  // High-pass the hats a bit by subtracting a lowpassed copy of noise transients
  return normalize(s, 0.7);
}

function silence() {
  return new Float32Array(SR * 3);
}

const recordings: Record<string, () => Float32Array> = { lullaby, voice, heartbeat, piano, rain, groove, silence };
for (const [name, fn] of Object.entries(recordings)) {
  const data = fn();
  writeFileSync(`${OUT}/${name}.wav`, wav(data));
  console.log(name, (data.length / SR).toFixed(1) + 's');
}
