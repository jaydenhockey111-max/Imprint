// Screenshots of the prototypes at the required viewports (first screen + full page), with console errors and timings.
// Usage: node tools/shoot-pages.mjs [path ...]   (dev or preview server must be running; IMPRINT_URL overrides)
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const BASE = process.env.IMPRINT_URL || 'http://127.0.0.1:4321';
const OUT = process.env.SHOTS || 'public/lab/shots';
const VIEWS = [['desktop', 1440, 900], ['tablet', 1024, 768], ['mobile', 390, 844]];
const pages = process.argv.slice(2).length ? process.argv.slice(2) : ['/directions/gallery/', '/directions/living-memory/', '/directions/future-artifact/', '/transformation/', '/creative-lab/'];
const reduce = process.env.REDUCE === '1';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];
for (const path of pages) {
  for (const [name, w, h] of VIEWS) {
    if (process.env.ONLY && process.env.ONLY !== name) continue;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: reduce ? 'reduce' : 'no-preference', isMobile: name === 'mobile', hasTouch: name === 'mobile' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    const t0 = Date.now();
    await page.goto(BASE + path, { waitUntil: 'load' });
    await page.waitForTimeout(Number(process.env.WAIT || 3500));
    const slug = path.replace(/\/$/, '').split('/').pop() || 'home';
    const tag = `${slug}-${name}${reduce ? '-reduced' : ''}`;
    await page.screenshot({ path: `${OUT}/${tag}.png` });
    if (process.env.FULL !== '0') {
      // walk the page so lazy content renders, then capture full height
      const H = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < H; y += h * 0.8) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await page.waitForTimeout(250); }
      await page.waitForTimeout(1200);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${OUT}/${tag}-full.png`, fullPage: true });
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    report.push({ path, view: name, w, h, ms: Date.now() - t0, errors, horizontalOverflow: overflow });
    await ctx.close();
  }
}
await browser.close();
writeFileSync(`${OUT}/report${process.env.TAG || ''}.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.map((r) => [r.path, r.view, r.errors.length, r.horizontalOverflow, r.errors.slice(0, 2)])));
