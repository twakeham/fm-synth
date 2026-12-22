import type { NodeHelp } from '../types';

export const operatorHelp: NodeHelp = {
  summary:
    'The building block of FM synthesis: an oscillator. As a carrier its output is what you hear; as a modulator, wired into another operator’s FM input, it wobbles that operator’s phase, adding overtones. Use several operators and wire modulators into carriers.',
  inputs: {
    pitch:
      'The note frequency, usually from Voices › Pitch. In Ratio mode the operator plays this × Ratio. If nothing is connected it plays 440 Hz × Ratio.',
    fm: 'Phase modulation: wire modulators here. The wire’s FM index pill sets the depth (the peak phase swing in radians per unit of modulator), so the timbre stays the same at every pitch. Around 1 is warm, 3–5 bright, 8+ clangorous. Several modulators add together.',
  },
  outputs: {
    out: 'The oscillator’s audio, scaled by Level. Route carriers (through a VCA) to the Output, and modulators into other operators’ FM inputs.',
  },
  params: {
    waveform:
      'The shape of the oscillator. Classic FM uses sine; other shapes add harmonics of their own.',
    mode: 'Whether the frequency follows the played note or stays fixed.',
    ratio:
      'Frequency relative to the note in Ratio mode: 1 = the note, 2 = an octave up, 0.5 = an octave down. Whole numbers sound harmonic; values like 3.5 or 1.41 sound bell-like or metallic.',
    frequency:
      'The frequency in Fixed mode. Its modulation socket adds Hz in either mode: use it for vibrato or pitch sweeps (a constant Hz shift detunes high notes less than low ones). For FM timbres use the FM input instead.',
    detune:
      'Fine-tunes the pitch in cents (100 = one semitone). Slight detune between operators adds movement.',
    level:
      'Output level. On a modulator it scales the modulation index of every FM wire it feeds: set it to 0 and wire an envelope into its socket to make the brightness change over each note.',
    feedback:
      'The operator modulates its own phase: 0 = pure wave, rising to a bright, saw-like buzz at 1 (with a sine). Modulate it with an envelope for a tone that brightens or mellows.',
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
    'Basic 2-operator FM: Voices › Pitch into both operators’ Pitch; modulator Out → carrier FM; carrier → VCA → Output. Drag the FM index pill on the wire to make it brighter or duller.',
    'Several modulators can feed the same socket; they add together. Chains work too: Op 3 → Op 2 → Op 1.',
    'Import examples/3-op-fm-bell.fmpatch.json for a complete 3-operator patch.',
  ],
};
