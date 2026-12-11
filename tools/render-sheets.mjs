// Renders every Phase 1 review image through the real engines in headless Chromium:
// seed sheets, audio sheets, palette sheets, aspect sheets, high-resolution tests and determinism checks.
// Requires the dev server (npm run dev). Output: /tmp/imprint-render (raw) + manifest for tools/compose-sheets.py
import { withHarness } from './render.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';

const RAW = '/tmp/imprint-render';
mkdirSync(RAW, { recursive: true });
const RECS = ['voice', 'lullaby', 'heartbeat', 'piano', 'rain', 'groove'];
const PALS = ['bone', 'nocturne', 'celadon', 'oxblood', 'indigo', 'ember', 'dune'];
const FAMILY = {
  flow: { rec: 'voice', pal: 'bone', audioPal: 'indigo', seed: 'imprint' },
  echo: { rec: 'piano', pal: 'oxblood', audioPal: 'bone', seed: 'imprint' },
  matter: { rec: 'lullaby', pal: 'nocturne', audioPal: 'bone', seed: 'imprint' },
};
const only = process.argv[2];
const manifest = { generated: new Date().toISOString(), sheets: [], hires: [], determinism: [], timings: {} };

await withHarness(async ({ render, save }) => {
  for (const [family, d] of Object.entries(FAMILY)) {
    if (only && only !== family) continue;
    const W = 480, H = 600;
    const times = [];
    const one = async (name, job) => {
      const r = await render({ family, width: W, height: H, ...job });
      const file = `${RAW}/${family}-${name}.png`;
      save(file, r.url);
      times.push(r.ms);
      return { file, id: r.id, hash: r.pixelHash, ms: Math.round(r.ms), ...job };
    };
    // 1. 24 seeds, same recording and palette
    const seeds = [];
    for (let s = 1; s <= 24; s++) seeds.push({ ...(await one(`seed-${s}`, { recording: d.rec, seed: String(s), palette: d.pal })), label: `seed ${s}` });
    manifest.sheets.push({ family, kind: 'seeds', title: `${family.toUpperCase()}: 24 seeds of one recording (${d.rec}, ${d.pal})`, cols: 6, items: seeds });
    // 2. Six recordings, same seed and palette
    const audio = [];
    for (const rec of RECS) audio.push({ ...(await one(`audio-${rec}`, { recording: rec, seed: d.seed, palette: d.audioPal })), label: rec });
    manifest.sheets.push({ family, kind: 'audio', title: `${family.toUpperCase()}: six recordings, same seed and palette`, cols: 6, items: audio });
    // 3. Palettes
    const pals = [];
    for (const pal of PALS) pals.push({ ...(await one(`pal-${pal}`, { recording: d.rec, seed: '7', palette: pal })), label: pal });
    manifest.sheets.push({ family, kind: 'palettes', title: `${family.toUpperCase()}: seven palettes`, cols: 7, items: pals });
    // 4. Aspect ratios (long side 640)
    const aspects = [];
    for (const [label, a] of [['4:5', 0.8], ['1:1', 1], ['2:3', 2 / 3], ['3:2', 1.5], ['16:9', 16 / 9]]) {
      const w = a >= 1 ? 640 : Math.round(640 * a), h = a >= 1 ? Math.round(640 / a) : 640;
      const r = await render({ family, recording: d.rec, seed: '7', palette: d.pal, width: w, height: h });
      const file = `${RAW}/${family}-aspect-${label.replace(':', 'x')}.png`;
      save(file, r.url);
      aspects.push({ file, label, w, h });
    }
    manifest.sheets.push({ family, kind: 'aspects', title: `${family.toUpperCase()}: aspect ratios`, cols: 5, items: aspects });
    // 5. Customization: a few parameter changes
    const custom = [];
    const presets = {
      flow: [['default', {}], ['dense', { density: 1.6 }], ['calm', { flow: 0.45 }], ['bold', { weight: 1.9 }], ['airy', { air: 0.85 }], ['trace: silhouette', { trace: 'silhouette' }], ['trace: engraved', { trace: 'engraved' }]],
      echo: [['default', {}], ['score layout', { layout: 'score' }], ['dense', { density: 1.5 }], ['no echoes', { echoes: 0 }], ['large dots', { dot: 1.5 }], ['waveform ring', { trace: true }], ['score + waveform', { layout: 'score', trace: true }]],
      matter: [['ribbon', {}], ['ribbon, more sculpt', { sculpt: 1.5 }], ['ribbon, fine pleats', { detail: 2 }], ['ribbon, no twist', { twist: 0 }], ['ring', { form: 'ring' }], ['stone', { form: 'stone' }], ['vessel', { form: 'vessel' }]],
    }[family];
    for (const [label, params] of presets) custom.push({ ...(await one(`custom-${label.replace(/[^a-z]+/g, '-')}`, { recording: d.rec, seed: '7', palette: d.pal, params })), label });
    manifest.sheets.push({ family, kind: 'custom', title: `${family.toUpperCase()}: customization`, cols: 7, items: custom });
    manifest.timings[family] = { thumbMedianMs: times.sort((a, b) => a - b)[Math.floor(times.length / 2)], thumbSize: `${W}x${H}` };

    // 6. Determinism: identical inputs twice, plus a one-character seed change
    const a = await render({ family, recording: d.rec, seed: '42', palette: d.pal, width: 600, height: 750, noImage: true });
    const b = await render({ family, recording: d.rec, seed: '42', palette: d.pal, width: 600, height: 750, noImage: true });
    const c = await render({ family, recording: d.rec, seed: '43', palette: d.pal, width: 600, height: 750, noImage: true });
    manifest.determinism.push({ family, sameInputsSameHash: a.pixelHash === b.pixelHash && a.id === b.id, hashA: a.pixelHash, hashB: b.pixelHash, seedChangeHash: c.pixelHash, seedChangeDiffers: c.pixelHash !== a.pixelHash });

    // 7. High resolution
    const hw = family === 'matter' ? 3600 : 4800, hh = family === 'matter' ? 4500 : 6000;
    const hr = await render({ family, recording: d.rec, seed: '7', palette: d.pal, width: hw, height: hh, tiled: family === 'matter' });
    const hfile = `${RAW}/${family}-hires-${hw}x${hh}.png`;
    save(hfile, hr.url);
    manifest.hires.push({ family, file: hfile, w: hw, h: hh, ms: Math.round(hr.ms), print: family === 'matter' ? '12 x 15 in at 300 ppi' : '16 x 20 in at 300 ppi' });
    console.log(family, 'done', manifest.timings[family], manifest.hires.at(-1).ms + 'ms hires');
  }
});
writeFileSync(`${RAW}/manifest${only ? '-' + only : ''}.json`, JSON.stringify(manifest, null, 2));
console.log(JSON.stringify(manifest.determinism, null, 1));
