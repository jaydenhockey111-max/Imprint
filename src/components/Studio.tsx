// Imprint Studio: one canvas-first instrument. The artwork is the interface; controls stay quiet beside it.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { artworkId } from '../engine/config.ts';
import { PALETTES, getPalette } from '../engine/palettes.ts';
import { FORMATS, fitFormat, getFormat } from '../engine/studio/formats.ts';
import { MOODS, getMood } from '../engine/studio/moods.ts';
import {
  decodeRecipe, encodeRecipe, moodDefaults, newProject, provenanceLabel, quantizeFeatures, sanitizeProject, toConfig, type Project,
} from '../engine/studio/project.ts';
import type { AudioFeatures } from '../engine/features/analyze.ts';
import { Latest, StudioWorker } from '../studio/worker-client.ts';
import { AudioInputError, bestWindow, decodeFile, decodeUrl, listen, MIC_SECONDS, peaksOf, playSection, sliceSeconds, ANALYSIS_RATE, type DecodedAudio, type Listening } from '../studio/audio.ts';
import { drawMark, drawPlate, exportOverlays, fontsReady } from '../studio/plate.ts';

const STORE = 'imprint.studio.project.v1';
const DEMOS = [
  { id: 'piano', title: 'Piano sketch', file: '/audio/piano.wav' },
  { id: 'groove', title: 'Drum groove', file: '/audio/groove.wav' },
  { id: 'lullaby', title: 'Hummed melody', file: '/audio/lullaby.wav' },
  { id: 'rain', title: 'Rain texture', file: '/audio/rain.wav' },
];
const GESTURES = [['sweep', 'Sweep'], ['wave', 'Wave'], ['arc', 'Arc'], ['auto', 'Free']] as const;

type Hist = { past: Project[]; now: Project; future: Project[] };
type Ext = Project & { varBase?: string };

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const newBase = () => String(1000 + Math.floor(Math.random() * 9000));

function loadInitial(): Ext {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) { const j = JSON.parse(raw); return { ...sanitizeProject(j), varBase: typeof j.varBase === 'string' ? j.varBase : '1407' }; }
  } catch { /* storage blocked or corrupt: start fresh */ }
  return { ...newProject('1407-1', 'serene'), varBase: '1407' };
}

