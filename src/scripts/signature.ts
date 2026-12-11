// Signature transformation (Phase 1.5): recording → waveform → gesture → spectral current → ink → framed artifact.
// One continuous scene. Every particle is one moment of the recording and keeps it all the way through:
// its x on the waveform is its time; on the gesture it sits at that time along the curve; in the current it
// sits at its pitch band; when the ink front (the recording's playhead) passes its moment, it becomes ink.
// The ink front is real: a time map built from where each strand of the artwork was seeded.
import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import peaks from '../data/peaks.json';
import { FEATURES } from './art.ts';
import { makeConfig, withAspect } from '../render/artwork.ts';
import { renderFlow } from './flow-client.ts';

gsap.registerPlugin(ScrollTrigger);

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ART_ASPECT = 0.8;

interface Data {
  img: ImageData; mids: Float32Array; mcol: Float32Array; mt: Float32Array;
  timemap: Float32Array; tmW: number; tmH: number; spine: Float32Array; half: Float32Array;
  ground: [number, number, number]; stats: { strands: number; points: number; vortices: number };
}

export async function mountSignature(root: HTMLElement) {
  const rec = root.dataset.recording || 'voice', seed = root.dataset.seed || '12', palette = root.dataset.palette || 'nocturne';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).get('motion') === 'reduce';
  let webgl = false;
  try { webgl = !!document.createElement('canvas').getContext('webgl2'); } catch { webgl = false; }
  const mobile = matchMedia('(max-width: 760px)').matches;
  const N = mobile ? 4500 : 11000;
  const f = FEATURES[rec];
  const cfg = withAspect(makeConfig('flow', f, seed, palette, {}), ART_ASPECT);
  const artW = mobile ? 720 : 1040, artH = Math.round(artW / ART_ASPECT);
  const d: Data = await renderFlow(cfg, artW, artH, { extras: { mids: N, tmW: 96, tmH: 120 } });
  fillFacts(root, d, f);
  if (reduce || !webgl) { root.classList.add('sg-static'); drawStills(root, d, rec); return; }
  root.classList.add('sg-live');
  return runLive(root, d, rec, Math.min(N, d.mt.length), mobile);
}

function fillFacts(root: HTMLElement, d: Data, f: (typeof FEATURES)[string]) {
  const set = (k: string, v: string) => root.querySelectorAll<HTMLElement>(`[data-fact="${k}"]`).forEach((e) => (e.textContent = v));
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  set('duration', fmt(f.duration));
  set('onsets', String(f.onsets.length));
  set('strands', d.stats.strands.toLocaleString('en-US'));
  set('points', (d.stats.points / 1e6).toFixed(1) + ' million');
  let pk = 0, pi = 0; f.envelope.forEach((v, i) => { if (v > pk) { pk = v; pi = i; } });
  set('peak', fmt((pi / (f.envelope.length - 1)) * f.duration));
}

function boxRect(W: number, H: number, mobile: boolean, framed: number) {
  // the artwork box: large and unframed while it forms, then the camera pulls back to a framed print
  let bh: number, bw: number, cx: number, cy: number;
  if (mobile) { bw = W * 0.92; bh = bw / ART_ASPECT; if (bh > H * 0.62) { bh = H * 0.62; bw = bh * ART_ASPECT; } cx = W / 2; cy = H * 0.06 + bh / 2; }
  else { bh = H * 0.9; bw = bh * ART_ASPECT; cx = W * 0.63; cy = H / 2; }
  const k = lerp(1, mobile ? 0.8 : 0.7, framed);
  cx = lerp(cx, mobile ? W / 2 : W * 0.62, framed);
  return { x: cx - (bw * k) / 2, y: cy - (bh * k) / 2, w: bw * k, h: bh * k };
}

