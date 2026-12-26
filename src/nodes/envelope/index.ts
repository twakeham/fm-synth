import { ChartSpline } from 'lucide-react';
import { port } from '../spec';
import type { NodeDefinition } from '../types';
import { envelopeHelp } from './help';
import { createEnvelopeAudio } from './audio';
import { EnvelopeBody } from './EnvelopeBody';
import workletUrl from './envelope.worklet.ts?worker&url';
import { ENVELOPE_PARAMS } from './params';

export const envelopeNode: NodeDefinition = {
  type: 'envelope',
  label: 'ADSR Envelope',
  description:
    'Attack / decay / sustain / release envelope triggered by a gate. Wire Keyboard velocity into Velocity for dynamics.',
  category: 'modulator',
  icon: ChartSpline,
  keywords: ['adsr', 'env', 'eg', 'contour'],
  defaultDomain: 'voice',
  // Wide enough for the graph to render at its native 200-unit width.
  width: 220,
  inputs: [
    port('gate', 'Gate', 'gate'),
    port('retrigger', 'Retrig', 'gate'),
    port('velocity', 'Velocity', 'control'),
  ],
  outputs: [port('out', 'Out', 'control')],
  params: ENVELOPE_PARAMS,
  Body: EnvelopeBody,
  paramGroups: [
    { label: 'Stages', params: ['attack', 'decay', 'sustain', 'release'] },
    { label: 'Response', params: ['curve', 'velocitySens'] },
  ],
  bodyLabel: 'envelope graph',
  worklets: [workletUrl],
  createAudio: createEnvelopeAudio,
  help: envelopeHelp,
};
