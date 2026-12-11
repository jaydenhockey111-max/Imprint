// Audio-to-visual mapping tables per engine, as implemented in src/engine/families/*.ts.
// Shown on /creative-lab and in the Phase 1 report. Keep in sync with the engine code.
export interface Mapping { feature: string; drives: string }
export interface EngineDoc { family: 'flow' | 'matter' | 'echo'; name: string; movement: string; summary: string; mappings: Mapping[]; seed: string; user: string; print: string }

export const ENGINES: EngineDoc[] = [
  {
    family: 'flow',
    name: 'FLOW',
    movement: 'Silk Current',
    summary: 'flow@2. Thousands of hair-fine translucent strands traced through a field the recording builds, inked by our own rasterizer so overlaps deepen like pigment (or glow like light on dark grounds). Time runs along one sweeping gesture; pitch spreads across it.',
    mappings: [
      { feature: 'Loudness envelope (96 steps)', drives: 'Width of the current at each moment, where strands are seeded (louder = more strands), and their opacity' },
      { feature: 'Spectrogram (96 × 16 bands)', drives: 'Which side of the current each strand starts on (low pitch one side, high the other) and its colour along the palette ramp' },
      { feature: 'Spectral flux over time', drives: 'Local turbulence: steady sound combs the strands straight; changing sound frays and curls them' },
      { feature: 'Flatness (noisiness)', drives: 'Overall turbulence floor' },
      { feature: 'Onsets (4 strongest)', drives: 'Vortices at their moment and pitch, with accent strands spiralling into them (the focal knots)' },
      { feature: 'Loudest moment', drives: 'Centre of the light pool: strands fade with distance from it' },
      { feature: 'Brightness (centroid)', drives: 'Angle of the sheen across the strands' },
      { feature: 'Dynamics and loudness', drives: 'Overall width of the current' },
      { feature: 'Beginning and end of the recording', drives: 'The current tapers to a point at both ends' },
    ],
    seed: 'The gesture: the direction and shape (sweep, S or arc) of the curve the recording is laid along, plus the noise lattice. Everything inside the gesture comes from the audio.',
    user: 'Rendering (silk, tress, vapour), strand density, turbulence, ink, strand length, negative space, sheen, margin, palette, aspect.',
    print: 'Hair-fine strands hold up at 16 × 20 in; the 100% crop reads as silk or engraving. The waveform layer of flow@1 is not ported yet.',
  },
  {
    family: 'matter',
    name: 'MATTER',
    movement: 'Cast Sound',
    summary: 'A pleated ribbon swept through space and lit as a physical object. The recording runs once along its length: thickness is loudness, twist is brightness, pleats are the high frequencies.',
    mappings: [
      { feature: 'Loudness envelope', drives: 'Ribbon width along its length (width = 0.04 + 0.4·sculpt^1.6·e^(1.3·sculpt))' },
      { feature: 'Low / mid / high band balance', drives: 'Shape of the path: low energy widens the vertical swing, mids add the second harmonic, highs add the third' },
      { feature: 'Onset rate (rhythm)', drives: 'Number of lobes in the path (2 to 4)' },
      { feature: 'Spectral centroid over time', drives: 'Twist: the ribbon turns as the sound brightens or darkens against its mean' },
      { feature: 'Tempo × tempo confidence', drives: 'Steady twist rate; ignored when no reliable pulse is found' },
      { feature: 'Upper bands over time', drives: 'Pleat amplitude; overall high energy sets pleat count' },
      { feature: 'Spectral flatness', drives: 'Surface grain (noisy sounds give a rougher cast)' },
      { feature: 'Silence share', drives: 'Body weight of the closed forms (ring, stone, vessel)' },
      { feature: 'matter@2: centroid, pitch, band balance, dynamics, loudness', drives: 'The ribbon path’s five phases (the seed only nudges each by ±0.35 rad)' },
      { feature: 'matter@2: silence share and duration', drives: 'How much of the loop the ribbon closes (68–90%)' },
      { feature: 'matter@2: 14 strongest onsets', drives: 'Creases: the ribbon pinches and lifts a ridge at each attack' },
      { feature: 'matter@2: upper bands and flatness', drives: 'A frilled outer edge where the sound is bright or noisy' },
    ],
    seed: 'matter@2: small path nudges (±0.35 rad), camera yaw and pitch, and light direction. The audio now sets the path itself, so different recordings give different silhouettes; seeds of one recording are variations of one shape.',
    user: 'Form (ribbon, ring, stone, vessel), sculpt depth, pleat detail, twist, material through palette, aspect.',
    print: 'Prints well as a photographic object at 12 × 15 in. Its strongest use may be a 3D-printable or cast object, which Phase 1 did not test.',
  },
  {
    family: 'echo',
    name: 'ECHO',
    movement: 'Halftone Orbits',
    summary: 'The recording read as a score of dots: time travels around an arc (or along staves), frequency bands are rings, and each dot’s size is that band’s energy at that moment.',
    mappings: [
      { feature: 'Tempo (when confident)', drives: 'Time slots snap to the beat, so rhythmic recordings form regular spokes' },
      { feature: 'Spectrogram, resampled per slot', drives: 'Dot size per band and moment, normalised against each band’s own peak' },
      { feature: 'Band range in use', drives: 'Which rings exist; unused bands are dropped' },
      { feature: 'Mid-level energy', drives: 'Open rings instead of filled dots' },
      { feature: 'Spectral flux (steadiness)', drives: 'Echo trail length: steady sounds leave longer trails' },
      { feature: 'Onsets', drives: 'Tick marks on the outer edge' },
      { feature: 'Waveform peaks (optional layer)', drives: 'Circular waveform or score line' },
    ],
    seed: 'Arc span and start angle, low bands inside or outside, core size, echo direction, ring curvature. Layout is a user choice.',
    user: 'Layout (orbit, score), time resolution, echo trails, dot size, margin, waveform layer, palette, aspect.',
    print: 'Graphic and legible at any size, poster-like. The most “readable” as data, so the least painterly.',
  },
];
