import { Zap } from 'lucide-react';
import { choice, num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { createDistortionAudio } from './audio';
import { distortionHelp } from './help';

export const distortionNode: NodeDefinition = {
  type: 'distortion',
  label: 'Distortion',
  description: 'Waveshaper with soft clip, hard clip and wavefold curves.',
  category: 'effect',
  icon: Zap,
  keywords: ['waveshaper', 'overdrive', 'saturation', 'clip', 'fold', 'drive'],
  defaultDomain: 'auto',
  inputs: [port('in', 'In', 'audio')],
  outputs: [port('out', 'Out', 'audio')],
  params: [
    choice(
      'curve',
      'Curve',
      [
        ['soft', 'Soft clip'],
        ['hard', 'Hard clip'],
        ['fold', 'Fold'],
      ],
      'soft',
    ),
    num('drive', 'Drive', 1, 100, 4, { curve: 'exponential' }),
    num('mix', 'Mix', 0, 1, 1),
  ],
  paramGroups: [
    { label: 'Drive', params: ['curve', 'drive'] },
    { label: 'Mix', params: ['mix'] },
  ],
  createAudio: createDistortionAudio,
  help: distortionHelp,
};
