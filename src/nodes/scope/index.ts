import { Activity } from 'lucide-react';
import { choice, num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { SCOPE_CHANNELS, createScopeAudio, scopeInputId, scopeOutputId } from './audio';
import { ScopeBody } from './ScopeBody';

const CHANNELS = Array.from({ length: SCOPE_CHANNELS }, (_, i) => i);

export const scopeNode: NodeDefinition = {
  type: 'scope',
  label: 'Scope / Spectrum',
  description:
    'Overlays up to four signals as waveforms or spectra; each input passes through to its output.',
  category: 'utility',
  icon: Activity,
  keywords: ['oscilloscope', 'analyser', 'analyzer', 'fft', 'visualiser', 'meter'],
  defaultDomain: 'global',
  width: 280,
  inputs: CHANNELS.map((i) => port(scopeInputId(i), `In ${i + 1}`, 'audio')),
  outputs: CHANNELS.map((i) => port(scopeOutputId(i), `Out ${i + 1}`, 'audio')),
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
    choice(
      'range',
      'Range',
      [
        ['0.25', '±0.25'],
        ['0.5', '±0.5'],
        ['1', '±1'],
        ['2', '±2'],
        ['4', '±4'],
        ['8', '±8'],
      ],
      '1',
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
