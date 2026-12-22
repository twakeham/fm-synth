import type { NodeHelp } from '../types';

export const lfoHelp: NodeHelp = {
  summary:
    'A slow oscillator for movement: wire it into a modulation socket for vibrato (operator Freq or Detune), tremolo (Gain or Level), or a timbre that breathes (a modulator’s Level, or operator Feedback).',
  inputs: {
    sync: 'Restarts the cycle on each rising edge, e.g. Voices › Gate so every note starts its wobble from the same point. Shared: any new note restarts it for everyone; Per voice: each note restarts its own.',
  },
  outputs: { out: 'The wave, scaled by Depth: −Depth…+Depth when bipolar, 0…Depth when not.' },
  params: {
    shape: 'The wave shape.',
    rate: 'Cycles per second. Its socket adds Hz: wire an envelope in to speed the wobble up or slow it down over a note.',
    depth:
      'Output size, 0 to 1. The wire’s depth pill sets how much that moves the target. Set it to 0 and wire an envelope into its socket for vibrato that fades in.',
    bipolar: 'On: swings above and below zero. Off: only upwards from zero.',
    domain:
      'Whether all notes share one LFO or each voice gets its own. Per voice needs a Voices node; it makes everything the LFO feeds run per voice too.',
  },
  options: {
    shape: {
      sine: 'Smooth and even: natural vibrato.',
      triangle: 'Linear up and down.',
      sawtooth: 'Ramps up, then snaps back.',
      square: 'Jumps between two values: trills.',
      sampleHold: 'A new random value each cycle: stepped, random modulation.',
    },
    domain: {
      global: 'One LFO for the whole patch: every note wobbles together.',
      voice: 'One LFO per voice: with Sync from Voices › Gate, each note’s wobble starts fresh.',
    },
  },
};
