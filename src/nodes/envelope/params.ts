import { choice, num } from '../spec';

export const ATTACK = num('attack', 'Attack', 0.001, 10, 0.01, { unit: 's', curve: 'exponential' });
export const DECAY = num('decay', 'Decay', 0.001, 10, 0.2, { unit: 's', curve: 'exponential' });
export const SUSTAIN = num('sustain', 'Sustain', 0, 1, 0.7);
export const RELEASE = num('release', 'Release', 0.001, 20, 0.5, {
  unit: 's',
  curve: 'exponential',
});

export const ENVELOPE_PARAMS = [
  ATTACK,
  DECAY,
  SUSTAIN,
  RELEASE,
  num('velocitySens', 'Vel. sens', 0, 1, 0.5, {
    modulatable: false,
    description: 'How much the Velocity input scales the envelope (unconnected = full level).',
  }),
  choice(
    'curve',
    'Curve',
    [
      ['exponential', 'Exp'],
      ['linear', 'Linear'],
    ],
    'exponential',
  ),
] as const;
