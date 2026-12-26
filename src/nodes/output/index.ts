import { Speaker } from 'lucide-react';
import { num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { outputHelp } from './help';
import { createOutputAudio } from './audio';

export const outputNode: NodeDefinition = {
  type: 'output',
  label: 'Output',
  description: 'Sends audio to the speakers through the master volume and limiter.',
  category: 'io',
  icon: Speaker,
  keywords: ['speakers', 'master', 'destination', 'out'],
  defaultDomain: 'global',
  domainLocked: true,
  singleton: true,
  inputs: [port('in', 'In', 'audio')],
  outputs: [],
  params: [num('volume', 'Volume', 0, 1, 0.8, { modulatable: false })],
  createAudio: createOutputAudio,
  help: outputHelp,
};
