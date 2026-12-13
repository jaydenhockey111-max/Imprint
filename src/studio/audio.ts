// Audio input for the Studio: decode, choose a section, play it back, listen through the microphone.
// Everything stays on this device. Nothing is uploaded and nothing is written to storage.

import { AudioLimitError, audioHeader, audioPlan } from '../engine/inputs/audio-header.ts';
import { constrainedDevice } from './device.ts';

export const ANALYSIS_RATE = 22050;
export const MAX_SECONDS = 600; // longer files are analysed up to 10 minutes
export const MAX_BYTES = 120 * 1024 * 1024;
export const MIC_SECONDS = 30;

export interface DecodedAudio {
  mono: Float32Array; // 22.05 kHz mono, in memory only
  duration: number; // seconds of `mono`
  fullDuration: number; // the source's real length
  peaks: Float32Array; // 480 peak values for drawing
  playUrl?: string; // object URL or demo URL for playback; never uploaded
}

export class AudioInputError extends Error {
  constructor(readonly code: 'too-large' | 'decode' | 'empty' | 'permission' | 'no-mic' | 'unsupported', message: string) { super(message); }
}

// Read the declared length before decoding, then decode the whole file or only the prefix
// that covers the analysis window. Native decoders allocate the full PCM of whatever they are
// given, so a one-hour file must never reach decodeAudioData whole.
export async function decodeBlob(file: Blob, constrained = constrainedDevice()): Promise<{ mono: Float32Array; duration: number; fullDuration: number }> {
  if (file.size > MAX_BYTES) throw new AudioInputError('too-large', `This file is ${Math.round(file.size / 1048576)} MB. Files up to 120 MB can be read on this device.`);
  const read = async (start: number, end: number) => new Uint8Array(await file.slice(start, end).arrayBuffer());
  let plan;
  try {
    const header = await audioHeader(read, file.size);
    plan = audioPlan(header, file.size, { window: MAX_SECONDS, rate: ANALYSIS_RATE, constrained });
    let part: Blob = plan.bytes < file.size ? file.slice(0, plan.bytes) : file;
    if (plan.wav) {
      const head = await read(0, plan.wav.start);
      const v = new DataView(head.buffer);
      v.setUint32(4, plan.wav.start + plan.wav.bytes - 8, true);
      v.setUint32(plan.wav.start - 4, plan.wav.bytes, true);
      part = new Blob([head, file.slice(plan.wav.start, plan.wav.start + plan.wav.bytes)]);
    }
    const d = await decodeArrayBuffer(await part.arrayBuffer());
    return part === file ? d : { ...d, fullDuration: Math.max(d.fullDuration, header.duration ?? 0) };
  } catch (e) {
    if (e instanceof AudioLimitError) throw new AudioInputError(e.code, e.message);
    throw e;
  }
}

export async function decodeArrayBuffer(buf: ArrayBuffer): Promise<{ mono: Float32Array; duration: number; fullDuration: number }> {
  let decoded: AudioBuffer;
  try {
    const probe = new OfflineAudioContext(1, 1, ANALYSIS_RATE);
    decoded = await probe.decodeAudioData(buf);
  } catch {
    throw new AudioInputError('decode', 'Your browser could not read this file as audio. MP3, M4A (AAC), WAV and OGG usually work.');
  }
  if (!decoded.length) throw new AudioInputError('empty', 'This file contains no audio.');
  const duration = Math.min(decoded.duration, MAX_SECONDS);
  const len = Math.max(1, Math.ceil(duration * ANALYSIS_RATE));
  const off = new OfflineAudioContext(1, len, ANALYSIS_RATE);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  const out = await off.startRendering();
  return { mono: out.getChannelData(0), duration, fullDuration: decoded.duration };
}

export async function decodeFile(file: File): Promise<DecodedAudio> {
  if (file.size > MAX_BYTES) throw new AudioInputError('too-large', `This file is ${Math.round(file.size / 1048576)} MB. Files up to 120 MB can be read on this device.`);
  const d = await decodeBlob(file);
  return { ...d, peaks: peaksOf(d.mono, 480), playUrl: URL.createObjectURL(file) };
}

export async function decodeUrl(url: string): Promise<DecodedAudio> {
  const res = await fetch(url);
  if (!res.ok) throw new AudioInputError('decode', 'The demonstration audio could not be loaded.');
  const d = await decodeArrayBuffer(await res.arrayBuffer());
  return { ...d, peaks: peaksOf(d.mono, 480), playUrl: url };
}

export function peaksOf(x: Float32Array, n: number): Float32Array {
  const out = new Float32Array(n);
  const step = x.length / n;
  for (let i = 0; i < n; i++) {
    let m = 0;
    const a = Math.floor(i * step), b = Math.min(x.length, Math.floor((i + 1) * step));
    for (let j = a; j < b; j += 4) { const v = Math.abs(x[j]); if (v > m) m = v; }
    out[i] = m;
  }
  const max = Math.max(1e-6, ...out);
  return out.map((v) => v / max);
}

