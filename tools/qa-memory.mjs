// Incremental analysis memory for file-backed image and audio inputs.
//
//   FIXTURES=/path/to/fixtures node tools/qa-memory.mjs [out.json]
//
// Needs a running production preview (npm run preview). Fixtures are real files on
// disk, handed to the page with setInputFiles so each File is disk-backed, like an
// upload. Generate them with tools/memory-fixtures.sh (ffmpeg) or bring your own.
//
// Method: sum the resident memory (RSS) of every process the browser launched, which
// covers renderer, worker, GPU and network processes in all three engines. Settle,
// take the median of five samples as the baseline, then sample every 20 ms during
// analysis and 500 ms after. Rise = peak − baseline. Short-lived peaks between
// samples can be missed. Headless Linux desktop only: these are not phone results.
import { chromium, firefox, webkit } from 'playwright';
import { execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.env.FIXTURES;
if (!dir) throw new Error('Set FIXTURES to a directory of image and audio files.');
const url = (process.env.PREVIEW || 'http://127.0.0.1:4321') + '/creative-lab/universal/?qa=1';
const only = process.env.BROWSERS?.split(',');
const out = process.argv[2];
const files = readdirSync(dir)
  .filter((f) => /\.(jpe?g|png|webp|gif|mp3|wav|m4a|ogg|flac|webm)$/i.test(f))
  .sort();

function treeRss() {
  const rows = execFileSync('ps', ['-e', '-o', 'pid=,ppid=,rss='], { encoding: 'utf8' })
    .trim()
    .split('\n')
    .map((r) => r.trim().split(/\s+/).map(Number));
  const children = new Map();
  for (const [pid, ppid] of rows) children.set(ppid, [...(children.get(ppid) ?? []), pid]);
  const rss = new Map(rows.map(([pid, , kb]) => [pid, kb]));
  let total = 0;
  const stack = [...(children.get(process.pid) ?? [])];
  while (stack.length) {
    const pid = stack.pop();
    total += rss.get(pid) ?? 0;
    stack.push(...(children.get(pid) ?? []));
  }
  return total / 1024;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1];

const result = {
  constrained: !!process.env.CONSTRAINED,
  method:
    'Sum of RSS over all browser processes, sampled every 20 ms. Rise = peak minus settled baseline (median of 5). Headless Linux desktop, no throttling, one run per fixture. Not a phone measurement.',
  browsers: {},
};
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  if (only && !only.includes(name)) continue;
  let browser;
  try {
    browser = await engine.launch(name === 'chromium' ? { args: ['--js-flags=--expose-gc'] } : {});
  } catch (e) {
    result.browsers[name] = { unavailable: String(e).split('\n')[0] };
    console.error(name, 'unavailable');
    continue;
  }
  const page = await browser.newPage();
  // CONSTRAINED=1 reports 2 GB of device memory, which selects the phone-class limits.
  if (process.env.CONSTRAINED)
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 2 }));
  page.setDefaultTimeout(240_000);
  await page.goto(url);
  await page.waitForFunction(() => 'lab' in window);
  await page.evaluate(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.id = 'memory-fixture';
    document.body.append(input);
  });
  const rows = (result.browsers[name] = {
    version: browser.version(),
    idleMiB: Math.round(treeRss()),
    fixtures: {},
  });
  for (const file of files) {
    const kind = /\.(jpe?g|png|webp|gif)$/i.test(file) ? 'image' : 'audio';
    console.error(name, file);
    let row;
    try {
      await page.setInputFiles('#memory-fixture', join(dir, file));
      await page.evaluate(() => (globalThis.gc?.(), undefined));
      await wait(1500);
      const samples = [];
      for (let i = 0; i < 5; i++, await wait(100)) samples.push(treeRss());
      const base = median(samples);
      let peak = base;
      let sampling = true;
      const sampler = (async () => {
        while (sampling) {
          peak = Math.max(peak, treeRss());
          await wait(20);
        }
      })();
      const r = await page.evaluate(async (kind) => {
        const f = document.querySelector('#memory-fixture').files[0];
        const t = performance.now();
        try {
          const s = await lab.analyze(kind, f);
          return { ok: true, ms: performance.now() - t, warnings: s.warnings };
        } catch (e) {
          return { ok: false, ms: performance.now() - t, code: e?.code ?? String(e), message: e?.message };
        }
      }, kind);
      await wait(500);
      sampling = false;
      await sampler;
      row = { ...r, ms: Math.round(r.ms), baselineMiB: Math.round(base), peakMiB: Math.round(peak), riseMiB: Math.round(peak - base) };
    } catch (e) {
      row = { ok: false, crashed: String(e).split('\n')[0] };
    }
    rows.fixtures[file] = row;
    console.error(' ', JSON.stringify(row));
    await page.evaluate(() => {
      const input = document.querySelector('#memory-fixture');
      if (input) input.value = '';
    }).catch(() => {});
  }
  await browser.close();
}
const json = JSON.stringify(result, null, 2);
if (out) writeFileSync(out, json + '\n');
else console.log(json);
