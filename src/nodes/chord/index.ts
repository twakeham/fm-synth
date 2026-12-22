import { ListMusic } from 'lucide-react';
import { choice, num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { chordHelp } from './help';
import { ChordBody } from './ChordBody';
import { CHORD_SHAPES, VOICINGS } from './chords';
import { createChordProcessor } from './processor';
import './chord.css';

export const chordNode: NodeDefinition = {
  type: 'chord',
  label: 'Chord',
  description:
    'Turns each played note into a chord. Put it between the Keyboard and the Voices node; chain several to stack shapes.',
  category: 'notes',
  icon: ListMusic,
  keywords: ['harmony', 'triad', 'voicing', 'inversion', 'notes', 'midi'],
  defaultDomain: 'global',
  inputs: [port('in', 'Notes in', 'notes')],
  outputs: [port('out', 'Notes', 'notes')],
  params: [
    choice(
      'shape',
      'Shape',
      CHORD_SHAPES.map((s) => [s.id, s.label] as const),
      'major',
    ),
    num('inversion', 'Inversion', 0, 3, 0, {
      step: 1,
      modulatable: false,
      description: 'Moves the lowest note up an octave this many times.',
    }),
    choice(
      'voicing',
      'Voicing',
      VOICINGS.map((v) => [v.id, v.label] as const),
      'close',
    ),
    num('octave', 'Octave', -2, 2, 0, { step: 1, unit: 'oct', modulatable: false }),
  ],
  Body: ChordBody,
  bodyLabel: 'chord preview',
  noteInput: 'in',
  createNoteProcessor: createChordProcessor,
  help: chordHelp,
};
