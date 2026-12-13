// Blind review materials from held-out inputs (Phase 3A.1).
//
//   BLIND_SEED=<any words> node tools/blind.mjs
//
// Needs a running production preview. Reads docs/phase-3a.1/blind-facilitator/inputs/ (or
// BLIND_INPUTS). None of these inputs appear in the corpus or any contact sheet. Writes:
//   BLIND_OUT (default docs/phase-3a.1/blind/)             participant sheets, no labels
//   BLIND_KEY (default docs/phase-3a.1/blind-facilitator/) key.json and the labelled sheet
// A facilitator can run it with a private BLIND_SEED into folders nobody else has seen.
// The seed shuffles every sheet and replaces each artwork's seed, so the compositions
// differ from any earlier render of the same inputs while the input-derived controls stay.
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const SEED = process.env.BLIND_SEED || 'phase-3a.1 review';
const inputs = resolve(process.env.BLIND_INPUTS || 'docs/phase-3a.1/blind-facilitator/inputs');
const out = process.env.BLIND_OUT || 'docs/phase-3a.1/blind/';
const keyDir = process.env.BLIND_KEY || 'docs/phase-3a.1/blind-facilitator/';
mkdirSync(out, { recursive: true });
mkdirSync(keyDir, { recursive: true });

// Facilitator descriptions. Participants see them only in the recognition task, shuffled.
const sources = {
  'letter.txt': ['text', 'A short handwritten-style letter in four paragraphs'],
  'shopping.txt': ['text', 'A shopping list of one-word lines with many repeats'],
  'messages.txt': ['text', 'Rapid two-word messages, a pause, then one long sentence'],
  'steps.csv': ['data', 'Daily step counts: weekday rhythm with a two-week break'],
  'cooling.csv': ['data', 'A cooling curve with one reheat'],
  'rocket.jpg': ['image', 'Photo: a rocket launch against the sky'],
  'coffee.jpg': ['image', 'Photo: a cup of coffee from above'],
  'camera.jpg': ['image', 'Photo: a person with a camera on a tripod, black and white'],
  'archive.zip': ['file', 'A compressed ZIP archive'],
  'bands.bmp': ['file', 'An uncompressed bitmap of horizontal bands, read as bytes'],
  'pulse.mp3': ['audio', 'A steady drum-like pulse, 20 seconds'],
};
const present = readdirSync(inputs).filter((f) => sources[f]);

// Seeded shuffle (SHA-256 counter stream).
let counter = 0;
const rand = () => createHash('sha256').update(SEED + '#' + counter++).digest().readUInt32BE(0) / 2 ** 32;
const shuffle = (a) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
const seedFor = (name, variant = '') => createHash('sha256').update(SEED + '|' + name + variant).digest('hex').slice(0, 24);
const media = ['flow', 'echo', 'matter'];

