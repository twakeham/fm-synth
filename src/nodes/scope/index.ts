import { Activity } from 'lucide-react';
import { choice, num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { createScopeAudio } from './audio';
import { ScopeBody } from './ScopeBody';

export const scopeNode: NodeDefinition = {
  type: 'scope',
  label: 'Scope / Spectrum',
  description: 'Visualises a signal as a waveform or spectrum; passes audio through.',
  category: 'utility',
  icon: Activity,
  keywords: ['oscilloscope', 'analyser', 'analyzer', 'fft', 'visualiser', 'meter'],
  defaultDomain: 'global',
  width: 280,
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
    num('window', 'Time', 1, 100, 10, {
      unit: 'ms',
      curve: 'exponential',
      modulatable: false,
      description: 'Width of the waveform window.',
    }),
  ],
  Body: ScopeBody,
  createAudio: createScopeAudio,
};
