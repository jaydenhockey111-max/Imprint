// A Studio project: the person's choices. `toConfig` turns it into the canonical ImprintConfig.
// Pure TypeScript (no DOM) so it runs in Node tests and in the browser.

import type { ImprintConfig, InputSource, PersonalKind, Source } from '../config.ts';
import type { AudioFeatures } from '../features/analyze.ts';
import type { FlowGesture, FlowStyle } from '../families/flow2.ts';
import { COMPOSE_VERSION, composeFeatures, dateDigits, getMood, MOODS, wordNotes, type Personal } from './moods.ts';
import { FORMATS, getFormat, type FormatId } from './formats.ts';
import { PALETTES } from '../palettes.ts';

export const PROJECT_VERSION = 1;
export const STUDIO_ALGORITHM = 'flow@2';

/** The artistic mediums. FLOW is the flagship and default; each renders the same features differently. */
export type Medium = 'flow' | 'echo' | 'matter';
export const MEDIUMS: { id: Medium; name: string; algorithm: string; line: string }[] = [
  { id: 'flow', name: 'Flow', algorithm: 'flow@2', line: 'Silk strands that follow one gesture' },
  { id: 'echo', name: 'Echo', algorithm: 'echo@1', line: 'A ring of dots, like a score you can read' },
  { id: 'matter', name: 'Matter', algorithm: 'matter@2', line: 'A single sculpted ribbon, lit like an object' },
];

/** Where a piece begins. A starting point only decides which input the Studio shows first; all of them feed one project. */
export type StartPoint = 'feeling' | 'sound' | 'moment' | 'words';

/** What a person may write on a wallpaper. Off by default; nothing is written unless they choose it. */
export interface Inscription { show: boolean; text: string; kind: 'phrase' | 'date' | 'title' | 'initials'; place: 'low' | 'high' | 'corner' }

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
  mode: 'compose' | 'audio' | 'input';
  inputs?: {
    features: AudioFeatures;
    source: InputSource;
    layout: 'orbit' | 'score';
    form: 'ring' | 'stone' | 'vessel' | 'ribbon';
    inks?: string;
    direction: number;
  };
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
  /** Phase 2B. Optional on read so Phase 2A projects and links still open. */
  medium?: Medium;
  /** Personal inputs for composed pieces: intensity 0..1, an ISO date, a short word or phrase. */
  personal?: Personal;
  /** Optional text on wallpapers; a separate thing from the poster plate. */
  words?: Inscription;
  /**
   * A piece opened from a link whose maker kept their word or date private: the derived, quantized features
   * stand in for the inputs, so the composition reproduces without the word or date being in the link.
   */
  sealed?: Sealed;
}

export interface Sealed { features: AudioFeatures; inputs: PersonalKind[] }

/** Which private inputs shaped a composed piece: from its personal inputs, or from a sealed link. */
export function personalKinds(p: Project): PersonalKind[] {
  if (p.mode !== 'compose') return [];
  const x = p.personal ?? {};
  const k: PersonalKind[] = [];
  if (dateDigits(x.date).length) k.push('date');
  if (x.words && wordNotes(x.words).some((n) => n !== null)) k.push('word');
  return k.length ? k : (p.sealed?.inputs ?? []);
}
const kindsPhrase = (k: PersonalKind[]) => k.map((x) => `a ${x}`).join(' and ');

export const NO_INSCRIPTION: Inscription = { show: false, text: '', kind: 'phrase', place: 'low' };

export function moodDefaults(moodId: string) {
  const m = getMood(moodId).start;
  return { palette: m.palette, texture: m.texture, movement: m.movement, gesture: m.gesture, bend: m.bend, air: m.air, sheen: m.sheen, weight: m.weight };
}

