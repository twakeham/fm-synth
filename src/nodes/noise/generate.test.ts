import { describe, expect, it } from 'vitest';
import { magnitudeAt, peak } from '@/test/audio/analysis';
import { NOISE_COLORS, generateNoise } from './generate';

const SR = 48_000;

/** Deterministic 0–1 random source (mulberry32). */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mean power per frequency across an octave starting at `from` Hz. */
function bandPower(samples: Float32Array, from: number): number {
  let sum = 0;
  const bins = 64;
  for (let i = 0; i < bins; i++) sum += magnitudeAt(samples, SR, from * 2 ** (i / bins)) ** 2;
  return sum / bins;
}

describe('generateNoise', () => {
  it.each([
    ['white', 0],
    ['pink', -6],
    ['brown', -12],
  ] as const)('%s noise falls %i dB over two octaves', (color, db) => {
    const samples = generateNoise(color, 1 << 16, seeded(7));
    const slope = 10 * Math.log10(bandPower(samples, 2000) / bandPower(samples, 500));
    expect(Math.abs(slope - db)).toBeLessThan(1.5);
  });

  it('is normalised to a peak of 1 with no DC offset', () => {
    for (const color of NOISE_COLORS) {
      const samples = generateNoise(color, 1 << 14, seeded(3));
      expect(peak(samples)).toBeCloseTo(1, 6);
      expect(Math.abs(samples.reduce((a, b) => a + b, 0) / samples.length)).toBeLessThan(1e-6);
    }
  });
});
