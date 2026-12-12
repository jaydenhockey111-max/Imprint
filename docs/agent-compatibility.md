# Agent compatibility: Claude Code and Codex

**Status: Phase 2C handoff, 2026-12-11.** Imprint is developed with both Claude Code and OpenAI Codex. This document records what each agent reads, what was verified, and what needs adapting.

## 1. Shared instructions

| File | Read by | Role |
|---|---|---|
| `CLAUDE.md` | Claude Code (automatically) | **Canonical** project instructions: rules, skill routing, conventions |
| `AGENTS.md` | Codex and other AGENTS.md readers | Entry point: repeats the non-negotiables, points to `CLAUDE.md` and the skill layout |
| `imprint-context.md` | Both, on request | Master product and creative specification |
| `docs/PROJECT_STATUS.md` | Both | Current state and founder decisions |
| `docs/roadmap.md` | Both | Phases and acceptance criteria |

**Rule:** change a non-negotiable in `CLAUDE.md` and `AGENTS.md` in the same commit. Historical reports (`docs/phase-*.md`, `docs/history/`) are records and are not rewritten.

## 2. Skill discovery

**Do not assume Codex reads `.claude/skills/`.** It doesn't.

- **Verified from Codex's source code** (`openai/codex`, `codex-rs/ext/skills/src/host_roots.rs`, `loader/discovery.rs`, `codex-rs/skills/src/interface.rs`, read on 2026-12-11):
  - Codex discovers repository skills in **`.agents/skills/`**, walking from the working directory up to the project root. It also reads a project config folder's `skills/` directory (`.codex/skills/`).
  - Directory symlinks are followed for repository and user skill roots (`follow_directory_symlinks: layout != System`). File symlinks may be skipped.
  - `SKILL.md` frontmatter `name` must be at most 64 characters and `description` at most 1,024.
  - Codex's Claude-migration tool copies Claude skills *into* `.agents/skills`, which confirms that `.claude/skills` isn't read natively.
- **Phase 2C cloud limitation.** The container could not access the official documentation site or run Codex. A local Codex preflight on 2026-12-12 confirmed all 40 project skills in the active catalog. The earlier count of 41 disagreed with the Git tree, lock file and table below. There are 39 forward links and Caveman in reverse. No reinstall was needed.

**Layout adopted:**
- `.claude/skills/<name>/`: the vendored copies (unchanged), read by Claude Code.
- `.agents/skills/<name>`: a **directory symlink** to `../../.claude/skills/<name>` for each of the 39 vendored skills, read by Codex.
- **Caveman is the reverse:** the `skills` CLI placed its canonical copy in `.agents/skills/caveman/`, with `.claude/skills/caveman` as the symlink. Its upstream Apache-2.0 `LICENSE` was added beside it (the CLI had not copied it).
- **Pins:** `.claude/skills-lock.json` lists all 40 skills (source, commit, licence). The root `skills-lock.json` is the `skills` CLI's own lock file (Caveman only).
- **Checked:** every skill has a `name` that matches its folder and a description within Codex's limits (Taste's is the longest, at about 906 characters).
- **Windows note:** git symlinks need `core.symlinks=true` (Developer Mode). Without it, the symlinks check out as small text files and Codex won't see the skills. Fix: enable symlinks, or copy the folders.

**Adding or updating a skill:** vendor it into `.claude/skills/<name>/` following the CLAUDE.md procedure, add `ln -s ../../.claude/skills/<name> .agents/skills/<name>`, pin it in `.claude/skills-lock.json`, and check the frontmatter limits.

## 3. Skill inventory and dependencies

Scripts = executable files (`.js/.mjs/.ts/.py/.sh`) in the skill folder. "Reference code" means example code inside the docs, not something that is run.

