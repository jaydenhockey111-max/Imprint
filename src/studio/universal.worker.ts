import { AnalysisError, analyzeSamples } from '../engine/features/analyze.ts';
import { HEADER_BYTES, imageHeader, magic, MAX_DATA_BYTES, MAX_IMAGE_BYTES } from '../engine/inputs/detect.ts';
import { InputError } from '../engine/inputs/errors.ts';
import { imageStats } from '../engine/inputs/image-stats.ts';
import { text } from '../engine/inputs/text.ts';
import { data } from '../engine/inputs/data.ts';
import { fingerprint } from '../engine/inputs/fingerprint.ts';
import { mapInput } from '../engine/inputs/mapping.ts';

export type InputJob = { kind: 'analyze-input'; warnings: string[] } & (
  | { mode: 'image' | 'file'; value: Blob }
  | { mode: 'text' | 'data'; value: string | Blob }
  | { mode: 'audio'; samples: Float32Array; rate: number }
);

async function image(file: Blob) {
  if (file.size > MAX_IMAGE_BYTES) throw new InputError('too-large', 'Choose an image up to 40 MB.');
  const header = new Uint8Array(await file.slice(0, HEADER_BYTES).arrayBuffer());
  const { width, height } = imageHeader(header);
  const tag = magic(header);
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') {
    throw new InputError('unsupported', 'This browser cannot sample images locally. Try a digital fingerprint.');
  }
  // Normalise the media type instead of trusting an uploaded MIME declaration.
  const bitmap = await createImageBitmap(file.slice(0, file.size, 'image/' + tag));
  try {
    // The decoder may apply a quarter turn to a camera photograph.
    if (bitmap.width * bitmap.height !== width * height)
      throw new InputError('corrupt', 'Inconsistent image size.');
    const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale)),
      h = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = new OffscreenCanvas(w, h).getContext('2d');
    if (!ctx) throw new InputError('unsupported', 'This browser cannot sample images. Try a digital fingerprint.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, w, h);
    const stats = imageStats(ctx.getImageData(0, 0, w, h).data, w, h);
    if (tag === 'gif' || tag === 'webp' || tag === 'png')
      stats.warnings.push('For animations only the first frame is read.');
    return stats;
  } finally {
    bitmap.close();
  }
}

const progress = (p: number) => self.postMessage({ kind: 'progress', p });

async function analyze(job: InputJob) {
  progress(0.1);
  switch (job.mode) {
    case 'text':
      // Four bytes per UTF-16 unit plus room to detect truncation.
      return mapInput(
        'text',
        text(typeof job.value === 'string' ? job.value : await job.value.slice(0, 4_000_008).text())
      );
    case 'data':
      if (
        (typeof job.value === 'string' ? new TextEncoder().encode(job.value).length : job.value.size) >
        MAX_DATA_BYTES
      ) {
        throw new InputError('too-large', 'Use a data file up to 20 MB.');
      }
      return mapInput('data', data(typeof job.value === 'string' ? job.value : await job.value.text()));
    case 'audio':
      return mapInput('audio', {
        drive: analyzeSamples(job.samples, job.rate, { onProgress: (p) => progress(0.1 + 0.85 * p) }),
        warnings: [],
      });
    case 'image':
      return mapInput('image', await image(job.value));
    case 'file':
      return mapInput('file', await fingerprint(job.value, undefined, (p) => progress(0.1 + 0.85 * p)));
  }
}

self.onmessage = async ({ data: job }: MessageEvent<InputJob>) => {
  try {
    const result = await analyze(job);
    self.postMessage({ kind: 'done', result: { ...result, warnings: [...job.warnings, ...result.warnings] } });
  } catch (error) {
    const safe =
      error instanceof InputError
        ? error
        : error instanceof AnalysisError
          ? new InputError('empty', error.message)
          : new InputError('corrupt', 'Could not read this input. Try a different file or a digital fingerprint.');
    self.postMessage({ kind: 'error', code: safe.code, message: safe.message });
  }
};
