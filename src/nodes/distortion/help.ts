import type { NodeHelp } from '../types';

export const distortionHelp: NodeHelp = {
  summary:
    'Adds grit and harmonics by bending the waveform when it gets loud. After Voices it runs per voice, so chords stay clean of the muddy intermodulation you get from distorting the mix.',
  inputs: { in: 'The audio to distort.' },
  outputs: { out: 'The distorted audio, mixed with the original.' },
  params: {
    curve: 'How the waveform is bent.',
    drive:
      'How hard the signal is pushed into the curve: 1 is nearly clean, 100 is extreme. Wire an envelope into its socket for a sound that starts gritty and cleans up.',
    mix: 'Balance between the original (0) and the distorted sound (1).',
  },
  options: {
    curve: {
      soft: 'Rounds off peaks gently: warm overdrive.',
      hard: 'Flattens peaks: harsh, buzzy. Clean at Drive 1.',
      fold: 'Folds peaks back on themselves: metallic, complex harmonics that keep changing as Drive rises.',
    },
  },
};
