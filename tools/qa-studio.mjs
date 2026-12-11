// Phase 2A studio QA: real Chromium, real worker renders, real exports. Usage: node tools/qa-studio.mjs [outDir]
// Needs `npm run build && npm run preview` (or IMPRINT_URL). Microphone uses Chromium's fake capture device.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const BASE = process.env.IMPRINT_URL || 'http://127.0.0.1:4321';
const OUT = process.argv[2] || 'docs/phase-2a/shots';
mkdirSync(OUT, { recursive: true });
const only = process.env.ONLY || '';
const log = (...a) => console.log(...a);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };

const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
async function open(viewport, opts = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: opts.dsf ?? 1, acceptDownloads: true, reducedMotion: opts.reduce ? 'reduce' : 'no-preference', permissions: opts.mic ? ['microphone'] : [] , hasTouch: !!opts.touch, isMobile: !!opts.touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  return { ctx, page, errors, requests };
}
// waits until the full-quality render of the current settings is on screen
const idle = async (page) => { await page.waitForTimeout(80); await page.waitForFunction(() => { const s = document.querySelector('.st-sheet'); return s && s.dataset.want === s.dataset.shown && s.dataset.busy === 'false'; }, null, { timeout: 60000 }); };
const artHash = (page) => page.evaluate(async () => { const d = new TextEncoder().encode(document.querySelector('.st-art').toDataURL()); const h = await crypto.subtle.digest('SHA-256', d); return [...new Uint8Array(h)].slice(0, 8).join('.'); });
const pngDims = (buf) => ({ W: buf.readUInt32BE(16), H: buf.readUInt32BE(20), sig: buf.subarray(1, 4).toString() });

