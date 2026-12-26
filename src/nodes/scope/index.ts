import { Activity } from 'lucide-react';
import { choice, num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { scopeHelp } from './help';
import { SCOPE_CHANNELS, createScopeAudio, scopeInputId, scopeOutputId } from './audio';
import { SCOPE_RANGES, formatRange } from './options';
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
  domainLocked: true,
  width: 280,
  // Scopes are probes: their inputs also take gates (shown as 0/1 square waves).
  inputs: CHANNELS.map((i) => port(scopeInputId(i), `In ${i + 1}`, 'audio', { accepts: ['gate'] })),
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
      SCOPE_RANGES.map((r) => [String(r), formatRange(r)] as const),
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
  bodyLabel: 'scope display',
  createAudio: createScopeAudio,
  help: scopeHelp,
};
