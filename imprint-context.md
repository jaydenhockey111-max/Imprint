# IMPRINT — Master creative and engineering context

> **Revision 5 (Phase 2C, 2026-12-11, approved by the founder with revisions S7, R2, R5, R6, R7 and new decision P4).** Imprint 2.0: **Everything leaves an imprint.** Promise: **Turn anything into something beautiful.** Imprint becomes a universal personal art platform: text (short and long), images, audio, numerical data and CSV, PDF text (later, after a security review) and any file through an explicitly labelled *digital fingerprint* mode, alone or combined, become deterministic artwork in Flow, Echo and Matter, on the device. Adapters measure structure only; the product never claims to understand meaning or emotion. Journey: Import → Transform → Discover → Personalize → Collect → Share or Own. Original inputs are never stored, shared or written into metadata by default; sharing defaults to image only and recipe sharing is explicit, with disclosed leakage (P4). The core creation experience stays free; paid offers (premium digital, Fusion gifts, animated, creator, prints) are hypotheses chosen by transparent purchase-interest experiments, with verified entitlements where payment must be enforced. No manipulative engagement mechanics. The music-first framing (Revision 2) and "Art that feels like you" (Revision 3) are superseded; music remains one lead example. Engines, determinism, local processing, export, design language and accessibility rules are unchanged. Where this note conflicts with the text below, this note wins. Details: `docs/imprint-2.0-strategy.md`, `docs/universal-input-architecture.md`, `docs/retention-and-monetization.md`, `docs/roadmap.md`.
>
> **Revision 4 (Phase 2B, 2026-12-11, pending founder approval).** Per the Phase 2B brief, ECHO and MATTER were evaluated and restored to the Studio as mediums beside FLOW (FLOW stays the default); this changes D2 if the founder approves. Personal starting points (a feeling with intensity, a sound, a date, a word) feed one deterministic pipeline with fixed, visible rules; nothing is inferred about the person. Personal wallpapers carry no text, ID or branding unless the user adds a short inscription; provenance stays in the Studio, the share card and the file's metadata. Details: `docs/phase-2b-report.md`.
>
> **Revision 3 (Phase 2A, 2026-12-11): founder decisions on Phase 1.75.** Positioning broadened: **Art that feels like you.** Imprint is a personalized generative art studio inspired by music, mood, identity and imagination; music is the primary marketing angle, not a restriction on creation. The primary journey needs no audio, microphone, account or external service (composed moods first); real audio transformation is a signature feature and is always labelled apart from composed work. FLOW is the only production studio engine (MATTER and ECHO stay in the lab). Tasteful, removable Imprint mark on social exports. Only original or properly licensed demo audio, with synthetic demonstrations clearly labelled. Listen (microphone) is experimental and secondary. Privacy-friendly analytics are planned for later, not built. Phase 2 is split into 2A (studio, done) and 2B (landing refinement). Where this note conflicts with the text below, this note wins. Status: `docs/PROJECT_STATUS.md`.
>
> **Revision 2 (Phase 1.75, 2026-12-11).** Repositioned from "preserving a loved one's voice" to a music-first personalized art studio. The previous version is kept at `docs/history/imprint-context-v1-memory.md`; the reasoning is in `docs/phase-1.75-repositioning.md`.

## Mission and operating rules
Build a commercially viable, browser-based, personalized generative art studio. It starts by turning **music and sound** into sophisticated, customizable artwork for phone wallpapers, desktop wallpapers, social posts and printable posters. Working headline: **Art that feels like you.** (Phase 1.75 proposed *Your music. Your masterpiece.*; the founder broadened it.) Music is the first customer-acquisition wedge, not a limit on creation: a visitor can create from a mood with no audio at all. Meaningful voice recordings remain supported as a use case, not the brand identity. Secondary line (optional): *Every memory has a shape.* Act as creative director, generative artist, frontend engineer and product designer. The owner directs decisions; do not silently change scope. Use Claude Code to build, not to run the product. No runtime AI API, paid data API, external audio analysis, mandatory creation-studio credentials, or per-generation inference cost. Process recordings locally. Do not promise sales or fabricate testimonials. This document is a proposed product specification, not a validated business plan.

