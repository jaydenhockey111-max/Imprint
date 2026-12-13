# Phase 3A · Universal transformation engine

12 December 2026 · `astra/phase-3a-universal-engine` · base `7ebe13a`

**Ready for founder review.** The automated structural gate passed. Visual acceptance, blind matching and physical phone measurements remain open. Large inputs exceeded the memory goal. Keep this work in the creative lab. No deployment, production UI redesign, archive, analytics, payments, accounts or Phase 3B work.

## Review before reading the key

[Blind sheet](phase-3a/blind.jpg) · [Flow](phase-3a/flow.jpg) · [Echo](phase-3a/echo.jpg) · [Matter](phase-3a/matter.jpg) · [Fusion](phase-3a/fusion.jpg)

Start with the blind sheet alone. Each letter groups three neutral works vertically. Assign each of these six sources once, write down your reasoning, then check the [answer key](phase-3a/key.json). Candidate order is independent of sheet order.

- image4, a red disk against a light background
- text1, a conversation of short questions and exclamations
- data0, a steadily increasing series
- image3, parallel window blinds
- text4, the same two phrases repeated 24 times
- data2, a pulse train

One correct match is the chance expectation. Four or more would be useful preliminary evidence (17 of 720 random permutations). This is a proposed threshold for a small, deliberately interpretable exercise. No human result has been recorded. Do not score anonymous bytes for semantic recognition. Rate the artwork independently before revealing each source.

### Try locally

