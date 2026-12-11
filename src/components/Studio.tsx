// Imprint Studio (Phase 2B). The room takes the artwork's colours; the artwork sits in the middle of it.
// Left: what the piece begins with (a feeling, a sound, a moment, a word), all feeding one project.
// Under the artwork: its label, with the score that shows how the input became the shape.
// Right: the medium (Flow, Echo, Matter: the same input, three interpretations), colour, shape, text, format, save.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { artworkId, familyOf, type ImprintConfig } from '../engine/config.ts';
import { PALETTES, getPalette } from '../engine/palettes.ts';
import { FORMATS, fitFormat, getFormat } from '../engine/studio/formats.ts';
import { MOODS, getMood } from '../engine/studio/moods.ts';
import {
  decodeRecipe, encodeRecipe, formatDate, MEDIUMS, personalKinds, moodDefaults, newProject, NO_INSCRIPTION, provenanceLabel, quantizeFeatures, sanitizeProject, toConfig,
  type Medium, type Project, type StartPoint,
} from '../engine/studio/project.ts';
import { scoresOf, type Score } from '../engine/studio/score.ts';
import type { AudioFeatures } from '../engine/features/analyze.ts';
import { Latest, StudioWorker } from '../studio/worker-client.ts';
import { AudioInputError, bestWindow, decodeFile, decodeUrl, listen, MIC_SECONDS, peaksOf, playSection, sliceSeconds, ANALYSIS_RATE, type DecodedAudio, type Listening } from '../studio/audio.ts';
import { drawOverlay, drawScore, drawShareCard, exportOverlays, fontsReady } from '../studio/plate.ts';
import { exportMatter, renderMatter, warmMatter } from '../studio/matter-view.ts';

const STORE = 'imprint.studio.project.v1';
const DEMOS = [
  { id: 'piano', title: 'Piano sketch', file: '/audio/piano.wav' },
  { id: 'groove', title: 'Drum groove', file: '/audio/groove.wav' },
  { id: 'lullaby', title: 'Hummed melody', file: '/audio/lullaby.wav' },
  { id: 'rain', title: 'Rain texture', file: '/audio/rain.wav' },
];
const GESTURES = [['sweep', 'Sweep'], ['wave', 'Wave'], ['arc', 'Arc'], ['auto', 'Free']] as const;
const STARTS: { id: StartPoint; name: string }[] = [
  { id: 'feeling', name: 'A feeling' }, { id: 'sound', name: 'A sound' }, { id: 'moment', name: 'A moment' }, { id: 'words', name: 'A word' },
];

type Hist = { past: Project[]; now: Project; future: Project[] };
type Ext = Project & { varBase?: string };

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const newBase = () => String(1000 + Math.floor(Math.random() * 9000));

function loadInitial(): Ext {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) { const j = JSON.parse(raw); return { ...sanitizeProject(j), varBase: typeof j.varBase === 'string' ? j.varBase : '1407' }; }
  } catch { /* storage blocked or corrupt: start fresh */ }
  return { ...newProject('1407-1', 'serene'), varBase: '1407' };
}

function startOf(p: Project): StartPoint {
  if (p.mode === 'audio') return 'sound';
  if (p.personal?.words) return 'words';
  if (p.personal?.date) return 'moment';
  return 'feeling';
}

