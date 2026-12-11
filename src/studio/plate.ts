// Text on artwork, drawn with Canvas 2D on the main thread (where the web fonts are):
// - wallpapers (phone, desktop, square, story): an optional inscription, off by default, placed clear of
//   lock-screen clocks, widgets, docks and app bands. No IDs, provenance or branding are forced onto them.
// - posters: the optional title plate, which also carries where the shape came from (a print label).
// - social formats: the small, removable Imprint mark.
// The same functions draw the preview overlay and the full-size export patches, so the export matches the preview.
import type { Overlay } from '../engine/export.ts';
import { getFormat } from '../engine/studio/formats.ts';
import { getPalette } from '../engine/palettes.ts';
import type { Project } from '../engine/studio/project.ts';
import type { Score } from '../engine/studio/score.ts';

export const SERIF = '"Instrument Serif", "Times New Roman", serif';
export const SANS = '"Geist Variable", system-ui, sans-serif';

type Ctx = CanvasRenderingContext2D;

export async function fontsReady() {
  try { await Promise.all([document.fonts.load(`400 40px ${SERIF}`), document.fonts.load(`italic 400 40px ${SERIF}`), document.fonts.load(`400 20px ${SANS}`)]); } catch { /* system fallback */ }
}

function inks(p: Project) {
  const pal = getPalette(p.palette);
  return { pal, ink: pal.dark ? '#EDE6D8' : pal.inks[0], soft: pal.dark ? 'rgba(237,230,216,.68)' : 'rgba(28,28,26,.62)' };
}

// ---------- wallpaper inscription ----------

export type InscriptionStyle = 'serif' | 'date' | 'initials';
export function inscriptionStyle(text: string): InscriptionStyle {
  const t = text.trim();
  if (/^[\d\s.\/\-·,]+$/.test(t) && /\d/.test(t)) return 'date';
  if (/^[\p{L}.\s]{1,5}$/u.test(t) && t.replace(/[.\s]/g, '').length <= 3) return 'initials';
  return 'serif';
}

/**
 * Where the inscription sits, per format and choice. Fractions of the sheet, chosen to stay out of:
 * phone: the clock and widgets (top ~30%) and the torch/camera buttons and home bar (bottom ~12%);
 * desktop: the menu bar, the dock (bottom centre) and desktop icons (top right on macOS);
 * story: the app bands at the top and bottom.
 */
export function inscriptionSpot(p: Project): { x: number; y: number; align: CanvasTextAlign } | null {
  const w = p.words;
  if (!w?.show || !w.text.trim() || p.format === 'poster') return null;
  const place = w.place;
  switch (p.format) {
    case 'phone': return place === 'high' ? { x: 0.5, y: 0.355, align: 'center' } : place === 'corner' ? { x: 0.1, y: 0.82, align: 'left' } : { x: 0.5, y: 0.835, align: 'center' };
    case 'desktop': return place === 'high' ? { x: 0.04, y: 0.1, align: 'left' } : place === 'corner' ? { x: 0.96, y: 0.86, align: 'right' } : { x: 0.04, y: 0.86, align: 'left' };
    case 'story': return place === 'high' ? { x: 0.5, y: 0.19, align: 'center' } : place === 'corner' ? { x: 0.08, y: 0.78, align: 'left' } : { x: 0.5, y: 0.78, align: 'center' };
    default: return place === 'high' ? { x: 0.5, y: 0.1, align: 'center' } : place === 'corner' ? { x: 0.06, y: 0.93, align: 'left' } : { x: 0.5, y: 0.92, align: 'center' };
  }
}

function inscriptionFont(p: Project, W: number, H: number) {
  const style = inscriptionStyle(p.words!.text);
  const u = Math.min(W, H);
  const base = p.format === 'desktop' ? u * 0.034 : p.format === 'phone' ? u * 0.062 : u * 0.05;
  if (style === 'date') return { style, size: base * 0.5, font: `400 ${base * 0.5}px ${SANS}`, track: 0.32 };
  if (style === 'initials') return { style, size: base * 1.05, font: `400 ${base * 1.05}px ${SERIF}`, track: 0.18 };
  return { style, size: base, font: `italic 400 ${base}px ${SERIF}`, track: -0.005 };
}

export function drawInscription(ctx: Ctx, p: Project, W: number, H: number) {
  const s = inscriptionSpot(p);
  if (!s) return;
  const { ink } = inks(p);
  const f = inscriptionFont(p, W, H);
  let text = p.words!.text.trim();
  if (f.style === 'initials') text = text.toUpperCase();
  ctx.save();
  ctx.font = f.font;
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.86;
  ctx.textAlign = s.align;
  ctx.textBaseline = 'alphabetic';
  try { (ctx as any).letterSpacing = `${(f.track * f.size).toFixed(2)}px`; } catch { /* older browsers: no tracking */ }
  ctx.fillText(fit(ctx, text, W * (p.format === 'desktop' ? 0.4 : 0.8)), s.x * W, s.y * H);
  ctx.restore();
}

