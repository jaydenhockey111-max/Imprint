> **Historical record.** The roadmap as it stood at Phase 1.5 (commit 8214a3f). The current roadmap is `docs/roadmap.md`.

# Imprint implementation roadmap

**Status:** Proposed. Each phase starts only after owner approval. Each ends with a demo, real screenshots and a short report: what works, measured results, failures, open risks.

Durations are rough effort ranges for agent-assisted work. They are not promises.

---

## Phase 0: Preparation ✅ (this session)

Done: repo and environment audit, 38 project skills vendored and verified, `CLAUDE.md`, architecture ADR, visual and market research, this roadmap.
Open: reference video frames (blocked), owner decisions below.

## Phase 1: Art prototypes and landing directions (decision phase)

**Goal:** choose the art and visual direction with the owner before engineering anything heavy.
**Skills:** `algorithmic-art` (lead), `design-taste-frontend`, `frontend-design`, `interactive-topography`, `canvas-design`, `no-ai-design-slop`.

1. Write an algorithmic philosophy (per `algorithmic-art`) for each family:
   - **A. Contour/flow-field linework:** collision-aware streamlines over a noise field warped by the amplitude envelope; contour bands at loud passages.
   - **B. Spectral particle sculpture:** a particle volume whose radial profile follows spectral bands and whose turbulence follows flux and onsets. Rendered in WebGL.
   - **C. Radial harmonic engraving:** concentric guilloché-like engraved rings whose harmonics come from band energies. Rhythm sets the ring spacing.
2. Build standalone seeded prototype pages (local p5 or plain canvas; not production code). Each gets a seed field, sliders, and a "save config" JSON.
3. Produce a **contact sheet of 24 seeds per family**, rendered headlessly to PNG, so the owner can judge variety and the quality floor.
4. Two **landing direction** static mockups (HTML, real generated art, no stock photos):
   - **Direction 1, "Gallery":** ivory, editorial serif, asymmetric hero with one large framed piece, a museum-label caption.
   - **Direction 2, "Instrument":** a darker ink section for the hero, live canvas, precision-software type, gold as a hairline accent.
5. Contrast and type tests for the token candidates. Check font licenses.

**Exit criteria:** the owner picks families to keep or refine, a landing direction, and a font pairing. The Taste checker runs on both mockups and its results are reported.

## Phase 2: Deterministic engine and local audio pipeline

**Skills:** `algorithmic-art`, `webapp-testing`.

