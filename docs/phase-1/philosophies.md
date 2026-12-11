# Algorithmic philosophies (Phase 1)

Written with the `algorithmic-art` skill's method: a philosophy first, then the algorithm. Production code is our own TypeScript engine (`src/engine/families/`), not p5.js (CLAUDE.md). The rule that binds all three: **the recording decides where the marks go; the seed only decides the handwriting.** Nothing is decorative noise. Every structural decision traces back to a measured feature, listed in `src/data/mappings.ts`.

## FLOW: "Current Script"

A recording is a current that passes once across a sheet of paper and leaves its lines behind. Time runs left to right; pitch runs from the bottom of the sheet to the top. The field the lines follow is built from four layers of curl noise, one per group of frequency bands, and each layer is only as strong as its band group is loud at that moment and height. A voice therefore writes in the middle of the sheet, a bass groove writes low, rain writes everywhere at once.

Lines are traced with a collision-aware streamline method (after Jobard and Lefer): each new line starts where there is room and stops before it touches another. Spacing tightens with loudness, so a shout packs the paper and a whisper leaves it open. Where the recording is silent the paper stays bare, with short pauses bridged so that speech reads as phrases rather than stutter. The strongest onsets become vortices, turning the way the brightness was moving at that instant; the four strongest carry the single accent colour.

The intended feel is an etching made by a careful hand: fine, tapered, never crossing, with real negative space. Variation between seeds of one recording is deliberately modest (gesture swirls and field angle), because the piece should belong to its recording first.

## MATTER: "Cast Sound"

A recording is cast as one continuous object, a pleated ribbon that travels once through space from the first moment to the last. Loudness is width: the ribbon swells through loud passages and narrows to a blade in quiet ones. The balance of low, middle and high energy shapes the path; the rhythm sets how many lobes it makes. As the sound brightens or darkens against its own average the ribbon twists, and a confident pulse adds a steady turn. High frequencies raise pleats across its surface; noise-like sounds roughen the cast.

The ribbon is lit as a physical object in an environment, with a soft shadow on the ground and glaze pooling in its folds, so it reads as porcelain, steel or bronze rather than as a graph. The seed chooses the path phases, the pose and the light. That gives strong variety between seeds, and it must be described honestly: the seed sets the pose and phase; the audio sets proportion, width, twist and surface.

## ECHO: "Halftone Orbits"

A recording is read as a score of dots. Time travels around an arc (or along staves in the score layout); each active frequency band is a ring; each dot's size is that band's energy at that moment, measured against the band's own peak so quiet bands still speak. When a clear pulse exists the time slots snap to it, so rhythmic recordings form regular spokes and free speech does not. Middle energies become open rings; steady sounds leave longer echo trails; onsets are ticked on the outer edge.

It is the most legible of the three: a viewer can learn to read it, and two recordings are easy to tell apart. That legibility is its strength for gifting and its limit as fine art.
