// Creative-lab explorer: every parameter of one engine, live, with export of the canonical config.
// React island (client:visible). Rendering happens in renderArtwork(); React only owns control state.
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import type { Family } from '../engine/config.ts';
import { PALETTES } from '../engine/palettes.ts';
import { RECORDINGS } from '../data/recordings.ts';
import { paint } from '../scripts/art.ts';
import type { AudioFeatures } from '../engine/features/analyze.ts';

type Ctl = { k: string; label: string; min?: number; max?: number; step?: number; def: number | string | boolean; options?: string[] };
const SCHEMA: Record<Family, Ctl[]> = {
  flow: [
    { k: 'style', label: 'Rendering', def: 'silk', options: ['silk', 'tress', 'vapour'] },
    { k: 'density', label: 'Strand density', min: 0.4, max: 1.8, step: 0.05, def: 1 },
    { k: 'flow', label: 'Turbulence', min: 0.2, max: 2, step: 0.05, def: 1 },
    { k: 'weight', label: 'Ink', min: 0.4, max: 2.2, step: 0.05, def: 1 },
    { k: 'length', label: 'Strand length', min: 0.3, max: 1.8, step: 0.05, def: 1 },
    { k: 'air', label: 'Negative space', min: 0, max: 1, step: 0.05, def: 0.5 },
    { k: 'sheen', label: 'Sheen', min: 0, max: 0.95, step: 0.05, def: 0.6 },
    { k: 'margin', label: 'Margin', min: 0, max: 0.15, step: 0.01, def: 0.07 },
  ],
  echo: [
    { k: 'layout', label: 'Layout', def: 'orbit', options: ['orbit', 'score'] },
    { k: 'density', label: 'Time resolution', min: 0.6, max: 1.6, step: 0.05, def: 1 },
    { k: 'echoes', label: 'Echo trails', min: 0, max: 2, step: 0.1, def: 1 },
    { k: 'dot', label: 'Dot size', min: 0.6, max: 1.8, step: 0.05, def: 1 },
    { k: 'margin', label: 'Margin', min: 0, max: 0.15, step: 0.01, def: 0.08 },
    { k: 'trace', label: 'Waveform layer', def: false },
  ],
  matter: [
    { k: 'form', label: 'Form', def: 'ribbon', options: ['ribbon', 'ring', 'stone', 'vessel'] },
    { k: 'sculpt', label: 'Sculpt depth', min: 0.4, max: 1.8, step: 0.05, def: 1 },
    { k: 'detail', label: 'Pleat detail', min: 0.5, max: 2.5, step: 0.05, def: 1 },
    { k: 'twist', label: 'Twist', min: 0, max: 2, step: 0.05, def: 1 },
  ],
};
const ASPECTS: [string, number][] = [['4:5', 0.8], ['1:1', 1], ['2:3', 2 / 3], ['3:2', 1.5], ['16:9', 16 / 9]];

