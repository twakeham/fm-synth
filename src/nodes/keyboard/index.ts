import { Piano } from 'lucide-react';
import { port } from '../spec';
import type { NodeDefinition } from '../types';
import { keyboardHelp } from './help';

export const keyboardNode: NodeDefinition = {
  type: 'keyboard',
  label: 'Keyboard / MIDI In',
  description:
    'Where played notes enter the patch: the on-screen keyboard (and MIDI). Wire Notes into a Voices node, through Chord / Arpeggiator nodes if you like.',
  category: 'io',
  icon: Piano,
  keywords: ['midi', 'note', 'input', 'keys', 'piano', 'notes'],
  defaultDomain: 'global',
  noteSource: true,
  singleton: true,
  inputs: [],
  outputs: [port('notes', 'Notes', 'notes')],
  params: [],
  help: keyboardHelp,
};
