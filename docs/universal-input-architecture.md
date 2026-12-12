# Universal input architecture

**Status: approved by the founder (Phase 2C, 2026-12-11), including role-based Fusion (`mix@1`) and structural differentiation testing.** The [Phase 3A implementation report](phase-3a-report.md) records the lab implementation, differences from this design and measured results. Performance figures marked *target* are budgets, not measurements.

## 1. Goal and principles

Any input a person brings (text, an image, audio, numbers, a PDF's text, or any file at all) becomes a beautiful, distinctive, reproducible artwork in Flow, Echo and Matter, on their device.

1. **Statistics, not meaning.** Adapters measure structure: rhythm, distribution, repetition, contrast, trend, entropy. They do not infer topic, emotion or identity. The product never claims they do.
2. **Different inputs must look different.** This is measured (§10), not assumed.
3. **The config is the artwork.** The canonical config stores the *derived, quantized features*, never the input. An artwork therefore reproduces forever, even after an adapter changes, and no raw input is added to the config. Derived features can reveal source information (§6.1).
4. **Local and contained.** Everything runs in a Worker in the browser. Uploaded bytes are data: never executed, never rendered as live HTML or SVG.
5. **Reuse first.** The three families keep consuming today's feature shape, so `flow@2`, `echo@1` and `matter@2` render new inputs without a rewrite.

## 2. Pipeline

```
input (text | File | recording | example)
   │  detect (magic bytes, MIME, extension, size) → route or refuse
   ▼
ADAPTER  (Worker, versioned: text@1, image@1, audio@1, data@1, file@1, pdf@1 later)
   │  → Descriptors: named, documented, quantized statistics + series; no content
   ▼
MAPPING  (versioned: map@1)  descriptors → Signal
   │  Signal = AudioFeatures-shaped drive  +  Structure hints
   ▼
COMBINE  (versioned: mix@1)  1..4 Signals with roles → one Signal
   ▼
toConfig(project)  → ImprintConfig { algorithmVersion, seed, features, palette, params, source, format }
   ▼
flow@2 / echo@1 / matter@2  (unchanged)  →  preview, export, share
```

### 2.1 The shared artistic representation (`Signal`)

`Signal = { drive: AudioFeatures; structure: Structure; seed: string; explain: Reading[] }`

- **`drive`** keeps the exact shape the engines already read: a 96-step `envelope`, a 96×16 `spectro` field, 16 `bands`, `onsets`, and scalars (`loudness`, `dynamics`, `centroid`, `flatness`, `flux`, `tempo`, `silence`, `pitch`). For non-audio inputs these are **renamed in the documentation** and never called "sound": `envelope` is the *intensity line*, `spectro` is the *texture field*, `onsets` are *events*, `flux` is *change*, `flatness` is *noise*, `centroid` is *brightness*.
- **`structure`** holds the choices that decide the composition's architecture, so inputs don't converge on one sweep:
  - `gesture` (Flow): `sweep` | `wave` | `arc`
  - `style` (Flow): `silk` | `tress` | `vapour`
  - `layout` (Echo): `orbit` | `score`
  - `form` (Matter): `ribbon` | `ring` | `stone` | `vessel`
  - `palette` tendency (a palette id, or derived colours for images, see §4.2)
  - `texture`, `movement` and `air` starting values for the existing Studio controls
  All of these already exist as engine parameters; Phase 3A only chooses them from data.
- **`seed`** comes from a SHA-256 of the *descriptors* (not the raw input), so two identical inputs give the same seed and the seed reveals nothing new.
- **`explain`** is a list of honest readings for the Discover step, made from the mapping, e.g. "24 sentences → 24 swells", "the longest sentence (41 words) is the widest part", "68% of the image is in shadow → the deep inks dominate".

### 2.2 If the existing shape is not enough

If the Phase 3A differentiation gate (§10) fails with structure hints alone, the next step is a new engine version, e.g. `flow@3`, which can take a spine path or a colour field from the Signal: an image's principal axis, or a data series' actual curve. `flow@2` stays renderable for every saved config. This is a decision for after the gate, not before.

## 3. Adapters

Every adapter is a pure function `(bytes | string, limits, signal) → Descriptors`, deterministic, with no DOM access except `OffscreenCanvas` / `createImageBitmap` in the image adapter. Every adapter returns `{ adapter: 'text@1', kind, descriptors, warnings }`. All values are quantized to 1/255 before mapping, so floating-point differences between browsers rarely change a config.

### 3.1 Text (`text@1`): short and long

Segmentation uses **our own rule-based splitter** (sentence end `.!?…。！？` plus line breaks; words are runs of letters and digits in any script), not `Intl.Segmenter`. Its results vary with the browser's ICU version, which would break determinism. Unicode NFC first; emoji are counted as a class of their own.

| Descriptor | Definition |
|---|---|
| `sentenceLengths[96]` | Words per sentence, in order, resampled to 96 steps (nearest-neighbour for fewer than 96 sentences, so each sentence keeps its own swell) |
| `paragraphBreaks` | Positions 0..1 of paragraph or stanza breaks |
| `lineRegularity` | 1 − coefficient of variation of line lengths (poems and lists score high) |
| `punctuation[8]` | Share of `, . ! ? ; : — …` and quotes, per 100 characters |
| `charClasses[16]` | Distribution across 16 classes: vowels, consonant groups by letter frequency rank, digits, whitespace, punctuation, emoji, other scripts |
| `letterField[96×16]` | The class distribution within each of 96 equal slices of the text: how the texture changes as you read |
| `lexicalDiversity` | MATTR (moving-average type-token ratio, window 50), stable across lengths |
| `repetition` | 1 − (deflate-compressed size ÷ raw size), plus the top repeated n-gram's count |
| `wordLengthMean`, `wordLengthSpread` | Characters per word |
| `questionShare`, `exclaimShare` | Sentences ending in ? or ! |
| `length` | Characters, words, sentences (scaled with a log) |

**Edge cases:** one character or one word (falls back to the word-notes mapping already used for names in Phase 2B, so "a" and "Rosa" still make a considered piece); repeated characters (`aaaa…`: repetition near 1, which gives a deliberately minimal, regular piece); no letters (punctuation and digits only, mapped as such); very long text (capped, §7).

### 3.2 Images and photographs (`image@1`)

Decoded with `createImageBitmap` in the Worker, after the dimensions are read from the file header and checked (§7). Downscaled to at most 256 px on the long side; all statistics come from that copy. EXIF is never read except the orientation the browser applies; GPS and camera data are never touched or stored.

| Descriptor | Definition |
|---|---|
| `palette[5]` | k-means (k=5, deterministic initialisation) in OKLab, with each cluster's share |
| `lightness` | Mean and spread of OKLab L; `shadowShare`, `highlightShare` |
| `contrast` | RMS contrast of L |
| `saturation` | Mean chroma |
| `edgeDensity` | Share of pixels with Sobel magnitude above an adaptive threshold |
| `orientation[16]` | Histogram of edge orientations, 16 bins, weighted by magnitude |
| `dominantAxis` | Angle and strength of the orientation peak |
| `balance` | Centre of visual mass (L × edge weight) as (x, y); left/right and top/bottom asymmetry |
| `field[96×16]` | 96 vertical strips (reading left to right) × 16 rows of edge energy: the image's structure as a field |
| `columnEnergy[96]` | Edge energy per strip: the intensity line |
| `uniformity` | 1 − normalised entropy of the L histogram |

**Edge cases:** a uniform image (all one colour: zero edges, so a calm, single-colour piece in its own colour); noise (edges everywhere with no dominant axis: dense, scattered texture); transparent PNG (composited on the palette's paper); animated GIF or WebP (first frame only, and the label says so); tiny images (upscaled statistics are fine, with a warning if under 32 px).

### 3.3 Audio (`audio@1`)

A thin wrapper around the existing `analyzeSamples` (`src/engine/features/analyze.ts`), unchanged. Its output already is the `drive`. The mapping adds only structure hints (tempo and pulse → Echo `score` or `orbit`; tonal against noisy → Flow `silk` or `vapour`). Existing audio configs keep their exact IDs because they don't go through the mapping at all.

### 3.4 Numerical data and CSV (`data@1`)

Our own CSV parser (RFC 4180 quotes, comma, semicolon or tab delimiter detected from the first lines, about 120 lines of code, no dependency). Also accepts a pasted column of numbers and JSON arrays of numbers. Numeric columns are detected (≥ 80% parse as numbers, after removing thousands separators). Dates in the first column are used only for ordering.

| Descriptor | Definition |
|---|---|
| `series[96]` | The primary column (the first numeric column, or the one with the most variance), min–max normalised and resampled to 96 steps |
| `trend` | Theil–Sen slope, normalised; `trendStrength` = |Spearman ρ| with the row index |
| `variability` | Coefficient of variation (robust: MAD ÷ median) |
| `distribution[16]` | Histogram of the primary column; `skew`, `kurtosis` |
| `periodicity` | Strongest autocorrelation peak (lag and strength) |
| `smoothness` | Lag-1 autocorrelation |
| `outliers` | Positions of points beyond 3.5 robust z-scores (become events) |
| `columns[≤16]` | Per numeric column: normalised series, building a 96×16 field |
| `correlation` | Mean absolute pairwise correlation between columns (structure, not causation) |
| `missingShare` | Share of empty or non-numeric cells |

**Edge cases:** constant data (zero variance: a deliberate, perfectly still line, with "this column never changes" in the readings); a single value; all missing; mixed types; 1 row or 1 column.

### 3.5 Arbitrary files: digital fingerprint (`file@1`)

Any file, read as bytes only, in 1 MB chunks, up to a cap (§7). Always labelled **"Digital fingerprint · made from the file's bytes · no meaning read"**.

| Descriptor | Definition |
|---|---|
| `entropy[96]` | Shannon entropy (bits per byte ÷ 8) in 96 equal windows across the file |
| `byteField[96×16]` | Histogram of high nibbles (16 bins) per window |
| `byteHistogram[16]` | Over the whole file |
| `runs` | Share of bytes inside runs of ≥ 8 identical bytes (padding, blank regions) |
| `repeats` | Share of 64-byte blocks whose hash was already seen (repeating structure) |
| `asciiShare` | Printable ASCII share (text-like files) |
| `magic` | Detected container type from the first bytes (PNG, ZIP, PDF and so on): shown to the person, used for nothing else |
| `digest` | SHA-256 of the scanned bytes plus the file size: the seed. Two different files almost never share it. |

**Honesty:** a hash is not understanding. A compressed file and an encrypted file both look like high-entropy noise. The readings say exactly that ("almost every byte value is equally likely, as in compressed or encrypted data").

### 3.6 PDF (`pdf@1`): deferred

Reliable PDF text extraction in the browser needs Mozilla's pdf.js (Apache-2.0, roughly 1 MB of Worker code). PDF parsing is a real attack surface: CVE-2024-4367 allowed arbitrary JavaScript in pdf.js before 4.2.67 when font evaluation was enabled. Recommended approach, **not in Phase 3A**:
- pdf.js ≥ the current patched release, in its own Worker, with `isEvalSupported: false`, no font rendering, no annotation layer, no links, and text extraction only (`getTextContent`);
- page and size caps (§7); the extracted text then goes to `text@1`, with the label "text extracted from a PDF";
- a dependency review recorded in `docs/architecture.md` before adding it.
Until then a PDF can be transformed with the fingerprint mode, clearly labelled.

## 4. Mappings (`map@1`)

Each mapping is a short table of rules. The same tables generate the Discover readings, so what we tell people is exactly what the code does. The Phase 2B composed mappings (date digits → swells, letters → notes, intensity → loudness) remain as `compose@1`, unchanged.

### 4.1 Text

| Feature | → Drive | → Structure |
|---|---|---|
| Sentence lengths in order | `envelope` (each sentence a swell; long sentences widen the current) | |
| Paragraph or stanza breaks | `onsets` (vortices in Flow, accents in Echo, creases in Matter) | many evenly spaced breaks → Echo `score` |
| Letter-class field | `spectro` (where the strands sit across the current) | |
| Lexical diversity | `flux` (varied vocabulary frays the strands) | high → `vapour`; low → `silk` |
| Repetition | `flatness` inverse; `tempo` from the repeat period | strong repetition → Flow `wave`, Matter `ring` |
| Line regularity (poems, lists) | `tempoConfidence` | regular → Echo `score`; free prose → Echo `orbit` |
| Questions / exclamations | `pitch`, `centroid` (brighter, higher) | many → Flow `arc` |
| Punctuation density | `onsetRate`, `dynamics` | |
| Length | `loudness` (log), Flow density | very short → `air` high, `texture` low |

### 4.2 Image

| Feature | → Drive | → Structure |
|---|---|---|
| Column edge energy, left to right | `envelope` | |
| Edge field (strips × rows) | `spectro` | |
| Contrast | `dynamics` | |
| Edge density | `flux`, texture control | |
| Orientation spread (1 − peak strength) | `flatness` | strong single axis → Flow `sweep` aligned with it; even spread → `vapour`; radial composition → Echo `orbit`, Matter `vessel` |
| Lightness mean | `loudness` | dark image → dark paper palettes |
| Balance | | asymmetric → `arc` towards the heavy side; centred → Matter `stone` |
| Dominant colours | | an **image palette**: the 5 clusters mapped onto the palette's ink roles, lightness-adjusted for contrast with the paper. This needs a palette parameter that accepts derived colours: a palette id plus an optional `inks` param, and a versioned change in `palettes.ts`. |

### 4.3 Data

| Feature | → Drive | → Structure |
|---|---|---|
| Primary series | `envelope` (the actual curve, recognisably) | |
| Columns field | `spectro` | |
| Outliers | `onsets` | |
| Variability | `dynamics`, `flux` | |
| Trend | `centroid` drift across time | rising → `arc`; falling → `sweep` downward; flat → `wave` |
| Periodicity | `tempo`, `tempoConfidence` | periodic → Echo `score`, Matter `ring` |
| Distribution skew | `pitch` | |
| Constant | flat envelope, no onsets | still, `air` high, a single strand bundle |

### 4.4 File fingerprint

| Feature | → Drive | → Structure |
|---|---|---|
| Entropy per window | `envelope` | |
| Byte field | `spectro` | |
| Runs and repeats | `onsets` at their positions; `tempo` from the repeat period | high repetition → `ring`, `score` |
| Mean entropy | `flatness` | near-random → `vapour`, Matter `stone` |
| Digest | `seed` | |

### 4.5 Sensitivity requirement

For every adapter, Phase 3A tests that a *meaningful* change in the input changes the artwork *observably and in the expected direction*, for example:
- doubling the number of sentences doubles the swells;
- converting a photo to greyscale removes the image palette's chroma but keeps the composition;
- reversing a data series mirrors the envelope;
- appending zero bytes to a file adds a run near the end.
A trivial change (a trailing space or newline, re-saving the same CSV) should **not** change the artwork, because of normalisation.

## 5. Combining inputs (`mix@1`)

Averaging several Signals produces mud. Instead, each input gets a **role**, and each role owns part of the Signal:

| Role | Owns |
|---|---|
| **Line** (time) | `envelope`, `onsets` |
| **Texture** | `spectro`, `bands`, `flux`, `flatness` |
| **Colour** | palette tendency (an image's colours, a mood's palette) |
| **Structure** | gesture / layout / form choices |

- Default roles are assigned deterministically by input kind and order: the first text or audio input takes Line, an image takes Colour and Texture, data takes Line if there is no text, and fingerprints take Texture. People can swap roles later in the UI (Phase 3C).
- With two inputs competing for one role, they are blended per time step with a deterministic crossfade (first half / second half, or interleaved by the lower-variance input). It is never a plain mean.
- **Every input must have an effect:** a leave-one-out test removes each input in turn and requires the artwork ID to change and the pixel difference to exceed a threshold (§10).
- The combined config records only the kinds, roles and versions: `source: { kind: 'input', mix: 'mix@1', parts: [{ type: 'text', adapter: 'text@1', role: 'line' }, { type: 'image', adapter: 'image@1', role: 'colour' }] }`.
- At most 4 inputs in Phase 3A. Combining saved Imprints (collections) uses the same mechanism, because a saved Imprint already *is* a quantized Signal.

## 6. Config, versioning and provenance

- `Source` gains one variant: `{ kind: 'input'; parts: InputPart[]; map: 'map@1'; mix?: 'mix@1' }`, where `InputPart = { type: 'text' | 'image' | 'audio' | 'data' | 'file' | 'pdf'; adapter: string; role?: Role }`. No file names, no content, no digests in `source`.
- `features` hold the quantized `drive`, so every config is self-contained and private by default, like the sealed links from founder decision P2.
- Bumping an adapter or mapping version changes new pieces' IDs, never old ones. A saved piece can be **reinterpreted** by re-analysing a kept original with a newer adapter. This is a retention feature, and the piece is then labelled as a new version.
- **Provenance labels** (examples): "From text · 214 words · statistical reading, no meaning inferred"; "From an image · colours and structure"; "From data · 1 column, 365 rows"; "Digital fingerprint · a 2.3 MB file · no meaning read"; "Combined · text + image". Audio and composed labels are unchanged.
- PNG metadata follows P3 and P4: kinds and sizes only, never content, file names or digests.

### 6.1 Sharing and derived-feature privacy (decision P4)

Derived features are not anonymous. Short text, names and dates can be guessed; a data series is its resampled curve; an image field keeps a coarse silhouette; a fingerprint's entropy profile can confirm a known file. Therefore:
- **Default share = image only** (no recipe, no features).
- **Recipe sharing is explicit** and the dialog states, per input kind, what the recipe could reveal.
- In shared recipes, sensitive features are **coarsened or omitted** where appropriate (for example a lower-resolution data series or image field). A coarsened recipe is a distinct, labelled config that reproduces exactly *itself*; it does not have to match the private original.
- Never call sealing, hashing or feature extraction encryption or anonymization. The artwork itself may reveal aspects of its source.
- Exports carry no private source metadata by default; raw originals are kept only with explicit consent.

## 7. Safety, limits and failure

| Rule | Limit or behaviour |
|---|---|
| Text paste or file | 1,000,000 characters analysed (longer text: the first 1 M, with a notice). `.txt`, `.md`, `.csv` and similar read as UTF-8 with replacement characters, never as HTML. |
| Image | ≤ 40 MB file and ≤ 50 megapixels, read from the PNG, JPEG, WebP or GIF header **before** decoding (decompression-bomb guard). HEIC only where the browser decodes it natively. **SVG is not decoded as an image:** it is treated as text or a fingerprint, because SVG can carry scripts. |
| CSV / data | ≤ 20 MB, ≤ 200,000 rows, ≤ 64 columns read (first 16 numeric columns used). |
| Fingerprint | Any size accepted; at most 256 MB read: the first and last 64 MB plus 128 evenly spaced 1 MB samples beyond that, as documented in the reading. |
| Audio | Existing limits (Phase 2A). |
| Never executed | Files are read only through `Blob.arrayBuffer()` / `Blob.slice()` / `text()`. No `innerHTML`, `eval`, `new Function`, `<iframe>`, `<object>` or `<img src=blob:>` of untrusted SVG or HTML. Text shown back to the person goes through `textContent` only. |
| Detection | Magic bytes first, then MIME, then extension. A mismatch (a `.jpg` that is a ZIP) is routed by its bytes and noted. |
| Cancellation | Every adapter checks an abort flag between chunks. Cancelling terminates the Worker if a step doesn't yield within 250 ms. |
| Graceful failure | Typed errors (`too-large`, `unsupported`, `empty`, `corrupt`, `cancelled`) with plain-language messages and a "try it as a digital fingerprint" fallback for unsupported types. |
| Memory | Chunked reading; images downscaled immediately and the bitmap closed; buffers transferred, not copied; the raw input dropped after analysis unless the person chose to keep it locally. Target peak under 200 MB for the largest allowed inputs, to be measured in 3A. |
| Network | None. QA asserts no request leaves the origin during analysis. |

## 8. Performance targets (unmeasured; Phase 3A must measure on this container and one mid-range phone)

| Input | Target analysis time |
|---|---|
| 1,000-word text | < 50 ms |
| 1 M-character text | < 1 s |
| 12 MP photo | < 600 ms (decode dominates) |
| 50,000-row CSV | < 400 ms |
| 100 MB file fingerprint | < 2 s |
| Combining 4 inputs | < 20 ms |

Rendering times are unchanged from Phase 2B (the engines are untouched).

## 9. Reuse and new work

**Reused unchanged:** all three families; `raster.ts`, `png.ts`, `export.ts`; `analyze.ts`; the Worker protocol and the `Latest` scheduler; recipe links, sealing and quantization (`project.ts`); provenance in the artwork ID; formats and safe zones; plate and overlay; Matter tiling; the no-WebGL fallback; the Phase 2B tests and QA tools.

**New engineering requirements:**
1. `src/engine/inputs/` (no DOM): `detect.ts`, `text.ts`, `image-stats.ts` (pure statistics on an RGBA buffer), `data.ts` (CSV parser and statistics), `fingerprint.ts`, `mapping.ts`, `mix.ts`, `readings.ts`.
2. Worker message types `analyze-input` (with transfer, progress and cancel).
3. A `Source` variant and `Project.inputs` (derived only), `sanitizeProject` support, and recipe sealing for inputs.
4. A palette that accepts derived inks (a versioned palette change).
5. Creative-lab review page and a test corpus (original or synthetic material only).
6. A differentiation metric tool (`tools/differentiation.mjs`).
7. Later: the IndexedDB collection store (see `docs/retention-and-monetization.md`), and pdf.js behind review.

No new runtime dependency is needed for Phase 3A.

## 10. Phase 3A acceptance criteria

Artistic quality, input fidelity, structural differentiation and performance are evaluated **independently**; passing one never compensates for failing another. Structural metrics must not be optimized at the expense of beautiful artwork. Use the existing engines and creative skills (`algorithmic-art`, `canvas-design`) wherever possible; avoid rewrites.

**Structural differentiation** is measured on palette-neutral renders (each piece re-rendered with one fixed neutral palette): a 16×16 ink-coverage map, the edge-orientation histogram, the centre and spread of visual mass, and engine geometry (Flow spine path and curvature, vortex and strand counts; Echo layout and ring use; Matter form and creases). The baseline is **seed-only variation** of the same input; differences between inputs must clearly exceed it, and palette swaps must barely move the metric.

1. **Determinism:** the same input gives the same config and artwork ID across 3 runs and across Worker and Node; snapshot tests for each adapter.
2. **Backward compatibility:** every Phase 2B test passes, and the IDs of existing audio, mood, word and date pieces are unchanged.
3. **Sensitivity:** the §4.5 cases pass, and trivial changes leave the ID unchanged.
4. **Differentiation (the gate):** on a corpus of at least 40 inputs (10 each of text, image, data and fingerprint, plus 6 moods), the structural distance above, between inputs of the same kind and between kinds, exceeds the seed-only baseline; between-kind medians exceed within-kind medians. **Blind matching** (the founder matches 6 renders to 6 inputs well above chance) is used where the input–artwork relationship is reasonably interpretable (text, images, data). **For arbitrary files**, test reproducibility, differentiation and honest provenance instead; no semantic recognition is expected.
4b. **Artistic quality:** every corpus piece in every medium is reviewed by eye on a contact sheet; weak pieces are named and fixed or reported. A metric win that makes the art worse is a failure.
4c. **Input fidelity:** the §4.5 sensitivity cases, plus the Discover readings matching the mapping exactly.
5. **Combination:** leave-one-out changes the ID and passes the pixel-difference floor for every input in every combined test case.
6. **Robustness:** every malformed, empty, oversized, uniform, noisy, constant and repeated-character case gives a defined result or a typed error, never a hang; cancellation is tested.
7. **Privacy:** no network requests during analysis (browser QA); configs, links and PNG metadata contain no input text, file name or digest (unit tests grep for the corpus strings).
8. **Performance and memory:** §8 measured and reported, with the phone result or an explicit "not measured".
9. **Visual inspection:** a contact sheet of the corpus in all three mediums, reviewed by eye, with the weak cases named in the report.
