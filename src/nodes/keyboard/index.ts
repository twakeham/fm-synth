import { Piano } from 'lucide-react';
import { DEFAULT_VOICE_COUNT } from '@/audio/voices';
import { num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { createKeyboardAudio } from './audio';

export const keyboardNode: NodeDefinition = {
  type: 'keyboard',
  label: 'Keyboard / MIDI In',
  description:
    'Pitch, gate, trigger, velocity and aftertouch from the on-screen keyboard or MIDI. With Notes connected (e.g. from a Chord node) it plays those notes instead. Trig pulses on every note-on (even legato) for envelope Retrig.',
  category: 'io',
  icon: Piano,
  keywords: ['midi', 'note', 'input', 'keys', 'gate', 'pitch', 'trigger'],
  defaultDomain: 'voice',
  voiceSource: true,
  singleton: true,
  inputs: [port('notes', 'Notes', 'notes')],
  noteInput: 'notes',
  outputs: [
    port('pitch', 'Pitch', 'pitch'),
    port('gate', 'Gate', 'gate'),
    port('trigger', 'Trig', 'gate'),
    port('velocity', 'Velocity', 'control'),
    port('aftertouch', 'Aftertouch', 'control'),
  ],
  params: [
    num('voices', 'Voices', 1, 16, DEFAULT_VOICE_COUNT, {
      step: 1,
      modulatable: false,
      description:
        'Polyphony: how many notes can sound at once. 1 = mono (legato, last-note priority).',
    }),
    num('transpose', 'Transpose', -24, 24, 0, { step: 1, unit: 'st', modulatable: false }),
  ],
  createAudio: createKeyboardAudio,
};