// ---------- poster plate ----------

export function plateBox(p: Project, W: number, H: number) {
  if (!p.plate.show || p.format !== 'poster') return null;
  const u = Math.min(W, H);
  const m = u * 0.06;
  return { x: m, y: H * 0.865, w: W - 2 * m, h: H * 0.105, u };
}

export function drawPlate(ctx: Ctx, p: Project, W: number, H: number, provenance: string, id: string) {
  const b = plateBox(p, W, H);
  if (!b) return;
  const { ink, soft } = inks(p);
  const big = b.u * 0.062;
  const small = Math.max(9, b.u * 0.019);
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  let y = b.y + big;
  if (p.plate.title) {
    ctx.fillStyle = ink; ctx.font = `400 ${big}px ${SERIF}`;
    ctx.fillText(fit(ctx, p.plate.title, b.w * 0.62), b.x, y);
  } else y = b.y + small * 1.4;
  ctx.font = `400 ${small * 1.15}px ${SANS}`;
  ctx.fillStyle = soft;
  if (p.plate.inscription) { y += small * 2; ctx.fillText(fit(ctx, p.plate.inscription, b.w * 0.62), b.x, y); }
  ctx.font = `400 ${small}px ${SANS}`;
  ctx.fillText(provenance, b.x, b.y + b.h - small * 0.2, b.w);
  ctx.textAlign = 'right';
  let yy = b.y + small * 1.4;
  for (const l of [p.plate.date, `Imprint ${id}`].filter(Boolean)) { ctx.fillText(fit(ctx, l, b.w * 0.34), b.x + b.w, yy); yy += small * 1.6; }
  ctx.restore();
}

// ---------- social mark ----------

export function drawMark(ctx: Ctx, p: Project, W: number, H: number) {
  const f = getFormat(p.format);
  if (!f.social || !p.branding) return;
  const { pal } = inks(p);
  const u = Math.min(W, H);
  ctx.save();
  ctx.font = `400 ${u * 0.03}px ${SERIF}`;
  ctx.fillStyle = pal.dark ? 'rgba(237,230,216,.62)' : 'rgba(28,28,26,.5)';
  ctx.textAlign = 'right';
  ctx.fillText('Imprint', W - u * 0.045, f.id === 'story' ? H * 0.8 : H - u * 0.04);
  ctx.restore();
}

/** Everything text-like on the sheet, in drawing order. */
export function drawOverlay(ctx: Ctx, p: Project, W: number, H: number, provenance: string, id: string) {
  drawPlate(ctx, p, W, H, provenance, id);
  drawInscription(ctx, p, W, H);
  drawMark(ctx, p, W, H);
}

function fit(ctx: Ctx, s: string, w: number) {
  if (ctx.measureText(s).width <= w) return s;
  let t = s;
  while (t.length > 1 && ctx.measureText(t + '…').width > w) t = t.slice(0, -1);
  return t + '…';
}

/** Full-size overlay patches for an export: one horizontal strip per drawn element, to keep memory low. */
export function exportOverlays(p: Project, W: number, H: number, provenance: string, id: string): Overlay[] {
  const f = getFormat(p.format);
  const strips: [number, number][] = [];
  const pb = plateBox(p, W, H);
  if (pb) strips.push([pb.y - pb.u * 0.02, pb.y + pb.h + pb.u * 0.02]);
  const s = inscriptionSpot(p);
  if (s) { const size = inscriptionFont(p, W, H).size; strips.push([s.y * H - size * 1.3, s.y * H + size * 0.6]); }
  if (f.social && p.branding) { const u = Math.min(W, H); const y = f.id === 'story' ? H * 0.8 : H - u * 0.04; strips.push([y - u * 0.04, y + u * 0.015]); }
  const out: Overlay[] = [];
  for (const [a, b] of strips) {
    const y0 = Math.max(0, Math.floor(a)), y1 = Math.min(H, Math.ceil(b));
    if (y1 <= y0) continue;
    const c = document.createElement('canvas');
    c.width = W; c.height = y1 - y0;
    const ctx = c.getContext('2d')!;
    ctx.translate(0, -y0);
    drawOverlay(ctx, p, W, H, provenance, id);
    out.push({ x: 0, y: y0, w: W, h: y1 - y0, rgba: ctx.getImageData(0, 0, W, y1 - y0).data });
    c.width = c.height = 0;
  }
  return out;
}

// ---------- the score, drawn ----------

