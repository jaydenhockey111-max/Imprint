# Imprint implementation roadmap

**Revision 2 (Phase 1.75, 2026-12-11).** Music-first repositioning. The Phase 0–1.5 roadmap is kept at `docs/history/roadmap-v1.md`; the reasoning is in `docs/phase-1.75-repositioning.md`.

Each phase starts only after owner approval. Each ends with a demo, real screenshots and a short report: what works, measured results, failures and open risks. Durations are rough estimates for agent-assisted work, not promises.

---

## Done

| Phase | Result | Record |
|---|---|---|
| 0: Preparation | Skills vendored, `CLAUDE.md`, architecture ADR, research | `docs/skill-readiness-report.md`, `docs/architecture.md` |
| 1: Art prototypes and directions | FLOW, MATTER, ECHO; three landing directions; engine scaffold, local analysis, tests | `docs/phase-1-report.md` |
| 1.5: Creative refinement | `flow@2` silk engine and ink rasterizer, audio-driven `matter@2`, unified landing, signature sequence, worker | `docs/phase-1.5-report.md` |
| 1.75: Repositioning | Music-first product, input strategy, Studio v1 definition, this roadmap | `docs/phase-1.75-repositioning.md` |
| 2A: Core creation studio | `/studio/`: six composed moods (no audio needed), variations, palettes, Texture/Movement/Gesture, plate, undo/redo, local save; upload, synthetic demos and experimental Listen; five recomposed formats with streaming PNG export; recipe links; minimal landing update. **Awaiting founder approval.** | `docs/phase-2a-report.md`, `docs/PROJECT_STATUS.md` |

## Phase 2: Studio v1 (approved with revisions; 2A built, see above)

Founder decisions D1–D7 are recorded in `docs/PROJECT_STATUS.md`. Below is the original Phase 2 proposal, kept for reference; the founder reordered it so that no-audio creation comes first and Listen is experimental.

**Goal:** a person turns a song (including one they only stream) into a FLOW artwork for their phone, desktop, social or wall, without an account or payment.
**Skills:** `algorithmic-art`, `design-taste-frontend`, `vercel-react-best-practices`, `webapp-testing`, `web-design-guidelines`.

1. **Engine:** `source` provenance and `format` in the canonical config; safe-zone composition per format (ships as `flow@3` if geometry changes, with `flow@2` kept renderable); `composeFeatures`; streaming PNG encoder (`CompressionStream`, pHYs); recipe link codec.
2. **Inputs:** Upload (song-length files, segment picker); Listen (microphone, processing off, level meter, countdown, cancel); Compose (no audio, labelled); Demo (synthetic placeholders, labelled as placeholders until licensed music arrives).
3. **Studio page:** six variations, eight palettes, Texture/Movement/Gesture, Phone/Desktop/Square/Story/Poster with safe-zone overlays, title plate with provenance, undo/reset, local save, PNG export in the Worker, Web Share, recipe link.
4. **Tests:** golden configs per format; exact export dimensions and PNG validity; recipe round-trip; provenance label present on every plate; silence, short input, a 10-minute file, a corrupt file, microphone denied.
5. **QA:** 1440×900, 1024, 768 and 390×844 in Chromium; keyboard; reduced motion; **Listen on one real iPhone and one real Android phone** (founder hardware; the container has no microphone).

**Exit:** a report with measured render and export times, export dimensions, real-device Listen results and screenshots.
**Out of scope:** the landing rewrite, payments, accounts, analytics, print fulfilment, MATTER/ECHO in the studio, animated editions.

## Phase 2B (was Phase 3): landing refinement and validation, after the studio review

**Skills:** `design-taste-frontend`, `no-ai-design-slop`, `audit-ai-design-slop`, `build-threejs-scroll-worlds`, `gsap-scrolltrigger`, `audit-reference-originality`.

1. Hero: "Your music. Your masterpiece." with one primary CTA into the Studio. Keep the art-as-room hero.
2. Re-voice the signature sequence for a song, driven by a licensed demo track.
3. New sections: "Where it lives" (lock screen, desktop and framed poster as generic outlines) and "Bring any song" (the four modes and their labels).
4. Remove the AI-looking patterns listed in the repositioning doc §7 (repeated italic accent words, the statement band, the style triptych, the centred close, eyebrow labels).
5. About/privacy/help pages: local processing, provenance and reproducibility.
6. **Validation:** 10–15 moderated sessions (can a streaming user make a wallpaper they would actually use within 3 minutes?); founder real-hardware review; LCP/INP/CLS measured with stated conditions.

## Phase 4: Monetization pilot (owner decisions first)

Pick one or two experiments from the repositioning doc §6: printed poster via print-on-demand (server render from the recipe, with explicit consent and features only), pay-what-you-want, gift edition, musician licence. These need a hosted checkout or a merchant of record and server-side fulfilment; client-side gating is never security. If the owner is a minor, a parent or guardian owns the payment account and contracts. Legal check on song and artist names on sold prints first.

**Exit:** one real end-to-end purchase (the owner's card, refunded) with evidence. Until then the product is not "launched".

## Phase 5: Browser QA, performance and launch review

Playwright matrix (Chromium here; WebKit and Firefox if available; report the gaps) at 1440/1024/768/390/360; accessibility (keyboard, focus, contrast, screen readers, reduced motion, 200% zoom); long-session memory (Studio open 10 minutes, 100 regenerations); privacy (the network log during the full flow shows no audio or features leaving the device, except an opted-in print order); legal pages; trademark search for the name and tagline.

## Phase 6: Project skills from real conventions

`skill-creator`: `imprint-brand`, `imprint-generative-engine`, `imprint-motion`, `imprint-audio`, `imprint-export`, `imprint-quality-gate`, built from the conventions actually established.

---

## Owner decisions needed now

See `docs/phase-1.75-repositioning.md` §11 (D1–D7): positioning, FLOW-only studio, the social mark, demo music sourcing, Listen in Phase 2, analytics, and the Phase 2 scope.

## Top risks

See `docs/phase-1.75-repositioning.md` §10. The three that decide the product: microphone quality on real phones (R1), whether people see *their* song in the art (R2), and whether anyone pays for prints (R5).