export default function LabExplorer({ family, recording, palette, seed }: { family: Family; recording: string; palette: string; seed: string }) {
  const defaults = useMemo(() => Object.fromEntries(SCHEMA[family].map((c) => [c.k, c.def])), [family]);
  const [rec, setRec] = useState(recording);
  const [pal, setPal] = useState(palette);
  const [sd, setSd] = useState(seed);
  const [aspect, setAspect] = useState(0.8);
  const [params, setParams] = useState<Record<string, number | string | boolean>>(defaults);
  const [info, setInfo] = useState<{ id: string; ms: number; json: string } | null>(null);
  const [own, setOwn] = useState<AudioFeatures | null>(null);
  const [, startTransition] = useTransition();
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const onOwn = (e: Event) => setOwn((e as CustomEvent<AudioFeatures>).detail);
    window.addEventListener('imprint:own-features', onOwn);
    return () => window.removeEventListener('imprint:own-features', onOwn);
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let cancelled = false;
    let t = 0;
    const id = requestAnimationFrame(() => { t = window.setTimeout(async () => {
      const features = rec === 'own' && own ? own : undefined;
      const r = await paint(c, { family, recording: rec === 'own' ? 'voice' : rec, features, seed: sd, palette: pal, params });
      if (!cancelled) startTransition(() => setInfo({ id: r.id, ms: r.ms, json: r.json }));
    }, 0); });
    return () => { cancelled = true; cancelAnimationFrame(id); clearTimeout(t); };
  }, [family, rec, pal, sd, params, aspect, own]);

  const download = async (scale: number) => {
    const c = document.createElement('canvas');
    const w = Math.round(1200 * scale * (aspect >= 1 ? 1 : aspect)), h = Math.round(w / aspect);
    const { renderArtwork, makeConfig } = await import('../render/artwork.ts');
    const { FEATURES } = await import('../scripts/art.ts');
    const f = rec === 'own' && own ? own : FEATURES[rec === 'own' ? 'voice' : rec];
    await renderArtwork(makeConfig(family, f, sd, pal, params), c, w, h);
    c.toBlob((b) => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `imprint-${family}-${info?.id ?? 'art'}-${w}x${h}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    });
  };
  const copyConfig = () => { if (info) navigator.clipboard?.writeText(info.json); };

  return (
    <div className="lx">
      <div className="lx-stage" style={{ aspectRatio: String(aspect), width: `min(100%, calc(78vh * ${aspect}))` }}>
        <canvas ref={canvas} aria-label={`${family} artwork preview`} />
      </div>
      <div className="lx-panel">
        <label className="lx-f"><span>Recording</span>
          <select value={rec} onChange={(e) => setRec(e.target.value)}>
            {RECORDINGS.map((r) => <option key={r.id} value={r.id}>{r.title} (synthetic)</option>)}
            {own && <option value="own">Your file (local)</option>}
          </select>
        </label>
        <label className="lx-f"><span>Palette</span>
          <select value={pal} onChange={(e) => setPal(e.target.value)}>
            {PALETTES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <div className="lx-f"><span>Seed</span>
          <div className="lx-seed">
            <button type="button" onClick={() => setSd(String(Math.max(1, (parseInt(sd, 10) || 1) - 1)))} aria-label="Previous seed">−</button>
            <input value={sd} onChange={(e) => setSd(e.target.value || '1')} aria-label="Seed" />
            <button type="button" onClick={() => setSd(String((parseInt(sd, 10) || 0) + 1))} aria-label="Next seed">+</button>
          </div>
        </div>
        <label className="lx-f"><span>Aspect</span>
          <select value={aspect} onChange={(e) => setAspect(Number(e.target.value))}>
            {ASPECTS.map(([l, v]) => <option key={l} value={v}>{l}</option>)}
          </select>
        </label>
        {SCHEMA[family].map((c) => (
          <label className="lx-f" key={c.k}><span>{c.label}{typeof c.def === 'number' ? <output> {Number(params[c.k]).toFixed(2)}</output> : null}</span>
            {c.options ? (
              <select value={String(params[c.k])} onChange={(e) => setParams({ ...params, [c.k]: e.target.value })}>{c.options.map((o) => <option key={o}>{o}</option>)}</select>
            ) : typeof c.def === 'boolean' ? (
              <input type="checkbox" checked={params[c.k] === true} onChange={(e) => setParams({ ...params, [c.k]: e.target.checked })} />
            ) : (
              <input type="range" min={c.min} max={c.max} step={c.step} value={Number(params[c.k])} onChange={(e) => setParams({ ...params, [c.k]: Number(e.target.value) })} />
            )}
          </label>
        ))}
        <div className="lx-actions">
          <button type="button" onClick={() => setParams(defaults)}>Reset</button>
          <button type="button" onClick={() => download(1)}>PNG 1200 px</button>
          <button type="button" onClick={() => download(4)}>PNG 4800 px</button>
          <button type="button" onClick={copyConfig}>Copy config</button>
        </div>
        <p className="lx-meta">Artwork code <code>{info?.id ?? '…'}</code> · {info ? `${Math.round(info.ms)} ms` : 'rendering'} · config {info ? `${(info.json.length / 1024).toFixed(1)} KB` : ''}</p>
      </div>
    </div>
  );
}
