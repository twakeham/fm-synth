import { disconnectAll } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';

/** Large enough for a 100 ms window plus trigger search room at 48 kHz, and fine spectral detail. */
export const SCOPE_FFT_SIZE = 8192;
export const SCOPE_CHANNELS = 4;

export const scopeInputId = (channel: number) => `in${channel + 1}`;
export const scopeOutputId = (channel: number) => `out${channel + 1}`;

/** Scope: each channel passes audio straight through while tapping it into its own analyser. */
export const createScopeAudio: AudioFactory = ({ ctx }) => {
  const channels = Array.from({ length: SCOPE_CHANNELS }, () => {
    const input = new GainNode(ctx, { gain: 1 });
    const analyser = new AnalyserNode(ctx, {
      fftSize: SCOPE_FFT_SIZE,
      smoothingTimeConstant: 0.6,
      minDecibels: -100,
      maxDecibels: 0,
    });
    input.connect(analyser);
    return { input, analyser };
  });

  return {
    inputs: Object.fromEntries(channels.map((c, i) => [scopeInputId(i), c.input])),
    outputs: Object.fromEntries(channels.map((c, i) => [scopeOutputId(i), c.input])),
    analysers: channels.map((c) => c.analyser),
    setParam: () => {},
    dispose: () => channels.forEach((c) => disconnectAll(c.input, c.analyser)),
  };
};
