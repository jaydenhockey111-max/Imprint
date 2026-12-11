// The exhibition on the landing page: one word (and a feeling), read by three mediums, rendered live with the
// Studio's own engine. Flow and Echo render in a Worker; Matter loads three.js only when this section is near.
// Nothing leaves the device. Each piece links into the Studio with its recipe, so it can be changed there.
import { toConfig, newProject, encodeRecipe, moodDefaults, type Medium, type Project } from '../engine/studio/project.ts';
import { scoresOf } from '../engine/studio/score.ts';
import { StudioWorker, Latest } from '../studio/worker-client.ts';
import { renderMatter } from '../studio/matter-view.ts';
import { drawScore } from '../studio/plate.ts';

export function mountExhibit(root: HTMLElement) {
  const input = root.querySelector<HTMLInputElement>('.ex-word')!;
  const score = root.querySelector<HTMLCanvasElement>('.ex-score')!;
  const panels = [...root.querySelectorAll<HTMLElement>('.ex-piece')];
  const moodBtns = [...root.querySelectorAll<HTMLButtonElement>('.ex-mood')];
  const status = root.querySelector<HTMLElement>('.ex-status')!;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const worker = new StudioWorker();
  let mood = 'serene';
  let started = false;
  let gen = 0;
  const lanes = new Map<string, Latest<unknown>>();

  const project = (medium: Medium): Project => {
    const p = newProject('1407-1', mood);
    return { ...p, ...moodDefaults(mood), medium, format: 'poster', personal: input.value.trim() ? { words: input.value.trim().slice(0, 24) } : {} };
  };

  const drawTheScore = () => {
    const p = project('flow');
    const s = scoresOf(p, toConfig(p).features)[0];
    const r = score.getBoundingClientRect();
    const k = Math.min(2, devicePixelRatio || 1);
    score.width = Math.round(r.width * k); score.height = Math.round(r.height * k);
    const ctx = score.getContext('2d')!;
    ctx.scale(k, k);
    drawScore(ctx, s, 0, 2, r.width, r.height - 4, '#EDE6D8', 'rgba(237,230,216,.55)', '#D2A866');
    score.setAttribute('aria-label', `${s.title}. ${s.how}`);
  };

  const render = async () => {
    const g = ++gen;
    drawTheScore();
    status.textContent = 'Drawing…';
    let done = 0;
    for (const el of panels) {
      const medium = el.dataset.medium as Medium;
      const canvas = el.querySelector('canvas')!;
      const link = el.querySelector<HTMLAnchorElement>('.ex-open')!;
      const r = canvas.getBoundingClientRect();
      const W = Math.min(720, Math.round(r.width * Math.min(2, devicePixelRatio || 1))), H = Math.round(W * 1.25);
      const p = project(medium);
      const cfg = toConfig(p);
      let lane = lanes.get(medium);
      if (!lane) lanes.set(medium, (lane = new Latest()));
      lane.request(async () => {
        const px = medium === 'matter' ? await renderMatter(cfg, W, H, 'full') : new Uint8ClampedArray((await worker.run({ type: 'render', cfg, W, H, budget: 1 })).px.buffer);
        if (g !== gen) return;
        canvas.width = W; canvas.height = H;
        canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer, 0, W * H * 4), W, H), 0, 0);
        el.dataset.live = 'true';
        if (!reduce) { el.dataset.fresh = el.dataset.fresh === 'a' ? 'b' : 'a'; }
        // the visitor's own word, opened in their own Studio, stays editable there
        link.href = `/studio/#r=${await encodeRecipe(p, { includePersonal: true })}`;
      }).catch(() => { el.dataset.unavailable = 'true'; }).finally(() => {
        if (++done === panels.length && g === gen) status.textContent = input.value.trim() ? `Drawn from “${input.value.trim()}”, on this device.` : 'Drawn from the feeling alone, on this device.';
      });
    }
  };

  let t = 0;
  const later = () => { clearTimeout(t); t = window.setTimeout(render, 260); };
  input.addEventListener('input', () => { if (started) later(); });
  moodBtns.forEach((b) => b.addEventListener('click', () => {
    mood = b.dataset.mood!;
    moodBtns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (started) render();
  }));
  // start when the section is near, so the hero loads first
  new IntersectionObserver((e, io) => {
    if (!e[0].isIntersecting) return;
    io.disconnect(); started = true;
    drawTheScore();
    // the placeholders already show "juniper"; only redraw live if the word changed before arrival
    if (input.value.trim() !== 'juniper' || mood !== 'serene') render();
    else { status.textContent = 'Type to redraw. Everything is drawn on this device.'; for (const el of panels) encodeRecipe(project(el.dataset.medium as Medium)).then((r) => { el.querySelector<HTMLAnchorElement>('.ex-open')!.href = `/studio/#r=${r}`; }); }
  }, { rootMargin: '400px 0px' }).observe(root);
  addEventListener('resize', () => started && drawTheScore(), { passive: true });
}
