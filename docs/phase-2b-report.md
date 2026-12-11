# Imprint Phase 2B report: meaning, originality and creative experience

Branch `claude/vibrant-wright-vvktsi`, fast-forwarded to the Phase 2A commit `5132de6` (the latest descendant on any branch; Impeccable was not in it, so it is vendored here). Date 2026-12-11. **Status: provisionally approved, pending independent QA and founder visual review.** Privacy follow-ups P1–P3 are described in `docs/PROJECT_STATUS.md`; where this report says links or metadata carry the word or date, P2/P3 supersede it. Monetization, customer acquisition and the next phase have not started.

## Run it

```bash
npm install
npm run build && npm run preview          # http://127.0.0.1:4321/  and  /studio/
npx vitest run                            # unit tests
node tools/qa-studio.mjs                  # full journey in Chromium against the preview server
node tools/vitals.mjs / /studio/          # lab LCP / CLS / long tasks
```

## References: what I could and could not see

- **Reference video (Driftwave, YouTube): not inspected.** The network proxy blocks `www.youtube.com` and `i.ytimg.com` (HTTP 403). No frames exist in `references/`.
- **Founder's reference screenshots: not available.** They are not in the repository or on any branch (Phase 1.5 noted the same). I did not rely on them.
- So the originality audit could only check this site against the reference material in the repository (`references/`, `docs/visual-references.md`). It found no copied files, text or numbers. A visual comparison against the video and screenshots is still outstanding.

## What changed, and why

### 1. A studio with its own character (founder: "feels extremely AI-generated")

Before: dark room, a control column of tabs, chips, cards and pills; one engine.
After (`docs/phase-2b/before/` vs `docs/phase-2b/after/`):

- **The room takes the artwork's colours.** Background, ink and accent come from the chosen palette, so the Studio looks like the piece you are making. Each palette has its own room, not one dark dashboard.
- **Three columns with distinct jobs.** *Begin with* (left): four large serif starting points, A feeling · A sound · A moment · A word, each showing its current value. *The piece* (centre) sits on its own, with its "score" and provenance under it. *Make it yours* (right): Medium, Colour, Shape, Where it lives, Words, Save.
- **Fewer boxes.** Cards and pills are gone. Controls are type, hairlines and ink: underlined segmented words, ink-filled sliders, paint-chip palettes, live thumbnails for each medium and arrangement. Labels are plain ("Arrangements", "Where it lives", "Words on the wallpaper").
- **Motion with a purpose.** A short fade marks a *new composition* (medium, arrangement, feeling, colour, format, word, date). Slider steps redraw without a fade. Reduced motion removes all of it (QA check).
- **Phones.** The piece stays pinned at the top (46 % of the screen height) and controls scroll beneath it. Every control is at least 44 px tall (QA check), and nothing scrolls sideways at 390, 768 or 1024 px.

### 2. Personally meaningful pieces, by fixed rules you can see

Four optional starting points feed **one** deterministic pipeline (`composeFeatures` → the same config → any medium). Nothing is analysed about the person; each input has one rule, shown next to the artwork as a small "score":

| Input | Rule (shown in the Studio and on the landing) |
|---|---|
| A feeling + Intensity | The mood sets colour, pace and the gesture's character. Intensity scales loudness and the number of accents. |
| A sound | Real on-device analysis (unchanged from 2A): loudness, pitch, rhythm and timbre become the shape. |
| A moment (a date) | Its digits (day, month, year), in order, become the swells of the piece. |
| A word (a name, initials or a word) | Each letter is one note from a (low) to z (high), laid along the piece in order. Capital letters and accents don't change it. |

- With no personal input the features are byte-identical to Phase 2A, so existing pieces and links keep their IDs (unit test).
- Provenance names the inputs and never claims audio: *Composed · Serene · the date 21.09.2019 · the word "juniper" · not made from audio*.
- No questionnaire. The Studio draws a piece on arrival (about 0.9 s here), and every input is optional.

### 3. Three mediums, restored (FLOW stays the default)

| Medium | Character | Production assessment |
|---|---|---|
| **Flow** (`flow@2`) | Silk strands that follow one gesture | Unchanged flagship. Worker render, banded export. |
| **Echo** (`echo@1`) | A ring of dots read like a score; dot rows follow the input in order | **Ready.** Canvas 2D in the Worker (`OffscreenCanvas`), banded export. Fastest of the three (poster 0.6 s). |
| **Matter** (`matter@2`) | One sculpted ribbon, lit like an object | **Ready, with limits.** WebGL on the main thread (three.js loaded only when needed), tiled export. If WebGL is unavailable it explains this and offers Flow (QA check). The first draw blocks the page for about 1.3 s in this container's *software* WebGL; it is deferred to idle time. Real-GPU cost was not measured. |

