> **Historical record.** This is the specification as it stood at Phase 1.5 (commit 8214a3f), before the Phase 1.75 repositioning. The current specification is `imprint-context.md` at the repository root.

# IMPRINT — Master creative and engineering context

## Mission and operating rules
Build a commercially viable browser-based generative art studio that turns meaningful recordings and personal milestones into collectible artwork. Working tagline: **Every memory has a shape.** Act as creative director, generative artist, frontend engineer and product designer. The owner directs decisions; do not silently change scope. Use Claude Code to build, not to run the product. No runtime AI API, paid data API, external audio analysis, mandatory creation-studio credentials, or per-generation inference cost. Process recordings locally. Do not promise sales or fabricate testimonials. This document is a proposed product specification, not a validated business plan.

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
Primary hypothesis: people buying meaningful personalized gifts, couples, families, musicians and people commemorating milestones will pay for artwork that is aesthetically compelling independently of its story. Start with audio and dates; defer location data and complicated fulfillment. Validate with real customers and paid pilots. Proposed pricing: free preview, $9 high-resolution static export, $19 animated edition, $29 hosted keepsake (later), $49–99 physical print (later). Prices are hypotheses, not proven willingness to pay. Begin with digital delivery. Hosted payment links may avoid app credentials for manual fulfillment; automated secure fulfillment generally needs payment credentials and server-side verification. Never claim client-side gating is secure. Involve a parent/guardian for payment accounts and contracts where required.

## Creative direction
Contemporary gallery meets luxury gifting and precision creative software. Warm ivory, charcoal, muted gold; choose final accessible tokens after prototypes. Strong editorial typography, generous whitespace, asymmetrical compositions, restrained borders, original mathematical artwork. Use one dominant visual moment per section. No generic purple gradients, repetitive SaaS cards, meaningless floating objects, fake social proof, excessive glass, or gratuitous scroll hijacking. Use licensed fonts/assets. Proposed palette: ivory #F3EFE6, ink #161713, muted gold #A88650; verify contrast and adjust. Do not treat these as immutable until tested.

## Page architecture and journey
1. Landing: clear headline and CTA immediately; living seeded artwork, with static fallback. Show what customers receive before abstract storytelling. CTA: Create your imprint.
2. Transformation: demonstrate waveform becoming particles and then artwork; use one scroll-controlled scene with readable text, no mandatory scroll lock. Provide skip/reduced-motion alternative.
3. Gallery: three distinct art families, not merely color variations. Show real generated outputs and example input types.
4. Studio: local file picker and optional recording with permission; date/text seed alternative; prominent canvas; controls for style, palette, density, flow, typography and layout. Mobile controls below canvas or accessible sheet. Undo/reset, randomize seed, save locally, preview print proportions.
5. Review: display final composition, format, resolution, price and delivery terms. Keep checkout calm and predictable. No fake payment flow.
6. Export: free preview; high-resolution paid fulfillment only when real payment process exists. Clearly mark unavailable features.
7. About/privacy/help: explain local processing and reproducibility honestly. Never imply audio remains recoverable from abstract art.

## Generative engine
Create at least three genuinely different art families: (A) contour/flow-field linework, (B) spectral particle sculpture, (C) radial harmonic engraving. Use a deterministic PRNG and canonical serialized configuration including algorithm version, seed, input-derived feature vector, palette and parameters. Same configuration should reproduce the same composition; cross-device pixel-identical WebGL output is not guaranteed. Use local Web Audio decoding, amplitude envelope, spectral bands and rhythm features where reliable. Map these features visibly and consistently to geometry, not just an arbitrary random seed. Dates/text can be hashed locally; do not claim the result encodes a unique recoverable memory. Handle silence, short files, unsupported codecs, large inputs and cancellation. Do not store raw audio by default. Keep raw files and derived features local unless the user explicitly opts into a clearly described transfer.

## Architecture
Evaluate Next.js/TypeScript or a simpler static React stack; choose the smallest coherent option. p5.js or Canvas/SVG for 2D art; Three.js or React Three Fiber for one 3D signature scene; GSAP/ScrollTrigger for choreographed motion; native CSS for simple transitions. Avoid redundant animation libraries. Use Web Workers where profiling justifies them. Use localStorage for small versioned settings, IndexedDB only if needed for larger local data. No database/accounts required for initial creation. High-resolution PNG export via offscreen rendering or tiled rendering with memory limits; SVG only for styles that truly support vector output. Separate render engine from UI and export. Avoid secrets in client code. Commercial hosting and payment fees may apply.

## Quality gates
Test real browsers at 1440x900 and 390x844 plus intermediate widths. Verify keyboard navigation, focus, contrast, screen-reader labels, touch controls, reduced motion, static fallback, WebGL context loss, resize, memory cleanup, animation lifecycle, and mobile GPU load. Adaptive particle counts and pixel ratio; pause offscreen scenes; lazy-load heavy 3D. Measure performance rather than promising universal 60 fps. Aim for LCP <=2.5s, INP <=200ms and CLS <=0.1 under representative conditions; report measured conditions and failures. Test audio decode errors, silence, repeatability, export dimensions, color/typography consistency, privacy network requests and complete creation-to-export flow. No fabricated test results. Use actual screenshots to critique visual hierarchy and iterate. Verify pricing and payment claims separately.

## Implementation sequence
Phase 0: skill audit and readiness report. Phase 1: three original art prototypes and two landing directions; choose with owner. Phase 2: deterministic engine and local audio pipeline. Phase 3: studio and responsive interaction. Phase 4: cinematic landing and accessibility fallbacks. Phase 5: export and real monetization pilot. Phase 6: browser QA, performance profiling and launch review. Phase 7: create reusable project skills (`imprint-brand`, `imprint-generative-engine`, `imprint-motion`, `imprint-audio`, `imprint-export`, `imprint-quality-gate`) only after real conventions are established.

## Definition of done
A first-time visitor understands the product, creates a meaningful original design without an account or runtime API key, sees a smooth responsive experience, can reproduce the design and export a correctly sized image. A real payment/delivery flow is required before calling the product commercially launched. Report blockers, assumptions, test evidence and remaining risks. Do not equate impressive animation with product-market fit.
