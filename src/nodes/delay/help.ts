import type { NodeHelp } from '../types';

export const delayHelp: NodeHelp = {
  summary:
    'Echoes: repeats the sound after a delay, each repeat quieter (and darker) than the last. Usually placed after the voices, before the Output, so echoes ring on after notes end.',
  inputs: {
    in: 'The audio to echo. This input may be part of a feedback loop (wiring the output back in is allowed).',
  },
  outputs: { out: 'The original and the echoes, mixed. Stereo in Ping-pong mode.' },
  params: {
    stereo: 'Whether echoes stay where the sound is or bounce between left and right.',
    time: 'Time between echoes. Its socket adds seconds: a slow LFO at a few milliseconds of depth on a short time gives chorus or flanging.',
    feedback:
      'How much of each echo is fed back for another repeat. Higher = more, longer-lasting repeats. Modulating it above 1 makes the echoes build up, but a limiter in the loop keeps them from running away.',
    tone: 'A low-pass filter on every repeat: lower values make each echo darker than the one before, like tape or analogue delays. 20 kHz keeps them bright.',
    mix: 'Balance between the original (0) and the echoes (1).',
  },
  options: {
    stereo: {
      mono: 'One echo line; a stereo input stays stereo.',
      pingpong:
        'Echoes alternate left, right, left…: the first after Time on the left, the next after 2 × Time on the right.',
    },
  },
  tips: [
    'Delay is shared by all voices (it sums them), so released notes keep echoing while new notes play.',
    'For a slapback: Time 0.08–0.12 s, Feedback 0, Mix 0.3.',
  ],
};
