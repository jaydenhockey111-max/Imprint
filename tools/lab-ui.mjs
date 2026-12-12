// Run against npm run preview. Screenshots are local evidence, not source material.
// IMPRINT_URL=http://127.0.0.1:4321 CHROME_CHANNEL=chrome node tools/lab-ui.mjs [output-directory]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const url = new URL('/creative-lab/universal/', process.env.IMPRINT_URL || 'http://127.0.0.1:4321');
const out = process.argv[2] ?? 'test-results/lab-ui';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
const report = { browser: browser.version(), results: [] };

async function check(width, height) {
  const mobile = width < 500;
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: mobile ? 'reduce' : 'no-preference',
  });
  const errors = [],
    external = [];
  if (process.env.DEBUG_SHIFTS)
    page.on('console', (msg) => {
      if (msg.text().startsWith('shift ')) console.log(msg.text());
    });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== url.origin) external.push(r.url());
  });
  await page.addInitScript(() => {
    const v = (window.labVitals = { lcp: 0, cls: 0, longestInteraction: 0, longTask: 0 });
    const observe = (type, callback) =>
      new PerformanceObserver((l) => l.getEntries().forEach(callback)).observe({
        type,
        buffered: true,
        ...(type === 'event' ? { durationThreshold: 16 } : {}),
      });
    observe('largest-contentful-paint', (e) => (v.lcp = e.startTime));
    let start = 0,
      previous = 0,
      sum = 0;
    observe('layout-shift', (e) => {
      if (e.hadRecentInput) return;
      console.debug(
        'shift ' + e.value,
        ...e.sources.map(
          (s) => (s.node?.id || s.node?.nodeName) + ' ' + s.previousRect.y + ' → ' + s.currentRect.y
        )
      );
      if (!start || e.startTime - previous >= 1000 || e.startTime - start >= 5000) {
        start = e.startTime;
        sum = 0;
      }
      previous = e.startTime;
      v.cls = Math.max(v.cls, (sum += e.value));
    });
    observe('event', (e) => {
      if (e.interactionId) v.longestInteraction = Math.max(v.longestInteraction, e.duration);
    });
    observe('longtask', (e) => (v.longTask = Math.max(v.longTask, e.duration)));
  });
  await page.goto(url.href, { waitUntil: 'networkidle' });
  const ready = async () => {
    await page
      .waitForFunction(
        () =>
          !document.querySelector('#settings').disabled && document.querySelectorAll('#work canvas').length === 3,
        null,
        { timeout: 90000, polling: 80 }
      )
      .catch(async (error) => {
        throw new Error(
          [
            error,
            ...errors,
            await page.locator('#status').innerText(),
            await page.locator('#work').innerText(),
          ].join('\n')
        );
      });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  };
  await ready();
  const initial = await page.evaluate(() => window.labVitals.cls);
  await page.screenshot({ path: join(out, width + '.png'), fullPage: true });
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'skip');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement.id === 'work');
  await page.locator('#pin').click();
  await ready();
  assert.equal(await page.locator('#comparison canvas').count(), 3);
  await page.selectOption('#sample', 'image0');
  await page.click('#add');
  await ready();
  assert.equal(await page.locator('#parts select').count(), 2);
  await page.locator('#parts select').last().selectOption('texture');
  await ready();
  await page.selectOption('#seed', '212');
  await ready();
  await page.selectOption('#palette', 'indigo');
  await ready();
  assert.match(await page.locator('#work').innerText(), /Indigo dye · Seed 212/);
  await page.locator('#parts button').last().click();
  await ready();
  await page.selectOption('#mode', 'text');
  await page.fill('#content', 'Private lab phrase 3A. What a day!');
  await page.click('button.primary');
  await ready();
  assert.equal(await page.inputValue('#content'), '');
  assert.equal(await page.locator('#work h2').textContent(), 'Local text');
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 90000 }),
    page.getByRole('button', { name: 'Save Flow PNG' }).first().click(),
  ]).catch(async (error) => {
    throw new Error([error, ...errors, await page.locator('#status').innerText()].join('\n'));
  });
  const bytes = await readFile(await download.path());
  assert.equal(bytes.readUInt32BE(16), 1600);
  assert.equal(bytes.readUInt32BE(20), 2000);
  assert.equal(bytes.includes('Private lab phrase'), false);
  await page.click('#clear');
  assert.equal(await page.locator('canvas').count(), 0);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  const result = {
    width,
    height,
    mobile,
    initial,
    ...(await page.evaluate(() => window.labVitals)),
    bytes: bytes.length,
  };
  report.results.push(result);
  console.log(result);
  await page.close();
}

try {
  for (const [w, h] of [
    [1440, 900],
    [820, 1180],
    [390, 844],
  ])
    if (!process.env.WIDTH || +process.env.WIDTH === w) await check(w, h);
  await writeFile(join(out, 'vitals.json'), JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
