// The transformation sequence. It draws the input's own measured shape (the 96-step envelope the
// analyser produced, and the accents it found) as a single line, then lets that line unfold into the
// strands of the finished piece. Every curve comes from the input. Pure Canvas 2D, no dependencies.
// Reduced-motion visitors never reach this code (the page skips straight to the piece).

export interface Sequence {
  envelope: number[]; // 0..1, 96 steps
  accents: number[]; // 0..1 positions of detected accents
  inks: string[]; // three ink colours of the piece
  accent: string;
  dark: boolean;
  bend: number;
  movement: number;
}

const ease = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));
const seg = (t: number, a: number, b: number) => ease((t - a) / (b - a));

function at(env: number[], x: number) {
  const f = Math.min(env.length - 1, Math.max(0, x * (env.length - 1)));
  const i = Math.floor(f);
  const a = env[i], b = env[Math.min(env.length - 1, i + 1)];
  return a + (b - a) * (f - i);
}

/** Runs a loop on `canvas`: a quiet thread while waiting, then `play()` unfolds the measured line. */
export function createSequence(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  let raf = 0;
  let seq: Sequence | null = null;
  let t0 = 0;
  let live = true;
  let held = false;
  let onSettled: (() => void) | null = null;
  let announced = false;
  const DURATION = 3200;
  const WAIT_INKS = ['#E6DECD', '#A3AFB5', '#5F717D'];

  function size() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return { w, h, dpr };
  }

  function frame(now: number) {
    if (!live) return;
    const { w, h, dpr } = size();
    const s = seq;
    ctx.clearRect(0, 0, w, h);
    const t = s ? (now - t0) / DURATION : 0;
    const ink = s ? s.inks : WAIT_INKS;
    const mx = w * 0.08, span = w - 2 * mx, cy = h / 2;
    const amp = h * 0.16;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (!s) {
      ctx.strokeStyle = ink[1]; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.5 * dpr;
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const x = mx + (span * i) / 120;
        const y = cy + Math.sin(i * 0.22 + now / 600) * amp * 0.12 * Math.sin((i / 120) * Math.PI);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
      return;
    }

    const draw = seg(t, 0, 0.26); // the measured line is drawn left to right
    const split = seg(t, 0.24, 0.7); // it divides into strands
    const sweep = seg(t, 0.5, 0.92); // and the strands take the piece's gesture
    const N = 26;
    const mid = Math.floor(N / 2);
    const breathe = held ? Math.sin(now / 1400) * 0.012 : 0;
    const shown = Math.floor(120 * draw);

    for (let k = 0; k < N; k++) {
      const u = k / (N - 1) - 0.5;
      const centre = k === mid;
      ctx.strokeStyle = ink[k % 3];
      ctx.globalAlpha = (centre ? 1 : 0.15 + 0.6 * split) * (s.dark ? 0.9 : 0.8);
      ctx.lineWidth = (centre ? 2.4 : 1.1 + 0.6 * (1 - Math.abs(u))) * dpr;
      ctx.beginPath();
      for (let i = 0; i <= shown; i++) {
        const x01 = i / 120;
        const e = at(s.envelope, x01) - 0.5;
        const fan = u * h * 0.42 * split;
        const arc = -Math.sin(x01 * Math.PI) * h * 0.2 * sweep * (0.5 + 0.4 * s.bend);
        const shear = Math.sin(x01 * 5 + k * 0.7) * h * 0.02 * split * (0.4 + s.movement);
        const damp = centre ? 1 : 1 - 0.35 * split;
        const x = mx + span * x01;
        const y = cy + e * amp * 2 * damp + fan * (0.6 + 0.8 * x01 * sweep) + arc + shear + breathe * h * u;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    const marks = 1 - seg(t, 0.3, 0.55);
    if (marks > 0.01) {
      ctx.fillStyle = s.accent;
      for (const p of s.accents.slice(0, 40)) {
        if (p * 120 > shown) continue;
        const x = mx + span * p, y = cy + (at(s.envelope, p) - 0.5) * amp * 2;
        ctx.globalAlpha = marks;
        ctx.beginPath(); ctx.arc(x, y, 3.2 * dpr, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (t >= 1 && !announced) { announced = true; held = true; onSettled?.(); }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  const ro = new ResizeObserver(() => size());
  ro.observe(canvas);
  return {
    play(s: Sequence, settled: () => void) { seq = s; t0 = performance.now(); announced = false; held = false; onSettled = settled; },
    stop() { live = false; cancelAnimationFrame(raf); ro.disconnect(); },
  };
}
