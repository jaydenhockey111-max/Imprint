# Imprint: project status

**Updated 2026-12-11 · Branch `claude/vibrant-wright-vvktsi` (from Phase 2A `5132de6`) · Phase 2B complete, awaiting founder approval. Monetization, acquisition and later phases have not started.**

## Positioning (founder-approved, Phase 1.75 revisions)

**Art that feels like you.** Imprint is a personalized generative art studio inspired by music, mood, identity and imagination. Music is the main marketing angle, not a limit on creation: the first-time path needs no audio, microphone, account or external service. Turning real audio into art is a signature feature, and audio-derived pieces are always labelled apart from composed ones.

| # | Founder decision |
|---|---|
| D1 | Approved with broader positioning (above). |
| D2 | FLOW is the only production studio engine. MATTER and ECHO stay in the creative lab. **Phase 2B (per its brief) restored ECHO and MATTER to the Studio beside FLOW (default); pending founder approval.** |
| D3 | Tasteful, removable Imprint mark on social exports (square, story). |
| D4 | Only original or properly licensed demo audio; synthetic demonstrations clearly labelled. No unauthorized music. |
| D5 | Listen (microphone) is an experimental secondary feature, not the primary journey. |
| D6 | Minimal privacy-friendly analytics planned for later; nothing implemented. |
| D7 | Phase 2 scope approved, revised into 2A (studio) and 2B (meaning, originality, creative experience). |

## What works now

| Area | State | Where |
|---|---|---|
| Studio | `/studio/`: the room takes the palette's colours; *Begin with* / the piece / *Make it yours*; undo/redo/reset, local persistence; phone layout with the piece pinned | `src/components/Studio.tsx`, `src/styles/studio.css` |
| Starting points | A feeling (six moods + intensity), a sound (file, synthetic demos, experimental Listen), a moment (a date), a word (name, initials or word). All optional, fixed visible rules, one deterministic pipeline | `src/engine/studio/moods.ts`, `score.ts` |
| Mediums | Flow (default), Echo, Matter: the same input drawn three ways, live thumbnails | `src/engine/studio/project.ts`, `src/render/echo-sheet.ts`, `src/studio/matter-view.ts` |
| Formats and export | Phone, Desktop, Square, Story, Poster (sizes unchanged); streaming PNG for all three mediums; PNG metadata records provenance | `src/engine/png.ts`, `src/workers/studio.worker.ts` |
| Wallpaper text | None by default; optional short line placed clear of clocks and docks; poster plate; social mark optional | `src/studio/plate.ts` |
| Sharing | Share card (1080×1350, the other two mediums included); recipe link reproduces the piece and invites the visitor to try their own word | Studio |
| Landing | Hero; "One word, three artworks" live exhibition; faster signature transformation; "Sized for where you'll see it" with real outputs; "Start with whatever you have" | `src/pages/index.astro`, `src/scripts/exhibit.ts` |
| Creative lab | Unchanged | `/creative-lab/` |

## Verified (Chromium 1.63 in this container, 2026-12-11)

`npx vitest run`: **43/43**. `node tools/qa-studio.mjs`: **53/53**, including 13 real exports across the three mediums, checked for size and metadata, and inspected visually (this found and fixed a Matter tile-seam bug). Lab vitals: landing LCP 148 ms, CLS 0. Studio has about 1.3 s of main-thread blocking from Matter's first draw on *software* WebGL. Details: `docs/phase-2b-report.md`; screenshots and results in `docs/phase-2b/` (before/after, QA shots, downscaled exports).

## Not verified / known limits

- **No real devices; Chromium only.** Matter's WebGL cost and memory on phones are unknown. Safari needs 16.4+ for Echo in the Worker and for recipe links.
- **References:** the Driftwave video is blocked by the network proxy, and the founder's screenshots are not in the repository. The visual originality comparison is still outstanding.
- **Taste gate fails** on structural rules that conflict with the owner-specified scroll scene, provenance captions and the editorial layout. Real findings were fixed; triage is in the report.
- Synthetic demo audio only (D4). Pixels can differ slightly across browsers and GPUs (Matter most).

## Next (each needs founder approval)

1. **Founder review of Phase 2B**: decisions listed at the end of `docs/phase-2b-report.md` (mediums, personal input in links, metadata).
2. Real-device pass: iPhone and Android for Listen, export memory at poster size, layout.
3. Licensed demo music (D4). Analytics plan (D6), privacy-friendly, not built.
4. Later: monetization pilot, launch QA (see `docs/roadmap.md`).
