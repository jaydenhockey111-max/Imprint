// Imprint private beta. One page, one medium (Flow), one path: bring something → watch it become art → make it yours → keep it.
// Everything reuses the existing engine: the universal input adapters (analyzeInput), the Flow renderer and the
// streaming PNG exporter run in Web Workers on this device. Nothing is uploaded, stored or sent anywhere.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { artworkId } from '../engine/config.ts';
import { PALETTES, getPalette } from '../engine/palettes.ts';
import { FORMATS, fitFormat, getFormat, type FormatId } from '../engine/studio/formats.ts';
import { projectFor } from '../engine/inputs/mix.ts';
import type { Signal } from '../engine/inputs/mapping.ts';
import type { Mode } from '../engine/inputs/detect.ts';
import { NO_INSCRIPTION, provenanceLabel, toConfig, type Project } from '../engine/studio/project.ts';
import { Latest, StudioWorker } from '../studio/worker-client.ts';
import { drawOverlay, exportOverlays, fontsReady } from '../studio/plate.ts';
import { createSequence } from '../beta/transform.ts';

type Source = { kind: 'image'; url: string } | { kind: 'text'; text: string } | null;
type Fixed = { id: string; label: string; note: string };

const EXAMPLES: Fixed[] = [
  { id: 'text0', label: 'A poem', note: '“Last ferry”, a short poem written for Imprint' },
  { id: 'image0', label: 'A photograph', note: 'Earth from space, by the Apollo 17 crew (NASA, public domain)' },
  { id: 'audio0', label: 'A piece of music', note: 'A short piano sketch synthesized by Imprint' },
  { id: 'data3', label: 'Some numbers', note: 'Two tides as a table of numbers' },
];
const KIND_WORD: Record<string, string> = { text: 'writing', data: 'numbers', image: 'photo', audio: 'sound', file: 'file' };
const PROCESS: Record<string, string[]> = {
  text: ['Listening to the rhythm of your sentences', 'Noticing what repeats and what is rare', 'Turning pauses into space'],
  data: ['Tracing how the numbers rise and fall', 'Finding the moments that stand out', 'Turning the shape of the series into a gesture'],
  image: ['Finding the colours that carry the picture', 'Following where light and edges gather', 'Turning that balance into a gesture'],
  audio: ['Following loudness through time', 'Marking the moments that stand out', 'Turning the shape of the sound into a gesture'],
  file: ['Measuring the bytes of the file', 'Looking for runs, repeats and surprises', 'Drawing a pattern from them. Nothing inside is read or understood'],
};
const SEEDS = ['', '212', '819', '3256', '6042', '9120'];
const EXAMPLE_SEEDS_NOTE = 'Arrangements keep your input’s shape and move the strands.';

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = () => typeof matchMedia === 'function' && matchMedia('(min-width: 900px)').matches;

/** Pasted text that is mostly numbers is a data series; anything else is writing. */
function looksNumeric(s: string) {
  const tokens = s.split(/[\s,;\t]+/).filter(Boolean);
  if (tokens.length < 8) return false;
  const nums = tokens.filter((t) => /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)).length;
  return nums / tokens.length > 0.7;
}