/** The most energetic window of `len` seconds (whole recording if shorter than len × 1.5). */
export function bestWindow(mono: Float32Array, len = 30): [number, number] {
  const dur = mono.length / ANALYSIS_RATE;
  if (dur <= len * 1.5) return [0, dur];
  const sec = Math.floor(dur);
  const e = new Float64Array(sec);
  for (let s = 0; s < sec; s++) { let a = 0; for (let i = s * ANALYSIS_RATE; i < (s + 1) * ANALYSIS_RATE; i += 8) a += mono[i] * mono[i]; e[s] = a; }
  let best = 0, bestV = -1, cur = 0;
  for (let s = 0; s < sec; s++) {
    cur += e[s];
    if (s >= len) cur -= e[s - len];
    if (s >= len - 1 && cur > bestV) { bestV = cur; best = s - len + 1; }
  }
  return [best, best + len];
}

export function sliceSeconds(mono: Float32Array, a: number, b: number): Float32Array {
  return mono.slice(Math.max(0, Math.floor(a * ANALYSIS_RATE)), Math.min(mono.length, Math.ceil(b * ANALYSIS_RATE)));
}

// ---------- microphone (experimental) ----------

const WORKLET = `class Tap extends AudioWorkletProcessor { process(inputs) { const ch = inputs[0] && inputs[0][0]; if (ch) this.port.postMessage(ch.slice(0)); return true; } } registerProcessor('imprint-tap', Tap);`;

export interface Listening { stop(): Promise<{ mono: Float32Array; duration: number }>; cancel(): void }

/**
 * Listen through the microphone for up to MIC_SECONDS. Voice processing is requested off, because it
 * damages music; browsers may ignore part of that request, so the level meter shows what really arrives.
 */
export async function listen(onLevel: (rms: number, seconds: number) => void, onLimit: () => void): Promise<Listening> {
  if (!navigator.mediaDevices?.getUserMedia) throw new AudioInputError('unsupported', 'This browser cannot use a microphone here. Listening needs a secure (https) page.');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    const name = (e as DOMException).name;
    if (name === 'NotFoundError' || name === 'OverconstrainedError') throw new AudioInputError('no-mic', 'No microphone was found on this device.');
    throw new AudioInputError('permission', 'Microphone access was not allowed. You can allow it in your browser’s site settings, or upload a file instead.');
  }
  const ctx = new AudioContext();
  const chunks: Float32Array[] = [];
  let total = 0, done = false;
  const rate = ctx.sampleRate;
  const take = (ch: Float32Array) => {
    if (done) return;
    chunks.push(ch); total += ch.length;
    let s = 0; for (let i = 0; i < ch.length; i++) s += ch[i] * ch[i];
    onLevel(Math.sqrt(s / ch.length), total / rate);
    if (total / rate >= MIC_SECONDS) onLimit();
  };
  const src = ctx.createMediaStreamSource(stream);
  let node: AudioNode;
  try {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const w = new AudioWorkletNode(ctx, 'imprint-tap');
    w.port.onmessage = (e) => take(e.data as Float32Array);
    node = w;
  } catch {
    // older engines: ScriptProcessor fallback
    const sp = ctx.createScriptProcessor(4096, 1, 1);
    sp.onaudioprocess = (e) => take(e.inputBuffer.getChannelData(0).slice(0));
    node = sp;
  }
  src.connect(node);
  const mute = ctx.createGain(); mute.gain.value = 0;
  node.connect(mute).connect(ctx.destination);
  const close = () => { done = true; stream.getTracks().forEach((t) => t.stop()); src.disconnect(); node.disconnect(); ctx.close(); };
  return {
    cancel() { close(); chunks.length = 0; },
    async stop() {
      close();
      const raw = new Float32Array(total);
      let o = 0; for (const c of chunks) { raw.set(c, o); o += c.length; }
      chunks.length = 0;
      const dur = total / rate;
      if (dur < 1) throw new AudioInputError('empty', 'That was too short. Listen for at least a few seconds.');
      // resample to the analysis rate
      const off = new OfflineAudioContext(1, Math.ceil(dur * ANALYSIS_RATE), ANALYSIS_RATE);
      const b = off.createBuffer(1, raw.length, rate);
      b.copyToChannel(raw as Float32Array<ArrayBuffer>, 0);
      const s = off.createBufferSource(); s.buffer = b; s.connect(off.destination); s.start();
      const out = await off.startRendering();
      return { mono: out.getChannelData(0), duration: dur };
    },
  };
}

/** Play a section of a decoded input. Returns a stop function. */
export function playSection(a: DecodedAudio, from: number, to: number, onEnd: () => void): () => void {
  if (a.playUrl) {
    const el = new Audio(a.playUrl);
    el.currentTime = from;
    const tick = () => { if (el.currentTime >= to) { el.pause(); onEnd(); } };
    el.addEventListener('timeupdate', tick);
    el.addEventListener('ended', onEnd);
    el.play().catch(() => onEnd());
    return () => { el.pause(); el.removeAttribute('src'); el.load(); };
  }
  const ctx = new AudioContext();
  const seg = sliceSeconds(a.mono, from, to);
  const b = ctx.createBuffer(1, seg.length, ANALYSIS_RATE);
  b.copyToChannel(seg as Float32Array<ArrayBuffer>, 0);
  const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination);
  s.onended = () => { ctx.close(); onEnd(); };
  s.start();
  return () => { try { s.stop(); } catch { /* already stopped */ } };
}
