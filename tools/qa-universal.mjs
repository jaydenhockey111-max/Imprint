// Run node tools/qa-universal.mjs against an Astro production preview.
// All test material is the local synthetic corpus. No original input is logged.
import { chromium, firefox, webkit } from 'playwright';
import { execFileSync } from 'node:child_process';
import { artworkId, serialize } from '../src/engine/config.ts';
import { analyzeSamples } from '../src/engine/features/analyze.ts';
import { text } from '../src/engine/inputs/text.ts';
import { data } from '../src/engine/inputs/data.ts';
import { imageStats } from '../src/engine/inputs/image-stats.ts';
import { fingerprint } from '../src/engine/inputs/fingerprint.ts';
import { mapInput } from '../src/engine/inputs/mapping.ts';
import { projectFor } from '../src/engine/inputs/mix.ts';
import { toConfig } from '../src/engine/studio/project.ts';
import { fixture } from '../src/data/universal-corpus.ts';
import { readWav } from './wav.ts';

const url = (process.env.PREVIEW || 'http://127.0.0.1:4321') + '/creative-lab/universal/?qa=1';
const report = {
  conditions:
    'Headless Playwright. Desktop viewports, no throttling. Worker wall time includes startup, decode and map. Fixtures prepared before timing. One run per large input. No physical phone.',
  memory:
    'Chromium renderer RSS sampled with ps at ~20 ms intervals during each timed analysis. Peak and increase over pre-analysis in MiB include the page, exclude separate browser/GPU processes and may miss short-lived allocations.',
  browsers: {},
};
const checks = { text: 0, data: 3, file: 4, image: 3, audio: 0 };
async function reference(kind, index) {
  const sample = () => fixture({ kind, index });
  let desc;
  if (kind === 'text') desc = text(await sample());
  if (kind === 'data') desc = data(await sample());
  if (kind === 'file') desc = await fingerprint(await sample());
  if (kind === 'image') {
    // Same hard-edged blind pattern drawn by fixture image3. Independent of font/codec variation.
    const pixels = new Uint8ClampedArray(4 * 256 * 256);
    for (let i = 0; i < 256 * 256; i++)
      pixels.set((i >> 8) % 16 < 7 ? [173, 48, 39, 255] : [255, 234, 206, 255], i * 4);
    desc = imageStats(pixels, 256, 256);
  }
  if (kind === 'audio') {
    const { samples, sampleRate } = readWav('public/audio/piano.wav');
    desc = { drive: analyzeSamples(samples, sampleRate), warnings: [] };
  }
  return toConfig({ ...projectFor([await mapInput(kind, desc)]), medium: 'echo' });
}
const references = {};
for (const [k, i] of Object.entries(checks)) references[k] = await reference(k, i);

async function measure(browser, page) {
  const cdp = await browser.newBrowserCDPSession();
  const out = {};
  for (const key of ['words1000', 'text1M', 'jpeg12MP', 'csv50k', 'wav', 'file100MiB', 'file1GiB', 'mix4']) {
    console.error('Timing', key);
    await page.evaluate(async (key) => {
      const get = (id) => lab.fixture(lab.corpus.find((x) => x.id === id));
      const chunk = new Blob([new Uint8Array(1024 * 1024)]);
      if (key === 'jpeg12MP') {
        const c = document.createElement('canvas');
        c.width = 4000;
        c.height = 3000;
        const bmp = await createImageBitmap(await get('image0'));
        c.getContext('2d').drawImage(bmp, 0, 0, 4000, 3000);
        bmp.close();
        window.bench = ['image', await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))];
        c.width = c.height = 1;
      } else if (key === 'mix4') {
        const signals = [];
        for (const kind of ['text', 'image', 'data', 'file'])
          signals.push(await lab.analyze(kind, await get(kind + '1')));
        window.bench = ['mix', signals];
      } else if (key === 'words1000')
        window.bench = ['text', 'One bird flies under each arch of the stone bridge. '.repeat(100)];
      else if (key === 'text1M')
        window.bench = ['text', 'Birds in the sky. A river of leaves.\n'.repeat(30000).slice(0, 1e6)];
      else if (key === 'csv50k')
        window.bench = ['data', Array.from({ length: 50000 }, (_, i) => i + ',' + (i % 97)).join('\n')];
      else if (key === 'wav') window.bench = ['audio', await get('audio0')];
      else window.bench = ['file', new Blob(Array(key === 'file1GiB' ? 1024 : 100).fill(chunk))];
    }, key);
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
    const ids = processInfo
      .filter((p) => p.type === 'renderer')
      .map((p) => p.id)
      .join(',');
    function rss() {
      if (!ids) return null;
      try {
        const rows = execFileSync('ps', ['-p', ids, '-o', 'rss='], {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
        });
        return Math.round(
          rows
            .trim()
            .split(/\s+/)
            .reduce((sum, v) => sum + Number(v), 0) / 1024
        );
      } catch {
        return null;
      }
    }
    const start = rss();
    let peak = start;
    const timer = setInterval(() => {
      if (start) peak = Math.max(peak, rss() || 0);
    }, 20);
    try {
      const stats = await page.evaluate(async () => {
        const [kind, input] = window.bench;
        const t = performance.now();
        if (kind === 'mix') {
          for (let i = 0; i < 100; i++) lab.projectFor(input);
          return { ms: (performance.now() - t) / 100, averageOf: 100 };
        }
        const s = await lab.analyze(kind, input);
        return { ms: performance.now() - t, warnings: s.warnings };
      });
      if (start) peak = Math.max(peak, rss() || 0);
      out[key] = { ...stats, ms: +stats.ms.toFixed(3), peakMiB: peak, increaseMiB: start ? peak - start : null };
    } finally {
      clearInterval(timer);
      await page.evaluate(() => {
        delete window.bench;
      });
    }
  }
  return out;
}

