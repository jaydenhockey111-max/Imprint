// map@2. Only the projected drive and controls survive the analysis worker.
import type { InputKind } from '../config.ts';
import type { AudioFeatures } from '../features/analyze.ts';
import type { text } from './text.ts';
import type { data } from './data.ts';
import type { imageStats } from './image-stats.ts';
import type { fingerprint } from './fingerprint.ts';
import { mix, PALETTES } from '../palettes.ts';
import { quantizeFeatures, type Project } from '../studio/project.ts';

type Descriptors = {
  text: ReturnType<typeof text>;
  data: ReturnType<typeof data>;
  image: ReturnType<typeof imageStats>;
  file: Awaited<ReturnType<typeof fingerprint>>;
  audio: { drive: AudioFeatures; warnings: string[] };
};
type Structure = Pick<
  Project,
  'gesture' | 'style' | 'palette' | 'texture' | 'movement' | 'air' | 'bend' | 'weight' | 'sheen'
> &
  Pick<NonNullable<Project['inputs']>, 'layout' | 'form' | 'inks' | 'direction'>;
export interface Signal {
  kind: InputKind;
  drive: AudioFeatures;
  structure: Structure;
  seed: string;
  explain: string[];
  warnings: string[];
}
const unit = (x: number) => Math.min(1, Math.max(0, x));
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const percent = (x: number) => Math.round(x * 100) + '%';
const line = (fn: (t: number, i: number) => number) => Array.from({ length: 96 }, (_, i) => fn((i + 0.5) / 96, i));
const profile = (center: number, band: number) => Math.exp(-((band - 15 * center) ** 2) / 5);

