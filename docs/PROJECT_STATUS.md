# Imprint: project status

**2026-12-13 · Phase 3A.1 stabilization on `claude/phase-3a-stabilization` from `a67182f`, ready for founder review.** Phase 3A is provisionally approved as an engineering-complete, lab-only milestone. Product-promise acceptance is still withheld.

## Phase 3A.1 review gate

See the [report](phase-3a.1-report.md).

- **Long audio:** in desktop Chromium, 60-minute audio rose 2.7–4.4 GiB under 3A. It now decodes a 10-minute prefix (about 0.5 GiB) with signals byte-identical to a full decode, or is refused with a clear message for long M4A.
- **Large JPEGs:** a 48 MP JPEG fell from 250 to 59 MiB through scaled decoding.
- **Device-class limits:** phone-class limits refuse PNGs over 24 MP and audio decodes estimated above 512 MiB.
- **Not measured:** Firefox, WebKit and phones were not measured here.
- **Blind review:** rebuilt from 11 held-out inputs with new seeds. Participant sheets and the facilitator key are in separate folders.
- **Corpus:** grew to 63 entries with 8 CC0 or public-domain photographs and 8 compressed-format files. Photos clear the reseed margin in all media. Compressed files don't in Echo and converge in Matter.
- **Fusion:** 3 of 12 roles beat a reseed. A role rebalance (mix@2) was tried and rejected. Fusion stays experimental, with Phase 3B proposals.
- **Palettes (map@2):** no longer tied to input kind. Images keep their measured inks.
- **Tooling:** `npm run typecheck` works on a clean checkout.
- **Tests:** 96 of 96.
- **Next phase:** Phase 3B has not started.

**2026-12-12 · Phase 3A implemented for founder review on `astra/phase-3a-universal-engine` from `7ebe13a`.** Phase 2C and its 17 decisions stand. Phase 2B remains provisionally approved. No commercial work or deployment.

## Phase 3A review gate

The [report](phase-3a-report.md) links the 47-example lab corpus, three sheets, blind exercise, Fusion removals, exports and browser measurements. Try `/creative-lab/universal/` on the local preview. All 77 tests pass. The neutral structural medians exceed seed variation for all three mediums. Some low-information inputs converge, especially in Echo and Matter. Renderer RSS exceeded the 200 MiB goal on large inputs. Real phones, blind matching and founder artistic approval remain open. Phase 3B has not started.

## Phase 2C: Imprint 2.0 strategy and handoff (approved 2026-12-11)

**Proposed positioning:** *Everything leaves an imprint.* *Turn anything into something beautiful.* A universal personal art platform: text, images, audio, data, PDF text (later) and any file (labelled as a digital fingerprint), alone or combined, become deterministic art in Flow, Echo and Matter on the device. Statistics, never claimed meaning.

| Document | Contents |
|---|---|
| `docs/imprint-2.0-strategy.md` | Evidence against hypotheses, a critical review of the founder's assumptions, the journey (Import → Transform → Discover → Personalize → Collect → Share or Own), sequence, success measures, decisions S1–S9 |
| `docs/universal-input-architecture.md` | Adapters, descriptors, mappings, combination by role, config and provenance, limits and security, performance targets, reuse, Phase 3A acceptance criteria |
| `docs/retention-and-monetization.md` | Local-first collections, sharing the transformation, four revenue categories and why client-side gating can't protect digital ones, pilot design, decisions R1–R7 |
| `docs/agent-compatibility.md` | Shared instructions, Codex skill discovery (verified from Codex source), the skill inventory and dependencies, Claude-only capabilities, missing references, handoff checklist |
| `AGENTS.md` | Codex entry point |
| `docs/roadmap.md` | Revision 3: phases 3A–6 with acceptance criteria (Revision 2 archived in `docs/history/`) |

- **Codex compatibility (done):** `.agents/skills/<name>` directory symlinks to the 39 vendored skills in `.claude/skills/` (Codex reads `.agents/skills`, not `.claude/skills`). Caveman's upstream Apache-2.0 LICENSE was added and the skill was pinned in `.claude/skills-lock.json`. All 40 skills meet Codex's frontmatter limits. The official Codex docs site was unreachable from this container, and Codex itself was not run here.
- **No product code changed in 2C.** `npx vitest run`: 48/48 (includes the five P2 privacy tests).
- **Final decisions (17):** approved as recommended: S1–S6, S8, S9, R1, R3, R4. Revised by the founder: **S7** (no commitment to prints first; test demand across premium digital, Fusion gift, animated, creator and print offers), **R2** (no manipulation, scarcity or meaningless streaks; genuine recurring experiences and optional user-controlled reminders allowed), **R5** (no fixed revenue sequence before validation; transparent purchase-interest experiments), **R6** (core creation free; premium convenience, bundles, enhanced exports, rights and optional server services are legitimate; verified entitlements, never client-side "security"), **R7** (no custom analytics platform; observed sessions first; each event approved; never inputs, file names, sensitive features or personal configs). New **P4**: image-only sharing by default; explicit recipe sharing with disclosed leakage; coarsen or omit sensitive features; never "encryption" or "anonymization"; the artwork may reveal aspects of its source; private metadata stripped; originals kept only with consent. Full table: `docs/imprint-2.0-strategy.md` §10.
- **Added Phase 3A criteria:** quality, fidelity, structural differentiation and performance judged independently; no metric optimised at beauty's expense; blind matching where interpretable, reproducibility and provenance for arbitrary files; existing engines and skills first.
- **Business principle:** acquisition by curiosity, activation by an immediate beautiful surprise, retention by experimentation, archives, reinterpretation and Fusion, virality by reveals, challenges and privacy-safe sharing, revenue by products people demonstrably buy. All commercial assumptions are hypotheses.

