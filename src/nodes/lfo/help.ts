import type { NodeHelp } from '../types';

export const lfoHelp: NodeHelp = {
  summary:
    'A slow oscillator for movement: wire it into a modulation socket for vibrato (operator Freq or Detune), tremolo (Gain) or wah (Filter cutoff).',
  inputs: {
    sync: 'Restarts the cycle on each rising edge (e.g. Voices › Gate, so every note starts the same).',
  },
  outputs: { out: 'The wave, scaled by Depth: −Depth…+Depth when bipolar, 0…Depth when not.' },
  params: {
    shape: 'The wave shape.',
    rate: 'Cycles per second.',
    depth: 'Output size, 0 to 1. The wire’s depth pill sets how much that moves the target.',
    bipolar: 'On: swings above and below zero. Off: only upwards from zero.',
  },
  options: {
    shape: {
      sine: 'Smooth and even: natural vibrato.',
      triangle: 'Linear up and down.',
      sawtooth: 'Ramps up, then snaps back.',
      square: 'Jumps between two values: trills.',
      sampleHold: 'A new random value each cycle: stepped, random modulation.',
    },
  },
};
