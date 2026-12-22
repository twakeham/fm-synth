import type { NodeHelp } from '../types';

export const delayHelp: NodeHelp = {
  summary: 'Echoes: repeats the sound after a delay, each repeat quieter than the last.',
  inputs: {
    in: 'The audio to echo. This input may be part of a feedback loop (wiring the output back in is allowed).',
  },
  outputs: { out: 'The mix of the original and the echoes.' },
  params: {
    time: 'Time between echoes.',
    feedback:
      'How much of each echo is fed back for another repeat. Higher = more, longer-lasting repeats.',
    mix: 'Balance between the original (0) and the echoes (1).',
  },
};
