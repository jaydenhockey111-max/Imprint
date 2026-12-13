// Private beta QA: real Chromium, real worker renders, real exports. Usage: node tools/qa-beta.mjs [outDir]
// Needs `npm run build && npm run preview -- --port 4399` (or IMPRINT_URL). Timings are this container's, not a phone's.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, statSync } from 'node:fs';
const BASE = process.env.IMPRINT_URL || 'http://127.0.0.1:4399';
const OUT = process.argv[2] || 'docs/private-beta/qa';
mkdirSync(OUT, { recursive: true });
const results = [];
const log = (...a) => console.log(...a);
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });

async function open(viewport, o = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: o.dsf ?? 1, acceptDownloads: true, reducedMotion: o.reduce ? 'reduce' : 'no-preference', hasTouch: !!o.touch, isMobile: !!o.touch });
  const page = await ctx.newPage();
  const errors = [], requests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (r) => requests.push(r.url()));
  return { ctx, page, errors, requests };
}
const revealed = (page, t = 60000) => page.waitForSelector('.bt-live[data-revealed="true"] .bt-controls', { timeout: t });
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- desktop ----
{
  const { page, errors, requests } = await open({ width: 1440, height: 900 });
  await page.goto(BASE + '/');
  await page.waitForSelector('.bt-card');
  await page.screenshot({ path: `${OUT}/home-1440.png` });
  check('desktop: no horizontal overflow', (await overflow(page)) <= 0);
  check('desktop: visible mediums are Flow only', !(await page.content()).match(/\b(Echo|Matter)\b/));

  for (const ex of ['A poem', 'A photograph', 'A piece of music', 'Some numbers']) {
    await page.goto(BASE + '/');
    await page.waitForSelector('.bt-chip');
    const t0 = Date.now();
    await page.getByRole('button', { name: ex, exact: true }).click();
    await page.waitForSelector('.bt-working');
    await wait(1400);
    const slug = ex.replace(/\W+/g, '-').toLowerCase();
    await page.screenshot({ path: `${OUT}/seq-${slug}-mid.png` });
    await revealed(page);
    const sec = (Date.now() - t0) / 1000;
    await wait(1700);
    await page.screenshot({ path: `${OUT}/result-1440-${slug}.png` });
    const blank = await page.evaluate(() => { const c = document.querySelector('.bt-art'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const first = [d[0], d[1], d[2]]; let diff = 0; for (let i = 0; i < d.length; i += 4 * 97) if (Math.abs(d[i] - first[0]) + Math.abs(d[i + 1] - first[1]) + Math.abs(d[i + 2] - first[2]) > 24) diff++; return diff; });
    check(`desktop ${ex}: piece drawn (non-blank)`, blank > 50, `${blank} sampled differing px, ${sec.toFixed(1)} s to controls`);
  }

  // customization + export on the numbers piece (already open)
  const id0 = await page.locator('.bt-sheet').getAttribute('data-shown');
  await page.getByRole('radio', { name: 'Ember' }).click();
  await page.waitForFunction((o) => document.querySelector('.bt-sheet').dataset.shown !== o, id0);
  check('customize: palette changes the artwork id', true);
  const id1 = await page.locator('.bt-sheet').getAttribute('data-shown');
  await page.getByRole('radio', { name: 'Arrangement 3' }).click();
  await page.waitForFunction((o) => document.querySelector('.bt-sheet').dataset.shown !== o, id1);
  check('customize: arrangement changes the artwork id', true);
  await page.getByRole('radio', { name: 'Square' }).click();
  await page.getByPlaceholder('A name, a date, a line you love').fill('For Mara');
  await wait(1500);
  await page.screenshot({ path: `${OUT}/customized-1440.png` });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), page.getByRole('button', { name: /Save square image/ }).click()]);
  const path = `${OUT}/export-square.png`;
  await dl.saveAs(path);
  const buf = readFileSync(path);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  check('export: square PNG is 2160 × 2160', w === 2160 && h === 2160, `${w}×${h}, ${(buf.length / 1048576).toFixed(1)} MB, name ${dl.suggestedFilename()}`);
  const text = buf.toString('latin1');
  check('export: metadata has no input words or file names', !/Mara|poem|ferry|tide/i.test(text) && /Imprint/.test(text));
  // desktop export too
  await page.getByRole('radio', { name: 'Desktop' }).click();
  const [d2] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), page.getByRole('button', { name: /Save desktop image/ }).click()]);
  await d2.saveAs(`${OUT}/export-desktop.png`);
  const b2 = readFileSync(`${OUT}/export-desktop.png`);
  check('export: desktop PNG is 3840 × 2160', b2.readUInt32BE(16) === 3840 && b2.readUInt32BE(20) === 2160);
  // determinism: same example twice gives the same id
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('button', { name: 'Some numbers' }).click();
  await revealed(page);
  const a = await page.locator('.bt-sheet').getAttribute('data-shown');
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('button', { name: 'Some numbers' }).click();
  await revealed(page);
  const b = await page.locator('.bt-sheet').getAttribute('data-shown');
  check('determinism: same input, same artwork id', a && a === b, `${a} / ${b}`);
  // pasted text and numbers
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByLabel('Write or paste something').fill('Dear Anna,\nThe lamp is still on in the kitchen. I keep thinking of the ferry, and how quiet the water was.\nCome home soon.');
  await page.getByRole('button', { name: 'Make art from this' }).click();
  await revealed(page);
  check('paste: writing makes a piece', true);
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByLabel('Write or paste something').fill(Array.from({ length: 64 }, (_, i) => (20 + 9 * Math.sin(i / 5)).toFixed(2)).join('\n'));
  await page.getByRole('button', { name: 'Make art from this' }).click();
  await revealed(page);
  const dataLines = (await page.locator('.bt-why').textContent()) ?? '';
  check('paste: numbers are read as data, not writing', /From data/.test(dataLines) && !/From text/.test(dataLines), dataLines.slice(0, 160));
  // file inputs: unknown binary, corrupt image, empty
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.setInputFiles('#bt-file', { name: 'mystery.bin', mimeType: 'application/octet-stream', buffer: Buffer.from(Array.from({ length: 40000 }, (_, i) => (i * 7) % 251)) });
  await revealed(page);
  check('file: unknown binary becomes a labelled fingerprint', /fingerprint/i.test((await page.locator('.bt-why').textContent()) ?? ''));
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.setInputFiles('#bt-file', { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not really a png') });
  await page.waitForSelector('.bt-error');
  check('file: corrupt image shows a plain message', true, await page.locator('.bt-error').innerText());
  await page.setInputFiles('#bt-file', { name: 'empty.txt', mimeType: 'text/plain', buffer: Buffer.alloc(0) });
  await page.waitForSelector('.bt-error');
  check('file: empty file shows a plain message', true, await page.locator('.bt-error').innerText());
  const external = requests.filter((u) => !u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:'));
  check('privacy: no requests leave the origin', external.length === 0, external.join(' '));
  const posts = requests.filter((u) => /analytics|track|collect/i.test(u));
  check('privacy: no tracking-like requests', posts.length === 0);
  check('desktop: no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  const stored = await page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
  check('privacy: nothing stored in localStorage', stored === '[]', stored.slice(0, 120));
}

// ---- mobile ----
{
  const { page, errors } = await open({ width: 390, height: 844 }, { touch: true, dsf: 2 });
  await page.goto(BASE + '/');
  await page.waitForSelector('.bt-card');
  await page.screenshot({ path: `${OUT}/home-390.png` });
  check('mobile: no horizontal overflow (home)', (await overflow(page)) <= 0);
  await page.screenshot({ path: `${OUT}/home-390-full.png`, fullPage: true });
  await page.getByRole('button', { name: 'A photograph' }).click();
  await page.waitForSelector('.bt-working');
  await wait(1500);
  await page.screenshot({ path: `${OUT}/seq-390-mid.png` });
  await revealed(page);
  await wait(1800);
  await page.screenshot({ path: `${OUT}/result-390.png` });
  check('mobile: no horizontal overflow (result)', (await overflow(page)) <= 0);
  const top = await page.evaluate(() => document.querySelector('.bt-sheet').getBoundingClientRect().top);
  check('mobile: the piece is in view when it appears', top >= 0 && top < 300, `sheet top ${Math.round(top)} px`);
  await page.locator('.bt-controls').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/result-390-controls.png` });
  const small = await page.evaluate(() => [...document.querySelectorAll('.bt-live button, .bt-live input[type=range]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 24 || r.width < 24); }).length);
  check('mobile: no tiny touch targets', small === 0, String(small));
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), page.getByRole('button', { name: /Save phone image/ }).click()]);
  await dl.saveAs(`${OUT}/export-phone.png`);
  const buf = readFileSync(`${OUT}/export-phone.png`);
  check('mobile: phone PNG is 1290 × 2796', buf.readUInt32BE(16) === 1290 && buf.readUInt32BE(20) === 2796);
  check('mobile: no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
}
// ---- widths ----
for (const w of [768, 1024]) {
  const { page } = await open({ width: w, height: 900 });
  await page.goto(BASE + '/');
  await page.waitForSelector('.bt-card');
  const o1 = await overflow(page);
  await page.getByRole('button', { name: 'A poem' }).click();
  await revealed(page);
  await wait(1500);
  await page.screenshot({ path: `${OUT}/result-${w}.png` });
  check(`width ${w}: no horizontal overflow`, o1 <= 0 && (await overflow(page)) <= 0);
}
// ---- reduced motion + keyboard ----
{
  const { page, errors } = await open({ width: 1280, height: 800 }, { reduce: true });
  await page.goto(BASE + '/');
  await page.waitForSelector('.bt-card');
  await page.getByRole('button', { name: 'A piece of music' }).click();
  const t0 = Date.now();
  await revealed(page, 20000);
  check('reduced motion: piece appears without the animated sequence', Date.now() - t0 < 6000, `${Date.now() - t0} ms`);
  await wait(300);
  await page.screenshot({ path: `${OUT}/result-reduced.png` });
  check('reduced motion: no errors', errors.length === 0, errors.join('|'));
  await page.goto(BASE + '/');
  await page.waitForSelector('.bt-card');
  let reached = false;
  for (let i = 0; i < 8 && !reached; i++) { await page.keyboard.press('Tab'); reached = await page.evaluate(() => document.activeElement?.classList.contains('bt-drop')); }
  check('keyboard: Tab reaches the file chooser', reached);
  await page.keyboard.press('Enter').catch(() => {});
  const chip = page.getByRole('button', { name: 'A poem', exact: true });
  await chip.focus(); await page.keyboard.press('Enter');
  await revealed(page, 30000);
  check('keyboard: an example can be started and customised without a mouse', true);
  await page.getByRole('radio', { name: 'Arrangement 2' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('radio', { name: 'Arrangement 2', checked: true }).waitFor({ timeout: 5000 });
  check('keyboard: arrangement chosen with Enter', true);
}
writeFileSync(`${OUT}/qa-results.json`, JSON.stringify({ at: new Date().toISOString(), base: BASE, results }, null, 2));
const failed = results.filter((r) => !r.ok);
log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
