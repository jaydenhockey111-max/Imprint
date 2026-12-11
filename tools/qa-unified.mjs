// Phase 1.5 QA for the unified prototype on the built site (astro preview on IMPRINT_URL).
// Measures LCP, CLS, transfer, long tasks and frame times while scrubbing the sequence, keyboard order,
// pointer and touch response in the hero, horizontal overflow and WebGL context loss.
import { chromium } from 'playwright';
const BASE = process.env.IMPRINT_URL || 'http://127.0.0.1:4322';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const out = [];
for (const prof of [{ name: 'desktop 1440x900', vp: { width: 1440, height: 900 }, cpu: 1 }, { name: 'phone 390x844, 4x CPU', vp: { width: 390, height: 844 }, cpu: 4, mobile: true }, { name: 'tablet 1024x768', vp: { width: 1024, height: 768 }, cpu: 1 }]) {
  const ctx = await browser.newContext({ viewport: prof.vp, isMobile: prof.mobile, hasTouch: prof.mobile });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: prof.cpu });
  await page.addInitScript(() => {
    window.__lcp = 0; window.__cls = 0; window.__lt = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true });
  });
  let bytes = 0;
  page.on('response', async (r) => { try { bytes += (await r.body()).length; } catch {} });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  const lcp = await page.evaluate(() => Math.round(window.__lcp));
  const ltLoad = await page.evaluate(() => window.__lt.slice());
  // hero pointer / touch moves the light
  const before = await page.evaluate(() => getComputedStyle(document.querySelector('.hero')).getPropertyValue('--lx'));
  if (prof.mobile) await page.touchscreen.tap(80, 200); else await page.mouse.move(200, 300);
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => getComputedStyle(document.querySelector('.hero')).getPropertyValue('--lx'));
  // scrub the sequence and time frames
  const sg = await page.evaluate(() => { const r = document.querySelector('.sg').getBoundingClientRect(); return { top: r.top + scrollY, h: r.height }; });
  await page.evaluate((y) => scrollTo(0, y), sg.top);
  await page.waitForFunction(() => document.querySelector('.sg').classList.contains('sg-live'), null, { timeout: 30000 });
  await page.evaluate(() => { window.__lt = []; });
  const frames = await page.evaluate(async ([top, h]) => {
    const times = []; let last = performance.now();
    for (let i = 0; i <= 120; i++) {
      scrollTo(0, top + (h - innerHeight) * (i / 120));
      await new Promise((r) => requestAnimationFrame(r));
      const now = performance.now(); times.push(now - last); last = now;
    }
    times.sort((a, b) => a - b);
    return { median: Math.round(times[60]), p95: Math.round(times[114]) };
  }, [sg.top, sg.h]);
  const ltScrub = await page.evaluate(() => window.__lt.slice());
  const clsBeforeLoss = await page.evaluate(() => window.__cls);
  // context loss (deliberately changes layout to the stills, so CLS is read before it)
  const lost = await page.evaluate(async () => {
    const gl = document.querySelector('.sg-gl').getContext('webgl2');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    await new Promise((r) => setTimeout(r, 800));
    return document.querySelector('.sg').classList.contains('sg-static') && !!document.querySelector('.sg-stills').dataset.done;
  });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  // keyboard order
  await page.evaluate(() => { scrollTo(0, 0); document.activeElement?.blur(); });
  await page.mouse.click(5, 5);
  await page.evaluate(() => document.activeElement?.blur());
  const tabs = [];
  for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); tabs.push(await page.evaluate(() => { const a = document.activeElement; return (a.textContent || a.getAttribute('aria-label') || a.tagName).trim().slice(0, 32); })); }
  out.push({ profile: prof.name, lcpMs: lcp, cls: +clsBeforeLoss.toFixed(3), transferKB: Math.round(bytes / 1024), longTasksAtLoad: ltLoad, lightFollowsPointer: before !== after, scrubFrameMs: frames, longTasksWhileScrubbing: ltScrub.length, contextLossFallsBackToStills: lost, horizontalOverflow: overflow, tabOrder: tabs, errors });
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
