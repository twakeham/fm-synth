import { describe, expect, it } from 'vitest';
import { estimateFrequency } from '@/test/audio/analysis';
import { LFO_SHAPES, LfoCore } from './lfoCore';

const SR = 1000;
const shape = (name: (typeof LFO_SHAPES)[number]) => LFO_SHAPES.indexOf(name);

function run(core: LfoCore, samples: number, rate: number) {
  return Float32Array.from({ length: samples }, () => core.step(rate, 0, shape('sine')));
}

describe('LfoCore', () => {
  it('cycles at the rate, starting each shape at zero and rising', () => {
    const out = run(new LfoCore(SR), 4000, 5);
    expect(estimateFrequency(out, SR)).toBeCloseTo(5, 1);
    for (const name of ['sine', 'triangle', 'sawtooth'] as const) {
      const core = new LfoCore(SR);
      expect(core.step(1, 0, shape(name))).toBeCloseTo(0, 6);
      expect(core.step(1, 0, shape(name))).toBeGreaterThan(0);
    }
    expect(new LfoCore(SR).step(1, 0, shape('square'))).toBe(1);
  });

  it('restarts the cycle on a rising sync edge only', () => {
    const core = new LfoCore(SR);
    for (let i = 0; i < 100; i++) core.step(2, 0, shape('sawtooth'));
    const before = core.step(2, 0, shape('sawtooth'));
    expect(before).toBeCloseTo(0.4, 2);
    expect(core.step(2, 1, shape('sawtooth'))).toBeCloseTo(0, 6);
    // Held high: no further restarts.
    core.step(2, 1, shape('sawtooth'));
    expect(core.step(2, 1, shape('sawtooth'))).toBeCloseTo(0.008, 6);
  });

  it('samples and holds a new random value each cycle and on sync', () => {
    const values = [0.25, 0.75, 0.5, 1];
    const core = new LfoCore(1024, () => values.shift()!);
    const hold = shape('sampleHold');
    // 8 Hz at 1024 Hz: exactly 128 samples per cycle.
    const first = Array.from({ length: 128 }, () => core.step(8, 0, hold));
    expect(new Set(first)).toEqual(new Set([-0.5]));
    expect(core.step(8, 0, hold)).toBe(0.5);
    expect(core.step(8, 1, hold)).toBe(0);
  });

  it('stands still at rate 0 and treats negative rates as 0', () => {
    const core = new LfoCore(SR);
    core.step(250, 0, shape('sine'));
    const a = core.step(0, 0, shape('sine'));
    expect(core.step(-5, 0, shape('sine'))).toBe(a);
    expect(a).toBeCloseTo(1, 6);
  });
});
