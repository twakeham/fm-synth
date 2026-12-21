import { Piano } from 'lucide-react';
import { num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { createKeyboardAudio } from './audio';

export const keyboardNode: NodeDefinition = {
  type: 'keyboard',
  label: 'Keyboard / MIDI In',
  description: 'Pitch, gate, velocity and aftertouch from the on-screen keyboard or MIDI.',
  category: 'io',
  icon: Piano,
  keywords: ['midi', 'note', 'input', 'keys', 'gate', 'pitch'],
  defaultDomain: 'voice',
  singleton: true,
  inputs: [],
  outputs: [
    port('pitch', 'Pitch', 'pitch'),
    port('gate', 'Gate', 'gate'),
    port('velocity', 'Velocity', 'control'),
    port('aftertouch', 'Aftertouch', 'control'),
  ],
  params: [num('transpose', 'Transpose', -24, 24, 0, { step: 1, unit: 'st', modulatable: false })],
  createAudio: createKeyboardAudio,
};
