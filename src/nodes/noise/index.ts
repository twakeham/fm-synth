import { AudioLines } from 'lucide-react';
import { choice, num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { createNoiseAudio } from './audio';
import { noiseHelp } from './help';

export const noiseNode: NodeDefinition = {
  type: 'noise',
  label: 'Noise',
  description: 'White, pink or brown noise source.',
  category: 'source',
  icon: AudioLines,
  keywords: ['white', 'pink', 'brown', 'hiss'],
  defaultDomain: 'auto',
  inputs: [],
  outputs: [port('out', 'Out', 'audio')],
  params: [
    choice(
      'color',
      'Colour',
      [
        ['white', 'White'],
        ['pink', 'Pink'],
        ['brown', 'Brown'],
      ],
      'white',
    ),
    num('level', 'Level', 0, 1, 0.5),
  ],
  createAudio: createNoiseAudio,
  help: noiseHelp,
};
