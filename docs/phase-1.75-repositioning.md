# Imprint Phase 1.75: product repositioning

Branch `claude/clever-keller-dhs9xw`, started from Phase 1.5 commit `8214a3f`. Date 2026-12-11. **Status: approved with revisions (D1 broadened to "Art that feels like you", D5 Listen experimental). See `docs/PROJECT_STATUS.md`.** Documentation only. Nothing in this phase changes code, and Phase 2 has not started.

## 0. The decision in one paragraph

Imprint becomes **a personalized generative art studio that starts with music**: *Your music. Your masterpiece.* A person brings a song, and Imprint turns it into a FLOW artwork sized for their phone, their desktop, a social post or a printed poster. Voice recordings still work, but they are a use case, not the brand. The engines, the deterministic configs, the local analysis, the worker and the signature sequence all stay. What changes is the input layer, the output formats, the studio and the landing story.

## 1. What we keep (unchanged)

| Asset | Where | Why it stays |
|---|---|---|
| FLOW `flow@2` ("Silk Current") and the ink rasterizer | `src/engine/families/flow2.ts`, `src/engine/raster.ts` | The founder's strongest commercial signal. It renders in Node, a Worker and the main thread, and it renders in bands to print sizes. |
| Deterministic config, stable serialization, artwork ID | `src/engine/config.ts`, `prng.ts` | Reproducibility is what makes share links and re-renders possible. |
| Local audio analysis (envelope, bands, spectrogram, onsets, tempo, pitch, silence) | `src/engine/features/` | The music input modes all end here. |
| Worker pipeline | `src/workers/flow.worker.ts`, `src/scripts/flow-client.ts` | The studio's preview loop is built on it. |
| Signature sequence (waveform → gesture → structure → artwork → artifact) | `src/components/Signature.astro`, `src/scripts/signature.ts` | The founder called the transformation impressive. Its copy changes; its mechanics don't. |
| Night-to-paper art direction, Instrument Serif + Geist, hero "the artwork is the room" | `src/pages/index.astro` | This is the part that reads as designed, not generated. |
| MATTER and ECHO | engine + creative lab | Kept and still renderable. They leave the v1 studio (see §5) and stay in the lab. |

## 2. What must change

| Area | Today (Phase 1.5) | Needed for the new positioning |
|---|---|---|
| Promise | "The shape of a voice you love", memory and loss | "Your music. Your masterpiece." Songs first; voice notes are a secondary use case. |
| Inputs | One local file (capped at 180 s) and synthetic test audio | Four labelled input modes (§3), song-length files, and a way to choose the part of the song you care about. |
| Provenance | Not recorded in the config | Every config records where its shape came from (file, microphone, demo track or composed), and the UI shows that label on the artwork. |
| Outputs | Print aspect ratios only, 4800 × 6000 maximum | Phone wallpaper, desktop wallpaper, square and story social formats, and posters. Each recomposes for its aspect and respects safe zones; nothing is simply cropped. |
| Export | Main-thread canvas `toBlob`; blocks for seconds at print size | A streaming PNG encoder in a Worker on top of the banded rasterizer, so large files don't need a giant canvas (this matters on iOS). |
| Sharing | None | Web Share for the image where supported, plus a share link that carries the recipe (never the audio) in the URL fragment. |
| Studio | Creative-lab explorer | A real Studio page with one canvas-first flow (§4). |
| Landing | Memory story; some sections read as AI-generated (§7) | Music story, outputs shown in use (lock screen, desktop, wall), and the template-like sections removed. |
| Test audio | Six synthetic clips (voice, lullaby, heartbeat…) | Properly licensed demo **music** (§3.3). Synthetic clips remain for engine tests only. |

## 3. The streaming problem: input options

Most people stream their music and don't own files. Imprint cannot use streaming audio, and it must never imply that an artwork came from a song it didn't analyze. Every option below was judged against four questions: does it need a paid runtime API, does it get around a streaming service's restrictions, does it keep audio on the device, and can its output be labelled honestly?

### Recommended

