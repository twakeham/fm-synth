import type { NodeHelp } from '../types';

export const mathHelp: NodeHelp = {
  summary:
    'Combines or reshapes control signals: out = operation(A, B) × Scale + Offset. Use it to blend modulators or bend a modulation’s range.',
  inputs: { a: 'The first value.', b: 'The second value (unused by |A|).' },
  outputs: { out: 'The result.' },
  params: {
    op: 'What to do with A and B.',
    scale: 'Multiplies the result.',
    offset: 'Added after scaling.',
  },
  options: {
    op: {
      add: 'A + B: combine two modulators.',
      subtract: 'A − B.',
      multiply: 'A × B: one signal controls how much of the other gets through.',
      min: 'The smaller of A and B.',
      max: 'The larger of A and B.',
      abs: 'A without its sign (|A|): turns a bipolar wave into a positive one.',
    },
  },
};
