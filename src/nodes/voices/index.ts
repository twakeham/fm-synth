import { Layers } from 'lucide-react';
import { DEFAULT_VOICE_COUNT } from '@/audio/voices';
import { num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { voicesHelp } from './help';
import { createVoicesAudio } from './audio';

export const voicesNode: NodeDefinition = {
  type: 'voices',
  label: 'Voices',
  description:
    'Turns notes into per-voice signals: pitch, gate, trigger, velocity and aftertouch. Everything downstream is copied once per voice. Wire Notes from the Keyboard (optionally through Chord / Arpeggiator). Trig pulses on every note-on (even legato) for envelope Retrig.',
  category: 'notes',
  icon: Layers,
  keywords: ['voice', 'poly', 'polyphony', 'note', 'pitch', 'gate', 'trigger', 'velocity', 'cv'],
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
  // Notes have to come from somewhere: dropping in Voices brings a wired Keyboard along.
  companion: { type: 'keyboard', output: 'notes', input: 'notes', offset: { x: -240, y: 0 } },
  createAudio: createVoicesAudio,
  help: voicesHelp,
};