/** One renderer for every medium: Flow and Echo in a Worker, Matter with WebGL on this thread. */
async function renderPx(w: StudioWorker, cfg: ImprintConfig, W: number, H: number, budget: number): Promise<{ px: Uint8ClampedArray; W: number; H: number; ms: number }> {
  if (familyOf(cfg) === 'matter') {
    const t0 = performance.now();
    const px = await renderMatter(cfg, W, H, budget < 0.9 ? 'preview' : 'full');
    return { px, W, H, ms: performance.now() - t0 };
  }
  const m = await w.run({ type: 'render', cfg, W, H, budget });
  return { px: new Uint8ClampedArray(m.px.buffer), W: m.W, H: m.H, ms: m.ms };
}
function putPx(c: HTMLCanvasElement | null, m: { px: Uint8ClampedArray; W: number; H: number }) {
  if (!c) return;
  c.width = m.W; c.height = m.H;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(m.px.buffer as ArrayBuffer, m.px.byteOffset, m.W * m.H * 4), m.W, m.H), 0, 0);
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
  const setPersonal = (patch: Partial<NonNullable<Project['personal']>>, key: string) => commit((q) => {
    const next = { ...(q.personal ?? {}), ...patch };
    for (const k of Object.keys(next) as (keyof typeof next)[]) if (next[k] === undefined || next[k] === '') delete next[k];
    const own = 'date' in patch || 'words' in patch;
    return { ...q, mode: 'compose', personal: next, sealed: own ? undefined : q.sealed };
  }, key);
  const medium: Medium = p.medium ?? 'flow';
  const words = p.words ?? NO_INSCRIPTION;

  // ---------- recipe link on load ----------
  const [notice, setNotice] = useState('');
  const [shared, setShared] = useState<string>('');
  useEffect(() => {
    const m = location.hash.match(/r=([\w.\-]+)/);
    if (!m) return;
    decodeRecipe(m[1]).then((r) => {
      commit(() => ({ ...r, varBase: r.seed.split('-')[0] || '1407' }));
      setStart(startOf(r));
      const s = scoresOf(r, toConfig(r).features)[0];
      const sealedKinds = r.mode === 'compose' && r.sealed && !s.marks.length ? r.sealed.inputs : [];
      setShared(r.mode === 'audio' ? 'Someone shared a piece shaped by sound. The sound itself is not in the link, only its measured shape.'
        : sealedKinds.includes('word') ? 'Someone made this from a word they kept private. Type your own word to see yours.'
        : sealedKinds.includes('date') ? 'Someone made this from a date they kept private. Try a date that matters to you.'
        : s.kind === 'word' ? `Someone made this from the word ${s.title}. Type your own word to see yours.`
        : s.kind === 'date' ? `Someone made this from the date ${s.title}. Try a date that matters to you.`
        : `Someone made this from the feeling ${s.title}. Change anything to make it yours.`);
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
  /** The same, naming only the kind of personal input (“a word”), for files and cards that leave this device. */
  const privateLabel = provenanceLabel(p, DEMOS.find((d) => d.id === p.audio?.demo)?.title, { private: true });
  const scores = useMemo(() => scoresOf(p, cfg.features), [p, cfg.features]);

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
  const [fresh, setFresh] = useState(0);
  if (!preview.current && typeof window !== 'undefined') { preview.current = new StudioWorker(); thumbsW.current = new StudioWorker(); }
  useEffect(() => () => { preview.current?.terminate(); thumbsW.current?.terminate(); }, []);

  const paint = (m: { px: Uint8ClampedArray; W: number; H: number }) => {
    const c = artRef.current; if (!c) return;
    if (c.width !== px.W || c.height !== px.H) { c.width = px.W; c.height = px.H; }
    const img = new ImageData(new Uint8ClampedArray(m.px.buffer as ArrayBuffer, m.px.byteOffset, m.W * m.H * 4), m.W, m.H);
    const ctx = c.getContext('2d')!;
    if (m.W === px.W && m.H === px.H) ctx.putImageData(img, 0, 0);
    else { createImageBitmap(img).then((b) => { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(b, 0, 0, px.W, px.H); b.close(); }); }
  };

  // A gentle fade marks a new composition (medium, arrangement, feeling, colour, format), not every slider step.
  const lastComp = useRef('');
  useEffect(() => {
    const v = ++ver.current;
    setBusy(true);
    const fam = familyOf(cfg);
    const comp = [fam, p.seed, p.mood, p.mode, p.palette, p.format, p.personal?.words ?? '', p.personal?.date ?? ''].join('|');
    const changedMedium = lastComp.current !== '' && lastComp.current !== comp;
    lastComp.current = comp;
    const job = (W: number, H: number, budget: number, full: boolean) => lane.current.request(async () => ({ m: await renderPx(preview.current!, cfg, W, H, budget), full })).then((r) => {
      if (!r) return;
      if (v < shown.current.v || (v === shown.current.v && shown.current.full)) return;
      shown.current = { v, full: r.full };
      paint(r.m);
      if (r.full) { setBusy(false); setMs(r.m.ms); setError(''); setShownId(artworkId(cfg)); if (changedMedium) setFresh((n) => n + 1); }
    }).catch((e) => { if (v !== ver.current) return; setError((e as Error).message); setBusy(false); });
    // Matter is cheap to draw once three.js is loaded; Flow and Echo get a fast half-size draft first.
    if (fam !== 'matter') job(Math.max(16, Math.round(px.W / 2)), Math.max(16, Math.round(px.H / 2)), 0.45, false);
    const t = setTimeout(() => job(px.W, px.H, 1, true), fam === 'matter' ? 60 : 240);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg, px.W, px.H]);

  // overlay: text, mark and safe areas, at the preview's pixel size
  const [safe, setSafe] = useState(false);
  const [fontsOk, setFontsOk] = useState(false);
  useEffect(() => { fontsReady().then(() => setFontsOk(true)); }, []);
  useEffect(() => {
    const c = overRef.current; if (!c) return;
    c.width = px.W; c.height = px.H;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, px.W, px.H);
    drawOverlay(ctx, p, px.W, px.H, label, id);
    if (safe) drawSafe(ctx, fmt.safe, px.W, px.H, pal.dark);
  }, [p, px.W, px.H, label, id, safe, fontsOk, fmt, pal.dark]);

  // ---------- variations and medium previews ----------
  const base = p.varBase || '1407';
  const seeds = useMemo(() => Array.from({ length: 6 }, (_, i) => `${base}-${i + 1}`), [base]);
  const thumbRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const medRefs = useRef<Record<string, HTMLCanvasElement | null>>({});
  const thumbKey = JSON.stringify({ ...p, seed: '', plate: null, words: null, branding: null, varBase: base });
  const medKey = JSON.stringify({ ...p, medium: null, plate: null, words: null, branding: null, varBase: null });
  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      const tb = fitFormat(fmt, 104, 120);
      const W = Math.round(tb.W * dpr), H = Math.round(tb.H * dpr);
      for (let i = 0; i < 6 && alive; i++) {
        try { const m = await renderPx(thumbsW.current!, toConfig(p, seeds[i]), W, H, 0.5); if (alive) putPx(thumbRefs.current[i], m); } catch { return; }
      }
    }, 450);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thumbKey]);
  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      const tb = fitFormat(fmt, 96, 116);
      const W = Math.round(tb.W * dpr), H = Math.round(tb.H * dpr);
      for (const md of MEDIUMS) {
        if (!alive) return;
        // Matter's first draw sets up WebGL on the main thread: wait until the page is idle.
        if (md.id === 'matter' && 'requestIdleCallback' in window) await new Promise((res) => requestIdleCallback(res, { timeout: 3000 }));
        if (!alive) return;
        try { const m = await renderPx(thumbsW.current!, toConfig({ ...p, medium: md.id }), W, H, 0.5); if (alive) putPx(medRefs.current[md.id], m); }
        catch { const c = medRefs.current[md.id]; if (c) c.dataset.unavailable = 'true'; }
      }
    }, 900);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [medKey]);

  const surprise = () => commit((q) => {
    const mood = MOODS[Math.floor(Math.random() * MOODS.length)].id;
    const b = newBase();
    const d = moodDefaults(mood);
    return { ...q, ...(q.mode === 'compose' ? { mood, ...d } : {}), palette: PALETTES[Math.floor(Math.random() * PALETTES.length)].id, varBase: b, seed: `${b}-1` };
  });

  // ---------- starting points ----------
  const [start, setStart] = useState<StartPoint>(() => startOf(hist.now));
  const chooseStart = (s: StartPoint) => {
    setStart(s);
    if (s === 'sound') { if (p.audio && p.mode !== 'audio') set('mode', 'audio'); }
    else if (p.mode === 'audio') set('mode', 'compose');
  };
  const wordRef = useRef<HTMLInputElement>(null);

  // ---------- sound ----------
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
  const abort = useRef({ aborted: false });
  const [exporting, setExporting] = useState(false);
  const [exp, setExp] = useState<{ p: number; msg: string } | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const download = (file: File) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const meta = () => ({
    // No word, date, inscription or plate text in the file by default: only what kind of input shaped it.
    Title: `Imprint · ${getMood(p.mood).name}`,
    Description: privateLabel,
    Comment: `Imprint ${id} · ${cfg.algorithmVersion} · ${fmt.W} × ${fmt.H}. The same settings reproduce the same composition.`,
    Software: 'Imprint (made in the browser, on this device)',
  });
  const doExport = async () => {
    await fontsReady();
    exportW.current?.terminate();
    abort.current = { aborted: false };
    setExporting(true);
    setExp({ p: 0, msg: `Rendering ${fmt.W} × ${fmt.H}…` });
    const t0 = performance.now();
    const onP = (q: number) => setExp({ p: q, msg: `Rendering ${fmt.W} × ${fmt.H}… ${Math.round(q * 100)}%` });
    try {
      const overlays = exportOverlays(p, fmt.W, fmt.H, label, id);
      let blob: Blob;
      if (medium === 'matter') blob = await exportMatter(toConfig(p), fmt.W, fmt.H, { overlays, ppi: fmt.ppi, text: meta(), onProgress: onP, signal: abort.current });
      else {
        exportW.current = new StudioWorker();
        blob = (await exportW.current.run({ type: 'export', cfg: toConfig(p), W: fmt.W, H: fmt.H, overlays, ppi: fmt.ppi, meta: meta() }, onP, overlays.map((o) => o.rgba.buffer))).blob;
      }
      const name = `imprint-${medium}-${fmt.id}-${fmt.W}x${fmt.H}-${id}.png`;
      const file = new File([blob], name, { type: 'image/png' });
      setLastFile(file);
      download(file);
      setExp({ p: 1, msg: `Saved ${name} (${(blob.size / 1048576).toFixed(1)} MB) in ${((performance.now() - t0) / 1000).toFixed(1)} s.` });
    } catch (e) {
      setExp({ p: 0, msg: (e as Error).message.includes('cancel') ? 'Export cancelled.' : 'Export failed: ' + (e as Error).message + ' A smaller format may work on this device.' });
    } finally { exportW.current?.terminate(); exportW.current = null; setExporting(false); }
  };
  const cancelExport = () => { abort.current.aborted = true; exportW.current?.terminate(); exportW.current = null; setExporting(false); setExp({ p: 0, msg: 'Export cancelled.' }); };
  const canShareFile = !!lastFile && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [lastFile] });
  const shareFile = (f: File | null) => f && navigator.share({ files: [f], title: 'Imprint' }).catch(() => {});
  const [link, setLink] = useState('');
  const own = p.mode === 'compose' && (p.personal?.words || p.personal?.date) ? personalKinds(p) : [];
  const ownWhat = own.map((k) => (k === 'word' ? 'word' : 'date')).join(' and ');
  const [includeInput, setIncludeInput] = useState(false);
  const personalInLink = own.length > 0 && includeInput;
  useEffect(() => { setLink(''); }, [includeInput]);
  const copyLink = async () => {
    const url = `${location.origin}/studio/#r=${await encodeRecipe(p, { includePersonal: personalInLink })}`;
    setLink(url);
    const what = personalInLink ? `It includes your ${ownWhat}, as you chose. No audio, no wallpaper text.`
      : own.length ? `It opens the same piece without showing your ${ownWhat}. No audio, no wallpaper text.`
      : 'It carries your settings and derived shape: no audio and no wallpaper text.';
    try { await navigator.clipboard.writeText(url); setNotice('Link copied. ' + what); }
    catch { setNotice('Copy the link below. ' + what); }
  };

  const discloseBox = own.length > 0 && (
    <>
      <label className="st-check"><input type="checkbox" checked={includeInput} onChange={(e) => setIncludeInput(e.target.checked)} /> Include the {ownWhat} in the link</label>
      <p className="st-fine">{includeInput
        ? `The visitor sees your ${ownWhat} and can change ${own.length > 1 ? 'them' : 'it'}.`
        : `Off: the link carries the piece’s derived shape instead, so it opens the same piece without showing your ${ownWhat}. The shape still follows from ${own.length > 1 ? 'them' : 'it'}, so this hides ${own.length > 1 ? 'them' : 'it'} from view; it is not encryption.`}</p>
    </>
  );

  // share card
  const [cardOpen, setCardOpen] = useState(false);
  const [cardShowInput, setCardShowInput] = useState(false);
  const [cardFile, setCardFile] = useState<File | null>(null);
  const [cardBusy, setCardBusy] = useState(false);
  const cardRef = useRef<HTMLCanvasElement>(null);
  const makeCard = useCallback(async () => {
    setCardBusy(true);
    try {
      await fontsReady();
      const sq = { ...p, format: 'square' as const, words: NO_INSCRIPTION };
      const toCanvas = async (q: Project, W: number, H: number) => { const m = await renderPx(thumbsW.current!, toConfig(q), W, H, 1); const c = document.createElement('canvas'); putPx(c, m); return c; };
      const main = await toCanvas(sq, 960, 900);
      const others = [];
      for (const md of MEDIUMS.filter((x) => x.id !== medium)) {
        try { others.push({ medium: md.name, image: await toCanvas({ ...sq, medium: md.id, format: 'story' }, 340, 424) }); } catch { /* a medium this browser can't draw is left out */ }
      }
      const c = cardRef.current!;
      c.width = 1080; c.height = 1350;
      drawShareCard(c.getContext('2d')!, { p, main, others, score: scores[0], showInput: cardShowInput, mark: p.branding, provenance: cardShowInput ? label : privateLabel });
      const blob: Blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Card could not be drawn.'))), 'image/png'));
      setCardFile(new File([blob], `imprint-card-${id}.png`, { type: 'image/png' }));
    } catch (e) { setNotice('The card could not be drawn: ' + (e as Error).message); }
    finally { setCardBusy(false); }
  }, [p, medium, scores, cardShowInput, label, privateLabel, id]);
  useEffect(() => { if (cardOpen) { const t = setTimeout(makeCard, 300); return () => clearTimeout(t); } }, [cardOpen, makeCard]);
  const canShareCard = !!cardFile && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [cardFile] });

  const reset = () => commit((q) => ({ ...q, ...moodDefaults(q.mood), style: 'silk' }));
  const startOver = () => {
    if (!confirm('Start a new piece? Your current piece will be cleared from this device. Undo can still bring it back while this page is open.')) return;
    commit((q) => ({ ...newProject(`${q.varBase}-1`, q.mood), varBase: q.varBase }));
    setDecoded(null); setSrcInfo(null); setSoundMsg(''); setStart('feeling');
  };

  const describe = `${p.mode === 'audio' ? 'Artwork shaped by sound' : `${getMood(p.mood).name} artwork, composed without audio`}, in ${MEDIUMS.find((m) => m.id === medium)!.name}, ${pal.name} palette, ${fmt.name.toLowerCase()} format.`;
  const ink = pal.dark ? '#EDE6D8' : pal.inks[0];
  const roomStyle = {
    '--room': pal.ground, '--ink': ink, '--soft': pal.dark ? 'rgb(237 230 216 / .66)' : 'rgb(28 28 26 / .64)',
    '--line': pal.dark ? 'rgb(237 230 216 / .14)' : 'rgb(28 28 26 / .13)', '--accent': pal.accent, '--ink-2': pal.inks[1],
  } as React.CSSProperties;
  const valueOf = (s: StartPoint) => s === 'feeling' ? `${getMood(p.mood).name}${p.personal?.intensity !== undefined ? ` · ${Math.round(p.personal.intensity * 100)}%` : ''}`
    : s === 'sound' ? (p.audio ? (p.mode === 'audio' ? 'In use' : 'Loaded, not in use') : '')
    : s === 'moment' ? (p.personal?.date ? formatDate(p.personal.date) : '')
    : (p.personal?.words ?? '');

  return (
    <div className="studio" style={roomStyle} data-dark={pal.dark ? 'true' : 'false'} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) { setStart('sound'); onFile(f); } }}>
      <header className="st-head">
        <a className="st-mark" href="/">Imprint</a>
        <div className="st-tools" role="toolbar" aria-label="History">
          <button type="button" onClick={undo} disabled={!hist.past.length} aria-keyshortcuts="Control+Z Meta+Z">Undo</button>
          <button type="button" onClick={redo} disabled={!hist.future.length} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z">Redo</button>
          <button type="button" onClick={reset}>Reset</button>
          <button type="button" onClick={startOver}>New</button>
        </div>
      </header>

      <nav className="st-begin" aria-label="Begin with">
        <h2 className="st-cap">Begin with</h2>
        <div className="st-starts" role="tablist" aria-label="Begin with">
          {STARTS.map((s) => (
            <button key={s.id} role="tab" type="button" id={`tab-${s.id}`} aria-controls="pane-start" aria-selected={start === s.id} className="st-start" onClick={() => chooseStart(s.id)}>
              <span className="st-start-name">{s.name}</span>
              <span className="st-start-val">{valueOf(s.id)}</span>
            </button>
          ))}
        </div>
        <div id="pane-start" role="tabpanel" aria-labelledby={`tab-${start}`} className="st-pane">
          {start === 'feeling' && feelingPane()}
          {start === 'sound' && soundPane()}
          {start === 'moment' && momentPane()}
          {start === 'words' && wordPane()}
        </div>
      </nav>

      <main className="st-stage-wrap" id="main">
        {shared && <p className="st-shared" role="status">{shared} <button type="button" className="st-link" onClick={() => { setShared(''); setStart('words'); setTimeout(() => wordRef.current?.focus(), 50); }}>Try a word</button></p>}
        <div className="st-stage" ref={stageRef}>
          <div className="st-sheet" data-fresh={fresh % 2 ? 'a' : 'b'} style={{ width: css.W, height: css.H }} data-busy={busy ? 'true' : 'false'} data-want={id} data-shown={shownId} data-medium={medium}>
            <canvas ref={artRef} className="st-art" role="img" aria-label={describe} width={px.W} height={px.H} />
            <canvas ref={overRef} className="st-over" aria-hidden="true" width={px.W} height={px.H} />
            <span className="st-progress" aria-hidden="true" />
          </div>
        </div>
        <section className="st-label" aria-label="How this piece was made">
          <div className="st-scores">
            {scores.filter((s, i) => i === 0 || s.kind !== 'feeling').slice(0, 2).map((s) => <ScoreView key={s.kind} s={s} ink={ink} soft={pal.dark ? 'rgba(237,230,216,.55)' : 'rgba(28,28,26,.5)'} accent={pal.accent} />)}
          </div>
          <div className="st-label-text">
            <p className="st-prov">{label}</p>
            <p className="st-how">{scores[0].how}</p>
          </div>
        </section>
        <section className="st-vars-wrap" aria-labelledby="h-var">
          <h2 id="h-var" className="st-cap">Arrangements</h2>
          <div className="st-vars" role="radiogroup" aria-label="Variations">
            {seeds.map((s, i) => (
              <button key={s} type="button" role="radio" aria-checked={p.seed === s} aria-label={`Variation ${i + 1}`} className="st-var" onClick={() => set('seed', s)}>
                <canvas ref={(el) => { thumbRefs.current[i] = el; }} style={{ aspectRatio: `${fmt.W} / ${fmt.H}` }} />
              </button>
            ))}
          </div>
          <div className="st-var-more">
            <button type="button" className="st-link" onClick={() => commit((q) => { const b = newBase(); return { ...q, varBase: b, seed: `${b}-1` }; })}>Six more</button>
            <button type="button" className="st-link" onClick={surprise}>Surprise me</button>
          </div>
        </section>
        <p className="sr-only" role="status" aria-live="polite">{busy ? 'Drawing…' : `Artwork ${id} drawn in ${Math.round(ms)} milliseconds.`}</p>
        {error && <p className="st-error" role="alert">{error}{medium === 'matter' && <> <button type="button" className="st-link" onClick={() => set('medium', 'flow')}>Use Flow</button></>}</p>}
      </main>

      <aside className="st-panel" aria-label="Make it yours">
        {notice && <p className="st-notice" role="status">{notice}</p>}

        <section className="st-sec" aria-labelledby="h-med" onPointerEnter={warmMatter} onFocus={warmMatter}>
          <h2 id="h-med" className="st-cap">Medium</h2>
          <div className="st-meds" role="radiogroup" aria-label="Medium">
            {MEDIUMS.map((m) => (
              <button key={m.id} type="button" role="radio" aria-checked={medium === m.id} className="st-med" onClick={() => set('medium', m.id)} aria-describedby={`med-${m.id}`}>
                <canvas ref={(el) => { medRefs.current[m.id] = el; }} style={{ aspectRatio: `${fmt.W} / ${fmt.H}` }} aria-hidden="true" />
                <span className="st-med-name">{m.name}</span>
                <span className="sr-only" id={`med-${m.id}`}>{m.line}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="st-sec" aria-labelledby="h-col">
          <div className="st-row"><h2 id="h-col" className="st-cap">Colour</h2><span className="st-dim">{pal.name}</span></div>
          <fieldset className="st-pals">
            <legend className="sr-only">Palette</legend>
            {PALETTES.map((q) => (
              <label key={q.id} className="st-pal" title={q.name}>
                <input type="radio" name="palette" value={q.id} checked={p.palette === q.id} onChange={() => set('palette', q.id)} aria-label={q.name} />
                <span style={{ background: q.ground, color: q.inks[0], ['--a' as any]: q.inks[1], ['--b' as any]: q.accent }} aria-hidden="true"><i /></span>
              </label>
            ))}
          </fieldset>
        </section>

        <section className="st-sec" aria-labelledby="h-shape">
          <h2 id="h-shape" className="st-cap">Shape</h2>
          <Slider label="Texture" lo="Fine" hi="Dense" value={p.texture} onChange={(v) => set('texture', v)} />
          <Slider label="Movement" lo="Still" hi="Turbulent" value={p.movement} onChange={(v) => set('movement', v)} />
          {medium === 'flow' && (
            <fieldset className="st-seg">
              <legend>Gesture</legend>
              {GESTURES.map(([v, n]) => (
                <label key={v}><input type="radio" name="gesture" value={v} checked={p.gesture === v} onChange={() => set('gesture', v)} /><span>{n}</span></label>
              ))}
            </fieldset>
          )}
          <details className="st-more">
            <summary>Finer controls</summary>
            <Slider label={medium === 'matter' ? 'Twist' : 'Curvature'} lo="Straight" hi="Bold" min={0.2} max={2} value={p.bend} onChange={(v) => set('bend', v)} />
            {medium === 'flow' && <Slider label="Space" lo="Close" hi="Open" value={p.air} onChange={(v) => set('air', v)} />}
            {medium !== 'matter' && <Slider label={medium === 'echo' ? 'Trace' : 'Sheen'} lo={medium === 'echo' ? 'Off' : 'Matte'} hi={medium === 'echo' ? 'On' : 'Lustrous'} value={p.sheen} onChange={(v) => set('sheen', v)} />}
            {medium !== 'matter' && <Slider label={medium === 'echo' ? 'Dots' : 'Ink'} lo={medium === 'echo' ? 'Small' : 'Light'} hi={medium === 'echo' ? 'Large' : 'Deep'} min={0.5} max={1.6} value={p.weight} onChange={(v) => set('weight', v)} />}
            <label className="st-field"><span>Seed</span><input type="text" inputMode="text" maxLength={24} value={p.seed} onChange={(e) => set('seed', e.target.value.replace(/[^\w\-]/g, '').slice(0, 24) || '1')} /></label>
          </details>
        </section>

        <section className="st-sec" aria-labelledby="h-fmt">
          <h2 id="h-fmt" className="st-cap">Where it lives</h2>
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
          <p className="st-fine">{fmt.note}{fmt.ppi ? ` at ${fmt.ppi} ppi` : ''}</p>
          {fmt.safe.length > 0 && (
            <label className="st-check"><input type="checkbox" checked={safe} onChange={(e) => setSafe(e.target.checked)} /> {fmt.id === 'desktop' ? 'Show the menu bar and dock' : fmt.id === 'story' ? 'Show where app controls sit' : 'Show the clock and home bar'}</label>
          )}
        </section>

        {p.format === 'poster' ? plateSection() : textSection()}

        <section className="st-sec st-save" aria-labelledby="h-save">
          <h2 id="h-save" className="sr-only">Save and share</h2>
          {fmt.social && <label className="st-check"><input type="checkbox" checked={p.branding} onChange={(e) => set('branding', e.target.checked)} /> Small Imprint mark in the corner</label>}
          <div className="st-actions">
            {exporting
              ? <button type="button" className="st-btn" onClick={cancelExport}>Cancel export</button>
              : <button type="button" className="st-btn st-primary" onClick={doExport}>Download {fmt.name.toLowerCase()} PNG</button>}
            {canShareFile && <button type="button" className="st-btn" onClick={() => shareFile(lastFile)}>Share image</button>}
            <button type="button" className="st-btn" aria-expanded={cardOpen} onClick={() => setCardOpen((o) => !o)}>Share card</button>
          </div>
          {exp && <p className="st-fine" role="status">{exp.msg}</p>}
          {exp && exp.p > 0 && exp.p < 1 && <progress className="st-bar" max={1} value={exp.p} aria-label="Export progress" />}
          {cardOpen && (
            <div className="st-card">
              <canvas ref={cardRef} className="st-card-img" width={1080} height={1350} role="img" aria-label="Share card: the artwork, what shaped it, and the same input in the other mediums" data-busy={cardBusy ? 'true' : 'false'} />
              {scores[0].kind !== 'feeling' && scores[0].kind !== 'sound' && <label className="st-check"><input type="checkbox" checked={cardShowInput} onChange={(e) => setCardShowInput(e.target.checked)} /> Show what made it ({scores[0].title})</label>}
              <div className="st-actions">
                <button type="button" className="st-btn st-primary" disabled={!cardFile || cardBusy} onClick={() => cardFile && download(cardFile)}>Download card</button>
                {canShareCard && <button type="button" className="st-btn" onClick={() => shareFile(cardFile)}>Share card</button>}
                <button type="button" className="st-btn" onClick={copyLink}>Copy link</button>
              </div>
              {discloseBox}
              <p className="st-fine">The link opens this piece in the Studio, where anyone can change it into their own. It never carries audio or wallpaper text.</p>
            </div>
          )}
          {!cardOpen && <>{discloseBox}<button type="button" className="st-link st-copy" onClick={copyLink}>Copy link</button></>}
          {link && <input className="st-linkout" readOnly value={link} aria-label="Shareable link" onFocus={(e) => e.target.select()} />}
          <p className="st-fine">Made on this device. The same settings give the same composition; pixels can differ slightly between browsers. The file’s metadata notes what shaped it.</p>
        </section>
      </aside>
    </div>
  );

  // ----- panes -----
  function moods(asLook: boolean) {
    return (
      <fieldset className="st-moods">
        <legend className="sr-only">{asLook ? 'Look' : 'Feeling'}</legend>
        {MOODS.map((m) => (
          <label key={m.id} className="st-mood">
            <input type="radio" name="mood" value={m.id} checked={p.mood === m.id} onChange={() => commit((q) => ({ ...q, mood: m.id, ...moodDefaults(m.id), sealed: q.mode === 'compose' ? undefined : q.sealed }))} />
            <span>{m.name}</span>
          </label>
        ))}
      </fieldset>
    );
  }
  function feelingPane() {
    return (
      <>
        {moods(false)}
        <p className="st-line">{getMood(p.mood).line}</p>
        <Slider label="Intensity" lo="Gentle" hi="Strong" value={p.personal?.intensity ?? 0.5} onChange={(v) => setPersonal({ intensity: Math.round(v * 100) / 100 }, 'intensity')} />
        <p className="st-fine">A feeling sets the colour, the pace and how the line moves. Intensity makes it louder or quieter. Imprint doesn’t read anything into it.</p>
      </>
    );
  }
  function momentPane() {
    const d = p.personal?.date ?? '';
    return (
      <>
        <label className="st-field st-big"><span>A date that matters</span><input type="date" value={d} min="1000-01-01" max="2999-12-31" onChange={(e) => setPersonal({ date: e.target.value || undefined }, 'date')} /></label>
        {d && <p className="st-fine">The digits {formatDate(d)} become the swells of the shape, in order: 0 quiet, 9 strong. The feeling ({getMood(p.mood).name}) still sets colour and pace.</p>}
        {!d && <p className="st-fine">A birthday, a first day, the day something changed. Its digits shape the piece; nothing else is inferred from it.</p>}
        {d && <label className="st-check"><input type="checkbox" checked={words.show && words.text === formatDate(d)} onChange={(e) => commit((q) => ({ ...q, words: e.target.checked ? { ...NO_INSCRIPTION, show: true, text: formatDate(d), kind: 'date', place: q.words?.place ?? 'low' } : { ...(q.words ?? NO_INSCRIPTION), show: false } }))} /> Write the date on the wallpaper</label>}
        {d && <button type="button" className="st-link" onClick={() => setPersonal({ date: undefined }, 'date')}>Remove the date</button>}
      </>
    );
  }
  function wordPane() {
    const w = p.personal?.words ?? '';
    return (
      <>
        <label className="st-field st-big"><span>A name, initials or a word</span><input ref={wordRef} type="text" maxLength={24} value={w} placeholder="juniper" autoComplete="off" spellCheck={false} onChange={(e) => setPersonal({ words: e.target.value || undefined }, 'words')} /></label>
        <p className="st-fine">{w ? 'Its letters, in order, become the line: a low, z high, each one an accent. Change one letter and the piece changes.' : 'Up to 24 letters. Its letters become the line of the piece; the feeling sets colour and pace.'}</p>
        {w && <label className="st-check"><input type="checkbox" checked={words.show && words.text === w} onChange={(e) => commit((q) => ({ ...q, words: e.target.checked ? { ...NO_INSCRIPTION, show: true, text: w, place: q.words?.place ?? 'low' } : { ...(q.words ?? NO_INSCRIPTION), show: false } }))} /> Write it on the wallpaper</label>}
      </>
    );
  }
  function soundPane() {
    return (
      <>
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
            <p className="st-fine">A song you own, a voice note, a recording of a moment. It is analysed on this device and never uploaded or saved.</p>
            <div className="st-demos">
              <p className="st-fine">Or a synthetic demo, generated by Imprint (not real recordings):</p>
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
        {analyzing && <p className="st-fine" role="status">Measuring the sound…</p>}
        {soundMsg && !analyzing && <p className="st-fine" role="status">{soundMsg}</p>}
        {soundErr && <p className="st-error" role="alert">{soundErr}</p>}
        {p.mode === 'audio' && (
          <>
            <h3 className="st-cap">Look</h3>
            {moods(true)}
            <p className="st-fine">Sets colour and controls. The shape still comes from your sound.</p>
          </>
        )}
      </>
    );
  }
  function textSection() {
    const suggestions = [
      p.personal?.words && { t: p.personal.words, n: 'Your word' },
      p.personal?.date && { t: formatDate(p.personal.date), n: 'The date' },
      p.personal?.words && p.personal.words.trim().split(/\s+/).length > 1 && { t: p.personal.words.trim().split(/\s+/).map((x) => x[0]?.toUpperCase()).join(''), n: 'Initials' },
    ].filter(Boolean) as { t: string; n: string }[];
    return (
      <section className="st-sec" aria-labelledby="h-text">
        <details className="st-more" open={words.show}>
          <summary id="h-text">Words on the wallpaper</summary>
          <label className="st-check"><input type="checkbox" checked={words.show} onChange={(e) => commit((q) => ({ ...q, words: { ...(q.words ?? NO_INSCRIPTION), show: e.target.checked } }))} /> Add a short line</label>
          <label className="st-field"><span>Text</span><input type="text" maxLength={40} value={words.text} placeholder="A phrase, a date, a song title, initials" onChange={(e) => commit((q) => ({ ...q, words: { ...(q.words ?? NO_INSCRIPTION), text: e.target.value, show: e.target.value.trim() !== '' } }), 'wtext')} /></label>
          {suggestions.length > 0 && <div className="st-sugg">{suggestions.map((s) => <button key={s.n} type="button" className="st-link" onClick={() => commit((q) => ({ ...q, words: { ...(q.words ?? NO_INSCRIPTION), text: s.t, show: true } }))}>{s.n}</button>)}</div>}
          <fieldset className="st-seg">
            <legend>Placement</legend>
            {([['low', 'Low'], ['high', 'High'], ['corner', 'Corner']] as const).map(([v, n]) => (
              <label key={v}><input type="radio" name="place" value={v} checked={words.place === v} onChange={() => commit((q) => ({ ...q, words: { ...(q.words ?? NO_INSCRIPTION), place: v } }))} /><span>{n}</span></label>
            ))}
          </fieldset>
          <p className="st-fine">Nothing is written on a wallpaper unless you add it here. Placement keeps clear of the clock, widgets and dock. Wallpaper text stays on this device and is left out of links.</p>
        </details>
      </section>
    );
  }
  function plateSection() {
    return (
      <section className="st-sec" aria-labelledby="h-plate">
        <details className="st-more" open={p.plate.show}>
          <summary id="h-plate">Title and inscription</summary>
          <label className="st-check"><input type="checkbox" checked={p.plate.show} onChange={(e) => commit((q) => ({ ...q, plate: { ...q.plate, show: e.target.checked } }))} /> Show a title plate on the poster</label>
          <label className="st-field"><span>Title</span><input type="text" maxLength={60} value={p.plate.title} placeholder="Our first dance" onChange={(e) => commit((q) => ({ ...q, plate: { ...q.plate, title: e.target.value, show: true } }), 'title')} /></label>
          <label className="st-field"><span>Date</span><input type="text" maxLength={40} value={p.plate.date} placeholder="14 June 2025" onChange={(e) => commit((q) => ({ ...q, plate: { ...q.plate, date: e.target.value, show: true } }), 'date')} /></label>
          <label className="st-field"><span>Inscription</span><input type="text" maxLength={120} value={p.plate.inscription} placeholder="A line of your own" onChange={(e) => commit((q) => ({ ...q, plate: { ...q.plate, inscription: e.target.value, show: true } }), 'insc')} /></label>
          <p className="st-fine">Like a gallery label, the plate also names what shaped the piece. Titles and inscriptions stay on this device and are left out of links.</p>
        </details>
      </section>
    );
  }
}

function ScoreView({ s, ink, soft, accent }: { s: Score; ink: string; soft: string; accent: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!; const r = c.getBoundingClientRect();
    const k = Math.min(2, devicePixelRatio || 1);
    c.width = Math.round(r.width * k); c.height = Math.round(r.height * k);
    const ctx = c.getContext('2d')!;
    ctx.scale(k, k);
    drawScore(ctx, s, 0, 2, r.width, r.height - 4, ink, soft, accent);
  }, [s, ink, soft, accent]);
  return (
    <figure className="st-score" data-kind={s.kind}>
      <figcaption>{s.title}</figcaption>
      <canvas ref={ref} role="img" aria-label={`${s.title}. ${s.how}`} />
    </figure>
  );
}

