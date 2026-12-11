// Studio QA (Phase 2B): real Chromium, real worker renders, real exports. Usage: node tools/qa-studio.mjs [outDir]
// Needs `npm run build && npm run preview` (or IMPRINT_URL). Microphone uses Chromium's fake capture device.
// WebGL here is SwiftShader (software); timings are this container's, not a phone's.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const BASE = process.env.IMPRINT_URL || 'http://127.0.0.1:4321';
const OUT = process.argv[2] || 'docs/phase-2b/qa';
const EXP = `${OUT}/exports`;
mkdirSync(EXP, { recursive: true });
const only = process.env.ONLY || '';
const log = (...a) => console.log(...a);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };

const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
async function open(viewport, opts = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: opts.dsf ?? 1, acceptDownloads: true, reducedMotion: opts.reduce ? 'reduce' : 'no-preference', permissions: opts.mic ? ['microphone'] : [], hasTouch: !!opts.touch, isMobile: !!opts.touch });
  if (opts.noWebGL) await ctx.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  return { ctx, page, errors, requests };
}
const idle = async (page) => { await page.waitForTimeout(80); await page.waitForFunction(() => { const s = document.querySelector('.st-sheet'); return s && s.dataset.want === s.dataset.shown && s.dataset.busy === 'false'; }, null, { timeout: 90000 }); };
const artHash = (page) => page.evaluate(async () => { const d = new TextEncoder().encode(document.querySelector('.st-art').toDataURL()); const h = await crypto.subtle.digest('SHA-256', d); return [...new Uint8Array(h)].slice(0, 8).join('.'); });
const shownId = (page) => page.evaluate(() => document.querySelector('.st-sheet').dataset.shown);
function png(buf) {
  const out = { W: buf.readUInt32BE(16), H: buf.readUInt32BE(20), sig: buf.subarray(1, 4).toString(), text: {} };
  for (let o = 8; o < buf.length;) {
    const len = buf.readUInt32BE(o), type = buf.subarray(o + 4, o + 8).toString();
    if (type === 'iTXt') { const d = buf.subarray(o + 8, o + 8 + len); const k = d.indexOf(0); let p = k + 3; p = d.indexOf(0, p) + 1; p = d.indexOf(0, p) + 1; out.text[d.subarray(0, k).toString()] = d.subarray(p).toString('utf8'); }
    if (type === 'IDAT') break;
    o += 12 + len;
  }
  return out;
}
const SIZES = { Phone: [1290, 2796], Desktop: [3840, 2160], Square: [2160, 2160], Story: [1080, 1920], Poster: [4800, 6000] };
const medium = (page, name) => page.getByRole('radiogroup', { name: 'Medium' }).getByRole('radio', { name: new RegExp(`^${name}`) }).click();
const fmt = (page, f) => page.getByLabel(f, { exact: true }).check();
const timings = {};
async function exportNow(page, label, f) {
  const t1 = Date.now();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 400000 }), page.getByRole('button', { name: /^Download .* PNG$/ }).click()]);
  const path = `${EXP}/${label}-${dl.suggestedFilename()}`;
  await dl.saveAs(path);
  const buf = readFileSync(path);
  const d = png(buf);
  timings[`${label} ${f}`] = `${((Date.now() - t1) / 1000).toFixed(1)} s, ${(buf.length / 1048576).toFixed(1)} MB`;
  const want = SIZES[f];
  check(`${label}: ${f} export is a ${want.join(' × ')} PNG`, d.sig === 'PNG' && d.W === want[0] && d.H === want[1], `${d.W} × ${d.H}, ${timings[`${label} ${f}`]}`);
  return { path, ...d };
}

