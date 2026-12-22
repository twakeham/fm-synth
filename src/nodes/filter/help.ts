import type { NodeHelp } from '../types';

export const filterHelp: NodeHelp = {
  summary: 'Removes part of the frequency range: darken, thin out or focus a sound.',
  inputs: { in: 'The audio to filter.' },
  outputs: { out: 'The filtered audio.' },
  params: {
    mode: 'Which frequencies get through.',
    cutoff:
      'The frequency where filtering starts. Its socket adds Hz: an envelope wired in at depth 3000 Hz sweeps from Cutoff up to Cutoff + 3000 Hz on each note. LFOs work too.',
    q: 'Low-/high-pass: resonance, the boost at the cutoff (0.707 = none; 10 = a 10× ringing peak). Band-pass/notch: how narrow the band is.',
  },
  options: {
    mode: {
      lowpass: 'Keeps the lows, removes highs above the cutoff (12 dB/octave): warmer, darker.',
      highpass: 'Keeps the highs, removes lows below the cutoff: thinner.',
      bandpass: 'Keeps a band around the cutoff at full level: nasal, telephone-like.',
      notch: 'Removes a band around the cutoff.',
    },
  },
  tips: [
    'Subtractive voice: a Saw operator → Filter → VCA → Output, with an envelope into Cutoff for a “wow” on each note.',
    'Filtering is per voice when it follows Voices, so each note gets its own sweep.',
  ],
};
