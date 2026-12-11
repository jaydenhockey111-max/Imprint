// Title plate and the optional Imprint mark, drawn with Canvas 2D on the main thread (where the web fonts are).
// The same functions draw the preview overlay and the full-size export patches, so the export matches the preview.
import type { Overlay } from '../engine/export.ts';
import { getFormat } from '../engine/studio/formats.ts';
import { getPalette } from '../engine/palettes.ts';
import type { Project } from '../engine/studio/project.ts';

const SERIF = '"Instrument Serif", "Times New Roman", serif';
const SANS = '"Geist Variable", system-ui, sans-serif';

export async function fontsReady() {
  try { await Promise.all([document.fonts.load(`400 40px ${SERIF}`), document.fonts.load(`400 20px ${SANS}`)]); } catch { /* system fallback */ }
}

/** Plate box in pixels for a format, or null when the plate is off. */
export function plateBox(p: Project, W: number, H: number) {
  if (!p.plate.show) return null;
  const f = getFormat(p.format);
  const u = Math.min(W, H);
  const m = u * 0.06;
  switch (f.id) {
    case 'poster': return { x: m, y: H * 0.865, w: W - 2 * m, h: H * 0.105, u };
    case 'square': return { x: m, y: H * 0.86, w: W - 2 * m, h: H * 0.11, u };
    case 'phone': return { x: m, y: H * 0.845, w: W - 2 * m, h: H * 0.1, u };
    case 'story': return { x: m, y: H * 0.715, w: W - 2 * m, h: H * 0.1, u };
    case 'desktop': return { x: W * 0.035, y: H * 0.74, w: W * 0.32, h: H * 0.15, u };
  }
}

export function drawPlate(ctx: CanvasRenderingContext2D, p: Project, W: number, H: number, provenance: string, id: string) {
  const b = plateBox(p, W, H);
  if (!b) return;
  const pal = getPalette(p.palette);
  const ink = pal.dark ? '#EDE6D8' : pal.inks[0];
  const soft = pal.dark ? 'rgba(237,230,216,.68)' : 'rgba(28,28,26,.62)';
  const big = b.u * (p.format === 'desktop' ? 0.05 : 0.062);
  const small = Math.max(9, b.u * 0.019);
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  let y = b.y + big;
  if (p.plate.title) {
    ctx.fillStyle = ink; ctx.font = `400 ${big}px ${SERIF}`;
    ctx.fillText(fit(ctx, p.plate.title, b.w * (p.format === 'desktop' ? 1 : 0.62)), b.x, y);
  } else y = b.y + small * 1.4;
  ctx.font = `400 ${small * 1.15}px ${SANS}`;
  ctx.fillStyle = soft;
  if (p.plate.inscription) { y += small * 2; ctx.fillText(fit(ctx, p.plate.inscription, b.w * (p.format === 'desktop' ? 1 : 0.62)), b.x, y); }
  // provenance gets its own full-width line so it is never shortened; date and code sit top right
  ctx.font = `400 ${small}px ${SANS}`;
  ctx.fillText(provenance, b.x, b.y + b.h - small * 0.2, b.w);
  const right = [p.plate.date, `Imprint ${id}`].filter(Boolean);
  if (p.format === 'desktop') {
    let yy = y + small * 2.1;
    for (const l of right) { ctx.fillText(fit(ctx, l, b.w), b.x, yy); yy += small * 1.6; }
  } else {
    ctx.textAlign = 'right';
    let yy = b.y + small * 1.4;
    for (const l of right) { ctx.fillText(fit(ctx, l, b.w * 0.34), b.x + b.w, yy); yy += small * 1.6; }
  }
  ctx.restore();
}

/** The small removable mark on social formats. */
export function drawMark(ctx: CanvasRenderingContext2D, p: Project, W: number, H: number) {
  const f = getFormat(p.format);
  if (!f.social || !p.branding) return;
  const pal = getPalette(p.palette);
  const u = Math.min(W, H);
  const size = u * 0.03;
  ctx.save();
  ctx.font = `400 ${size}px ${SERIF}`;
  ctx.fillStyle = pal.dark ? 'rgba(237,230,216,.62)' : 'rgba(28,28,26,.5)';
  ctx.textAlign = 'right';
  const y = f.id === 'story' ? H * 0.8 : H - u * 0.04;
  ctx.fillText('Imprint', W - u * 0.045, y);
  ctx.restore();
}

function fit(ctx: CanvasRenderingContext2D, s: string, w: number) {
  if (ctx.measureText(s).width <= w) return s;
  let t = s;
  while (t.length > 1 && ctx.measureText(t + '…').width > w) t = t.slice(0, -1);
  return t + '…';
}

/** Full-size overlay patches for an export: everything non-transparent the plate and mark draw. */
export function exportOverlays(p: Project, W: number, H: number, provenance: string, id: string): Overlay[] {
  const f = getFormat(p.format);
  if (!p.plate.show && !(f.social && p.branding)) return [];
  // Draw into a band-sized canvas per drawn area to keep memory low: the lower part of the sheet holds both.
  const y0 = Math.floor(p.format === 'desktop' && p.plate.show ? H * 0.7 : f.id === 'story' ? H * 0.68 : H * 0.8);
  const h = H - y0;
  const c = document.createElement('canvas');
  c.width = W; c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.translate(0, -y0);
  drawPlate(ctx, p, W, H, provenance, id);
  drawMark(ctx, p, W, H);
  const data = ctx.getImageData(0, 0, W, h).data;
  c.width = c.height = 0;
  return [{ x: 0, y: y0, w: W, h, rgba: data }];
}