The same input really gives three different pieces (pixel-hash QA check). The medium picker shows a live thumbnail of *your* piece in each medium. The share card shows the other two readings.

**Bug found and fixed by inspecting real exports:** the first Matter exports had horizontal seams where the 512-row bands met. Preview renders were swapping a preview-quality scene into the shared renderer between export bands. Now each band sets its own scene. Re-exported with preview renders deliberately forced mid-export: no seams.

### 4. The landing: "One word, three artworks" replaces the empty section

- **Hero kept** (the strongest Phase 1.5 moment), with direct copy: *Art that feels like you. Make wallpapers and prints from a feeling, a song, a date or a word…* Actions: **Make yours** (Studio) and **Try it with a word**.
- **Exhibition (new):** type a word or pick a feeling, and all three mediums redraw it live, on the device, next to its score. Each piece links into the Studio with its recipe. Static images (real Imprint renders of "juniper") show until the visitor scrolls near it, and stay put under reduced motion.
- **Signature transformation kept, with a faster pace** (640 → 430 screens' worth of scroll on desktop, 700 → 480 on phones). The copy now describes the real piano demo, which is labelled synthetic. It also gained a still fallback if a GPU rejects its shader.
- **"Sized for where you'll see it" (new):** real Imprint outputs in context, each captioned with its format and what made it: a desktop monitor, a phone lock screen, a framed 16×20 print with an actual-size loupe, a square post.
- **"Start with whatever you have":** the four inputs and their rules, in one list.
- **Removed:** the prototype pill, the empty intro section, the old print section, eyebrow labels, the centred CTA band and decorative images.

### 5. Wallpapers stay clean

- **No text by default.** No ID, provenance, branding or promotion on personal wallpapers (phone, desktop). The optional Imprint mark exists only on social formats, off by default, per D3.
- **Optional short line**, a word, initials, a date or a phrase of up to 40 characters, placed *low*, *high* or in a *corner*. Positions avoid the lock-screen clock and widgets, and the menu bar and dock. When a line is on, the composition shifts to leave it room (`roomForWords`, unit-tested on the Flow geometry).
- **Provenance stays accurate,** in the Studio label, on the share card and in the PNG's metadata (Title, Description, Comment; QA check). Note: that metadata includes the word or date if one was used.
- **Posters** keep the title-and-inscription plate with provenance and ID, as a print label.
- Formats and pixel sizes are unchanged. Everything still renders locally.

### 6. Sharing

- **Share card** (1080×1350): the piece, what made it ("Composed from the word 'juniper'" with its score), provenance, and the same input as the other two mediums. The input line can be hidden, and the mark is optional.
- **Link:** opens the exact piece (same artwork ID, QA check) with a greeting for the visitor: *Someone made this from the word "juniper". Type your own word to see yours.* "Try a word" puts the cursor in the word field. The link carries the word or date (they shape the piece, and the Studio says so before copying), never audio or wallpaper text.
- No accounts, no backend, no watermark, no counters or social proof.

## Validation (this container: headless Chromium from Playwright 1.63, SwiftShader WebGL, Node 22)

**Unit tests:** `npx vitest run`: **43/43** (32 existing + 11 new in `tests/phase2b.test.ts`: Phase 2A identity without personal input, date and word rules, determinism, intensity effect, provenance and ID, scores, sanitization, medium determinism, wallpaper text off by default and absent from links, reproduction from link, room for words, iTXt layout).

**Browser QA:** `node tools/qa-studio.mjs`: see `docs/phase-2b/qa/qa-results.json` (**53/53 passed**). It covers landing → Studio; six feelings; intensity; arrangements; undo/redo; persistence; word (case-insensitive) and date; three mediums from one input with live previews; **12 real exports** checked for PNG dimensions and metadata; wallpaper text only when asked; the poster plate; the share card download; the link reproducing the ID in a fresh context with the greeting; sound upload, a bad file, silence and a synthetic demo; no request leaving the origin; the landing exhibition redrawing from a typed word; 390 px (tap size, overflow, Matter export, fake-device Listen); 768/1024 px; reduced motion; skip link; WebGL unavailable.

**Export timings (measured here; software WebGL; not a phone):**

| Medium | Phone 1290×2796 | Desktop 3840×2160 | Poster 4800×6000 |
|---|---|---|---|
| Flow | 1.3 s · 1.9 MB | 2.5 s · 6.5 MB | 7.0 s · 18.1 MB |
| Echo | 0.1 s · 0.2 MB | 0.2 s · 0.5 MB | 0.6 s · 1.2 MB |
| Matter | 2.0 s · 1.8 MB | 2.7 s · 3.1 MB | 6.1 s · 10.2 MB |

Flow square 2160² 1.7 s · 3.4 MB; Flow story 1.1 s · 1.2 MB; Flow phone with a word 1.2 s.

**Actual exports inspected** (downscaled copies in `docs/phase-2b/exports/`): Flow, Echo and Matter at phone, desktop and poster sizes, Flow square and story, Flow phone with the word, and the share card. That inspection found the Matter seam bug (fixed above). Otherwise, plain wallpapers carry no text, the phone inscription sits clear of the clock zone, and the social mark appears only on square and story.

**Lab vitals** (`tools/vitals.mjs`, local preview, no network throttling):

| Page | Viewport | LCP | CLS | Main-thread blocking (> 50 ms) |
|---|---|---|---|---|
| `/` | 1440×900 | 148 ms (h1) | 0 | 102 ms |
| `/` | 390×844 | 108 ms (lede) | 0 | 37 ms |
| `/studio/` | 1440×900 | 452 ms | 0.0006 | ~1.3 s (Matter's first WebGL draw, software GL) |
| `/studio/` | 390×844 | 76 ms | 0 | ~1.3 s (same) |
| `/` at 4× CPU slowdown | 1440×900 | 236 ms | 0 | 348 ms |

These are lab numbers on a fast container with a local server, not field data. INP was not measured.

**Audits:**

- **Taste gate** (`design-taste-frontend`). Landing: FAIL 48; Studio: FAIL 42. Real findings were fixed: the signature had no still fallback for a rejected shader, h2s came in four sizes, the loupe spilled off the print, the skip link's focus had 1.04:1 contrast, and the Studio mark was a 24 px tap target at 320 px. The rest conflict with higher-priority rules or misread the page:
  - Whole-screen section grid and single `.wrap`, no pinned scene, no scroll reveal: these contradict the owner-specified signature transformation and the editorial layout.
  - "No captions under visuals": captions carry provenance (honesty rule).
  - "photo-print": the images are generated artworks, not photographs.
  - "shader-lint": flags three.js's own `#include` and sampler type names.
  - "focus invisible" on radios: it measures the visually hidden input. Keyboard screenshots show the ring on the visible label.
  - "hero spill": the clipped parallax layers.

  Gate output is in `.taste-skill/` (not committed).
- **Impeccable:** I applied its craft-floor, persuade-mode and critique-rubric references by hand. Its binary launcher downloads an executable, so per the vendoring policy it was not run.
- **Originality:** no exact-file, text or number overlap with the repository's reference material. The visual comparison is outstanding (see References).

## Limitations, stated plainly

- **No real devices.** Phone results are Chromium emulation at 390×844. Matter's WebGL cost and memory on iPhones and Android are unknown. A Matter poster export holds a 4800×512 band canvas plus a 1024² WebGL tile.
- **Chromium only.** Not run in Safari or Firefox. Risks: Echo in the Worker needs `OffscreenCanvas` 2D (Safari 16.4+). Recipe links need `CompressionStream('deflate-raw')`. Inscription letter-spacing uses `ctx.letterSpacing`, which some browsers ignore (the text still draws).
- **Matter blocks the main thread** for its first draw (about 1.3 s with software WebGL here). It is deferred to idle time, and Flow and Echo never touch WebGL.
- **Same config, same composition; pixels can differ** between browsers and GPUs, Matter most of all (lighting and shadow sampling).
- **Synthetic demo audio only** (D4). No licensed music yet.
- On narrow formats (phone, poster), Matter's soft floor shadow can run past the right edge of the sheet. It's a framing detail, not yet tuned.
- The landing's full-page screenshot shows the pinned signature as an empty band; that is a capture artefact. In-viewport frames at 10, 35, 60 and 97 % were checked.

## Decisions for the founder

1. **D2 (mediums):** approve Echo and Matter in the Studio (as built), or return Matter to the lab until real-device tests are done.
2. **Links carry the word or date** that shaped the piece (needed to reproduce it). The Studio says so before copying. Alternative: links without personal input, which would open a different piece.
3. **File metadata** records provenance, including the word or date. Keep it, or strip personal inputs from metadata.
4. Real-device pass (iPhone, Android) for Matter and export memory, before any launch work.
