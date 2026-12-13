# Architecture decision record: Imprint v1

**Status:** Proposed. Awaiting owner approval. **Date:** 2026-12-11

## Constraints that drive the design

- No server-side compute and no runtime AI or paid APIs. Every byte of art and audio processing runs in the browser.
- Static hosting must be enough for the free preview. Payments come later through a hosted provider.
- Landing: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 under representative conditions. Lazy-load the heavy 3D.
- One signature 3D scene, three 2D/3D art families, deterministic output, and high-resolution export within mobile memory limits.
- Smallest coherent dependency set.

## Decision

| Concern | Choice | Version checked on npm, 2026-12-11 | License |
|---|---|---|---|
| Site framework | **Astro**, static output, multi-page | astro 7.5.0 | MIT |
| Language | TypeScript (strict) | typescript 7.0.2 | Apache-2.0 |
| Interactive UI | **React 19, used only as the Studio island** (`@astrojs/react`) | react 19.3.1 | MIT |
| 2D art (families A and C) | Our own Canvas2D renderer. SVG output for vector-capable styles. | none | n/a |
| 3D art (family B) and landing scene | **Three.js**, lazy-loaded, WebGL2 | three 0.187.0 | MIT |
| Motion | **GSAP + ScrollTrigger** (SplitText if needed). CSS for simple transitions. | gsap 3.15.1 | GSAP Standard "no charge" license, see note |
| Noise / PRNG | Our own (sfc32 PRNG + 2D/3D simplex). `simplex-noise` is the fallback. | simplex-noise 4.0.3 | MIT |
| Audio analysis | Web Audio `decodeAudioData` + our own radix-2 FFT in a Worker. Meyda only if feature quality demands it. | meyda 5.6.3 (not adopted) | MIT |
| Recording | `MediaRecorder` + `getUserMedia`, behind an explicit permission prompt | none | n/a |
| Export | `OffscreenCanvas` in a Worker, tiled rendering, PNG via `convertToBlob`, pHYs DPI chunk written by us | none | n/a |
| Local persistence | `localStorage` for versioned configs. IndexedDB only if we keep derived features. | none | n/a |
| Unit tests | Vitest: engine determinism and feature extraction | vitest 5.1.2 | MIT |
| E2E / visual | Playwright, pinned to the container's 1.63 browsers | @playwright/test 1.63.x | Apache-2.0 |

### Rejected or deferred

- **Next.js:** needs a server or edge runtime for most of its value, and we need neither for v1. Astro gives zero-JS static pages by default, which helps LCP. Revisit only if we need server-side payment verification on the same host. A small serverless function on the static host can also do that.
- **Plain Vite SPA:** viable, but it gives worse first paint and SEO for the landing and gallery, and we would rebuild routing by hand.
- **p5.js in production:** LGPL-2.1, about 1 MB, and global-state ergonomics. Keep it to `algorithmic-art` exploration sketches only.
- **Lenis smooth scroll:** counts as scroll hijacking under the spec. Native scroll + ScrollTrigger is the default.
- **React Three Fiber:** adds a reconciler for one scene. Use plain Three.js with imperative lifecycle management.
- **Preact instead of React:** smaller, but the official GSAP-React and Vercel React skills target React. Revisit if the Studio bundle is too heavy.
- **Tailwind:** not needed. Use CSS custom properties for tokens plus scoped Astro styles.

### GSAP license note

