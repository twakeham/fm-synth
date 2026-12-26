import { AudioWaveform } from 'lucide-react';
import { choice, num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { operatorHelp } from './help';
import { createOperatorAudio } from './audio';
import workletUrl from './operator.worklet.ts?worker&url';

export const operatorNode: NodeDefinition = {
  type: 'operator',
  label: 'Operator',
  description:
    'FM operator: a phase-modulated oscillator whose frequency follows pitch × ratio or a fixed Hz.',
  category: 'source',
  icon: AudioWaveform,
  keywords: ['oscillator', 'osc', 'carrier', 'modulator', 'vco', 'sine'],
  defaultDomain: 'voice',
  inputs: [
    port('pitch', 'Pitch', 'pitch'),
    port('fm', 'FM', 'audio', {
      amount: num('fm:amount', 'FM index', -16, 16, 1, {
        curve: 'cubic',
        description: 'Modulation index: peak phase deviation in radians per unit of modulator.',
      }),
    }),
  ],
  outputs: [port('out', 'Out', 'audio')],
  params: [
    choice(
      'waveform',
      'Wave',
      [
        ['sine', 'Sine'],
        ['triangle', 'Triangle'],
        ['sawtooth', 'Saw'],
        ['square', 'Square'],
      ],
      'sine',
    ),
    choice(
      'mode',
      'Mode',
      [
        ['ratio', 'Ratio'],
        ['fixed', 'Fixed'],
      ],
      'ratio',
    ),
    num('ratio', 'Ratio', 0.125, 32, 1, { step: 0.001, curve: 'exponential', precision: 3 }),
    num('frequency', 'Freq', 1, 20000, 440, { unit: 'Hz', curve: 'exponential' }),
    num('detune', 'Detune', -100, 100, 0, { unit: 'ct', step: 0.1, precision: 1 }),
    num('level', 'Level', 0, 1, 1, { description: 'Output level; modulate for AM.' }),
    num('feedback', 'Feedback', 0, 1, 0, {
      feedback: true,
      description: 'Self-modulation amount; its input may close a feedback loop.',
    }),
  ],
  paramGroups: [
    { label: 'Tuning', params: ['mode', 'ratio', 'frequency', 'detune'] },
    { label: 'Tone', params: ['waveform', 'feedback'] },
    { label: 'Output', params: ['level'] },
  ],
  createAudio: createOperatorAudio,
  worklets: [workletUrl],
  help: operatorHelp,
};
