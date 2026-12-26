import { AudioLines } from 'lucide-react';
import { choice, num, port, toggle } from '../spec';
import type { NodeDefinition } from '../types';
import { arpHelp } from './help';
import { ArpBody } from './ArpBody';
import { ARP_DIVISIONS, ARP_MODES } from './patterns';
import { createArpProcessor } from './processor';
import './arp.css';

export const arpNode: NodeDefinition = {
  type: 'arp',
  label: 'Arpeggiator',
  description:
    'Plays held notes one at a time in a pattern, in time. Put it between the Keyboard and the Voices node (after a Chord to arpeggiate chords).',
  category: 'notes',
  icon: AudioLines,
  keywords: ['arp', 'arpeggio', 'sequence', 'pattern', 'notes', 'midi', 'latch'],
  defaultDomain: 'global',
  width: 220,
  inputs: [port('in', 'Notes in', 'notes')],
  outputs: [port('out', 'Notes', 'notes')],
  params: [
    choice(
      'mode',
      'Mode',
      ARP_MODES.map((m) => [m.id, m.label] as const),
      'up',
    ),
    num('bpm', 'Tempo', 30, 300, 120, { step: 1, unit: 'bpm', modulatable: false }),
    choice(
      'division',
      'Rate',
      ARP_DIVISIONS.map((d) => [d.id, d.label] as const),
      '1/16',
    ),
    num('octaves', 'Octaves', 1, 4, 1, { step: 1, modulatable: false }),
    num('gate', 'Gate', 5, 100, 50, {
      step: 1,
      unit: '%',
      modulatable: false,
      description: 'Note length as a percentage of each step.',
    }),
    toggle('latch', 'Latch', false),
  ],
  Body: ArpBody,
  paramGroups: [
    { label: 'Pattern', params: ['mode', 'octaves', 'latch'] },
    { label: 'Timing', params: ['bpm', 'division', 'gate'] },
  ],
  bodyLabel: 'pattern preview',
  noteInput: 'in',
  createNoteProcessor: createArpProcessor,
  help: arpHelp,
};
