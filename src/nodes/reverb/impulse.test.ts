import { describe, expect, it } from 'vitest';
import { magnitudeAt } from '@/test/audio/analysis';
import { generateImpulse, preDelaySeconds } from './impulse';

const SR = 16_000;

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

const impulse = (options: { size?: number; decay?: number; damping?: number } = {}) =>
  generateImpulse({
    sampleRate: SR,
    size: 0.5,
    decay: 1,
    damping: 0,
    random: seeded(11),
    ...options,
  });

/** Energy (dB) in a 50 ms window starting at `seconds`. */
function energyDb(samples: Float32Array, seconds: number) {
  const from = Math.round(seconds * SR);
  let sum = 0;
  for (const s of samples.subarray(from, from + SR / 20)) sum += s * s;
  return 10 * Math.log10(sum);
}

describe('generateImpulse', () => {
  it('decays by 60 dB over Decay seconds, with unit energy per channel', () => {
    for (const decay of [0.5, 2]) {
      const [left] = impulse({ decay });
      const start = preDelaySeconds(0.5) + 0.1;
      const drop = energyDb(left!, start) - energyDb(left!, start + decay / 2);
      expect(drop).toBeGreaterThan(24);
      expect(drop).toBeLessThan(36);
      expect(left!.reduce((sum, s) => sum + s * s, 0)).toBeCloseTo(1, 6);
    }
  });

  it('waits longer before the reverb starts as Size grows', () => {
    const firstSound = (size: number) => impulse({ size })[0]!.findIndex((s) => s !== 0) / SR;
    expect(firstSound(0)).toBeCloseTo(preDelaySeconds(0), 2);
    expect(firstSound(1)).toBeCloseTo(preDelaySeconds(1), 2);
    expect(firstSound(1)).toBeGreaterThan(firstSound(0) + 0.03);
  });

  it('loses highs faster with Damping', () => {
    const late = (damping: number) => {
      const tail = impulse({ damping })[0]!.subarray(Math.round(0.5 * SR), Math.round(0.8 * SR));
      return magnitudeAt(tail, SR, 5000) / magnitudeAt(tail, SR, 300);
    };
    expect(late(1)).toBeLessThan(late(0) / 4);
  });

  it('gives each channel a different tail (wide stereo)', () => {
    const [left, right] = impulse();
    let lr = 0;
    let ll = 0;
    let rr = 0;
    for (let i = 0; i < left!.length; i++) {
      lr += left![i]! * right![i]!;
      ll += left![i]! ** 2;
      rr += right![i]! ** 2;
    }
    expect(Math.abs(lr / Math.sqrt(ll * rr))).toBeLessThan(0.2);
  });
});
