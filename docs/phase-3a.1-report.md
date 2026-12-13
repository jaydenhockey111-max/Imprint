# Phase 3A.1 · Targeted stabilization

13 December 2026 · branch `claude/phase-3a-stabilization` from `a67182f` · lab only, nothing deployed

**Ready for founder review.**

- Large audio and images no longer reach the native decoders unbounded.
- The blind review was rebuilt from held-out inputs, with the key kept apart.
- Palettes no longer reveal the input kind.
- The TypeScript check works on a clean checkout.

**Fusion is not fixed.** A small role rebalance was tried, measured and rejected. Fusion stays experimental, with proposals for Phase 3B below. Firefox and WebKit could not be run in this container, and no phone was measured.

Evidence is labelled throughout as **measured** (in this container), **calculated** (an estimate) or **not validated**.

## 1 · Resource safety

### Method

The new tool [`tools/qa-memory.mjs`](../tools/qa-memory.mjs) hands real files on disk to the page with `setInputFiles`, so each `File` is disk-backed, as an upload would be.

- **Baseline:** the settled baseline is the median of five samples of summed resident memory across every browser process.
- **Peak:** a 20 ms sampler records the peak during analysis and for 500 ms after.
- **Rise:** peak minus baseline. The page's own ~450 MiB is therefore excluded. Phase 3A's "200 MiB target exceeded" figure included the page.
- **Fixtures:** made by [`tools/memory-fixtures.sh`](../tools/memory-fixtures.sh) (ffmpeg), not committed.
- **Conditions:** headless Chromium 1243, Playwright 1.63, Linux x86-64, one run per fixture.
- **Raw data:** [memory.json](phase-3a.1/memory.json).

### Measured in Chromium: incremental memory rise and wall time

| File | 3A rise | 3A.1 desktop | 3A.1 phone-class* |
|---|---:|---:|---:|
| MP3 60 min, 128 kbps stereo | **2,675 MiB** · 7.3 s | 461 MiB · 1.6 s | 468 MiB |
| Ogg Opus 60 min, 24 kbps | **2,758 MiB** · 7.7 s | 499 MiB · 1.7 s | 489 MiB |
| WebM Opus 60 min | **2,764 MiB** · 8.0 s | 484 MiB · 1.7 s | 481 MiB |
| M4A AAC 60 min (index at end) | **4,350 MiB** · 8.0 s | refused, 2 MiB · 6 ms | refused |
| M4A AAC 60 min (index first) | not run | refused | refused |
| MP3 10 min | 441 MiB | 438 MiB | 440 MiB |
| FLAC 10 min | 450 MiB | 439 MiB | 460 MiB |
| WAV 10 min, 44.1 kHz stereo (106 MB) | 537 MiB | 534 MiB | refused (530 MB estimate) |
| MP3 3 min | 110 MiB | 120 MiB | 118 MiB |
| JPEG 48 MP | 250 MiB | **59 MiB** (scaled decode) | 61 MiB |
| PNG 34 MP | not run | 176 MiB | refused (24 MP cap) |
| JPEG 24 MP / PNG 24 MP | 126 / 123 MiB | 127 / 122 MiB | 127 / 122 MiB |
| JPEG 12 MP | 67 MiB | 67 MiB | 67 MiB |

\* Phone-class limits were exercised on desktop Chromium by reporting `navigator.deviceMemory = 2`. These are **not phone measurements**.

Files of 10 minutes or less cost the same as before. The fixes cap the pathological cases and leave ordinary ones unchanged. A 10-minute stereo file still raises memory by about 440–530 MiB on desktop Chromium. Whether a phone tolerates that is **not validated**.

### Audio: duration before decoding

[`src/engine/inputs/audio-header.ts`](../src/engine/inputs/audio-header.ts) reads the declared length, channel count and sample rate from the container before any decoding. It covers:

- WAV
- FLAC STREAMINFO
- MP3, via Xing/Info/VBRI, or a constant-bitrate estimate that divides by the lowest bitrate seen
- Ogg Vorbis/Opus, via the last page's granule position
- WebM/Matroska `Duration`
- MP4 `mvhd` and the audio sample entry

