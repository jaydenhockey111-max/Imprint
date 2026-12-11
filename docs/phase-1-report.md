# Imprint Phase 1 report: creative exploration

Branch `claude/project-thread-0ygpvv` (from Phase 0 commit `a4b8adb`). Date 2026-12-11. Status: **complete, awaiting the owner's creative approval. Phase 2 has not started.** No final identity was chosen; no production site, auth, checkout, database or payments were built.

## 1. Preview

```bash
npm install
npm run dev            # http://localhost:4321/creative-lab/
# or the production build:
npm run build && npx astro preview   # http://localhost:4321/creative-lab/
```

| Page | What it is |
|---|---|
| `/creative-lab/` | Review hub: the three directions with desktop and phone captures, the transformation, a live explorer per engine (every parameter, seed, palette, aspect, PNG export to 4800 px, config copy), all contact sheets, high-res crops, a local-file test and the browser-versus-Node check |
| `/directions/gallery/` | Direction A, Gallery |
| `/directions/living-memory/` | Direction B, Living Memory (includes the transformation in context) |
| `/directions/future-artifact/` | Direction C, Future Artifact |
| `/transformation/` | The signature transformation alone; `?motion=reduce` shows the reduced-motion version on any page |

Captures: `public/lab/shots/` (desktop 1440 × 900, tablet 1024 × 768, phone 390 × 844, first screen and full page). Contact sheets: `public/lab/sheets/`. High-res crops: `public/lab/hires/`.

## 2. Phase 0 verification

- Commit `a4b8adb` matched `origin/claude/dazzling-goldberg-rhbrqv`.
- All 38 skill folders were present in `.claude/skills/` and all 38 appeared in this session's skill list.
- **One gap:** the Taste skill's frontmatter Stop hook was not registered in this session, so its finish gate did not run automatically. I ran its scripts by hand instead (section 7).

## 3. Skills used

| Skill | How it was used |
|---|---|
| `algorithmic-art` | Philosophy-first method for each engine (`docs/phase-1/philosophies.md`), seeded determinism, parameter design. Its p5.js viewer template was not used, because CLAUDE.md requires our own engine in production. |
| `design-taste-frontend` (Taste) | Copy rules, composition review, `copy-lint` and `consistency` checker on built pages (section 7). The Imprint spec overrides its shader and photo restrictions. |
| `frontend-design` | A distinct type, colour and motion identity for each direction |
| `canvas-design` | Print composition of the contact sheets and high-res crops; its OFL Instrument Sans TTF for sheet labels |
| `threejs` (Meng To) | MATTER renderer (physical material, PMREM environment, shadows, tiled high-res export), transformation particles, context-loss handling |
| `gsap` (Meng To) + official `gsap-*` | Hero entrances, ScrollTrigger scrub for the transformation, `matchMedia` reduced-motion handling |
| `scroll-scrubbed-visual-sequence` | Sticky stage plus normalized progress for the transformation, with no scroll lock |
| `webapp-testing` | Playwright captures and QA scripts (`tools/shoot-pages.mjs`, `tools/qa.mjs`, `tools/parity-check.mjs`) |
| `audit-reference-originality` | Originality review (section 8), with an access gap |

No new skills were installed.

## 4. The three engines

All three are pure functions of `{ algorithmVersion, seed, features, palette, params }` in `src/engine/` (no DOM, runs in Node and the browser). Mapping tables are in `src/data/mappings.ts` and on `/creative-lab/`.

