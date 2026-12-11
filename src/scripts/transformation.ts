// The signature transformation: recording -> waveform -> spectral features -> flow structures -> artwork -> framed object.
// Every particle is a moment of the recording and keeps its time position through each stage, so what you see
// travelling is the data actually used: the waveform's peaks, the spectrogram's cells, the artwork's own lines.
import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import peaks from '../data/peaks.json';
import { FEATURES } from './art.ts';
import { makeConfig, withAspect } from '../render/artwork.ts';
import { generateFlow, type FlowScene } from '../engine/families/flow.ts';
import { drawFlow } from '../render/canvas2d.ts';
import { getPalette, hexToRgb } from '../engine/palettes.ts';
import { createRng } from '../engine/prng.ts';
import { SPECTRO_TIME, BAND_COUNT } from '../engine/features/analyze.ts';

gsap.registerPlugin(ScrollTrigger);

export interface TransformOptions { recording: string; seed: string; palette: string }

const ART_ASPECT = 0.8; // 4:5 print
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));

/** Build the three particle keyframes in art-box units (u right, v down, both 0..1). */
export function buildKeyframes(opts: TransformOptions, N: number) {
  const f = FEATURES[opts.recording];
  const pk = (peaks as Record<string, number[]>)[opts.recording];
  const pal = getPalette(opts.palette);
  const cfg = withAspect(makeConfig('flow', f, opts.seed, opts.palette), ART_ASPECT);
  const scene = generateFlow(cfg, ART_ASPECT);
  const rng = createRng('transform/' + opts.recording + '/' + opts.seed);

  // Flatten the artwork's line points with their colours, sorted by x so time maps to the horizontal axis
  const pts: { x: number; y: number; c: string }[] = [];
  for (const l of scene.lines) for (let i = 0; i < l.pts.length; i += 6) pts.push({ x: l.pts[i] / scene.w, y: l.pts[i + 1] / scene.h, c: l.color });
  pts.sort((a, b) => a.x - b.x);

  const P0 = new Float32Array(N * 2), P1 = new Float32Array(N * 2), P2 = new Float32Array(N * 2);
  const S0 = new Float32Array(N), S1 = new Float32Array(N), S2 = new Float32Array(N);
  const C0 = new Float32Array(N * 3), C2 = new Float32Array(N * 3);
  const paper = hexToRgb(pal.dark ? pal.inks[0] : pal.inks[0]).map((v) => v / 255);
  for (let i = 0; i < N; i++) {
    const t = (i + rng()) / N;
    // 0. waveform: fill between -peak and +peak at this moment
    const pv = pk[Math.min(pk.length - 1, Math.floor(t * pk.length))];
    const r = rng() * 2 - 1;
    P0[i * 2] = 0.04 + 0.92 * t; P0[i * 2 + 1] = 0.5 + r * Math.max(0.004, pv) * 0.42;
    S0[i] = 1.6 + 1.2 * rng();
    // 1. spectrogram: column at this moment, band picked by its share of the energy
    const col = Math.min(SPECTRO_TIME - 1, Math.floor(t * SPECTRO_TIME));
    const row = f.spectro[col];
    let tot = 0;
    for (const e of row) tot += e * e;
    let pick = rng() * tot, b = 0;
    for (; b < BAND_COUNT - 1; b++) { pick -= row[b] * row[b]; if (pick <= 0) break; }
    P1[i * 2] = 0.06 + 0.88 * ((col + 0.5) / SPECTRO_TIME) + (rng() - 0.5) * 0.004;
    P1[i * 2 + 1] = 0.2 + 0.6 * (1 - (b + 0.5) / BAND_COUNT) + (rng() - 0.5) * 0.012;
    S1[i] = 1.2 + 3.2 * row[b];
    // 2. the artwork's own line points, matched by horizontal rank (time)
    const q = pts[Math.min(pts.length - 1, Math.floor(t * pts.length))] ?? { x: t, y: 0.5, c: pal.inks[0] };
    P2[i * 2] = q.x; P2[i * 2 + 1] = q.y;
    S2[i] = 1.6;
    const c = hexToRgb(q.c).map((v) => v / 255);
    C0[i * 3] = paper[0]; C0[i * 3 + 1] = paper[1]; C0[i * 3 + 2] = paper[2];
    C2[i * 3] = c[0]; C2[i * 3 + 1] = c[1]; C2[i * 3 + 2] = c[2];
  }
  return { P0, P1, P2, S0, S1, S2, C0, C2, scene, cfg, pal };
}

