import { disconnectAll, numberParam, smoothParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';

/**
 * Output: input → master volume → brick-wall-ish limiter → engine master bus.
 * A 0 dBFS threshold keeps the limiter (and its automatic makeup gain)
 * transparent for signals below full scale.
 */
export const createOutputAudio: AudioFactory = ({ ctx, destination }, params) => {
  const input = new GainNode(ctx, { gain: 1 });
  const master = new GainNode(ctx, { gain: numberParam(params['volume'], 0.8) });
  const limiter = new DynamicsCompressorNode(ctx, {
    threshold: 0,
    knee: 0,
    ratio: 20,
    attack: 0.003,
    release: 0.1,
  });
  input.connect(master).connect(limiter).connect(destination);

  return {
    inputs: { in: input },
    outputs: {},
    setParam: (id, value) => {
      if (id === 'volume') smoothParam(master.gain, numberParam(value, 0.8), ctx);
    },
    dispose: () => disconnectAll(input, master, limiter),
  };
};
