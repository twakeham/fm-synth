import type { NodeHelp } from '../types';

export const filterHelp: NodeHelp = {
  summary: 'Removes part of the frequency range: darken, thin out or focus a sound.',
  inputs: { in: 'The audio to filter.' },
  outputs: { out: 'The filtered audio.' },
  params: {
    mode: 'Which frequencies get through.',
    cutoff:
      'The frequency where filtering starts. Wire an envelope or LFO into its socket for sweeps.',
    q: 'Resonance: how much the cutoff frequency is emphasised. 0.707 is flat; higher values ring.',
  },
  options: {
    mode: {
      lowpass: 'Keeps the lows, removes highs above the cutoff: warmer, darker.',
      highpass: 'Keeps the highs, removes lows below the cutoff: thinner.',
      bandpass: 'Keeps a band around the cutoff: nasal, telephone-like.',
      notch: 'Removes a band around the cutoff.',
    },
  },
};