| Skill | Source @ commit | Licence | Scripts | Runtime dependencies | Needs adaptation outside Claude Code |
|---|---|---|---|---|---|
| `3d-retina-resolution` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `algorithmic-art` | anthropics/skills @ c82f95bc9d46 | Apache-2.0 | 1 | p5.js template (CDN in generated sketches); exploratory only | none |
| `ambient-section-particles` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `animate-chrome-wordmarks` | mengto/skills @ ff2e339f75fc | MIT | 1 | Python: numpy, Pillow, scipy (scipy not installed here) | Needs scipy for its asset script. |
| `animation-systems` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `audit-ai-design-slop` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `audit-reference-originality` | mengto/skills @ ff2e339f75fc | MIT | 1 | Node script | none |
| `build-awwwards-quality-sites` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `build-interactive-particle-trail` | mengto/skills @ ff2e339f75fc | MIT | 1 | three.js (reference code) | none |
| `build-threejs-scroll-worlds` | mengto/skills @ ff2e339f75fc | MIT | 2 | three.js, GSAP (reference code) | none |
| `canvas-design` | anthropics/skills @ c82f95bc9d46 | Apache-2.0 | none | bundled fonts (OFL), no scripts | none |
| `caveman` | JuliusBrussee/caveman @ c5fea1e | Apache-2.0 | none | none (instructions and references) | `/caveman` is Claude Code slash syntax; in Codex, ask for the skill by name. |
| `cinematic-gsap-lenis-motion-system` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `cinematic-scroll-storytelling` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `design-taste-frontend` | Leonxlnx/taste-skill @ 952435f63ace | MIT | 153 | Node 22+ and Chrome/Chromium (ffmpeg optional) (`gate.mjs` checker; use `tools/chrome-no-sandbox.sh` as root) | Frontmatter Stop hook (`gate.mjs --hook claude`) and `CLAUDE_*` paths: Assume Codex does not run skill-scoped hooks (not verified). Run the gate by hand. |
| `editorial-portfolio-chapters` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `frontend-design` | anthropics/skills @ c82f95bc9d46 | Apache-2.0 | none | none (instructions and references) | none |
| `gsap` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `gsap-core` | greensock/gsap-skills @ aed9cfd32777 | MIT | none | none (instructions and references) | none |
| `gsap-frameworks` | greensock/gsap-skills @ aed9cfd32777 | MIT | none | none (instructions and references) | none |
| `gsap-performance` | greensock/gsap-skills @ aed9cfd32777 | MIT | none | none (instructions and references) | none |
| `gsap-plugins` | greensock/gsap-skills @ aed9cfd32777 | MIT | none | none (instructions and references) | none |
| `gsap-react` | greensock/gsap-skills @ aed9cfd32777 | MIT | none | none (instructions and references) | none |
| `gsap-scrolltrigger` | greensock/gsap-skills @ aed9cfd32777 | MIT | none | none (instructions and references) | none |
| `gsap-timeline` | greensock/gsap-skills @ aed9cfd32777 | MIT | none | none (instructions and references) | none |
| `gsap-utils` | greensock/gsap-skills @ aed9cfd32777 | MIT | none | none (instructions and references) | none |
| `hover-particle-dissolve` | mengto/skills @ ff2e339f75fc | MIT | 1 | three.js (reference code) | none |
| `impeccable` | pbakaus/impeccable @ bc91dceb9443 | Apache-2.0 | 5 | `scripts/impeccable` downloads a platform binary from GitHub releases: not run; reference docs used instead | Mentions subagents for parallel critique: optional. |
| `interactive-topography` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `no-ai-design-slop` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `optimize-web-animations` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `scroll-scrubbed-visual-sequence` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `scroll-scrubbed-word-reveal` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `skill-creator` | anthropics/skills @ c82f95bc9d46 | Apache-2.0 | 10 | Python 3 + PyYAML; `claude -p` for description optimisation | Eval and description loops call `claude -p` and subagents: use Codex equivalents or skip. |
| `staggered-word-reveal` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `stitched-full-page-capture` | mengto/skills @ ff2e339f75fc | MIT | 1 | Node + Playwright | none |
| `threejs` | mengto/skills @ ff2e339f75fc | MIT | none | none (instructions and references) | none |
| `vercel-react-best-practices` | vercel-labs/agent-skills @ 18e8440f8e9e | MIT | none | none (instructions and references) | none |
| `web-design-guidelines` | vercel-labs/agent-skills @ 18e8440f8e9e | MIT | none | none (instructions and references) | none |
| `webapp-testing` | anthropics/skills @ c82f95bc9d46 | Apache-2.0 | 4 | Python Playwright (not installed here; use the Node `playwright` package) | Python Playwright helper: use `tools/*.mjs` (Node) instead. |

