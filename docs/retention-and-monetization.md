# Retention, sharing and monetization

**Status: approved with revisions (Phase 2C, 2026-12-11): R1, R3, R4 as proposed; R2, R5, R6, R7 revised; P4 added (§6). Nothing here is built.** Every price, rate and conversion figure is a **hypothesis** until measured with real people. No payments, subscriptions, accounts or fulfilment are implemented, and none should be until a phase for them is approved.

---

## 1. The problem this solves

Phase 2B gives a person a good reason to make one piece and export a wallpaper. It gives no reason to return (nothing accumulates), a weak reason to share (the share card shows a result, not the surprise), and nothing to buy. This document proposes, in order, how to fix each: **collections** for return visits, **the transformation itself** as the thing shared, and **editions** for revenue.

Ground rules that come from the project's non-negotiables:
- No manipulative engagement mechanics, artificial scarcity or meaningless streaks (R2). Genuine recurring experiences are welcome: creative challenges, new mediums, monthly collections, annual retrospectives, and optional user-controlled reminders if later justified.
- No account is needed to create, save or share. The core creation experience stays free (R6).
- Original inputs never leave the device without an explicit, clearly described choice.
- Client-side restrictions are never presented as payment enforcement; paid entitlements are verified server-side where needed. No fake buy buttons, fake scarcity or waitlists posing as stores.

## 2. Local-first collections (retention)

### 2.1 What people can do (staged)

| Stage | Capability | Phase |
|---|---|---|
| 1 | Save many creations. The library shows thumbnails, provenance and dates. | 4A |
| 2 | Organize them into named collections ("Us", "2026", "Mum's letters"). A piece can sit in several. | 4A |
| 3 | Revisit: open any piece in the Studio exactly as it was (the config reproduces it). | 4A |
| 4 | Reinterpret: re-render a saved piece in another medium, or, if the original was kept, re-analyse it with a newer adapter. The result is labelled as a new version. | 4A |
| 5 | Combine saved Imprints into one composition (the `mix@1` mechanism; a saved Imprint is already a Signal). | 4A |
| 6 | Monthly or yearly collections: a time-based view built from the saved dates, and a "year in Imprints" composition that combines a year's pieces. Generated when the person asks, never pushed. | 4A |
| 7 | Discover new interpretations: when a new medium or engine version ships, a saved piece can be seen in it. Shown in the library; an optional, user-controlled reminder only if later justified (R2). | 4A+ |
| 8 | Export a collection as an object: a contact-sheet PNG, a printable PDF book (our own PDF writer or a reviewed dependency), or a ZIP of wallpapers. | 4A |

### 2.2 Technical design

- **Storage:** IndexedDB (one database, versioned schema), with a small wrapper of our own (about 100 lines, no dependency). Stored per piece: the canonical config (which already contains quantized features), the project settings, a small WebP thumbnail, created and modified dates, and collection membership. **Not stored by default:** the original text, image, file or audio.
- **Keeping originals:** an explicit per-piece choice, "Keep the original on this device so you can reinterpret it later", stored separately so it can be deleted on its own, with a visible size. It is never synced or shared.
- **Size:** a config with features is about 3–6 KB; a thumbnail about 15–30 KB. 1,000 pieces take roughly 20–40 MB (estimate). Originals can be much larger, so show the total and request `navigator.storage.persist()` only when the person saves their first collection.
- **Durability risk:** browsers can evict site storage (Safari is aggressive with sites not added to the home screen). Mitigation: **export and import a collection file** (a JSON of configs plus thumbnails), offered clearly. This is honest backup without accounts. Cloud sync is a later, opt-in, end-to-end-encrypted question and is not proposed now.
- **Privacy implications:** a library of journals or photos on a shared computer is exposed to anyone using that browser profile. Offer "Clear everything" and a per-collection delete, and say plainly that the library lives in this browser. An optional local passphrase lock would be cosmetic without real encryption (Web Crypto AES-GCM with a passphrase-derived key is possible). That is a later decision, and it must not be oversold.
- **Migration:** the Phase 2B single-project localStorage entry is imported as the first library item.

## 3. Sharing and organic growth