// A quiet underpinning keeps even a blank image or a flat series visible in Echo.
function field(values: number[], envelope: number[]) {
  return envelope.map((v, i) =>
    Array.from({ length: 16 }, (_, b) =>
      unit(0.58 * Math.sqrt(values[i * 16 + b]) + (0.56 + 0.26 * v) * profile(0.18 + 0.64 * v, b))
    )
  );
}
function projectLine(envelope: number[], values: number[], events: number[]) {
  const spectro = field(values, envelope);
  const bands = Array.from({ length: 16 }, (_, b) => mean(spectro.map((row) => row[b])));
  const onsets = events.length <= 96 ? events : line((t) => events[Math.floor(events.length * t)]);
  return {
    v: 1,
    duration: 12,
    envelope,
    spectro,
    bands,
    onsets,
    onsetRate: onsets.length / 12,
    silence: 0,
    tempo: 0,
    tempoConfidence: 0,
    pitch: 0.5,
    centroid: 0.5,
    flux: 0.3,
    flatness: 0.25,
    dynamics: 0.5,
    loudness: mean(envelope),
  };
}
function fromText(d: Descriptors['text']) {
  const notes = d.wordNotes,
    pulse = Math.min(96, Math.max(1, d.sentences));
  const emphasis = unit(d.questionShare + d.exclaimShare),
    regular = d.lineRegularity > 0.7 && d.lines > 2;
  const repeated = d.repetition > 0.35;
  const envelope = line((t, i) =>
    notes.length
      ? 0.32 + 0.66 * notes[Math.floor(t * notes.length)]
      : 0.2 +
        (0.25 + 0.55 * d.sentenceLengths[i]) *
          (pulse > 40 ? 0.85 : 0.45 + 0.55 * Math.sin(Math.PI * ((t * pulse) % 1)))
  );
  const events = notes.length ? notes.map((_, i) => (i + 0.12) / notes.length) : d.paragraphBreaks;
  const drive = {
    ...projectLine(envelope, d.letterField, events),
    flux: d.lexicalDiversity,
    flatness: 0.65 * (1 - d.repetition),
    tempo: Math.round(65 + 95 * d.repetition),
    tempoConfidence: d.lineRegularity,
    pitch: 0.3 + 0.6 * emphasis,
    centroid: 0.3 + 0.45 * emphasis + 0.2 * d.wordLengthMean,
    dynamics: unit(0.25 + 3 * d.punctuationDensity + d.wordLengthSpread),
    loudness: d.length,
  };
  const structure: Structure = {
    gesture: repeated ? 'wave' : emphasis > 0.25 ? 'arc' : 'sweep',
    style: repeated ? 'tress' : d.lexicalDiversity > 0.83 ? 'vapour' : 'silk',
    layout: regular ? 'score' : 'orbit',
    form: repeated ? 'ring' : regular ? 'vessel' : emphasis > 0.25 ? 'stone' : 'ribbon',
    palette: 'bone', // replaced by pick() in mapInput
    texture: unit(0.13 + d.length),
    air: 0.9 - 0.65 * d.length,
    movement: 0.16 + 0.64 * drive.dynamics,
    bend: 0.6 + 1.2 * d.lexicalDiversity,
    weight: 1,
    sheen: 0.36,
    direction: -0.3 - 1.6 * d.length + 0.5 * emphasis,
  };
  return {
    drive,
    structure,
    explain: [
      notes.length
        ? notes.length + ' letter notes shape the line'
        : d.sentences + ' sentences → 96 samples of sentence rhythm',
      percent(d.lineRegularity) + ' line regularity → ' + structure.layout,
      percent(d.lexicalDiversity) + ' vocabulary diversity → strand fraying',
      repeated
        ? percent(d.repetition) + ' repetition → ring'
        : regular
          ? 'Regular lines → vessel'
          : emphasis > 0.25
            ? 'Sentence emphasis → stone'
            : 'Free rhythm → ribbon',
    ],
  };
}
function fromImage(d: Descriptors['image']) {
  const density = unit(2 * d.edgeDensity),
    axis = d.axisStrength > 0.38,
    off = Math.abs(d.balance.x - 0.5) > 0.13;
  const dark = d.lightness < 0.52;
  const envelope = d.columnEnergy.map((x) => 0.22 + 0.78 * Math.sqrt(x));
  const events = envelope.flatMap((v, i) =>
    v > 0.65 && v > envelope[i - 1] && v >= envelope[i + 1] ? [i / 95] : []
  );
  const drive = {
    ...projectLine(envelope, d.field, events),
    loudness: d.lightness,
    dynamics: unit(3 * d.contrast),
    centroid: d.balance.y,
    flux: density,
    flatness: (1 - d.axisStrength) * density,
    pitch: d.dominantAxis,
  };
  const colours = d.palette.filter((c) => c.share > 0);
  const inks = [0.65, 0.48, 0.27, 0.32]
    .map((k, i) => mix(colours[i % colours.length].hex, dark ? '#fffaf2' : '#121417', k))
    .join(',');
  const structure: Structure = {
    gesture: off ? 'arc' : axis ? 'sweep' : 'wave',
    style: axis ? 'tress' : density > 0.6 && drive.dynamics > 0.6 ? 'vapour' : 'silk',
    layout: axis ? 'score' : 'orbit',
    form: axis ? 'ribbon' : off ? 'vessel' : density > 0.7 ? 'stone' : 'ring',
    palette: dark ? 'nocturne' : 'bone',
    inks,
    texture: 0.16 + 0.82 * density,
    movement: 0.1 + 0.85 * drive.dynamics,
    air: 0.8 - 0.5 * density,
    bend: 0.45 + 1.38 * (1 - d.axisStrength),
    weight: 1.1,
    sheen: 0.55,
    direction: axis ? Math.PI * d.dominantAxis : -0.5 - Math.PI * d.balance.x,
  };
  return {
    drive,
    structure,
    explain: [
      percent(d.edgeDensity) + ' edges → texture',
      percent(d.contrast) + ' lightness contrast → movement',
      'Edge energy across columns → width',
      'Dominant colours → inks on ' + structure.palette + ' paper',
    ],
  };
}
function fromData(d: Descriptors['data']) {
  const periodic = d.periodicity > 0.55,
    rising = d.trend > 0.1,
    falling = d.trend < -0.1;
  const change = d.constant ? 0 : unit(0.55 * d.variability + 0.45 * (1 - d.smoothness));
  const drive = {
    ...projectLine(d.series, d.field, d.outliers),
    dynamics: change,
    flux: change,
    flatness: change * (1 - d.correlation),
    pitch: 0.5 + 0.5 * d.skew,
    centroid: 0.5 + 0.48 * d.trend,
    tempo: d.lag ? Math.round(60 + 100 / Math.sqrt(d.lag)) : 0,
    tempoConfidence: d.periodicity,
  };
  const structure: Structure = {
    gesture: rising ? 'arc' : falling || d.constant ? 'sweep' : 'wave',
    style: d.constant || periodic ? 'tress' : change > 0.65 ? 'vapour' : 'silk',
    layout: periodic || d.constant ? 'score' : 'orbit',
    form: periodic ? 'ring' : rising ? 'vessel' : falling || d.constant ? 'ribbon' : 'stone',
    palette: 'bone', // replaced by pick() in mapInput
    texture: 0.14 + 0.76 * unit(change + 0.35 * d.correlation),
    movement: change,
    air: 0.94 - 0.65 * change,
    bend: d.constant ? 0.22 : 0.6 + 1.2 * (1 - d.trendStrength),
    weight: 0.9,
    sheen: d.constant ? 0.3 : 0.7,
    direction: -1.15 * d.trend,
  };
  return {
    drive,
    structure,
    explain: [
      d.rows + ' rows · ' + d.columns + ' numeric columns',
      d.constant ? 'Constant column → still line' : 'First numeric column → width',
      'Trend ' + d.trend.toFixed(2) + ' → ' + structure.gesture,
      d.constant ? 'Constant values → score' : percent(d.periodicity) + ' periodicity → ' + structure.layout,
      drive.onsets.length + ' sampled outlier positions → accents',
    ],
  };
}
function fromFile(d: Descriptors['file']) {
  const entropy = mean(d.entropy),
    regular = d.repeats > 0.25 || d.runs > 0.2;
  const drive = {
    ...projectLine(
      d.entropy.map((x) => 0.21 + 0.79 * x),
      d.byteField,
      d.events
    ),
    flatness: entropy,
    dynamics: Math.max(...d.entropy) - Math.min(...d.entropy),
    centroid: d.asciiShare,
    flux: entropy * (1 - d.repeats),
    tempo: Math.round(60 + 100 * d.repeats),
    tempoConfidence: d.repeats,
  };
  const structure: Structure = {
    gesture: regular ? 'wave' : entropy > 0.88 ? 'arc' : 'sweep',
    style: regular ? 'tress' : entropy > 0.8 ? 'vapour' : 'silk',
    layout: regular ? 'score' : 'orbit',
    form: regular ? 'ring' : entropy > 0.8 ? 'stone' : 'vessel',
    palette: 'bone', // replaced by pick() in mapInput
    texture: 0.18 + 0.8 * entropy,
    movement: 0.15 + 0.8 * drive.flux,
    air: 0.85 - 0.63 * entropy,
    bend: 0.45 + 1.45 * d.repeats,
    weight: 1.16,
    sheen: 0.62,
    direction: 0.2 + 2.4 * entropy - 1.5 * d.asciiShare,
  };
  return {
    drive,
    structure,
    explain: [
      'Digital fingerprint · made from the file’s bytes · no meaning read',
      d.size + ' bytes · ' + d.magic,
      percent(entropy) + ' mean entropy → grain',
      percent(d.repeats) + ' repeated blocks → pulse',
      percent(d.runs) + ' in long byte runs → ' + structure.layout,
      ...(entropy > 0.94 ? ['Compressed and encrypted data can both look this uniform.'] : []),
    ],
  };
}
function fromAudio({ drive }: Descriptors['audio']) {
  const pulse = drive.tempoConfidence > 0.45;
  const structure: Structure = {
    gesture: pulse ? 'wave' : 'sweep',
    style: drive.flatness > 0.4 ? 'vapour' : 'silk',
    layout: pulse ? 'score' : 'orbit',
    form: pulse ? 'ring' : 'ribbon',
    palette: 'bone', // replaced by pick() in mapInput
    texture: 0.25 + 0.65 * drive.flux,
    movement: 0.2 + 0.8 * drive.dynamics,
    air: 0.7 - 0.4 * drive.loudness,
    bend: 0.65 + drive.pitch,
    weight: 1,
    sheen: 0.6,
    direction: -0.4 - 1.35 * drive.centroid,
  };
  return {
    drive,
    structure,
    explain: [
      'Amplitude → width',
      drive.onsets.length + ' attacks → accents',
      percent(drive.tempoConfidence) + ' pulse confidence → ' + structure.layout,
    ],
  };
}

