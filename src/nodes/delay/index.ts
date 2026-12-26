import { Repeat2 } from 'lucide-react';
import { choice, num, port } from '../spec';
import type { NodeDefinition } from '../types';
import { createDelayAudio } from './audio';
import { delayHelp } from './help';

export const delayNode: NodeDefinition = {
  type: 'delay',
  label: 'Delay',
  description:
    'Stereo feedback delay (mono or ping-pong) with tone and wet/dry mix. Its input may close a feedback loop.',
  category: 'effect',
  icon: Repeat2,
  keywords: ['echo', 'repeat'],
  defaultDomain: 'global',
  inputs: [port('in', 'In', 'audio', { feedback: true })],
  outputs: [port('out', 'Out', 'audio')],
  params: [
    choice(
      'stereo',
      'Mode',
      [
        ['mono', 'Mono'],
        ['pingpong', 'Ping-pong'],
      ],
      'mono',
    ),
    num('time', 'Time', 0.001, 2, 0.3, { unit: 's', curve: 'exponential' }),
    num('feedback', 'Feedback', 0, 0.95, 0.4),
    num('tone', 'Tone', 200, 20000, 8000, { unit: 'Hz', curve: 'exponential' }),
    num('mix', 'Mix', 0, 1, 0.3),
  ],
  paramGroups: [
    { label: 'Echo', params: ['stereo', 'time', 'feedback', 'tone'] },
    { label: 'Mix', params: ['mix'] },
  ],
  createAudio: createDelayAudio,
  help: delayHelp,
};
