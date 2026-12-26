import { WavesHorizontal } from 'lucide-react';
import { choice, num, port, toggle } from '../spec';
import type { NodeDefinition } from '../types';
import { createLfoAudio } from './audio';
import { lfoHelp } from './help';
import workletUrl from './lfo.worklet.ts?worker&url';

export const lfoNode: NodeDefinition = {
  type: 'lfo',
  label: 'LFO',
  description: 'Low-frequency oscillator for vibrato, tremolo and slow modulation.',
  category: 'modulator',
  icon: WavesHorizontal,
  keywords: ['low frequency oscillator', 'vibrato', 'tremolo', 'wobble'],
  defaultDomain: 'global',
  inputs: [port('sync', 'Sync', 'gate')],
  outputs: [port('out', 'Out', 'control')],
  params: [
    choice(
      'shape',
      'Shape',
      [
        ['sine', 'Sine'],
        ['triangle', 'Triangle'],
        ['sawtooth', 'Saw'],
        ['square', 'Square'],
        ['sampleHold', 'S&H'],
      ],
      'sine',
    ),
    num('rate', 'Rate', 0.01, 50, 2, { unit: 'Hz', curve: 'exponential' }),
    num('depth', 'Depth', 0, 1, 1),
    toggle('bipolar', 'Bipolar', true),
    choice(
      'domain',
      'Mode',
      [
        ['global', 'Shared'],
        ['voice', 'Per voice'],
      ],
      'global',
    ),
  ],
  paramGroups: [
    { label: 'Wave', params: ['shape', 'rate', 'depth', 'bipolar'] },
    { label: 'Polyphony', params: ['domain'] },
  ],
  domainParam: 'domain',
  createAudio: createLfoAudio,
  worklets: [workletUrl],
  help: lfoHelp,
};
