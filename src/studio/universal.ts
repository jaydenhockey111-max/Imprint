/// <reference types="vite/client" />
import { detect, MAX_DATA_BYTES, type Mode } from '../engine/inputs/detect.ts';
import { InputError } from '../engine/inputs/errors.ts';
import type { mapInput } from '../engine/inputs/mapping.ts';
import { ANALYSIS_RATE, AudioInputError, decodeBlob, MAX_BYTES } from './audio.ts';
import { constrainedDevice } from './device.ts';
import type { InputJob } from './universal.worker.ts';
import InputWorker from './universal.worker.ts?worker&inline';

type Result = Awaited<ReturnType<typeof mapInput>>;

async function prepare(mode: Mode, value: string | Blob, active: () => boolean): Promise<InputJob> {
  const kind = 'analyze-input';
  if (typeof value === 'string') {
    if (mode !== 'text' && mode !== 'data' && mode !== 'auto')
      throw new InputError('unsupported', 'Please choose a file.');
    if (mode === 'data' && value.length > MAX_DATA_BYTES)
      throw new InputError('too-large', 'Use up to 20 MB of data.');
    return {
      kind,
      mode: mode === 'data' ? mode : 'text',
      value: mode === 'data' ? value : value.slice(0, 1_000_001),
      warnings: [],
    };
  }
  const header = new Uint8Array(await value.slice(0, 32).arrayBuffer());
  const info = detect(header, mode, value.type, value instanceof File ? value.name : '');
  const warnings = info.warnings;
  if (info.kind !== 'audio') return { kind, mode: info.kind, value, warnings, constrained: constrainedDevice() };
  // Web Audio is window-only. Native decode cannot be stopped once started.
  // Never launch another stage for a cancelled job or create a playback URL.
  if (value.size > MAX_BYTES) throw new InputError('too-large', 'Use an audio file up to 120 MB.');
  if (!active()) throw cancelled();
  const decoded = await decodeBlob(value);
  if (decoded.fullDuration > decoded.duration) warnings.push('Only the first ten minutes were analysed.');
  return { kind, mode: 'audio', samples: decoded.mono, rate: ANALYSIS_RATE, warnings };
}

const cancelled = () => new InputError('cancelled', 'Analysis stopped.');
const failed = () => new InputError('worker', 'Analysis stopped unexpectedly. Try a smaller input.');

// One job per worker. Termination also interrupts synchronous CPU work, unlike
// a cancel message waiting behind a long-running task on the same event loop.
export function analyzeInput(
  mode: Mode,
  value: string | Blob,
  signal?: AbortSignal,
  progress?: (p: number) => void
) {
  return new Promise<Result>((resolve, reject) => {
    if (signal?.aborted) return reject(cancelled());
    let worker: Worker | undefined;
    let active = true;
    const abort = () => stop(cancelled());
    const timer = setTimeout(() => stop(failed()), 90_000);
    function stop(error?: InputError, result?: Result) {
      if (!active) return;
      active = false;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      worker?.terminate();
      if (error || !result) reject(error ?? failed());
      else {
        resolve(result);
        progress?.(1);
      }
    }
    signal?.addEventListener('abort', abort, { once: true });
    prepare(mode, value, () => active)
      .then((job) => {
        if (!active) return;
        worker = new InputWorker();
        worker.onerror = (event) => {
          event.preventDefault();
          stop(failed());
        };
        worker.onmessageerror = () => stop(failed());
        worker.onmessage = ({ data }) => {
          if (!active) return;
          if (data?.kind === 'progress') progress?.(data.p);
          else if (data?.kind === 'error') stop(new InputError(data.code, data.message));
          else if (data?.kind === 'done') stop(undefined, data.result);
          else stop(failed());
        };
        worker.postMessage(job, job.mode === 'audio' ? [job.samples.buffer] : []);
      })
      .catch((error) => {
        if (error instanceof AudioInputError)
          stop(
            new InputError(
              error.code === 'empty' || error.code === 'too-large' || error.code === 'unsupported' ? error.code : 'corrupt',
              error.message
            )
          );
        else stop(error instanceof InputError ? error : failed());
      });
  });
}
