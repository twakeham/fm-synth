import { describe, expect, it } from 'vitest';
import { hasNonFinite, magnitudeAt, peak } from '@/test/audio/analysis';
import { FILTER_MODES, Svf } from './svf';

const SR = 48_000;
const mode = (name: (typeof FILTER_MODES)[number]) => FILTER_MODES.indexOf(name);

/** Steady-state gain of the filter for a sine at `hz`. */
function gainAt(hz: number, name: (typeof FILTER_MODES)[number], cutoff: number, q = Math.SQRT1_2) {
  const svf = new Svf(SR);
  const out = new Float32Array(SR / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = svf.process(Math.sin((2 * Math.PI * hz * i) / SR), cutoff, q, mode(name));
  }
  return magnitudeAt(out.subarray(SR / 4), SR, hz);
}

describe('Svf', () => {
  it('low-pass: flat below the cutoff, −3 dB at it, −12 dB/octave above', () => {
    expect(gainAt(100, 'lowpass', 1000)).toBeCloseTo(1, 1);
    expect(gainAt(1000, 'lowpass', 1000)).toBeCloseTo(Math.SQRT1_2, 1);
    expect(gainAt(4000, 'lowpass', 1000)).toBeCloseTo(1 / 16, 1);
  });

  it('high-pass mirrors the low-pass', () => {
    expect(gainAt(10_000, 'highpass', 1000)).toBeCloseTo(1, 1);
    expect(gainAt(1000, 'highpass', 1000)).toBeCloseTo(Math.SQRT1_2, 1);
    expect(gainAt(250, 'highpass', 1000)).toBeCloseTo(1 / 16, 1);
  });

  it('band-pass peaks at unity on the cutoff; notch removes it', () => {
    expect(gainAt(1000, 'bandpass', 1000, 5)).toBeCloseTo(1, 1);
    expect(gainAt(3000, 'bandpass', 1000, 5)).toBeLessThan(0.1);
    expect(gainAt(1000, 'notch', 1000, 5)).toBeLessThan(0.02);
    expect(gainAt(3000, 'notch', 1000, 5)).toBeCloseTo(1, 1);
  });

  it('resonates: low-pass gain at the cutoff equals Q', () => {
    expect(gainAt(1000, 'lowpass', 1000, 10)).toBeCloseTo(10, 0);
  });

  it('stays stable with audio-rate cutoff and Q modulation, and clamps silly values', () => {
    const svf = new Svf(SR);
    const out = new Float32Array(SR);
    for (let i = 0; i < out.length; i++) {
      const sweep = Math.sin((2 * Math.PI * 300 * i) / SR);
      const cutoff = 5000 + 30_000 * sweep; // −25 kHz…35 kHz: clamped to 10 Hz…0.49 × SR
      out[i] = svf.process(Math.sign(Math.sin(i / 7)), cutoff, 20 + 25 * sweep, mode('lowpass'));
    }
    expect(hasNonFinite(out)).toBe(false);
    expect(peak(out)).toBeLessThan(100);
  });
});
