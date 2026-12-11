# Imprint Phase 1.5 report: creative refinement

Branch `claude/quirky-bardeen-kn54wh`, started from the Phase 1 commit `e836e9b` (`claude/project-thread-0ygpvv`). Date 2026-12-11. **Status: complete, awaiting founder approval. Phase 2 has not started.** No checkout, payments, accounts or production infrastructure were built.

## Preview

```bash
npm install
npm run dev     # http://localhost:4321/   unified landing prototype
                # http://localhost:4321/creative-lab/#p15   sheets, before/after, live explorer
```

`/?motion=reduce` shows the reduced-motion version. Captures are in `public/lab/p15/shots/`; overviews are `public/lab/p15/overview-desktop.webp` and `overview-mobile.webp`.

**Inputs not found:** the 12 reference screenshots and `creative-review.md` named in the brief are not in the repository or on any branch. This phase was done without them.

## 1. FLOW rebuilt (`flow@2`, "Silk Current")

The Phase 1 engine drew thick, collision-spaced contour lines, so it read as wood grain. The new engine is a different rendering system:

- **Our own ink rasterizer** (`src/engine/raster.ts`). Strands deposit translucent ink into a float buffer per colour channel, tone-mapped in linear light. On paper, overlaps deepen like pigment; on dark grounds they glow like light. A soft knee stops dense passages from going flat black. Anisotropic sheen makes strands aligned with the light read lighter, which gives silk-like light and shadow. There is also a light pool at the loudest moment and deterministic paper grain.
- **Composition.** The recording is laid along one seeded gesture (a sweep, an S or an arc). Time runs along the gesture, pitch across it, and loudness sets its width; the current tapers at the start and end. About 9,700 hair-fine strands are importance-sampled where the recording has energy. Strand lengths have a long tail, so some fibres are much longer than most. Turbulence is local to spectral flux, so steady sound combs the strands straight and changing sound frays them. The four strongest onsets become vortex knots, which are the focal points. Large negative space comes for free.
- **Three approaches compared** (`public/lab/p15/flow2-styles.webp`): **silk** (long translucent fibres), **tress** (a braided bundle along the gesture) and **vapour** (short grains, like smoke). Silk was clearly strongest. Tress reads as a mechanical fan, and vapour reads as fur. Both remain selectable in the lab, but neither was refined.
- **Sheets:** 12 seeds, 6 recordings × 2 seeds, 8 palettes, 8 customization presets, and a 4800 × 6000 detail at 100%.
- **Measured (Node 22, one core):** a 480 × 600 preview in 0.3–0.4 s; 4800 × 6000 (16 × 20 in at 300 ppi) in 4.4 s, rendered in bands of bounded memory. The same config twice gave identical pixel hashes; a seed change gave a different one. Banded and whole renders are byte-identical (unit test). Silence leaves bare paper (unit test).
- **Off the main thread.** In the browser, the landing page renders FLOW in a Web Worker. The creative-lab explorer still renders on the main thread (about 0.4 s per preview).

## 2. MATTER (`matter@2`)

The pleated ribbon, its materials and its renderer were kept. Changes:

- **The audio now sets the path.** The five path phases come from brightness, pitch, band balance, dynamics and loudness; the seed only nudges each by ±0.35 rad. Silence share and duration set how much of the loop closes. The 14 strongest onsets crease the ribbon, pinching it and lifting a ridge. Bright or noisy passages frill its edge.
- **Presentation:** framing from the bounding sphere (no more cropped objects), a studio-sweep backdrop, a rim light and a lighter floor shadow.
- `public/lab/p15/before-after-matter.webp` shows six recordings with the same seed. They are now clearly different objects.

ECHO was not changed.

## 3. Unified direction (`/`)

**Night is the sound; paper is the print.** The page travels once from one to the other.

- **From Living Memory:** the emotional promise and the signature sequence.
- **From Gallery:** the ivory commerce half, the framed print with an editorial spec list, and an honest status line.
- **From Future Artifact:** the scale of type (Instrument Serif at up to 10.5 rem, Geist for text) and cinematic staging.

