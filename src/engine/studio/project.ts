// A Studio project: the person's choices. `toConfig` turns it into the canonical ImprintConfig.
// Pure TypeScript (no DOM) so it runs in Node tests and in the browser.

import type { ImprintConfig, Source } from '../config.ts';
import type { AudioFeatures } from '../features/analyze.ts';
import type { FlowGesture, FlowStyle } from '../families/flow2.ts';
import { COMPOSE_VERSION, composeFeatures, getMood, MOODS } from './moods.ts';
import { FORMATS, getFormat, type FormatId } from './formats.ts';
import { PALETTES } from '../palettes.ts';

export const PROJECT_VERSION = 1;
export const STUDIO_ALGORITHM = 'flow@2';

export interface AudioInput {
  kind: 'file' | 'mic' | 'demo';
  /** Derived, quantized features only. Never audio. */
  features: AudioFeatures;
  durationSec: number; // length of the whole input
  segment?: [number, number]; // seconds analysed, when not the whole input
  demo?: string; // demo id, for demo tracks only
}

export interface Project {
  v: number;
  mode: 'compose' | 'audio';
  mood: string;
  seed: string;
  palette: string;
  texture: number; // 0..1  fine and open → dense and short
  movement: number; // 0..1  still → turbulent
  gesture: FlowGesture;
  bend: number;
  air: number;
  sheen: number;
  weight: number;
  style: FlowStyle;
  format: FormatId;
  plate: { show: boolean; title: string; date: string; inscription: string };
  branding: boolean; // small Imprint mark, social formats only
  audio?: AudioInput;
}

export function moodDefaults(moodId: string) {
  const m = getMood(moodId).start;
  return { palette: m.palette, texture: m.texture, movement: m.movement, gesture: m.gesture, bend: m.bend, air: m.air, sheen: m.sheen, weight: m.weight };
}

export function newProject(seed = '1407', mood = 'serene'): Project {
  return {
    v: PROJECT_VERSION, mode: 'compose', mood, seed, style: 'silk', format: 'phone',
    plate: { show: false, title: '', date: '', inscription: '' }, branding: true,
    ...moodDefaults(mood),
  };
}

const clamp = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
const oneOf = <T extends string>(x: unknown, opts: readonly T[], d: T): T => (opts.includes(x as T) ? (x as T) : d);

/** Validate anything read from storage or a link; unknown values fall back to defaults. */
export function sanitizeProject(x: any): Project {
  const d = newProject();
  if (!x || typeof x !== 'object') return d;
  const mood = oneOf(x.mood, MOODS.map((m) => m.id), d.mood as any);
  const p: Project = {
    v: PROJECT_VERSION,
    mode: x.mode === 'audio' && x.audio ? 'audio' : 'compose',
    mood,
    seed: typeof x.seed === 'string' && x.seed.length <= 24 ? x.seed : d.seed,
    palette: oneOf(x.palette, PALETTES.map((p) => p.id), d.palette),
    texture: clamp(x.texture, 0, 1, d.texture),
    movement: clamp(x.movement, 0, 1, d.movement),
    gesture: oneOf(x.gesture, ['auto', 'sweep', 'wave', 'arc'] as const, d.gesture),
    bend: clamp(x.bend, 0.2, 2, d.bend),
    air: clamp(x.air, 0, 1, d.air),
    sheen: clamp(x.sheen, 0, 1, d.sheen),
    weight: clamp(x.weight, 0.5, 1.6, d.weight),
    style: oneOf(x.style, ['silk', 'tress', 'vapour'] as const, 'silk'),
    format: oneOf(x.format, FORMATS.map((f) => f.id), d.format),
    plate: {
      show: !!x.plate?.show,
      title: String(x.plate?.title ?? '').slice(0, 60),
      date: String(x.plate?.date ?? '').slice(0, 40),
      inscription: String(x.plate?.inscription ?? '').slice(0, 120),
    },
    branding: x.branding !== false,
  };
  if (p.mode === 'audio' && isFeatures(x.audio?.features)) {
    p.audio = {
      kind: oneOf(x.audio.kind, ['file', 'mic', 'demo'] as const, 'file'),
      features: x.audio.features,
      durationSec: clamp(x.audio.durationSec, 0, 36000, x.audio.features.duration),
      segment: Array.isArray(x.audio.segment) && x.audio.segment.length === 2 ? [Number(x.audio.segment[0]) || 0, Number(x.audio.segment[1]) || 0] : undefined,
      demo: typeof x.audio.demo === 'string' ? x.audio.demo.slice(0, 24) : undefined,
    };
  } else p.mode = 'compose';
  return p;
}

function isFeatures(f: any): f is AudioFeatures {
  return !!f && Array.isArray(f.envelope) && f.envelope.length === 96 && Array.isArray(f.spectro) && f.spectro.length === 96 && Array.isArray(f.bands) && Array.isArray(f.onsets);
}

