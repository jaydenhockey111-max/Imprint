// Reproducible, non-personal lab material. New examples append within a group to keep review IDs stable.
import { createRng } from '../engine/prng.ts';
import { MOODS } from '../engine/studio/moods.ts';

const writings = [
  [
    'Poem · Last ferry',
    'One lamp on the jetty.\nOne lamp on the sea.\n\nAll night the water\nwalks between the two.',
  ],
  [
    'Conversation · Platform',
    'Still there?\nWhere?\nTrack seven! The stairs are closed.\nAre you sure?\nYes!\nWait!\nI can see your yellow hat.',
  ],
  [
    'Essay · Desire paths',
    `The grass on the slope had been cut that morning. Through the wet stubble I could see a trail that narrowed as it climbed. It began halfway between two bends in the paved path. At the top it turned briefly to avoid a patch of exposed stones.

On a map the shortcut must look like an error in the survey. Walking it, you can feel the logic of the ground in the soles of your shoes. The people who first stepped off the pavement found a dry route. Those who followed made it easier to see. Later a pair of footprints appeared on the other side of the stones, where a child with short legs could take the climb in smaller steps.

We talk about a path as if it were a line. Up close it looks more like a record of negotiations, with little forks that come together again and faint beginnings that disappear in a few yards. Each spring the council puts up a length of string to let the new grass take hold. By June someone has lifted it onto the lower branches of the hawthorn.`,
  ],
  ['Word · Lichen', 'Lichen'],
  ['Refrain · In and out', 'In and out. Out and in.\n'.repeat(24)],
  ['Punctuation', '…!? ,,, — ! ! ? … ;:;:; ———'],
  ['Journal · Rain', '06:12\nThe bucket is full again. Every drop lands in a different place.\n\n21:11\nDry.'],
  ['Many scripts', 'النهر  नदी  川\nРека. Río. 강.\n🌕 🌘 🌑'],
  ['One character', '山'],
  ['Repeated letter', 'a'.repeat(4096)],
];
const drawings = [
  'Photo · Earth',
  'Drawing · Contours',
  'Evening sky',
  'Window blinds',
  'Red moon',
  'Crosshatch',
  'Scattered light',
  'One colour',
  'Static',
  'Transparent arc',
  // Phase 3A.1: photographs (CC0 or public domain, see docs/architecture.md).
  'Photo · Astronaut portrait',
  'Photo · Cat indoors',
  'Photo · Coins',
  'Photo · Deep field',
  'Photo · Retina',
  'Photo · Brick wall',
  'Photo · Grass',
  'Photo · Gravel',
];
const photos = ['astronaut', 'chelsea', 'coins', 'hubble', 'retina', 'brick', 'grass', 'gravel'];
const tables = [
  'Rising series',
  'Falling series',
  'Pulse train',
  'CSV · Two tides',
  'Constant',
  'CSV · Faulty sensor',
  'Long tail',
  'Alternating',
  'Random walk',
  'One reading',
];
const binaries = [
  'Blank blocks',
  'Counting bytes',
  'Repeated block',
  'Random bytes',
  'Zero tail',
  'Two levels',
  'ASCII pattern',
  'One byte',
  'Sparse markers',
  'Rising entropy',
  // Phase 3A.1: common compressed formats, which all have high byte entropy.
  'ZIP archive',
  'Gzip CSV',
  'PDF',
  'DOCX',
  'PNG',
  'JPEG',
  'MP3',
  'Brotli text',
];
const packed = ['notes.zip', 'readings.csv.gz', 'notes.pdf', 'notes.docx', 'gradient.png', 'brick.jpg', 'tone.mp3', 'notes.txt.br'];
const groups = {
  text: writings.map((x) => x[0]),
  image: drawings,
  data: tables,
  file: binaries,
  audio: ['Synthetic piano'],
  mood: MOODS.map((m) => m.name),
};
export type Kind = keyof typeof groups;
export const corpus = (Object.keys(groups) as Kind[]).flatMap((kind) =>
  groups[kind].map((title, index) => ({ id: kind + index, title, kind, index }))
);
export type Sample = (typeof corpus)[number];

