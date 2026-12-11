# Imprint — permanent project instructions

**Your music. Your masterpiece.** Imprint is a browser-based, personalized generative art studio. It starts by turning music and sound into customizable artwork for phone and desktop wallpapers, social posts and printable posters. Voice recordings remain a supported use case, not the brand.

The full master specification is [`imprint-context.md`](./imprint-context.md). Read it in full at the start of any design, engine, or product task. It overrides anything below only where the owner has updated it.

## Status

- Phases 0, 1, 1.5 and 1.75 (music-first repositioning) are done. Read `docs/phase-1.75-repositioning.md` and `docs/roadmap.md` before product work. Earlier reports and the pre-repositioning spec (`docs/history/`) are historical records: don't rewrite them.
- Phase 1 (creative exploration) and Phase 1.5 (creative refinement) are done; see `docs/phase-1-report.md` and `docs/phase-1.5-report.md`. Phase 2 has not started.
- Phases 1, 1.5, 1.75 and 2A (core creation studio, `/studio/`) are done; Phase 2B (meaning, originality, creative experience) is provisionally approved, pending independent QA and founder visual review. Phase 2C (Imprint 2.0 strategy, universal input architecture and the Claude/Codex handoff) is **approved** with 17 final decisions (`docs/imprint-2.0-strategy.md` §10): read it before product work. Phase 3A (universal transformation engine) is designed and waits for founder authorization; it is planned for a Codex session. Current state and founder decisions: `docs/PROJECT_STATUS.md`.
- **No implementation starts without explicit owner approval** of the roadmap phase being started. The owner directs scope; never silently change it.

## Non-negotiable rules

1. **Zero runtime AI / paid APIs.** All artwork generation and audio analysis run locally in the browser. No runtime model calls, no paid data APIs, no external audio analysis, no per-generation inference cost. Never request paid API keys.
2. **Privacy.** Raw audio and derived features never leave the device unless the user explicitly opts into a clearly described transfer. Don't store raw audio by default. Never imply audio can be recovered from the artwork.
3. **Honesty.** Every artwork carries its provenance (`file`, `mic`, `demo` or `composed`). Never present composed or metadata-only art as derived from audio. Never pull audio from streaming services or capture a streaming player. Don't fabricate testimonials, sales, social proof, test results, install results, or research. Don't promise sales. Mark unavailable features as unavailable. Never claim client-side gating is secure. No fake payment flows.
4. **Originality.** Reference sites, artists and the reference video (Driftwave) are for inspiration only. Never copy their brand, layout or artwork verbatim. Run `audit-reference-originality` before shipping any page.
5. **Determinism.** Every artwork is a function of a canonical serialized config: `{ algorithmVersion, seed, features, palette, params }`. The same config must reproduce the same composition. Cross-device pixel-identical WebGL output is not guaranteed; say so.
6. **Accessibility and performance outrank spectacle.** Reduced-motion and static fallbacks are required for every animated moment. No mandatory scroll lock. Measure LCP/INP/CLS and report measured conditions; never promise universal 60 fps.
7. **Minimal dependencies.** Don't add a library when platform APIs or ~100 lines of our own code suffice. Check `docs/architecture.md` before adding any dependency, and record each addition there.
8. **Licensed assets only.** Fonts and images must have a license that allows commercial web use. Record each in `docs/architecture.md`.

## Skill routing (project skills live in `.claude/skills/`; Codex reads them through the `.agents/skills/` symlinks, see `AGENTS.md` and `docs/agent-compatibility.md`)

Precedence when skills overlap: **engineering, accessibility and privacy constraints > Taste (composition) > algorithmic-art (artwork) > Meng To / GSAP (motion) > everything else.**