/** Round every feature value to 1/255 so recipe links reproduce the features exactly. */
export function quantizeFeatures(f: AudioFeatures): AudioFeatures {
  const u = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 255) / 255;
  return {
    ...f,
    loudness: u(f.loudness), dynamics: u(f.dynamics), centroid: u(f.centroid), flatness: u(f.flatness), flux: u(f.flux),
    tempoConfidence: u(f.tempoConfidence), silence: u(f.silence), pitch: u(f.pitch),
    envelope: f.envelope.map(u), bands: f.bands.map(u), spectro: f.spectro.map((r) => r.map(u)), onsets: f.onsets.map(u),
    duration: Math.round(f.duration * 100) / 100, onsetRate: Math.round(f.onsetRate * 100) / 100,
  };
}

/** Composed features are cached: they are a pure function of (mood, seed). */
const composedCache = new Map<string, AudioFeatures>();
function composed(mood: string, seed: string) {
  const k = mood + '|' + seed;
  let f = composedCache.get(k);
  if (!f) { f = composeFeatures(mood, seed); composedCache.set(k, f); if (composedCache.size > 64) composedCache.delete(composedCache.keys().next().value!); }
  return f;
}

export function projectSource(p: Project): Source {
  if (p.mode === 'audio' && p.audio) {
    const s: Source = { kind: p.audio.kind, durationSec: Math.round(p.audio.durationSec * 10) / 10 };
    if (p.audio.segment) s.segment = [Math.round(p.audio.segment[0] * 10) / 10, Math.round(p.audio.segment[1] * 10) / 10];
    if (p.audio.kind === 'demo' && p.audio.demo) s.demo = p.audio.demo;
    return s;
  }
  return { kind: 'composed', mood: p.mood, composeVersion: COMPOSE_VERSION };
}

/** The canonical config for a project, optionally overriding the seed (for variation thumbnails). */
export function toConfig(p: Project, seedOverride?: string): ImprintConfig {
  const seed = seedOverride ?? p.seed;
  const fmt = getFormat(p.format);
  const region = p.plate.show && fmt.plateRegion ? fmt.plateRegion : fmt.region;
  const features = p.mode === 'audio' && p.audio ? p.audio.features : composed(p.mood, seed);
  return {
    algorithmVersion: STUDIO_ALGORITHM,
    seed,
    features,
    palette: p.palette,
    params: {
      style: p.style,
      density: Math.round((0.55 + 1.0 * p.texture) * 1000) / 1000,
      length: Math.round((1.9 - 1.3 * p.texture) * 1000) / 1000,
      flow: Math.round((0.2 + 1.9 * p.movement) * 1000) / 1000,
      weight: p.weight,
      air: p.air,
      sheen: p.sheen,
      gesture: p.gesture,
      bend: p.bend,
      margin: 0.05,
      region: region.join(','),
    },
    source: projectSource(p),
    format: fmt.id,
  };
}

/** Human label for where the shape came from. Always shown with the artwork. */
export function provenanceLabel(p: Project, demoTitle?: string): string {
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  if (p.mode === 'audio' && p.audio) {
    const a = p.audio;
    const seg = a.segment ? `${mmss(a.segment[0])}–${mmss(a.segment[1])}` : mmss(a.durationSec);
    if (a.kind === 'demo') return `From sound · synthetic demo${demoTitle ? `: ${demoTitle}` : ''} · ${seg}`;
    if (a.kind === 'mic') return `From sound · listened via microphone · ${seg}`;
    return `From sound · your file · ${seg}`;
  }
  return `Composed · ${getMood(p.mood).name} · not made from audio`;
}

// ---------- recipe links ----------
// The recipe carries the choices and, for audio pieces, the quantized features: never audio, file names,
// titles, dates or inscriptions. It lives in the URL fragment, which browsers do not send to servers.

function b64url(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64url(s: string) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
async function pipe(bytes: Uint8Array, t: CompressionStream | DecompressionStream) {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(t));
  return new Uint8Array(await out.arrayBuffer());
}

export async function encodeRecipe(p: Project): Promise<string> {
  const { plate, ...rest } = p;
  const r: any = { ...rest, plate: { show: false, title: '', date: '', inscription: '' } };
  if (p.mode === 'audio' && p.audio) {
    const f = p.audio.features;
    const to8 = (a: number[]) => a.map((x) => Math.round(x * 255));
    r.audio = { ...p.audio, features: { ...f, envelope: to8(f.envelope), bands: to8(f.bands), spectro: to8(f.spectro.flat()), onsets: to8(f.onsets) } };
  }
  const bytes = new TextEncoder().encode(JSON.stringify(r));
  return 'r1.' + b64url(await pipe(bytes, new CompressionStream('deflate-raw')));
}

export async function decodeRecipe(s: string): Promise<Project> {
  if (!s.startsWith('r1.')) throw new Error('Unknown recipe version.');
  const bytes = await pipe(unb64url(s.slice(3)), new DecompressionStream('deflate-raw'));
  const r = JSON.parse(new TextDecoder().decode(bytes));
  if (r.audio?.features) {
    const f = r.audio.features;
    const from8 = (a: number[]) => a.map((x: number) => x / 255);
    const flat = from8(f.spectro);
    f.envelope = from8(f.envelope); f.bands = from8(f.bands); f.onsets = from8(f.onsets);
    f.spectro = Array.from({ length: 96 }, (_, i) => flat.slice(i * 16, i * 16 + 16));
  }
  return sanitizeProject(r);
}