function table(n: number) {
  const random = createRng('walk');
  let level = 20;
  const rows = Array.from({ length: n === 9 ? 1 : 192 }, (_, i) => {
    const wave = (period: number) => Math.sin((2 * Math.PI * i) / period);
    switch (n) {
      case 0:
        return i;
      case 1:
        return 191 - i;
      case 2:
        return i % 24 < 4 ? 80 : 1;
      case 3:
        return [20 + 10 * wave(32), 20 - 7 * wave(32) + wave(12)].map((x) => x.toFixed(2)).join(',');
      case 4:
        return 5;
      case 5:
        return [i % 13 === 0 ? '' : i === 101 ? 999 : random.int(20, 25), i % 8].join(',');
      case 6:
        return Math.exp(i / 22).toFixed(3);
      case 7:
        return i % 2;
      case 8:
        level += random.int(-3, 3);
        return level;
      default:
        return 7;
    }
  });
  return (n === 3 || n === 5 ? 'north,south\n' : '') + rows.join('\n');
}

function binary(n: number) {
  const random = createRng('binary');
  const block = Uint8Array.from({ length: 64 }, () => random.int(0, 255));
  const bytes = Uint8Array.from({ length: n === 7 ? 1 : 96 * 1024 }, (_, i) => {
    switch (n) {
      case 0:
        return 0;
      case 1:
        return i % 256;
      case 2:
        return block[i % 64];
      case 3:
        return random.int(0, 255);
      case 4:
        return i < 65536 ? random.int(0, 255) : 0;
      case 5:
        return (i >> 12) % 2 ? 32 : 192;
      case 6:
        return 'TIDE / EBB '.charCodeAt(i % 11);
      case 7:
        return 183;
      case 8:
        return i % 997 ? 0 : 255;
      default:
        return random.int(0, i >> 9);
    }
  });
  return new Blob([bytes], { type: 'application/octet-stream' });
}

async function drawing(n: number) {
  const random = createRng('drawing');
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffeace';
  if (n !== 9) g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#1c554d';
  g.fillStyle = '#ad3027';
  switch (n) {
    case 1:
      for (let i = 0; i < 30; i++) {
        g.beginPath();
        g.moveTo(-1, 40 + i * 5);
        g.bezierCurveTo(75, 280 - i, 140, i * 5 - 150, 257, 90 + i * 4);
        g.stroke();
      }
      break;
    case 2: {
      const sky = g.createLinearGradient(0, 0, 0, 256);
      sky.addColorStop(0, '#12254e');
      sky.addColorStop(0.8, '#ff9778');
      sky.addColorStop(1, '#d65229');
      g.fillStyle = sky;
      g.fillRect(0, 0, 256, 256);
      break;
    }
    case 3:
      for (let i = 0; i < 256; i += 16) g.fillRect(0, i, 256, 7);
      break;
    case 4:
      g.beginPath();
      g.arc(193, 60, 43, 0, Math.PI * 2);
      g.fill();
      break;
    case 5:
      for (let i = -256; i < 256; i += 12) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i + 256, 256);
        g.moveTo(i, 256);
        g.lineTo(i + 256, 0);
        g.stroke();
      }
      break;
    case 6:
      g.fillStyle = '#171518';
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#fbc171';
      for (let i = 0; i < 110; i++) {
        g.beginPath();
        g.arc(random() * 256, random() * 256, random() ** 4 * 16 + 1, 0, 2 * Math.PI);
        g.fill();
      }
      break;
    case 7:
      g.fillStyle = '#5861a5';
      g.fillRect(0, 0, 256, 256);
      break;
    case 8: {
      const pixels = g.createImageData(256, 256);
      for (let i = 0; i < pixels.data.length; i++) pixels.data[i] = i % 4 === 3 ? 255 : random.int(0, 255);
      g.putImageData(pixels, 0, 0);
      break;
    }
    case 9:
      g.lineWidth = 28;
      g.beginPath();
      g.arc(128, 120, 88, 0, Math.PI * 1.2);
      g.stroke();
  }
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('Drawing unavailable.'))))
  );
}

export async function fixture({ kind, index }: Sample, signal?: AbortSignal): Promise<string | Blob> {
  if (kind === 'text') return writings[index][1];
  if (kind === 'data') return table(index);
  if (kind === 'file' && index < 10) return binary(index);
  if (kind === 'image' && index && index < 10) return drawing(index);
  if (kind === 'mood') throw new Error('Composed moods are controls only.');
  const path =
    kind === 'image'
      ? index
        ? '/lab/photos/' + photos[index - 10] + '.jpg'
        : '/lab/apollo17.jpg'
      : kind === 'file'
        ? '/lab/files/' + packed[index - 10]
        : '/audio/piano.wav';
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error('Sample unavailable. Try another.');
  return response.blob();
}
