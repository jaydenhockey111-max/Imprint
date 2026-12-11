// Headless rendering client for the dev harness (/dev/render). Usage: import { withHarness } from './render.mjs'
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const BASE = process.env.IMPRINT_URL || 'http://127.0.0.1:4321';

export async function withHarness(fn) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 800 } });
  page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text()); });
  page.on('pageerror', (e) => console.error('[pageerror]', e.message));
  await page.goto(BASE + '/dev/render', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  try {
    return await fn({
      page,
      render: (job) => page.evaluate((j) => window.ImprintRender.render(j), job),
      save(path, dataUrl) {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, Buffer.from(dataUrl.split(',')[1], 'base64'));
      },
    });
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && process.argv[1].endsWith('render.mjs')) {
  // CLI: node tools/render.mjs family recording seed palette WxH out.png [paramsJSON]
  const [family, recording, seed, palette, size, out, params] = process.argv.slice(2);
  const [width, height] = size.split('x').map(Number);
  await withHarness(async ({ render, save }) => {
    const r = await render({ family, recording, seed, palette, width, height, params: params ? JSON.parse(params) : {} });
    save(out, r.url);
    console.log(out, Math.round(r.ms) + 'ms', JSON.stringify(r.stats));
  });
}