const browser = await chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
const page = await browser.newPage();
page.setDefaultTimeout(120_000);
try {
  await page.goto((process.env.PREVIEW || 'http://127.0.0.1:4321') + '/creative-lab/universal/?qa=1');
  await page.waitForFunction(() => 'lab' in window);
  await page.evaluate(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.id = 'blind';
    document.body.append(input);
  });
  const projects = {};
  for (const name of present) {
    await page.setInputFiles('#blind', join(inputs, name));
    projects[name] = await page.evaluate(async (kind) => {
      const signal = await lab.analyze(kind, document.querySelector('#blind').files[0]);
      return { ...lab.projectFor([signal]), format: 'poster', branding: false };
    }, sources[name][0]);
  }
  const neutral = (p) => ({ ...p, palette: 'bone', inputs: { ...p.inputs, inks: undefined } });

  async function sheet(cells, columns, file) {
    const rows = Math.ceil(cells.length / columns);
    const url = await page.evaluate(
      async ({ cells, columns, rows }) => {
        const c = document.createElement('canvas');
        c.width = columns * 258 + 20;
        c.height = rows * 340 + 20;
        const g = c.getContext('2d');
        g.fillStyle = '#faf8f2';
        g.fillRect(0, 0, c.width, c.height);
        for (const [i, { p, m, label }] of cells.entries()) {
          const { canvas } = await lab.render(p, m, 240, 300);
          const x = (i % columns) * 258 + 10,
            y = Math.floor(i / columns) * 340 + 12;
          g.drawImage(canvas, x, y);
          g.font = '15px sans-serif';
          g.fillStyle = '#24241f';
          g.fillText(label, x, y + 321);
        }
        return c.toDataURL('image/jpeg', 0.92);
      },
      { cells, columns, rows }
    );
    writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  }

  // 1. Desirability: twelve works in their own colours, numbered, sources hidden.
  const combos = shuffle(present.flatMap((name) => media.map((m) => [name, m]))).slice(0, 12);
  await sheet(
    combos.map(([name, m], i) => ({ p: { ...projects[name], seed: seedFor(name) }, m, label: String(i + 1) })),
    6,
    out + '1-desirability.jpg'
  );

  // 2. Differentiation: same source with two seeds, or two sources of the same kind. Neutral colour.
  const kinds = {};
  for (const name of present) (kinds[sources[name][0]] ??= []).push(name);
  const pairs = [];
  for (const names of Object.values(kinds)) {
    const [a, b] = shuffle(names);
    const m = media[Math.floor(rand() * 3)];
    pairs.push({ left: a, right: a, same: true, m, seeds: [seedFor(a), seedFor(a, ' variation')] });
    if (b) pairs.push({ left: a, right: b, same: false, m: media[Math.floor(rand() * 3)], seeds: [seedFor(a), seedFor(b)] });
  }
  const order = shuffle(pairs);
  const pairCells = order.flatMap((x, i) => {
    const flip = rand() < 0.5;
    const [l, r] = flip ? [x.right, x.left] : [x.left, x.right];
    const [sl, sr] = flip ? [x.seeds[1], x.seeds[0]] : x.seeds;
    return [
      { p: { ...neutral(projects[l]), seed: sl }, m: x.m, label: `P${i + 1} left` },
      { p: { ...neutral(projects[r]), seed: sr }, m: x.m, label: `P${i + 1} right` },
    ];
  });
  await sheet(pairCells, 6, out + '2-differentiation.jpg');

  // 3. Recognition: six sources of different kinds in all three media, letters A–F.
  const chosen = shuffle(Object.values(kinds).flatMap((names) => shuffle(names).slice(0, 2))).slice(0, 6);
  const cells = media.flatMap((m) =>
    chosen.map((name, i) => ({ p: { ...neutral(projects[name]), seed: seedFor(name) }, m, label: 'ABCDEF'[i] }))
  );
  await sheet(cells, 6, out + '3-recognition.jpg');
  const descriptions = shuffle(chosen.map((name) => sources[name][1]));

  // Facilitator only: the labelled versions for the fidelity step, and the key.
  await sheet(
    media.flatMap((m) => present.map((name) => ({ p: { ...projects[name], seed: seedFor(name) }, m, label: name }))),
    present.length,
    keyDir + 'labelled.jpg'
  );
  writeFileSync(
    keyDir + 'key.json',
    JSON.stringify(
      {
        seed: SEED,
        desirability: combos.map(([name, m], i) => ({ number: i + 1, source: name, medium: m })),
        differentiation: order.map((x, i) => ({ pair: 'P' + (i + 1), same: x.same, sources: [x.left, x.right], medium: x.m })),
        recognition: chosen.map((name, i) => ({ letter: 'ABCDEF'[i], source: name, description: sources[name][1] })),
      },
      null,
      2
    ) + '\n'
  );
  writeFileSync(out + 'descriptions.json', JSON.stringify(descriptions, null, 2) + '\n');
  console.log('Wrote', out, 'and', keyDir);
} finally {
  await browser.close();
}
