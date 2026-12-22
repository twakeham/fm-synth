import type { NodeHelp } from '../types';

export const envelopeHelp: NodeHelp = {
  summary:
    'Shapes a value over the life of each note: it rises when the gate opens (Attack), falls to a holding level (Decay → Sustain), and falls away after release (Release). Wire it into a VCA’s Gain for volume, or a modulator’s Level for brightness.',
  inputs: {
    gate: 'Starts the envelope when it goes high and releases it when it goes low. Usually Voices › Gate.',
    retrigger:
      'Restarts the attack while the gate is still high, from the current level (no click). Wire Voices › Trig here to re-attack every legato note in mono mode.',
    velocity:
      'Scales the envelope by how hard the note was played (Voices › Velocity). If unconnected, every note uses full level.',
  },
  outputs: {
    out: 'The envelope, 0 to 1 (times velocity). A control signal for modulation sockets.',
  },
  params: {
    attack: 'Time to rise from silence to full level.',
    decay: 'Time to fall from full level towards Sustain (to within 60 dB on the Exp curve).',
    sustain:
      'The level held while the key is down, 0 to 1. At 0 the note simply dies away (plucks, bells).',
    release: 'Time to fade to silence after the key is released.',
    velocitySens:
      'How much velocity matters when the Velocity input is connected: 0 = ignore it, 1 = level fully proportional to it.',
    curve: 'The shape of each segment.',
  },
  options: {
    curve: {
      exponential:
        'Natural-sounding: a fast-then-slow rise and decays that fall quickly at first, like real instruments.',
      linear: 'Straight lines at a constant rate.',
    },
  },
  tips: [
    'Drag the handles on the graph: Attack sets the attack time; the middle handle sets Decay (left/right) and Sustain (up/down); the last sets Release. Hold Shift after you start dragging for fine control; double-click a handle to reset it.',
    'Each voice has its own envelope, so chords and fast playing work naturally.',
    'A voice is freed once its envelope has fully released, so long releases keep voices busy.',
  ],
};
