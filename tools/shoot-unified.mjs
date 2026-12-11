// Captures the unified prototype: hero, the signature sequence at several scroll positions, and the paper sections.
// Usage: node tools/shoot-unified.mjs <outDir> [width height] [reduce]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out = '/tmp/shots', w = '1440', h = '900', reduce] = process.argv.slice(2);
const BASE = process.env.IMPRINT_URL || 'http://127.0.0.1:4321';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, reducedMotion: reduce ? 'reduce' : 'no-preference', hasTouch: +w < 800, isMobile: +w < 800 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(BASE + '/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1800);
const tag = `${w}x${h}${reduce ? '-rm' : ''}`;
await page.screenshot({ path: `${out}/${tag}-hero.png` });
// the sequence
const sg = await page.evaluate(() => { const r = document.querySelector('.sg').getBoundingClientRect(); return { top: r.top + scrollY, h: r.height }; });
if (!reduce) {
  await page.evaluate((y) => scrollTo(0, y), sg.top);
  await page.waitForFunction(() => document.querySelector('.sg')?.classList.contains('sg-live') || document.querySelector('.sg')?.classList.contains('sg-static'), null, { timeout: 30000 });
  for (const p of [0.06, 0.22, 0.4, 0.56, 0.68, 0.9, 0.99]) {
    await page.evaluate(([y, hh, p]) => scrollTo(0, y + (hh - innerHeight) * p), [sg.top, sg.h, p]);
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `${out}/${tag}-sg-${String(Math.round(p * 100)).padStart(2, '0')}.png` });
  }
} else {
  await page.evaluate((y) => scrollTo(0, y), sg.top);
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${out}/${tag}-stills.png`, fullPage: true });
}
for (const id of ['print', 'close']) {
  await page.evaluate((id) => document.getElementById(id === 'close' ? 'close-h' : id).scrollIntoView({ block: id === 'close' ? 'center' : 'start' }), id);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/${tag}-${id}.png` });
}
await page.evaluate(() => document.querySelector('.hands').scrollIntoView());
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/${tag}-hands.png` });
console.log(tag, 'errors:', errors.length ? errors : 'none');
await browser.close();