export default function Studio() {
  const [hist, setHist] = useState<Hist>(() => { const now = loadInitial(); return { past: [], now, future: [] }; });
  const p = hist.now as Ext;
  const last = useRef({ key: '', t: 0 });

  const commit = useCallback((fn: (p: Ext) => Ext, key = '') => {
    setHist((h) => {
      const next = fn(h.now as Ext);
      if (JSON.stringify(next) === JSON.stringify(h.now)) return h;
      const now = Date.now();
      const coalesce = key !== '' && key === last.current.key && now - last.current.t < 700;
      last.current = { key, t: now };
      return { past: coalesce ? h.past : [...h.past.slice(-80), h.now], now: next, future: [] };
    });
  }, []);
  const undo = useCallback(() => setHist((h) => (h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future] } : h)), []);
  const redo = useCallback(() => setHist((h) => (h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1) } : h)), []);
  const set = <K extends keyof Ext>(k: K, v: Ext[K], key = String(k)) => commit((q) => ({ ...q, [k]: v }), key);

  // ---------- recipe link on load ----------
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const m = location.hash.match(/r=([\w.\-]+)/);
    if (!m) return;
    decodeRecipe(m[1]).then((r) => {
      commit(() => ({ ...r, varBase: r.seed.split('-')[0] || '1407' }));
      setNotice('Opened from a shared link. Links carry settings and derived shape only, never audio.');
      history.replaceState(null, '', location.pathname);
    }).catch(() => setNotice('That link could not be read. It may be incomplete.'));
  }, [commit]);

  // ---------- persistence (this device only) ----------
  useEffect(() => {
    const t = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* quota or private mode */ } }, 400);
    return () => clearTimeout(t);
  }, [p]);

  // ---------- keyboard ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input[type=text], input[type=date], textarea')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [undo, redo]);

  // ---------- config and rendering ----------
  const cfg = useMemo(() => toConfig(p), [p]);
  const id = useMemo(() => artworkId(cfg), [cfg]);
  const fmt = getFormat(p.format);
  const pal = getPalette(p.palette);
  const label = provenanceLabel(p, DEMOS.find((d) => d.id === p.audio?.demo)?.title);

  const stageRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLCanvasElement>(null);
  const overRef = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 600, h: 600 });
  useEffect(() => {
    const el = stageRef.current!;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); setBox({ w: Math.max(120, r.width), h: Math.max(120, r.height) }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const css = fitFormat(fmt, box.w, box.h);
  const dpr = Math.min(2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
  const scale = Math.min(dpr, 1800 / Math.max(css.W, css.H));
  const px = { W: Math.round(css.W * scale), H: Math.round(css.H * scale) };

  const preview = useRef<StudioWorker | null>(null);
  const thumbsW = useRef<StudioWorker | null>(null);
  const lane = useRef(new Latest<any>());
  const shown = useRef({ v: 0, full: false });
  const ver = useRef(0);
  const [busy, setBusy] = useState(true);
  const [ms, setMs] = useState(0);
  const [error, setError] = useState('');
  const [shownId, setShownId] = useState('');
  if (!preview.current && typeof window !== 'undefined') { preview.current = new StudioWorker(); thumbsW.current = new StudioWorker(); }
  useEffect(() => () => { preview.current?.terminate(); thumbsW.current?.terminate(); }, []);

  const paint = (m: any) => {
    const c = artRef.current; if (!c) return;
    if (c.width !== px.W || c.height !== px.H) { c.width = px.W; c.height = px.H; }
    const img = new ImageData(new Uint8ClampedArray(m.px.buffer), m.W, m.H);
    const ctx = c.getContext('2d')!;
    if (m.W === px.W && m.H === px.H) ctx.putImageData(img, 0, 0);
    else { createImageBitmap(img).then((b) => { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(b, 0, 0, px.W, px.H); b.close(); }); }
  };

  useEffect(() => {
    const v = ++ver.current;
    setBusy(true);
    const job = (W: number, H: number, budget: number, full: boolean) => lane.current.request(async () => {
      const m = await preview.current!.run({ type: 'render', cfg, W, H, budget });
      return { m, full };
    }).then((r) => {
      if (!r) return;
      if (v < shown.current.v || (v === shown.current.v && shown.current.full)) return;
      shown.current = { v, full: r.full };
      paint(r.m);
      if (r.full) { setBusy(false); setMs(r.m.ms); setError(''); setShownId(artworkId(cfg)); }
    }).catch((e) => { setError((e as Error).message); setBusy(false); });
    job(Math.max(16, Math.round(px.W / 2)), Math.max(16, Math.round(px.H / 2)), 0.45, false);
    const t = setTimeout(() => job(px.W, px.H, 1, true), 240);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg, px.W, px.H]);

  // overlay: plate, mark and safe areas, at the preview's pixel size
  const [safe, setSafe] = useState(false);
  const [fontsOk, setFontsOk] = useState(false);
  useEffect(() => { fontsReady().then(() => setFontsOk(true)); }, []);
  useEffect(() => {
    const c = overRef.current; if (!c) return;
    c.width = px.W; c.height = px.H;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, px.W, px.H);
    drawPlate(ctx, p, px.W, px.H, label, id);
    drawMark(ctx, p, px.W, px.H);
    if (safe) drawSafe(ctx, fmt.safe, px.W, px.H, pal.dark);
  }, [p, px.W, px.H, label, id, safe, fontsOk, fmt, pal.dark]);

  // ---------- variations ----------
  const base = p.varBase || '1407';
  const seeds = useMemo(() => Array.from({ length: 6 }, (_, i) => `${base}-${i + 1}`), [base]);
  const thumbRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const thumbKey = JSON.stringify({ ...p, seed: '', plate: null, branding: null, varBase: base });
  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      const tb = fitFormat(fmt, 132, 132);
      const W = Math.round(tb.W * dpr), H = Math.round(tb.H * dpr);
      for (let i = 0; i < 6 && alive; i++) {
        try {
          const m = await thumbsW.current!.run({ type: 'render', cfg: toConfig(p, seeds[i]), W, H, budget: 0.5 });
          const c = thumbRefs.current[i];
          if (!alive || !c) return;
          c.width = W; c.height = H;
          c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(m.px.buffer), W, H), 0, 0);
        } catch { return; }
      }
    }, 500);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thumbKey]);

  const surprise = () => commit((q) => {
    const mood = MOODS[Math.floor(Math.random() * MOODS.length)].id;
    const b = newBase();
    const d = moodDefaults(mood);
    return { ...q, ...(q.mode === 'compose' ? { mood, ...d } : {}), palette: PALETTES[Math.floor(Math.random() * PALETTES.length)].id, varBase: b, seed: `${b}-1` };
  });

  // ---------- sound ----------
  const [view, setView] = useState<'mood' | 'sound'>(() => (p.mode === 'audio' ? 'sound' : 'mood'));
  const [decoded, setDecoded] = useState<DecodedAudio | null>(null);
  const [srcInfo, setSrcInfo] = useState<{ kind: 'file' | 'mic' | 'demo'; demo?: string } | null>(null);
  const [seg, setSeg] = useState<[number, number]>([0, 0]);
  const [soundMsg, setSoundMsg] = useState('');
  const [soundErr, setSoundErr] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const stopPlay = useRef<(() => void) | null>(null);
  const [mic, setMic] = useState<{ level: number; sec: number } | null>(null);
  const micRef = useRef<Listening | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const analyze = async (d: DecodedAudio, s: [number, number], info: { kind: 'file' | 'mic' | 'demo'; demo?: string }) => {
    setAnalyzing(true); setSoundErr('');
    const whole = s[0] <= 0.05 && s[1] >= d.duration - 0.05;
    try {
      const samples = sliceSeconds(d.mono, s[0], s[1]);
      const m = await preview.current!.run({ type: 'analyze', samples, rate: ANALYSIS_RATE }, undefined, [samples.buffer]);
      const f = quantizeFeatures(m.features as AudioFeatures);
      if (f.silence > 0.92 || f.loudness < 0.04) { setSoundErr('This part is almost silent, so there is nothing to draw. Choose a louder part or another recording.'); return; }
      commit((q) => ({ ...q, mode: 'audio', audio: { kind: info.kind, features: f, durationSec: d.fullDuration, segment: whole ? undefined : s, demo: info.demo } }), 'audio');
      setSoundMsg(`Analysed ${mmss(s[1] - s[0])} on this device in ${Math.round(m.ms)} ms.`);
    } catch (e) {
      const code = (e as any).code;
      setSoundErr(code === 'too-short' ? 'That section is too short. Choose at least a second of sound.' : code === 'worker' ? (e as Error).message : 'The sound could not be analysed. ' + (e as Error).message);
    } finally { setAnalyzing(false); }
  };
  const loadDecoded = (d: DecodedAudio, info: { kind: 'file' | 'mic' | 'demo'; demo?: string }) => {
    stopPlay.current?.(); setPlaying(false);
    if (decoded?.playUrl?.startsWith('blob:')) URL.revokeObjectURL(decoded.playUrl);
    const s = bestWindow(d.mono, 30);
    setDecoded(d); setSrcInfo(info); setSeg(s);
    if (d.fullDuration > d.duration + 0.5) setSoundMsg(`Long recording: the first ${mmss(d.duration)} can be used.`);
    analyze(d, s, info);
  };
  const onFile = async (file?: File | null) => {
    if (!file) return;
    setSoundErr(''); setSoundMsg('Reading the file on this device…'); setAnalyzing(true);
    try { loadDecoded(await decodeFile(file), { kind: 'file' }); }
    catch (e) { setAnalyzing(false); setSoundMsg(''); setSoundErr(e instanceof AudioInputError ? e.message : 'This file could not be read. ' + (e as Error).message); }
  };
  const onDemo = async (d: typeof DEMOS[number]) => {
    setSoundErr(''); setSoundMsg('Loading the demonstration…'); setAnalyzing(true);
    try { loadDecoded(await decodeUrl(d.file), { kind: 'demo', demo: d.id }); }
    catch (e) { setAnalyzing(false); setSoundErr((e as Error).message); }
  };
  const startMic = async () => {
    setSoundErr(''); setSoundMsg('');
    try {
      micRef.current = await listen((level, sec) => setMic((m) => ({ level: Math.max(level, (m?.level ?? 0) * 0.985), sec })), () => stopMic());
      setMic({ level: 0, sec: 0 });
    } catch (e) { setSoundErr((e as Error).message); }
  };
  const stopMic = async () => {
    const l = micRef.current; micRef.current = null;
    if (!l) return;
    setMic(null);
    try {
      const r = await l.stop();
      loadDecoded({ mono: r.mono, duration: r.mono.length / ANALYSIS_RATE, fullDuration: r.mono.length / ANALYSIS_RATE, peaks: peaksOf(r.mono, 480) }, { kind: 'mic' });
    } catch (e) { setSoundErr((e as Error).message); }
  };
  const cancelMic = () => { micRef.current?.cancel(); micRef.current = null; setMic(null); };
  const togglePlay = () => {
    if (playing) { stopPlay.current?.(); stopPlay.current = null; setPlaying(false); return; }
    if (!decoded) return;
    stopPlay.current = playSection(decoded, seg[0], seg[1], () => setPlaying(false));
    setPlaying(true);
  };
  useEffect(() => () => { stopPlay.current?.(); micRef.current?.cancel(); }, []);

  // ---------- export and share ----------
  const exportW = useRef<StudioWorker | null>(null);
  const [exp, setExp] = useState<{ p: number; msg: string } | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const doExport = async () => {
    await fontsReady();
    exportW.current?.terminate();
    exportW.current = new StudioWorker();
    setExp({ p: 0, msg: `Rendering ${fmt.W} × ${fmt.H}…` });
    const t0 = performance.now();
    try {
      const overlays = exportOverlays(p, fmt.W, fmt.H, label, id);
      const m = await exportW.current.run({ type: 'export', cfg: toConfig(p), W: fmt.W, H: fmt.H, overlays, ppi: fmt.ppi }, (q) => setExp({ p: q, msg: `Rendering ${fmt.W} × ${fmt.H}… ${Math.round(q * 100)}%` }), overlays.map((o) => o.rgba.buffer));
      const name = `imprint-${id}-${fmt.id}-${fmt.W}x${fmt.H}.png`;
      const file = new File([m.blob], name, { type: 'image/png' });
      setLastFile(file);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      setExp({ p: 1, msg: `Saved ${name} (${(m.blob.size / 1048576).toFixed(1)} MB) in ${((performance.now() - t0) / 1000).toFixed(1)} s.` });
    } catch (e) {
      setExp({ p: 0, msg: (e as Error).message.includes('cancel') ? 'Export cancelled.' : 'Export failed: ' + (e as Error).message + ' A smaller format may work on this device.' });
    } finally { exportW.current?.terminate(); exportW.current = null; }
  };
  const cancelExport = () => { exportW.current?.terminate(); exportW.current = null; setExp({ p: 0, msg: 'Export cancelled.' }); };
  const canShareFile = !!lastFile && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [lastFile] });
  const shareFile = () => lastFile && navigator.share({ files: [lastFile], title: 'Imprint' }).catch(() => {});
  const [link, setLink] = useState('');
  const copyLink = async () => {
    const url = `${location.origin}/studio/#r=${await encodeRecipe(p)}`;
    setLink(url);
    try { await navigator.clipboard.writeText(url); setNotice('Link copied. It carries your settings and derived shape: no audio, title, date or inscription.'); }
    catch { setNotice('Copy the link below. It carries your settings and derived shape: no audio, title, date or inscription.'); }
  };

  const reset = () => commit((q) => ({ ...q, ...moodDefaults(q.mood), style: 'silk' }));
  const startOver = () => {
    if (!confirm('Start a new piece? Your current piece will be cleared from this device. Undo can still bring it back while this page is open.')) return;
    commit((q) => ({ ...newProject(`${q.varBase}-1`, q.mood), varBase: q.varBase }));
    setDecoded(null); setSrcInfo(null); setSoundMsg('');
  };

  const describe = `${p.mode === 'audio' ? 'Artwork shaped by sound' : `${getMood(p.mood).name} artwork, composed without audio`}, ${pal.name} palette, ${fmt.name.toLowerCase()} format. Fine translucent strands follow a ${p.gesture === 'auto' ? 'free' : p.gesture} gesture${p.movement > 0.6 ? ', broken by turbulent eddies' : p.movement < 0.25 ? ', combed smooth' : ''}.`;

  return (
    <div className="studio" data-dark={pal.dark ? 'true' : 'false'} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) { setView('sound'); onFile(f); } }}>
      <header className="st-head">
        <a className="st-mark" href="/">Imprint</a>
        <div className="st-tools" role="toolbar" aria-label="History">
          <button type="button" onClick={undo} disabled={!hist.past.length} aria-keyshortcuts="Control+Z Meta+Z">Undo</button>
          <button type="button" onClick={redo} disabled={!hist.future.length} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z">Redo</button>
          <button type="button" onClick={reset}>Reset</button>
          <button type="button" onClick={startOver} className="st-quiet">New</button>
        </div>
      </header>

      <main className="st-stage-wrap" id="main">
        <div className="st-stage" ref={stageRef}>
          <div className="st-sheet" style={{ width: css.W, height: css.H }} data-busy={busy ? 'true' : 'false'} data-want={id} data-shown={shownId}>
            <canvas ref={artRef} className="st-art" role="img" aria-label={describe} width={px.W} height={px.H} />
            <canvas ref={overRef} className="st-over" aria-hidden="true" width={px.W} height={px.H} />
            <span className="st-progress" aria-hidden="true" />
          </div>
        </div>
        <div className="st-under">
          <p className="st-prov"><span>{label}</span> <span className="st-dim">· {fmt.note}</span></p>
          <fieldset className="st-formats">
            <legend className="sr-only">Format</legend>
            {FORMATS.map((f) => (
              <label key={f.id} className="st-fmt">
                <input type="radio" name="format" value={f.id} checked={p.format === f.id} onChange={() => { set('format', f.id); setExp(null); }} />
                <span className="st-fmt-shape" style={{ aspectRatio: `${f.W} / ${f.H}` }} aria-hidden="true" />
                <span>{f.name}</span>
              </label>
            ))}
          </fieldset>
          {fmt.safe.length > 0 && (
            <label className="st-check st-safe"><input type="checkbox" checked={safe} onChange={(e) => setSafe(e.target.checked)} /> {fmt.id === 'desktop' ? 'Show the menu bar and dock' : fmt.id === 'story' ? 'Show where app controls sit' : 'Show the clock and home bar'}</label>
          )}
        </div>
        <p className="sr-only" role="status" aria-live="polite">{busy ? 'Drawing…' : `Artwork ${id} drawn in ${Math.round(ms)} milliseconds.`}</p>
        {error && <p className="st-error" role="alert">{error}</p>}
      </main>

      <aside className="st-panel" aria-label="Controls">
        {notice && <p className="st-notice" role="status">{notice}</p>}

        <div className="st-switch" role="tablist" aria-label="Start from">
          <button role="tab" type="button" id="tab-mood" aria-controls="pane-start" aria-selected={view === 'mood'} onClick={() => { setView('mood'); if (p.mode === 'audio') set('mode', 'compose'); }}>Mood</button>
          <button role="tab" type="button" id="tab-sound" aria-controls="pane-start" aria-selected={view === 'sound'} onClick={() => { setView('sound'); if (p.audio && p.mode !== 'audio') set('mode', 'audio'); }}>Sound</button>
        </div>
        <div id="pane-start" role="tabpanel" aria-labelledby={view === 'mood' ? 'tab-mood' : 'tab-sound'}>
          {view === 'sound' ? soundPanel() : moodPanel(false)}
        </div>

        <section className="st-sec" aria-labelledby="h-var">
          <div className="st-row"><h2 id="h-var">Variations</h2><button type="button" className="st-link" onClick={surprise}>Surprise me</button><button type="button" className="st-link" onClick={() => commit((q) => { const b = newBase(); return { ...q, varBase: b, seed: `${b}-1` }; })}>Six more</button></div>
          <div className="st-vars" role="radiogroup" aria-label="Variations">
            {seeds.map((s, i) => (
              <button key={s} type="button" role="radio" aria-checked={p.seed === s} aria-label={`Variation ${i + 1}`} className="st-var" onClick={() => set('seed', s)}>
                <canvas ref={(el) => { thumbRefs.current[i] = el; }} style={{ aspectRatio: `${fmt.W} / ${fmt.H}` }} />
              </button>
            ))}
          </div>
        </section>

        <section className="st-sec" aria-labelledby="h-col">
          <div className="st-row"><h2 id="h-col">Colour</h2><span className="st-dim">{pal.name}</span></div>
          <fieldset className="st-pals">
            <legend className="sr-only">Palette</legend>
            {PALETTES.map((q) => (
              <label key={q.id} className="st-pal" title={q.name}>
                <input type="radio" name="palette" value={q.id} checked={p.palette === q.id} onChange={() => set('palette', q.id)} aria-label={q.name} />
                <span style={{ background: `linear-gradient(135deg, ${q.ground} 0 48%, ${q.inks[0]} 48% 64%, ${q.inks[1]} 64% 80%, ${q.accent} 80%)` }} aria-hidden="true" />
              </label>
            ))}
          </fieldset>
        </section>

        <section className="st-sec" aria-labelledby="h-shape">
          <h2 id="h-shape">Shape</h2>
          <Slider label="Texture" lo="Fine" hi="Dense" value={p.texture} onChange={(v) => set('texture', v)} />
          <Slider label="Movement" lo="Still" hi="Turbulent" value={p.movement} onChange={(v) => set('movement', v)} />
          <fieldset className="st-seg">
            <legend>Gesture</legend>
            {GESTURES.map(([v, n]) => (
              <label key={v}><input type="radio" name="gesture" value={v} checked={p.gesture === v} onChange={() => set('gesture', v)} /><span>{n}</span></label>
            ))}
          </fieldset>
          <details className="st-more">
            <summary>Finer controls</summary>
            <Slider label="Curvature" lo="Straight" hi="Bold" min={0.2} max={2} value={p.bend} onChange={(v) => set('bend', v)} />
            <Slider label="Space" lo="Close" hi="Open" value={p.air} onChange={(v) => set('air', v)} />
            <Slider label="Sheen" lo="Matte" hi="Lustrous" value={p.sheen} onChange={(v) => set('sheen', v)} />
            <Slider label="Ink" lo="Light" hi="Deep" min={0.5} max={1.6} value={p.weight} onChange={(v) => set('weight', v)} />
            <label className="st-field"><span>Seed</span><input type="text" inputMode="text" maxLength={24} value={p.seed} onChange={(e) => set('seed', e.target.value.replace(/[^\w\-]/g, '').slice(0, 24) || '1')} /></label>
          </details>
        </section>

        <section className="st-sec" aria-labelledby="h-plate">
          <details className="st-more" open={p.plate.show}>
            <summary id="h-plate">Title and inscription</summary>
            <label className="st-check"><input type="checkbox" checked={p.plate.show} onChange={(e) => commit((q) => ({ ...q, plate: { ...q.plate, show: e.target.checked } }))} /> Show a title plate on the artwork</label>
            <label className="st-field"><span>Title</span><input type="text" maxLength={60} value={p.plate.title} placeholder="Our first dance" onChange={(e) => commit((q) => ({ ...q, plate: { ...q.plate, title: e.target.value, show: true } }), 'title')} /></label>
            <label className="st-field"><span>Date</span><input type="text" maxLength={40} value={p.plate.date} placeholder="14 June 2025" onChange={(e) => commit((q) => ({ ...q, plate: { ...q.plate, date: e.target.value, show: true } }), 'date')} /></label>
            <label className="st-field"><span>Inscription</span><input type="text" maxLength={120} value={p.plate.inscription} placeholder="A line of your own" onChange={(e) => commit((q) => ({ ...q, plate: { ...q.plate, inscription: e.target.value, show: true } }), 'insc')} /></label>
            <p className="st-fine">The plate always names where the shape came from. Titles and inscriptions stay on this device and are left out of shared links.</p>
          </details>
        </section>

        <section className="st-sec st-save" aria-labelledby="h-save">
          <h2 id="h-save" className="sr-only">Save</h2>
          {fmt.social && <label className="st-check"><input type="checkbox" checked={p.branding} onChange={(e) => set('branding', e.target.checked)} /> Small Imprint mark in the corner</label>}
          <div className="st-actions">
            {exportW.current && exp && exp.p < 1
              ? <button type="button" className="st-btn" onClick={cancelExport}>Cancel export</button>
              : <button type="button" className="st-btn st-primary" onClick={doExport}>Download {fmt.name.toLowerCase()} PNG</button>}
            <button type="button" className="st-btn" onClick={copyLink}>Copy link</button>
            {canShareFile && <button type="button" className="st-btn" onClick={shareFile}>Share image</button>}
          </div>
          {exp && <p className="st-fine" role="status">{exp.msg}</p>}
          {exp && exp.p > 0 && exp.p < 1 && <progress className="st-bar" max={1} value={exp.p} aria-label="Export progress" />}
          {link && <input className="st-linkout" readOnly value={link} aria-label="Shareable link" onFocus={(e) => e.target.select()} />}
          <p className="st-fine">Made on this device. {fmt.W} × {fmt.H} px{fmt.ppi ? ` at ${fmt.ppi} ppi` : ''}. The same settings give the same composition; pixels can differ slightly between browsers.</p>
        </section>
      </aside>
    </div>
  );

  // ----- inner pieces that read the studio state -----
  function moodPanel(asLook: boolean) {
    return (
      <section className="st-sec" aria-labelledby="h-mood">
        <h2 id="h-mood" className={asLook ? '' : 'sr-only'}>{asLook ? 'Look' : 'Mood'}</h2>
        <fieldset className="st-moods">
          <legend className="sr-only">{asLook ? 'Look' : 'Mood'}</legend>
          {MOODS.map((m) => (
            <label key={m.id} className="st-mood">
              <input type="radio" name="mood" value={m.id} checked={p.mood === m.id} onChange={() => commit((q) => ({ ...q, mood: m.id, ...moodDefaults(m.id) }))} />
              <span>{m.name}</span>
            </label>
          ))}
        </fieldset>
        <p className="st-line">{asLook ? 'Sets colour and controls. The shape still comes from your sound.' : getMood(p.mood).line}</p>
      </section>
    );
  }

  function soundPanel() {
    return (
      <>
        <section className="st-sec" aria-labelledby="h-sound">
          <h2 id="h-sound" className="sr-only">Sound</h2>
          {mic ? (
            <div className="st-listen" aria-live="polite">
              <p><strong>Listening</strong> · {mmss(mic.sec)} of {mmss(MIC_SECONDS)}</p>
              <div className="st-meter" role="meter" aria-label="Input level" aria-valuemin={0} aria-valuemax={1} aria-valuenow={Math.min(1, mic.level * 4)}><span style={{ width: `${Math.min(100, mic.level * 400)}%` }} /></div>
              {mic.sec > 3 && mic.level < 0.005 && <p className="st-fine">Very quiet. Move closer to the speaker.</p>}
              <div className="st-actions"><button type="button" className="st-btn st-primary" onClick={stopMic}>Stop and draw</button><button type="button" className="st-btn" onClick={cancelMic}>Cancel</button></div>
            </div>
          ) : (
            <>
              <div className="st-actions">
                <button type="button" className="st-btn st-primary" onClick={() => fileRef.current?.click()} disabled={analyzing}>Choose an audio file</button>
                <button type="button" className="st-btn" onClick={startMic} disabled={analyzing}>Listen <span className="st-dim">(experimental)</span></button>
              </div>
              <input ref={fileRef} type="file" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.flac,.opus,.webm" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
              <p className="st-fine">Analysed on this device. The audio is never uploaded or saved; only about 1,700 derived numbers are kept.</p>
              <div className="st-demos">
                <p className="st-dim">Or try a synthetic demonstration, generated by Imprint (not real recordings):</p>
                {DEMOS.map((d) => (
                  <button key={d.id} type="button" className="st-link" aria-pressed={srcInfo?.demo === d.id} onClick={() => onDemo(d)} disabled={analyzing}>{d.title}</button>
                ))}
              </div>
            </>
          )}
          {decoded && !mic && (
            <Segment decoded={decoded} seg={seg} setSeg={setSeg} playing={playing} togglePlay={togglePlay} analyzing={analyzing} apply={() => srcInfo && analyze(decoded, seg, srcInfo)} />
          )}
          {!decoded && p.mode === 'audio' && p.audio && <p className="st-fine">This piece was shaped by sound ({provenanceLabel(p).replace('From sound · ', '')}). The audio itself was not kept; load it again to choose another section.</p>}
          {analyzing && <p className="st-fine" role="status">Listening to the shape of it…</p>}
          {soundMsg && !analyzing && <p className="st-fine" role="status">{soundMsg}</p>}
          {soundErr && <p className="st-error" role="alert">{soundErr}</p>}
        </section>
        {p.mode === 'audio' && moodPanel(true)}
      </>
    );
  }
}