// 1. Landing → Studio, desktop
if (!only || only.includes('desktop')) {
  const { ctx, page, errors, requests } = await open({ width: 1440, height: 900 });
  await page.goto(BASE + '/');
  await page.screenshot({ path: `${OUT}/landing-1440.png` });
  const cta = page.getByRole('link', { name: /create/i }).first();
  check('landing has a Create action', await cta.count() > 0);
  await cta.click();
  await page.waitForURL('**/studio/');
  const t0 = Date.now();
  await idle(page);
  check('first artwork drawn on arrival (no audio, no account)', true, `${Date.now() - t0} ms after navigation`);
  await page.waitForTimeout(1500); // thumbnails
  await page.screenshot({ path: `${OUT}/studio-1440-first.png` });

  // moods
  const hashes = new Set();
  for (const m of ['Serene', 'Euphoric', 'Melancholic', 'Energetic', 'Ethereal', 'Intense']) {
    await page.getByLabel(m, { exact: true }).check();
    await idle(page);
    hashes.add(await artHash(page));
    if (m === 'Intense' || m === 'Euphoric') { await page.waitForTimeout(1600); await page.screenshot({ path: `${OUT}/studio-1440-${m.toLowerCase()}.png` }); }
  }
  check('six moods give six different artworks', hashes.size === 6, `${hashes.size} distinct`);

  // variations, palette, controls, undo/redo
  await page.getByRole('radio', { name: 'Variation 3' }).click(); await idle(page); await page.waitForTimeout(600);
  const seed3 = await page.evaluate(() => JSON.parse(localStorage.getItem('imprint.studio.project.v1') || '{}').seed);
  await page.waitForTimeout(500);
  check('variation sets the seed', /-3$/.test(String(seed3)), String(seed3));
  await page.getByRole('radio', { name: 'Dune', exact: true }).check(); await idle(page);
  const tex = page.getByLabel(/^Texture/);
  await tex.focus(); for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
  await idle(page);
  await page.getByLabel('Wave', { exact: true }).check(); await idle(page);
  const before = await artHash(page);
  await page.getByRole('button', { name: 'Undo' }).click(); await idle(page);
  const g1 = await page.getByLabel('Wave', { exact: true }).isChecked();
  await page.getByRole('button', { name: 'Redo' }).click(); await idle(page);
  const after = await artHash(page);
  check('undo and redo', !g1 && (await page.getByLabel('Wave', { exact: true }).isChecked()) && before === after);

  // persistence
  await page.waitForTimeout(600);
  await page.reload(); await idle(page);
  check('project persists on this device', (await page.getByRole('radio', { name: 'Dune', exact: true }).isChecked()) && (await page.getByLabel('Wave', { exact: true }).isChecked()));

  // plate
  await page.getByText('Title and inscription').click();
  await page.getByLabel('Title', { exact: true }).fill('Our first dance');
  await page.getByLabel('Date').fill('14 June 2025');
  await page.getByLabel('Poster').check(); await idle(page);
  await page.waitForTimeout(1600);
  await page.screenshot({ path: `${OUT}/studio-1440-poster-plate.png` });

  // exports: every format
  const timings = {};
  for (const f of ['Phone', 'Desktop', 'Square', 'Story', 'Poster']) {
    await page.getByLabel(f, { exact: true }).check(); await idle(page);
    const t1 = Date.now();
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.getByRole('button', { name: /^Download/ }).click()]);
    const path = `${OUT}/../exports/${dl.suggestedFilename()}`;
    mkdirSync(`${OUT}/../exports`, { recursive: true });
    await dl.saveAs(path);
    const buf = readFileSync(path);
    const d = pngDims(buf);
    timings[f] = `${((Date.now() - t1) / 1000).toFixed(1)} s, ${(buf.length / 1048576).toFixed(1)} MB`;
    const want = { Phone: [1290, 2796], Desktop: [3840, 2160], Square: [2160, 2160], Story: [1080, 1920], Poster: [4800, 6000] }[f];
    check(`${f} export is a PNG of ${want.join(' × ')}`, d.sig === 'PNG' && d.W === want[0] && d.H === want[1], `${d.W} × ${d.H}, ${timings[f]}`);
  }
  await page.getByLabel('Phone', { exact: true }).check(); await idle(page);
  await page.getByLabel(/Show the clock/).check();
  await page.waitForTimeout(1600);
  await page.screenshot({ path: `${OUT}/studio-1440-phone-safe.png` });

  // recipe link
  await page.getByRole('button', { name: 'Copy link' }).click();
  const link = await page.getByLabel('Shareable link').inputValue();
  check('recipe link excludes personal text', !/first dance|June/i.test(decodeURIComponent(link)) && link.length < 6000, `${link.length} chars`);
  const id1 = await page.evaluate(() => document.querySelector('.st-sheet').dataset.shown);
  const b = await open({ width: 1440, height: 900 });
  await b.page.goto(link); await idle(b.page);
  const id2 = await b.page.evaluate(() => document.querySelector('.st-sheet').dataset.shown);
  check('recipe link reproduces the same artwork ID on another browser context', id1 === id2, `${id1} / ${id2}`);
  await b.ctx.close();

  // audio upload
  await page.getByRole('tab', { name: 'Sound' }).click();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose an audio file' }).click()]);
  await fc.setFiles('public/audio/groove.wav');
  await page.waitForFunction(() => /^From sound/.test(document.querySelector('.st-prov')?.textContent || ''), null, { timeout: 30000 });
  await idle(page); await page.waitForTimeout(1600);
  check('uploaded file is analysed and labelled as from sound', true, await page.locator('.st-prov').innerText());
  await page.screenshot({ path: `${OUT}/studio-1440-sound.png` });
  const grooveArt = await artHash(page);
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose an audio file' }).click()]);
  await fc2.setFiles('public/audio/lullaby.wav');
  await page.waitForFunction(() => /0:28/.test(document.querySelector('.st-prov')?.textContent || ''), null, { timeout: 30000 });
  await idle(page);
  const lullArt = await artHash(page);
  check('different recordings give different artworks', grooveArt !== lullArt);

  // bad file
  writeFileSync('/tmp/not-audio.mp3', 'this is not audio');
  const [fc3] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose an audio file' }).click()]);
  await fc3.setFiles('/tmp/not-audio.mp3');
  await page.waitForSelector('.st-error', { timeout: 15000 });
  check('unreadable file shows a clear error', true, await page.locator('.st-error').first().innerText());

  // silence
  const sr = 22050, n = sr * 4; const wav = Buffer.alloc(44 + n * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(sr, 24); wav.writeUInt32LE(sr * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
  writeFileSync('/tmp/silence.wav', wav);
  const [fc4] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose an audio file' }).click()]);
  await fc4.setFiles('/tmp/silence.wav');
  await page.waitForFunction(() => /silent/.test(document.querySelector('.st-error')?.textContent || ''), null, { timeout: 15000 }).then(() => check('silence is explained, not drawn', true), () => check('silence is explained, not drawn', false));

  // demo
  await page.getByRole('button', { name: 'Drum groove' }).click();
  await page.waitForFunction(() => /synthetic demo/.test(document.querySelector('.st-prov')?.textContent || ''), null, { timeout: 30000 }).then(() => check('demo is labelled synthetic', true), () => check('demo is labelled synthetic', false));

  // privacy: no request leaves the origin
  const external = requests.filter((u) => !u.startsWith(BASE) && !u.startsWith('blob:') && !u.startsWith('data:'));
  check('no network request leaves this origin', external.length === 0, external.slice(0, 3).join(' '));
  check('no page errors (desktop)', errors.length === 0, errors.slice(0, 3).join(' | '));
  log('export timings', JSON.stringify(timings));
  await ctx.close();
}

// 2. Mobile (simulated in Chromium, not a real device)
if (!only || only.includes('mobile')) {
  const { ctx, page, errors } = await open({ width: 390, height: 844 }, { dsf: 2, touch: true });
  await page.goto(BASE + '/studio/'); await idle(page); await page.waitForTimeout(1800);
  await page.screenshot({ path: `${OUT}/studio-390-first.png` });
  await page.getByLabel('Energetic', { exact: true }).check(); await idle(page);
  await page.evaluate(() => window.scrollTo(0, 700)); await page.waitForTimeout(1800);
  await page.screenshot({ path: `${OUT}/studio-390-controls.png` });
  await page.evaluate(() => window.scrollTo(0, 99999)); await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/studio-390-save.png` });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('no sideways scroll at 390', overflow <= 0, `${overflow}px`);
  const small = await page.evaluate(() => [...document.querySelectorAll('button, .st-fmt, .st-mood, .st-pal, .st-seg label, summary')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 43; }).map((e) => e.textContent?.trim().slice(0, 20) || e.className));
  check('tap targets at least 44 px tall', small.length === 0, small.slice(0, 5).join(', '));
  // microphone with Chromium's fake device
  await page.getByRole('tab', { name: 'Sound' }).click();
  await page.getByRole('button', { name: /Listen/ }).click();
  await page.waitForSelector('.st-listen', { timeout: 10000 });
  await page.waitForTimeout(4500);
  await page.screenshot({ path: `${OUT}/studio-390-listen.png` });
  await page.getByRole('button', { name: 'Stop and draw' }).click();
  await page.waitForFunction(() => /microphone/.test(document.querySelector('.st-prov')?.textContent || ''), null, { timeout: 30000 }).then(() => check('listen (fake device) produces a labelled artwork', true), (e) => check('listen (fake device) produces a labelled artwork', false, e.message));
  check('no page errors (mobile)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// 3. Intermediate widths and reduced motion
if (!only || only.includes('widths')) {
  for (const [w, h] of [[1024, 768], [768, 1024]]) {
    const { ctx, page } = await open({ width: w, height: h });
    await page.goto(BASE + '/studio/'); await idle(page); await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/studio-${w}.png` });
    await ctx.close();
  }
  const { ctx, page } = await open({ width: 1440, height: 900 }, { reduce: true });
  await page.goto(BASE + '/studio/'); await idle(page);
  const anim = await page.evaluate(() => getComputedStyle(document.querySelector('.st-sheet')).transitionDuration);
  check('reduced motion removes transitions', anim === '0s', anim);
  // keyboard: Tab order starts with the skip link
  await page.keyboard.press('Tab');
  check('first Tab reaches the skip link', (await page.evaluate(() => document.activeElement?.textContent)) === 'Skip to the artwork');
  await ctx.close();
}
await browser.close();
writeFileSync(`${OUT}/../qa-results.json`, JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
