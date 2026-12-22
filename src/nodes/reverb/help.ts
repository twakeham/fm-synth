import type { NodeHelp } from '../types';

export const reverbHelp: NodeHelp = {
  summary:
    'Places the sound in a space, from a small room to a large hall. The reverb is stereo: each side’s tail is different, so even a mono patch sounds wide.',
  inputs: { in: 'The audio to add reverb to.' },
  outputs: { out: 'The original and the reverb, mixed (stereo).' },
  params: {
    size: 'How big the space sounds: a longer gap before the reverb starts, more spread-out early reflections and a slower build-up.',
    decay: 'How long the tail takes to fade away (to −60 dB), in seconds.',
    damping:
      'How quickly high frequencies die away in the tail: 0 = bright and metallic, 1 = dark and soft, like a room full of curtains.',
    mix: 'Balance between the original (0) and the reverb (1). Its socket can be modulated, e.g. more reverb on held notes.',
  },
  tips: [
    'Size, Decay and Damping rebuild the reverb, crossfading to the new one, so they can’t be modulated; Mix can.',
    'Put Reverb last, after any Delay, just before the Output.',
  ],
};
