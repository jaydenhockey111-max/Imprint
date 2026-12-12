# Imprint implementation roadmap

**Revision 3 (Phase 2C, 2026-12-11): approved by the founder, with revisions S7, R2, R5, R6, R7 and new decision P4 (see `docs/imprint-2.0-strategy.md` §10).** Phase 3A was authorized on 2026-12-12 and is [awaiting founder review](phase-3a-report.md). Imprint 2.0: *Everything leaves an imprint.* The music-first roadmap (Revision 2) is kept at `docs/history/roadmap-v2-music-first.md`, and the first one at `docs/history/roadmap-v1.md`. The reasoning is in `docs/imprint-2.0-strategy.md`.

Each phase starts only after owner approval. Each ends with a demo, real screenshots and a short report: what works, measured results, failures and open risks. A phase that fails its gate stops, and the plan is revised before the next phase starts.

---

## Done

| Phase | Result | Record |
|---|---|---|
| 0: Preparation | Skills vendored, `CLAUDE.md`, architecture ADR, research | `docs/skill-readiness-report.md`, `docs/architecture.md` |
| 1: Art prototypes | FLOW, MATTER, ECHO; landing directions; engine, local analysis, tests | `docs/phase-1-report.md` |
| 1.5: Creative refinement | `flow@2`, `matter@2`, unified landing, signature sequence, Worker | `docs/phase-1.5-report.md` |
| 1.75: Repositioning | Music-first product and Studio v1 definition | `docs/phase-1.75-repositioning.md` |
| 2A: Core creation studio | `/studio/`: moods, sound, formats, streaming export, recipe links | `docs/phase-2a-report.md` |
| 2B: Meaning and originality | Personal inputs (feeling, date, word); Flow, Echo and Matter in the Studio; landing exhibition. Follow-ups P1–P3 (private links, clean metadata, no-WebGL fallback). **Provisionally approved, pending independent QA and founder visual review.** | `docs/phase-2b-report.md`, `docs/PROJECT_STATUS.md` |
| 2C: Imprint 2.0 strategy and handoff | Strategy, universal input architecture, retention and monetization plan, Claude/Codex handoff (`AGENTS.md`, `.agents/skills`). No product code changed. **Approved 2026-12-11.** | `docs/imprint-2.0-strategy.md` and companions |

## Phase 3A: Universal transformation engine (lab only)

**Goal:** prove that text, images, data and arbitrary files become art that is beautiful, *different per input*, deterministic and private, using the existing engines. No Studio or landing redesign.
**Skills:** `algorithmic-art` (lead), `canvas-design`, `webapp-testing`, `optimize-web-animations` (Worker performance).
**Build:** the adapters (`text@1`, `image@1`, `audio@1` wrapper, `data@1`, `file@1`), `map@1`, `mix@1`, Worker analysis with limits and cancellation, a creative-lab review page, a synthetic or original test corpus, and a differentiation tool. Design: `docs/universal-input-architecture.md`.
**Acceptance criteria:**
1. Same input → same config and ID (3 runs; Worker and Node).
2. All Phase 2B tests pass; existing audio, mood, word and date IDs are unchanged.
3. Sensitivity cases (architecture §4.5) pass; trivial edits don't change the ID.
4. **Gate:** structural differentiation on palette-neutral renders beats the seed-only baseline (architecture §10). Blind matching where the relationship is interpretable (text, image, data); for files, reproducibility, differentiation and honest provenance only.
4b. Artistic quality, input fidelity, differentiation and performance are judged independently; never trade beauty for a metric. Existing engines and creative skills first, no unnecessary rewrites.
5. Leave-one-out: every input in every combination changes the piece.
6. Every edge case (empty, one character, repeated characters, uniform or noisy image, constant data, malformed CSV, corrupt image, a 1 GB file, cancellation) gives a defined result or a typed error, never a hang.
7. No network requests during analysis; configs, links and metadata contain no input content, file names or digests.
8. Analysis time and peak memory measured for each input type, with the targets in architecture §8 met or the misses explained.
9. A contact sheet of the corpus in Flow, Echo and Matter, inspected by eye, with weak cases named.
**Exit:** if gate 4 fails, rework the mappings or propose `flow@3` geometry before Phase 3C.

## Phase 3B: User evidence (before the UI redesign)

**Goal:** learn which inputs people bring and whether the reveal surprises them, using lab-quality outputs and a simple prototype.
**Acceptance criteria:**
1. 10–15 moderated sessions, recruited outside the founder's circle where possible, with notes and consent.
2. Recorded per session: the inputs people chose, unprompted reactions to the reveal, whether they tried a second input, what they would share, and what they would pay for (stated, clearly marked as weak evidence).
3. Measurement stays minimal (R7): observed sessions first; any event is approved individually; never inputs, private file names, sensitive features or personal configs. No custom analytics platform.
4. A written decision: which 3–4 lead examples the landing will use, and whether to proceed to 3C.

