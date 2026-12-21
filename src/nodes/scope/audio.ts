import { disconnectAll } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';

/** Large enough for a 100 ms window plus trigger search room at 48 kHz, and fine spectral detail. */
export const SCOPE_FFT_SIZE = 8192;

/** Scope: passes audio straight through while tapping it into an AnalyserNode. */
export const createScopeAudio: AudioFactory = ({ ctx }) => {
  const input = new GainNode(ctx, { gain: 1 });
  const analyser = new AnalyserNode(ctx, {
    fftSize: SCOPE_FFT_SIZE,
    smoothingTimeConstant: 0.6,
    minDecibels: -100,
    maxDecibels: 0,
  });
  input.connect(analyser);

  return {
    inputs: { in: input },
    outputs: { out: input },
    analyser,
    setParam: () => {},
    dispose: () => disconnectAll(input, analyser),
  };
};
