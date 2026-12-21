import { describe, expect, it } from 'vitest';
import {
  SPECTRUM_MAX_HZ,
  SPECTRUM_MIN_HZ,
  amplitudeToY,
  columnFrequency,
  estimateFrequency,
  findSharedTrigger,
  findTrigger,
  peakAmplitude,
  spectrumPoints,
  updateClipHold,
  waveformPoints,
} from './draw';

const sine = (n: number, period: number, phase = 0) =>
  Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * (i + phase)) / period));

describe('findTrigger', () => {
  it('finds the first rising zero crossing', () => {
    // Half-sample phase offset so no sample lands exactly on zero: the crossing
    // falls between samples 74 and 75.
    expect(findTrigger(sine(400, 100, 25.5), 100)).toBe(75);
  });

  it('leaves room for the requested window, falling back to 0', () => {
    expect(findTrigger(sine(400, 100, 25), 330)).toBe(0);
    expect(findTrigger(new Float32Array(64), 16)).toBe(0);
  });
});

describe('waveformPoints', () => {
  it('maps ±1 to 90% of the half-height and returns one point per column', () => {
    const points = waveformPoints(Float32Array.from([1, -1]), 0, 2, 2, 100);
    expect(points).toEqual([5, 95]);
  });

  it('scales by the display range and pins values beyond it', () => {
    expect(waveformPoints(Float32Array.from([2, 1]), 0, 2, 2, 100, 2)).toEqual([5, 27.5]);
    expect(waveformPoints(Float32Array.from([2]), 0, 1, 1, 100, 1)).toEqual([5]);
    expect(amplitudeToY(1, 100, 2)).toBe(27.5);
  });

  it('centres silence and clamps out-of-range samples', () => {
    expect(waveformPoints(new Float32Array(8), 0, 8, 4, 100)).toEqual([50, 50, 50, 50]);
    expect(waveformPoints(Float32Array.from([5]), 0, 1, 1, 100)).toEqual([5]);
  });
});

describe('spectrum mapping', () => {
  it('spans 20 Hz to 20 kHz logarithmically', () => {
    expect(columnFrequency(0, 101)).toBeCloseTo(SPECTRUM_MIN_HZ);
    expect(columnFrequency(100, 101)).toBeCloseTo(SPECTRUM_MAX_HZ);
    expect(columnFrequency(50, 101)).toBeCloseTo(Math.sqrt(SPECTRUM_MIN_HZ * SPECTRUM_MAX_HZ));
  });

  it('places a tone peak in the column for its frequency', () => {
    const sampleRate = 48000;
    const bins = 4096;
    const spectrum = new Float32Array(bins).fill(-120);
    const bin = Math.round(1000 / (sampleRate / 2 / bins));
    spectrum[bin] = -6;
    const width = 300;
    const points = spectrumPoints(spectrum, sampleRate, width, 100);
    const loudest = points.indexOf(Math.min(...points));
    expect(columnFrequency(loudest, width)).toBeGreaterThan(950);
    expect(columnFrequency(loudest, width)).toBeLessThan(1050);
    expect(points[loudest]).toBeCloseTo(6, 0);
    expect(points[0]).toBe(100);
  });
});

it('peakAmplitude returns the largest absolute sample', () => {
  expect(peakAmplitude(Float32Array.from([0.1, -0.7, 0.3]))).toBeCloseTo(0.7);
});

describe('findSharedTrigger', () => {
  it('triggers on the first channel that has a signal', () => {
    const silent = new Float32Array(400);
    expect(findSharedTrigger([silent, sine(400, 100, 25.5)], 100)).toBe(75);
    expect(findSharedTrigger([silent, silent], 100)).toBe(0);
  });
});

describe('updateClipHold', () => {
  it('lights channels whose peak exceeds full scale and holds them for a while', () => {
    const hold = new Map<number, number>();
    expect(
      updateClipHold(
        hold,
        new Map([
          [0, 2],
          [1, 0.9],
          [2, 1],
        ]),
        0,
        1000,
      ),
    ).toEqual([0]);
    // Back under full scale, but still within the hold time.
    expect(updateClipHold(hold, new Map([[0, 0.5]]), 999, 1000)).toEqual([0]);
    expect(updateClipHold(hold, new Map([[0, 0.5]]), 1000, 1000)).toEqual([]);
  });

  it('reports several channels in order', () => {
    const hold = new Map<number, number>();
    expect(
      updateClipHold(
        hold,
        new Map([
          [3, 1.5],
          [1, 4],
        ]),
        0,
      ),
    ).toEqual([1, 3]);
  });
});

describe('estimateFrequency', () => {
  it('measures the fundamental from zero crossings', () => {
    expect(estimateFrequency(sine(4800, 48, 0.3), 48000)).toBeCloseTo(1000, 1);
  });

  it('returns null without at least two crossings', () => {
    expect(estimateFrequency(new Float32Array(100), 48000)).toBeNull();
  });
});