export function mountTransformation(root: HTMLElement) {
  const opts: TransformOptions = { recording: root.dataset.recording || 'voice', seed: root.dataset.seed || '12', palette: root.dataset.palette || 'nocturne' };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).get('motion') === 'reduce';
  const stage = root.querySelector<HTMLElement>('.tf-stage')!;
  const box = root.querySelector<HTMLElement>('.tf-box')!;
  const artCanvas = root.querySelector<HTMLCanvasElement>('.tf-art')!;
  const glCanvas = root.querySelector<HTMLCanvasElement>('.tf-gl')!;
  const steps = [...root.querySelectorAll<HTMLElement>('.tf-step')];
  const bar = root.querySelector<HTMLElement>('.tf-progress i');

  let webgl = true;
  try { const t = document.createElement('canvas'); webgl = !!t.getContext('webgl2'); } catch { webgl = false; }
  if (reduce || !webgl) { root.classList.add('tf-static'); renderStatic(root, opts); return; }

  const mobile = window.matchMedia('(max-width: 760px)').matches;
  const N = mobile ? 3500 : 9000;
  const K = buildKeyframes(opts, N);
  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
  const pr = Math.min(mobile ? 1.5 : 2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(pr);
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1);
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3), size = new Float32Array(N), col = new Float32Array(N * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false,
    uniforms: { uPr: { value: pr }, uAlpha: { value: 1 } },
    vertexShader: `attribute float aSize; attribute vec3 aColor; varying vec3 vC; uniform float uPr;
      void main(){ vC = aColor; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_PointSize = aSize * uPr; }`,
    fragmentShader: `varying vec3 vC; uniform float uAlpha;
      void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; float a = smoothstep(0.5, 0.32, r) * uAlpha; gl_FragColor = vec4(vC, a); }`,
  });
  scene.add(new THREE.Points(geo, mat));

  let W = 0, H = 0, bx = 0, by = 0, bw = 0, bh = 0;
  const layout = () => {
    const r = stage.getBoundingClientRect();
    W = r.width; H = r.height;
    renderer.setSize(W, H, false);
    cam.right = W; cam.bottom = H; cam.updateProjectionMatrix();
    const b = box.getBoundingClientRect();
    bx = b.left - r.left; by = b.top - r.top; bw = b.width; bh = b.height;
    artCanvas.width = Math.round(bw * pr); artCanvas.height = Math.round(bh * pr);
    lastArt = -1;
  };
  let lastArt = -1;
  const ctx = artCanvas.getContext('2d')!;
  const drawArt = (p: number) => {
    const q = Math.round(p * 120) / 120;
    if (q === lastArt) return;
    lastArt = q;
    ctx.clearRect(0, 0, artCanvas.width, artCanvas.height);
    if (q <= 0) return;
    drawFlow(ctx, K.scene, artCanvas.width / K.scene.w, { progress: q });
  };

  const render = (p: number) => {
    // stage weights
    const a = ease(seg(p, 0.02, 0.12)); // waveform grows from a flat line
    const m01g = seg(p, 0.18, 0.36);
    const m12g = seg(p, 0.4, 0.62);
    const art = seg(p, 0.6, 0.8);
    const fade = 1 - seg(p, 0.66, 0.82);
    for (let i = 0; i < N; i++) {
      // stagger by moment: earlier moments move first, so each change sweeps across like the recording playing
      const ti = i / N;
      const m01 = ease(clamp01(m01g * 1.7 - ti * 0.7));
      const m12 = ease(clamp01(m12g * 1.7 - ti * 0.7));
      let u = K.P0[i * 2], v = 0.5 + (K.P0[i * 2 + 1] - 0.5) * a;
      let s = K.S0[i];
      if (m01 > 0) { u += (K.P1[i * 2] - u) * m01; v += (K.P1[i * 2 + 1] - v) * m01; s += (K.S1[i] - s) * m01; }
      if (m12 > 0) {
        // a gentle curl on the way so particles travel like a current rather than straight lines
        const swirl = Math.sin(m12 * Math.PI) * 0.03 * Math.sin(i * 1.7);
        u += (K.P2[i * 2] - u) * m12 + swirl; v += (K.P2[i * 2 + 1] - v) * m12 - swirl;
        s += (K.S2[i] - s) * m12;
      }
      pos[i * 3] = bx + u * bw; pos[i * 3 + 1] = by + v * bh; pos[i * 3 + 2] = 0;
      size[i] = s * (mobile ? 0.9 : 1);
      for (let k = 0; k < 3; k++) col[i * 3 + k] = K.C0[i * 3 + k] + (K.C2[i * 3 + k] - K.C0[i * 3 + k]) * m12;
    }
    mat.uniforms.uAlpha.value = fade * (0.35 + 0.65 * Math.max(a, 0.2));
    geo.attributes.position.needsUpdate = true; geo.attributes.aSize.needsUpdate = true; geo.attributes.aColor.needsUpdate = true;
    renderer.render(scene, cam);
    drawArt(art);
    root.style.setProperty('--tf-frame', String(ease(seg(p, 0.8, 0.95))));
    root.style.setProperty('--tf-art', String(art));
    const idx = p < 0.17 ? 0 : p < 0.38 ? 1 : p < 0.6 ? 2 : p < 0.8 ? 3 : 4;
    steps.forEach((s, k) => s.toggleAttribute('data-active', k === idx));
    if (bar) bar.style.transform = `scaleX(${p})`;
  };

  layout();
  let current = 0;
  const st = ScrollTrigger.create({
    trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.5,
    onUpdate: (self) => { current = self.progress; render(current); },
    onRefresh: () => { layout(); render(current); },
  });
  render(0);
  // Pause the renderer when the section is offscreen; dispose on context loss gracefully
  glCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); root.classList.add('tf-static'); renderStatic(root, opts); st.kill(); });
  return () => { st.kill(); geo.dispose(); mat.dispose(); renderer.dispose(); };
}