| Task | Lead skill(s) | Support |
|---|---|---|
| Composition, typography, hierarchy, copy, page review | `design-taste-frontend` | `frontend-design`, `no-ai-design-slop`, `build-awwwards-quality-sites`, `editorial-portfolio-chapters` |
| Generative artwork (families A/B/C) | `algorithmic-art` | `interactive-topography` (contours), `canvas-design` (print composition) |
| Three.js / WebGL scene | `threejs`, `build-threejs-scroll-worlds` | `3d-retina-resolution`, `hover-particle-dissolve`, `animate-chrome-wordmarks`, `ambient-section-particles`, `build-interactive-particle-trail` |
| GSAP / scroll choreography | `gsap-*` (official API correctness) | Meng To `gsap`, `cinematic-scroll-storytelling`, `scroll-scrubbed-visual-sequence`, `scroll-scrubbed-word-reveal`, `staggered-word-reveal`, `animation-systems` |
| React islands | `vercel-react-best-practices`, `gsap-react` | |
| QA and review | `webapp-testing`, `web-design-guidelines`, `audit-ai-design-slop`, `optimize-web-animations`, `stitched-full-page-capture`, `audit-reference-originality` | Playwright MCP |
| Brand/engine conventions (Phase 7) | `skill-creator` | |

### Known skill conflicts (resolved by the owner's spec)

- **Taste v2.5 restricts shaders and scroll scenes to tech, gaming and software pages, and it prefers photographs.** For Imprint, the product *is* generative artwork, so the "real product on every screen" rule means real generated output. The single scroll-driven transformation scene is specified by the owner and overrides Taste's restriction. Use Taste for composition, copy, checker and finish gate. Ignore its stock-photo workflow unless the owner asks for it.
- **Lenis smooth scrolling** (in `cinematic-gsap-lenis-motion-system` and `cinematic-scroll-storytelling`) is off by default: native scroll plus ScrollTrigger. Adding it needs owner approval.
- **Liquid glass / heavy glassmorphism** skills were deliberately not installed ("no excessive glass").
- **`algorithmic-art` uses p5.js.** p5 is LGPL-2.1 and heavy. Use it only for exploratory sketches; production art runs on our own Canvas2D/WebGL engine.

### Taste checker in this container

Chrome must run with `--no-sandbox` as root. Use the wrapper:

```bash
CHROME_PATH="$PWD/tools/chrome-no-sandbox.sh" node .claude/skills/design-taste-frontend/scripts/gate.mjs --start <page>
```

Taste's frontmatter registers a Stop hook (`gate.mjs --hook claude`) while the skill is active. It does nothing unless a `.taste-skill/build.json` build is armed.

## Engineering conventions

- **Stack (in use):** Astro (static output) + TypeScript; one React island for the Studio (`src/components/Studio.tsx`, engine glue in `src/engine/studio/`, browser helpers in `src/studio/`); framework-free engine in `src/engine/`; Three.js lazy-loaded for the landing scene and the particle family; GSAP + ScrollTrigger; Vitest + Playwright. Full rationale is in `docs/architecture.md`.
- **Engine boundary:** `src/engine/` has no DOM, framework or UI imports. It must run in a Web Worker and in Node for tests. Rendering adapters and the UI live outside it.
- **Playwright:** browsers are preinstalled at `/opt/pw-browsers` (Playwright 1.63). Pin `@playwright/test` to the matching version, or pass `executablePath: '/opt/pw-browsers/chromium'`. Never run `playwright install`. Use `--trace off` unless debugging.
- **Quality gates** (see `imprint-context.md` → Quality gates): test 1440×900, 390×844 and intermediate widths, plus keyboard, focus, contrast, reduced motion, WebGL context loss, audio decode errors, silence, repeatability and export dimensions. Critique real screenshots and don't judge from code alone. Report failures plainly.
- **Git:** develop on the assigned `claude/*` branch. Don't commit `.taste-skill/`, `node_modules/` or build output.

## Updating vendored skills

Skills are vendored copies pinned in `.claude/skills-lock.json`, so they persist in every cloud session. To update one, re-clone its upstream, diff it against the vendored folder, review any new scripts or hooks, copy it over, and bump the commit in the lock file. A new skill also gets a directory symlink in `.agents/skills/` so Codex finds it. Never install skills with unreviewed install scripts. `AGENTS.md` repeats the non-negotiables for Codex: change both files together.