Compressed size is used only for files that declare no length. A file of up to 10 minutes decodes whole, exactly as before. For a longer file:

- **MP3, Ogg, WebM and FLAC:** the decoder gets a byte prefix that covers the 10-minute window plus 5% and 2 s.
- **WAV:** cut at a frame boundary, with the RIFF and data sizes rewritten.
- **M4A:** refused with a clear message. A prefix of an MP4 is not a valid file, and in Chromium a decoded prefix did not match a full decode.
- **No declared length:** refused above about 1 MiB, assuming a 16 kbps floor.
- **More than 8 channels:** refused.

A calculated budget (native-rate PCM plus the resampled copy, ×1.25, or ×2 for AAC, plus compressed bytes and the analysis buffer) is checked against 1 GiB on desktop and 512 MiB on phone-class devices. Phone-class means `deviceMemory` ≤ 4, or a coarse pointer when that is unreported. The factors were calibrated against the Chromium measurements above. They are estimates, not guarantees.

**Measured determinism:** with the same Chromium build, the derived signal from 3A's full decode and 3A.1's prefix decode was byte-identical for:

- 60-minute MP3, Ogg and WebM
- 3- and 10-minute MP3
- 10-minute WAV and FLAC

A long file's artwork ID therefore does not change. The Studio uses the same path. A smoke test uploaded a 3-second MP3 (decoded), a 60-minute MP3 (prefix decoded) and a 60-minute M4A (refused with the message), with no page errors.

**Functional change:** M4A files longer than about 10 minutes, and WAV files over about 8 minutes on phone-class devices, are now refused instead of decoded.

### Images: dimensions before decoding

- **Measured:** `createImageBitmap` resize options did **not** lower the peak in Chromium. A 48 MP JPEG rose 206–234 MiB with and without them, because the browser decodes at full size and then scales. They are not used.
- **Measured:** WebCodecs `ImageDecoder` with `desiredWidth` decoded a 48 MP JPEG at one-eighth scale, rising about 50 MiB. It made no difference for PNG.
- **Measured:** Chromium applied EXIF rotation on both decode paths.

Policy, all checked from the file header before any decoder runs:

- JPEGs over 24 MP use the scaled decoder where a 16 × 16 probe shows the browser honours `desiredWidth`.
- Anything else decodes at full size only within 50 MP on desktop or 24 MP on phone-class devices. Above that it is refused with the megapixels named.
- The earlier 40 MB and 50 MP hard limits remain.

Images of 24 MP or less take the unchanged 3A path, and their statistics are identical. **JPEGs over 24 MP give different statistics from 3A** (the 48 MP fixture differed), and may differ between browsers with and without scaled decoding.

### Not verified here

- **Firefox and WebKit:** their Playwright builds aren't installed, and the download host isn't allowlisted in this environment. To run the same measurements on a machine that has them:

  ```bash
  bash tools/memory-fixtures.sh /tmp/fx
  ```

  ```bash
  FIXTURES=/tmp/fx node tools/qa-memory.mjs
  ```

  The audio header parser is pure and browser-independent. Whether Firefox and WebKit honour `desiredWidth`, and how they decode audio prefixes, is **not validated**. Where the scaled decoder is unsupported, JPEGs fall back to the full-decode caps.
- **Real phones:** no phone was measured.
- **Unchanged limits:** native Web Audio decoding still cannot be interrupted once started. Up to 120 MB of compressed audio is still read into memory.

## 2 · Evaluation methodology

### Blind review rebuilt

[`tools/blind.mjs`](../tools/blind.mjs) renders from 11 **held-out inputs** that are in no corpus and no contact sheet:

- three new texts
- two CSVs
- three CC0 or public-domain photos
- a ZIP and an uncompressed bitmap
- a synthetic pulse MP3

Every artwork gets a new seed derived from `BLIND_SEED`.

- **Participant folder:** [phase-3a.1/blind/](phase-3a.1/blind/README.md) holds three unlabeled sheets and the form.
- **Facilitator folder:** [phase-3a.1/blind-facilitator/](phase-3a.1/blind-facilitator/README.md) holds the key, the labelled sheet and the inputs.

