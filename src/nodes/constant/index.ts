import { Hash } from 'lucide-react';
import { num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { constantHelp } from './help';
import { createConstantAudio } from './audio';

export const constantNode: NodeDefinition = {
  type: 'constant',
  label: 'Constant',
  description: 'Outputs a fixed control value.',
  category: 'utility',
  icon: Hash,
  keywords: ['value', 'number', 'offset', 'dc'],
  defaultDomain: 'auto',
  inputs: [],
  outputs: [port('out', 'Out', 'control')],
  params: [num('value', 'Value', -1000, 1000, 1)],
  createAudio: createConstantAudio,
  help: constantHelp,
};
