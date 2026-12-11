// The synthetic test recordings used throughout Phase 1. All are synthesized by tools/make-test-audio.ts.
// They stand in for real recordings; none is a real person's voice or a real song.
export interface Recording { id: string; title: string; stands: string; file: string; }
export const RECORDINGS: Recording[] = [
  { id: 'voice', title: 'Voice note', stands: 'Synthesized speech-like syllables, 18 s', file: '/audio/voice.wav' },
  { id: 'lullaby', title: 'Hummed lullaby', stands: 'Synthesized hummed melody with soft reverb, 28 s', file: '/audio/lullaby.wav' },
  { id: 'heartbeat', title: 'Heartbeat', stands: 'Synthesized fast heartbeat at 138 BPM, 16 s', file: '/audio/heartbeat.wav' },
  { id: 'piano', title: 'First dance', stands: 'Synthesized piano chords and melody, 24 s', file: '/audio/piano.wav' },
  { id: 'rain', title: 'Rain on a window', stands: 'Synthesized rain texture with distant thunder, 20 s', file: '/audio/rain.wav' },
  { id: 'groove', title: 'Drum groove', stands: 'Synthesized drums and bass at 118 BPM, 16 s', file: '/audio/groove.wav' },
];