1. Scaffold Astro + TS + Vitest + Playwright (pinned 1.63). CI-ready `npm test`.
2. `src/engine`: config schema, stable serialization and hash, PRNG, noise, palettes.
3. Port the chosen families to engine modules with Canvas2D/SVG/Three adapters.
4. Audio: decode → mono/resample → Worker feature extraction (envelope, bands, centroid/flux, onsets/tempo, silence), cancellable, with progress.
5. Date/text seeding (local hash).
6. **Tests:** golden-config snapshots (same config → same SVG/pixel hash in Node and Chromium), feature fixtures (silence, 0.5 s clip, a clipped/loud file, a 10-minute file, an unsupported codec, a corrupt file), cross-browser feature drift after quantization (Chromium plus whatever is available; report what wasn't tested).

**Exit:** a test report with real numbers; the documented feature → geometry mapping.

## Phase 3: Studio and responsive interaction

**Skills:** `design-taste-frontend`, `vercel-react-best-practices`, `gsap-react`, `web-design-guidelines`.

1. React Studio island: file picker, optional recording (permission prompt, visible recording state, cancel), date/text alternative.
2. A prominent canvas plus controls (style/family, palette, density, flow, typography, layout/aspect), a seed randomizer, undo/redo, reset, and local save (`localStorage`, versioned).
3. Print-proportion preview (frames for 4:5, 2:3, 1:1) with an optional title/date typography layer.
4. Mobile: canvas first, controls in an accessible bottom sheet. Keyboard-operable sliders, labels and live regions for progress.
5. Adaptive quality (DPR caps, particle budgets), and pausing when hidden or offscreen.

**Exit:** the full creation flow works at 1440×900, 390×844 and 768 px; keyboard-only run-through; screenshots critiqued.

## Phase 4: Cinematic landing and accessibility fallbacks

**Skills:** `build-threejs-scroll-worlds`, `threejs`, `gsap-scrolltrigger`, `scroll-scrubbed-visual-sequence`, `scroll-scrubbed-word-reveal`, `3d-retina-resolution`, `design-taste-frontend`, `audit-reference-originality`.

1. Landing hero: headline plus CTA ("Create your imprint") visible immediately. A living seeded artwork with a static poster fallback. Show what customers receive before abstract storytelling.
2. **Transformation scene** (one, scroll-scrubbed, never locked): waveform → particles → finished artwork, with readable text beats, a skip link, and a reduced-motion static sequence.
3. Gallery: three families with real outputs and their input types ("a 40-second voicemail", "a wedding date").
4. About / privacy / help pages with honest explanations of local processing and reproducibility.
5. Lazy-load Three.js. Handle WebGL context loss and restore. Static fallback without WebGL.

**Exit:** LCP/INP/CLS measured (stating the device/throttling profile), Taste gate result, originality audit, reduced-motion screenshots.

## Phase 5: Export and real monetization pilot

**Owner decisions are needed first** (see below). **Skills:** `webapp-testing`, `canvas-design`.

1. Free preview export (on-screen resolution; whether to watermark is an owner decision).
2. High-res tiled export in a Worker with per-device memory caps. Verify exact pixel dimensions and DPI metadata. SVG for families A and C if the quality holds.
3. Payment: a hosted checkout from a real provider. Options to evaluate: Stripe Payment Links; Lemon Squeezy or Paddle (merchant of record, which handles sales tax/VAT). **Paid high-res delivery must be fulfilled server-side**: a webhook-verified serverless function renders or unlocks the file, or the owner fulfills manually from the saved config at first. No client-side "unlock".
4. Review page: final composition, format, resolution, price and delivery terms in plain language. Refund policy and terms.
5. If the owner is a minor, a parent or guardian must own the payment account and contracts.

**Exit:** one real end-to-end test purchase (owner's card, refunded) with evidence. Until then the product is not "launched".

## Phase 6: Browser QA, performance and launch review

**Skills:** `webapp-testing`, `optimize-web-animations`, `web-design-guidelines`, `audit-ai-design-slop`, `stitched-full-page-capture`, plus one vetted a11y skill.

- Playwright matrix (Chromium here; WebKit/Firefox if available; report the gaps), at 1440/1024/768/390/360 widths.
- Accessibility: keyboard, focus order, contrast, screen-reader labels, reduced motion, zoom 200%.
- Performance: Lighthouse-style lab runs plus a long-session memory check (open the Studio for 10 min and regenerate 100×).
- Privacy: a network log during the full creation flow must show zero requests carrying audio or features.
- Launch checklist: legal pages, analytics decision (privacy-preserving or none), error reporting decision.

## Phase 7: Project skills from real conventions

**Skill:** `skill-creator`. Create `imprint-brand`, `imprint-generative-engine`, `imprint-motion`, `imprint-audio`, `imprint-export` and `imprint-quality-gate` from the conventions actually established. Include regression checks (token contrast, golden configs, gate scripts).

---

## Owner decisions needed

| # | Decision | Needed before | My recommendation |
|---|---|---|---|
| 1 | Approve the stack (Astro + React island + Three.js + GSAP) | Phase 2 | Approve |
| 2 | Accept the Taste conflict resolution (one scroll/3D scene despite Taste's "tech only" rule) | Phase 1 | Accept |
| 3 | Font budget: open-license (free) or a paid foundry license | Phase 1 exit | Start with OFL; revisit for launch |
| 4 | Pricing hypothesis: the market scan shows competitor prints at about $40–60; is $9 digital too low? | Phase 5 | Test $15–19 for the digital high-res in the pilot |
| 5 | Payment provider and who owns the account (guardian if needed) | Phase 5 | Merchant of record (Lemon Squeezy/Paddle) to offload sales tax; verify current fees |
| 6 | Optional "signature trace" (a legible waveform layer) to meet the market's literal-waveform expectation | Phase 1 | Prototype it as an option |
| 7 | Provide reference video frames, or allow youtube.com for the environment | Phase 1 | Optional; the spec's transcript notes suffice to start |
| 8 | Add python `playwright` to an environment setup script | Phase 2 | Not needed; we use Node Playwright |

## Top risks

1. **Differentiation:** literal soundwave prints are an established, cheap, crowded category. Imprint has to win on aesthetics alone. Validate with real people early, using Phase 1 contact sheets.
2. **Feature → art legibility:** if users can't see their recording in the art, it may feel random. Mitigation: visible mapping explanations and an optional trace.
3. **Mobile memory:** high-res export on iOS Safari. Mitigation: tiling, caps, and server-free fallback sizes.
4. **Determinism across browsers:** audio decoding and floating-point differences. Mitigation: quantized features, versioned algorithms, and honest wording.
5. **Licensing:** the GSAP standard license wording, font licenses, and Remotion (if used). These need an owner read before launch.