From this branch with dependencies installed, run `npm run build` and `npm run preview -- --host 127.0.0.1 --port 4321`. Open [the lab](http://127.0.0.1:4321/creative-lab/universal/). Transform replaces the current row. Pin a row, change seed or palette, compare a second sample, or add up to three other sources and assign roles. Clear removes both rows. Inspect example is limited to bundled samples. Save PNG exports an image with generic provenance. Image recipes are unavailable.

The [corpus](../src/data/universal-corpus.ts) has ten texts, ten images, ten numeric examples, ten byte patterns, one synthetic piano track and six composed controls. The poem, conversation, essay, multiple scripts, uniform and noisy rasters, sensor anomalies, single byte and other edge cases are intentional. See [rights and engineering decisions](architecture.md). The photo is a NASA public-domain Apollo 17 image. All other fixtures are generated or authored for Imprint.

## Independent judgments

| Dimension | Finding | Recommendation |
|---|---|---|
| Art | The strongest Flow pieces and rhythmic Echo scores hold up at poster size. Several sparse scores and shiny solids look unfinished. | Review the whole sheets. Keep low-information cases experimental. |
| Fidelity | Line shape, texture, events and form respond to measurable changes. Recognition remains untested. | Prioritize the blind exercise. Avoid claiming meaning or emotional correspondence. |
| Differentiation | All three aggregate medians beat seed changes. Matter has little separation between within-kind and cross-kind distances. | Retain the engines. Test more photographs and independent samples before generalizing. |
| Performance | Final desktop analysis timings met the time budgets. Peak renderer RSS and a slower fingerprint run missed targets. | Profile native decoding and large-file memory on phones before widening access. |

### Visual inspection

Reviewed 141 thumbnails across the three sheets, the six blind triptychs, the Fusion grid and the decoded high-resolution PNGs. This is an engineering and art-direction review, with no claim of customer preference.

- **Flow.** text0 has a continuous gold current with small pockets of blue. text2 keeps a strong dark spine through the bends. data2 and data3 display different recurring gestures. image2 and image3 collapse toward similar soft patches. data4 and data9 become small strokes with too much empty space. Keep Flow as the strongest general demonstration.
- **Echo.** image0 and file3 read clearly as circular compositions. The measured rhythms in data3 form a convincing score. text0 leaves a large quiet band. image7 and file0 are faint, and several repeating files resemble ruled paper. The first pass made uniform input almost disappear. Raising the field floor, enlarging score dots and reserving room for onset ticks improved visibility. A larger distance still does not make a sparse score attractive.
- **Matter.** image0 has a legible ribbed surface and data7 changes the folds of a metal loop. text0, text2 and text7 share a heavy blue vessel silhouette. The red text1 surface is lumpy and the thin text5 ribbon washes out. Many file inputs produce similar silver rings. The first pass cropped several objects at the sheet edges. An 11% inset on universal projects fixed framing without changing older projects. The cache key now covers the full drive, so a changed middle section at fixed seed cannot silently reuse an earlier mesh.

[Flow poem](phase-3a/flow-text0.jpg) · [Echo tides PNG](phase-3a/echo-data3.png) · [Matter Earth](phase-3a/matter-image0.jpg)

Phase 3A.1 re-encoded the Flow and Matter exports as 1600 × 2000 JPEG (quality 90) to cut 5.3 MB from the tree. The original PNGs remain in commit `a67182f`.

## Input support and mapping

Each adapter returns bounded statistics and transient warnings. The worker dispatch selects the kind, and `map@1` converts the result to a 96-step line, a 96 × 16 field, events and structural controls. Normalized drives are quantized to 1/255. The first 96 bits of SHA-256 over ordered statistics supply a variation seed. Image swatches and saturation are excluded from placement. An input source records the versioned parts and roles. The resulting project holds derived features and controls. Its canonical config and ID need no original file. Raw counts, warnings and explanations are excluded from the project. Browser decoding, color management, fonts and GPUs can vary. Equal configs reproduce the composition without promising pixel identity.

| Input | Support and bounds | Flow | Echo | Matter |
|---|---|---|---|---|
| text@1 | Paste or UTF-8 text, NFC, first 1M UTF-16 units with notice. Rule-based sentences and letter classes. | Sentence lengths widen swells. Paragraphs add vortices. Repetition bends the gesture, diversity frays strands. | Line regularity favors score. Character-class distribution drives dot weight. | Repetition favors a ring, regular lines a vessel. Breaks add creases. |
| image@1 | PNG, JPEG, GIF, WebP. First frame, ≤40 MiB and 50 MP, sides ≤65,535, downsampled to ≤256 px. | Column edges control width. Dominant orientation or balance steers direction. Contrast sets movement. | Strong axes favor score. Sobel field sets density. | Axis, balance and density choose ribbon, vessel, stone or ring. Clusters tint material. |
| audio@1 | Existing native decode and analyzeSamples, ≤120 MiB, first ten minutes, codec support varies. | Amplitude, dynamics, pitch bands, attacks and noise retain the existing current. | Pulse selects layout. Spectrum and attacks drive cells and ticks. | Bands and energy shape folds, attack positions crease the surface. |
| data@1 | Numeric columns, quoted comma/tab/semicolon files and JSON number arrays. ≤20 MiB, 200k rows, 64 columns, first 16 numeric. | First numeric series drives width. Trend sets direction, variability drives movement. | Periodic and constant series select score. Outliers accent the field. | Periodicity favors rings. Trend chooses form. Correlation affects detail. |
| file@1 | Arbitrary bytes including PDF, no document extraction. 1 MiB chunks, ≤256 MiB sampled. | Window entropy sets width, ASCII share affects direction, repeated runs add events. | Repetition favors score. Nibble frequencies drive dot patterns. | Repetition favors rings, high entropy favors stone. |

**Implementation details and departures from the design**

- A short Latin word uses the existing letter-note conversion. The texture field also covers other scripts. Text repetition estimates a fixed-Huffman DEFLATE bit count with a bounded dictionary. Bigram counts track up to 65,536 distinct pairs. More than 40 sentences use a sampled contour to avoid aliasing dozens of individual swells into 96 positions. The internal 12-second non-audio time base is a rendering convention.
- Five deterministic OKLab clusters provide ordered colours. Four adjusted inks travel in `inks@1` against a named ground. Transparency is composited on ivory. Desaturating only the swatches preserves geometry. Re-encoding or converting an actual photograph can change lightness and edges, so exact invariance for arbitrary greyscale conversions is unproven. HEIC and SVG decoding are unsupported.
- The first ISO date column can order rows. Numeric detection uses 80% of present cells. Gaps interpolate for display only. Theil–Sen and tied-rank trend use at most 128 observations. Autocorrelation searches local peaks on up to 2,048 samples with at least three cycles and a prominence guard. Complete-pair Pearson magnitudes require at least four observations and nonzero variance. These describe structure only. With zero MAD, departures from the median can all register as events. No significance or causal inference is made.
- For files over 256 MiB, read the first and last 64 MiB and 128 evenly spaced interior MiB. SHA-256 includes scanned bytes and the original byte count. A bounded direct-mapped hash cache estimates repeated 64-byte blocks. Evictions, collisions and unsampled regions can hide differences. Compressed and encrypted material can look alike. The lab labels this a digital fingerprint with no meaning read.
- Flow used a random angle even with a specified gesture. A single optional direction keeps the original random draw for legacy streams. The existing field was sufficient for the aggregate test. No replacement engine or new spine model was introduced. Mapping functions emit their readings alongside the rules.

## Differentiation and Fusion

[Machine-readable distances](phase-3a/distances.json) · [Fusion measurements](phase-3a/fusion.json) · [Evaluation script](../tools/differentiation.mjs)

For each medium, 40 non-audio fixtures give 180 within-kind pairs and 600 between-kind pairs. Each is also rendered with one alternate seed, keeping the input fixed. Audio and moods are visual controls only. All structural renders use Bone at 240 × 300, removing custom inks. Four palette swaps per medium verify normalization. Zero palette distance is expected by construction and does not prove that contrast never changes perceived weight.

| Medium | Seed | Within | Between | Largest palette change |
|---|---:|---:|---:|---:|
| Flow | .14028 | .32130 | .34070 | 0 |
| Echo | .11364 | .29567 | .37492 | 0 |
| Matter | .16730 | .35895 | .36796 | 0 |

Distance equally weights total variation of 16 × 16 normalized coverage, total variation of 16 orientation bins, RMS difference of visual center/spread/weight and average bounded RMS geometry distance. Geometry uses Flow spine samples, widths, second differences and counts, Echo layout, open rings, dots, slots and arcs, or Matter form, mesh radius samples and crease/ring counts. Matter geometry uses preview resolution alongside full renders. Ground subtraction is approximate, especially on the lit backdrop. The statistic uses the upper middle observation. A 25% margin over seed variation protects against declaring a near tie distinct. Require higher between-kind median and <.01 palette movement. These are engineering tolerances set during development, without independent calibration. Comparisons reuse samples. They do not establish statistical significance or universal pairwise separation.

> **Correction (Phase 3A.1).** The paragraph below originally read as if all 12 Fusion removals passed. They passed a *detection* floor (any change above 0.005 mean RGB difference), which an ordinary reseed also clears. Against the reseed baseline with a 25% margin, 4 of 12 passed. That is not sufficient for product acceptance. See [the Phase 3A.1 report](phase-3a.1-report.md) for the revised role mapping and re-measurement.

**Fusion** assigns line and event timing, texture field and style, colour, and structure separately. Text or audio has line priority, images prefer colour and can fill unassigned texture, files prefer texture, and data can own line or structure. Shared line or texture roles use successive time slices. Colour shares four ink slots. Structure shares control groups. Missing roles fall back to remaining sources. Identical inputs or palette overrides can suppress contributions. The lab flags unchanged role controls by repeating the mix with each part removed. It cannot guarantee perceptual separation for every combination.

The four-way test uses text0, file3, image0 and data0. Each omission keeps the same seed. All 12 removals changed artwork ID and exceeded a .005 normalized RGB mean absolute difference (roughly 1.3 levels out of 255 across the frame). The smallest was .02063. Role-specific changes were .22755 line RMS, .27020 field RMS, 1.0 colour and .75 structure (fraction of changed controls), versus zero under reseeding. The .05 control floor excludes single quantization steps. These floors detect change, without certifying desirability. **Only 7 of 12** exceeded the separate whole-frame reseed comparison, and only **4 of 12** exceeded it by the 25% margin used for the differentiation gate: the three colour removals and Flow structure. Echo structure (+8%), Matter structure (+14%) and Matter line (+21%) were within the margin. Flow and Echo line and texture, and Matter texture were subtler. The control test measures the shared project, so a specific medium can respond weakly. The pixel test covers one quartet. Broader Fusion acceptance remains experimental.

## QA and performance

Baseline 48/48. Final 77/77 in six files. TypeScript and the ten-page static build passed. The original mood, word, date and fixed-drive file IDs match base commit fixtures. Tests cover normalization, directional sensitivity, repeated runs, edge cases, version rejection, privacy, cancellation, worker errors, timeout, recovery and mix roles. Nine additional Studio checks passed for widths, keyboard, reduced motion, WebGL fallback, export and share-card fallback. This was a targeted Studio run.

[Browser evidence](phase-3a/browser.json) · [UI checks and originality](phase-3a/ui.md) · [Final viewport repeat](phase-3a/vitals.json) · [Export timings](phase-3a/exports.json)

Chromium 153, Firefox 155 and WebKit 26.6 each reproduced Node Echo configs and IDs for one fixture per adapter, three runs each. The parity images were hard-edged PNGs and the audio PCM WAV. Corrupt media, SVG, empty text, malformed CSV, abort and recovery checks passed. No HTTP(S) requests were observed during these analysis runs after loading local fixtures. UI checks used Chrome 159 at 1440 × 900, 820 × 1180 and 390 × 844 with touch and reduced motion at phone width. The final repeat had LCP 80–196 ms, CLS .007–.0282 and longest interaction 48–64 ms. LCP can precede canvas completion. These are short local lab observations. No real phone was measured.

| Chromium input | Wall ms | Target ms | Peak renderer MiB | Rise MiB |
|---|---:|---:|---:|---:|
| 1,000 words | 11.7 | 50 | 175 | 3 |
| 1M units | 222.7 | 1,000 | 183 | 6 |
| 12 MP JPEG | 95.2 | 600 | 224 | 65 |
| 50k CSV rows | 64.2 | 400 | 186 | 10 |
| Piano WAV | 106.1 | — | 194 | 7 |
| 100 MiB zeros | 1,210 | 2,000 | 254 | 60 |
| 1 GiB zeros, sampled | 3,153.7 | — | 272 | 75 |
| Four-way mix, mean of 100 | .065 | 20 | 139 | 0 |

One unthrottled sample per large fixture. Timings include worker startup and decoding. RSS sums renderer processes sampled about every 20 ms, includes the page, excludes GPU and browser processes and can miss peaks. The 200 MiB target was exceeded. A separate run took 3.73 seconds on 100 MiB and 7.11 seconds on the sampled GiB. The time budget is not reliable under variable load. Initial UI runs also hit mobile timeouts and high tablet layout shifts. See UI notes for retries and fixes.

Chrome median 240 × 300 render times across the 47 default pieces were 266 ms Flow, 4.7 ms Echo and 49.5 ms Matter. The 1600 × 2000 PNGs took 1,294, 110 and 893 ms respectively including data URL conversion. Signatures, dimensions and absence of selected private markers were checked. Full poster sizes and memory on physical devices remain unmeasured here.

## Privacy and safety

- The lab stores no originals, recipes or analytics. Successful submissions clear file and paste controls. Active comparisons retain derived projects in tab memory until replaced or cleared. Browser memory reclamation is asynchronous. A failed input can remain in its form for correction.
- Short words can be guessed from letter notes and hashes. Data retains an approximate curve. Image colours and fields can expose silhouettes. Audio retains timing and pitch. Byte patterns and deterministic seeds permit confirmation against known candidates. Fusion can expose several of these together. Neither the hash nor a derived-only project guarantees anonymity.
- Only the image can be downloaded. Generic input kinds travel as PNG provenance. The UI and export never copy original metadata, titles, filenames, full digests, word notes or raw values into metadata. Universal projects are rejected by both directions of the legacy recipe codec. Any future recipe path requires separate consent, per-input leakage disclosure and decisions about coarsening or omission. Legacy Studio behavior is unchanged.
- File signatures precede MIME and extensions. Mismatches are surfaced. Uploaded markup is never mounted, CSV formulas never run, and PDF parsing stays deferred. Image headers are checked within the first MiB before native decoding. Browser decoders remain a trust boundary. Text rejects pathological combining sequences and the table parser caps row, column and cell sizes.
- Each analysis worker is terminated on abort or timeout (90 seconds). Native Web Audio decoding runs in the window and cannot be interrupted once started. The analysis window is ten minutes but native decoding can allocate more before trimming. Large raster decoding can likewise exceed the size of the final sample. These risks require physical-device testing.

## Repeat and decide

With the production preview running, use Node 26 and the existing Playwright browsers. The differentiation command regenerates the review files. Optional `CHROME_CHANNEL=chrome` selects system Chrome for UI and art checks.

```sh
npx vitest run
npx tsc --noEmit
node tools/qa-universal.mjs
CHROME_CHANNEL=chrome node tools/lab-ui.mjs
CHROME_CHANNEL=chrome node tools/differentiation.mjs
ONLY=widths node tools/qa-studio.mjs test-results/phase3-studio
```

Skills applied included Caveman, Algorithmic Art, Canvas Design, Three.js, Impeccable, Taste, webapp-testing and audit-reference-originality. The existing procedural renderers take precedence over exploratory templates. No new particle or shader effect was needed. The visual reference archive is incomplete, so the available originality check cannot clear unseen references. The catalog and Git tree contain 40 project skills.

Founder decisions remain on the strongest display-worthy combinations, blind matching, whether to keep uniform images, sparse numbers and arbitrary files experimental, and whether to require another performance pass before wider evaluation. No next phase is authorized by this report.
