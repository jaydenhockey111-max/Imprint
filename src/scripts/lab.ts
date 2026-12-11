// /creative-lab client code: local-file analysis and the browser-versus-Node feature check.
import { analyzeSamples, AnalysisError } from '../engine/features/analyze.ts';
import type { AudioFeatures } from '../engine/features/analyze.ts';
import { decodeToMono, ANALYSIS_RATE } from './decode.ts';
import { FEATURES, paint } from './art.ts';
import { RECORDINGS } from '../data/recordings.ts';

const $ = <T extends Element>(s: string) => document.querySelector(s) as T | null;

function maxDiff(a: AudioFeatures, b: AudioFeatures) {
  let worst = 0, field = '';
  const cmp = (x: unknown, y: unknown, path: string) => {
    if (typeof x === 'number' && typeof y === 'number') { const d = Math.abs(x - y); if (d > worst) { worst = d; field = path; } }
    else if (Array.isArray(x) && Array.isArray(y)) { if (x.length !== y.length) { worst = Infinity; field = path + '.length'; return; } x.forEach((v, i) => cmp(v, y[i], path)); }
  };
  for (const k of Object.keys(a) as (keyof AudioFeatures)[]) cmp(a[k], b[k], k);
  return { worst, field };
}

export function mountOwnFile() {
  const input = $<HTMLInputElement>('#own-file');
  const status = $<HTMLElement>('#own-status');
  const out = $<HTMLElement>('#own-out');
  if (!input || !status || !out) return;
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    status.textContent = `Decoding ${file.name} on this device…`;
    out.hidden = true;
    try {
      const { samples, duration, truncated } = await decodeToMono(await file.arrayBuffer());
      status.textContent = 'Measuring…';
      const t0 = performance.now();
      const f = analyzeSamples(samples, ANALYSIS_RATE);
      const ms = performance.now() - t0;
      const s: Record<string, string> = {
        Duration: `${f.duration.toFixed(1)} s`, Loudness: f.loudness.toFixed(2), Dynamics: f.dynamics.toFixed(2),
        Brightness: f.centroid.toFixed(2), 'Noise-likeness': f.flatness.toFixed(2), Change: f.flux.toFixed(2),
        'Onsets per second': f.onsetRate.toFixed(2), Tempo: f.tempo ? `${Math.round(f.tempo)} BPM (confidence ${f.tempoConfidence.toFixed(2)})` : 'no reliable pulse',
        Silence: `${Math.round(f.silence * 100)}%`, Pitch: f.pitch ? f.pitch.toFixed(2) : 'unpitched',
      };
      status.textContent = `Analysed ${duration.toFixed(1)} s in ${Math.round(ms)} ms${truncated ? ' (first 3 minutes only)' : ''}. Nothing was uploaded.`;
      const dl = out.querySelector('dl');
      if (dl) dl.innerHTML = Object.entries(s).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
      out.hidden = false;
      const canvases = out.querySelectorAll<HTMLCanvasElement>('canvas[data-own]');
      for (const c of canvases) await paint(c, { family: c.dataset.own as 'flow' | 'echo' | 'matter', features: f, seed: '1', palette: c.dataset.palette || 'bone' });
      window.dispatchEvent(new CustomEvent('imprint:own-features', { detail: f }));
    } catch (e) {
      const msg = e instanceof AnalysisError ? e.message : 'This file could not be decoded in this browser. Try a WAV, MP3, M4A or OGG file.';
      status.textContent = msg;
    } finally { input.value = ''; }
  });
}

export function mountParity() {
  const btn = $<HTMLButtonElement>('#parity-run');
  const out = $<HTMLElement>('#parity-out');
  if (!btn || !out) return;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    out.innerHTML = '';
    for (const r of RECORDINGS) {
      const row = document.createElement('tr');
      try {
        const buf = await (await fetch(`/audio/${r.id}.wav`)).arrayBuffer();
        const { samples } = await decodeToMono(buf);
        const t0 = performance.now();
        const f = analyzeSamples(samples, ANALYSIS_RATE);
        const ms = performance.now() - t0;
        const { worst, field } = maxDiff(f, FEATURES[r.id]);
        row.innerHTML = `<td>${r.title}</td><td>${Math.round(ms)} ms</td><td>${worst === 0 ? 'identical' : worst.toFixed(3)}</td><td>${worst === 0 ? '' : field}</td>`;
      } catch (e) { row.innerHTML = `<td>${r.title}</td><td colspan="3">failed: ${(e as Error).message}</td>`; }
      out.append(row);
    }
    btn.disabled = false;
  });
}
