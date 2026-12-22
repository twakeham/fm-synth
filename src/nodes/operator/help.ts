import type { NodeHelp } from '../types';

export const operatorHelp: NodeHelp = {
  summary:
    'The building block of FM synthesis: an oscillator. As a carrier its output is what you hear; as a modulator its output wobbles another operator’s frequency, adding overtones. Use several operators and wire modulators into carriers.',
  inputs: {
    pitch:
      'The note frequency, usually from Voices › Pitch. In Ratio mode the operator plays this × Ratio. If nothing is connected it plays 440 Hz × Ratio.',
    fm: 'Audio added directly to the frequency (±1 Hz per unit for now; proper FM depth arrives in Phase 5). For audible FM today, wire modulators into the Freq socket instead.',
  },
  outputs: {
    out: 'The oscillator’s audio, scaled by Level. Route carriers (through a VCA) to the Output, and modulators into other operators’ Freq sockets.',
  },
  params: {
    waveform:
      'The shape of the oscillator. Classic FM uses sine; other shapes add harmonics of their own.',
    mode: 'Whether the frequency follows the played note or stays fixed.',
    ratio:
      'Frequency relative to the note in Ratio mode: 1 = the note, 2 = an octave up, 0.5 = an octave down. Whole numbers sound harmonic; values like 3.5 or 1.41 sound bell-like or metallic.',
    frequency:
      'The frequency in Fixed mode. Its modulation socket is where FM happens today: a modulator wired here adds its output × the wire’s depth (in Hz), in either mode.',
    detune:
      'Fine-tunes the pitch in cents (100 = one semitone). Slight detune between operators adds movement.',
    level:
      'Output level. On a modulator this is the modulation index: higher = brighter. Set it to 0 and wire an envelope into its socket to make brightness change over each note.',
    feedback: 'Self-modulation for a buzzier, saw-like tone. Not built yet (Phase 5).',
  },
  options: {
    waveform: {
      sine: 'Pure tone with no overtones: the classic FM building block.',
      triangle: 'Soft, with a few odd harmonics.',
      sawtooth: 'Bright and buzzy: every harmonic.',
      square: 'Hollow: odd harmonics only.',
    },
    mode: {
      ratio: 'Frequency = Pitch × Ratio, so it follows the keyboard.',
      fixed:
        'Frequency = Freq in Hz, whatever note is played (good for noisy or drum-like modulators).',
    },
  },
  tips: [
    'Basic 2-operator FM: Voices › Pitch into both operators’ Pitch; modulator Out → carrier Freq socket; carrier → VCA → Output. Drag the depth pill on the modulation wire to make it brighter or duller.',
    'Several modulators can feed the same socket; they add together. Chains work too: Op 3 → Op 2 → Op 1.',
    'Import examples/3-op-fm-bell.fmpatch.json for a complete 3-operator patch.',
  ],
};
