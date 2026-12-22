import { Funnel } from 'lucide-react';
import { choice, num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { createFilterAudio } from './audio';
import workletUrl from './filter.worklet.ts?worker&url';
import { filterHelp } from './help';

export const filterNode: NodeDefinition = {
  type: 'filter',
  label: 'Filter',
  description: 'Resonant state-variable filter: low-pass, high-pass, band-pass or notch.',
  category: 'processor',
  icon: Funnel,
  keywords: ['vcf', 'lowpass', 'highpass', 'bandpass', 'notch', 'lpf', 'hpf', 'cutoff'],
  defaultDomain: 'auto',
  inputs: [port('in', 'In', 'audio')],
  outputs: [port('out', 'Out', 'audio')],
  params: [
    choice(
      'mode',
      'Type',
      [
        ['lowpass', 'Low-pass'],
        ['highpass', 'High-pass'],
        ['bandpass', 'Band-pass'],
        ['notch', 'Notch'],
      ],
      'lowpass',
    ),
    num('cutoff', 'Cutoff', 20, 20000, 2000, { unit: 'Hz', curve: 'exponential' }),
    num('q', 'Q', 0.1, 30, 0.707, { curve: 'exponential' }),
  ],
  createAudio: createFilterAudio,
  worklets: [workletUrl],
  help: filterHelp,
};
