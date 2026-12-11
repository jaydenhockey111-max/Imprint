# Imprint 2.0 strategy: Everything leaves an imprint

**Status: approved by the founder (Phase 2C, 2026-12-11), with revisions to S7, R2, R5, R6 and R7 and the new decision P4 (§10). Nothing in this document is implemented. Nothing in it is validated with customers.** Where a statement rests on evidence, the evidence is named. Everything else is a hypothesis.

Companion documents:
- `docs/universal-input-architecture.md`: how any input becomes artwork.
- `docs/retention-and-monetization.md`: collections, sharing and revenue.
- `docs/agent-compatibility.md`: the Claude Code / Codex handoff.
- `docs/roadmap.md`: the revised phase plan and acceptance criteria.

---

## 1. The decision in one paragraph

Imprint moves from "a personalized wallpaper studio that starts with music" to **a universal personal art platform**. Brand line: **Everything leaves an imprint.** Promise: **Turn anything into something beautiful.** A person pastes, types, records, uploads or combines almost anything. Imprint shows what it becomes as artwork, in three distinct mediums, reproducibly and on their own device. The hook is the reveal: *what does this become?* The business problem this is meant to fix is real. Phase 2B gave people a reason to make one piece. It did not give them a reason to come back, to share, or to pay.

## 2. What the evidence actually says (and does not)

| Claim | Status | Basis |
|---|---|---|
| The engines make attractive, distinctive art from audio and composed moods | **Evidence (internal only)** | Phases 1–2B renders, exports and founder review. No external audience has judged them. |
| One input can be drawn three clearly different ways | **Evidence** | Phase 2B QA: pixel-hash check across Flow, Echo and Matter; visual inspection of exports. |
| Local, deterministic, private generation works in the browser | **Evidence** | Worker pipeline, recipe links reproduce IDs, no network requests in QA. Chromium in a container only; no real phones yet. |
| Non-audio inputs (text, images, data, files) will produce art that looks *different per input* | **Hypothesis** | Untested. The current pipeline funnels everything through one audio-shaped feature vector, so convergence is a real risk (§6). |
| People find "what does my X become?" surprising enough to try more than once | **Hypothesis** | No user sessions have been run in any phase. |
| People will share the transformation | **Hypothesis** | No sharing data. Analytics are not built (D6). |
| People will pay for editions, prints or commercial licences | **Hypothesis** | No price test, no purchase, no waitlist. |
| "Turn anything into art" is a defensible position | **Hypothesis, weak** | Many free tools already turn text, images or data into generative visuals. Our difference must be quality, reproducibility and privacy, not the idea. |

## 3. Critical review of the founder's assumptions

The direction is reasonable. These are the places it can fail, stated plainly.

1. **"Anything" is a promise the engine cannot yet keep.** Today every input becomes the same 96-step, 16-band feature shape that was designed for sound. A paragraph, a photograph and a spreadsheet pushed through that shape may all come out as "a sweep of silk with some bumps". If the outputs look alike, the hook (*what does this become?*) collapses on the second try. **This is the single biggest risk. It must be tested before any UI is built.** It is why Phase 3A is an engine-and-lab phase with a measurable differentiation gate.
2. **Novelty is not retention.** "What does my CSV look like?" is a strong first minute and a weak tenth visit. The reasons to return in this plan are collections, anniversaries and reinterpretation. None is proven, and all compete with apps people already use for memories (Photos, journaling apps).
3. **Breadth dilutes the story.** "Turn anything into something beautiful" is harder to market than "your song as a poster". Each input type needs its own reason to care: a wedding vow, a child's drawing, a year of running data. The landing must lead with a few concrete, emotional examples, not a list of file types.
4. **Meaningful inputs raise the privacy stakes.** Journals, conversations and photos are far more sensitive than a song. Any server step (print fulfilment, cloud sync, sharing previews) becomes a trust problem. Local-first is a strength only if it stays absolute by default.
5. **Honesty limits the magic.** We will not claim to understand a journal's emotions or a photo's subject. Users of AI products now expect "it understood me". Statistical mappings can feel shallow next to that, unless the reveal makes the mapping itself delightful ("your longest sentence became this sweep"). That explanation layer is product work, not decoration.
6. **The fingerprint mode can feel like a gimmick.** Turning any file into art from bytes is fun once. It also invites misreading ("my tax return looks sad"). It must be explicitly labelled as a fingerprint, with no meaning implied.
7. **Monetization still has no evidence.** Five candidate offers are listed. None has a single data point. Client-side code can't *enforce* payment (CLAUDE.md rule 3), so paid digital offers need verified entitlements (server-side) or must rest on value people choose to pay for. Purchase-interest experiments decide the first offer (decisions S7, R5, R6).
8. **Scope risk for a small team.** Universal input, collections, video reveals, combinations and four revenue streams are several products. The sequence below builds them one gate at a time and kills ideas that fail their gate.

