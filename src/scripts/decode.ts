// Decode any browser-supported audio file to mono 22.05 kHz samples, entirely on this device.
export const ANALYSIS_RATE = 22050;
export const MAX_SECONDS = 180;

export async function decodeToMono(buf: ArrayBuffer): Promise<{ samples: Float32Array; duration: number; truncated: boolean }> {
  const probe = new OfflineAudioContext(1, 1, ANALYSIS_RATE);
  const decoded = await probe.decodeAudioData(buf);
  const duration = Math.min(decoded.duration, MAX_SECONDS);
  const len = Math.max(1, Math.ceil(duration * ANALYSIS_RATE));
  const off = new OfflineAudioContext(1, len, ANALYSIS_RATE);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  const mono = await off.startRendering();
  return { samples: mono.getChannelData(0), duration, truncated: decoded.duration > MAX_SECONDS };
}
