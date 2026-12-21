import { SlidersVertical } from 'lucide-react';
import { num, port } from '../spec';
import type { NodeDefinition } from '../types';

const CHANNELS = [1, 2, 3, 4] as const;

export const mixerNode: NodeDefinition = {
  type: 'mixer',
  label: 'Mixer',
  description: 'Sums four audio inputs with individual levels.',
  category: 'processor',
  icon: SlidersVertical,
  keywords: ['sum', 'combine', 'mix'],
  defaultDomain: 'auto',
  inputs: CHANNELS.map((n) => port(`in${n}`, `In ${n}`, 'audio')),
  outputs: [port('out', 'Out', 'audio')],
  params: CHANNELS.map((n) => num(`level${n}`, `Level ${n}`, 0, 1, 1)),
};
