// Renders the Phase 2B landing images with the Studio's own pipeline (preview or build server must be running).
// Every image is a real Imprint output; the manifest records the project that made it.
// Usage: node tools/render-2b.mjs   (IMPRINT_URL overrides the server)
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const BASE = process.env.IMPRINT_URL || 'http://127.0.0.1:4321';
const OUT = 'public/art3';
mkdirSync(OUT, { recursive: true });
const word = (w, x = {}) => ({ mode: 'compose', personal: { words: w }, ...x });
export const JOBS = [
  // exhibition defaults: one word, three mediums (shown before the live renderer takes over)
  ...['flow', 'echo', 'matter'].map((m) => ({ name: `ex-juniper-${m}`, W: 720, H: 900, project: word('juniper', { mood: 'serene', palette: 'celadon', medium: m, format: 'poster', varBase: '1407', seed: '1407-1', texture: .3, movement: .12, gesture: 'sweep', bend: .55, air: .85, sheen: .5, weight: .85 }) })),
  // where it lives
  { name: 'live-phone', W: 645, H: 1398, project: word('ines', { mood: 'euphoric', palette: 'ember', medium: 'flow', format: 'phone', seed: '2207-3', texture: .6, movement: .5, gesture: 'arc', bend: 1.25, air: .4, sheen: .9, weight: 1.05 }) },
  { name: 'live-desktop', W: 1600, H: 900, project: { mode: 'compose', mood: 'serene', personal: { date: '2019-09-21' }, palette: 'celadon', medium: 'flow', format: 'desktop', seed: '5150-2', texture: .3, movement: .2, gesture: 'sweep', bend: .55, air: .85, sheen: .5, weight: .9 } },
  { name: 'live-post', W: 1080, H: 1080, project: word('rosa', { mood: 'energetic', palette: 'indigo', medium: 'echo', format: 'square', seed: '8020-4', texture: .7, movement: .6, sheen: .8, weight: 1.1, branding: false }) },
  { name: 'live-story', W: 540, H: 960, project: word('rosa', { mood: 'energetic', palette: 'indigo', medium: 'flow', format: 'story', seed: '8020-4', texture: .7, movement: .6, gesture: 'wave', branding: false }) },
];
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage();
await page.goto(BASE + '/dev/studio-render/');
await page.waitForFunction(() => window.__ready);
const manifest = [];
for (const j of JOBS) {
  const r = await page.evaluate((job) => window.StudioRender.render(job), j);
  writeFileSync(`${OUT}/${j.name}.webp`, Buffer.from(r.url.split(',')[1], 'base64'));
  manifest.push({ file: `${j.name}.webp`, id: r.id, label: r.label, project: j.project });
  console.log(j.name, r.id, r.label);
}
writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 1));
await b.close();
