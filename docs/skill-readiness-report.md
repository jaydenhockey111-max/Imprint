# Phase 0: Skill readiness report

**Date:** 2026-12-11. **Environment:** Claude Code 2.1.345 cloud container, Node 22.23.5, npm 10.9.9, pnpm 10.28, bun 1.4.4, Python 3.13, ffmpeg, Chromium 1243 + Playwright 1.63 (preinstalled), 4 CPU, 15 GiB RAM. Repository: empty at the start (no commits).

## 1. How persistence works

All project skills are **vendored copies** in `.claude/skills/<name>/` and committed to git. Every future cloud session clones the repo and loads them automatically. Provenance is pinned in `.claude/skills-lock.json` (upstream repo, commit, path, license). I chose not to use git submodules (a fresh clone may not initialize them) or `~/.claude/skills` (ephemeral in cloud containers).

## 2. Verification (what was actually tested)

| Check | Result |
|---|---|
| Frontmatter valid (`name` matches folder, `description` present), all 38 | **Pass**, 38/38 (script check) |
| `skill-creator/scripts/quick_validate.py` | `algorithmic-art`: "Skill is valid!" `design-taste-frontend`: flags the `hooks` key as unexpected. That is skill-creator's stricter schema; Claude Code supports `hooks` in skill frontmatter. Not a defect. |
| **Discovery by a fresh Claude Code process** (`claude -p` in the repo root) | **Pass**: all 38 project skills listed by name |
| Loadable in *this* session via the Skill tool | **Not loadable.** "Unknown skill: algorithmic-art". Skills are discovered at session start, so **a new session (restart) is required** to use them. |
| Taste finish gate `gate.mjs` | Runs. Prints `GATE: OFF (no build active)`, as expected. |
| Taste browser checker `consistency.mjs` | **Failed** with the default Chromium ("Chrome exited early"). Root containers need `--no-sandbox`. **Passed** using `tools/chrome-no-sandbox.sh` as `CHROME_PATH`: a full report ran on a test page. |
| `webapp-testing/scripts/with_server.py --help` | Runs |
| Python `playwright` module (used by webapp-testing examples) | **Missing.** Node Playwright is available and is our planned test runner. Add `pip install playwright` to an environment setup script only if Python examples are needed. |

## 3. Installed skills (38)

### Required by the spec

| Skill | Source @ commit | License | Responsibility |
|---|---|---|---|
| `design-taste-frontend` (Taste v2.5.1) | Leonxlnx/taste-skill @ 952435f63ace | MIT | Composition, typography, copy, checker and finish gate |
| `algorithmic-art` | anthropics/skills @ c82f95bc9d46 | Apache-2.0 | Seeded procedural art |
| `skill-creator` | anthropics/skills @ c82f95bc9d46 | Apache-2.0 | Phase 7 brand/engine skills. It is also available as an org-synced skill; vendored for persistence. |
| Meng To, 22 skills: `threejs`, `gsap`, `build-threejs-scroll-worlds`, `cinematic-scroll-storytelling`, `cinematic-gsap-lenis-motion-system`, `scroll-scrubbed-visual-sequence`, `scroll-scrubbed-word-reveal`, `staggered-word-reveal`, `animation-systems`, `ambient-section-particles`, `build-interactive-particle-trail`, `hover-particle-dissolve`, `interactive-topography`, `3d-retina-resolution`, `animate-chrome-wordmarks`, `build-awwwards-quality-sites`, `editorial-portfolio-chapters`, `no-ai-design-slop`, `audit-ai-design-slop`, `optimize-web-animations`, `audit-reference-originality`, `stitched-full-page-capture` | mengto/skills @ ff2e339f75fc | MIT | Three.js, WebGL, GSAP and scroll choreography, particles, anti-slop review, performance, originality audit |

### Supplementary