The project's own runtime dependencies are recorded in `docs/architecture.md`. None of the skills adds a runtime dependency to the site.

## 4. Claude-specific capabilities that need adapting in Codex

| Capability | Where used | In Codex |
|---|---|---|
| Skill-scoped **hooks** (frontmatter `hooks:`) | Taste's Stop hook runs its finish gate automatically | Assume not run (unverified). Run the gate by hand: `CHROME_PATH="$PWD/tools/chrome-no-sandbox.sh" node .claude/skills/design-taste-frontend/scripts/gate.mjs --start <page>` (it does nothing unless a `.taste-skill/build.json` is armed) |
| **Slash invocation** (`/caveman`, `/skill-name`) | Claude Code | Name the skill in the request; Codex matches skills by description |
| **Subagents / Task tool**, `claude -p` | `skill-creator` eval loops, `impeccable` parallel critique | Optional steps; skip or use Codex's own mechanisms |
| **Playwright MCP** | Listed as QA support in `CLAUDE.md` | Use the Node scripts in `tools/` (`qa-studio.mjs`, `vitals.mjs`, `render-2b.mjs`) with the `playwright` package, or configure an MCP server in Codex |
| **Cloud container specifics** | Browsers at `/opt/pw-browsers`, Chrome needs `--no-sandbox` as root (`tools/chrome-no-sandbox.sh`), network allowlist | May differ in a Codex environment: check where Chromium is; never run `playwright install` in the Claude cloud container |
| **Commit attribution and branch rules** | Claude Code session conventions | Codex follows the founder's branch instructions; don't copy Claude trailers |
| `CLAUDE_SKILL_DIR` / `CLAUDE_PROJECT_DIR` variables | Taste hook command | Not set in Codex; irrelevant once the hook is run by hand |

## 5. Missing visual references (outstanding since Phase 0)

- **Driftwave reference video** (YouTube `85Avki4ihNE`): no frames captured; YouTube is blocked by the network proxy in every session so far. `imprint-context.md` describes the scenes from the transcript only.
- **Founder screenshots** mentioned in earlier briefs are not in the repository. `references/` has only a README.
- `docs/visual-references.md` lists web-search leads that were never visually inspected.
- **Consequence:** the originality audit (`audit-reference-originality`) has only been run against text and numbers in the repository, not against the visuals. **Action:** add frames or screenshots to `references/` with timestamps and sources, then rerun the audit before any public launch.

## 6. Handoff checklist for a Codex session

1. Read `AGENTS.md`, then `CLAUDE.md`, `docs/PROJECT_STATUS.md` and the newest phase document.
2. Confirm that skills are discovered (expect 40, including `design-taste-frontend`, `algorithmic-art` and `caveman`). If none appear, check that the symlinks checked out (`ls -l .agents/skills | head`).
3. `npm ci && npx vitest run` (48 tests at the end of Phase 2B and its follow-up).
4. For browser QA: `npm run build && npm run preview -- --host 127.0.0.1 --port 4321`, then `node tools/qa-studio.mjs <outdir>`.
5. Work only within a phase the founder has approved. Phase 3A was authorized on 2026-12-12. Stop at founder review.

## 7. Local Phase 3A verification

Playwright 1.63 initially resolved unavailable executable paths. System Chrome via the optional `CHROME_CHANNEL=chrome` and a locally available WebKit launcher both worked. Matching cached browsers subsequently became available. The [measured checks](phase-3a/browser.json) used normal Playwright launches for Chromium, Firefox and WebKit. No browser path is baked into the app. Browser executables are environment resources and do not travel with Git. See the [Phase 3A report](phase-3a-report.md) for commands.