/** Reduced motion, no WebGL, or context loss: five still frames drawn from the same data. */
export function renderStatic(root: HTMLElement, opts: TransformOptions) {
  const holder = root.querySelector<HTMLElement>('.tf-stills');
  if (!holder || holder.dataset.done) return;
  holder.dataset.done = '1';
  const K = buildKeyframes(opts, 4000);
  const canv = [...holder.querySelectorAll<HTMLCanvasElement>('canvas')];
  const dprv = Math.min(2, window.devicePixelRatio || 1);
  canv.forEach((c, k) => {
    const r = c.getBoundingClientRect();
    c.width = Math.round(r.width * dprv); c.height = Math.round(r.height * dprv);
    const g = c.getContext('2d')!;
    g.fillStyle = K.pal.ground; g.fillRect(0, 0, c.width, c.height);
    if (k >= 3) { drawFlow(g, K.scene, c.width / K.scene.w); return; }
    const P = [K.P0, K.P1, K.P2][k], S = [K.S0, K.S1, K.S2][k];
    for (let i = 0; i < 4000; i++) {
      const cc = k === 2 ? K.C2 : K.C0;
      g.fillStyle = `rgb(${cc[i * 3] * 255},${cc[i * 3 + 1] * 255},${cc[i * 3 + 2] * 255})`;
      g.globalAlpha = 0.85;
      g.beginPath();
      g.arc(P[i * 2] * c.width, P[i * 2 + 1] * c.height, Math.max(0.6, S[i] * 0.5 * dprv), 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  });
}
