import type { NodeHelp } from '../types';

const CHANNELS = [1, 2, 3, 4];

export const mixerHelp: NodeHelp = {
  summary: 'Adds up to four signals, each with its own level. Use it to blend several carriers.',
  inputs: Object.fromEntries(
    CHANNELS.map((n) => [
      `in${n}`,
      `Channel ${n}: a signal to add to the mix, scaled by Level ${n}.`,
    ]),
  ),
  outputs: { out: 'The sum of all channels.' },
  params: Object.fromEntries(
    CHANNELS.map((n) => [`level${n}`, `How much of channel ${n} goes into the mix (0 to 1).`]),
  ),
  tips: [
    'Any input also accepts more than one wire (they add), so a Mixer is only needed when you want separate levels.',
  ],
};
