import type { NodeHelp } from '../types';

export const chordHelp: NodeHelp = {
  summary:
    'Turns each played note into a chord. Put it between the Keyboard and the Voices node; each chord note gets its own voice, and releasing the key releases them all.',
  inputs: { in: 'Notes to turn into chords (from the Keyboard or another note node).' },
  outputs: { out: 'The chord notes. Connect to Voices, an Arpeggiator, or another Chord.' },
  params: {
    shape: 'Which notes are added above the played note (the root).',
    inversion:
      'Moves the lowest note up an octave this many times: 1st inversion puts the 3rd at the bottom, 2nd the 5th, and so on.',
    voicing: 'How the chord notes are spread out after inverting.',
    octave: 'Shifts the whole chord up or down by octaves.',
  },
  options: {
    shape: {
      major: 'Root, major 3rd, 5th: bright and stable.',
      minor: 'Root, minor 3rd, 5th: darker.',
      '7': 'Major triad plus minor 7th: dominant, bluesy.',
      maj7: 'Major triad plus major 7th: lush, jazzy.',
      m7: 'Minor triad plus minor 7th: soft, mellow.',
      '6': 'Major triad plus major 6th.',
      m6: 'Minor triad plus major 6th.',
      '9': 'Dominant 7th plus the 9th.',
      add9: 'Major triad plus the 9th (no 7th).',
      sus2: 'Root, 2nd, 5th: open, unresolved.',
      sus4: 'Root, 4th, 5th: suspended, wants to resolve.',
      dim: 'Root, minor 3rd, flat 5th: tense.',
      dim7: 'Stacked minor 3rds: very tense, symmetrical.',
      m7b5: 'Half-diminished: diminished triad plus minor 7th.',
      aug: 'Root, major 3rd, sharp 5th: dreamy, unstable.',
      power: 'Root and 5th only: neutral, strong.',
      octave: 'The root doubled an octave up.',
    },
    voicing: {
      close: 'Notes stacked as tightly as possible.',
      open: 'Every second note raised an octave: wider and airier.',
      drop2: 'The second-highest note dropped an octave: a common jazz/piano spread.',
    },
  },
  tips: [
    'The line under the settings shows exactly what it plays for middle C.',
    'Chain Chord nodes to stack shapes, e.g. Power → Octave plays four notes per key.',
    'Put a Chord before an Arpeggiator to arpeggiate whole chords from one key.',
    'Changing settings while holding keys applies to the next key; held notes still release correctly.',
  ],
};