| # | Mode | How it works | Honest label on the artwork | Who it serves |
|---|---|---|---|---|
| 3.1 | **Listen** (microphone) | Play the song out loud from any source: a speaker, a car, a laptop, vinyl, a live set. Imprint listens through the microphone for 20–60 s after an explicit permission prompt. PCM goes straight into analysis; nothing is recorded to a file or stored. | "Listened · 0:42 · via microphone" | **Streaming users.** This is the main answer to the friction. Imprint hears the room the way a person does; it doesn't touch the streaming app. |
| 3.2 | **Upload** (local file) | Any file the browser can decode: purchased downloads, a musician's own mixes and stems, voice memos, a phone recording of a concert. Choose the whole track or a moment of it on the waveform. | "From a file · 3:42" or "From a file · 1:12–1:52" | Owners of files, musicians and producers (a natural early niche), voice-note users. |
| 3.3 | **Demo tracks** | 4–6 short tracks with a written licence that allows commercial use of derived artwork: commissioned from a musician, or self-produced. CC0 is acceptable only with documented provenance. | "Demo track: *title*, by *artist*" | First-time visitors who want to play before they commit; the landing transformation. |
| 3.4 | **Compose** (no audio) | The user sets tempo, energy, brightness, calm-to-restless and length, or types words or a date. A pure function builds a feature vector from those choices. **No audio is analyzed.** | "Composed by hand · not made from audio", shown everywhere the piece appears, including the poster plate and the share page | People with no song handy, people who want a wallpaper for its looks, gift buyers working from a date. |

**Microphone mode details that decide its quality**
- Request audio with `echoCancellation`, `noiseSuppression` and `autoGainControl` all set to `false`. Voice processing damages music, and some browsers ignore part of the request, so the level meter has to show what actually arrives.
- Show a live level meter and a countdown, offer cancel, and warn if the input is too quiet or clipped.
- The same song listened to twice gives a related but different piece, because the room, the speaker and the moment are part of it. Say so plainly; that can be part of the charm. Once made, a piece is fully reproducible from its recipe.
- It needs a secure context (HTTPS) and a user gesture. iOS Safari behaviour has to be tested on a device.

### Rejected

| Option | Why not |
|---|---|
| Spotify / Apple Music / YouTube APIs as an audio source | They don't give third-party apps the audio, and they need developer credentials and OAuth. As I understand them (from training knowledge as of 2025, **not re-verified in this session**: those sites are outside this environment's network allowlist), Spotify restricted its audio-features and audio-analysis endpoints for new apps in late 2024, and its developer terms limit what apps may do with its content. Art built from track metadata alone would be audio-free art labelled with a song: the misrepresentation we've ruled out. |
| Tab or system audio capture of a streaming player (`getDisplayMedia` with audio) | It gets around the service's controls and likely breaches its terms, even when nothing is stored. Support is also inconsistent across browsers. Imprint won't offer it and won't document it as a workaround. |
| Song recognition (fingerprinting) | Needs a paid or keyed runtime API, and recognition alone tells us nothing about the audio we'd draw. |
| Downloading from streaming or video sites | Circumvention. Not offered, linked to or suggested. |
| Album art, lyrics or artist imagery in the artwork | Third-party copyright. The plate takes user-typed text only, and the studio refuses pasted lyrics beyond a short line (see risk R4). |

**Song titles on the plate.** A user may type a title, an artist and a date as a caption. That is the user's own label. It is not evidence that we analyzed that song, so the provenance label always appears alongside it. Selling printed posters that name commercial artists needs a legal check before any paid print exists (R4).

## 4. Smallest compelling commercial product: "Studio v1"

One page, FLOW only, no account, no payment.

### User journey