**Hero.** The artwork *is* the room. It is a full-bleed FLOW piece composed into the right 64% so the headline has calm ground. It has three depth layers that drift with the pointer or touch, and a raking light that follows the pointer across the strands. With no pointer, the light wanders slowly; it stays still under reduced motion.

**Sections, in order:**
1. Hero
2. A one-line statement
3. The sequence
4. "What you receive": framed print, a 100% loupe and specs
5. Three styles
6. Privacy and a call to action

CTAs go to the working preview in the creative lab, and the page says the studio is not built yet.

## 4. Signature sequence

One continuous full-screen WebGL scene (`src/scripts/signature.ts`), scroll-scrubbed with native scroll: no scroll lock, plus a skip link. Every particle is one moment of the recording and keeps it throughout:

1. **Recording.** The waveform grows from a line.
2. **Waveform → gesture.** The same waveform bends onto the curve the artwork follows.
3. **Structure.** Each moment moves to where its strand was seeded: its pitch band across the current, in its colour.
4. **Artwork.** An ink front reveals the real render in recording order, from a time map built from the strands. The glowing edge is the playhead, and particles are absorbed as it passes.
5. **Artifact.** The camera pulls back, night turns to paper, and the piece becomes a framed print.

The type changes with each stage, and the numbers in the copy (duration, loudest moment, attacks, strand count) come from the data.

**Fallbacks.** Under reduced motion, without WebGL, or after a lost context, the sequence shows five still frames drawn from the same data. Phone uses 4,500 particles instead of 11,000 and puts the text below the stage.

## 5. Validation (measured)

Conditions: headless Chromium 1.63 with SwiftShader (software WebGL), the built site on localhost, no network throttling. **No real device was tested.** "Phone" is 390 × 844 with 4× CPU throttling.

| Profile | LCP | CLS | Transfer | Long tasks at load | Frame time while scrubbing (median / p95) |
|---|---|---|---|---|---|
| Desktop 1440 × 900 | 144 ms | 0 | 950 KB | 80, 137 ms | 27 / 37 ms |
| Phone 390 × 844, 4× CPU | 164 ms | 0 | 992 KB | 62, 175, 113 ms | 19 / 28 ms |
| Tablet 1024 × 768 | 124 ms | 0 | 952 KB | 77, 87 ms | 20 / 27 ms |

- **Font shift fixed:** before the fonts were preloaded, CLS was 0.111 on tablet.
- **No issues found in these checks:**
  - 0 console errors on the six review pages
  - no horizontal overflow
  - no long tasks while scrubbing
  - pointer and touch both move the hero light
  - forced WebGL context loss falls back to the stills
  - the skip link comes first in keyboard order
- **Contrast:** every text pair is at least 5.4:1. During the pull-back, the text colour now switches at the midpoint instead of fading through the same grey as the wall.
- **Tests:** `npx vitest run` gives 21 passed (3 new for the rasterizer).
- **Taste `copy-lint`:** 0 FAIL, 2 WARN. The steps really are in order, and the footer line is the owner's tagline.
- **Originality:** all imagery is our engine's output and all audio is our own synthesis. The reference pack is still unavailable, so no frame-by-frame comparison was possible. FLOW v2 shares a broad technique family (flow-field strands) with much generative art; its output is our own.

## 6. Remaining weaknesses

**Artistic**
- Light grounds (bone, dune) are less striking than dark ones. Overlaps drift toward neutral grey; the palette ramps need a warmer second ink.
- Small eddy "eyes" still appear at some vortex cores.
- Seeds of one recording share the same internal texture. The gesture changes; the grain inside it doesn't much.
- The flow@1 waveform layer (silhouette or engraved) is not ported to flow@2.
- MATTER on the bone palette looks plainer than on metals.
- The MATTER frill can read as jagged on very noisy audio.
- Tress and vapour are unrefined.

**Technical**
- The worker's first render costs 0.3 s (desktop) to about 1.5 s (phone, estimated from 4× throttling), during which the sequence is not interactive.
- The lab explorer and 4800 px exports run on the main thread; the export blocks for several seconds.
- WebGL frame times come from software rendering, not a real GPU.
- `matter@1` configs no longer reproduce, because the generator changed in place.
- Pixel determinism of FLOW across JavaScript engines is untested.
- Real recordings are still untested; all audio is synthetic.
