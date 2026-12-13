// Renders the four example pieces for the beta landing page with the real app (poster proportions, 800 × 1000 WebP).
// Usage: npm run build && npx astro preview --port 4399 & node tools/make-beta-gallery.mjs
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const BASE = process.env.IMPRINT_URL || 'http://127.0.0.1:4399';
mkdirSync('public/beta', { recursive: true });
const jobs = [['A poem', 'ferry'], ['A photograph', 'earth'], ['A piece of music', 'piano'], ['Some numbers', 'tides']];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
for (const [chip, slug] of jobs) {
  await page.goto(BASE + '/');
  await page.waitForSelector('.bt-chip');
  await page.getByRole('button', { name: chip, exact: true }).click();
  await page.waitForSelector('.bt-live[data-revealed="true"] .bt-controls', { timeout: 60000 });
  await page.getByRole('radio', { name: 'Poster' }).click();
  await page.waitForTimeout(2500);
  const data = await page.evaluate(async () => {
    const c = document.querySelector('.bt-art');
    const o = document.createElement('canvas'); o.width = 800; o.height = 1000;
    const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, 800, 1000);
    const b = await new Promise((r) => o.toBlob(r, 'image/webp', 0.9));
    return Array.from(new Uint8Array(await b.arrayBuffer()));
  });
  writeFileSync(`public/beta/${slug}.webp`, Buffer.from(data));
  console.log(slug, data.length);
}
await browser.close();