| | FLOW "Current Script" | MATTER "Cast Sound" | ECHO "Halftone Orbits" |
|---|---|---|---|
| Technique | Collision-aware streamlines through band-weighted curl noise, Canvas2D | Pleated ribbon swept through space, Three.js physical material | Dot score on arcs or staves, Canvas2D |
| Audio decides | Where ink goes (time × pitch), spacing, blank paper, vortices, ink tone | Width, path shape, lobes, twist, pleats, grain | Dot sizes, rings in use, beat-snapped spokes, trails, ticks |
| Seed decides | Gesture swirls, field angle (small variety) | Path phases, pose, light (large variety) | Arc span, start angle, ring order, echo direction |
| Buyer controls | Density, turbulence, weight, length, negative space, margin, waveform layer, palette, aspect | Form (4), sculpt, pleat detail, twist, material via palette, aspect | Layout, time resolution, trails, dot size, margin, waveform layer, palette, aspect |
| High-res | 4800 × 6000 (16 × 20 in at 300 ppi) in 409 ms | 3600 × 4500 (12 × 15 in) tiled, 1.96 s | 4800 × 6000 in 228 ms |
| Thumbnail 480 × 600 | 138 ms median | 217 ms median | 5 ms median |
| Print judgment (subjective) | Strongest. Reads as an etching; holds up at 100% crop. | Striking as a photographed object; best suited to a premium tier or a physical object (untested). | Clean, graphic, poster-like; least painterly. |

Each engine has 24 seeds, six recordings, seven palettes (of eight), five aspect ratios (4:5, 1:1, 2:3, 3:2, 16:9) and seven customization presets as contact sheets.

**Optional waveform layer** (owner request): FLOW has `silhouette` and `engraved` traces of the real waveform peaks; ECHO has a circular or score trace. MATTER has none: a waveform on a 3D form read as decoration.

### Proof that audio drives the art

