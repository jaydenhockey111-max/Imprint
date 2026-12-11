// Output formats. Each format recomposes the artwork (new aspect, its own composition region that keeps
// the gesture clear of system UI), rather than cropping one master image.
// Pixel sizes are fixed presets; they are not detected from the device.

export type FormatId = 'phone' | 'desktop' | 'square' | 'story' | 'poster';

export interface SafeZone { x: number; y: number; w: number; h: number; kind: 'clock' | 'bar' | 'dock' | 'band' }

export interface Format {
  id: FormatId;
  name: string;
  W: number;
  H: number;
  /** Composition region (fractions of the sheet: x0, y0, x1, y1) the gesture is fitted into. */
  region: [number, number, number, number];
  /** Region when the title plate is shown (posters reserve the lower band for it). */
  plateRegion?: [number, number, number, number];
  /** Areas that system UI or social apps cover, drawn as an optional overlay. */
  safe: SafeZone[];
  /** Social formats carry the small removable Imprint mark by default. */
  social: boolean;
  ppi?: number;
  note: string;
}

export const FORMATS: Format[] = [
  {
    id: 'phone', name: 'Phone', W: 1290, H: 2796, region: [0, 0.24, 1, 0.95], social: false,
    safe: [{ x: 0.18, y: 0.07, w: 0.64, h: 0.15, kind: 'clock' }, { x: 0.34, y: 0.972, w: 0.32, h: 0.007, kind: 'bar' }],
    note: 'Lock and home screen, 1290 × 2796',
  },
  {
    id: 'desktop', name: 'Desktop', W: 3840, H: 2160, region: [0.03, 0.05, 0.97, 0.89], social: false,
    safe: [{ x: 0, y: 0, w: 1, h: 0.028, kind: 'bar' }, { x: 0.3, y: 0.925, w: 0.4, h: 0.06, kind: 'dock' }],
    note: '4K desktop, 3840 × 2160',
  },
  {
    id: 'square', name: 'Square', W: 2160, H: 2160, region: [0, 0, 1, 1], social: true,
    safe: [], note: 'Square post, 2160 × 2160',
  },
  {
    id: 'story', name: 'Story', W: 1080, H: 1920, region: [0, 0.13, 1, 0.82], social: true,
    safe: [{ x: 0, y: 0, w: 1, h: 0.12, kind: 'band' }, { x: 0, y: 0.83, w: 1, h: 0.17, kind: 'band' }],
    note: 'Vertical story, 1080 × 1920',
  },
  {
    id: 'poster', name: 'Poster', W: 4800, H: 6000, region: [0, 0, 1, 1], plateRegion: [0, 0, 1, 0.85], social: false, ppi: 300,
    safe: [], note: '16 × 20 in at 300 ppi, 4800 × 6000',
  },
];

export function getFormat(id: string): Format {
  return FORMATS.find((f) => f.id === id) ?? FORMATS[0];
}

/** Pixel size that fits a format into a box, keeping its aspect. */
export function fitFormat(f: Format, maxW: number, maxH: number): { W: number; H: number } {
  const k = Math.min(maxW / f.W, maxH / f.H);
  return { W: Math.max(16, Math.round(f.W * k)), H: Math.max(16, Math.round(f.H * k)) };
}
