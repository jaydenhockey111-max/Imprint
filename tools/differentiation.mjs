// Run against a production preview. Only public fixtures are read.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { generateFlow2 } from '../src/engine/families/flow2.ts';
import { generateEcho } from '../src/engine/families/echo.ts';
import { generateMatter } from '../src/engine/families/matter.ts';
import { toConfig } from '../src/engine/studio/project.ts';
import assert from 'node:assert/strict';

// OUT selects the output folder (Phase 3A wrote docs/phase-3a/). Blind materials come from tools/blind.mjs.
const out = process.env.OUT || 'docs/phase-3a/';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
const page = await browser.newPage();
const media = ['flow', 'echo', 'matter'];
const save = (name, obj) => writeFileSync(out + name, JSON.stringify(obj, null, 2) + '\n');
const median = (a) => a.sort((a, b) => a - b)[Math.floor(a.length / 2)];
const round = (x) => Number(x.toFixed(5));
const rms = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0) / a.length);
const variation = (a, b) => a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / 2;

function geometry(p, m) {
  const cfg = toConfig({ ...p, medium: m });
  if (m === 'flow') {
    const {
      spine: { pts, half },
      stats,
    } = generateFlow2(cfg, 0.8);
    const path = [],
      bends = [];
    for (let i = 0; i < pts.length - 40; i += 20) {
      path.push(pts[i], pts[i + 1] / 1.25, half[i / 2] * 4);
      bends.push((pts[i] - 2 * pts[i + 20] + pts[i + 40]) * 30, (pts[i + 1] - 2 * pts[i + 21] + pts[i + 41]) * 30);
    }
    return [path, bends, [stats.strands / 10000, stats.vortices / 12]];
  }
  if (m === 'echo') {
    const { dots, stats, arcs } = generateEcho(cfg, 0.8);
    let open = 0;
    for (let i = 3; i < dots.length; i += 4) open += dots[i];
    return [
      [Number(cfg.params.layout === 'score')],
      [stats.dots / 2500, stats.slots / 150, open / Math.max(1, stats.dots), arcs.length / 2000],
    ];
  }
  const { form, stats, positions } = generateMatter(cfg, 'preview');
  const shape = [];
  for (let j = 0; j < 12; j++) {
    let radius = 0,
      n = 0;
    for (let i = 0; i < positions.length; i += 3)
      if (Math.floor((i * 12) / positions.length) === j) {
        radius += Math.hypot(positions[i], positions[i + 2]);
        n++;
      }
    shape.push(radius / n);
  }
  return [
    ['ring', 'ribbon', 'stone', 'vessel'].map((f) => Number(f === form)),
    shape,
    [(form === 'ribbon' ? Math.min(cfg.features.onsets.length, 14) : stats.rings) / 14],
  ];
}
function distance(a, b) {
  const geom = a.g.reduce((s, row, i) => s + Math.min(1, rms(row, b.g[i])), 0) / a.g.length;
  return (variation(a.ink, b.ink) + variation(a.edges, b.edges) + rms(a.mass, b.mass) + geom) / 4;
}
async function render(p, m, label, slot, reference) {
  const x = await page.evaluate(
    async ({ p, m, label, slot, reference }) => {
      const start = performance.now(),
        { canvas, id } = await lab.render(p, m, 240, 300);
      const ms = performance.now() - start,
        ctx = canvas.getContext('2d');
      const { width: w, height: h } = canvas;
      if (label) {
        const sheet = window.sheet.getContext('2d'),
          x = (slot % 8) * 258 + 10,
          y = Math.floor(slot / 8) * 340 + 12;
        sheet.drawImage(canvas, x, y);
        sheet.font = '15px sans-serif';
        sheet.fillStyle = '#24241f';
        sheet.fillText(label, x, y + h + 21);
      }
      const px = ctx.getImageData(0, 0, w, h).data,
        ink = Array(256).fill(0),
        edges = Array(16).fill(0);
      const l = (i) => (px[i] + 2 * px[i + 1] + px[i + 2]) / 4;
      let sum = 0,
        sx = 0,
        sy = 0,
        sxx = 0,
        syy = 0,
        diff = 0;
      if (reference === 'save') window.base = px;
      for (let y = 1; y < h - 1; y++)
        for (let x = 1; x < w - 1; x++) {
          const i = (y * w + x) * 4,
            u = x / w,
            v = y / h;
          if (reference === 'compare')
            for (let k = 0; k < 3; k++) diff += Math.abs(px[i + k] - window.base[i + k]);
          const weight = Math.max(0, Math.abs(l(i) - 231) - (m === 'matter' ? 22 : 3));
          ink[Math.floor(v * 16) * 16 + Math.floor(u * 16)] += weight;
          sum += weight;
          sx += u * weight;
          sy += v * weight;
          sxx += u * u * weight;
          syy += v * v * weight;
          const dx = l(i + 4) - l(i - 4),
            dy = l(i + w * 4) - l(i - w * 4);
          edges[Math.floor(16 * (Math.atan2(dy, dx) / Math.PI + 1)) % 16] += Math.hypot(dx, dy);
        }
      const normalize = (a) => {
        const s = a.reduce((x, y) => x + y);
        return a.map((x) => x / (s || 1));
      };
      return {
        id,
        ms,
        diff: diff / (w * h * 765),
        ink: normalize(ink),
        edges: normalize(edges),
        mass: [
          sx / sum,
          sy / sum,
          Math.sqrt(sxx / sum - (sx / sum) ** 2),
          Math.sqrt(syy / sum - (sy / sum) ** 2),
          sum / (w * h * 255),
        ],
      };
    },
    { p, m, label, slot, reference }
  );
  assert(x.mass.every(Number.isFinite), label || m);
  return x;
}
async function sheet(rows = 6) {
  await page.evaluate((rows) => {
    const c = (window.sheet = document.createElement('canvas'));
    c.width = 2064;
    c.height = 340 * rows;
    const g = c.getContext('2d');
    g.fillStyle = '#faf8f2';
    g.fillRect(0, 0, c.width, c.height);
  }, rows);
}
async function writeSheet(name) {
  const url = await page.evaluate(() => window.sheet.toDataURL('image/jpeg', 0.94));
  writeFileSync(out + name + '.jpg', Buffer.from(url.split(',')[1], 'base64'));
}
function neutral(p) {
  return { ...p, palette: 'bone', inputs: { ...p.inputs, inks: undefined } };
}
async function score(p, m) {
  const n = neutral(p);
  return { ...(await render(n, m)), g: geometry(n, m) };
}
try {
  await page.goto('http://127.0.0.1:4321/creative-lab/universal/?qa=1');
  await page.waitForFunction(() => !!window.lab);
  const corpus = await page.evaluate(() => lab.corpus);
  const projects = {};
  for (const { id } of corpus) projects[id] = await page.evaluate((id) => lab.project([id]), id);
  const palettes = {};
  for (const { id, kind } of corpus) (palettes[kind] ??= {})[projects[id].palette] = ((palettes[kind] ??= {})[projects[id].palette] ?? 0) + 1;
  save('palettes.json', palettes);
  const rows = Math.ceil(corpus.length / 8);
  // Phase 3A.1 groups: real photographs (image10+) and compressed formats (file10+).
  const group = (id, kind) => (kind === 'image' && +id.slice(5) >= 10 ? 'photo' : kind === 'file' && +id.slice(4) >= 10 ? 'compressed' : kind);
  const report = {};
  for (const m of process.env.FUSION_ONLY ? [] : media) {
    await sheet(rows);
    const times = [],
      seeds = [],
      palettes = [],
      within = [],
      between = [],
      samples = [];
    const byKind = { text: [], image: [], data: [], file: [] };
    const byGroup = { photo: [], compressed: [], photoSeed: [], compressedSeed: [] };
    for (const [i, { id, kind }] of corpus.entries()) {
      if (i % 10 === 0) console.log(m, id);
      const p = projects[id];
      times.push((await render(p, m, id, i)).ms);
      if (!byKind[kind]) continue;
      const x = await score(p, m);
      const grp = group(id, kind);
      for (const y of samples) {
        const d = distance(x, y);
        if (!Number.isFinite(d)) console.log('Non-finite distance', m, id, y.id, JSON.stringify(x.g).slice(0, 200));
        if (kind === y.kind) {
          within.push(d);
          byKind[kind].push(d);
        } else between.push(d);
        if (grp === y.grp && byGroup[grp]) byGroup[grp].push(d);
      }
      samples.push({ ...x, kind, grp, id });
      const reseed = distance(x, await score({ ...p, seed: 'variation-' + i }, m));
      seeds.push(reseed);
      if (byGroup[grp]) byGroup[grp + 'Seed'].push(reseed);
      if (i % 10 === 0) palettes.push(distance(x, await score({ ...p, palette: 'ember' }, m)));
    }
    await writeSheet(m);
    report[m] = {
      medianMs: round(median(times)),
      seed: round(median(seeds)),
      within: round(median(within)),
      between: round(median(between)),
      maxPalette: round(Math.max(...palettes)),
      byKind: Object.fromEntries(Object.entries(byKind).map(([k, a]) => [k, round(median(a))])),
      ...(byGroup.photo.length ? { byGroup: Object.fromEntries(Object.entries(byGroup).map(([k, a]) => [k, round(median(a))])) } : {}),
    };
    console.log(report[m]);
    save('distances.json', report);
  }
  const fusion = [],
    exports = [];
  // Test the owned property independently of whole-image displacement.
  function property(p, role) {
    const f = p.inputs.features;
    if (role === 'line') return f.envelope;
    if (role === 'texture') return f.spectro.flat();
    if (role === 'colour') return [p.palette, p.inputs.inks];
    return [p.gesture, p.inputs.layout, p.inputs.form, p.inputs.direction];
  }
  function difference(a, b, role) {
    const x = property(a, role),
      y = property(b, role);
    return ['line', 'texture'].includes(role) ? rms(x, y) : x.filter((v, i) => v !== y[i]).length / x.length;
  }
  const ids = ['text0', 'file3', 'image0', 'data0'],
    roles = ['line', 'texture', 'colour', 'structure'];
  const combine = async (index) =>
    page.evaluate(({ ids, roles }) => lab.project(ids, roles), {
      ids: ids.filter((_, i) => i !== index),
      roles: roles.filter((_, i) => i !== index),
    });
  const full = await combine(-1);
  await sheet(3);
  for (const [j, m] of media.entries()) {
    const fixed = { ...full, seed: 'review' };
    const original = await render(fixed, m, m + ' · all', j * 8, 'save');
    const seed = await render(full, m, 'seed change', j * 8 + 1, 'compare');
    for (const [i, role] of roles.entries()) {
      const p = { ...(await combine(i)), seed: fixed.seed };
      const removed = await render(p, m, 'without ' + role, j * 8 + 2 + i, 'compare');
      assert.notEqual(original.id, removed.id);
      const owned = difference(fixed, p, role),
        ordinary = difference(fixed, full, role);
      fusion.push({
        m,
        role,
        difference: round(removed.diff),
        seedDifference: round(seed.diff),
        owned: round(owned),
        seedOwned: ordinary,
        pass: owned > ordinary + 0.05 && removed.diff > 0.005,
        // Phase 3A.1: the stricter criterion. Removing a source must change the frame more than
        // an ordinary reseed does, with the same 25% margin the differentiation gate uses.
        beyondSeed: removed.diff > 1.25 * seed.diff,
      });
    }
    const id = ['text0', 'data3', 'image0'][j];
    const { url, ms } = await page.evaluate(
      async ({ p, m }) => {
        const start = performance.now(),
          blob = await lab.png(p, m);
        const url = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(blob);
        });
        return { url, ms: performance.now() - start };
      },
      { p: projects[id], m }
    );
    const png = Buffer.from(url.split(',')[1], 'base64');
    assert.equal(png.readUInt32BE(0), 0x89504e47);
    assert.equal(png.readUInt32BE(16), 1600);
    assert.equal(png.readUInt32BE(20), 2000);
    for (const marker of ['jetty', 'apollo17.jpg', 'north,south', 'spectro', 'digest'])
      assert(!png.includes(marker));
    if (!process.env.OUT) writeFileSync(out + m + '-' + id + '.png', png);
    exports.push({ id, m, ms: round(ms), bytes: png.length });
  }
  save(process.env.FUSION_FILE || 'fusion.json', fusion);
  save('exports.json', exports);
  await writeSheet((process.env.FUSION_FILE || 'fusion.json').replace('.json', ''));
  if (!process.env.OUT) {
    await sheet(3);
    const blind = ['data2', 'text4', 'image3', 'data0', 'image4', 'text1'];
    for (const [j, m] of media.entries())
      for (const [i, id] of blind.entries()) await render(neutral(projects[id]), m, 'ABCDEF'[i], j * 8 + i);
    await writeSheet('blind');
    save('key.json', blind);
  }
  assert(
    fusion.every((f) => f.pass),
    'Fusion changes fell below property or pixel floor'
  );
  for (const result of Object.values(report)) {
    assert(
      result.within > 1.25 * result.seed && result.between > result.within && result.maxPalette < 0.01,
      'Differentiation gate failed'
    );
  }
  console.log(fusion, exports);
} finally {
  await browser.close();
}