function Slider(o: { label: string; lo: string; hi: string; value: number; min?: number; max?: number; onChange: (v: number) => void }) {
  const min = o.min ?? 0, max = o.max ?? 1;
  return (
    <label className="st-slider">
      <span className="st-slider-top"><span>{o.label}</span><span className="st-dim" aria-hidden="true">{o.lo} – {o.hi}</span></span>
      <input type="range" min={min} max={max} step={(max - min) / 100} value={o.value} aria-valuetext={`${Math.round(((o.value - min) / (max - min)) * 100)} percent, from ${o.lo.toLowerCase()} to ${o.hi.toLowerCase()}`} onChange={(e) => o.onChange(Number(e.target.value))} />
    </label>
  );
}

function Segment(o: { decoded: DecodedAudio; seg: [number, number]; setSeg: (s: [number, number]) => void; playing: boolean; togglePlay: () => void; analyzing: boolean; apply: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const D = o.decoded.duration;
  const len = o.seg[1] - o.seg[0];
  useEffect(() => {
    const c = ref.current!; const r = c.getBoundingClientRect();
    const W = Math.round(r.width * 2), H = Math.round(r.height * 2);
    c.width = W; c.height = H;
    const ctx = c.getContext('2d')!;
    const pk = o.decoded.peaks;
    const a = (o.seg[0] / D) * W, b = (o.seg[1] / D) * W;
    for (let i = 0; i < pk.length; i++) {
      const x = (i / pk.length) * W, h = Math.max(2, pk[i] * H * 0.9);
      ctx.fillStyle = x >= a && x <= b ? 'rgba(242,237,227,.92)' : 'rgba(242,237,227,.25)';
      ctx.fillRect(x, (H - h) / 2, Math.max(1, W / pk.length - 1), h);
    }
    ctx.strokeStyle = '#D2A866'; ctx.lineWidth = 2;
    ctx.strokeRect(a + 1, 1, Math.max(2, b - a - 2), H - 2);
  }, [o.decoded, o.seg, D]);
  const drag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.buttons !== 1 && e.type !== 'pointerdown') return;
    const r = e.currentTarget.getBoundingClientRect();
    const t = ((e.clientX - r.left) / r.width) * D;
    const a = Math.min(Math.max(0, t - len / 2), D - len);
    o.setSeg([a, a + len]);
  };
  const maxLen = Math.min(60, D);
  return (
    <div className="st-segment">
      <canvas ref={ref} className="st-wave" onPointerDown={drag} onPointerMove={drag} aria-hidden="true" />
      <div className="st-seg-row">
        <label className="st-slider"><span className="st-slider-top"><span>Start</span><span className="st-dim">{mmss(o.seg[0])}</span></span>
          <input type="range" min={0} max={Math.max(0, D - len)} step={0.5} value={o.seg[0]} onChange={(e) => { const a = Number(e.target.value); o.setSeg([a, a + len]); }} disabled={D - len < 0.5} aria-valuetext={mmss(o.seg[0])} /></label>
        <label className="st-slider"><span className="st-slider-top"><span>Length</span><span className="st-dim">{mmss(len)}</span></span>
          <input type="range" min={Math.min(3, maxLen)} max={maxLen} step={0.5} value={len} onChange={(e) => { const l = Number(e.target.value); const a = Math.min(o.seg[0], D - l); o.setSeg([Math.max(0, a), Math.max(0, a) + l]); }} aria-valuetext={mmss(len)} /></label>
      </div>
      <div className="st-actions">
        <button type="button" className="st-btn" onClick={o.togglePlay} aria-pressed={o.playing}>{o.playing ? 'Stop' : 'Play section'}</button>
        <button type="button" className="st-btn st-primary" onClick={o.apply} disabled={o.analyzing}>Draw this section</button>
      </div>
    </div>
  );
}

