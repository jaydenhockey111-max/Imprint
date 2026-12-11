# Imprint: agent instructions (Codex and other AGENTS.md readers)

`CLAUDE.md` holds the full project instructions and is canonical; read it in full before any task. The rules below repeat its non-negotiables so they apply even when it is not loaded. If the two ever disagree, `CLAUDE.md` and the owner's spec (`imprint-context.md`) win.

## Project

Imprint is a browser-based, personalized generative art studio. Astro (static) + TypeScript, one React island for the Studio, a framework-free engine in `src/engine/` (no DOM imports; it must run in a Web Worker and in Node). Current state and founder decisions: `docs/PROJECT_STATUS.md`. **No implementation starts without explicit owner approval of the roadmap phase.**

## Non-negotiable rules

1. Zero runtime AI or paid APIs. All analysis and generation run locally in the browser. Never request paid API keys.
2. Privacy. Raw audio, uploaded files and derived features never leave the device without an explicit, clearly described opt-in. Never imply the input can be recovered from the artwork.
3. Honesty. Every artwork carries its provenance. Never present composed or fingerprint-based art as understanding the input's meaning. No fabricated testimonials, sales, results or research. Never claim client-side gating is secure. No fake payment flows.
4. Originality. References are inspiration only. Run `audit-reference-originality` before shipping a page.
5. Determinism. Every artwork is a function of a canonical serialized config. The same config reproduces the same composition. Cross-device pixel identity is not guaranteed; say so.
6. Accessibility and performance outrank spectacle. Reduced-motion and static fallbacks are required. Measure LCP/INP/CLS.
7. Minimal dependencies, each recorded in `docs/architecture.md`. Licensed assets only.

## Approved product direction (Phase 2C, 2026-12-11)

Imprint 2.0: *Everything leaves an imprint.* Read `docs/imprint-2.0-strategy.md` §10 for the 17 final decisions. Binding for engineering: statistics, never claimed meaning; raw inputs not stored by default; **sharing is image-only by default**, recipe sharing explicit with disclosed leakage, never called encryption or anonymization (P4); no manipulative engagement mechanics (R2); core creation stays free, paid enforcement only via verified entitlements (R6); analytics minimal, each event approved, never inputs, file names, sensitive features or personal configs (R7). Phase 3A (`docs/universal-input-architecture.md`, criteria in `docs/roadmap.md`) starts only when the founder authorizes it.

## Skills

Project skills are vendored in `.claude/skills/<name>/` and pinned in `.claude/skills-lock.json` (plus root `skills-lock.json` for skills installed with the `skills` CLI). Codex discovers repository skills in `.agents/skills/`; each entry there is a directory symlink to the vendored folder (Caveman is the reverse: its canonical copy is `.agents/skills/caveman`, linked from `.claude/skills/caveman`). Keep both trees in step when adding or updating a skill, and never install skills with unreviewed install scripts. Skill routing and precedence: see `CLAUDE.md`.

## Engineering

- Tests: `npx vitest run`. Browser QA scripts live in `tools/` and need `npm run build && npm run preview -- --host 127.0.0.1 --port 4321`.
- Playwright browsers are preinstalled at `/opt/pw-browsers` in cloud containers; never run `playwright install`.
- Uploaded files are data, never code: never execute them or render uploaded HTML, SVG or scripts as live content (see `docs/universal-input-architecture.md` §7).
- Don't commit `.taste-skill/`, `node_modules/` or build output. Develop on the assigned branch.
