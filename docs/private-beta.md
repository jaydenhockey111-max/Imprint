# Imprint private beta

Branch `claude/private-beta`, from `a09b6e9` (Phase 3A.1). Status: ready for founder playtesting. Not deployed.

## What changed
- `/` is now the product: one page, one medium (Flow). Bring a file or paste text → transformation → customise → save PNG.
- `src/components/Beta.tsx` (new island), `src/beta/transform.ts` (transformation sequence), `src/styles/beta.css`, new `src/pages/index.astro`.
- Reused unchanged: `analyzeInput` adapters and their limits/cancel/timeout, `projectFor`, `toConfig`, the Flow worker, the streaming PNG exporter, plate overlays.
- The old landing moved to `/legacy/home/`; `/studio/`, `/creative-lab/` and Echo/Matter/Fusion code are preserved, unlinked and `noindex`. They are still reachable by URL.
- Transformation: the input's own measured 96-step envelope and detected accents are drawn as one line that fans into strands in the piece's inks, then fades into the real render. Reduced motion skips it.
- Customisation kept: colour (suggested + 8), 6 arrangements, texture/movement/curve/space, 5 sizes, optional words. Export is the existing PNG path at full size.
- Not built: BLOOM, AURA, new engines, Fusion, payments, accounts, analytics.

## Honest notes
- Gallery images in `public/beta/` are real output of this build (`tools/make-beta-gallery.mjs`). The piano is synthesized; the photo is NASA public domain.
- Photos give grey-ish "suggested" palettes (existing map@2 behaviour); users can switch palette.
- Only headless Chromium on Linux was tested. No real phones, Safari or Firefox.
- No feedback channel exists in the page: testers are told to reply to whoever sent the link.

## Run / deploy
```bash
npm ci && npm run build && npx astro preview --port 4399
node tools/qa-beta.mjs docs/private-beta/qa   # 34 checks
```
Deploy with `npm run build:beta` (`tools/build-beta.mjs`): a normal build, then it removes the legacy, Studio, creative-lab, directions, dev and transformation routes plus assets only they use. Source and `npm run build` are unchanged, so the internal pages still work in development and the full build. Upload `dist/` to any static host behind its access control. No server code or env vars.
