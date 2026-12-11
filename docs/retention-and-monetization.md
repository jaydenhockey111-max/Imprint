# Retention, sharing and monetization

**Status: proposal for founder approval (Phase 2C, 2026-12-11). Nothing here is built.** Every price, rate and conversion figure is a **hypothesis** until measured with real people. No payments, subscriptions, accounts or fulfilment are implemented, and none should be until a phase for them is approved.

---

## 1. The problem this solves

Phase 2B gives a person a good reason to make one piece and export a wallpaper. It gives no reason to return (nothing accumulates), a weak reason to share (the share card shows a result, not the surprise), and nothing to buy. This document proposes, in order, how to fix each: **collections** for return visits, **the transformation itself** as the thing shared, and **editions** for revenue.

Ground rules that come from the project's non-negotiables:
- No streaks, badges, loss-aversion prompts, notification nagging or other engagement manipulation.
- No account is needed to create, save or share.
- Original inputs never leave the device without an explicit, clearly described choice.
- No client-side gating is presented as security. No fake buy buttons, fake scarcity or waitlists posing as stores.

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
| 7 | Discover new interpretations: when a new medium or engine version ships, a saved piece can be seen in it. This is a reason to return, offered in the library only, with no notifications. | 4A+ |
| 8 | Export a collection as an object: a contact-sheet PNG, a printable PDF book (our own PDF writer or a reviewed dependency), or a ZIP of wallpapers. | 4A |

### 2.2 Technical design

- **Storage:** IndexedDB (one database, versioned schema), with a small wrapper of our own (about 100 lines, no dependency). Stored per piece: the canonical config (which already contains quantized features), the project settings, a small WebP thumbnail, created and modified dates, and collection membership. **Not stored by default:** the original text, image, file or audio.
- **Keeping originals:** an explicit per-piece choice, "Keep the original on this device so you can reinterpret it later", stored separately so it can be deleted on its own, with a visible size. It is never synced or shared.
- **Size:** a config with features is about 3–6 KB; a thumbnail about 15–30 KB. 1,000 pieces take roughly 20–40 MB (estimate). Originals can be much larger, so show the total and request `navigator.storage.persist()` only when the person saves their first collection.
- **Durability risk:** browsers can evict site storage (Safari is aggressive with sites not added to the home screen). Mitigation: **export and import a collection file** (a JSON of configs plus thumbnails), offered clearly. This is honest backup without accounts. Cloud sync is a later, opt-in, end-to-end-encrypted question and is not proposed now.
- **Privacy implications:** a library of journals or photos on a shared computer is exposed to anyone using that browser profile. Offer "Clear everything" and a per-collection delete, and say plainly that the library lives in this browser. An optional local passphrase lock would be cosmetic without real encryption (Web Crypto AES-GCM with a passphrase-derived key is possible). That is a later decision, and it must not be oversold.
- **Migration:** the Phase 2B single-project localStorage entry is imported as the first library item.

## 3. Sharing and organic growth

Shared content must sell *the transformation*, protect the original by default, and invite the recipient to make their own.

| Format | What it is | Privacy default | Phase / effort |
|---|---|---|---|
| **Privacy-safe share card** (exists) | Piece plus provenance plus the other two mediums | Input kinds only ("from a letter, kept private") | Extend in 3C |
| **Before / after** | Left: an abstracted *representation* of the input (word count and sentence bars for text, a 6×6 colour mosaic for a photo, a sparkline for data, a byte strip for a file). Right: the piece. | **Never the original content** unless the person explicitly includes it (e.g. their own name) | 4B |
| **Reveal clip** | 3–6 s vertical video of the transformation, recorded locally with `canvas.captureStream()` and `MediaRecorder` (WebM; MP4 where Safari supports it). Needs a spike: codec support, file size, speed on phones. | As above | 4B spike, then build |
| **Three mediums** | One input, Flow / Echo / Matter side by side | Kinds only | 3C |
| **Challenge link** | "This is what my first sentence became. What does yours become?" The link carries the sealed piece (no input) and opens the Studio with an empty input ready. | Sealed, as P2 | 3C |
| **Combined Imprints** | Two people's inputs in one piece (a couple, a family). Each person contributes on their own device. **Pairing:** person A shares a sealed piece; person B opens it and adds their own input locally; the result records both kinds and neither input. | Sealed | 4A/4B |

