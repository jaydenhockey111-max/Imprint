import { AnalysisError, analyzeSamples } from '../engine/features/analyze.ts';
import { HEADER_BYTES, imageHeader, magic, MAX_DATA_BYTES, MAX_IMAGE_BYTES } from '../engine/inputs/detect.ts';
import { InputError } from '../engine/inputs/errors.ts';
import { imageStats } from '../engine/inputs/image-stats.ts';
import { text } from '../engine/inputs/text.ts';
import { data } from '../engine/inputs/data.ts';
import { fingerprint } from '../engine/inputs/fingerprint.ts';
import { mapInput } from '../engine/inputs/mapping.ts';

export type InputJob = { kind: 'analyze-input'; warnings: string[]; constrained?: boolean } & (
  | { mode: 'image' | 'file'; value: Blob }
  | { mode: 'text' | 'data'; value: string | Blob }
  | { mode: 'audio'; samples: Float32Array; rate: number }
);

// Measured in headless Chromium 1243 on Linux (docs/phase-3a.1/memory.json): a full decode of a
// 48 MP JPEG raised browser memory by about 210 MiB and createImageBitmap resize options did
// not lower that peak, so they are not used. ImageDecoder with desiredWidth decodes a JPEG at
// 1/2, 1/4 or 1/8 scale where the browser supports it (48 MP: about 50 MiB). Limits below are
// checked from the file header before any decoder runs.
export const IMAGE_LIMITS = {
  /** Largest image decoded at full resolution. */
  full: { desktop: 50_000_000, constrained: 24_000_000 },
  /** JPEGs above this many pixels use the scaled decoder whenever it is available. */
  scaled: 24_000_000,
};

// 16 × 16 grey JPEG. A scaled decoder returns it at 2 × 2.
const PROBE = '/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYwLjMxLjEwMgD/2wBDAAgUFBcUFxsbGxsbGyAeICEhISAgICAhISEkJCQqKiokJCQhISQkKCgqKi4vLisrKisvLzIyMjw8OTlGRkhWVmf/xABKAAEAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAEAEAAAAAAAAAAAAAAAAAAAAAEQEAAAAAAAAAAAAAAAAAAAAA/8AAEQgAEAAQAwEiAAIRAAMRAP/aAAwDAQACEQMRAD8AAA//2Q==';
let scaledSupport: Promise<boolean> | undefined;
function scaledJpeg() {
  return (scaledSupport ??= (async () => {
    if (typeof ImageDecoder !== 'function') return false;
    try {
      const bytes = Uint8Array.from(atob(PROBE), (c) => c.charCodeAt(0));
      const decoder = new ImageDecoder({ data: bytes, type: 'image/jpeg', desiredWidth: 2, desiredHeight: 2 });
      const { image } = await decoder.decode();
      const ok = image.codedWidth <= 2 && image.codedHeight <= 2;
      image.close();
      decoder.close();
      return ok;
    } catch {
      return false;
    }
  })());
}

function sample(source: CanvasImageSource, width: number, height: number) {
  const scale = Math.min(1, 256 / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale)),
    h = Math.max(1, Math.round(height * scale));
  const ctx = new OffscreenCanvas(w, h).getContext('2d');
  if (!ctx) throw new InputError('unsupported', 'This browser cannot sample images. Try a digital fingerprint.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  return imageStats(ctx.getImageData(0, 0, w, h).data, w, h);
}

async function image(file: Blob, constrained = false) {
  if (file.size > MAX_IMAGE_BYTES) throw new InputError('too-large', 'Choose an image up to 40 MB.');
  const header = new Uint8Array(await file.slice(0, HEADER_BYTES).arrayBuffer());
  const { width, height } = imageHeader(header);
  const tag = magic(header);
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') {
    throw new InputError('unsupported', 'This browser cannot sample images locally. Try a digital fingerprint.');
  }
  const pixels = width * height;
  let stats;
  if (tag === 'jpeg' && pixels > IMAGE_LIMITS.scaled && (await scaledJpeg())) {
    // Ask for at least 256 px on the long side. The decoder picks the nearest larger scale.
    const k = 256 / Math.max(width, height);
    const decoder = new ImageDecoder({
      data: file.stream(),
      type: 'image/jpeg',
      desiredWidth: Math.ceil(width * k),
      desiredHeight: Math.ceil(height * k),
    });
    try {
      const { image } = await decoder.decode();
      try {
        if (image.codedWidth * image.codedHeight > pixels / 4) throw new InputError('too-large', 'This image could not be reduced safely. Use a smaller export.');
        stats = sample(image, image.displayWidth, image.displayHeight);
      } finally {
        image.close();
      }
    } finally {
      decoder.close();
    }
  } else {
    const cap = constrained ? IMAGE_LIMITS.full.constrained : IMAGE_LIMITS.full.desktop;
    if (pixels > cap)
      throw new InputError(
        'too-large',
        `This image is ${Math.round(pixels / 1e6)} megapixels. Use one up to ${cap / 1e6} megapixels on this device, or a smaller export.`
      );
    // Normalise the media type instead of trusting an uploaded MIME declaration.
    const bitmap = await createImageBitmap(file.slice(0, file.size, 'image/' + tag));
    try {
      // The decoder may apply a quarter turn to a camera photograph.
      if (bitmap.width * bitmap.height !== pixels) throw new InputError('corrupt', 'Inconsistent image size.');
      stats = sample(bitmap, bitmap.width, bitmap.height);
    } finally {
      bitmap.close();
    }
  }
  if (tag === 'gif' || tag === 'webp' || tag === 'png') stats.warnings.push('For animations only the first frame is read.');
  return stats;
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
      return mapInput('image', await image(job.value, job.constrained));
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