## Phase 3C: Universal Studio and landing

**Goal:** Import → Transform → Discover → Personalize → Collect → Share or Own, on one input surface, in the existing design language.
**Skills:** `design-taste-frontend` (lead), `impeccable`, `no-ai-design-slop`, `vercel-react-best-practices`, `gsap-*`, `build-threejs-scroll-worlds`, `audit-reference-originality`.
**Acceptance criteria:**
1. One input surface accepts typing or pasting, dropping a file, recording, and examples; the input type is detected locally, with no type or engine picker before the first piece.
2. First preview within 1.5 s of input on a mid-range Android phone (measured on a real device) and within 0.5 s on desktop; the reveal has a reduced-motion still.
3. Discover shows all three mediums and at least three honest, input-specific readings generated from the mapping.
4. Existing Personalize controls, formats and exports keep working (2B QA suite green).
5. Sharing is **image-only by default** (P4); recipe sharing is explicit and discloses what it can reveal; tests show no input content in links, cards or metadata.
6. Accessibility: keyboard, focus, contrast and screen-reader labels; reduced motion; 390 px and 1440 px; LCP ≤ 2.5 s and CLS ≤ 0.1 measured; INP measured.
7. The originality audit is run against real reference visuals (needs the missing references, see `docs/agent-compatibility.md` §5).
8. PDF text input only if the pdf.js security review (architecture §3.6) is approved.

## Phase 4A: Local-first collections

**Acceptance criteria:**
1. Save, organize (named collections, a piece in several), revisit, reinterpret in another medium, and combine saved pieces: all work offline after the first load.
2. Originals are not stored unless the person ticks the explicit option; the stored size is shown; delete-one and clear-all work.
3. Collection export and import round-trip exactly (IDs identical).
4. Yearly or monthly views and a "year in Imprints" composition, generated on request only.
5. Collection export as a contact sheet and a printable PDF book.
6. The Phase 2B localStorage project migrates into the library.
7. No manipulative mechanics, artificial scarcity or meaningless streaks (R2). Monthly collections, annual retrospectives and challenges are allowed; reminders only optional and user-controlled, if justified.
8. Storage measured with 1,000 pieces: size, load time, memory.

## Phase 4B: Sharing the transformation

**Acceptance criteria:**
1. Before/after cards with abstracted input representations; original content only by explicit choice.
2. A reveal-clip spike: codecs, file size and time on one iPhone and one Android phone. Build it only if it's under 10 s to produce and under 8 MB.
3. Challenge links open the Studio ready for the recipient's own input; image only unless the sender explicitly shares the recipe (P4).
4. Combined pieces from two people's sealed inputs.
5. Share and challenge measurement only through individually approved, privacy-conscious events (R7).

## Phase 5: Commercial validation (owner decisions first)

No fixed revenue sequence (R5). Run transparent purchase-interest experiments across premium digital editions, Fusion gift editions, animated editions, creator bundles and physical prints. Compare on demonstrated demand, contribution margin, implementation complexity and operational burden (S7). Then build one real offer: hosted checkout or merchant of record, verified entitlements where payment must be enforced (never client-side gating presented as security), private inputs local unless the user authorizes otherwise (R6). A parent or guardian owns payment accounts and contracts if required.
**Acceptance criteria:** experiments are disclosed honestly (no fake checkout or scarcity); real pre-orders or purchases from people outside the founder's circle; one refunded end-to-end test purchase as evidence; margin and operational load written down per offer. Until then the product is not "launched".

## Phase 6: Launch QA and project skills

Browser matrix (Chromium; WebKit and Firefox where available, with gaps reported), real devices, accessibility, long-session memory, privacy network log, legal pages, trademark search for the name and tagline. Then `skill-creator`: `imprint-brand`, `imprint-generative-engine`, `imprint-inputs`, `imprint-motion`, `imprint-export`, `imprint-quality-gate`, built from established conventions and mirrored into `.agents/skills`.

---

## Owner decisions needed now

None open for 2C: all 17 decisions (S1–S9, R1–R7, P4) are final; see `docs/imprint-2.0-strategy.md` §10. The next gate is founder review of Phase 3A.

## Top risks

1. **Convergence:** different inputs look alike (Phase 3A gate).
2. **Novelty without return:** collections may not bring people back (measured from 4A).
3. **No willingness to pay:** untested (Phase 5 experiments).
4. **Sensitive inputs leak through sharing:** mitigated by image-only default sharing, explicit recipe disclosure and coarsening (P4); derived features and the art itself can still reveal aspects of the source.
5. **No real-device evidence yet** for Matter, export memory or analysis speed on phones.
