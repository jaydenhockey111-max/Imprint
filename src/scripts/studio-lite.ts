// A small, real preview studio used by the three landing prototypes.
// Everything runs in the browser from the sample recordings' feature vectors.
import { paint, type ArtSpec } from './art.ts';
import type { Family } from '../engine/config.ts';
import { RECORDINGS } from '../data/recordings.ts';

export function mountStudios(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-studio]').forEach(mount);
}

function mount(el: HTMLElement) {
  const canvas = el.querySelector<HTMLCanvasElement>('[data-studio-canvas]')!;
  const idOut = el.querySelector<HTMLElement>('[data-studio-id]');
  const descOut = el.querySelector<HTMLElement>('[data-studio-desc]');
  const status = el.querySelector<HTMLElement>('[data-studio-status]');
  const audio = el.querySelector<HTMLAudioElement>('audio[data-studio-audio]');
  const state: ArtSpec & { recording: string } = {
    family: (el.dataset.family as Family) || 'flow',
    recording: el.dataset.recording || 'piano',
    palette: el.dataset.palette || 'bone',
    seed: el.dataset.seed || '1',
    params: {},
  };
  let busy = false, queued = false;
  const sync = () => {
    el.querySelectorAll<HTMLElement>('[data-set-family]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setFamily === state.family)));
    el.querySelectorAll<HTMLElement>('[data-set-recording]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setRecording === state.recording)));
    el.querySelectorAll<HTMLElement>('[data-set-palette]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setPalette === state.palette)));
    const rec = RECORDINGS.find((r) => r.id === state.recording)!;
    if (descOut) descOut.textContent = `${rec.title}. ${rec.stands}.`;
    el.querySelectorAll<HTMLElement>('[data-studio-seed]').forEach((n) => (n.textContent = state.seed));
    if (audio && audio.dataset.src !== rec.file) { audio.dataset.src = rec.file; audio.src = rec.file; }
  };
  const render = async () => {
    if (busy) { queued = true; return; }
    busy = true;
    el.setAttribute('aria-busy', 'true');
    if (status) status.textContent = state.family === 'matter' ? 'Casting the sculpture…' : 'Drawing…';
    // Let the pressed state and status text paint before the synchronous render blocks the thread.
    await new Promise((res) => requestAnimationFrame(() => setTimeout(res, 0)));
    try {
      const r = await paint(canvas, state);
      if (idOut) idOut.textContent = r.id;
      if (status) status.textContent = `Rendered in ${Math.round(r.ms)} ms on this device.`;
      (el as any)._last = r;
    } catch (e) {
      if (status) status.textContent = 'This browser could not render the preview. ' + (e as Error).message;
    }
    el.removeAttribute('aria-busy');
    busy = false;
    if (queued) { queued = false; render(); }
  };
  el.addEventListener('click', (ev) => {
    const t = (ev.target as HTMLElement).closest<HTMLElement>('button, a');
    if (!t || !el.contains(t)) return;
    if (t.dataset.setFamily) state.family = t.dataset.setFamily as Family;
    else if (t.dataset.setRecording) state.recording = t.dataset.setRecording;
    else if (t.dataset.setPalette) state.palette = t.dataset.setPalette;
    else if (t.hasAttribute('data-shuffle')) state.seed = String(1 + Math.floor(Math.random() * 9999));
    else if (t.hasAttribute('data-play')) {
      if (!audio) return;
      if (audio.paused) { audio.play(); t.setAttribute('aria-pressed', 'true'); } else { audio.pause(); t.setAttribute('aria-pressed', 'false'); }
      audio.onended = () => t.setAttribute('aria-pressed', 'false');
      return;
    } else if (t.hasAttribute('data-download')) {
      canvas.toBlob((b) => {
        if (!b) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = `imprint-${idOut?.textContent || 'preview'}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      });
      return;
    } else return;
    sync();
    render();
  });
  // Render when first visible; re-render on resize (debounced)
  sync();
  const io = new IntersectionObserver((ents) => { if (ents.some((e) => e.isIntersecting)) { io.disconnect(); render(); } }, { rootMargin: '200px' });
  io.observe(canvas);
  let rt = 0, lastW = canvas.getBoundingClientRect().width;
  new ResizeObserver(() => {
    const w = canvas.getBoundingClientRect().width;
    if (Math.abs(w - lastW) < 8) return;
    lastW = w;
    clearTimeout(rt); rt = window.setTimeout(render, 250);
  }).observe(canvas);
}
