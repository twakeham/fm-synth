import { Repeat2 } from 'lucide-react';
import { num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { delayHelp } from './help';

export const delayNode: NodeDefinition = {
  type: 'delay',
  label: 'Delay',
  description: 'Feedback delay with wet/dry mix. Its input may close a feedback loop.',
  category: 'effect',
  icon: Repeat2,
  keywords: ['echo', 'repeat'],
  defaultDomain: 'global',
  inputs: [port('in', 'In', 'audio', { feedback: true })],
  outputs: [port('out', 'Out', 'audio')],
  params: [
    num('time', 'Time', 0.001, 2, 0.3, { unit: 's', curve: 'exponential' }),
    num('feedback', 'Feedback', 0, 0.95, 0.4),
    num('mix', 'Mix', 0, 1, 0.3),
  ],
  help: delayHelp,
};
