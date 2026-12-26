import { describe, expect, it } from 'vitest';
import {
  clampNumber,
  coerceParamValue,
  defaultParamValues,
  formatParamValue,
  fromNormalized,
  isModulatable,
  modulationAmountSpec,
  parseParamInput,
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

describe('parseParamInput', () => {
  const seconds: NumberParamSpec = { ...linear, min: 0.001, max: 10, unit: 's' };

  it('reads plain numbers in the param unit, clamped to the range', () => {
    expect(parseParamInput(exp, '880')).toBe(880);
    expect(parseParamInput(exp, ' 1e3 ')).toBe(1000);
    expect(parseParamInput(exp, '5')).toBe(20);
    expect(parseParamInput(linear, '-.5')).toBe(-0.5);
    expect(parseParamInput(stepped, '0.3')).toBe(0.25);
  });

  it('accepts displayed units, k and % suffixes', () => {
    expect(parseParamInput(exp, '2k')).toBe(2000);
    expect(parseParamInput(exp, '1.5 kHz')).toBe(1500);
    expect(parseParamInput(exp, '440hz')).toBe(440);
    expect(parseParamInput(exp, formatParamValue(exp, 2500))).toBe(2500);
    expect(parseParamInput(seconds, '300 ms')).toBeCloseTo(0.3, 9);
    expect(parseParamInput(seconds, '2 s')).toBe(2);
    expect(parseParamInput(stepped, '50%')).toBe(0.5);
  });

  it('rejects text and units that do not fit', () => {
    expect(parseParamInput(exp, '')).toBeNull();
    expect(parseParamInput(exp, 'loud')).toBeNull();
    expect(parseParamInput(exp, '3 ms')).toBeNull();
    expect(parseParamInput(exp, '50%')).toBeNull();
    expect(parseParamInput(seconds, '1 Hz')).toBeNull();
  });
});