if (!only || only.includes('desktop')) {
  const { ctx, page, errors, requests } = await open({ width: 1440, height: 900 });
  await page.goto(BASE + '/');
  const cta = page.getByRole('link', { name: 'Make yours' }).first();
  check('landing has a Make yours action', await cta.count() > 0);
  await cta.click();
  await page.waitForURL('**/studio/');
  const t0 = Date.now();
  await idle(page);
  check('first artwork drawn on arrival (no audio, no account, no questions)', true, `${Date.now() - t0} ms after navigation`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/studio-1440-first.png` });

  const hashes = new Set();
  for (const m of ['Serene', 'Euphoric', 'Melancholic', 'Energetic', 'Ethereal', 'Intense']) {
    await page.getByLabel(m, { exact: true }).check(); await idle(page); hashes.add(await artHash(page));
  }
  check('six feelings give six different artworks', hashes.size === 6, `${hashes.size} distinct`);
  await page.getByLabel('Serene', { exact: true }).check(); await idle(page);
  const calm = await artHash(page);
  const inten = page.getByLabel(/^Intensity/); await inten.focus(); for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
  await idle(page);
  check('intensity changes the artwork', calm !== await artHash(page));

  await page.getByRole('radio', { name: 'Variation 3' }).click(); await idle(page); await page.waitForTimeout(600);
  const seed3 = await page.evaluate(() => JSON.parse(localStorage.getItem('imprint.studio.project.v1') || '{}').seed);
  check('variation sets the seed', /-3$/.test(String(seed3)), String(seed3));
  await page.getByRole('radio', { name: 'Dune', exact: true }).check(); await idle(page);
  await page.getByLabel('Wave', { exact: true }).check(); await idle(page);
  const before = await artHash(page);
  await page.getByRole('button', { name: 'Undo' }).click(); await idle(page);
  const g1 = await page.getByLabel('Wave', { exact: true }).isChecked();
  await page.getByRole('button', { name: 'Redo' }).click(); await idle(page);
  check('undo and redo', !g1 && (await page.getByLabel('Wave', { exact: true }).isChecked()) && before === await artHash(page));
  await page.waitForTimeout(600);
  await page.reload(); await idle(page);
  check('project persists on this device', (await page.getByRole('radio', { name: 'Dune', exact: true }).isChecked()) && (await page.getByLabel('Wave', { exact: true }).isChecked()));

  // a word
  await page.getByRole('tab', { name: /^A word/ }).click();
  const wordBox = page.getByLabel('A name, initials or a word');
  await wordBox.fill('juniper'); await idle(page);
  const jun = await artHash(page);
  await wordBox.fill('juniPER'); await idle(page);
  const jun2 = await artHash(page);
  await wordBox.fill('rosa'); await idle(page);
  check('a word shapes the piece; case does not matter; another word differs', jun === jun2 && jun !== await artHash(page));
  await wordBox.fill('juniper'); await idle(page);
  const prov = await page.locator('.st-prov').innerText();
  check('provenance names the word and says it is not from audio', /juniper/.test(prov) && /not made from audio/i.test(prov), prov);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/studio-1440-word.png` });

  // a moment
  await page.getByRole('tab', { name: /^A moment/ }).click();
  await page.getByLabel('A date that matters').fill('2019-09-21'); await idle(page);
  const withDate = await artHash(page);
  check('a date changes the piece', withDate !== jun);
  check('provenance names the date', /21\.09\.2019/.test(await page.locator('.st-prov').innerText()), await page.locator('.st-prov').innerText());

  // mediums: same input, three readings
  const mh = {};
  for (const m of ['Flow', 'Echo', 'Matter']) { await medium(page, m); await idle(page); mh[m] = await artHash(page); await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}/studio-1440-${m.toLowerCase()}.png` }); }
  check('Flow, Echo and Matter give three different artworks from the same input', new Set(Object.values(mh)).size === 3);
  const thumbs = await page.evaluate(() => [...document.querySelectorAll('.st-med canvas')].map((c) => { const x = c.getContext('2d'); const d = x.getImageData(0, 0, c.width, c.height).data; let v = 0; for (let i = 0; i < d.length; i += 4) v += d[i]; return v; }));
  check('each medium has a live preview', thumbs.length === 3 && thumbs.every((v) => v > 0), thumbs.join(', '));

  // exports by medium
  const ex = {};
  await medium(page, 'Flow'); await idle(page);
  for (const f of ['Phone', 'Desktop', 'Square', 'Story', 'Poster']) { await fmt(page, f); await idle(page); ex[`flow-${f}`] = await exportNow(page, 'flow', f); }
  await medium(page, 'Echo');
  for (const f of ['Phone', 'Desktop', 'Poster']) { await fmt(page, f); await idle(page); ex[`echo-${f}`] = await exportNow(page, 'echo', f); }
  await medium(page, 'Matter');
  for (const f of ['Phone', 'Desktop', 'Poster']) { await fmt(page, f); await idle(page); ex[`matter-${f}`] = await exportNow(page, 'matter', f); }
  const meta = ex['flow-Phone'].text;
  const metaAll = JSON.stringify(meta);
  check('PNG metadata keeps technical provenance but not the word or date', /a date and a word/.test(meta.Description || '') && /not made from audio/i.test(meta.Description || '') && /flow@/.test(meta.Comment || '') && !/juniper|21\.09|2019/.test(metaAll), metaAll.slice(0, 220));

  // wallpaper text: off by default, on when asked
  await medium(page, 'Flow'); await fmt(page, 'Phone'); await idle(page);
  const plain = await artHash(page);
  await page.getByRole('tab', { name: /^A word/ }).click();
  await page.getByLabel('Write it on the wallpaper').check(); await idle(page); await page.waitForTimeout(400);
  check('wallpaper text appears only when asked', plain !== await artHash(page));
  await page.getByLabel(/Show the clock/).check(); await page.waitForTimeout(1400);
  await page.screenshot({ path: `${OUT}/studio-1440-phone-text-safe.png` });
  await page.getByLabel(/Show the clock/).uncheck();
  const ww = await exportNow(page, 'flow-with-word', 'Phone');
  check('an inscription is drawn but not written into the file metadata', !/juniper/.test(JSON.stringify(ww.text)), JSON.stringify(ww.text).slice(0, 120));
  await page.getByLabel('Write it on the wallpaper').uncheck(); await idle(page);

  // poster plate
  await fmt(page, 'Poster'); await idle(page);
  await page.getByText('Title and inscription').click();
  await page.getByLabel('Title', { exact: true }).fill('Our first dance');
  await page.locator('.st-field', { hasText: 'Date' }).locator('input[type=text]').fill('14 June 2025');
  await idle(page); await page.waitForTimeout(1400);
  await page.screenshot({ path: `${OUT}/studio-1440-poster-plate.png` });
  await fmt(page, 'Phone'); await idle(page);

  // share card
  await page.getByRole('button', { name: 'Share card', exact: true }).first().click();
  await page.waitForFunction(() => document.querySelector('.st-card-img')?.dataset.busy === 'false', null, { timeout: 90000 });
  await page.waitForTimeout(600);
  const [cdl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByRole('button', { name: 'Download card' }).click()]);
  const cpath = `${EXP}/share-card-${cdl.suggestedFilename()}`; await cdl.saveAs(cpath);
  const cd = png(readFileSync(cpath));
  check('share card downloads at 1080 × 1350', cd.W === 1080 && cd.H === 1350, `${cd.W} × ${cd.H}`);
  await page.locator('.st-card').screenshot({ path: `${OUT}/studio-1440-share-card.png` });

  // recipe link: carries the word, not the wallpaper text; reproduces the piece; invites the stranger in
  await page.locator('.st-card').getByRole('button', { name: 'Copy link' }).click();
  const link = await page.getByLabel('Shareable link').inputValue();
  const id1 = await shownId(page);
  check('by default the link does not spell out the word or date', !/juniper|2019/i.test(decodeURIComponent(link)));
  const b = await open({ width: 1440, height: 900 });
  await b.page.goto(link); await idle(b.page);
  check('a private link reproduces the same artwork ID in another browser context', id1 === await shownId(b.page), `${id1}`);
  const banner = await b.page.locator('.st-shared').innerText().catch(() => '');
  check('the visitor is told a private word shaped it, and is invited to try their own', /kept private/.test(banner), banner);
  const bProv = await b.page.locator('.st-prov').innerText();
  check('the visitor never sees the word or date', !/juniper|21\.09/.test(await b.page.locator('main').innerText()), bProv);
  await b.page.screenshot({ path: `${OUT}/studio-1440-shared-link.png` });
  await b.page.getByRole('button', { name: 'Try a word' }).click();
  await b.page.waitForTimeout(200);
  check('Try a word focuses the word field', await b.page.evaluate(() => document.activeElement?.getAttribute('placeholder') === 'juniper'));
  await b.ctx.close();
  // disclosure is an explicit choice
  await page.getByLabel(/Include the .* in the link/).check();
  await page.locator('.st-card').getByRole('button', { name: 'Copy link' }).click();
  const link2 = await page.getByLabel('Shareable link').inputValue();
  const c2 = await open({ width: 1440, height: 900 });
  await c2.page.goto(link2); await idle(c2.page);
  const banner2 = await c2.page.locator('.st-shared').innerText().catch(() => '');
  check('with disclosure chosen, the link shows the word and reproduces the same ID', /juniper/.test(banner2) && id1 === await shownId(c2.page), banner2);
  await c2.ctx.close();
  await page.getByLabel(/Include the .* in the link/).uncheck();

  // audio
  await page.getByRole('tab', { name: /^A sound/ }).click();
  const choose = () => page.getByRole('button', { name: 'Choose an audio file' });
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), choose().click()]);
  await fc.setFiles('public/audio/groove.wav');
  await page.waitForFunction(() => /^From sound/.test(document.querySelector('.st-prov')?.textContent || ''), null, { timeout: 30000 });
  await idle(page);
  check('uploaded file is analysed and labelled as from sound', true, await page.locator('.st-prov').innerText());
  const grooveArt = await artHash(page);
  await medium(page, 'Echo'); await idle(page);
  check('sound also drives Echo', grooveArt !== await artHash(page));
  await medium(page, 'Flow'); await idle(page);
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), choose().click()]);
  await fc2.setFiles('public/audio/lullaby.wav');
  await page.waitForFunction(() => /0:28/.test(document.querySelector('.st-prov')?.textContent || ''), null, { timeout: 30000 });
  await idle(page);
  check('different recordings give different artworks', grooveArt !== await artHash(page));
  writeFileSync('/tmp/not-audio.mp3', 'this is not audio');
  const [fc3] = await Promise.all([page.waitForEvent('filechooser'), choose().click()]);
  await fc3.setFiles('/tmp/not-audio.mp3');
  await page.waitForSelector('.st-error', { timeout: 15000 });
  check('unreadable file shows a clear error', true, await page.locator('.st-error').first().innerText());
  const sr = 22050, n = sr * 4; const wav = Buffer.alloc(44 + n * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(sr, 24); wav.writeUInt32LE(sr * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
  writeFileSync('/tmp/silence.wav', wav);
  const [fc4] = await Promise.all([page.waitForEvent('filechooser'), choose().click()]);
  await fc4.setFiles('/tmp/silence.wav');
  await page.waitForFunction(() => /silent/.test(document.querySelector('.st-error')?.textContent || ''), null, { timeout: 15000 }).then(() => check('silence is explained, not drawn', true), () => check('silence is explained, not drawn', false));
  await page.getByRole('button', { name: 'Drum groove' }).click();
  await page.waitForFunction(() => /synthetic demo/.test(document.querySelector('.st-prov')?.textContent || ''), null, { timeout: 30000 }).then(() => check('demo is labelled synthetic', true), () => check('demo is labelled synthetic', false));

  const external = requests.filter((u) => !u.startsWith(BASE) && !u.startsWith('blob:') && !u.startsWith('data:'));
  check('no network request leaves this origin', external.length === 0, external.slice(0, 3).join(' '));
  check('no page errors (desktop)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

if (!only || only.includes('landing')) {
  const { ctx, page, errors } = await open({ width: 1440, height: 900 });
  await page.goto(BASE + '/');
  await page.locator('#exhibit').scrollIntoViewIfNeeded();
  await page.waitForTimeout(2500);
  const snap = () => page.locator('#exhibit canvas, #exhibit img').evaluateAll((els) => els.map((e) => (e.toDataURL ? e.toDataURL().slice(-64) : e.currentSrc)));
  const first = await snap();
  await page.locator('#exhibit input[type=text]').fill('Mara');
  await page.waitForTimeout(7000);
  const second = await snap();
  check('the landing exhibition redraws all three pieces from a typed word', JSON.stringify(first) !== JSON.stringify(second), `${second.length} elements`);
  const href = await page.locator('#exhibit a.ex-open').first().getAttribute('href');
  check('each exhibited piece opens in the Studio with its recipe', /#r=r1\./.test(href || ''), (href || '').slice(0, 40));
  await page.locator('#exhibit').screenshot({ path: `${OUT}/landing-1440-exhibit-mara.png` });
  check('no page errors (landing)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

if (!only || only.includes('mobile')) {
  const { ctx, page, errors } = await open({ width: 390, height: 844 }, { dsf: 2, touch: true });
  await page.goto(BASE + '/studio/'); await idle(page); await page.waitForTimeout(1800);
  await page.screenshot({ path: `${OUT}/studio-390-first.png` });
  await page.getByRole('tab', { name: /^A word/ }).click();
  await page.getByLabel('A name, initials or a word').fill('ines'); await idle(page);
  await medium(page, 'Echo'); await idle(page);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/studio-390-word-echo.png` });
  await medium(page, 'Matter'); await idle(page);
  await exportNow(page, 'mobile-matter', 'Phone');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('no sideways scroll at 390', overflow <= 0, `${overflow}px`);
  const small = await page.evaluate(() => [...document.querySelectorAll('button, .st-fmt, .st-mood, .st-pal, .st-seg label, summary, .st-start')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 43; }).map((e) => e.textContent?.trim().slice(0, 20) || e.className));
  check('tap targets at least 44 px tall', small.length === 0, small.slice(0, 6).join(', '));
  await page.getByRole('tab', { name: /^A sound/ }).click();
  await page.getByRole('button', { name: /Listen/ }).click();
  await page.waitForSelector('.st-listen', { timeout: 10000 });
  await page.waitForTimeout(4500);
  await page.getByRole('button', { name: 'Stop and draw' }).click();
  await page.waitForFunction(() => /microphone/.test(document.querySelector('.st-prov')?.textContent || ''), null, { timeout: 30000 }).then(() => check('listen (fake device) produces a labelled artwork', true), (e) => check('listen (fake device) produces a labelled artwork', false, e.message));
  check('no page errors (mobile)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

if (!only || only.includes('widths')) {
  for (const [w, h] of [[1024, 768], [768, 1024]]) {
    const { ctx, page } = await open({ width: w, height: h });
    await page.goto(BASE + '/studio/'); await idle(page); await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/studio-${w}.png` });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`no sideways scroll at ${w}`, overflow <= 0, `${overflow}px`);
    await ctx.close();
  }
  const { ctx, page } = await open({ width: 1440, height: 900 }, { reduce: true });
  await page.goto(BASE + '/studio/'); await idle(page);
  const anim = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.st-sheet')); return `${s.transitionDuration} ${s.animationName}`; });
  check('reduced motion removes transitions and the redraw fade', /^0s none$/.test(anim), anim);
  await page.keyboard.press('Tab');
  check('first Tab reaches the skip link', (await page.evaluate(() => document.activeElement?.textContent)) === 'Skip to the artwork');
  await ctx.close();
  const g = await open({ width: 1440, height: 900 }, { noWebGL: true, acceptDownloads: true });
  // a project saved with Matter, reopened where WebGL is unavailable
  await g.page.goto(BASE + '/studio/'); await idle(g.page);
  await g.page.evaluate(() => { const k = 'imprint.studio.project.v1'; const x = JSON.parse(localStorage.getItem(k) || '{}'); x.medium = 'matter'; localStorage.setItem(k, JSON.stringify(x)); });
  await g.page.reload(); await g.page.waitForTimeout(3000);
  await g.page.waitForSelector('.st-error', { timeout: 20000 }).catch(() => {});
  const msg = await g.page.locator('.st-error').first().innerText().catch(() => '');
  check('without WebGL, Matter says so and offers Flow', msg !== '' && await g.page.getByRole('button', { name: 'Use Flow' }).count() > 0, msg);
  await g.page.getByRole('button', { name: 'Use Flow' }).click().catch(() => {});
  await idle(g.page);
  check('Flow still draws without WebGL', (await g.page.evaluate(() => document.querySelector('.st-sheet').dataset.medium)) === 'flow');
  await medium(g.page, 'Echo'); await idle(g.page);
  await exportNow(g.page, 'no-webgl-echo', 'Phone');
  await g.page.getByRole('button', { name: 'Share card', exact: true }).first().click();
  const cardOk = await g.page.waitForFunction(() => document.querySelector('.st-card-img')?.dataset.busy === 'false', null, { timeout: 60000 }).then(() => true, () => false);
  check('without WebGL the share card still draws (Matter left out)', cardOk && !(await g.page.locator('.st-notice').innerText().catch(() => '')).includes('could not'));
  check('no page errors without WebGL', g.errors.filter((e) => !/WebGL/i.test(e)).length === 0, g.errors.slice(0, 3).join(' | '));
  await g.ctx.close();
}
await browser.close();
log('export timings', JSON.stringify(timings, null, 1));
const failed = results.filter((r) => !r.ok);
writeFileSync(`${OUT}/qa-results.json`, JSON.stringify({ when: new Date().toISOString(), conditions: 'Playwright Chromium 1.63 headless, SwiftShader WebGL, this container; not a real device', passed: results.length - failed.length, total: results.length, results, timings }, null, 2));
log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