| Skill | Source @ commit | License |
|---|---|---|
| `frontend-design`, `canvas-design`, `webapp-testing` | anthropics/skills @ c82f95bc9d46 | Apache-2.0 (canvas-design bundles OFL fonts) |
| `gsap-core`, `gsap-timeline`, `gsap-scrolltrigger`, `gsap-plugins`, `gsap-utils`, `gsap-react`, `gsap-performance`, `gsap-frameworks` | greensock/gsap-skills @ aed9cfd32777 | MIT |
| `web-design-guidelines`, `vercel-react-best-practices` | vercel-labs/agent-skills @ 18e8440f8e9e | MIT (per SKILL.md frontmatter; the repo has no root LICENSE file) |

### Already available to the account (not vendored, or vendored as a duplicate)

`frontend-design` (plugin), `skill-creator` (org-synced), superpowers process skills, and the Playwright MCP server. These come from the user's account and plugin configuration, not the repo.

## 4. Reviewed but not installed (with reasons)

| Candidate | Reason |
|---|---|
| Meng To `image-to-code` | Requires generating design images with an image model. That conflicts with "no AI image generation dependency" and can't run here. |
| Meng To `elevenlabs-tts`, `codex-gpt-image-2-5-flare`, `aura-asset-images`, `create-ai-avatar` | Paid or external AI APIs |
| Meng To liquid-glass skills (`black-liquid-glass`, `refract-liquid-glass`, `moss-glass-controls`) | The spec says "no excessive glass" |
| Meng To `gsap-scrolltrigger-storytelling` (9.5 MB of demos), `masked-reveal`, `progressive-blur`, `scroll-scrubbed-object-handoff` | Overlap with installed skills, or large demo payloads. Can be added on request. |
| Meng To `performance-profiling` | Apple/Instruments only |
| Meng To game, video and illustration categories (~150 skills) | Out of scope |
| `vercel-labs/agent-browser` | Needs its own CLI plus a Chrome download. Redundant with preinstalled Playwright and the Playwright MCP. |
| `vercel-labs/skills` → `find-skills` | Depends on the `npx skills` CLI and the skills.sh index, which this network doesn't allow. Discovery was done manually. |
| `remotion-dev/skills` (optional in the spec) | Deferred until promo video work. **Remotion uses its own license, not OSI open source.** My understanding, not verified this session: it is free for individuals and small companies and paid above a size threshold. Owner review is required before use. |
| Community GLSL skills (e.g. ckorhonen `shadertoy`, popey `threejs-shaders`, minimax `shader-dev`) | Found via search, **not vetted**. Candidates for Phase 1/4 only if the installed `threejs` skill proves thin on custom shaders. |
| Community accessibility skills (e.g. wshobson `wcag-audit-patterns`, snapsynapse `a11y-audit`, mastepanoski `wcag-accessibility-audit`) | Found via search, **not vetted**. `web-design-guidelines` plus Taste's checker already cover keyboard, focus, labels, contrast and reduced motion. Recommend vetting one before Phase 6. |
| Audio-processing / visual-regression skills | None found that justify adoption. Playwright `toHaveScreenshot` and our own Web Audio code are enough. |

## 5. Reference video skills

The context file says the video demonstrates **Taste (art direction), algorithmic-art (seeded p5.js art), Meng To's Three.js/GSAP skills, and skill-creator (brand skill)**. All four families are installed. **Blocker:** the video itself (youtube.com, i.ytimg.com) is blocked by this environment's network proxy, so I could not confirm the exact Meng To skill names used in the video, and no reference frames were captured (see `references/README.md`).

## 6. Security notes

- I read every installed skill's frontmatter and grepped its scripts for network, exec and delete operations.
- **Taste** registers a **Stop hook** (`node scripts/gate.mjs --hook claude`) while active. It no-ops without an armed `.taste-skill/build.json`. Its scripts spawn headless Chrome and local servers, and they delete only their own temp profiles. `icons.mjs` fetches from cdn.jsdelivr.net and `photos.mjs` from Wikimedia Commons, both only on explicit commands.
- No skill requires API keys or credentials.
- Vendored size: about 55 MB (Taste assets are 38 MB). That's acceptable for git, but it will grow the clone.

## 7. Restart required?

**Yes.** Start a new session (or restart Claude Code) in this repository to load the 38 project skills. They were verified as discovered by a fresh process.
