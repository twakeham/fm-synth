import { Activity } from 'lucide-react';
import { choice, port } from '../spec';
import type { NodeDefinition } from '../types';

export const scopeNode: NodeDefinition = {
  type: 'scope',
  label: 'Scope / Spectrum',
  description: 'Visualises a signal as a waveform or spectrum; passes audio through.',
  category: 'utility',
  icon: Activity,
  keywords: ['oscilloscope', 'analyser', 'analyzer', 'fft', 'visualiser', 'meter'],
  defaultDomain: 'global',
  inputs: [port('in', 'In', 'audio')],
  outputs: [port('out', 'Out', 'audio')],
  params: [
    choice(
      'mode',
      'View',
      [
        ['scope', 'Scope'],
        ['spectrum', 'Spectrum'],
      ],
      'scope',
    ),
  ],
};