## Primary creative reference
[This Claude Skill Changed Web Design Forever! — Create With AI](https://www.youtube.com/watch?v=85Avki4ihNE). The supplied transcript describes a fictional focus app, Driftwave. Its visual language is inspiration, not a template to copy. The video demonstrates taste-driven art direction, seeded p5.js art and Three.js/GSAP choreography, followed by a reusable brand skill. Actual video frames could not be retrieved in this environment. The links below jump to the relevant scenes; descriptions are based on the transcript, not visual inspection. The remote thumbnail is provided as a reference URL only; it has not been downloaded or verified.

![Video thumbnail (remote, unverified)](https://i.ytimg.com/vi/85Avki4ihNE/hqdefault.jpg)

| Reference | Timestamp | Transcript-derived visual direction | Imprint application |
|---|---|---|---|
| Baseline | [2:27](https://youtu.be/85Avki4ihNE?t=147) | Centered headline, dark background, faint waves, three cards | Anti-reference: avoid generic template composition |
| Taste redesign | [4:17](https://youtu.be/85Avki4ihNE?t=257) | White background, mint accents, left-aligned Host Grotesk headline, cycling screen collage | Editorial hierarchy, asymmetric art-led hero, interactive preview |
| Live player | [4:45](https://youtu.be/85Avki4ihNE?t=285) | Simple list alongside playable content; subtle button lift | Artwork selection alongside live canvas |
| Algorithmic art | [5:47](https://youtu.be/85Avki4ihNE?t=347) | Thousands of thin flowing lines bend around cursor; adjustable sliders | Signature seeded flow fields and local customization |
| Seed selection | [6:12](https://youtu.be/85Avki4ihNE?t=372) | New patterns from different seeds; selected seed 1407 | Reproducible compositions and saved design parameters |
| Three.js sequence | [7:08](https://youtu.be/85Avki4ihNE?t=428) | Breathing liquid-silver form morphs into rain, forest and space forms as text enters | One continuous recording-to-art transformation |
| Combined design | [8:19](https://youtu.be/85Avki4ihNE?t=499) | Art direction, generative hero, 3D scroll sequence | Unified signature experience |
| Mobile and accessibility | [8:35](https://youtu.be/85Avki4ihNE?t=515) | Fewer lines on mobile; calm pricing; reduced motion | Adaptive quality and accessible fallback |
| Brand skill | [9:07](https://youtu.be/85Avki4ihNE?t=547) | Reusable rules; about-page comparison | Persist design tokens and regression checks |
| Before/after | [9:51](https://youtu.be/85Avki4ihNE?t=591) | Comparison of baseline and combined skills | Evaluate actual visual improvement, not number of effects |

Before implementation, if video access is available, inspect these scenes and capture reference frames with timestamps in `references/`. Do not claim frames were captured if unavailable. Never copy the reference brand or artwork verbatim.

## Skill readiness gate
Audit user/project skills, plugins, existing instructions and dependencies. Read current upstream documentation and SKILL.md files. Verify exact names, licenses, installation scope, scripts and permissions before installing. Do not install untrusted scripts or request paid API credentials. Report installed/missing/failed skills and whether restart is needed. Do not confuse a library with a skill.

| Priority | Source | Responsibility |
|---|---|---|
| Required | https://github.com/Leonxlnx/taste-skill | Primary art direction, typography, hierarchy, redesign |
| Required | https://github.com/anthropics/skills — algorithmic-art | Original seeded procedural art |
| Required | https://github.com/mengto/skills | Three.js, WebGL, shaders, GSAP and scroll choreography; discover exact available names |
| Required | https://github.com/anthropics/skills — skill-creator | Preserve brand rules |
| Supplementary | https://github.com/anthropics/skills — frontend-design, canvas-design, webapp-testing | Interface, print composition and QA |
| Supplementary | https://github.com/greensock/gsap-skills | Animation implementation; verify repository and names |
| Supplementary | https://github.com/vercel-labs/agent-skills | React performance and web design guidelines |
| Supplementary | https://github.com/vercel-labs/agent-browser | Browser inspection |
| Supplementary | https://github.com/vercel-labs/skills | Skill discovery |
| Optional | https://github.com/remotion-dev/skills | Local promotional video production |

Discover maintained skills for GLSL, procedural geometry, audio processing, canvas export, accessibility and visual regression if genuinely needed. These additional repositories are proposed candidates, not verified installations. Resolve overlap: Taste leads composition; algorithmic-art owns artwork; Meng To/GSAP own motion; engineering and accessibility constraints override spectacle. Use Skill Creator after establishing the actual visual system.

## Product and customer
Primary hypothesis: music listeners will make and share artwork of the songs they love because it is beautiful on its own, and some will pay for printed posters and gifts of those songs. Early segments: music fans (wallpapers and social), couples and families (a first-dance song, a birth, an anniversary), and musicians (their own tracks as cover art and merch). Voice-note keepsakes remain a supported use case.

**Input modes, each with an honest provenance label on the artwork:**
1. **Listen**: the microphone hears a song played out loud from any source (the answer for streaming users). Label: "Listened · duration · via microphone".
2. **Upload**: a local file, whole or a chosen moment. Label: "From a file · duration or segment".
3. **Demo tracks**: only music with a written licence that permits commercial use of derived artwork. Label: "Demo track: title, by artist".
4. **Compose**: no audio; a feature vector built from the user's choices (tempo, energy, brightness, words, a date). Label: "Composed by hand · not made from audio", everywhere the piece appears.

Never pull audio from streaming services, capture a streaming player's tab or system audio, download from streaming or video sites, use song-recognition APIs, or put album art or lyrics into artwork. A typed song title is the user's own caption, never evidence of analysis; the provenance label always accompanies it.

**Outputs:** phone wallpaper (device resolution with clock and home-indicator safe zones), desktop wallpaper (16:9, 5K, 16:10), square and story social formats, and posters (4:5, 2:3, ISO) at 300 ppi. Each format recomposes the artwork; nothing is simply cropped.

Defer location data and complicated fulfillment. Validate with real customers and paid pilots. Studio v1 is free: every format, at full resolution, for personal use. Because generation runs in the browser, no client-side limit can protect a format or a resolution, so paid offers must be worth paying for on their own. Monetization experiments, each needing separate approval: a printed poster via print-on-demand fulfilled from the recipe (features only, sent with explicit consent), pay-what-you-want after export, a gift edition, and a musician licence. Prices are hypotheses, not proven willingness to pay. No fake buy buttons, waitlists posing as stores, or scarcity. Hosted payment links may avoid app credentials for manual fulfillment; automated secure fulfillment generally needs payment credentials and server-side verification. Never claim client-side gating is secure. Involve a parent/guardian for payment accounts and contracts where required.

## Creative direction
Contemporary gallery meets luxury gifting and precision creative software. Warm ivory, charcoal, muted gold; choose final accessible tokens after prototypes. Strong editorial typography, generous whitespace, asymmetrical compositions, restrained borders, original mathematical artwork. Use one dominant visual moment per section. No generic purple gradients, repetitive SaaS cards, meaningless floating objects, fake social proof, excessive glass, or gratuitous scroll hijacking. Use licensed fonts/assets. Proposed palette: ivory #F3EFE6, ink #161713, muted gold #A88650; verify contrast and adjust. Do not treat these as immutable until tested.

## Page architecture and journey
1. Landing: "Your music. Your masterpiece." and one primary CTA (Make yours) immediately; living FLOW artwork with a static fallback. Show outputs in use (lock screen, desktop, framed poster, drawn as generic device outlines) before abstract storytelling.
2. Transformation: one scroll-controlled scene, a song becoming artwork, driven by a licensed demo track; readable text, no mandatory scroll lock, skip and reduced-motion alternatives.
3. "Bring any song": the four input modes and their labels, including "streaming? play it out loud".
4. Studio (one page, canvas first): bring the sound (Listen · Upload · Demo · Compose) → pick one of six seeded variations → palette plus Texture, Movement and Gesture → format (Phone · Desktop · Square · Story · Poster) with safe-zone overlays → save, share and optional title plate. Mobile controls in an accessible bottom sheet. Undo/reset, "Surprise me", local save, recipe link.
5. Review and checkout: only when a real payment process exists. No fake payment flow.
6. About/privacy/help: local processing, provenance labels and reproducibility, explained honestly. Never imply audio is recoverable from the art.

## Generative engine
Three families exist: FLOW (`flow@2`, silk strands; the v1 studio style), MATTER (`matter@2`, a 3D ribbon) and ECHO (`echo@1`, radial dots). Studio v1 offers FLOW only; MATTER and ECHO stay in the creative lab and remain renderable. Use a deterministic PRNG and canonical serialized configuration including algorithm version, seed, feature vector, palette, parameters, **source provenance** (`file`, `mic`, `demo` or `composed`) and **format**. Provenance is part of the artwork ID, so a label can't be removed without changing the piece. Same configuration should reproduce the same composition; cross-device pixel-identical WebGL output is not guaranteed. Use local Web Audio decoding, amplitude envelope, spectral bands and rhythm features where reliable. Map these features visibly and consistently to geometry, not just an arbitrary random seed. Dates/text can be hashed locally; do not claim the result encodes a unique recoverable memory. Handle silence, short files, unsupported codecs, large inputs and cancellation. Do not store raw audio by default. Keep raw files and derived features local unless the user explicitly opts into a clearly described transfer.

## Architecture
Evaluate Next.js/TypeScript or a simpler static React stack; choose the smallest coherent option. p5.js or Canvas/SVG for 2D art; Three.js or React Three Fiber for one 3D signature scene; GSAP/ScrollTrigger for choreographed motion; native CSS for simple transitions. Avoid redundant animation libraries. Use Web Workers where profiling justifies them. Use localStorage for small versioned settings, IndexedDB only if needed for larger local data. No database/accounts required for initial creation. High-resolution PNG export via offscreen rendering or tiled rendering with memory limits; SVG only for styles that truly support vector output. Separate render engine from UI and export. Avoid secrets in client code. Commercial hosting and payment fees may apply.

## Quality gates
Test real browsers at 1440x900 and 390x844 plus intermediate widths. Verify keyboard navigation, focus, contrast, screen-reader labels, touch controls, reduced motion, static fallback, WebGL context loss, resize, memory cleanup, animation lifecycle, and mobile GPU load. Adaptive particle counts and pixel ratio; pause offscreen scenes; lazy-load heavy 3D. Measure performance rather than promising universal 60 fps. Aim for LCP <=2.5s, INP <=200ms and CLS <=0.1 under representative conditions; report measured conditions and failures. Test audio decode errors, silence, repeatability, export dimensions, color/typography consistency, privacy network requests and complete creation-to-export flow. No fabricated test results. Use actual screenshots to critique visual hierarchy and iterate. Verify pricing and payment claims separately.

## Implementation sequence
Done: Phase 0 (readiness), Phase 1 (art prototypes, landing directions), Phase 1.5 (FLOW v2, unified landing, signature sequence), Phase 1.75 (repositioning). Next, each only with owner approval: Phase 2, Studio v1 for music (engine provenance and formats, four input modes, studio, export, share). Phase 3: landing repositioning and real-device and user validation. Phase 4: monetization pilot. Phase 5: browser QA, performance profiling and launch review. Phase 6: create reusable project skills (`imprint-brand`, `imprint-generative-engine`, `imprint-motion`, `imprint-audio`, `imprint-export`, `imprint-quality-gate`) only after real conventions are established. See `docs/roadmap.md`.

## Definition of done
A first-time visitor understands the product within seconds, turns a song they love into an artwork (including a song they only stream, via Listen) without an account or runtime API key, sees exactly where its shape came from, sees a smooth responsive experience, can reproduce the design and export a correctly sized image. A real payment/delivery flow is required before calling the product commercially launched. Report blockers, assumptions, test evidence and remaining risks. Do not equate impressive animation with product-market fit.
