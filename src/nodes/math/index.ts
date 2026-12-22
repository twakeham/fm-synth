import { Calculator } from 'lucide-react';
import { choice, num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { createMathAudio } from './audio';
import { mathHelp } from './help';
import workletUrl from './math.worklet.ts?worker&url';

export const mathNode: NodeDefinition = {
  type: 'math',
  label: 'Math',
  description: 'Combines control signals: out = op(a, b) × scale + offset.',
  category: 'utility',
  icon: Calculator,
  keywords: ['add', 'subtract', 'multiply', 'scale', 'offset', 'min', 'max', 'abs'],
  defaultDomain: 'auto',
  inputs: [port('a', 'A', 'control'), port('b', 'B', 'control')],
  outputs: [port('out', 'Out', 'control')],
  params: [
    choice(
      'op',
      'Op',
      [
        ['add', 'A + B'],
        ['subtract', 'A − B'],
        ['multiply', 'A × B'],
        ['min', 'min(A, B)'],
        ['max', 'max(A, B)'],
        ['abs', '|A|'],
      ],
      'add',
    ),
    num('scale', 'Scale', -10, 10, 1),
    num('offset', 'Offset', -10, 10, 0),
  ],
  createAudio: createMathAudio,
  worklets: [workletUrl],
  help: mathHelp,
};
