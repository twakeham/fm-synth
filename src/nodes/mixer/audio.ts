import { disconnectAll, numberParam, smoothParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';

export const MIXER_CHANNELS = 4;

/** Mixer: each input through its own level gain, summed into one output. */
export const createMixerAudio: AudioFactory = ({ ctx }, params) => {
  const sum = new GainNode(ctx, { gain: 1 });
  const channels = Array.from({ length: MIXER_CHANNELS }, (_, i) => {
    const level = new GainNode(ctx, { gain: numberParam(params[`level${i + 1}`], 1) });
    level.connect(sum);
    return level;
  });

  return {
    inputs: Object.fromEntries(
      channels.flatMap((level, i) => [
        [`in${i + 1}`, level],
        [`level${i + 1}`, level.gain],
      ]),
    ),
    outputs: { out: sum },
    setParam: (id, value) => {
      const match = /^level(\d)$/.exec(id);
      const level = match ? channels[Number(match[1]) - 1] : undefined;
      if (level) smoothParam(level.gain, numberParam(value, 1), ctx);
    },
    dispose: () => disconnectAll(sum, ...channels),
  };
};
