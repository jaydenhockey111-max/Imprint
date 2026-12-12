import { corpus, fixture, type Sample } from '../data/universal-corpus.ts';
import { artworkId } from '../engine/config.ts';
import { projectFor, type Role } from '../engine/inputs/mix.ts';
import { MOODS } from '../engine/studio/moods.ts';
import { newProject, toConfig, type Medium, type Project } from '../engine/studio/project.ts';
import { exportMatter, renderMatter } from '../studio/matter-view.ts';
import { analyzeInput } from '../studio/universal.ts';
import { StudioWorker } from '../studio/worker-client.ts';

const worker = new StudioWorker();
export async function measure(sample: Sample, signal?: AbortSignal, progress?: (p: number) => void) {
  if (sample.kind === 'mood') throw new Error('Compare composed moods separately.');
  return analyzeInput(sample.kind, await fixture(sample, signal), signal, progress);
}

export function poster(p: Project): Project {
  return { ...p, format: 'poster', branding: false };
}

async function project(ids: string[], roles?: Role[]) {
  if (!ids.length || ids.length > 4) throw new Error('Select one to four examples.');
  const signals = [];
  for (const id of ids) {
    const sample = corpus.find((x) => x.id === id);
    if (!sample) throw new Error('Unknown example.');
    if (sample.kind === 'mood' && ids.length === 1) return poster(newProject('1407', MOODS[sample.index].id));
    signals.push(await measure(sample));
  }
  return poster(projectFor(signals, roles));
}

async function render(p: Project, medium: Medium, W = 320, H = 400) {
  const config = toConfig({ ...p, medium });
  const px =
    medium === 'matter'
      ? await renderMatter(config, W, H, 'full')
      : (await worker.run({ type: 'render', cfg: config, W, H })).px;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.getContext('2d')!.putImageData(new ImageData(px, W, H), 0, 0);
  return { canvas, config, id: artworkId(config) };
}

// Image only. The source kinds are public provenance. Never include the source title or features.
async function png(p: Project, medium: Medium, W = 1600, H = 2000, progress?: (p: number) => void): Promise<Blob> {
  const cfg = toConfig({ ...p, medium });
  const source = cfg.source;
  const kinds = source?.kind === 'input' ? source.parts.map((part) => part.type) : ['composed'];
  const meta = {
    Software: 'Imprint',
    Source: kinds.map((k) => (k === 'file' ? 'Digital fingerprint · no meaning read' : k)).join(' + '),
  };
  if (medium === 'matter') return exportMatter(cfg, W, H, { ppi: 300, text: meta, onProgress: progress });
  return (await worker.run({ type: 'export', cfg, W, H, overlays: [], ppi: 300, meta }, progress)).blob;
}

// Test seam for the local review scripts. It holds no user selections or uploaded content.
export const lab = { corpus, fixture, project, render, png, analyze: analyzeInput, projectFor };
Object.assign(window, { lab });