Shared content must sell *the transformation*, protect the original by default, and invite the recipient to make their own. **Default (P4): image-only sharing.** A reproducible recipe link is an explicit choice, and the person is told what it can reveal (e.g. a data curve, an image's coarse structure, that a short word or date can be guessed). Sensitive features are coarsened or omitted in recipes where appropriate. The artwork itself may reveal aspects of its source, and we say so. Nothing is called encryption or anonymization.

| Format | What it is | Privacy default | Phase / effort |
|---|---|---|---|
| **Privacy-safe share card** (exists) | Piece plus provenance plus the other two mediums | Input kinds only ("from a letter, kept private") | Extend in 3C |
| **Before / after** | Left: an abstracted *representation* of the input (word count and sentence bars for text, a 6×6 colour mosaic for a photo, a sparkline for data, a byte strip for a file). Right: the piece. | **Never the original content** unless the person explicitly includes it (e.g. their own name) | 4B |
| **Reveal clip** | 3–6 s vertical video of the transformation, recorded locally with `canvas.captureStream()` and `MediaRecorder` (WebM; MP4 where Safari supports it). Needs a spike: codec support, file size, speed on phones. | As above | 4B spike, then build |
| **Three mediums** | One input, Flow / Echo / Matter side by side | Kinds only | 3C |
| **Challenge link** | "This is what my first sentence became. What does yours become?" Opens the Studio with an empty input ready; carries the image, and a sealed recipe only if the sender chose recipe sharing. | Image only by default (P4) | 3C |
| **Combined Imprints** | Two people's inputs in one piece (a couple, a family). Each person contributes on their own device. **Pairing:** person A shares a sealed piece; person B opens it and adds their own input locally; the result records both kinds and neither input. | Sealed | 4A/4B |

**Growth hypothesis to test (3B and 4B):** the reveal clip and the challenge link produce more second-generation creators than a static wallpaper does. Measure first through observed sessions, then with a few individually approved, privacy-conscious events (R7). Never inputs, file names, sensitive features or personal configs.

**Risks:** people may share sensitive inputs by mistake (the before/after must make inclusion of the original an obvious, explicit choice); platform previews (Open Graph) need a server render, which would break "nothing leaves the device". Recommendation: no server-rendered previews of personal pieces in this stage, a generic Imprint preview image instead.

## 4. Commercial strategy

All offers are hypotheses. **No permanent revenue sequence is set before customer validation (R5).** The core creation experience stays free and compelling (R6). Paid offers may include browser-generated value (premium convenience, curated bundles, enhanced exports) as well as rights and optional server-side services. Where payment must be enforced, entitlements are verified server-side; client-side checks are never presented as security.

| Offer | What it would be | Enforcement | Main costs and risks |
|---|---|---|---|
| **Premium digital editions** | Curated bundles across formats and mediums, enhanced exports, collection books | Verified entitlement for server-delivered files; otherwise value-based (people pay for curation and convenience) | Perceived value next to the free Studio; building entitlements |
| **Fusion gift editions** | A combined piece for two people or a family, presented as a gift (digital, with an optional print) | Entitlement or fulfilment | Needs Fusion and gifting UX; the emotional case is untested |
| **Animated editions** | Living wallpapers, motion exports, high-quality reveals | Entitlement; platform packaging | Fragmented platform support; phone performance (R4 spike first) |
| **Creator bundles** | Commercial-use licence plus asset packs | A licence is a contract | Legal drafting; the licensee must own their inputs' rights |
| **Physical prints** | Posters, framed prints, gifts via print-on-demand | Fulfilment | Server render from the config (explicit consent), merchant, returns, colour accuracy, operations. A parent or guardian owns accounts and contracts if required |

### 4.1 Purchase-interest experiments (Phase 5, needs separate approval)

- **Transparent:** any test of an offer that isn't built says so before payment details are asked for ("coming soon, leave your email" or a refundable pre-order). No fake checkout, no fake scarcity.
- **Compare offers on four criteria (S7):** demonstrated demand (actual pre-orders or purchases, not clicks), contribution margin, implementation complexity, operational burden.
- **Then one real offer:** hosted checkout or merchant of record (no card data in our code), verified entitlements where needed, a refunded end-to-end test purchase as evidence.
- Server-side steps (print render, delivered files) send only what is needed, with explicit consent; private inputs stay local (R6).
- Prices come from cost and margin and are tested; nothing here is a price claim.

## 5. Where this could fail

1. Collections may not bring people back: browsers are not where people keep memories, and storage eviction can erase trust. Evidence needed: 30-day return rate among people who saved more than three pieces.
2. Shared reveals may read as "another generative toy": the art has to be striking on a phone screen in under a second.
3. Physical prints of abstract art from a journal may matter only to a small, gift-driven audience. That can still be a business, but it is a niche until proven.
4. Every server step (print rendering, previews, sync) weakens the "made on your device" story. Each one must be explicit and minimal.
5. Without measurement none of the above can be proven. Start with observed sessions and a few individually approved events (R7); don't build an analytics platform before validation.

## 6. Founder decisions (final, 2026-12-11)

The full table of all 17 decisions is in `docs/imprint-2.0-strategy.md` §10. This document applies R1–R7 and P4 as approved there.
