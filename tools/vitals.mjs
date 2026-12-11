// Lab measurement of LCP and CLS (and long tasks) for given pages. Usage: node tools/vitals.mjs [/ /studio/]
// Headless Chromium in this container, local preview server, no throttling unless CPU=4 is set. Not field data.
import { chromium } from 'playwright';
const BASE = process.env.IMPRINT_URL || 'http://127.0.0.1:4321';
const pages = process.argv.slice(2).length ? process.argv.slice(2) : ['/', '/studio/'];
const browser = await chromium.launch();
const out = [];
for (const path of pages) for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500 });
  const page = await ctx.newPage();
  if (process.env.CPU) { const s = await ctx.newCDPSession(page); await s.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU) }); }
  await page.addInitScript(() => {
    window.__v = { lcp: 0, lcpEl: '', cls: 0, long: 0 };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__v.lcp = e.startTime; window.__v.lcpEl = e.element ? e.element.tagName + '.' + e.element.className : e.url; } }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__v.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__v.long += Math.max(0, e.duration - 50); }).observe({ type: 'longtask', buffered: true });
  });
  await page.goto(BASE + path, { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  // scroll through the page to collect shifts caused by lazy content
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight * 0.8) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } });
  await page.waitForTimeout(1500);
  const v = await page.evaluate(() => window.__v);
  out.push({ path, viewport: `${w}x${h}`, cpuThrottle: process.env.CPU || 1, lcpMs: Math.round(v.lcp), lcpElement: v.lcpEl, cls: +v.cls.toFixed(4), blockingMsOver50: Math.round(v.long) });
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
