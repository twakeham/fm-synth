import { disconnectAll, numberParam, smoothParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';

/**
 * Gain / VCA: out = in × (gain + gain modulation). With the Gain knob at 0 and
 * an envelope into the Gain socket, it behaves as a classic VCA.
 */
export const createGainAudio: AudioFactory = ({ ctx }, params) => {
  const amp = new GainNode(ctx, { gain: numberParam(params['gain'], 1) });
  return {
    inputs: { in: amp, gain: amp.gain },
    outputs: { out: amp },
    setParam: (id, value) => {
      if (id === 'gain') smoothParam(amp.gain, numberParam(value, 1), ctx);
    },
    dispose: () => disconnectAll(amp),
  };
};
