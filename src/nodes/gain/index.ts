import { Volume2 } from 'lucide-react';
import { num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { gainHelp } from './help';
import { createGainAudio } from './audio';

export const gainNode: NodeDefinition = {
  type: 'gain',
  label: 'Gain / VCA',
  description: 'Scales a signal. Modulate gain with an envelope to make a VCA.',
  category: 'processor',
  icon: Volume2,
  keywords: ['vca', 'amp', 'amplifier', 'volume', 'attenuator'],
  defaultDomain: 'auto',
  inputs: [port('in', 'In', 'audio')],
  outputs: [port('out', 'Out', 'audio')],
  params: [num('gain', 'Gain', 0, 2, 1)],
  createAudio: createGainAudio,
  help: gainHelp,
};