## 4. Positioning

- **Brand line:** Everything leaves an imprint.
- **Promise:** Turn anything into something beautiful.
- **Proof points (each must be true before it's claimed on the site):** made on your device; the same input always makes the same piece; every piece says what it was made from; three ways to see it.
- **Lead examples (hypotheses to test with users):** a song you love; a name or a date; a letter, vow or poem; a photograph; a year of your own data (steps, runs, spending categories); a combination of two people's inputs.
- **What we don't say:** "AI", "understands your memories", "reads your emotions", "unique encryption of your memory", "the art contains your file".

## 5. The customer journey: Import → Transform → Discover → Personalize → Collect → Share or Own

| Step | What the person does | What must be true |
|---|---|---|
| **Import** | One surface: type or paste, drop a file, record, or pick an example. No choice of "input type" or engine first. | The input type is detected locally. Unsupported or risky files are refused politely. Nothing is uploaded. |
| **Transform** | A short, cinematic reveal: the input visibly becomes the piece. Reduced-motion users get a still before/after. | First preview in about 1 s on a mid-range phone (target, unmeasured). The reveal reuses the existing signature-transformation techniques. |
| **Discover** | See the same input as Flow, Echo and Matter. See *why* it looks like this ("12 sentences became 12 swells"). | Honest, input-specific explanations generated from the mapping, never invented meaning. |
| **Personalize** | Palette, arrangement, the existing controls, an optional inscription; add a second input to combine. | Existing Studio controls are reused, not rebuilt. |
| **Collect** | Save to a local collection; group by person, year or theme; revisit later. | Local-first storage (IndexedDB) of derived features and settings. The raw input is not stored unless the person asks. |
| **Share or Own** | A privacy-safe share card or reveal clip, an invitation for the recipient to transform their own input; download wallpapers; later, order a print. | No original text, image or data in shared links by default (extends founder decision P2). |

The first transformation should surprise. The design response is speed plus reveal plus three mediums at once, not more controls. Avoid chat interfaces, dashboards, feature grids and template SaaS layouts. Keep the Phase 2B design language, typography and room-takes-the-palette identity.

## 6. Product architecture in brief

The detailed design is `docs/universal-input-architecture.md`. In short:

1. **Adapters**, one per input family (text, image, audio, data, PDF text, file fingerprint), each versioned, each running in a Worker, each returning a **descriptor set**: documented, quantized statistics with no raw content.
2. A versioned **mapping** turns descriptors into the existing feature shape (so Flow, Echo and Matter keep working unchanged) **plus structural choices**: gesture, Echo layout, Matter form, palette tendency and density. Structural choice is what keeps a photo from looking like a poem.
3. A **combination** step merges several inputs by giving each one a role (time, texture, colour, structure) rather than averaging them into grey.
4. **Provenance** records the input kinds, adapter and mapping versions, never the content. The artwork ID covers all of it.

## 7. What we keep unchanged

FLOW (`flow@2`), MATTER (`matter@2`), ECHO (`echo@1`); deterministic generation and versioning; audio analysis (`analyze.ts`); streaming PNG export and tiled Matter export; recipe links and private-by-default sealing; the landing's signature transformation techniques; the design language and typography; reduced-motion and no-WebGL fallbacks; all vendored skills, tests and tools. New behaviour arrives as new versions (`flow@3` and so on) only if geometry must change; old configs stay renderable.

## 8. Recommended implementation sequence

Each phase needs founder approval to start. Acceptance criteria are in `docs/roadmap.md`.

1. **Phase 2C (this): strategy and handoff.** Documents, AGENTS.md, Codex skill discovery. Done when the founder approves.
2. **Phase 3A: universal transformation engine (lab only).** Adapters for text, image, data/CSV and file fingerprint, plus the audio wrapper; mappings; combination; a creative-lab review page with a test corpus. **Gate: measured differentiation.** If text, image and data pieces don't look clearly different from each other and from moods, stop and rework the mappings before any product UI.
3. **Phase 3B: user evidence.** 10–15 moderated sessions with lab-quality outputs: which inputs people bring, whether the reveal surprises them, and what they would do next. This is cheaper than building the UI first.
4. **Phase 3C: universal Studio.** One input surface, the reveal, Discover, and the existing Personalize controls. Studio and landing redesign happen here, not before.
5. **Phase 4A: collections (local-first).** Save, organize, revisit, combine, yearly collections, export a collection as a contact sheet or PDF book.
6. **Phase 4B: sharing.** Privacy-safe cards, before/after, reveal clips (a MediaRecorder spike first), challenge links.
7. **Phase 5: commercial validation.** Transparent purchase-interest experiments across premium digital editions, Fusion gift editions, animated editions, creator bundles and prints; then one real offer with a hosted checkout, verified entitlements where needed and a refunded test purchase.
8. **Phase 6:** launch QA, real devices, performance, legal; then project skills from the established conventions.

PDF input moves to Phase 3C or later, behind a security review (see the architecture doc §7).

## 9. Business model and success measures

| Stage | Mechanism |
|---|---|
| Acquisition | Curiosity about transforming anything into art |
| Activation | An immediate, surprising and beautiful result |
| Retention | Experimentation, personal archives, reinterpretation and Fusion |
| Virality | Transformation reveals, challenges and privacy-safe sharing |
| Revenue | Valuable personalized products and services that customers demonstrate willingness to buy |

All commercial assumptions remain hypotheses until tested. Measures (none measured yet): reach a revealed piece; try a second, different input; reopen the library within 30 days; voluntary shares per piece; completed purchases (not page views or sign-ups). Measurement starts with observed sessions and a few individually approved, privacy-conscious events (R7); never input content, file names, sensitive features or personal configs.

## 10. Founder decisions (final, 2026-12-11)

| ID | Final decision (founder, 2026-12-11) |
|---|---|
| S1 | **Approved.** Positioning: *Everything leaves an imprint* / *Turn anything into something beautiful*. The landing headline is tested with users before marketing spend. |
| S2 | **Approved.** Engine and lab (3A) → user evidence (3B) → universal Studio and landing (3C). |
| S3 | **Approved.** 3A inputs: text, image, data/CSV, file fingerprint, plus the audio wrapper. PDF after a security review. |
| S4 | **Approved.** Raw inputs are not stored by default; "keep the original on this device" is an explicit choice. |
| S5 | **Approved.** No original content in shared links or files by default; disclosure is explicit. Tightened by P4. |
| S6 | **Approved.** Fingerprint mode is always labelled "digital fingerprint · no meaning read". |
| S7 | **Revised.** No commitment to prints as the first paid product. Test demand across premium digital editions, Fusion gift editions, animated editions, creator bundles and physical prints. Choose by demonstrated demand, contribution margin, implementation complexity and operational burden. |
| S8 | **Approved.** Music stays as one of 3–4 lead examples, chosen after 3B. |
| S9 | **Approved.** Claude Code and Codex share the repository through `CLAUDE.md`, `AGENTS.md` and `.agents/skills`. |
| R1 | **Approved.** Local-first library in IndexedDB; export/import as the backup. |
| R2 | **Revised.** Prohibited: manipulative engagement mechanics, artificial scarcity, meaningless streaks. Allowed: genuine recurring experiences, creative challenges, new mediums, monthly collections, annual retrospectives, and optional user-controlled reminders if later justified. |
| R3 | **Approved.** Before/after shares show an abstracted input, never the content by default. |
| R4 | **Approved.** Reveal-clip spike before committing to animated editions. |
| R5 | **Revised.** No permanent revenue sequence before customer validation. Transparent purchase-interest experiments decide the first offer. Physical products are promising but carry fulfilment and operational complexity. |
| R6 | **Revised.** The core creation experience stays free, accessible and compelling. There is **no** rule that everything browser-generated must be free: premium digital convenience, curated bundles, enhanced exports, commercial rights and optional server-side services are legitimate. Client-side restrictions are never presented as secure payment enforcement; verified entitlements are used where needed. Private inputs stay local unless the user explicitly authorizes otherwise. |
| R7 | **Revised.** No custom analytics platform before validation. Start with observed user sessions and minimal, privacy-conscious measurement. Each event is approved before implementation. Analytics never collect raw inputs, private file names, sensitive derived features or personal artwork configurations. |
| P4 | **New, approved.** Sharing defaults to **image only**. Reproducible recipe sharing is explicit and discloses possible information leakage. Sensitive features are coarsened or omitted where appropriate. Sealing, hashing and statistical extraction are never described as encryption or guaranteed anonymization. The artwork itself may reveal aspects of its source. Private source metadata is stripped from exports by default. Raw originals are kept only with explicit consent. |