**Growth hypothesis to test (3B and 4B):** the reveal clip and the challenge link produce more second-generation creators than a static wallpaper does. Measure with privacy-friendly, aggregate counts only (D6): links opened, and challenges that led to a creation. No user IDs and nothing about content.

**Risks:** people may share sensitive inputs by mistake (the before/after must make inclusion of the original an obvious, explicit choice); platform previews (Open Graph) need a server render, which would break "nothing leaves the device". Recommendation: no server-rendered previews of personal pieces in this stage, a generic Imprint preview image instead.

## 4. Commercial strategy

All four categories are hypotheses. The most important constraint: **anything the browser generates, the browser can give away.** Because generation is local and the code is public, a "premium" resolution or bundle cannot be locked by client code (CLAUDE.md rule 3). Paid value must therefore come from what the browser cannot do on its own: physical objects, fulfilment, licences, hosted convenience, or curated content made by people.

| Category | What it would be | Enforceable? | Main risks | Suggested order |
|---|---|---|---|---|
| **1. Digital Editions** | Curated wallpaper bundles (one input across all formats and mediums, composed and signed), printable high-resolution files, a collection book PDF | Only by honour or convenience: the free Studio can make the same files | Low perceived value against a free tool; "why pay for what I can export?" | 3rd. Test as pay-what-you-want or a tip after export, never as a lock. |
| **2. Living Editions** | Animated artwork: looping live wallpapers, motion exports (MP4/WebM), the reveal in high quality | Same problem, plus device support (iOS live photos, Android live wallpapers) is fragmented | Engineering cost per platform; battery and performance on phones | 4th, after the reveal-clip spike proves the quality |
| **3. Physical Editions** | Posters, framed prints, gifts made from the recipe through a print-on-demand partner | **Yes.** Fulfilment is real value | Needs a server render (features sent with explicit consent), payments, a merchant of record, returns, print-colour accuracy and a legal review. If the founder is a minor, a parent or guardian owns the accounts and contracts | **1st pilot.** Most giftable, hardest to fake, clearest willingness-to-pay test |
| **4. Creator Editions** | A commercial-use licence for artwork (album covers, merch, brand assets) plus asset bundles (transparent PNGs, palettes, sizes) | **Yes, legally.** A licence is a contract, not a file | Legal drafting; checking that every input's rights belong to the licensee (their own music or photos); the fingerprint mode used on someone else's files | 2nd, once a licence text is reviewed |

### 4.1 Pilot design (Phase 5, needs separate approval)

- One offer: a printed poster from a saved piece, in two sizes.
- A hosted checkout (merchant of record or hosted payment links). No card data touches our code.
- The order sends **only the config (quantized features, settings)** with explicit consent text; the server renders and sends it to the printer. The original input is never sent.
- Success: real paid orders from people outside the founder's circle, plus a refunded end-to-end test purchase as evidence. Not page views, not sign-ups.
- Prices: to be set from print cost plus margin and tested. No price in this document is a claim.

## 5. Where this could fail

1. Collections may not bring people back: browsers are not where people keep memories, and storage eviction can erase trust. Evidence needed: 30-day return rate among people who saved more than three pieces.
2. Shared reveals may read as "another generative toy": the art has to be striking on a phone screen in under a second.
3. Physical prints of abstract art from a journal may matter only to a small, gift-driven audience. That can still be a business, but it is a niche until proven.
4. Every server step (print rendering, previews, sync) weakens the "made on your device" story. Each one must be explicit and minimal.
5. Without analytics (D6 is still unbuilt), none of the above can be measured. **Privacy-friendly aggregate analytics are a prerequisite for 3B onwards**, and each event needs founder approval.

## 6. Decisions requiring founder approval

| # | Decision | Recommendation |
|---|---|---|
| R1 | Local-first library in IndexedDB; originals not kept by default; export/import as the backup | Approve |
| R2 | No streaks, notifications or engagement mechanics; "new interpretations" shown only in the library | Approve |
| R3 | Before/after never shows original content by default | Approve |
| R4 | Reveal-clip spike in 4B before committing to Living Editions | Approve |
| R5 | First revenue pilot = Physical Editions (print), then Creator licence | Approve the direction; price, partner and legal review later |
| R6 | Digital Editions only as pay-what-you-want or a tip, never a client-side lock | Approve |
| R7 | Privacy-friendly aggregate analytics (D6) designed before Phase 3B | Approve the design work; each event needs separate approval |
