import type { NodeHelp } from '../types';

export const keyboardHelp: NodeHelp = {
  summary:
    'Where played notes enter the patch: the on-screen piano in the bottom panel (and MIDI, once it’s added). It makes no sound itself; wire its Notes into a Voices node, optionally through Chord or Arpeggiator nodes.',
  outputs: {
    notes:
      'Note events (which key, how hard, pressed or released). Connect to a Voices node’s Notes input, or to a Chord / Arpeggiator first.',
  },
  tips: [
    'A patch has one Keyboard. Adding a Voices node to a patch without one adds a Keyboard for you, already wired.',
    'On the on-screen piano, striking a key lower down plays it louder (higher velocity). Drag across keys to glide.',
  ],
};
