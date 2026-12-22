import { describe, expect, it } from 'vitest';
import { estimateFrequency, hasNonFinite, magnitudeAt, peak } from '@/test/audio/analysis';
import { OperatorCore, WAVEFORMS, polyBlep, waveSample } from './operatorCore';

const SAMPLE_RATE = 48_000;
const wave = (name: (typeof WAVEFORMS)[number]) => WAVEFORMS.indexOf(name);

function run(
  hz: number,
  {
    seconds = 0.5,
    pm = (_i: number): number => 0,
    feedback = 0,
    waveform = 0,
  }: { seconds?: number; pm?: (i: number) => number; feedback?: number; waveform?: number } = {},
): Float32Array {
  const core = new OperatorCore(SAMPLE_RATE);
  const out = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  for (let i = 0; i < out.length; i++) out[i] = core.step(hz, pm(i), feedback, waveform);
  return out;
}

describe('waveSample', () => {
  it('aligns every waveform to rise through zero at phase 0', () => {
    for (const name of ['sine', 'triangle', 'square'] as const) {
      expect(waveSample(wave(name), 0.25, 0)).toBeCloseTo(1, 6);
      expect(waveSample(wave(name), 0.75, 0)).toBeCloseTo(-1, 6);
    }
    expect(waveSample(wave('sawtooth'), 0.25, 0)).toBeCloseTo(0.5, 6);
    expect(waveSample(wave('sine'), 0, 0)).toBeCloseTo(0, 6);
    expect(waveSample(wave('triangle'), 0, 0)).toBeCloseTo(0, 6);
    expect(waveSample(wave('triangle'), 0.1, 0)).toBeGreaterThan(0);
    expect(waveSample(wave('sawtooth'), 0, 0)).toBeCloseTo(0, 6);
  });

  it('smooths the saw and square jumps with PolyBLEP', () => {
    const dt = 0.05;
    // Either side of the saw's jump at 0.5, the corrected value meets in the middle.
    expect(waveSample(wave('sawtooth'), 0.5 - dt / 2, dt)).toBeCloseTo(0.7, 2);
    expect(waveSample(wave('sawtooth'), 0.5 + dt / 2, dt)).toBeCloseTo(-0.7, 2);
    expect(Math.abs(waveSample(wave('square'), 1 - 1e-9, dt))).toBeLessThan(1e-6);
    expect(polyBlep(0.3, dt)).toBe(0);
    expect(polyBlep(0.3, 0)).toBe(0);
  });
});

describe('OperatorCore', () => {
  it('plays a sine at the requested frequency', () => {
    const out = run(1000);
    expect(estimateFrequency(out, SAMPLE_RATE)).toBeCloseTo(1000, 1);
    expect(peak(out)).toBeCloseTo(1, 3);
  });

  it('adds phase modulation in radians', () => {
    const plain = run(100, { seconds: 0.01 });
    const shifted = run(100, { seconds: 0.01, pm: () => Math.PI / 2 });
    // sin(x + π/2) = cos(x)
    expect(shifted[0]).toBeCloseTo(1, 6);
    expect(shifted[120]).toBeCloseTo(Math.cos(2 * Math.PI * 100 * (120 / SAMPLE_RATE)), 5);
    expect(plain[0]).toBeCloseTo(0, 6);
  });

  it('produces Bessel-function sidebands for sine phase modulation', () => {
    const fc = 1000;
    const fm = 200;
    const index = 1.5;
    const out = run(fc, {
      pm: (i) => index * Math.sin((2 * Math.PI * fm * i) / SAMPLE_RATE),
    });
    // J0(1.5), J1(1.5), J2(1.5)
    expect(magnitudeAt(out, SAMPLE_RATE, fc)).toBeCloseTo(0.5118, 2);
    expect(magnitudeAt(out, SAMPLE_RATE, fc + fm)).toBeCloseTo(0.5579, 2);
    expect(magnitudeAt(out, SAMPLE_RATE, fc - fm)).toBeCloseTo(0.5579, 2);
    expect(magnitudeAt(out, SAMPLE_RATE, fc + 2 * fm)).toBeCloseTo(0.2321, 2);
  });

  it('adds harmonics with feedback while staying clean, bounded and finite', () => {
    const clean = run(500);
    const fed = run(500, { feedback: 1 });
    expect(magnitudeAt(clean, SAMPLE_RATE, 1000)).toBeLessThan(0.001);
    expect(magnitudeAt(fed, SAMPLE_RATE, 1000)).toBeGreaterThan(0.2);
    expect(magnitudeAt(fed, SAMPLE_RATE, 1500)).toBeGreaterThan(0.1);
    // Saw-like rather than chaotic: harmonic, with little sample-to-sample jitter.
    expect(magnitudeAt(fed, SAMPLE_RATE, 1250)).toBeLessThan(0.005);
    let jitter = 0;
    let power = 0;
    for (let i = 1; i < fed.length; i++) {
      jitter += (fed[i]! - fed[i - 1]!) ** 2;
      power += fed[i]! ** 2;
    }
    expect(jitter / power).toBeLessThan(0.2);
    expect(hasNonFinite(fed)).toBe(false);
    expect(peak(fed)).toBeLessThanOrEqual(1);
  });

  it('keeps a high saw quieter above Nyquist than a naive saw would be', () => {
    // A 5 kHz naive saw at 48 kHz has its 5th harmonic (25 kHz) alias to 23 kHz.
    const out = run(5000, { waveform: wave('sawtooth') });
    const fundamental = magnitudeAt(out, SAMPLE_RATE, 5000);
    expect(fundamental).toBeCloseTo(2 / Math.PI, 1);
    expect(magnitudeAt(out, SAMPLE_RATE, 23_000) / fundamental).toBeLessThan(0.08);
  });
});