function drawSafe(ctx: CanvasRenderingContext2D, zones: { x: number; y: number; w: number; h: number; kind: string }[], W: number, H: number, dark: boolean) {
  ctx.save();
  const c = dark ? 'rgba(242,237,227,' : 'rgba(20,20,20,';
  for (const z of zones) {
    const x = z.x * W, y = z.y * H, w = z.w * W, h = z.h * H;
    ctx.fillStyle = c + '0.10)';
    ctx.strokeStyle = c + '0.55)';
    ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5;
    if (z.kind === 'clock') {
      ctx.fillStyle = c + '0.75)';
      ctx.font = `300 ${h * 0.5}px system-ui, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('12:30', x + w / 2, y + h * 0.72);
      ctx.font = `400 ${h * 0.13}px system-ui, sans-serif`;
      ctx.fillText('Monday 14 June', x + w / 2, y + h * 0.16);
    } else if (z.kind === 'bar' && z.h < 0.01) {
      ctx.fillStyle = c + '0.7)'; roundRect(ctx, x, y, w, Math.max(4, h), Math.max(2, h / 2)); ctx.fill();
    } else { roundRect(ctx, x, y, w, h, z.kind === 'dock' ? h * 0.25 : 0); ctx.fill(); ctx.stroke(); }
  }
  ctx.restore();
}
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
}