1. **Landing** → "Make yours" (one primary CTA) → the Studio. A secondary CTA plays the transformation with a demo track.
2. **Bring the sound** (one screen, four tiles): *Listen* (the default on phones), *Upload* (the default on desktop), *Try a demo track*, *Compose without audio*. The privacy line sits right here: "Analyzed on this device. The audio is never uploaded or kept."
3. **Pick a shape:** six seeded variations of the same sound appear at once, rendered in the Worker. Tap one; "More" gives six more. Variety is the fun part, and it keeps a first-time user from facing a slider wall.
4. **Make it yours:** 8 curated palettes, plus three controls: *Texture* (strand density and length), *Movement* (turbulence and flux response) and *Gesture* (sweep, S or arc). Undo, reset, and "Surprise me".
5. **Choose where it lives:** Phone · Desktop · Square · Story · Poster. The canvas recomposes for each one, with safe zones drawn as an optional overlay: the lock-screen clock and the home indicator on phones, the menu bar and dock on desktops, and text-free areas for social.
6. **Save and share:** download a PNG, share the image (Web Share), copy the recipe link, and optionally add a title plate (title, artist or occasion, date, duration, provenance).

### Studio interaction model

- **Canvas first.** On desktop the canvas sits at the left two-thirds with a single control column. On phones the canvas comes first and the controls sit in a bottom sheet with tabs (Shape · Colour · Format · Save). No step locks the user in; the steps are a guide, not a wizard.
- **Fast preview, honest progress.** Previews take about 0.3–0.4 s per render in Node (measured in Phase 1.5); the Worker renders a coarse frame first, then refines. Print renders run in the background with a progress bar and a cancel button.
- **Recipe, not audio.** The studio keeps the derived features (about 1,700 numbers) in memory and in `localStorage` only when the user saves. The share link puts a compressed, quantized recipe in the URL fragment, which browsers never send to a server.
- Keyboard-operable everywhere, reduced-motion respected, and the provenance label always visible on the canvas.

### Output formats (all PNG, sRGB)

| Format | Pixels (proposed) | Notes |
|---|---|---|
| Phone wallpaper | This device's screen (`screen` × `devicePixelRatio`) when on a phone, otherwise a preset of 1320 × 2868 (about 9 : 19.5) | Safe zones for the clock and the home indicator. Verify iOS and Android cropping and parallax behaviour on devices. |
| Desktop wallpaper | 3840 × 2160 (16:9), 5120 × 2880 (16:9, 5K), 3456 × 2234 (about 16:10 laptops) | An ultrawide 21:9 preset later if users ask. |
| Square post | 2160 × 2160 | Twice the size of a 1080 post. |
| Story / vertical | 1080 × 1920 | Text-free top and bottom bands. |
| Poster | 4:5 (8×10 to 16×20 in), 2:3 (12×18 to 24×36 in), ISO (A4 to A2) at 300 ppi | Up to 7200 × 10800 px. Rendered in bands and encoded as a streaming PNG in the Worker. SVG is not offered for FLOW (it is raster by nature). |

### What is free in v1

All of it. Studio v1 ships with no payment, so every format exports free, at full resolution, for personal use. A small, removable "made with Imprint" mark on social formats is proposed as a growth loop (founder decision D3). Charging comes later, under separate approval (§6).

## 5. Why FLOW only in the v1 studio

FLOW is the style the founder judged commercially appealing; it recomposes well at every aspect, it renders in a Worker and in Node, and it scales to print. MATTER needs WebGL (no Node rendering, and on a phone the wallpaper would be a screenshot of a 3D scene), and ECHO looks least like a music product. A single strong style keeps the studio understandable. Both stay in the lab, and either can return as a "second style" experiment after v1 has users.

## 6. Monetization experiments (for later approval; none built in Phase 2)

The hard truth first: the generator runs in the browser, so **no client-side limit can protect a resolution or a format**. Whatever we charge for has to be worth paying for on its own (a physical object, a service, or a convenience), not a "locked" button.

| # | Experiment | What it needs | What it tests |
|---|---|---|---|
| M1 | **Printed poster** with a print-on-demand partner, fulfilled from the recipe | A hosted checkout or a merchant of record, plus a fulfilment partner. The engine already runs in Node, so a server can render the print file from the recipe (features only, sent with explicit consent, never audio). | The main revenue hypothesis: people pay for a beautiful physical object of their song. |
| M2 | **Pay what you want** after export | A hosted payment link only, no gating | Goodwill value of the digital files |
| M3 | **Gift edition**: a print plus a recipe card linking to the live piece | M1 + a static page per recipe | The gifting use case (anniversaries, first dance, a birth) |
| M4 | **Musician licence**: the piece as cover art or a merch print with commercial rights | Written licence terms and a hosted payment link | Whether musicians are a paying niche |