The four measures are kept separate:

1. **Desirability:** 12 works in their own colours, scored 1–5 for "I would put this on a wall".
2. **Perceived differentiation:** 9 pairs, each either the same input with two seeds or two inputs of the same kind.
3. **Recognition:** 6 inputs × 3 media, matched to shuffled descriptions.
4. **Fidelity:** after the reveal, from the labelled sheet.

I generated these sheets, so I have seen them; the founder has not. A facilitator can produce a set nobody has seen by running the tool with a private seed into folders outside the repository.

### Corpus expanded

- **8 photographs** (image10–17): portrait, cat indoors, coins, deep field, retina, brick, grass, gravel. Source is scikit-image sample data under CC0 or public domain, recorded in [architecture.md](architecture.md).
- **8 compressed files** (file10–17): ZIP, gzip CSV, PDF, DOCX, PNG, JPEG, MP3 and Brotli, written by [`tools/compressed-fixtures.mjs`](../tools/compressed-fixtures.mjs).

The corpus now has 63 entries.

- **Limitation:** the photos are small research images at most 1,411 px across, not phone camera files.

### Differentiation, re-measured

Neutral palette, same distance as 3A ([distances.json](phase-3a.1/distances.json)). The gate passed: within-kind distance is more than 1.25× seed distance, between-kind is greater than within-kind, and palette movement is 0.

| Medium | Reseed | Within | Between | Photos within / their reseed | Compressed within / their reseed |
|---|---:|---:|---:|---:|---:|
| Flow | .134 | .306 | .327 | .236 / .151 (1.6×) | .264 / .118 (2.2×) |
| Echo | .119 | .259 | .299 | .195 / .102 (1.9×) | **.172 / .152 (1.1×)** |
| Matter | .110 | .352 | .371 | .311 / .150 (2.1×) | .185 / .048 (3.9×) |

**Measured:**
- Photos clear the 25% reseed margin in all three media.
- Compressed files do **not** clear it in Echo.

**Subjective, from the sheets:**
- In Matter, all eight compressed files take the same "stone" vessel shape and differ mainly in surface and colour. The numeric margin overstates their visible variety.
- Grass and gravel are near-twins in every medium.
- Coins and the deep field look alike in Flow.

## 3 · Fusion

The [Phase 3A report](phase-3a-report.md) now carries a correction: all 12 removals passed only a *detection* floor (0.005 mean RGB difference), which an ordinary reseed also clears. Against the reseed baseline with a 25% margin, 3A passed 4 of 12.

**Trial (mix@2, rejected).** The idea was that the line role owns gesture, direction and bend, texture owns movement, and structure keeps layout, form, air, weight and sheen. Measured on the same quartet with map@2 palettes ([fusion-trial](phase-3a.1/fusion-trial/)):

- Flow line rose to 0.93× reseed.
- Flow structure fell to 0.15×.
- Matter structure fell to 0, because text0 and data0 share a form.

The total stayed at 3 of 12, the same as mix@1 under map@2. It was reverted, so **mix@1 is unchanged.**

**Current result** ([fusion.json](phase-3a.1/fusion.json)), 3 of 12 beyond reseed:

- Flow structure (1.29×)
- Matter line (1.26×)
- Matter colour (3.66×)

Flow and Echo colour fell from 3A because, under map@2, text0's own palette is now also dark. Removing the colour source therefore changes the ground less. That is a coincidence of this quartet, not a regression in Fusion.

**Conclusion:** control partitioning cannot make one of four sources outweigh a full reseed without letting it dominate. **Keep all Fusion roles except colour experimental.**

## 4 · Palette flexibility (map@2)

- **Text, data, file and audio inputs** now take their palette from a byte of the statistics hash that the seed does not use. Each of these kinds can now reach all eight palettes. Under map@1 the kind fixed the set: files were always nocturne, ember or indigo, and so on.
- **Images** keep their measured inks and a light or dark ground chosen from measured lightness.
- The explanation line says the palette carries no meaning.

Corpus spread ([palettes.json](phase-3a.1/palettes.json)):

