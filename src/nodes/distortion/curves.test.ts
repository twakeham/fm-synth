import { describe, expect, it } from 'vitest';
import { DRIVE_MAX, shape, shaperCurve } from './curves';

describe('distortion curves', () => {
  it('soft-clips with tanh, hard-clips at ±1, and folds peaks back', () => {
    expect(shape('soft', 0.1)).toBeCloseTo(Math.tanh(0.1), 9);
    expect(shape('soft', 50)).toBeCloseTo(1, 6);
    expect(shape('hard', 0.5)).toBe(0.5);
    expect(shape('hard', -3)).toBe(-1);
    expect(shape('fold', 0.5)).toBeCloseTo(0.5, 9);
    expect(shape('fold', 1.5)).toBeCloseTo(0.5, 9);
    expect(shape('fold', 3)).toBeCloseTo(-1, 9);
    expect(shape('fold', -1.5)).toBeCloseTo(-0.5, 9);
  });

  it('spans ±DRIVE_MAX across the WaveShaper curve, passing through 0', () => {
    const curve = shaperCurve('hard');
    const middle = (curve.length - 1) / 2;
    expect(curve[middle]).toBe(0);
    // One drive unit from the middle is u = 1: the hard-clip knee.
    const at = (u: number) => curve[middle + Math.round((middle * u) / DRIVE_MAX)]!;
    expect(at(1)).toBeCloseTo(1, 2);
    expect(at(0.5)).toBeCloseTo(0.5, 2);
    expect(at(DRIVE_MAX)).toBe(1);
    expect(shaperCurve('hard')).toBe(curve);
  });
});