## Positioning (founder-approved, Phase 1.75 revisions; superseded by Phase 2C if approved)

**Art that feels like you.** Imprint is a personalized generative art studio inspired by music, mood, identity and imagination. Music is the main marketing angle, not a limit on creation: the first-time path needs no audio, microphone, account or external service. Turning real audio into art is a signature feature, and audio-derived pieces are always labelled apart from composed ones.

| # | Founder decision |
|---|---|
| D1 | Approved with broader positioning (above). |
| D2 | ~~FLOW only~~ **Revised after Phase 2B:** FLOW, MATTER and ECHO stay in the Studio; FLOW is the default. Without WebGL, Matter explains itself and the rest of the Studio keeps working. |
| D3 | Tasteful, removable Imprint mark on social exports (square, story). |
| D4 | Only original or properly licensed demo audio; synthetic demonstrations clearly labelled. No unauthorized music. |
| D5 | Listen (microphone) is an experimental secondary feature, not the primary journey. |
| D6 | Minimal privacy-friendly analytics planned for later; nothing implemented. |
| D7 | Phase 2 scope approved, revised into 2A (studio) and 2B (meaning, originality, creative experience). |
| P1 | (Phase 2B follow-up) Keep all three mediums; degrade gracefully without WebGL. |
| P2 | Personal words and dates are not in share links by default; disclosing them is an explicit choice. |
| P3 | Exported PNG metadata carries no personal word, date or inscription by default; technical information stays. |

## Privacy follow-ups P1–P3 (done 2026-12-11)

- **P2: links.** Investigated: yes, the piece can be reproduced from derived parameters alone. For a piece shaped by a word or date, the link now carries its quantized derived features (as sound pieces already did) instead of the word or date. The visitor gets the same composition and the same artwork ID, in all three mediums. The visitor sees "Someone made this from a word they kept private", and the provenance reads "a date and a word, kept private by its maker". A checkbox, **off by default**, "Include the word and date in the link", writes them in so the visitor can see and edit them. Honest limit, stated in the Studio: the shape is a deterministic function of the input, so a determined person with the code could recover a short word or a date. This hides the input from view; it is not encryption.
- To make that possible, a piece's canonical config (and therefore its artwork ID) now records **which kinds** of personal input shaped it (`source.inputs: ['date', 'word']`), never their values. Pieces with a word or date use quantized features, so the link reproduces them exactly. Plain mood pieces and sound pieces are unchanged (unit-tested). IDs of Phase 2B word/date pieces changed; nothing was released with the old IDs.
- **P3: metadata.** The PNG `Title` is now "Imprint · *Mood*" and the `Description` names only the kinds of input ("Composed · Serene · a date and a word · not made from audio"). `Comment` keeps the ID, algorithm and size; `Software` is unchanged. Inscriptions and poster-plate text are drawn into the pixels only when the user adds them, and are never written into the metadata. The share card now hides the word or date by default too ("kept private"), with its existing "Show what made it" option.
- **P1: no WebGL.** A project saved with Matter and reopened without WebGL shows the message and a "Use Flow" action. Flow and Echo still render and export, and the share card still draws without the Matter reading (browser QA).
- Tests: `npx vitest run` **48/48** (5 new privacy tests). Browser QA (`tools/qa-studio.mjs`): desktop, landing, widths and no-WebGL **55/55**; mobile **5/5**. All headless Chromium in this container, not real devices.
- The landing exhibition's "Make this one" link includes the visitor's own word so they can keep editing it in their Studio. The Studio removes the link from the address bar once read.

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

0. **Founder review of the Phase 3A sheets and blind matching.** Decide whether to refine the experimental cases. Any subsequent phase needs separate authorization.
1. **Independent QA (Codex) and founder visual review of Phase 2B.**
2. Real-device pass: iPhone and Android for Listen, export memory at poster size, layout.
3. Licensed demo music (D4). Analytics plan (D6), privacy-friendly, not built.
4. Later: monetization pilot, launch QA (see `docs/roadmap.md`).