| Kind | Palettes reached | Corpus size |
|---|---:|---:|
| Text | 5 | 10 |
| Data | 6 | 10 |
| File | 8 | 18 |

A unit test requires at least 7 for each kind over 48 inputs.

**Compatibility:**
- Structural distances use a neutral palette and are unaffected.
- Projects record `map@2`, and `map@1` projects still validate and render unchanged.
- Legacy Studio IDs are unchanged, because the mood, word, date and fixed-drive tests still pass.
- Universal single-input IDs changed. Universal projects were never shareable as recipes, so no released ID is affected.

## 5 · Housekeeping

- **TypeScript:** `npm run typecheck` runs `astro sync && tsc --noEmit`. Without `astro sync`, a clean checkout fails with 32 errors because Astro's generated `.astro/types.d.ts` is missing. Verified on a fresh clone (see Tests).
- **Large images:** the two 2.3–2.9 MB Phase 3A export PNGs were re-encoded as 1600 × 2000 JPEG at quality 90 (330 and 280 KB). The PNGs remain in history, which was not rewritten. The differentiation tool no longer writes full-size PNGs when `OUT` is set.
- **Dependencies:** none added.
- **Assets added:** 536 KB of photos, 150 KB of compressed fixtures, 152 KB of audio test tones, and 4.8 MB of review sheets and blind materials.

## Tests

- **Unit tests:** `npx vitest run` → **96/96** in 7 files. That is the 77 from 3A plus 17 audio header and plan tests and 2 palette tests. An existing test gained a `map@1` compatibility assertion.
- **Build:** `npm run build` → 10 pages.
- **TypeScript:** `npm run typecheck` passes on a fresh clone of this branch after `npm ci`.
- **Differentiation:** `OUT=docs/phase-3a.1/ node --experimental-strip-types tools/differentiation.mjs` exits 0, with the gate passing and Fusion passing only its detection floor.
- **Not run:** `qa-universal.mjs` and the full `qa-studio.mjs`, which need Firefox and WebKit or system Chrome.

## Production readiness

| Ready for wider lab use | Experimental |
|---|---|
| Text and data in Flow and Echo | Fusion line, texture and structure roles |
| Images up to 24 MP on any device class, 50 MP on desktop | Images over 24 MP: scaled decoding is Chromium-verified only |
| Audio of 10 minutes or less in any supported format, and longer MP3, Ogg, WebM, WAV and FLAC as a prefix | Long M4A (refused), and unknown-length audio over 1 MiB (refused) |
| map@2 palettes | Arbitrary and compressed files, all media: convergence measured in Echo and seen in Matter |
| | Matter for non-audio inputs: few forms |
| | Uniform and sparse inputs, and texture-only photos such as grass and gravel |

## Recommended Phase 3B artistic work

1. **Fusion as composition, not control partitioning.**
   - Give each source a visible voice: in Flow, a secondary spine or a braided strand group per line source; in Echo, concentric rings or score systems per source; in Matter, a composite form with one segment or band per source.
   - Then re-test against the reseed baseline.
2. **Matter form vocabulary.**
   - Today 4 forms are chosen by thresholds.
   - Make form continuous: interpolate profile, twist and aperture from statistics, so that high-entropy files and similar texts don't share one vessel.
3. **Echo for high-entropy and low-structure input.**
   - Use the byte or field histogram's shape (multimodality, run lengths) to choose among more layouts than score and orbit.
4. **Photo descriptors that separate textures.**
   - Add an orientation histogram and a scale estimate (for example, edge density at two resolutions), so that grass and gravel or coins and the deep field diverge.
5. **Streaming audio decode with WebCodecs `AudioDecoder`.**
   - This would analyse long M4A files and bound memory structurally instead of by estimate.
   - It is an engineering item, but it unblocks the M4A refusal.

## Founder decisions

- Accept the new refusals (long M4A, unknown-length audio, phone-class caps) or set different budgets.
- Run the blind review yourself, or have a facilitator regenerate it with a private seed first.
- Measure Firefox, WebKit and a real phone before widening access.
- Choose the Phase 3B priorities. No next phase is authorized by this report.
