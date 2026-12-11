# Visual references and market scan

**Date:** 2026-12-11. **Method:** web search only. **Limits:** I did not visually inspect any site or artwork listed here. The build environment's network proxy blocks general web hosts, so Playwright can't load them. Every entry below is a lead to study, with the reason it's relevant. Each one needs a visual review (by the owner, or by a session with web access) before it influences a design decision. All of these are **inspiration only**: we don't copy layouts, brands or artwork.

## 1. Generative artists (what "collectible" generative art looks like)

| Artist / work | Verified facts (source) | Lesson for Imprint |
|---|---|---|
| Tyler Hobbs, *Fidenza* (Art Blocks Curated, 999 outputs) | Began generative work in 2016 with flow fields ([Ocula](https://ocula.com/artists/tyler-hobbs/)). One of Art Blocks' best-known works ([Rarible](https://rarible.com/blog/what-is-art-blocks/)). His process writing is at [tylerxhobbs.com/process](https://www.tylerxhobbs.com/process). | Flow fields earn collectibility through **disciplined parameter ranges, collision-aware strokes and restrained palettes**, not line count. This is the quality bar for family A. |
| Dmitri Cherniak, *Ringers* | Each output is derived from a transaction hash and generated in JavaScript in the browser ([Rarible](https://rarible.com/blog/what-is-art-blocks/)). | This matches our "hash → deterministic artwork" model exactly. One strong algorithm with huge variety beats many weak ones. |
| Matt DesLauriers, *Meridian* (1,000 editions) | One output was gifted to LACMA ([Rarible](https://rarible.com/blog/what-is-art-blocks/)). | Landscape-like contour bands rendered in the browser. Relevant to family A/C print aesthetics. |
| Zach Lieberman | Co-created openFrameworks and co-founded the School for Poetic Computation. Known for daily generative sketches ([MIT Media Lab](https://www.media.mit.edu/articles/no-brushes-no-canvas-this-artist-creates-stunning-abstract-art-by-writing-computer-code/)). | Shows how motion and line can feel human and warm, not technical. A tone reference for the animated edition. |
| Art Blocks curation model | About 3% of submissions are accepted into Curated ([Art Blocks](https://artblocks.io/curated/articles/about-art-blocks-curated)). | Curate our own outputs: tune parameter spaces so that *every* seed is print-worthy. Owner-curated gallery examples, not random dumps. |

Not verified: my searches returned nothing for Anna Lucia or Manolo Gamboa Naon. They are commonly cited generative artists, but I have no sourced facts, so they're left out.

## 2. Creative studios and award-winning web work (motion and craft)

| Studio / site | Verified facts | Lesson |
|---|---|---|
| Lusion (lusion.co) | Lusion v3 won Awwwards Developer Site of the Year 2023 ([Awwwards](https://www.awwwards.com/annual-awards-2023/developer-site-of-the-year)) and was a Webby winner ([Webby](https://winners.webbyawards.com/2024/websites-and-mobile-sites/general-desktop-mobile-sites/professional-services-self-promotion/281405/lusion)). | Real-time WebGL as *demonstration of craft*. Reference for the one signature scene: polish over quantity. |
| Locomotive (locomotive.ca) | Awwwards Agency of the Year 2024 ([Awwwards](https://www.awwwards.com/annual-awards-2024/agency-of-the-year)). | Editorial pacing and typographic scroll choreography. |
| Active Theory | *Prometheus Fuels* was Awwwards Site of the Year 2021; Webby Technical Achievement ([Webby](https://www.webbyawards.com/crafted-with-code/active-theory)). | Narrative WebGL. Also shows what to avoid: scene-first sites that hide the product. |
| Igloo Inc | Awwwards Site of the Year 2024 ([Awwwards 2024](https://awwwards.com/annual-awards-2024)). | High-end 3D landing. Study its loading strategy and performance, not its visuals. |
| Bonhomme | Luxury WebGL storytelling for watchmakers including TAG Heuer ([Codrops](https://tympanus.net/codrops/?p=118060)). | Luxury plus interaction, where the interaction is the story. |
| Awwwards 2025 Site of the Year | **Unverified.** Search results were ambiguous (badges near Lando Norris / OFF+BRAND and Messenger / abeto). Check https://www.awwwards.com/annual-awards/ directly. | n/a |

## 3. Luxury and gifting brands (tone, typography, restraint)

| Brand | Verified facts | Lesson |
|---|---|---|
| Aesop (built by Work & Co) | Work & Co says typography and layouts borrow from Aesop's packaging, and that a calm motion system echoes the store visit. Won a HOW International Design Award ([Work & Co](https://work.co/news/how-aesop)). | **The closest tonal reference for Imprint**: warm off-white ground, editorial type, product-as-hero, calm motion, educational content inside commerce. Unofficial palette notes (cream #fffef2, graphite #333) come from a reverse-engineered page and are unverified. |
| Cartier, *Watches & Wonders 2026* | Listed in Awwwards' luxury category ([Awwwards luxury](https://www.awwwards.com/websites/luxury/)). | Luxury pacing: few elements, large imagery, slow reveals. |

## 4. Market scan: personalized sound art (direct competition)

This is the most commercially important finding. **Personalized soundwave prints are an established and crowded category** ([search summary sources below](#sources)):

- Common products: waveform prints, framed prints, acrylic blocks and wood signs, often with a **QR code that plays the audio**. One Etsy listing charges about $49 per print and +$10 for the QR code. Another charges +$12 per extra recording.
- Typical workflow: the buyer sends a voice memo, and the seller produces a waveform design plus text.
- Use cases: weddings and first dances, memorials, baby heartbeats, gifts.
- One Etsy soundwave shop reports **37,555 sales since 2015**. Uncommon Goods sells custom song wall art.

**What this means for Imprint (hypotheses to validate, not conclusions):**

1. Demand for "a recording turned into wall art" exists and is proven at $40–60 for prints. That supports the spec's $49–99 print hypothesis. A **$9 digital** price is below what these products charge, which may undersell perceived value.
2. Competitors are almost all **literal waveforms**, made manually and slowly. Imprint's possible differentiation: (a) genuinely beautiful generative art that stands on its own, not a waveform; (b) instant, live, self-serve creation in the browser; (c) reproducibility and editions; (d) local privacy.
3. Risk: buyers may *want* the literal waveform ("I can see it's her voice"). Test this. An optional "signature trace" layer (a subtle, legible waveform integrated into the art) could bridge the two.
4. The QR "play the audio" feature conflicts with our "don't store raw audio" default. It's an opt-in hosted-keepsake feature for later, and it needs an explicit consent design.

## 5. Proposed starting art direction (from the spec plus this research; to be prototyped, not final)

- **Ground:** warm ivory (spec #F3EFE6). Ink #161713. Muted gold #A88650 is for **decorative use only** on ivory. Computed WCAG 2.x contrast ratios: ink on ivory **15.69:1** (passes AAA); gold on ivory **2.96:1** (fails AA even for large text, which needs 3:1); gold on ink **5.31:1** (passes AA). On ivory, gold text needs a darker gold. On dark sections it works as is.
- **Type:** an editorial serif or grotesk pairing with a commercial web license. Candidates to evaluate: open-licensed families (e.g. Fraunces, Newsreader, Instrument Serif, Inter Tight, Host Grotesk, all on Google Fonts under OFL; verify each) versus paid foundry fonts (an owner budget decision).
- **Composition:** asymmetric, art-led hero showing a *real* generated piece. One dominant moment per section. A gallery-wall rhythm for the three families.
- **Motion:** calm. Use one signature transformation, waveform → particles → artwork. Everywhere else, motion stays subtle.

## Sources

- Personalized sound art: [Etsy ArtsyVoiceprint](https://etsy.com/shop/ArtsyVoiceprint), [Towne Post: Soundwave Booth](https://townepost.com/indiana/lakes-region/echoed-art-the-soundwave-booth/), [Etsy SoundStoryStudio](https://www.etsy.com/ch/shop/SoundStoryStudio), [Etsy listing](https://www.etsy.com/listing/1730714305), [Uncommon Goods](https://www.uncommongoods.com/product/custom-song-wall-art), [notonthehighstreet](https://www.notonthehighstreet.com/munkimagik), [OnlyCaptions roundup](https://onlycaptions.com/best-personalized-soundwave-art-prints-for-music-lovers/), [CustomMade](https://www.custommade.com/personalized-soundwave-with-qr-code-framed-wood-si/by/schaferartstudio/)
- Taste skill reviews: [UX Planet](https://uxplanet.org/i-tested-3-claude-code-skills-for-web-design-which-one-is-best-521137220dc1), [Velox Themes](https://veloxthemes.com/blog/claude-code-skills-web-design), [MindStudio](https://www.mindstudio.ai/blog/taste-skill-ai-web-design)
- GSAP licensing: [Webflow](https://webflow.com/blog/gsap-becomes-free), [GSAP standard license](https://gsap.com/community/standard-license/)
