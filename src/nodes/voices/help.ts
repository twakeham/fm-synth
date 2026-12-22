import type { NodeHelp } from '../types';

export const voicesHelp: NodeHelp = {
  summary:
    'Turns notes into the signals that play them. Each note gets its own voice: everything wired downstream of this node (operators, envelopes, VCAs…) is copied once per voice, and the copies are mixed where they reach shared nodes such as the Scope and Output.',
  inputs: {
    notes:
      'Notes from the Keyboard, directly or through Chord / Arpeggiator nodes. Nothing plays unless this traces back to a Keyboard.',
  },
  outputs: {
    pitch:
      'The note’s frequency in Hz (A4 = 440). Wire into each Operator’s Pitch; its Ratio then sets the operator’s frequency relative to the note.',
    gate: 'High (1) while the key is held, low (0) after release. Drives envelope Gate inputs.',
    trigger:
      'A 5 ms pulse at the start of every note, even legato ones where Gate stays high. Wire into an envelope’s Retrig to re-attack every note when playing mono.',
    velocity:
      'How hard the note was played, 0 to 1. Wire into an envelope’s Velocity input for dynamics, or into a modulation socket.',
    aftertouch: 'Pressure while holding a key (0 until MIDI aftertouch is supported).',
  },
  params: {
    voices:
      'How many notes can sound at once. When all are busy, a new note takes over the oldest one (released notes first). 1 = mono: legato, the most recent key wins, and releasing it returns to the previous held key.',
    transpose: 'Shifts every note up or down, in semitones.',
  },
  tips: [
    'Keyboard patches are silent until you play: a voice only reaches the Output while its note is held or its envelope is still releasing.',
    'The status bar shows how many voices are sounding.',
  ],
};
