import type { NodeHelp } from '../types';

export const reverbHelp: NodeHelp = {
  summary: 'Places the sound in a space, from a small room to a large hall.',
  inputs: { in: 'The audio to add reverb to.' },
  outputs: { out: 'The mix of the original and the reverb.' },
  params: {
    size: 'How big the space sounds.',
    decay: 'How long the reverb tail lasts.',
    damping: 'How quickly high frequencies die away in the tail: higher = darker.',
    mix: 'Balance between the original (0) and the reverb (1).',
  },
};
