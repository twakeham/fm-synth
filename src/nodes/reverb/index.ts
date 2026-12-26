import { Sparkles } from 'lucide-react';
import { num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { createReverbAudio } from './audio';
import { reverbHelp } from './help';

export const reverbNode: NodeDefinition = {
  type: 'reverb',
  label: 'Reverb',
  description: 'Stereo convolution reverb with a generated impulse response.',
  category: 'effect',
  icon: Sparkles,
  keywords: ['room', 'hall', 'space', 'ambience', 'convolution'],
  defaultDomain: 'global',
  inputs: [port('in', 'In', 'audio')],
  outputs: [port('out', 'Out', 'audio')],
  params: [
    // Size, decay and damping shape the impulse response, so they can't be modulated.
    num('size', 'Size', 0, 1, 0.5, { modulatable: false }),
    num('decay', 'Decay', 0.1, 10, 2, { unit: 's', curve: 'exponential', modulatable: false }),
    num('damping', 'Damping', 0, 1, 0.5, { modulatable: false }),
    num('mix', 'Mix', 0, 1, 0.3),
  ],
  paramGroups: [
    { label: 'Space', params: ['size', 'decay', 'damping'] },
    { label: 'Mix', params: ['mix'] },
  ],
  createAudio: createReverbAudio,
  help: reverbHelp,
};
