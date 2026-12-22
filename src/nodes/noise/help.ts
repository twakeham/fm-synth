import type { NodeHelp } from '../types';

export const noiseHelp: NodeHelp = {
  summary: 'A random hiss: useful for breath, percussion and texture, or as a noisy modulator.',
  outputs: { out: 'The noise, scaled by Level.' },
  params: {
    color: 'How the noise’s energy is spread across frequencies.',
    level: 'Output level, 0 to 1.',
  },
  options: {
    color: {
      white: 'Equal energy at every frequency: bright hiss.',
      pink: 'Softer highs: more natural, like rain.',
      brown: 'Mostly lows: rumble, like surf.',
    },
  },
};