async function run(name, engine) {
  const r = (report.browsers[name] = { parity: {}, errors: [], requests: [] });
  console.error('Checking', name);
  const browser = await engine.launch();
  try {
    r.version = browser.version();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    page.on('pageerror', (e) => r.errors.push(e.message));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.lab?.analyze, null, { timeout: 10000 });
    await page.evaluate(async (checks) => {
      window.inputs = {};
      for (const [kind, i] of Object.entries(checks)) {
        window.inputs[kind] = await lab.fixture(lab.corpus.find((x) => x.id === kind + i));
      }
    }, checks);
    // Only start watching after all local fixtures, scripts and fonts are loaded.
    const requests = (req) => {
      if (/^https?:/.test(req.url())) r.requests.push(req.resourceType());
    };
    page.context().on('request', requests);
    const projects = {};
    for (const kind of Object.keys(checks)) {
      try {
        console.error('    Parity', kind);
        const result = await page.evaluate(async (kind) => {
          const all = [];
          for (let i = 0; i < 3; i++) {
            const signal = await lab.analyze(kind, window.inputs[kind]);
            all.push(lab.projectFor([signal]));
          }
          return { identical: all.every((x) => JSON.stringify(x) === JSON.stringify(all[0])), project: all[0] };
        }, kind);
        projects[kind] = result.project;
        r.parity[kind] = { threeRuns: result.identical };
      } catch (e) {
        r.errors.push(kind + ' ' + e.message);
      }
    }
    r.failures = await page.evaluate(async () => {
      const codes = {};
      const expectError = async (key, ...args) => {
        try {
          await lab.analyze(...args);
          codes[key] = 'accepted';
        } catch (e) {
          codes[key] = e.code;
        }
      };
      await expectError('empty', 'text', ' ');
      await expectError('csv', 'data', 'a,b\n1,"oops');
      await expectError(
        'svg',
        'auto',
        new File(['<svg onload="window.pwn=1"/>'], 'art.svg', { type: 'image/svg+xml' })
      );
      await expectError('jpeg', 'image', new Blob([new Uint8Array([255, 216, 255, 224, 0, 2])]));
      await expectError('audio', 'audio', new Blob(['RIFF1234WAVEbad']));
      const c = new AbortController();
      await expectError('cancel', 'file', new Blob([new Uint8Array(8 * 1024 * 1024)]), c.signal, (p) => {
        if (p > 0) c.abort();
      });
      codes.afterCancel = (await lab.analyze('text', 'Test')).kind;
      return codes;
    });
    page.context().off('request', requests);
    for (const [kind, p] of Object.entries(projects)) {
      const { id, config } = await page.evaluate(async (p) => {
        const { id, config } = await lab.render(p, 'echo', 64, 80);
        return { id, config };
      }, p);
      Object.assign(r.parity[kind], {
        id,
        nodeId: artworkId(references[kind]),
        sameConfig: serialize(config) === serialize(references[kind]),
      });
    }

    if (name === 'chromium') report.benchmarks = await measure(browser, page);
  } finally {
    await browser.close();
  }
}
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  try {
    await run(name, engine);
  } catch (e) {
    console.error(name, e);
    report.browsers[name].errors.push(e.message.split('\n')[0]);
  }
  const r = report.browsers[name];
  const expected = {
    empty: 'empty',
    csv: 'corrupt',
    svg: 'unsupported',
    jpeg: 'corrupt',
    audio: 'corrupt',
    cancel: 'cancelled',
    afterCancel: 'text',
  };
  r.pass =
    !r.errors.length &&
    !r.requests.length &&
    Object.keys(checks).every((k) => {
      const p = r.parity[k];
      return p?.threeRuns && p.sameConfig && p.id === p.nodeId;
    }) &&
    Object.entries(expected).every(([k, v]) => r.failures?.[k] === v);
  if (!r.pass) process.exitCode = 1;
}
console.log(JSON.stringify(report, null, 2));
