/*
 * Noise generators for the Noise node's looping buffers. Pure functions (the
 * random source is injectable) so unit tests can check spectra.
 */

export const NOISE_COLORS = ['white', 'pink', 'brown'] as const;
export type NoiseColor = (typeof NOISE_COLORS)[number];

/** `length` samples of `color` noise, normalised to a peak of 1. */
export function generateNoise(
  color: NoiseColor,
  length: number,
  random: () => number = Math.random,
): Float32Array {
  const out = new Float32Array(length);
  const white = () => random() * 2 - 1;
  if (color === 'pink') {
    // Paul Kellet's refined pink filter: −3 dB/octave within ±0.05 dB above ~10 Hz.
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const w = white();
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
    }
  } else if (color === 'brown') {
    // Leaky integrator: −6 dB/octave above a few Hz, without drifting off.
    let y = 0;
    for (let i = 0; i < length; i++) {
      y = 0.998 * y + 0.02 * white();
      out[i] = y;
    }
  } else {
    for (let i = 0; i < length; i++) out[i] = white();
  }
  removeDc(out);
  normalise(out);
  return out;
}

function removeDc(samples: Float32Array): void {
  let sum = 0;
  for (const s of samples) sum += s;
  const mean = sum / samples.length;
  for (let i = 0; i < samples.length; i++) samples[i]! -= mean;
}

function normalise(samples: Float32Array): void {
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  if (peak > 0) for (let i = 0; i < samples.length; i++) samples[i]! /= peak;
}
