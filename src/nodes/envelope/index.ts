import { ChartSpline } from 'lucide-react';
import { choice, num, port } from '../spec';
import type { NodeDefinition } from '../types';

export const envelopeNode: NodeDefinition = {
  type: 'envelope',
  label: 'ADSR Envelope',
  description: 'Attack / decay / sustain / release envelope triggered by a gate.',
  category: 'modulator',
  icon: ChartSpline,
  keywords: ['adsr', 'env', 'eg', 'contour'],
  defaultDomain: 'voice',
  inputs: [port('gate', 'Gate', 'gate'), port('retrigger', 'Retrig', 'gate')],
  outputs: [port('out', 'Out', 'control')],
  params: [
    num('attack', 'Attack', 0.001, 10, 0.01, { unit: 's', curve: 'exponential' }),
    num('decay', 'Decay', 0.001, 10, 0.2, { unit: 's', curve: 'exponential' }),
    num('sustain', 'Sustain', 0, 1, 0.7),
    num('release', 'Release', 0.001, 20, 0.5, { unit: 's', curve: 'exponential' }),
    num('velocity', 'Vel. sens', 0, 1, 0.5, { modulatable: false }),
    choice(
      'curve',
      'Curve',
      [
        ['exponential', 'Exp'],
        ['linear', 'Linear'],
      ],
      'exponential',
    ),
  ],
};