/** Draw a score into a box: letters as a melody line, digits as bars, a feeling or sound as a loudness line. */
export function drawScore(ctx: Ctx, s: Score, x: number, y: number, w: number, h: number, ink: string, soft: string, accent: string) {
  ctx.save();
  const n = s.values.length;
  const markH = s.marks.length ? Math.max(10, h * 0.22) : 0;
  const top = y, bottom = y + h - markH - (markH ? h * 0.06 : 0);
  if (s.kind === 'date') {
    const bw = w / n;
    s.values.forEach((v, i) => {
      const bh = Math.max(2, (v ?? 0) * (bottom - top) * 0.92 + 2);
      ctx.fillStyle = (v ?? 0) >= 7 / 9 ? accent : ink;
      ctx.fillRect(x + i * bw + bw * 0.3, bottom - bh, bw * 0.4, bh);
    });
  } else if (s.kind === 'word') {
    const step = w / n;
    ctx.strokeStyle = soft; ctx.lineWidth = Math.max(1, h * 0.012);
    ctx.beginPath(); let started = false;
    s.values.forEach((v, i) => {
      if (v === null) { started = false; return; }
      const px = x + (i + 0.5) * step, py = bottom - v * (bottom - top);
      if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
    });
    ctx.stroke();
    s.values.forEach((v, i) => {
      if (v === null) return;
      const px = x + (i + 0.5) * step, py = bottom - v * (bottom - top);
      ctx.fillStyle = i === 0 ? accent : ink;
      ctx.beginPath(); ctx.arc(px, py, Math.max(2, h * 0.045), 0, Math.PI * 2); ctx.fill();
    });
  } else {
    ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1, h * 0.014);
    ctx.beginPath();
    s.values.forEach((v, i) => {
      const px = x + (i / Math.max(1, n - 1)) * w, py = bottom - (v ?? 0) * (bottom - top);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }
  if (s.marks.length) {
    ctx.fillStyle = soft;
    ctx.font = `400 ${markH * 0.8}px ${SANS}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const step = w / n;
    s.marks.forEach((m, i) => { if (m.trim()) ctx.fillText(m, x + (i + 0.5) * step, y + h); });
  }
  ctx.restore();
}

// ---------- share card ----------

export interface CardArt { medium: string; image: CanvasImageSource }

/**
 * A 1080 × 1350 card that says why the piece is interesting: the artwork, the input that shaped it (as its
 * score), a plain sentence on how, and the same input in the other two mediums. Personal words or dates appear
 * only when the person leaves "Show what made it" on.
 */
export function drawShareCard(ctx: Ctx, o: { p: Project; main: CanvasImageSource; others: CardArt[]; score: Score; showInput: boolean; mark: boolean; provenance: string }) {
  const W = 1080, H = 1350;
  const { pal, ink, soft } = inks(o.p);
  ctx.save();
  ctx.fillStyle = pal.ground; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(o.main, 60, 60, 960, 900);
  const left = 60, top = 1010;
  // input
  ctx.fillStyle = soft; ctx.font = `400 22px ${SANS}`; ctx.textBaseline = 'alphabetic';
  const lead = o.score.kind === 'sound' ? 'Shaped by' : o.score.kind === 'feeling' ? 'Composed from the feeling' : o.score.kind === 'word' ? 'Composed from the word' : 'Composed from the date';
  ctx.fillText(lead, left, top + 20);
  ctx.fillStyle = ink; ctx.font = `400 74px ${SERIF}`;
  const title = o.showInput || o.score.kind === 'feeling' || o.score.kind === 'sound' ? o.score.title : '(kept private)';
  ctx.fillText(fit(ctx, title, 560), left, top + 98);
  if (o.showInput || o.score.kind === 'feeling' || o.score.kind === 'sound') drawScore(ctx, o.score, left, top + 128, 520, 96, ink, soft, pal.accent);
  ctx.fillStyle = soft; ctx.font = `400 19px ${SANS}`;
  wrap(ctx, o.provenance, left, top + 268, 560, 26);
  // other mediums
  let x = W - 60 - 2 * 170 - 20;
  for (const a of o.others.slice(0, 2)) {
    ctx.drawImage(a.image, x, top, 170, 212);
    ctx.fillStyle = soft; ctx.font = `400 19px ${SANS}`; ctx.textAlign = 'left';
    ctx.fillText(`as ${a.medium}`, x, top + 240);
    x += 190;
  }
  if (o.mark) { ctx.fillStyle = soft; ctx.font = `400 30px ${SERIF}`; ctx.textAlign = 'right'; ctx.fillText('Imprint', W - 60, H - 44); }
  ctx.restore();
}

function wrap(ctx: Ctx, text: string, x: number, y: number, w: number, lh: number) {
  let line = '';
  for (const word of text.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (ctx.measureText(t).width > w && line) { ctx.fillText(line, x, y); y += lh; line = word; } else line = t;
  }
  if (line) ctx.fillText(line, x, y);
}
