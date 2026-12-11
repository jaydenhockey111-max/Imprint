// Canvas2D adapter for FLOW and ECHO scenes. Scenes are in units; `scale` maps units to pixels.
import type { FlowScene } from '../engine/families/flow.ts';
import type { EchoScene } from '../engine/families/echo.ts';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function drawFlow(ctx: Ctx, scene: FlowScene, scale: number, opts: { progress?: number } = {}) {
  const prog = opts.progress ?? 1;
  ctx.save();
  ctx.fillStyle = scene.ground;
  ctx.fillRect(0, 0, scene.w * scale, scene.h * scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const minHw = 0.18 / scale; // never thinner than ~0.36px
  for (const l of scene.lines) {
    const n = l.pts.length / 2;
    const m = prog >= 1 ? n : Math.max(0, Math.floor(n * prog));
    if (m < 2) continue;
    ctx.fillStyle = l.color;
    ctx.beginPath();
    // left edge forward, right edge backward
    for (let i = 0; i < m; i++) {
      const [nx, ny] = normalAt(l.pts, i, n);
      const hw = Math.max(minHw, l.hw[i]);
      const x = (l.pts[i * 2] + nx * hw) * scale, y = (l.pts[i * 2 + 1] + ny * hw) * scale;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let i = m - 1; i >= 0; i--) {
      const [nx, ny] = normalAt(l.pts, i, n);
      const hw = Math.max(minHw, l.hw[i]);
      ctx.lineTo((l.pts[i * 2] - nx * hw) * scale, (l.pts[i * 2 + 1] - ny * hw) * scale);
    }
    ctx.closePath();
    ctx.fill();
  }
  if (scene.trace && prog >= 1) {
    ctx.strokeStyle = scene.trace.color;
    ctx.lineWidth = Math.max(0.6, scene.trace.width * scale);
    for (const path of [scene.trace.upper, scene.trace.lower]) {
      ctx.beginPath();
      for (let i = 0; i < path.length; i += 2) {
        const x = path[i] * scale, y = path[i + 1] * scale;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

function normalAt(p: Float32Array, i: number, n: number): [number, number] {
  const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
  const dx = p[b * 2] - p[a * 2], dy = p[b * 2 + 1] - p[a * 2 + 1];
  const m = Math.hypot(dx, dy) || 1;
  return [-dy / m, dx / m];
}

export function drawEcho(ctx: Ctx, scene: EchoScene, scale: number, opts: { progress?: number } = {}) {
  const prog = opts.progress ?? 1;
  ctx.save();
  ctx.fillStyle = scene.ground;
  ctx.fillRect(0, 0, scene.w * scale, scene.h * scale);
  ctx.lineCap = 'round';
  for (const a of scene.arcs) {
    if (a.t > prog) continue;
    ctx.strokeStyle = a.color;
    ctx.globalAlpha = a.alpha;
    ctx.lineWidth = Math.max(0.5, a.width * scale);
    ctx.beginPath();
    if (a.kind === 'arc') ctx.arc(a.cx * scale, a.cy * scale, a.r * scale, a.a0, a.a1);
    else { ctx.moveTo(a.cx * scale, a.cy * scale); ctx.lineTo(a.r * scale, a.a0 * scale); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // dots grouped by color to limit state changes
  const byColor = new Map<string, number[]>();
  for (let i = 0; i < scene.dots.length; i += 4) {
    if (scene.dotT[i / 4] > prog) continue;
    const key = scene.dotColor[scene.dotColorIdx[i / 4]] + '|' + scene.dots[i + 3];
    let arr = byColor.get(key);
    if (!arr) byColor.set(key, (arr = []));
    arr.push(scene.dots[i], scene.dots[i + 1], scene.dots[i + 2]);
  }
  for (const [key, arr] of byColor) {
    const [c, style] = key.split('|');
    const open = style === '1';
    ctx.fillStyle = c; ctx.strokeStyle = c;
    for (let i = 0; i < arr.length; i += 3) {
      const r = Math.max(0.35, arr[i + 2] * scale);
      if (open) {
        ctx.lineWidth = Math.max(0.5, r * 0.32);
        ctx.beginPath();
        ctx.arc(arr[i] * scale, arr[i + 1] * scale, r * 0.84, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (open) continue;
    ctx.beginPath();
    for (let i = 0; i < arr.length; i += 3) {
      const r = Math.max(0.35, arr[i + 2] * scale);
      ctx.moveTo(arr[i] * scale + r, arr[i + 1] * scale);
      ctx.arc(arr[i] * scale, arr[i + 1] * scale, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  if (scene.trace && prog >= 1) {
    ctx.strokeStyle = scene.trace.color;
    ctx.lineWidth = Math.max(0.6, scene.trace.width * scale);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const p = scene.trace.path;
    for (let i = 0; i < p.length; i += 2) {
      if (i === 0) ctx.moveTo(p[i] * scale, p[i + 1] * scale); else ctx.lineTo(p[i] * scale, p[i + 1] * scale);
    }
    if (scene.trace.closed) ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}
