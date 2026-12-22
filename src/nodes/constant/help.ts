import type { NodeHelp } from '../types';

export const constantHelp: NodeHelp = {
  summary:
    'A steady value. Use it as a fixed signal (e.g. into a Gain to hear a gate), or to offset a modulation socket.',
  outputs: { out: 'The Value, constantly.' },
  params: { value: 'The value to output (−1000 to 1000).' },
};
