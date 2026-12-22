import type { NodeHelp } from '../types';

export const arpHelp: NodeHelp = {
  summary:
    'Plays the notes you hold one at a time, in a repeating pattern, in time. Put it between the Keyboard and the Voices node.',
  inputs: { in: 'Notes to arpeggiate (from the Keyboard, or a Chord to arpeggiate whole chords).' },
  outputs: { out: 'The pattern’s notes, one step at a time. Connect to Voices or a Chord.' },
  params: {
    mode: 'The order the held notes are played in.',
    bpm: 'Tempo in beats (quarter notes) per minute.',
    division: 'How long each step is, as a note value at the tempo.',
    octaves: 'Repeats the pattern this many octaves up before starting again.',
    gate: 'How long each note sounds, as a percentage of its step. Lower is more staccato.',
    latch:
      'Keeps the pattern playing after you let go of the keys. The next key you press starts a new pattern.',
  },
  options: {
    mode: {
      up: 'Lowest to highest.',
      down: 'Highest to lowest.',
      updown: 'Up then down, without repeating the top and bottom notes.',
      downup: 'Down then up, without repeating the top and bottom notes.',
      played: 'In the order you pressed the keys.',
      random: 'A random held note each step.',
      chord: 'All held notes together on every step (a rhythmic repeat).',
    },
    division: {
      '1/4': 'Quarter notes: one step per beat.',
      '1/8': 'Eighth notes: two steps per beat.',
      '1/8T': 'Eighth-note triplets: three steps per beat.',
      '1/16': 'Sixteenth notes: four steps per beat.',
      '1/16T': 'Sixteenth-note triplets: six steps per beat.',
      '1/32': 'Thirty-second notes: eight steps per beat.',
    },
  },
  tips: [
    'The line under the settings shows one cycle of the pattern for a held C-E-G.',
    'New keys join the running pattern without restarting its timing.',
    'Steps are scheduled slightly ahead, so the pattern can carry on for up to 75 ms after you release.',
  ],
};