export default function Beta() {
  const [phase, setPhase] = useState<'idle' | 'working'>('idle');
  const [revealed, setRevealed] = useState(false);
  const [text, setText] = useState('');
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState('');
  const [prog, setProg] = useState(0);
  const [sig, setSig] = useState<Signal | null>(null);
  const [source, setSource] = useState<Source>(null);
  const [kind, setKind] = useState('');
  const [p, setP] = useState<Project | null>(null);
  const [paletteChoice, setPaletteChoice] = useState('suggested');
  const [artReady, setArtReady] = useState(false);
  const [settled, setSettled] = useState(false);
  const base = useRef<Project | null>(null);
  const ctl = useRef<AbortController | null>(null);
  const urls = useRef<string[]>([]);

  const stageRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const artRef = useRef<HTMLCanvasElement>(null);
  const overRef = useRef<HTMLCanvasElement>(null);
  const seqRef = useRef<ReturnType<typeof createSequence> | null>(null);
  const previewW = useRef<StudioWorker | null>(null);
  const thumbW = useRef<StudioWorker | null>(null);
  const exportW = useRef<StudioWorker | null>(null);
  const lane = useRef(new Latest<any>());
  const ver = useRef(0);
  const thumbRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [box, setBox] = useState({ w: 600, h: 600 });

  const dpr = typeof devicePixelRatio === 'number' ? Math.min(2, devicePixelRatio) : 1;
  const fmt = getFormat(p?.format ?? 'phone');
  const css = fitFormat(fmt, box.w, box.h);
  const scale = Math.min(dpr, 1800 / Math.max(css.W, css.H));
  const px = { W: Math.round(css.W * scale), H: Math.round(css.H * scale) };
  const cfg = useMemo(() => (p ? toConfig(p) : null), [p]);
  const id = useMemo(() => (cfg ? artworkId(cfg) : ''), [cfg]);
  const pal = p ? getPalette(p.palette, p.inputs?.inks) : getPalette('nocturne');
  const label = p ? provenanceLabel(p) : '';

  // ---------- housekeeping ----------
  const forget = useCallback(() => { for (const u of urls.current) URL.revokeObjectURL(u); urls.current = []; }, []);
  useEffect(() => () => {
    ctl.current?.abort(); forget();
    seqRef.current?.stop();
    previewW.current?.terminate(); thumbW.current?.terminate(); exportW.current?.terminate();
  }, [forget]);
  useEffect(() => {
    const el = stageRef.current; if (!el) return;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); setBox({ w: Math.max(120, r.width), h: Math.max(120, r.height) }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);

  // ---------- the transformation sequence ----------
  useEffect(() => {
    if (phase !== 'working' || !fxRef.current || reduceMotion()) return;
    const s = createSequence(fxRef.current);
    seqRef.current = s;
    return () => { s.stop(); seqRef.current = null; };
  }, [phase]);
  useEffect(() => {
    if (!sig || !p) return;
    if (reduceMotion() || !seqRef.current) { setSettled(true); return; }
    const a = getPalette(p.palette, p.inputs?.inks);
    seqRef.current.play({
      envelope: sig.drive.envelope, accents: sig.drive.onsets, inks: a.inks, accent: a.accent, dark: a.dark,
      bend: p.bend, movement: p.movement,
    }, () => setSettled(true));
    // the sequence belongs to this signal only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  useEffect(() => { if (phase === 'working' && settled && artReady && !revealed) setRevealed(true); }, [phase, settled, artReady, revealed]);

  // ---------- begin ----------
  const begin = useCallback(async (mode: Mode, value: string | Blob, preview: Source = null, known = '') => {
    ctl.current?.abort();
    const c = new AbortController(); ctl.current = c;
    forget();
    if (preview?.kind === 'image') urls.current.push(preview.url);
    setError(''); setPhase('working'); setProg(0); setRevealed(false); setSettled(false); setArtReady(false);
    setSig(null); setP(null); setSource(preview); setKind(known); setPaletteChoice('suggested');
    try {
      const { analyzeInput } = await import('../studio/universal.ts');
      const signal = await analyzeInput(mode, value, c.signal, (q) => setProg(q));
      if (c.signal.aborted) return;
      const first: Project = { ...projectFor([signal]), format: wide() ? 'desktop' : 'phone', branding: false, words: { ...NO_INSCRIPTION } };
      base.current = first;
      setKind(signal.kind);
      setSig(signal); setP(first);
    } catch (e) {
      if (c.signal.aborted) return;
      forget();
      setPhase('idle'); setSource(null);
      setError(e instanceof Error && e.message ? e.message : 'Imprint could not read that. Try a smaller or different input.');
    }
  }, [forget]);

  const fromFile = (f?: File | null) => {
    if (!f) return;
    const isImage = /^image\/(png|jpeg|gif|webp)$/.test(f.type);
    begin('auto', f, isImage ? { kind: 'image', url: URL.createObjectURL(f) } : null, isImage ? 'image' : '');
  };
  const fromText = () => {
    const t = text.trim(); if (!t) return;
    begin(looksNumeric(t) ? 'data' : 'text', t, looksNumeric(t) ? null : { kind: 'text', text: t.slice(0, 220) }, looksNumeric(t) ? 'data' : 'text');
  };
  const fromExample = async (ex: Fixed) => {
    ctl.current?.abort();
    setError('');
    try {
      const { corpus, fixture } = await import('../data/universal-corpus.ts');
      const sample = corpus.find((x) => x.id === ex.id)!;
      const value = await fixture(sample);
      const preview: Source = typeof value === 'string' ? { kind: 'text', text: value.slice(0, 220) } : sample.kind === 'image' ? { kind: 'image', url: URL.createObjectURL(value) } : null;
      begin(sample.kind as Mode, value, sample.kind === 'data' ? null : preview, sample.kind);
    } catch { setError('That example could not be loaded. Try another.'); }
  };
  const cancel = () => { ctl.current?.abort(); forget(); setPhase('idle'); setSource(null); setSig(null); setP(null); };
  const startOver = () => { cancel(); setText(''); setError(''); window.scrollTo({ top: 0 }); };

  // ---------- drawing the piece ----------
  if (!previewW.current && typeof window !== 'undefined') { previewW.current = new StudioWorker(); thumbW.current = new StudioWorker(); }
  const paint = (m: { px: Uint8ClampedArray; W: number; H: number }) => {
    const c = artRef.current; if (!c) return;
    if (c.width !== px.W || c.height !== px.H) { c.width = px.W; c.height = px.H; }
    const img = new ImageData(new Uint8ClampedArray(m.px.buffer as ArrayBuffer, m.px.byteOffset, m.W * m.H * 4), m.W, m.H);
    const g = c.getContext('2d')!;
    if (m.W === px.W && m.H === px.H) g.putImageData(img, 0, 0);
    else createImageBitmap(img).then((b) => { g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, px.W, px.H); b.close(); });
  };
  const shown = useRef({ v: 0, full: false });
  useEffect(() => {
    if (!cfg || phase !== 'working') return;
    const v = ++ver.current;
    const job = (W: number, H: number, budget: number, full: boolean) =>
      lane.current.request(async () => ({ m: await previewW.current!.run({ type: 'render', cfg, W, H, budget }), full })).then((r) => {
        if (!r) return;
        if (v < shown.current.v || (v === shown.current.v && shown.current.full)) return;
        shown.current = { v, full: r.full };
        paint({ px: new Uint8ClampedArray(r.m.px.buffer), W: r.m.W, H: r.m.H });
        if (r.full) setArtReady(true);
      }).catch((e: Error) => { if (v === ver.current) { setError('The artwork could not be drawn here. ' + e.message); setPhase('idle'); } });
    if (revealed) job(Math.max(16, Math.round(px.W / 2)), Math.max(16, Math.round(px.H / 2)), 0.45, false);
    const t = setTimeout(() => job(px.W, px.H, 1, true), revealed ? 220 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg, px.W, px.H, phase]);

  // words overlay at preview size
  useEffect(() => {
    const c = overRef.current; if (!c || !p) return;
    c.width = px.W; c.height = px.H;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, px.W, px.H);
    if (p.words?.show) fontsReady().then(() => { g.clearRect(0, 0, px.W, px.H); drawOverlay(g, p, px.W, px.H, label, id); });
  }, [p, px.W, px.H, label, id]);

  // arrangements
  const thumbKey = p ? JSON.stringify({ ...p, seed: '', words: null }) : '';
  useEffect(() => {
    if (!p || !revealed) return;
    let alive = true;
    const t = setTimeout(async () => {
      const tb = fitFormat(fmt, 96, 112);
      const W = Math.round(tb.W * dpr), H = Math.round(tb.H * dpr);
      for (let i = 0; i < SEEDS.length && alive; i++) {
        try {
          const c = toConfig({ ...p, words: { ...NO_INSCRIPTION } }, SEEDS[i] || base.current!.seed);
          const m = await thumbW.current!.run({ type: 'render', cfg: c, W, H, budget: 0.5 });
          const el = thumbRefs.current[i];
          if (alive && el) { el.width = W; el.height = H; el.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(m.px.buffer), W, H), 0, 0); }
        } catch { return; }
      }
    }, 500);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thumbKey, revealed]);

  // ---------- making it yours ----------
  const set = <K extends keyof Project>(k: K, v: Project[K]) => setP((q) => (q ? { ...q, [k]: v } : q));
  const choosePalette = (choice: string) => {
    setPaletteChoice(choice);
    setP((q) => {
      if (!q || !base.current) return q;
      if (choice === 'suggested') return { ...q, palette: base.current.palette, inputs: { ...q.inputs!, inks: base.current.inputs?.inks } };
      return { ...q, palette: choice, inputs: { ...q.inputs!, inks: undefined } };
    });
  };
  const setWords = (t: string) => set('words', { show: t.trim().length > 0, text: t.slice(0, 40), kind: 'phrase', place: 'low' });
  const reset = () => { if (!base.current || !p) return; setPaletteChoice('suggested'); setP({ ...base.current, format: p.format }); };

  // ---------- keeping it ----------
  const [exp, setExp] = useState<{ p: number; msg: string; busy: boolean } | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const download = (file: File) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const save = async () => {
    if (!p || !cfg) return;
    await fontsReady();
    exportW.current?.terminate();
    const w = (exportW.current = new StudioWorker());
    setExp({ p: 0, msg: `Drawing ${fmt.W} × ${fmt.H}…`, busy: true });
    const t0 = performance.now();
    try {
      const overlays = exportOverlays(p, fmt.W, fmt.H, label, id);
      const kinds = p.inputs!.source.parts.map((x) => (x.type === 'file' ? 'digital fingerprint' : x.type)).join(' + ');
      // Metadata names only the kind of input, never its content or file name.
      const meta = { Title: 'Imprint', Description: label, Comment: `Imprint ${id} · ${cfg.algorithmVersion} · ${fmt.W} × ${fmt.H}. The same input and settings reproduce the same composition.`, Source: kinds, Software: 'Imprint (made in the browser, on this device)' };
      const r = await w.run({ type: 'export', cfg, W: fmt.W, H: fmt.H, overlays, ppi: fmt.ppi, meta }, (q) => setExp({ p: q, msg: `Drawing ${fmt.W} × ${fmt.H}… ${Math.round(q * 100)}%`, busy: true }), overlays.map((o) => o.rgba.buffer));
      const name = `imprint-${fmt.id}-${fmt.W}x${fmt.H}-${id}.png`;
      const file = new File([r.blob], name, { type: 'image/png' });
      setLastFile(file); download(file);
      setExp({ p: 1, msg: `Saved ${name} (${(r.blob.size / 1048576).toFixed(1)} MB) in ${((performance.now() - t0) / 1000).toFixed(1)} s.`, busy: false });
    } catch (e) {
      setExp({ p: 0, msg: exportW.current ? `Saving failed: ${(e as Error).message} A smaller size may work on this device.` : 'Saving cancelled.', busy: false });
    } finally { exportW.current?.terminate(); exportW.current = null; }
  };
  const cancelSave = () => { exportW.current?.terminate(); exportW.current = null; setExp({ p: 0, msg: 'Saving cancelled.', busy: false }); };
  useEffect(() => { setExp(null); setLastFile(null); }, [id]);
  const canShare = !!lastFile && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [lastFile] });

  // ---------- view ----------
  const room = phase === 'working' && sig ? { '--room': pal.ground, '--ink': pal.dark ? '#EDE6D8' : pal.inks[0], '--soft': pal.dark ? 'rgb(237 230 216 / .68)' : 'rgb(28 28 26 / .66)', '--line': pal.dark ? 'rgb(237 230 216 / .16)' : 'rgb(28 28 26 / .16)', '--accent': pal.accent, '--dark': pal.dark ? '1' : '0' } as React.CSSProperties : undefined;
  // The whole page takes the piece's colours (header included); the bands below the maker keep their own night.
  useEffect(() => {
    const root = document.documentElement;
    if (!room) return;
    for (const [k, v] of Object.entries(room)) root.style.setProperty(k, String(v));
    return () => { for (const k of Object.keys(room)) root.style.removeProperty(k); };
  }, [pal.id, pal.ground, pal.dark, p?.palette, p?.inputs?.inks, phase, !!sig]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (phase === 'working') window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' }); }, [phase, revealed]);
  const kindWord = KIND_WORD[kind] ?? 'input';
  const describe = p ? `Flow artwork made from your ${kindWord}, ${pal.name} colours, ${fmt.name.toLowerCase()} size.` : '';

  if (phase === 'idle') {
    return (
      <section className="bt-make" id="make" aria-labelledby="bt-h1"
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); fromFile(e.dataTransfer.files?.[0]); }}>
        <div className="bt-hero">
          <div className="bt-copy">
            <p className="bt-eyebrow">Private beta</p>
            <h1 id="bt-h1">Everything leaves an imprint.</h1>
            <p className="bt-lede">Give Imprint a photo, a song, a letter or a spreadsheet. It turns the shape of it into one piece of art you can keep, set as your wallpaper or print.</p>
            <ul className="bt-points">
              <li>Free to try. No account.</li>
              <li>Your file never leaves this device.</li>
              <li>The same input always makes the same piece.</li>
            </ul>
          </div>
          <div className={'bt-card' + (drag ? ' is-drag' : '')}>
            <h2 className="bt-card-h">What do you want to turn into art?</h2>
            <input ref={fileRef} type="file" className="bt-file" id="bt-file" onChange={(e) => { fromFile(e.target.files?.[0]); e.target.value = ''; }} />
            <label htmlFor="bt-file" className="bt-drop" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileRef.current?.click(); } }}>
              <span className="bt-drop-main">Choose a file</span>
              <span className="bt-drop-sub">or drop it here. A photo, a song, a voice note, a text file, a spreadsheet, or anything else.</span>
            </label>
            <div className="bt-or" aria-hidden="true"><span>or write something</span></div>
            <label className="bt-sr" htmlFor="bt-text">Write or paste something</label>
            <textarea id="bt-text" className="bt-text" rows={3} value={text} maxLength={1_000_000} placeholder="A letter, a poem, song lyrics, a list of numbers…" onChange={(e) => setText(e.target.value)} />
            <button type="button" className="bt-btn bt-primary" disabled={!text.trim()} onClick={fromText}>Make art from this</button>
            {error && <p className="bt-error" role="alert">{error}</p>}
            <div className="bt-examples">
              <p className="bt-fine">No file handy? Try one of ours:</p>
              <div className="bt-chips">
                {EXAMPLES.map((ex) => <button key={ex.id} type="button" className="bt-chip" title={ex.note} onClick={() => fromExample(ex)}>{ex.label}</button>)}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bt-make bt-live" id="make" aria-label="Your artwork" data-revealed={revealed ? 'true' : 'false'}>
      <div className="bt-work">
        <div className="bt-stage" ref={stageRef}>
          <div className="bt-sheet" style={{ width: css.W, height: css.H, background: sig ? pal.ground : '#161B21' }} data-shown={id}>
            <canvas ref={fxRef} className="bt-fx" aria-hidden="true" data-gone={revealed ? 'true' : 'false'} />
            <canvas ref={artRef} className="bt-art" role="img" aria-label={describe} width={px.W} height={px.H} data-on={revealed ? 'true' : 'false'} />
            <canvas ref={overRef} className="bt-over" aria-hidden="true" width={px.W} height={px.H} />
          </div>
        </div>

        <div className="bt-side">
          {!revealed && (
            <div className="bt-working" role="status" aria-live="polite">
              <p className="bt-eyebrow">{sig ? 'Becoming art' : 'Reading'}</p>
              <h2 className="bt-h2">{sig ? `Your ${kindWord}, line by line` : `Reading your ${kindWord}…`}</h2>
              {source?.kind === 'image' && <img className="bt-src-img" src={source.url} alt="The photo you chose, shown only on this device" />}
              {source?.kind === 'text' && <blockquote className="bt-src-text">{source.text}{source.text.length >= 220 ? '…' : ''}</blockquote>}
              <ol className="bt-steps">
                {(PROCESS[kind] ?? PROCESS.file).map((s, i) => <li key={s} style={{ ['--i' as any]: i }} data-on={sig || i === 0 ? 'true' : 'false'}>{s}</li>)}
              </ol>
              {!sig && <progress className="bt-bar" max={1} value={prog} aria-label="Reading progress" />}
              <p className="bt-fine">Everything happens on this device.</p>
              {!sig && <button type="button" className="bt-btn" onClick={cancel}>Cancel</button>}
            </div>
          )}

          {revealed && p && sig && (
            <div className="bt-controls">
              <div className="bt-head">
                <div>
                  <p className="bt-eyebrow">Your piece</p>
                  <h2 className="bt-h2">Make it yours</h2>
                </div>
                <div className="bt-head-actions">
                  <button type="button" className="bt-link" onClick={reset}>Reset</button>
                  <button type="button" className="bt-link" onClick={startOver}>Start over</button>
                </div>
              </div>

              <fieldset className="bt-sec">
                <legend>Colour</legend>
                <div className="bt-pal" role="radiogroup" aria-label="Colour">
                  {[{ id: 'suggested', name: 'From your input', c: getPalette(base.current!.palette, base.current!.inputs?.inks) }, ...PALETTES.map((x) => ({ id: x.id, name: x.name, c: x }))].map((o) => (
                    <button key={o.id} type="button" role="radio" aria-checked={paletteChoice === o.id} className="bt-sw" title={o.name} aria-label={o.name} onClick={() => choosePalette(o.id)} style={{ background: o.c.ground }}>
                      <i style={{ background: o.c.inks[0] }} /><i style={{ background: o.c.inks[1] }} /><i style={{ background: o.c.accent }} />
                    </button>
                  ))}
                </div>
                <p className="bt-fine">{paletteChoice === 'suggested' ? 'From your input' : PALETTES.find((x) => x.id === paletteChoice)?.name}</p>
              </fieldset>

              <fieldset className="bt-sec">
                <legend>Arrangement</legend>
                <div className="bt-vars" role="radiogroup" aria-label="Arrangement">
                  {SEEDS.map((s, i) => {
                    const seed = s || base.current!.seed;
                    return (
                      <button key={seed} type="button" role="radio" aria-checked={p.seed === seed} aria-label={`Arrangement ${i + 1}`} className="bt-var" onClick={() => set('seed', seed)}>
                        <canvas ref={(el) => { thumbRefs.current[i] = el; }} style={{ aspectRatio: `${fmt.W} / ${fmt.H}` }} />
                      </button>
                    );
                  })}
                </div>
                <p className="bt-fine">{EXAMPLE_SEEDS_NOTE}</p>
              </fieldset>

              <fieldset className="bt-sec">
                <legend>Feel</legend>
                <Slider label="Texture" lo="Fine" hi="Dense" value={p.texture} onChange={(v) => set('texture', v)} />
                <Slider label="Movement" lo="Still" hi="Turbulent" value={p.movement} onChange={(v) => set('movement', v)} />
                <Slider label="Curve" lo="Straight" hi="Bold" min={0.2} max={2} value={p.bend} onChange={(v) => set('bend', v)} />
                <Slider label="Space" lo="Close" hi="Open" value={p.air} onChange={(v) => set('air', v)} />
              </fieldset>

              <fieldset className="bt-sec">
                <legend>Where it lives</legend>
                <div className="bt-formats" role="radiogroup" aria-label="Size">
                  {FORMATS.map((f) => (
                    <button key={f.id} type="button" role="radio" aria-checked={p.format === f.id} className="bt-fmt" onClick={() => set('format', f.id as FormatId)}>
                      <span className="bt-fmt-shape" style={{ aspectRatio: `${f.W} / ${f.H}` }} aria-hidden="true" />
                      <span>{f.name}</span>
                    </button>
                  ))}
                </div>
                <p className="bt-fine">{fmt.note}{fmt.ppi ? ` at ${fmt.ppi} ppi` : ''}</p>
                {fmt.id !== 'poster' && (
                  <label className="bt-field"><span>A few words on it (optional)</span>
                    <input type="text" maxLength={40} value={p.words?.text ?? ''} placeholder="A name, a date, a line you love" onChange={(e) => setWords(e.target.value)} />
                  </label>
                )}
              </fieldset>

              <details className="bt-sec bt-why">
                <summary>What shaped this piece</summary>
                <ul>
                  {[...sig.warnings, ...sig.explain].map((m) => <li key={m}>{m}</li>)}
                </ul>
                <p className="bt-fine">{label}. These are measurements, not meaning. Imprint doesn’t read or understand your input, and the artwork can’t be turned back into it. It may still show patterns that are in the source.</p>
              </details>

              <div className="bt-save">
                {exp?.busy
                  ? <button type="button" className="bt-btn" onClick={cancelSave}>Cancel</button>
                  : <button type="button" className="bt-btn bt-primary" onClick={save}>Save {fmt.name.toLowerCase()} image</button>}
                {canShare && <button type="button" className="bt-btn" onClick={() => lastFile && navigator.share({ files: [lastFile], title: 'Imprint' }).catch(() => {})}>Share</button>}
              </div>
              {exp && <p className="bt-fine" role="status">{exp.msg}</p>}
              {exp?.busy && <progress className="bt-bar" max={1} value={exp.p} aria-label="Saving progress" />}
              <p className="bt-fine">Saved at {fmt.W} × {fmt.H}. The same input and settings give the same composition. Pixels can differ slightly between browsers. Piece {id}.</p>
            </div>
          )}
        </div>
      </div>
      {error && <p className="bt-error" role="alert">{error}</p>}
    </section>
  );
}

function Slider(o: { label: string; lo: string; hi: string; value: number; min?: number; max?: number; onChange: (v: number) => void }) {
  const min = o.min ?? 0, max = o.max ?? 1;
  const pct = ((o.value - min) / (max - min)) * 100;
  return (
    <label className="bt-slider">
      <span className="bt-slider-top"><span>{o.label}</span></span>
      <input type="range" min={min} max={max} step={(max - min) / 100} value={o.value} style={{ ['--v' as any]: `${pct}%` }} aria-valuetext={`${Math.round(pct)} percent, from ${o.lo.toLowerCase()} to ${o.hi.toLowerCase()}`} onChange={(e) => o.onChange(Number(e.target.value))} />
      <span className="bt-slider-ends" aria-hidden="true"><span>{o.lo}</span><span>{o.hi}</span></span>
    </label>
  );
}
