import type { NodeHelp } from '../types';

export const outputHelp: NodeHelp = {
  summary:
    'Sends sound to your speakers. Every patch has exactly one. A limiter protects your ears when several voices add up past full scale.',
  inputs: {
    in: 'The audio to play. Several wires can come in; they add together (all voices are summed here too).',
  },
  params: { volume: 'Master volume, 0 to 1.' },
  tips: [
    'Too loud or distorted with chords? Lower carrier levels or this Volume; the limiter squashes peaks rather than letting them clip.',
  ],
};