const mappings: { [K in InputKind]: (d: Descriptors[K]) => ReturnType<typeof fromAudio> } = {
  text: fromText,
  image: fromImage,
  data: fromData,
  file: fromFile,
  audio: fromAudio,
};
export async function mapInput<K extends InputKind>(kind: K, descriptors: Descriptors[K]): Promise<Signal> {
  const { warnings, ...statistics } = descriptors;
  const map: (d: Descriptors[K]) => ReturnType<typeof fromAudio> = mappings[kind];
  const { drive, structure, explain } = map(descriptors);
  // Bind the recipe to statistics only. Never return a file digest, header or name.
  // Changing only the swatches must leave the placement stream unchanged.
  const json = JSON.stringify([kind, statistics], (key, value) =>
    kind === 'image' && (key === 'palette' || key === 'saturation') ? undefined : value
  );
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(json));
  const seed = Array.from(new Uint8Array(hash, 0, 12), (x) => x.toString(16).padStart(2, '0')).join('');
  // map@2: every kind except image draws its paper and inks from all eight palettes, using a
  // byte of the statistics hash that the seed does not use. In map@1 the kind fixed a narrow set
  // (files were always dark), so the palette announced the input type. The choice carries no
  // meaning. Images keep their measured inks and a light or dark ground from measured lightness.
  if (kind !== 'image') {
    structure.palette = PALETTES[new Uint8Array(hash)[12] % PALETTES.length].id;
    explain.push('Palette · ' + structure.palette + ' · chosen from the statistics, no meaning read');
  }
  return { kind, seed, structure, drive: quantizeFeatures(drive), explain, warnings };
}