function runLive(root: HTMLElement, d: Data, rec: string, N: number, mobile: boolean) {
  const stage = root.querySelector<HTMLElement>('.sg-stage')!;
  const glCanvas = root.querySelector<HTMLCanvasElement>('.sg-gl')!;
  const frame = root.querySelector<HTMLElement>('.sg-frame')!;
  const steps = [...root.querySelectorAll<HTMLElement>('.sg-step')];
  const bar = root.querySelector<HTMLElement>('.sg-progress i');
  const pk = (peaks as Record<string, number[]>)[rec];
  const peakAt = (t: number) => pk[Math.min(pk.length - 1, Math.max(0, Math.floor(t * pk.length)))];

  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  // A GPU that rejects a shader would leave an empty stage: show the stills instead.
  let toStatic = () => {};
  renderer.debug.onShaderError = () => { queueMicrotask(() => toStatic()); };
  const pr = Math.min(mobile ? 1.5 : 2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(pr);
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(0, 1, 0, 1, -10, 10);

  // --- the artwork plane, revealed by the ink front
  const artTex = new THREE.DataTexture(d.img.data, d.img.width, d.img.height, THREE.RGBAFormat, THREE.UnsignedByteType);
  artTex.colorSpace = THREE.NoColorSpace; artTex.flipY = false;
  artTex.generateMipmaps = true; artTex.minFilter = THREE.LinearMipmapLinearFilter; artTex.magFilter = THREE.LinearFilter; artTex.needsUpdate = true;
  const tm8 = new Uint8Array(d.tmW * d.tmH);
  for (let i = 0; i < tm8.length; i++) tm8[i] = Math.round(clamp01(d.timemap[i]) * 255);
  const tmTex = new THREE.DataTexture(tm8, d.tmW, d.tmH, THREE.RedFormat, THREE.UnsignedByteType);
  tmTex.magFilter = THREE.LinearFilter; tmTex.minFilter = THREE.LinearFilter; tmTex.needsUpdate = true;
  const artMat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, side: THREE.DoubleSide,
    uniforms: { uArt: { value: artTex }, uTime: { value: tmTex }, uProg: { value: 0 }, uGround: { value: new THREE.Vector3(...d.ground) }, uShow: { value: 0 }, uGlow: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D uArt; uniform sampler2D uTime; uniform float uProg; uniform vec3 uGround; uniform float uShow; uniform float uGlow;
      void main(){
        vec3 art = texture2D(uArt, vUv).rgb;
        float tm = texture2D(uTime, vUv).r;
        float a = smoothstep(tm - 0.015, tm + 0.035, uProg);
        float ink = clamp(length(art - uGround) * 2.2, 0.0, 1.0);
        float front = exp(-pow((uProg - tm - 0.02) / 0.03, 2.0)) * uGlow * ink;
        vec3 c = mix(uGround, art, a) + front * vec3(1.0, 0.86, 0.62) * 0.55;
        gl_FragColor = vec4(c, uShow);
      }`,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), artMat);
  plane.frustumCulled = false;
  scene.add(plane);

  // --- particles: one per moment
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3), size = new Float32Array(N), col = new Float32Array(N * 4);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 4));
  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { uPr: { value: pr } },
    vertexShader: `attribute float aSize; attribute vec4 aColor; varying vec4 vC; uniform float uPr;
      void main(){ vC = aColor; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_PointSize = aSize * uPr; }`,
    fragmentShader: `varying vec4 vC; void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q); float a = smoothstep(0.5, 0.0, r); gl_FragColor = vec4(vC.rgb * a * vC.a, a * vC.a); }`,
  });
  const points = new THREE.Points(geo, pMat);
  points.frustumCulled = false;
  scene.add(points);

  // per-particle constants
  const T = d.mt; // time of each particle's strand (sorted)
  const side = new Float32Array(N), jit = new Float32Array(N);
  let s = 1234567;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < N; i++) { side[i] = rnd() * 2 - 1; jit[i] = rnd(); }
  const NS = d.spine.length / 2;

  let W = 0, H = 0;
  const layout = () => {
    const r = stage.getBoundingClientRect();
    W = r.width; H = r.height;
    renderer.setSize(W, H, false);
    cam.right = W; cam.bottom = H; cam.updateProjectionMatrix();
  };

  const warm = [0.93, 0.9, 0.84];
  const render = (p: number) => {
    const grow = ease(seg(p, 0.01, 0.1));
    const mAB = seg(p, 0.12, 0.3), mBC = seg(p, 0.32, 0.48);
    const reveal = seg(p, 0.48, 0.76);
    const framed = ease(seg(p, 0.8, 0.96));
    const b = boxRect(W, H, mobile, framed);
    plane.position.set(b.x + b.w / 2, b.y + b.h / 2, 0);
    plane.scale.set(b.w, b.h, 1);
    artMat.uniforms.uProg.value = reveal * 1.08 - 0.02;
    artMat.uniforms.uShow.value = seg(p, 0.44, 0.5);
    artMat.uniforms.uGlow.value = 1 - seg(p, 0.74, 0.8);
    const amp = (mobile ? 0.16 : 0.2) * H;
    for (let i = 0; i < N; i++) {
      const t = T[i];
      // A: the waveform across the whole screen; this particle at its moment, inside the peak
      const ax = mobile ? W * (0.05 + 0.9 * t) : W * (0.4 + 0.56 * t), ay = H * (mobile ? 0.34 : 0.5) + side[i] * peakAt(t) * amp * grow;
      // B: the same waveform bent onto the gesture the artwork will follow
      const si = Math.min(NS - 2, Math.floor(t * (NS - 1)));
      const sx = d.spine[si * 2], sy = d.spine[si * 2 + 1];
      const tx = (d.spine[si * 2 + 2] - sx) * b.w, ty = (d.spine[si * 2 + 3] - sy) * b.h;
      const tl = Math.hypot(tx, ty) || 1;
      const nx = -ty / tl, ny = tx / tl;
      const off = side[i] * peakAt(t) * d.half[si] * b.h * 2.4;
      const bx = b.x + sx * b.w + nx * off, by = b.y + sy * b.h + ny * off;
      // C: where the artwork's strand for this moment was seeded (its pitch band across the current)
      const cx = b.x + d.mids[i * 2] * b.w, cy = b.y + d.mids[i * 2 + 1] * b.h;
      // stagger every change by time, so it sweeps through like playback
      const kAB = ease(clamp01(mAB * 1.6 - t * 0.6)), kBC = ease(clamp01(mBC * 1.6 - t * 0.6));
      let x = lerp(ax, bx, kAB), y = lerp(ay, by, kAB);
      x = lerp(x, cx, kBC); y = lerp(y, cy, kBC);
      // a little lift mid-flight, so moments travel like a current and not in straight lines
      const lift = Math.sin(kAB * Math.PI) * 18 * (jit[i] - 0.5) + Math.sin(kBC * Math.PI) * 14 * (jit[i] - 0.5);
      pos[i * 3] = x + lift; pos[i * 3 + 1] = y - lift; pos[i * 3 + 2] = 0;
      const absorbed = clamp01((reveal * 1.08 - 0.02 - t) / 0.04);
      size[i] = (mobile ? 1.9 : 2.3) * (1 + 0.8 * (1 - kBC) * peakAt(t)) * (1 - 0.5 * absorbed);
      const c0 = warm, cc = [d.mcol[i * 3], d.mcol[i * 3 + 1], d.mcol[i * 3 + 2]];
      for (let k = 0; k < 3; k++) col[i * 4 + k] = lerp(c0[k], cc[k], kBC);
      col[i * 4 + 3] = (0.25 + 0.55 * Math.max(grow, 0.15) + 0.3 * kBC) * (1 - absorbed) * (1 - framed);
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.aSize.needsUpdate = true; geo.attributes.aColor.needsUpdate = true;
    renderer.render(scene, cam);
    // the wall: night becomes paper as the camera pulls back
    root.style.setProperty('--sg-paper', framed.toFixed(3));
    frame.style.opacity = String(framed);
    root.classList.toggle('sg-on-paper', framed > 0.45);
    const pad = 0.055 * b.w * framed;
    frame.style.transform = `translate(${b.x - pad}px, ${b.y - pad}px)`;
    frame.style.width = `${b.w + pad * 2}px`; frame.style.height = `${b.h + pad * 2}px`;
    const idx = p < 0.11 ? 0 : p < 0.31 ? 1 : p < 0.48 ? 2 : p < 0.79 ? 3 : 4;
    steps.forEach((el, k) => el.toggleAttribute('data-active', k === idx));
    if (bar) bar.style.transform = `scaleX(${p})`;
  };

  layout();
  let current = 0, visible = true;
  const st = ScrollTrigger.create({
    trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.6,
    onUpdate: (self) => { current = self.progress; if (visible) render(current); },
    onRefresh: () => { layout(); render(current); },
  });
  const io = new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) render(current); });
  io.observe(root);
  let gone = false;
  toStatic = () => { if (gone) return; gone = true; st.kill(); io.disconnect(); root.classList.remove('sg-live'); root.classList.add('sg-static'); drawStills(root, d, rec); };
  render(0);
  glCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); toStatic(); });
  return () => { st.kill(); io.disconnect(); geo.dispose(); pMat.dispose(); artMat.dispose(); artTex.dispose(); tmTex.dispose(); renderer.dispose(); };
}

/** Reduced motion, no WebGL, or a lost context: five stills drawn from the same data. */
export function drawStills(root: HTMLElement, d: Data, rec: string) {
  const holder = root.querySelector<HTMLElement>('.sg-stills');
  if (!holder || holder.dataset.done) return;
  holder.dataset.done = '1';
  const pk = (peaks as Record<string, number[]>)[rec];
  const peakAt = (t: number) => pk[Math.min(pk.length - 1, Math.floor(t * pk.length))];
  const art = document.createElement('canvas');
  art.width = d.img.width; art.height = d.img.height;
  art.getContext('2d')!.putImageData(d.img, 0, 0);
  const g = `rgb(${d.ground.map((v) => Math.round(v * 255)).join(',')})`;
  const NS = d.spine.length / 2;
  [...holder.querySelectorAll<HTMLCanvasElement>('canvas')].forEach((c, k) => {
    const r = c.getBoundingClientRect();
    const dp = Math.min(2, devicePixelRatio || 1);
    c.width = Math.round(r.width * dp); c.height = Math.round(r.height * dp);
    const x = c.getContext('2d')!;
    x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    if (k >= 3) { x.drawImage(art, 0, 0, c.width, c.height); return; }
    x.fillStyle = 'rgba(237,230,216,0.55)';
    const n = Math.min(4000, d.mt.length);
    for (let j = 0; j < n; j++) {
      const i = Math.floor((j / n) * d.mt.length), t = d.mt[i];
      const sd = ((j * 7919) % 1000) / 500 - 1;
      let px: number, py: number;
      if (k === 0) { px = (0.05 + 0.9 * t) * c.width; py = c.height * (0.5 + sd * peakAt(t) * 0.3); }
      else if (k === 1) {
        const si = Math.min(NS - 2, Math.floor(t * (NS - 1)));
        const tx = (d.spine[si * 2 + 2] - d.spine[si * 2]) * c.width, ty = (d.spine[si * 2 + 3] - d.spine[si * 2 + 1]) * c.height;
        const tl = Math.hypot(tx, ty) || 1;
        const off = sd * peakAt(t) * d.half[si] * c.height * 2.4;
        px = d.spine[si * 2] * c.width - (ty / tl) * off; py = d.spine[si * 2 + 1] * c.height + (tx / tl) * off;
      } else { px = d.mids[i * 2] * c.width; py = d.mids[i * 2 + 1] * c.height; x.fillStyle = `rgba(${Math.round(d.mcol[i * 3] * 255)},${Math.round(d.mcol[i * 3 + 1] * 255)},${Math.round(d.mcol[i * 3 + 2] * 255)},0.7)`; }
      x.fillRect(px, py, 1.6 * dp, 1.6 * dp);
    }
  });
}
