import type { NodeHelp } from '../types';

export const distortionHelp: NodeHelp = {
  summary: 'Adds grit and harmonics by bending the waveform when it gets loud.',
  inputs: { in: 'The audio to distort.' },
  outputs: { out: 'The distorted audio, mixed with the original.' },
  params: {
    curve: 'How the waveform is bent.',
    drive: 'How hard the signal is pushed into the curve: more = more distortion.',
    mix: 'Balance between the original (0) and the distorted sound (1).',
  },
  options: {
    curve: {
      soft: 'Rounds off peaks gently: warm overdrive.',
      hard: 'Flattens peaks: harsh, buzzy.',
      fold: 'Folds peaks back on themselves: metallic, complex harmonics.',
    },
  },
};