- `tests/engine.test.ts` (18 tests, all passing): for each engine, four different recordings with the same seed give four different geometries; identical configs give identical geometry; a seed change changes it; silence and noise give finite coordinates; empty and under-0.5 s input raise a clear error; groove tempo is found within 4 BPM of its true 118.
- Contact sheet "six recordings, same seed and palette" per engine shows it visually.
- Pixel determinism (browser): the same config rendered twice gave identical pixel hashes for all three engines, and a seed change gave a different hash (`src/data/lab-manifest.json`). This was measured in one Chromium/SwiftShader instance. WebGL output is not guaranteed pixel-identical across GPUs.
- Browser versus Node analysis of the same WAV files: two recordings were identical; four differed by at most **0.001** in a few spectrogram cells (rounding at the third decimal after Chromium's resampler). **Consequence:** the stored config, not a re-analysis of the file, must be the source of truth for an order. Re-analysing on another device can change the artwork code.

### Mapping methodology

Decode with Web Audio, mix to mono, resample to 22.05 kHz, then our own FFT (2048-point frames): a 96-step envelope (dB relative to peak, 48 dB range), 16 log bands 50 Hz–10 kHz, a 96 × 16 spectrogram, spectral centroid, flatness, flux, onsets (spectral-flux peaks), tempo by onset autocorrelation with a 110 BPM log-Gaussian prior (reported as 0 below 0.2 confidence), silence share and dominant pitch. All values are rounded to 3 decimals. About 1,700 numbers describe a recording; audio cannot be reconstructed from them or from the artwork. Analysis takes 60–180 ms for a 16–28 s clip. Files over 3 minutes are trimmed for analysis.

### Honest limits

- Test audio is synthetic (`tools/make-test-audio.ts`). Real voices, phone recordings and compressed music have not been tested.
- The speech-like voice note reports a false 123 BPM pulse (confidence 0.34). Real speech will do the same sometimes; the threshold needs tuning on real recordings.
- FLOW seeds of one recording are close relatives. That is by design, but a buyer pressing "shuffle" may expect more change.
- At thumbnail size FLOW reads partly as vertical stripes where the presence mask cuts between phrases.
- MATTER's seed changes the silhouette more than the audio does. The page copy must not imply otherwise.
- Analysis runs on the main thread in Phase 1. It must move to a Web Worker in Phase 2.

## 5. Landing directions

| | A · Gallery | B · Living Memory | C · Future Artifact |
|---|---|---|---|
| Promise | "Fine-art prints drawn from the recordings you love" | "Artwork drawn from a voice you never want to lose" | "Sculptures and prints cast from your recordings" |
| Type | Newsreader + Hanken Grotesk | Instrument Serif + Instrument Sans | Bricolage Grotesque + Geist |
| Colour | Ivory, charcoal, aged gold | Night, paper, ember | Stone, carbon, cobalt |
| Hero | A framed FLOW print with a wall label, asymmetric hang | A voice drawing itself live across the screen | A live turntable sculpture with a data plate |
| Motion | One entrance, one draw-in | Draw-in hero plus the full scroll transformation | Turntable (drag, arrow keys, pause), still under reduced motion |
| Strengths | Clearest "what you buy"; calm; fastest page (637 KB); most giftable as a print shop | Strongest emotion and demo value; the transformation explains the product without words | Most distinctive; the object reads as premium; data plate builds trust |
| Weaknesses | Least differentiated from existing soundwave print shops at a glance; the hero art is small for a product page | Heaviest (about 2 MB); risk of sentimentality; dark ground is less natural for a print shop | Abstract for a gift buyer; MATTER prints and objects are the least proven to buy; the sculpture's appeal depends on GPU quality |

All three say what Imprint does and why to buy it on the first screen, mark unavailable items (checkout, framing, shipping) as unavailable, and state that the recording stays on the device.

## 6. Signature transformation

Recording → waveform → spectrum → structure → artwork. About 9,000 particles each keep their time index through all keyframes: waveform peak at that moment, then the spectrogram cell sampled by energy at that moment, then the FLOW line point at the same time rank. The morph is staggered by time, so the change sweeps left to right like playback. The finished FLOW piece is then drawn in on a 2D canvas, with a CTA to make your own.

- Scroll-scrubbed with ScrollTrigger on a sticky stage. There is no pinning hijack or scroll lock, and a "Skip the sequence" link.
- Reduced motion or no WebGL: five static canvases drawn from the same data, with the same copy.
- Phone: the same sequence with a taller track and a smaller particle count.
- WebGL context loss: the last frame stays on screen and nothing errors.
- Honesty: every stage is computed from the actual sample's features. Nothing is a pre-rendered video or a random cloud.

## 7. QA results (measured)

Conditions: headless Chromium 1.63 with SwiftShader (software WebGL), built site served by `astro preview` on localhost. **There is no network throttling and no real device**, so LCP is optimistic. "Mobile" is 390 × 844 with 4× CPU throttling.

| Page | LCP desktop / mobile | CLS max | INP proxy desktop / mobile | Transfer |
|---|---|---|---|---|
| Gallery | 144 / 240 ms | 0.003 | 40 / 208 ms | 637 KB |
| Living Memory | 132 / 196 ms | 0.002 | 88 / 192 ms | 2.1 MB |
| Future Artifact | 84 / 300 ms | 0 | 352 / 280 ms | 900 KB |
| Transformation | 48 / 120 ms | 0.001 | 40 / 96 ms | 1.5 MB |
| Creative lab | 116 / 148 ms | 0.012 | 40 / 120 ms | 2.9 MB |

INP proxy is the longest Event Timing entry for one button click, not field INP. Before a fix that yields before each render, Gallery mobile measured 616 ms and the lab 744 ms. Future Artifact stays at 280–352 ms because building a MATTER mesh blocks the main thread; a Web Worker in Phase 2 should fix it.

Gzipped JS: three.js 128 KB (lazy, only where WebGL is used), React client 64 KB (lab only), GSAP 26 KB, engine 31 KB.

- **Console errors:** 0 on all pages at all three widths. No horizontal overflow at 1440, 1024 or 390.
- **Keyboard:** the skip link comes first on every page, and every focus stop shows a visible ring. Fixed: focus rings on dark bars and chip buttons were too faint.
- **Contrast:** body and secondary text are ≥ 5.7:1 everywhere. After the Taste checker flagged them, Gallery and Future Artifact secondary text was darkened to 7.6:1 and 7.7:1.
- **Reduced motion:** all pages render complete and still, with no hidden content.
- **WebGL context loss:** handled on Future Artifact and the transformation. Bug found and fixed: after a restore the sculpture rendered black because the environment map was not rebuilt.
- **Audio decode errors:** the lab shows a plain message for an undecodable file (code path written, not exercised in a browser test). Silence gives quiet features and blank-paper art, not noise.

### Taste checker (`consistency.mjs --quick`, 1440 and 390)

Gallery 31 FAIL, Living Memory 42 FAIL, Future Artifact 46 FAIL, before the contrast and focus fixes. Most come from Taste rules that the Imprint spec overrides, or that don't fit a prototype:

| Finding | Resolution |
|---|---|
| `effect-kind`, `effects-fit`, `photo-print`, `shader-lint` (inside three.js itself) | Spec override: the product is generative art and WebGL is the product. |
| `section-height`, `one-section`, `hero-screen`, `empty-area` (the transformation's scroll track) | Not fixed. Prototype sections are not tuned to the one-section-per-screen grid; fix in Phase 3 for the chosen direction. |
| `product-shown` (hero art under 60% of width) | Open. It is a real point for A; C's sculpture is 46%. |
| `visual-caption` (wall labels, plate captions) | Deliberate in A, where gallery labels are the concept. Open for B and C. |
| `text-contrast`, `focus-visible` | Fixed. |
| `top-stagger`, `off-grid` | Deliberate asymmetry in A (brief). Open in C's specimen shelf. |
| `photo-repeat` | Open: one image reused in A and C. |
| `gl-fallback` | The checker refuses WebGL; the poster and still paths exist, but its probe didn't detect them. To recheck in Phase 3. |

`copy-lint`: 0 FAIL on all three. One WARN on each is the footer line "Every memory has a shape" (the owner's tagline, kept). One number-pair heading in C was fixed.

## 8. Originality

The reference corpus (`docs/visual-references.md`) is named artists, studios and brands with links. **There is no local capture pack, and the Driftwave reference video could not be reached (YouTube is blocked here)**, so a frame-by-frame comparison was not possible. That is an access gap, not a clearance.

- Every image on every page is our engine's output. All audio is our own synthesis. All fonts are OFL. No reference copy, layout or asset was copied.
- **Overlap risk to watch:** FLOW uses collision-aware flow-field streamlines, the same family of technique as Tyler Hobbs' *Fidenza*. A technique is not protectable, and our output (fine etched contours, mostly monochrome, audio-placed) looks different from Fidenza's thick, coloured, blocky strokes. Phase 3 marketing should still avoid any comparison or "inspired by" language.

## 9. Market research

### Verified evidence (fetched 2026-12-11)

| Source | What it shows |
|---|---|
| [Etsy: ArtsyVoiceprint](https://etsy.com/shop/ArtsyVoiceprint) | About 60,400 sales and about 10,900 reviews, averaging 5.0. Soundwave prints from voice or song cost $27.75–$39 for paper, $52.50–$60.75 for canvas or wood, $77.25 for metal and $117.75 for leather (after a 25% sale; list prices $37–$157). It also sells star maps, street maps and baby heartbeat art. |
| [SoundViz (via Brit + Co)](https://www.brit.co/soundviz) | Upload audio, customise the waves and shape; $30 for a digital file, $30–$260 printed depending on size and paper |
| [hardtofind: voice sound wave print](https://www.hardtofind.com.au/95831_personalised-song-or-voice-sound-wave-print) | A3 archival print at $88 (AU site), 26 reviews at 5 stars |
| [PersonalizationMall: Soundwaves matted frame](https://www.personalizationmall.com/Corporate/SOUNDWAVES-Personalized-Matted-Frame-c59168.prod) | $23.99 for an 8 × 10 frame with a 5 × 7 soundwave print and a QR code; upload or record audio |
| [CustomMade: 3D sound wave shadow box](https://www.custommade.com/3d-sound-wave-personalized-quote/by/htpconcepts/) | A 3D-printed PLA soundwave in a 12.5 × 16.5 in shadow box with a QR playback card. Price not listed. |
| [Artnet News, April 2025](https://news.artnet.com/market/despite-global-art-market-contraction-prints-are-thriving-2621263?amp=1) | Artnet Price Database: 54,602 print lots sold at auction in 2024 (a decade high) while print auction value fell 14% to $368.4M. The UBS survey says collectors added 16% more prints, multiples and photographs in 2024. |

What this establishes:
- Personalized soundwave art is a proven, high-volume gift category.
- It is priced mostly at $25–$160.
- The leaders sell a literal waveform, often with QR playback.
- Physical 3D soundwave objects already exist as a craft niche.

It does **not** establish:
- that buyers will pay more for generative (non-literal) art
- any conversion rate
- demand for a sculpture product

### Subjective judgment (mine, not evidence)

- **Differentiation:** every competitor found shows the literal waveform. Imprint's opening is "art you'd hang even if it weren't personal", made from the whole sound (rhythm, tone, pauses) rather than its outline. The optional waveform layer is a bridge for buyers who want recognisability.
- **Risk:** abstraction can weaken the gift's legibility ("which part is her voice?"). The data plate, the transformation and the waveform layer answer that, and they need testing with real people.
- **Pricing (hypothesis only):** existing prints anchor buyers at $30–$90. A premium above that needs visible print and paper quality, and the claim must be validated, not assumed.
- **QR playback** is standard in the category. It conflicts with "audio never leaves the device" unless the user explicitly opts into hosting. That is a product decision for the owner.

### Scores (1–5, my judgment from the prototypes; no user testing)

| Criterion | A Gallery | B Living Memory | C Future Artifact |
|---|---|---|---|
| Artistic desirability | 4 | 4 | 4 |
| Emotional significance | 3 | 5 | 2 |
| Personalization clarity | 4 | 5 | 3 |
| Giftability | 5 | 4 | 3 |
| Differentiation | 3 | 4 | 5 |
| Social demo potential | 2 | 5 | 4 |
| Ease of use | 5 | 4 | 3 |
| Perceived value | 4 | 4 | 4 |
| Mobile performance (measured, above) | 5 | 3 | 3 |
| Feasibility for v1 | 5 | 4 | 3 |
| **Total / 50** | **40** | **42** | **34** |

## 10. Recommendation (for the owner to decide)

**B's story on A's discipline, with FLOW as the lead engine.**

- Lead with Living Memory's emotional promise and the transformation, because they explain the product and carry the social demo.
- Use Gallery's ivory restraint, framed-print hero and plain "what you receive" section for the commerce half, because the market evidence says buyers come for a giftable print.
- Make FLOW the default style; it is the strongest print.
- Keep ECHO as the "readable" alternative.
- Hold MATTER as a premium or later object line, and test it before it carries a landing page. C's sculpture viewer is the most distinctive asset and could become one section rather than the identity.

This is a recommendation. The owner chooses the identity.

## 11. Blockers and incomplete work

- **No real recordings or devices.** Everything was measured with synthetic audio in headless SwiftShader. Real phone performance, GPU variance and iOS Safari are untested.
- **The Taste finish gate did not run automatically**, because its hooks were not registered. The checker was run manually; layout FAILs remain open (section 7).
- **No user research.** Nothing here is evidence of willingness to pay.
- **Analysis on the main thread**, and the MATTER mesh build blocks for about 300 ms on throttled CPU. Both should move to a Web Worker (Phase 2).
- **Re-analysis drift of 0.001** between browsers. Orders must store the config.
- **GSAP license:** the owner should read the current Standard license before launch (`docs/architecture.md`).
- **Driftwave reference unavailable** (YouTube blocked), so no frames were compared.
- **Prototype assets are heavy for a repo** (about 21 MB of WAV, WebP sheets and captures under `public/`). Before production, move them to a CDN or drop them.
- **Not built (by instruction):** production site, auth, checkout, database, payments, real Studio, QR playback, framing and shipping.