function Slider(o: { label: string; lo: string; hi: string; value: number; min?: number; max?: number; onChange: (v: number) => void }) {
  const min = o.min ?? 0, max = o.max ?? 1;
  const pct = ((o.value - min) / (max - min)) * 100;
  return (
    <label className="st-slider">
      <span className="st-slider-top"><span>{o.label}</span><span className="st-dim" aria-hidden="true">{o.lo} – {o.hi}</span></span>
      <input type="range" min={min} max={max} step={(max - min) / 100} value={o.value} style={{ ['--v' as any]: `${pct}%` }} aria-valuetext={`${Math.round(pct)} percent, from ${o.lo.toLowerCase()} to ${o.hi.toLowerCase()}`} onChange={(e) => o.onChange(Number(e.target.value))} />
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
    const ink = getComputedStyle(c).color || '#888';
    const pk = o.decoded.peaks;
    const a = (o.seg[0] / D) * W, b = (o.seg[1] / D) * W;
    for (let i = 0; i < pk.length; i++) {
      const x = (i / pk.length) * W, h = Math.max(2, pk[i] * H * 0.9);
      ctx.fillStyle = ink; ctx.globalAlpha = x >= a && x <= b ? 0.92 : 0.25;
      ctx.fillRect(x, (H - h) / 2, Math.max(1, W / pk.length - 1), h);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = ink; ctx.lineWidth = 2;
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
