import type { NodeHelp } from '../types';

export const gainHelp: NodeHelp = {
  summary:
    'Multiplies a signal by Gain. With Gain at 0 and an envelope wired into its Gain socket, it becomes a VCA: the envelope opens and closes the sound for each note.',
  inputs: { in: 'The signal to scale (audio or control).' },
  outputs: { out: 'The input × Gain.' },
  params: {
    gain: 'The multiplier, 0 to 2 (1 = unchanged). Modulation is added to the knob value, so for a VCA set the knob to 0.',
  },
  tips: [
    'Gate straight into the Gain socket gives an organ-style on/off with no envelope.',
    'Ring modulation: an operator into In and another into the Gain socket.',
  ],
};
