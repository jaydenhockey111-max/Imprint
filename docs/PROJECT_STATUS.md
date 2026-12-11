# Imprint: project status

**Updated 2026-12-11 · Branch `claude/amazing-hopper-c7jzx6` (from `a052445`) · Phase 2A complete, awaiting founder approval. Phase 2B has not started.**

## Positioning (founder-approved, Phase 1.75 revisions)

**Art that feels like you.** Imprint is a personalized generative art studio inspired by music, mood, identity and imagination. Music is the main marketing angle, not a limit on creation: the first-time path needs no audio, microphone, account or external service. Turning real audio into art is a signature feature, and audio-derived pieces are always labelled apart from composed ones.

| # | Founder decision |
|---|---|
| D1 | Approved with broader positioning (above). |
| D2 | FLOW is the only production studio engine. MATTER and ECHO stay in the creative lab. |
| D3 | Tasteful, removable Imprint mark on social exports (square, story). |
| D4 | Only original or properly licensed demo audio; synthetic demonstrations clearly labelled. No unauthorized music. |
| D5 | Listen (microphone) is an experimental secondary feature, not the primary journey. |
| D6 | Minimal privacy-friendly analytics planned for later; nothing implemented. |
| D7 | Phase 2 scope approved, revised into 2A (studio) and 2B (landing). |

## What works now

| Area | State | Where |
|---|---|---|
| Studio | `/studio/`: canvas-first, desktop and mobile layouts, undo/redo/reset, local persistence | `src/components/Studio.tsx` |
| No-audio creation | Six moods (serene, euphoric, melancholic, energetic, ethereal, intense), each its own composition and starting controls | `src/engine/studio/moods.ts` |
| Variations | Six seeded variations, "Six more", "Surprise me" | Studio |
| Controls | 8 palettes; Texture, Movement, Gesture; finer controls (curvature, space, sheen, ink, seed); title, date, inscription plate | Studio |
| Sound | Local file upload (up to 10 min analysed, 120 MB), section picker with playback, four synthetic demos (labelled), Listen (experimental, 30 s) | `src/studio/audio.ts` |
| Formats | Phone 1290×2796, Desktop 3840×2160, Square 2160×2160, Story 1080×1920, Poster 4800×6000 at 300 ppi; recomposed per format; safe-zone overlays | `src/engine/studio/formats.ts` |
| Export | Streaming PNG in a Worker, plate and mark composited; Web Share where the browser supports files | `src/engine/png.ts`, `export.ts` |
| Sharing | Recipe link in the URL fragment: settings and quantized derived features, never audio or personal text | `src/engine/studio/project.ts` |
| Landing | Headline, copy and Create actions point to the Studio; three-styles section removed | `src/pages/index.astro` |
| Creative lab | Unchanged: FLOW, MATTER, ECHO explorers | `/creative-lab/` |

## Verified (Chromium 1.63 in this container, 2026-12-11)

`node tools/qa-studio.mjs` against `astro build` + `astro preview`: **26/26 checks passed**; `npx vitest run`: **32/32 tests passed**. Details and timings: `docs/phase-2a-report.md`, `docs/phase-2a/qa-results.json`, screenshots in `docs/phase-2a/shots/`.

## Not verified / known limits

- **No real-device testing.** Mobile results are Chromium emulation at 390×844. Listen was tested only with Chromium's fake capture device; this container has no microphone.
- **Chromium only.** Safari and Firefox were not run. `:has()`, `CompressionStream('deflate-raw')`, `AudioWorklet` and file sharing need checks there (see the report).
- **Demo audio is synthetic.** No licensed music yet (D4).
- **Rendering differs slightly across browsers.** Same config, same composition; pixels are not guaranteed identical.
- Performance was measured on this container's CPU only. LCP/INP/CLS were not measured in this phase.

## Next (each needs founder approval)

1. **Phase 2B:** landing refinement after the studio review (repositioning doc §7 patterns, "Where it lives", "Bring any song").
2. Real-device pass: iPhone and Android for Listen, export memory at poster size, layout.
3. Licensed demo music (D4). Analytics plan (D6), privacy-friendly, not built.
4. Later: monetization pilot, launch QA (see `docs/roadmap.md`).