Since 2025, GSAP and all its plugins are free for commercial use under GreenSock's Standard "no charge" license ([Webflow announcement](https://webflow.com/blog/gsap-becomes-free)). The license is not OSI open source and has restrictions. GreenSock's licensing page historically required a Business license when *multiple customers are charged for something built with GSAP*. We charge customers for artwork, not for software built with GSAP, but **the owner should read the current license text before launch** (https://gsap.com/standard-license). If it is ambiguous, the CSS/WAAPI fallback for motion is feasible.

## Module layout (planned)

```
src/
  engine/            # pure TS: no DOM, framework or UI imports. Runs in Worker and Node.
    config.ts        # canonical ImprintConfig schema, versioning, serialize/parse, hash
    prng.ts          # sfc32 + seed derivation (cyrb128 / FNV for text and dates)
    noise.ts         # simplex 2D/3D
    features/        # audio feature vector: envelope, spectral bands, onsets/tempo, silence
    families/
      contour/       # (A) flow-field / contour linework  → Canvas2D + SVG
      spectral/      # (B) spectral particle sculpture   → WebGL (Three.js)
      harmonic/      # (C) radial harmonic engraving     → Canvas2D + SVG
    palettes.ts
  render/            # adapters: canvas2d, svg, three; tiled export
  workers/           # audio.worker.ts, render.worker.ts
  studio/            # React island: controls, undo stack, sheets
  scenes/            # landing transformation scene (Three.js + GSAP)
  pages/             # Astro pages: index, gallery, studio, review, about, privacy, help
  styles/            # tokens.css (colors, type scale, spacing, motion)
tests/
  engine/            # Vitest: golden-config determinism, feature extraction fixtures
  e2e/               # Playwright: flows, a11y, reduced motion, export dimensions
tools/
```

## Canonical configuration

```ts
interface ImprintConfig {
  v: 1;                      // schema version
  algorithm: 'contour@1' | 'spectral@1' | 'harmonic@1';
  seed: string;              // e.g. derived hash, or user-chosen
  source: { kind: 'audio' | 'date' | 'text'; label?: string };  // no raw data
  features: number[];        // fixed-length, quantized (e.g. 3 decimals) feature vector
  palette: string;           // palette id
  params: Record<string, number | string | boolean>;  // style, density, flow, type, layout
  format: { aspect: '4:5' | '1:1' | '2:3' | ...; };
}
```

- Serialize with stable key order and quantized numbers. Hash the result to get the artwork ID.
- Features are quantized so that decoding differences between browsers don't change the art. **This needs verification in Phase 2:** decoders can differ slightly across browsers, and quantization reduces that drift but does not guarantee identical features.
- The engine never sees raw audio after feature extraction. Raw `AudioBuffer`s are released after analysis.

## Audio pipeline (Phase 2)

1. Accept the file (size cap to be decided, e.g. 50 MB and 10 min) or a recording. `decodeAudioData`. A decode failure produces a readable, specific error.
2. Downmix to mono and resample to a fixed analysis rate (e.g. 22 050 Hz) through an `OfflineAudioContext` for consistency.
3. In a Worker, with cancellable progress: RMS envelope (N buckets), log-spaced spectral bands (e.g. 24), spectral centroid/flux, onset density and a tempo estimate where confident, and a silence ratio.
4. Edge cases: near-silence → a "quiet" mapping, not a crash. Under 1 s → warn and use the envelope only. Long input → sample windows.
5. Feature → geometry mapping is documented per family and shown to the user ("the loud passage at 0:42 became this ridge").

## Export (Phase 5)

- Preview: on-screen resolution, free, watermark-free or watermarked (an owner decision).
- High-res: tiled render into an `OffscreenCanvas` in a Worker. Cap the canvas area per device (iOS Safari has strict canvas memory limits; verify on device). Stitch tiles by streaming them into a PNG encoder, or into a single canvas where memory allows.
- Print sizes: 300 DPI at e.g. 8×10 in (2400×3000 px), 12×16 in (3600×4800 px), 18×24 in (5400×7200 px). Larger sizes require tiling and SVG where possible.
- The paid tier needs real server-side fulfillment (see the roadmap, Phase 5). Client-side gating is not security.

## Hosting

Any static host. Candidates: Cloudflare Pages, Netlify, Vercel, GitHub Pages. Pick it in Phase 5 together with the payment provider, because some combinations simplify webhook verification. Fees vary, so verify current pricing then.

## Dependency register (Phase 1, installed 2026-12-11)

| Package | Version | Why | License |
|---|---|---|---|
| astro | 7.5 | Static site, pages and islands | MIT |
| @astrojs/react, react, react-dom | 7.1.10 / 19.3.1 | The one React island (creative-lab explorer; Studio in Phase 2) | MIT |
| three | 0.187 | MATTER renderer, transformation particles, sculpture viewer (lazy-loaded) | MIT |
| gsap (+ ScrollTrigger) | 3.15.1 | Hero entrances and the scroll-scrubbed transformation | GSAP Standard "no charge" license (see note above) |
| vitest | 5.1.2 | Engine tests (dev only) | MIT |
| @playwright/test | 1.63.0 | Browser QA (dev only), matched to the preinstalled browsers | Apache-2.0 |
| typescript, @types/* | 7.0.2 | Types (dev only) | Apache-2.0 / MIT |

No audio, analysis, noise or random-number library was added: FFT, feature extraction, PRNG and simplex noise are our own code in `src/engine/`.

## Font and asset register

| Asset | Source | License | Used in |
|---|---|---|---|
| Newsreader (variable, incl. italic) | @fontsource-variable/newsreader | SIL OFL 1.1 | Direction A, creative lab |
| Hanken Grotesk (variable) | @fontsource-variable/hanken-grotesk | SIL OFL 1.1 | Direction A |
| Instrument Serif (400, 400 italic) | @fontsource/instrument-serif | SIL OFL 1.1 | Direction B, transformation |
| Instrument Sans (variable) | @fontsource-variable/instrument-sans | SIL OFL 1.1 | Direction B, transformation; contact-sheet labels (TTF from the vendored canvas-design skill) |
| Bricolage Grotesque (variable) | @fontsource-variable/bricolage-grotesque | SIL OFL 1.1 | Direction C |
| Geist (variable) | @fontsource-variable/geist | SIL OFL 1.1 | Direction C, creative lab |
| Test audio `public/audio/*.wav` | Generated by `tools/make-test-audio.ts` | Our own synthetic output | All prototypes |
| Artwork images `public/art`, `public/lab` | Rendered by our engines (`tools/render-*.mjs`) | Our own output | All prototypes |

No stock photographs, third-party images, icons or audio are used.

## Phase 1.5 additions (2026-12-11)

No new dependencies.

- `src/engine/raster.ts`: our own ink rasterizer (about 200 lines). Strands deposit absorbance into a float buffer per colour channel; it is tone-mapped like translucent pigment (Beer–Lambert in linear light) on light grounds and like light on dark grounds. It renders in horizontal bands, so a 4800 × 6000 print file needs about 60 MB of buffer, not 350 MB. It is pure TypeScript and runs in Node, a Worker and the main thread.
- `src/engine/families/flow2.ts` (`flow@2`): the strand geometry. `flow.ts` (`flow@1`) is kept for the older prototype pages and comparisons.
- `src/workers/flow.worker.ts` with `src/scripts/flow-client.ts`: FLOW generation and rasterization off the main thread, plus the transformation's data (strand midpoints, a time map, the spine).
- `matter@2`: the MATTER generator changed in place. No orders exist yet, so old `matter@1` configs were not preserved; before launch, each algorithm version must stay renderable.
- `src/pages/index.astro` and `src/components/Signature.astro`: the unified landing prototype and its signature sequence (three.js, lazy, with still frames as the fallback).

## Phase 1.75 planned changes (proposed, not implemented)

No new dependencies are planned. Details are in `docs/phase-1.75-repositioning.md` §8.

- **Config:** add `source` (`file` | `mic` | `demo` | `composed`, with duration and an optional segment; no raw data) and `format` (preset, aspect, safe zones) to `ImprintConfig`. Both are part of the canonical serialization and the artwork ID. If safe-zone composition changes geometry, it ships as `flow@3` and `flow@2` stays renderable.
- **Inputs:** `src/scripts/listen.ts` (microphone via `getUserMedia` with echo cancellation, noise suppression and auto gain off, then an `AudioWorklet` for PCM; no `MediaRecorder` and no file); `src/engine/features/compose.ts` (pure, non-audio feature vectors, always labelled `composed`); `decode.ts` cap raised from 180 s to about 10 min, plus a segment picker (iOS memory to be measured).
- **Export:** `src/engine/png.ts`, our own streaming PNG encoder over the banded rasterizer using the platform `CompressionStream('deflate')`, CRC32 and a pHYs chunk. Posters up to 7200 × 10800 px without a full-size canvas.
- **Sharing:** `src/engine/recipe.ts` puts quantized, deflated features plus params in the URL fragment (`#r=`), which browsers don't send to servers. Web Share Level 2 for image files where supported.
- **Studio:** `src/components/Studio.tsx` (the React island stack already approved) on `src/pages/studio.astro`, reusing `flow-client.ts` and the Worker.
- **Rejected input sources:** streaming-service APIs, tab/system audio capture of streaming players, song-recognition APIs, downloads from streaming or video sites (see the repositioning doc §3).

## Phase 2A additions (2026-12-11, implemented)

**No new dependencies.** Everything below uses platform APIs (`CompressionStream`, Web Workers, Web Audio, `AudioWorklet`, Canvas 2D) and our own code.

| Module | Role |
|---|---|
| `src/engine/config.ts` | `source` (provenance: `composed`, `file`, `mic`, `demo`) and `format` are optional fields of `ImprintConfig`, inside the canonical serialization and the artwork ID. Phase 1–1.5 lab configs omit them and keep their IDs. |
| `src/engine/families/flow2.ts` | New optional params `gesture` (`auto`/`sweep`/`wave`/`arc`) and `bend`. The seeded draws always happen, so `auto` (or omitting it) reproduces existing `flow@2` configs exactly (unit test). Studio configs stay `flow@2`. |
| `src/engine/studio/moods.ts` | `composeFeatures(mood, seed)`: a pure, versioned (`composeVersion: 1`) feature vector for six moods. Never measured from audio; always paired with `source.kind = 'composed'`. |
| `src/engine/studio/formats.ts` | Five output formats with pixel sizes, composition regions (recompose, don't crop) and safe zones. |
| `src/engine/studio/project.ts` | The Studio project model, `toConfig`, `sanitizeProject`, feature quantization (1/255) and recipe links (`#r=r1.…`, deflate-raw + base64url; settings and quantized features only, never audio, titles, dates or inscriptions). |
| `src/engine/png.ts`, `src/engine/export.ts` | Streaming PNG encoder (Up filter, sRGB, pHYs for 300 ppi) fed by the banded ink rasterizer; overlay patches (plate, mark) composited per band. |
| `src/workers/studio.worker.ts` | Preview renders, exports and audio analysis off the main thread. |
| `src/studio/*` | Main-thread helpers: worker client with latest-only scheduling, audio decode/segment/playback/microphone, plate and mark drawing (shared by preview and export). |
| `src/components/Studio.tsx`, `src/pages/studio.astro`, `src/styles/studio.css` | The Studio island (`client:only="react"`). |

Storage: one `localStorage` key, `imprint.studio.project.v1`, holding the project (choices, plate text and, for sound pieces, the ~1,700 derived numbers). Never audio.

## Phase 2B additions (2026-12-11, implemented)

**No new runtime dependencies.** three.js (already a dependency) is now also lazy-loaded by the Studio for the Matter medium. One vendored skill was added: Impeccable (Apache-2.0, `.claude/skills-lock.json`); its binary launcher was not run.

| Module | Role |
|---|---|
| `src/engine/studio/moods.ts` | `composeFeatures(mood, seed, personal?)`. With no personal input it returns exactly the Phase 2A vector, so existing pieces keep their IDs (unit test). Fixed rules: date digits (day, month, year) become the envelope's swells; each letter of a word (a–z) is one note, low to high, laid along the piece in order; intensity scales loudness and the number of accents. |
| `src/engine/studio/project.ts` | `medium` (`flow`, `echo`, `matter`), `personal` (intensity, date, words) and `words` (optional wallpaper inscription) on the project. `toConfig` maps the same controls onto each medium; `roomForWords` moves the composition clear of an inscription. Recipe links keep the medium and the personal inputs (they shape the piece) but never the inscription text. |
| `src/engine/studio/score.ts` | The visible "score": what each input became, as values plus a one-sentence rule. |
| `src/engine/png.ts` | iTXt chunks: exports record Title, Description (provenance), Comment (ID, algorithm, size) and Software. |
| `src/render/echo-sheet.ts` | Echo drawn in bands with Canvas 2D (`OffscreenCanvas` in the Worker), so posters export without a full-size canvas. |
| `src/studio/matter-view.ts` | Matter in the Studio: WebGL on the main thread (three.js loaded on demand), rendered in 1024-px tiles with `camera.setViewOffset` and streamed in 512-row bands. Each band sets its own scene because previews share the renderer. Falls back with a clear message when WebGL is unavailable. |
| `src/studio/plate.ts` | Wallpaper inscriptions (placement per format, clear of clocks and docks), poster plate, social mark, the 1080×1350 share card. |
| `src/scripts/exhibit.ts` | Landing exhibition: one input drawn by all three mediums, live, on the visitor's device. |
| `src/pages/dev/studio-render.astro`, `tools/render-2b.mjs` | Renders the landing's example images (`public/art3/`) through the same code path as the Studio. |
| `tools/qa-studio.mjs`, `tools/vitals.mjs` | Browser QA of the full journey; lab LCP/CLS/long-task measurement. |

**Privacy follow-up (P2/P3).** `Source` (composed) records `inputs: ('date' | 'word')[]` instead of the values. `Project.sealed` holds the quantized derived features of a piece opened from a private link. `encodeRecipe(p, { includePersonal })` defaults to sealing. `provenanceLabel(p, demo, { private: true })` names only the kinds of input, for files and cards.

## Phase 2C planned changes (2026-12-11, approved, not implemented)

Imprint 2.0's universal input layer is designed in `docs/universal-input-architecture.md`. In short: versioned adapters (`text@1`, `image@1`, `audio@1`, `data@1`, `file@1`; `pdf@1` deferred) in `src/engine/inputs/` run in the Worker and return quantized descriptors; `map@1` turns them into the existing feature shape plus structural choices (Flow gesture and style, Echo layout, Matter form, palette tendency); `mix@1` combines up to four inputs by role. `Source` gains a `kind: 'input'` variant that records kinds, adapters and roles only. The three families are unchanged; a `flow@3` is proposed only if the Phase 3A differentiation gate fails.

- **No new runtime dependency in Phase 3A** (own CSV parser, own text segmentation for determinism, `createImageBitmap` and `OffscreenCanvas` for images, Web Crypto for digests).
- **Proposed later dependency:** Mozilla pdf.js (Apache-2.0) for PDF text, in its own Worker with `isEvalSupported: false` (CVE-2024-4367), text extraction only. It needs a security review and owner approval before it's added here.
- **Storage (Phase 4A):** IndexedDB through a small wrapper of our own; configs, settings and thumbnails only; originals only by explicit choice. See `docs/retention-and-monetization.md`.
- **Agent tooling:** `AGENTS.md` and `.agents/skills/` (directory symlinks to `.claude/skills/`) for Codex. See `docs/agent-compatibility.md`.
- **Sharing (P4):** image-only by default; explicit recipe sharing with leakage disclosure and coarsened sensitive features. **Payments (R6):** if a paid offer must be enforced, entitlements are verified server-side; client checks are never security.

### Phase 3A lab corpus rights

- [The Earth seen from Apollo 17](https://commons.wikimedia.org/wiki/File:The_Earth_seen_from_Apollo_17.jpg), NASA / Apollo 17 crew, December 1972. Public domain in the United States, credited in the lab. A [960 px JPEG](https://upload.wikimedia.org/wikipedia/commons/thumb/9/97/The_Earth_seen_from_Apollo_17.jpg/960px-The_Earth_seen_from_Apollo_17.jpg) is bundled at `public/lab/apollo17.jpg`. The lab never fetches this asset from a third party.
- `public/audio/piano.wav` is the existing Imprint synthetic piano recording generated by `tools/make-test-audio.ts`. The other texts, drawings, series and binary patterns are original fixtures generated in `src/data/universal-corpus.ts`. The six mood controls reuse the project's composed defaults.

### Phase 3A.1 additions (2026-12-13)

No runtime or development dependencies were added. Fixture generation used ffmpeg and Pillow already present in the build container. Neither is a project dependency.

**Photographs** (`public/lab/photos/`, corpus image10–image17) and **held-out blind photographs** (`docs/phase-3a.1/blind-facilitator/inputs/`) come from the scikit-image 0.26.0 sample data (`skimage/data`, downloaded from PyPI). Licences as documented in scikit-image's `_fetchers.py`. All were re-encoded as JPEG, and the larger ones were downsized to 640 px.

| File | Subject | Licence and credit |
|---|---|---|
| astronaut.jpg | Eileen Collins, studio portrait | Public domain, NASA |
| chelsea.jpg | Cat indoors | CC0, Stefan van der Walt |
| coins.jpg | Greek coins from Pompeii | No known copyright restrictions, Brooklyn Museum |
| hubble.jpg | Hubble eXtreme Deep Field | Public domain, NASA |
| retina.jpg | Fundus photograph | CC0, Wikimedia Commons (WikiJournal of Medicine, as cited by scikit-image) |
| brick.jpg, gravel.jpg | Surface textures | CC0, CC0Textures |
| grass.jpg | Grass texture | CC0, linolafett (DeviantArt) |
| rocket.jpg (blind) | DSCOVR launch on Falcon 9 | Public domain, SpaceX |
| coffee.jpg (blind) | Coffee cup | CC0, Rachel Michetti (Pikolo Espresso Bar) |
| camera.jpg (blind) | Person with a camera | CC0, Lav Varshney |

These are small (≤ 1411 px) research images, adequate for 256 px analysis. They are not phone photographs. Real camera files at 12–50 MP were represented only by upscaled file-backed copies in the memory tests.

**Compressed-format fixtures** (`public/lab/files/`, corpus file10–file17) are written by `tools/compressed-fixtures.mjs` from Imprint-authored text and data, a synthetic gradient, the CC0 brick photo and a generated tone. **Audio header fixtures** (`tests/fixtures/audio/`) are three-second tones generated with ffmpeg. **Blind inputs** other than the photographs (letters, lists, CSVs, archive, bitmap, pulse) are authored for Imprint.

**Decode safety.** `src/engine/inputs/audio-header.ts` reads declared length, channels and rate (WAV, FLAC, MP3, Ogg, WebM, MP4) before decoding and plans a whole-file or prefix decode against a calculated budget. The image worker checks header dimensions against device-class caps and uses WebCodecs `ImageDecoder` with `desiredWidth` for JPEGs above 24 MP where the browser actually honours it (probed). Measurements and limits: [Phase 3A.1 report](phase-3a.1-report.md).

### Phase 3A lab integration decision

The existing 96 × 16 drive can carry the ordered field. Echo already accepts layout and Matter accepts form. Flow's buildSpine draws its direction exclusively from the seed, so identical axis readings could produce perpendicular gestures. Preserve the RNG draw and add one optional direction parameter in radians for mapped projects, leaving legacy calls and seed streams intact. This constrains orientation while retaining seed variation in bends and fibres. It cannot trace an arbitrary curve. Use the existing engines before considering a new spine algorithm. Store four contrast-adjusted ink colours in a validated inks@1 parameter and retain the named ground. No runtime dependencies added.

Use a one-shot inline worker for each analysis. Immediate termination handles non-yielding calculations. Native Web Audio decode remains in the window, with mono PCM transferred to the worker. Render jobs continue through the existing Studio worker and tiled Three.js renderer. The Matter cache now compares the whole drive because a fixed seed and identical opening samples can hide a changed texture. The input project is already derived-only. Universal projects reject both directions of the existing recipe codec to keep the P4 disclosure gate closed. See [implementation details](phase-3a-report.md).

Development-only dependency `@types/node` 26.6.11 (MIT, plus transitive `undici-types` under MIT) provides declarations for Node tools and tests. Without these declarations the existing Buffer, process and node:* imports blocked a clean project-wide TypeScript check.
