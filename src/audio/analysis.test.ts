import { describe, expect, it } from 'vitest';
import { levelOf, peakFrequency, toDb } from './analysis';

describe('levelOf', () => {
  it('reports RMS and peak in dBFS', () => {
    const sine = Float32Array.from({ length: 4800 }, (_, i) => Math.sin((2 * Math.PI * i) / 48));
    const { rmsDb, peakDb } = levelOf(sine);
    expect(peakDb).toBeCloseTo(0, 2);
    expect(rmsDb).toBeCloseTo(-3.01, 1);
  });

  it('reports -Infinity for silence', () => {
    expect(levelOf(new Float32Array(16))).toEqual({ rmsDb: -Infinity, peakDb: -Infinity });
    expect(toDb(0)).toBe(-Infinity);
  });
});

describe('peakFrequency', () => {
  const sampleRate = 48000;
  const bins = 4096; // fftSize 8192 → 5.86 Hz per bin
  const binHz = sampleRate / (2 * bins);

  it('interpolates between bins', () => {
    const spectrum = new Float32Array(bins).fill(-140);
    // Peak between bins 75 and 76, slightly closer to 75.
    spectrum[74] = -40;
    spectrum[75] = -10;
    spectrum[76] = -12;
    const hz = peakFrequency(spectrum, sampleRate)!;
    expect(hz).toBeGreaterThan(75 * binHz);
    expect(hz).toBeLessThan(75.5 * binHz);
  });

  it('returns null when everything is below the floor', () => {
    expect(peakFrequency(new Float32Array(bins).fill(-140), sampleRate)).toBeNull();
  });
});