**Before any payment exists**, measure with honesty: 10–15 moderated user sessions (can they make something they'd set as a wallpaper within 3 minutes, from a song they stream?), and export counts by format, *if* the founder approves privacy-preserving, cookie-free analytics (D6). No fake "Buy" buttons, no fake scarcity and no waitlist presented as a store.

## 7. Landing: what reads as AI-generated, and the fix

Based on the Phase 1.5 captures (`public/lab/p15/shots/`), these patterns look template-made:

1. **The repeated italic gold accent word** in every big headline (*you love*, *drawing*, *your device*). One accent is a choice; three is a generator tic. Keep at most one, in the hero.
2. **The statement band** ("Nothing here is a stock image. Every line on this page was drawn from a recording.") A defensive claim nobody asked for, set as a centred banner.
3. **"Three ways to draw a sound"**: a staggered triptych of three styles with a name and a one-line caption. It's the "three feature cards" pattern in gallery clothes, and the studio will offer only one style.
4. **The centred close**: a two-line headline with an accent word, a paragraph, a pill button and a disclaimer, all centred. This is the most generic block on the page.
5. **Eyebrow labels** ("What you receive") over headlines.

**Replacement story** (one dominant moment per section): hero (art + "Your music. Your masterpiece." + Make yours) → the transformation, re-voiced for a song and driven by a demo track → **"Where it lives"**: the same piece recomposed as a lock screen, a desktop and a framed poster, drawn as plain generic device outlines, not trademarked hardware → **"Bring any song"**: the four input modes with their honest labels, including "streaming? play it out loud" → a short, left-aligned privacy and reproducibility note → the Studio. Voice notes appear as one example among the inputs, not as the story.

The rules from `CLAUDE.md` still apply: run the Taste checker, `audit-ai-design-slop` and `audit-reference-originality` before shipping, and critique real screenshots.

## 8. Technical architecture changes (no new dependencies)

| Change | Where | Notes |
|---|---|---|
| `source` provenance in the config: `{ kind: 'file' \| 'mic' \| 'demo' \| 'composed', label?, durationSec, segment? }` | `src/engine/config.ts` | Part of the canonical serialization, so the provenance label can't be stripped from a share link without changing the artwork ID. No raw data. |
| `format` in the config: `{ preset, aspect, safeZones }` | `config.ts`, `flow2.ts` | Today aspect is a render argument; it must be part of the config so a piece reproduces in its format. If composition with safe zones changes geometry for existing configs, it ships as `flow@3` and `flow@2` stays renderable. |
| `composeFeatures(choices, seed)` | `src/engine/features/compose.ts` (new, pure) | Builds a valid `AudioFeatures` from the Compose choices. Always paired with `source.kind = 'composed'`. |
| Microphone capture | `src/scripts/listen.ts` (new) | `getUserMedia` (processing off) → an `AudioWorklet` that copies PCM chunks → resample to 22.05 kHz → the existing analysis in the Worker. No `MediaRecorder` and no file. |
| Longer files and segments | `src/scripts/decode.ts` | Raise the 180 s cap to about 10 min with a file-size cap (to be measured on iOS). `decodeAudioData` decodes the whole file, so memory on iOS is the constraint; WebCodecs `AudioDecoder` is a later option where supported. A segment picker selects the analysis window. |
| Streaming PNG encoder | `src/engine/png.ts` (new, about 120 lines) | Banded raster → filtered rows → `CompressionStream('deflate')` → PNG chunks with CRC32 and pHYs (300 ppi). It avoids a 78-megapixel canvas, which iOS can't allocate. `CompressionStream` is a platform API. |
| Recipe link | `src/engine/recipe.ts` (new) | Quantize features to bytes → deflate → base64url in `#r=`. Target under 3 KB. Note: a device can render slightly different pixels from the same recipe (see R7). |
| Studio island | `src/components/Studio.tsx` (new), `src/pages/studio.astro` | React, as already approved for the lab. Reuses `flow-client.ts`. |
| Export off the main thread | `flow.worker.ts` | Moves the lab's blocking 4800 px export into the Worker (a known Phase 1.5 weakness). |

## 9. Recommended Phase 2 scope (for approval)

**Phase 2: "Studio v1 for music".** In scope:
1. Engine: `source` and `format` in the config, safe-zone composition (as `flow@3` if needed), `composeFeatures`, streaming PNG encoder, recipe codec. Tests: golden configs per format, an encoder round-trip and exact dimensions, recipe round-trip, silence and short input, a 10-minute file.
2. Inputs: Upload (with a segment picker), Listen (microphone), Compose, and Demo, using the synthetic clips as placeholders until licensed tracks arrive (labelled as placeholders).
3. Studio page: variations, palettes, three controls, five formats with safe-zone overlays, title plate, undo and reset, local save, PNG export, Web Share, recipe link.
4. QA on 1440×900, 1024, 768 and 390×844 in Chromium, keyboard, reduced motion, decode errors, microphone denial, plus a **real-device check of Listen on one iPhone and one Android phone** (the founder's hardware, because this container has no microphone).

**Out of scope for Phase 2:** landing rewrite (Phase 3), payments, accounts, analytics, print fulfilment, MATTER/ECHO in the studio, video or animated editions.

Effort estimate: roughly 2–3 agent sessions. This is an estimate, not a commitment.

## 10. Unresolved risks

| # | Risk | Mitigation / what decides it |
|---|---|---|
| R1 | **Microphone quality.** Phone speakers lose bass, rooms add reverb and browsers may still apply processing, so Listen pieces may look alike. | Real-device tests early in Phase 2. If the differences are weak, adjust feature normalization for mic input before building the UI around it. |
| R2 | **Legibility.** People may not see *their* song in the piece. | User sessions; the transformation on the landing shows the mapping; the title plate gives emotional ownership. |
| R3 | **Demo music licensing.** We have no real music. Synthetic clips won't sell "your music". | Founder sources 4–6 tracks with written commercial terms (D4). |
| R4 | **Song and artist names on sold prints**, and lyrics. | Legal review before M1. No lyrics or album art in v1. |
| R5 | **Willingness to pay.** Wallpapers are a crowded, mostly free market; the money is likely in prints and gifts. | M1/M3 experiments after v1 has real users. |
| R6 | **iOS memory** for long-file decoding and print-size export. | File-size caps, banded encoding, device tests. |
| R7 | **Cross-device reproduction** of recipe links (decoder differences, floating point). | Quantized features; the honest wording "reproduces the same composition"; never promise pixel identity. |
| R8 | **Tagline and name clearance.** "Your music. Your masterpiece." and "Imprint" have not been checked for trademark conflicts. | A basic search before public launch. |
| R9 | **Compose mode erodes trust** if its label is ever dropped. | Provenance in the canonical config, a test that the label renders on every export with a plate, and copy review. |
| R10 | **GSAP licence** wording for a commercial product (unchanged from Phase 0). | The founder reads the current licence before launch. |

## 11. Founder decisions needed

| # | Decision | My recommendation |
|---|---|---|
| D1 | Approve the positioning, "Your music. Your masterpiece.", and retire "Every memory has a shape" to a secondary line | Approve |
| D2 | FLOW is the only style in Studio v1; MATTER and ECHO stay in the lab | Approve |
| D3 | A small, removable "made with Imprint" mark on social exports | Yes on social formats only; never on wallpapers or posters |
| D4 | Source licensed demo music (commission or self-produce) | Commission 4–6 short tracks across genres with written terms |
| D5 | Include Listen (microphone) in Phase 2 | Yes; it's the answer to streaming |
| D6 | Privacy-preserving, cookie-free export counts, or none | Decide before Phase 3; none is acceptable for Phase 2 |
| D7 | Approve the Phase 2 scope in §9 | Approve |
