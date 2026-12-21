import { describe, expect, it } from 'vitest';
import {
  clampNumber,
  coerceParamValue,
  defaultParamValues,
  formatParamValue,
  fromNormalized,
  isModulatable,
  modulationAmountSpec,
  toNormalized,
} from './params';
import type { EnumParamSpec, NumberParamSpec } from './types';

const linear: NumberParamSpec = {
  kind: 'number',
  id: 'l',
  label: 'L',
  min: -1,
  max: 1,
  default: 0,
};
const exp: NumberParamSpec = {
  kind: 'number',
  id: 'f',
  label: 'F',
  min: 20,
  max: 20000,
  default: 440,
  unit: 'Hz',
  curve: 'exponential',
};
const stepped: NumberParamSpec = {
  kind: 'number',
  id: 's',
  label: 'S',
  min: 0,
  max: 1,
  default: 0,
  step: 0.25,
};
const choice: EnumParamSpec = {
  kind: 'enum',
  id: 'e',
  label: 'E',
  options: [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
  ],
  default: 'a',
};

describe('param helpers', () => {
  it('clamps to range, snaps to step and rejects non-finite values', () => {
    expect(clampNumber(linear, 5)).toBe(1);
    expect(clampNumber(linear, -5)).toBe(-1);
    expect(clampNumber(stepped, 0.6)).toBe(0.5);
    expect(clampNumber(stepped, 0.9)).toBe(1);
    expect(clampNumber(linear, Number.NaN)).toBe(0);
  });

  it('coerces values to the spec, falling back to defaults', () => {
    expect(coerceParamValue(linear, 3)).toBe(1);
    expect(coerceParamValue(linear, 'x')).toBe(0);
    expect(coerceParamValue(choice, 'b')).toBe('b');
    expect(coerceParamValue(choice, 'z')).toBe('a');
    expect(coerceParamValue({ kind: 'boolean', id: 'b', label: 'B', default: true }, 1)).toBe(true);
  });

  it('maps linear and exponential ranges to 0..1 and back', () => {
    expect(toNormalized(linear, 0)).toBe(0.5);
    expect(fromNormalized(linear, 0.75)).toBe(0.5);
    // Exponential: geometric midpoint of 20..20000 is 632.46 Hz.
    expect(fromNormalized(exp, 0.5)).toBeCloseTo(632.46, 1);
    expect(toNormalized(exp, 632.456)).toBeCloseTo(0.5, 4);
    for (const v of [20, 100, 440, 5000, 20000]) {
      expect(fromNormalized(exp, toNormalized(exp, v))).toBeCloseTo(v, 6);
    }
  });

  it('formats values with units, unit scaling and enum labels', () => {
    expect(formatParamValue(exp, 440)).toBe('440 Hz');
    expect(formatParamValue(exp, 2000)).toBe('2.00 kHz');
    expect(formatParamValue({ ...linear, unit: 's' }, 0.25)).toBe('250 ms');
    expect(formatParamValue(linear, 0.5)).toBe('0.50');
    expect(formatParamValue({ ...linear, precision: 3 }, 0.5)).toBe('0.500');
    expect(formatParamValue(choice, 'b')).toBe('Beta');
    expect(formatParamValue({ ...linear, step: 1, unit: 'st' }, 12)).toBe('12 st');
    expect(formatParamValue({ ...linear, step: 1 }, -2)).toBe('-2');
  });

  it('reports modulatable params and default values', () => {
    expect(isModulatable(linear)).toBe(true);
    expect(isModulatable({ ...linear, modulatable: false })).toBe(false);
    expect(isModulatable(choice)).toBe(false);
    expect(defaultParamValues([linear, choice])).toEqual({ l: 0, e: 'a' });
  });

  it('maps a symmetric cubic curve with fine control near the centre', () => {
    const cubic: NumberParamSpec = {
      kind: 'number',
      id: 'c',
      label: 'C',
      min: -8,
      max: 8,
      default: 0,
      curve: 'cubic',
    };
    expect(fromNormalized(cubic, 0.5)).toBe(0);
    expect(fromNormalized(cubic, 1)).toBe(8);
    expect(fromNormalized(cubic, 0)).toBe(-8);
    expect(fromNormalized(cubic, 0.75)).toBeCloseTo(1, 6); // (0.5)^3 ? 8
    for (const v of [-8, -1, -0.01, 0, 0.5, 3]) {
      expect(fromNormalized(cubic, toNormalized(cubic, v))).toBeCloseTo(v, 6);
    }
  });

  it('derives a modulation depth spec spanning ? the target range in its unit', () => {
    expect(modulationAmountSpec(exp)).toMatchObject({
      min: -19980,
      max: 19980,
      default: 1,
      unit: 'Hz',
      curve: 'cubic',
    });
    const small: NumberParamSpec = {
      kind: 'number',
      id: 'f',
      label: 'Feedback',
      min: 0,
      max: 0.5,
      default: 0,
    };
    expect(modulationAmountSpec(small)).toMatchObject({
      min: -0.5,
      max: 0.5,
      default: 0.5,
      label: 'Feedback depth',
    });
  });
});