export function newProject(seed = '1407', mood = 'serene'): Project {
  return {
    v: PROJECT_VERSION, mode: 'compose', mood, seed, style: 'silk', format: 'phone',
    plate: { show: false, title: '', date: '', inscription: '' }, branding: true,
    medium: 'flow', personal: {}, words: { ...NO_INSCRIPTION },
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
    medium: oneOf(x.medium, ['flow', 'echo', 'matter'] as const, 'flow'),
    personal: sanitizePersonal(x.personal),
    words: {
      show: !!x.words?.show,
      text: String(x.words?.text ?? '').slice(0, 40),
      kind: oneOf(x.words?.kind, ['phrase', 'date', 'title', 'initials'] as const, 'phrase'),
      place: oneOf(x.words?.place, ['low', 'high', 'corner'] as const, 'low'),
    },
  };
  if (x.mode !== 'input' && p.mode === 'compose' && isFeatures(x.sealed?.features) && !personalKinds(p).length) {
    const inputs = (['date', 'word'] as const).filter((k) => Array.isArray(x.sealed.inputs) && x.sealed.inputs.includes(k));
    if (inputs.length) p.sealed = { features: quantizeFeatures(x.sealed.features), inputs };
  }
  if (p.mode === 'audio' && isFeatures(x.audio?.features)) {
    p.audio = {
      kind: oneOf(x.audio.kind, ['file', 'mic', 'demo'] as const, 'file'),
      features: x.audio.features,
      durationSec: clamp(x.audio.durationSec, 0, 36000, x.audio.features.duration),
      segment: Array.isArray(x.audio.segment) && x.audio.segment.length === 2 ? [Number(x.audio.segment[0]) || 0, Number(x.audio.segment[1]) || 0] : undefined,
      demo: typeof x.audio.demo === 'string' ? x.audio.demo.slice(0, 24) : undefined,
    };
  } else p.mode = 'compose';
  if (x.mode === 'input') {
    const i = x.inputs, s = i?.source, f = i?.features;
    const unit = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1;
    const row = (r: number[]) => Array.isArray(r) && r.length === 16 && r.every(unit);
    if (!isFeatures(f) || !f.envelope.every(unit) || !f.spectro.every(row) || !row(f.bands)
      || f.onsets.length > 96 || !f.onsets.every(unit) || f.v !== 1
      || ![f.loudness,f.dynamics,f.centroid,f.flatness,f.flux,f.pitch,f.silence,f.tempoConfidence].every(unit)
      || ![f.tempo,f.duration,f.onsetRate].every(n => Number.isFinite(n) && n >= 0 && n <= 36000)
      || s?.kind !== 'input' || (s.map !== 'map@1' && s.map !== 'map@2') || !Array.isArray(s.parts)
      || s.parts.length < 1 || s.parts.length > 4 || (s.parts.length > 1 ? s.mix !== 'mix@1' : s.mix !== undefined)) return d;
    // Earlier versions stay valid: the project already holds every control they produced.
    const source: InputSource = {kind:'input', map:s.map, parts:[]};
    if (s.parts.length > 1) source.mix = s.mix;
    for (const part of s.parts) {
      if (!['text','image','file','data','audio'].includes(part?.type) || part.adapter !== part.type+'@1') return d;
      if (source.mix && !['line','texture','colour','structure'].includes(part.role)) return d;
      source.parts.push({type:part.type,adapter:part.adapter,...(source.mix ? {role:part.role} : {})});
    }
    // Rebuild from a whitelist. Private labels and extension keys never enter the derived project.
    const {v,duration,loudness,dynamics,envelope,bands,spectro,centroid,flatness,flux,onsetRate,onsets,tempo,tempoConfidence,silence,pitch} = f;
    const features = quantizeFeatures({v,duration,loudness,dynamics,envelope,bands,spectro,centroid,flatness,flux,onsetRate,onsets,tempo,tempoConfidence,silence,pitch});
    p.mode = 'input';
    p.personal = {}; p.plate = d.plate; p.words = d.words; delete p.sealed;
    p.inputs = {features,source,direction:clamp(i.direction,-6.29,6.29,0),layout:oneOf(i.layout,['orbit','score'] as const,'orbit'),
      form:oneOf(i.form,['ring','stone','vessel','ribbon'] as const,'ribbon')};
    if (typeof i.inks === 'string' && /^#[a-f0-9]{6}(,#[a-f0-9]{6}){3}$/i.test(i.inks)) p.inputs.inks = i.inks;
  }
  return p;
}

export function sanitizePersonal(x: any): Personal {
  const out: Personal = {};
  if (!x || typeof x !== 'object') return out;
  if (typeof x.intensity === 'number' && Number.isFinite(x.intensity)) out.intensity = Math.round(Math.min(1, Math.max(0, x.intensity)) * 100) / 100;
  if (typeof x.date === 'string' && dateDigits(x.date).length) out.date = x.date;
  if (typeof x.words === 'string') { const w = x.words.slice(0, 24); if (wordNotes(w).some((n) => n !== null)) out.words = w; }
  return out;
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
function personalKindsOf(x?: Personal) { return personalKinds({ mode: 'compose', personal: x } as Project); }
function composed(mood: string, seed: string, personal?: Personal) {
  const k = mood + '|' + seed + '|' + JSON.stringify(personal ?? {});
  let f = composedCache.get(k);
  if (!f) {
    f = composeFeatures(mood, seed, personal);
    // A word or date can be kept out of links, so its features must be able to travel instead: quantize them
    // exactly as a link stores them. (Plain moods are recomputed from mood and seed and stay as in Phase 2A.)
    if (personalKindsOf(personal).length) f = quantizeFeatures(f);
    composedCache.set(k, f); if (composedCache.size > 64) composedCache.delete(composedCache.keys().next().value!); }
  return f;
}

export function projectSource(p: Project): Source {
  if (p.mode === 'input' && p.inputs) return p.inputs.source;
  if (p.mode === 'audio' && p.audio) {
    const s: Source = { kind: p.audio.kind, durationSec: Math.round(p.audio.durationSec * 10) / 10 };
    if (p.audio.segment) s.segment = [Math.round(p.audio.segment[0] * 10) / 10, Math.round(p.audio.segment[1] * 10) / 10];
    if (p.audio.kind === 'demo' && p.audio.demo) s.demo = p.audio.demo;
    return s;
  }
  const src: Source = { kind: 'composed', mood: p.mood, composeVersion: COMPOSE_VERSION };
  const x = p.personal ?? {};
  if (x.intensity !== undefined && Math.abs(x.intensity - 0.5) > 1e-3) src.intensity = x.intensity;
  // Only the kinds of input are recorded, never the word or date, so the ID and the file don't carry them.
  const kinds = personalKinds(p);
  if (kinds.length) src.inputs = kinds;
  return src;
}

/**
 * When a wallpaper carries a line of text, the composition makes room for it, so the words sit on calm ground
 * instead of on the strands. Depends only on whether a line is shown and where (never on the words themselves),
 * so a recipe link, which leaves the text out, still reproduces the same composition.
 */
export function roomForWords(format: string, region: [number, number, number, number], w?: Inscription): [number, number, number, number] {
  if (!w?.show || format === 'poster' || format === 'desktop') return region;
  const [a, b, c, d] = region;
  const high = w.place === 'high';
  if (format === 'phone') return high ? [a, 0.42, c, d] : [a, b, c, 0.76];
  if (format === 'story') return high ? [a, 0.25, c, d] : [a, b, c, 0.71];
  return high ? [a, 0.16, c, d] : [a, b, c, 0.84];
}

/** The canonical config for a project, optionally overriding the seed (for variation thumbnails). */
export function toConfig(p: Project, seedOverride?: string): ImprintConfig {
  const seed = seedOverride ?? p.seed;
  const fmt = getFormat(p.format);
  const region = p.plate.show && fmt.plateRegion && fmt.id === 'poster' ? fmt.plateRegion : roomForWords(fmt.id, fmt.region, p.words);
  const input = p.mode === 'input' ? p.inputs : undefined;
  // Leave room around the bounding sphere and score ticks on lab sheets.
  const inset = (n:number) => region.map((v,i)=>v + n*(region[(i+2)%4]-v)).join(',');
  const colour: ImprintConfig["params"] = input?.inks ? {inks:input.inks, paletteVersion:'inks@1'} : {};
  const features = input ? input.features : p.mode === 'audio' && p.audio ? p.audio.features
    : p.sealed && !personalKindsOf(p.personal).length ? p.sealed.features
    : composed(p.mood, seed, p.personal);
  const medium = p.medium ?? 'flow';
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  if (medium === 'echo') {
    return {
      algorithmVersion: 'echo@1', seed, features, palette: p.palette,
      params: {
        ...colour, ...(input ? {layout:input.layout} : {}),
        density: r3(0.7 + 0.6 * p.texture), echoes: r3(0.2 + 1.6 * p.movement), dot: r3((input?.layout === 'score' ? 0.85 : 0.6) + 0.5 * p.weight),
        margin: 0.06, trace: p.sheen > 0.66, region: input?.layout === 'score' ? inset(.07) : region.join(','),
      },
      source: projectSource(p), format: fmt.id,
    };
  }
  if (medium === 'matter') {
    return {
      algorithmVersion: 'matter@2', seed, features, palette: p.palette,
      params: { ...colour, form: input?.form ?? 'ribbon', sculpt: r3(0.4 + 1.2 * p.movement), detail: r3(0.6 + 0.8 * p.texture), twist: r3(0.4 + 0.6 * p.bend), region: input ? inset(.11) : region.join(',') },
      source: projectSource(p), format: fmt.id,
    };
  }
  return {
    algorithmVersion: STUDIO_ALGORITHM,
    seed,
    features,
    palette: p.palette,
    params: {
      ...colour, ...(input ? {direction:input.direction} : {}), style: p.style,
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
export function provenanceLabel(p: Project, demoTitle?: string, opts: { private?: boolean } = {}): string {
  if (p.mode === 'input' && p.inputs) {
    const parts = p.inputs.source.parts;
    const labels = parts.map(part => part.type === 'file' ? 'Digital fingerprint · made from the file’s bytes · no meaning read' : part.type);
    return (parts.length > 1 ? 'Combined · ' : 'From ') + labels.join(' + ') + (labels.includes('text') ? ' · statistics only, no meaning inferred' : '');
  }
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  if (p.mode === 'audio' && p.audio) {
    const a = p.audio;
    const seg = a.segment ? `${mmss(a.segment[0])}–${mmss(a.segment[1])}` : mmss(a.durationSec);
    if (a.kind === 'demo') return `From sound · synthetic demo${demoTitle ? `: ${demoTitle}` : ''} · ${seg}`;
    if (a.kind === 'mic') return `From sound · listened via microphone · ${seg}`;
    return `From sound · your file · ${seg}`;
  }
  const bits = [getMood(p.mood).name];
  const x = p.personal ?? {};
  const own = personalKindsOf(x);
  if (own.length && opts.private) bits.push(kindsPhrase(own));
  else if (own.length) {
    if (own.includes('date')) bits.push(`the date ${formatDate(x.date!)}`);
    if (own.includes('word')) bits.push(`the word “${x.words}”`);
  } else if (p.mode === 'compose' && p.sealed) bits.push(`${kindsPhrase(p.sealed.inputs)}, kept private by its maker`);
  return `Composed · ${bits.join(' · ')} · not made from audio`;
}

/** 2025-06-14 → 14.06.2025 */
export function formatDate(iso: string) {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
}

// ---------- recipe links ----------
// The recipe carries the choices and the quantized features of audio pieces (and, by default, of pieces shaped
// by a word or date): never audio, file names, plate text or inscriptions. It lives in the URL fragment, which browsers do not send to servers.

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

const to8 = (a: number[]) => a.map((x) => Math.round(x * 255));
const from8 = (a: number[]) => a.map((x: number) => x / 255);
function packFeatures(f: AudioFeatures) { return { ...f, envelope: to8(f.envelope), bands: to8(f.bands), spectro: to8(f.spectro.flat()), onsets: to8(f.onsets) }; }
function unpackFeatures(f: any) {
  const flat = from8(f.spectro);
  f.envelope = from8(f.envelope); f.bands = from8(f.bands); f.onsets = from8(f.onsets);
  f.spectro = Array.from({ length: 96 }, (_, i) => flat.slice(i * 16, i * 16 + 16));
}

/**
 * By default a word or date is not written into the link: the piece's derived features travel instead, which
 * reproduce the same composition and ID. Those features are still a function of the input, so the input is
 * hidden from view, not secret: someone with the code could work a short word or a date back out.
 * `includePersonal` writes the word and date themselves, so the visitor can see and edit them.
 */
export async function encodeRecipe(p: Project, opts: { includePersonal?: boolean } = {}): Promise<string> {
  if (p.mode === 'input' || p.inputs) throw new Error('Universal artwork is image-only. Recipe sharing is unavailable.');
  const { plate, words, sealed, ...rest } = p;
  const r: any = { ...rest, plate: { show: false, title: '', date: '', inscription: '' }, words: { ...(words ?? NO_INSCRIPTION), text: '' } };
  if (p.mode === 'audio' && p.audio) r.audio = { ...p.audio, features: packFeatures(p.audio.features) };
  if (p.mode === 'compose') {
    const own = personalKindsOf(p.personal);
    if (own.length && !opts.includePersonal) {
      r.personal = p.personal?.intensity !== undefined ? { intensity: p.personal.intensity } : {};
      r.sealed = { features: packFeatures(toConfig(p).features), inputs: own };
    } else if (!own.length && sealed) r.sealed = { features: packFeatures(sealed.features), inputs: sealed.inputs };
  }
  const bytes = new TextEncoder().encode(JSON.stringify(r));
  return 'r1.' + b64url(await pipe(bytes, new CompressionStream('deflate-raw')));
}

export async function decodeRecipe(s: string): Promise<Project> {
  if (!s.startsWith('r1.')) throw new Error('Unknown recipe version.');
  const bytes = await pipe(unb64url(s.slice(3)), new DecompressionStream('deflate-raw'));
  const r = JSON.parse(new TextDecoder().decode(bytes));
  if (r.mode === 'input' || r.inputs) throw new Error('Universal recipes are unavailable.');
  if (r.audio?.features) unpackFeatures(r.audio.features);
  if (r.sealed?.features) unpackFeatures(r.sealed.features);
  return sanitizeProject(r);
}
