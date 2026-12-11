// Live MATTER sculpture: slow turntable rotation, drag to turn, pauses offscreen, static poster on failure.
import { MatterRenderer } from '../render/matter-three.ts';
import { generateMatter } from '../engine/families/matter.ts';
import { makeConfig, withAspect } from '../render/artwork.ts';
import { FEATURES, reducedMotion } from './art.ts';
import { artworkId } from '../engine/config.ts';

export interface SculptureHandle { set(rec: string, params?: Record<string, number | string>): string; toggle(): boolean; dispose(): void }

export function mountSculpture(host: HTMLElement, opts: { recording: string; seed: string; palette: string; onChange?: (id: string, rec: string) => void }): SculptureHandle | null {
  const canvas = host.querySelector<HTMLCanvasElement>('canvas')!;
  let r: MatterRenderer;
  try {
    r = new MatterRenderer({ canvas, pixelRatio: Math.min(window.devicePixelRatio || 1, window.innerWidth < 760 ? 1.5 : 2) });
  } catch {
    host.classList.add('no-gl');
    return null;
  }
  let rot = 0, vel = 0, dragging = false, lastX = 0, playing = !reducedMotion(), visible = true, raf = 0, dirty = true;
  let rec = opts.recording;
  const set = (recording: string, params: Record<string, number | string> = {}) => {
    rec = recording;
    const cfg = withAspect(makeConfig('matter', FEATURES[recording], opts.seed, opts.palette, params), 1);
    r.setScene(generateMatter(cfg, 'full'));
    dirty = true;
    const id = artworkId(cfg);
    opts.onChange?.(id, recording);
    return id;
  };
  const size = () => {
    const b = host.getBoundingClientRect();
    return [Math.max(2, Math.round(b.width)), Math.max(2, Math.round(b.height))];
  };
  const frame = () => {
    raf = 0;
    if (!visible || r.contextLost) return;
    if (playing && !dragging) rot += 0.0025;
    rot += vel; vel *= 0.92;
    const [w, h] = size();
    r.renderer.setSize(w, h, false);
    r.frame(w / h);
    r.pivot.rotation.y = (r.current?.view.yaw ?? 0) + rot;
    r.renderer.render(r.scene, r.camera);
    host.classList.add('live');
    dirty = false;
    if (playing || Math.abs(vel) > 1e-4 || dragging) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  set(rec);
  kick();
  host.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; host.setPointerCapture(e.pointerId); kick(); });
  host.addEventListener('pointermove', (e) => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; rot += dx * 0.008; vel = dx * 0.0015; kick(); });
  const up = () => { dragging = false; kick(); };
  host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
  host.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { rot -= 0.15; kick(); } if (e.key === 'ArrowRight') { rot += 0.15; kick(); } });
  new IntersectionObserver((ents) => { visible = ents[0].isIntersecting; if (visible) kick(); }).observe(host);
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; if (visible) kick(); });
  new ResizeObserver(() => { dirty = true; kick(); }).observe(host);
  canvas.addEventListener('webglcontextlost', () => host.classList.add('no-gl'));
  canvas.addEventListener('webglcontextrestored', () => { host.classList.remove('no-gl'); kick(); });
  return {
    set: (rc, p) => { const id = set(rc, p); kick(); return id; },
    toggle: () => { playing = !playing; kick(); return playing; },
    dispose: () => { cancelAnimationFrame(raf); r.dispose(); },
  };
  void dirty;
}
