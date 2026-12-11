// Phase 1 QA on the built site (astro preview): LCP, CLS, INP proxy, transfer weight, keyboard order,
// reduced-motion screenshots and WebGL context loss. Usage: node tools/qa.mjs  (preview on IMPRINT_URL)
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
const BASE = process.env.IMPRINT_URL || 'http://127.0.0.1:4322';
const PAGES = ['/directions/gallery/', '/directions/living-memory/', '/directions/future-artifact/', '/transformation/', '/creative-lab/'];
const OUT = '/tmp/qa'; mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
const PROFILES = [
  { name: 'desktop', viewport: { width: 1440, height: 900 }, cpu: 1 },
  { name: 'mobile-4x-cpu', viewport: { width: 390, height: 844 }, cpu: 4, isMobile: true, hasTouch: true },
];
for (const path of PAGES) for (const prof of PROFILES) {
  const ctx = await browser.newContext({ viewport: prof.viewport, isMobile: prof.isMobile, hasTouch: prof.hasTouch });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: prof.cpu });
  await page.addInitScript(() => {
    window.__lcp = 0; window.__cls = 0; window.__inp = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__inp = Math.max(window.__inp, e.duration); }).observe({ type: 'event', buffered: true, durationThreshold: 16 });
  });
  let bytes = 0;
  page.on('response', async (r) => { try { const h = await r.headerValue('content-length'); bytes += h ? Number(h) : (await r.body()).length; } catch {} });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + path, { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  // keyboard: first 6 tab stops
    const tabs = [];
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    tabs.push(await page.evaluate(() => { const a = document.activeElement; if (!a) return null; const cs = getComputedStyle(a); return `${a.tagName.toLowerCase()}:${(a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 28)}${cs.outlineStyle !== 'none' ? ' [ring]' : ''}`; }));
  }
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  // scroll through to accumulate CLS
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < Math.min(H, 12000); y += 700) { await page.evaluate((yy) => scrollTo(0, yy), y); await page.waitForTimeout(120); }
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(300);
  // interaction: click the first button that is not a link (INP proxy)
  const btn = await page.$('main button:not([disabled])');
  if (btn) { await btn.scrollIntoViewIfNeeded(); await btn.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(800); }
  const m = await page.evaluate(() => ({ lcp: Math.round(window.__lcp), cls: +window.__cls.toFixed(3), inp: Math.round(window.__inp) }));
  results.push({ path, profile: prof.name, ...m, transferKB: Math.round(bytes / 1024), errors, tabs });
  await ctx.close();
}
// reduced motion shots
for (const path of PAGES) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(2500);
  const slug = path.replace(/\/$/, '').split('/').pop();
  await page.screenshot({ path: `${OUT}/${slug}-reduced.png` });
  if (path === '/transformation/') { await page.evaluate(() => scrollTo(0, 1200)); await page.waitForTimeout(800); await page.screenshot({ path: `${OUT}/${slug}-reduced-2.png` }); }
  results.push({ path, profile: 'reduced-motion', errors: errs });
  await ctx.close();
}
// WebGL context loss
for (const [path, sel] of [['/directions/future-artifact/', '.viewer canvas, canvas'], ['/transformation/', '.tf canvas']]) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(2500);
  if (path === '/transformation/') { await page.evaluate(() => scrollTo(0, document.querySelector('.tf').offsetTop + 800)); await page.waitForTimeout(1200); }
  const lost = await page.evaluate((s) => { for (const c of document.querySelectorAll(s)) { const gl = c.getContext('webgl2') || c.getContext('webgl'); const ext = gl && gl.getExtension('WEBGL_lose_context'); if (ext) { ext.loseContext(); window.__ext = ext; return true; } } return false; }, sel);
  await page.waitForTimeout(1200);
  const slug = path.replace(/\/$/, '').split('/').pop();
  await page.screenshot({ path: `${OUT}/${slug}-ctxlost.png` });
  await page.evaluate(() => window.__ext && window.__ext.restoreContext()); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${slug}-ctxrestored.png` });
  results.push({ path, profile: 'context-loss', lost, errors: errs });
  await ctx.close();
}
await browser.close();
writeFileSync(`${OUT}/qa.json`, JSON.stringify(results, null, 1));
for (const r of results) console.log(JSON.stringify(r));
