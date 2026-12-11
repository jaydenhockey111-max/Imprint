// Audio-to-visual mapping tables per engine, as implemented in src/engine/families/*.ts.
// Shown on /creative-lab and in the Phase 1 report. Keep in sync with the engine code.
export interface Mapping { feature: string; drives: string }
export interface EngineDoc { family: 'flow' | 'matter' | 'echo'; name: string; movement: string; summary: string; mappings: Mapping[]; seed: string; user: string; print: string }

export const ENGINES: EngineDoc[] = [
  {
    family: 'flow',
    name: 'FLOW',
    movement: 'Current Script',
    summary: 'Collision-aware streamlines traced through a curl-noise field that the recording builds. Time runs left to right; pitch runs bottom to top. Lines never cross, so loud passages pack the paper and pauses leave it bare.',
    mappings: [
      { feature: 'Loudness envelope (96 steps)', drives: 'Line spacing, so loud moments pack lines tightly, and turbulence (0.1 + envelope²)' },
      { feature: 'Silence and pauses', drives: 'Presence mask: paper left blank where the recording is quiet; short pauses are bridged' },
      { feature: 'Spectrogram (96 × 16 bands)', drives: 'Four curl-noise layers, one per band group, each weighted by that group’s energy at that moment and height' },
      { feature: 'Band range in use', drives: 'Vertical fit: the active band range fills the sheet, so a voice and a piano occupy the paper differently' },
      { feature: 'Onsets (14 strongest)', drives: 'Vortices at the onset’s time, placed at the spectral centroid; spin direction follows whether brightness is rising' },
      { feature: 'Spectral cell energy', drives: 'Ink tone of each line segment (three inks per palette)' },
      { feature: 'Strongest 4 vortices', drives: 'Accent colour at their cores' },
      { feature: 'Waveform peaks (optional layer)', drives: 'Silhouette or engraved contour of the real waveform' },
    ],
    seed: 'One or two broad gesture swirls, the base field angle (±0.5 rad) and the noise lattice. The audio decides where ink goes; the seed only changes handwriting. Seeds of one recording are therefore close relatives.',
    user: 'Line density, turbulence, line weight, line length, negative space, margin, waveform layer, palette, aspect.',
    print: 'Strongest print candidate. Fine lines hold up at 16 × 20 in; reads as an etching or a contour drawing.',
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
    ],
    seed: 'Path phases, sweep (82–92% of a loop), camera yaw and pitch, and light direction. Because path phases are seeded, seeds of one recording vary strongly in silhouette. This must be described honestly: the seed chooses the pose and path phase, the audio sets the proportions, width, twist and surface.',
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
