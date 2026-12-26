import type { NumberParamSpec, ParamSpec, ParamValue } from './types';

export function isModulatable(spec: ParamSpec): spec is NumberParamSpec {
  return spec.kind === 'number' && spec.modulatable !== false;
}

export function defaultParamValues(specs: readonly ParamSpec[]): Record<string, ParamValue> {
  return Object.fromEntries(specs.map((spec) => [spec.id, spec.default]));
}

/** Clamps to range and snaps to `step` (relative to `min`). */
export function clampNumber(spec: NumberParamSpec, value: number): number {
  if (!Number.isFinite(value)) return spec.default;
  let v = Math.min(spec.max, Math.max(spec.min, value));
  if (spec.step) {
    v = spec.min + Math.round((v - spec.min) / spec.step) * spec.step;
    v = Math.min(spec.max, Number(v.toFixed(10)));
  }
  return v;
}

/** Returns `value` if valid for the spec (clamped for numbers), otherwise the default. */
export function coerceParamValue(spec: ParamSpec, value: unknown): ParamValue {
  switch (spec.kind) {
    case 'number':
      return typeof value === 'number' ? clampNumber(spec, value) : spec.default;
    case 'enum':
      return spec.options.some((o) => o.value === value) ? (value as string) : spec.default;
    case 'boolean':
      return typeof value === 'boolean' ? value : spec.default;
  }
}

/** Maps a value to 0..1 for knob display, honouring the spec's curve. */
export function toNormalized(spec: NumberParamSpec, value: number): number {
  const v = Math.min(spec.max, Math.max(spec.min, value));
  if (spec.curve === 'exponential') {
    return Math.log(v / spec.min) / Math.log(spec.max / spec.min);
  }
  if (spec.curve === 'cubic') {
    const half = (spec.max - spec.min) / 2;
    const s = half === 0 ? 0 : Math.cbrt((v - (spec.min + half)) / half);
    return (s + 1) / 2;
  }
  return spec.max === spec.min ? 0 : (v - spec.min) / (spec.max - spec.min);
}

export function fromNormalized(spec: NumberParamSpec, t: number): number {
  const n = Math.min(1, Math.max(0, t));
  let raw: number;
  if (spec.curve === 'exponential') raw = spec.min * Math.pow(spec.max / spec.min, n);
  else if (spec.curve === 'cubic') {
    const half = (spec.max - spec.min) / 2;
    raw = spec.min + half + half * Math.pow(2 * n - 1, 3);
  } else raw = spec.min + n * (spec.max - spec.min);
  return clampNumber(spec, raw);
}

/**
 * Knob spec for the modulation depth of an edge into `target`: a raw gain
 * spanning ± the parameter's full range (in its unit), with a cubic curve so
 * small depths stay easy to dial in. Negative depths invert the modulation.
 */
export function modulationAmountSpec(target: NumberParamSpec): NumberParamSpec {
  const span = target.max - target.min;
  const spec: NumberParamSpec = {
    kind: 'number',
    id: `${target.id}:amount`,
    label: `${target.label} depth`,
    min: -span,
    max: span,
    default: Math.min(1, span),
    curve: 'cubic',
  };
  if (target.unit) spec.unit = target.unit;
  return spec;
}

function autoDecimals(value: number): number {
  const abs = Math.abs(value);
  if (abs >= 100) return 0;
  if (abs >= 10) return 1;
  return 2;
}

export function formatParamValue(spec: ParamSpec, value: ParamValue): string {
  if (spec.kind === 'enum') return spec.options.find((o) => o.value === value)?.label ?? '';
  if (spec.kind === 'boolean') return value ? 'On' : 'Off';

  let v = Number(value);
  let unit = spec.unit ?? '';
  if (unit === 'Hz' && Math.abs(v) >= 1000) {
    v /= 1000;
    unit = 'kHz';
  } else if (unit === 's' && Math.abs(v) < 1) {
    v *= 1000;
    unit = 'ms';
  }
  // Whole-number steps (voices, semitones, octaves) read as integers.
  const integral = spec.step !== undefined && Number.isInteger(spec.step) && v === Number(value);
  const decimals = spec.precision ?? (integral ? 0 : autoDecimals(v));
  const text = v.toFixed(decimals);
  return unit ? `${text} ${unit}` : text;
}

const NUMBER_INPUT = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-z%]*)$/i;

/**
 * Parses typed input for a number param: plain numbers are in the param's
 * unit; also accepts what `formatParamValue` shows (`2.00 kHz`, `300 ms`), a
 * `k` suffix (`2k` = 2000), and `%` for unitless 0–1 params. Clamped to the
 * range; null when it isn't a number or the unit doesn't fit.
 */
export function parseParamInput(spec: NumberParamSpec, text: string): number | null {
  const match = NUMBER_INPUT.exec(text.trim());
  if (!match) return null;
  const value = Number(match[1]);
  const suffix = match[2]!.toLowerCase();
  const unit = (spec.unit ?? '').toLowerCase();
  const scale = (() => {
    if (suffix === '' || suffix === unit) return 1;
    if (suffix === 'k' || (unit === 'hz' && suffix === 'khz')) return 1000;
    if (unit === 's' && suffix === 'ms') return 0.001;
    if (suffix === '%' && unit === '' && spec.min >= -1 && spec.max <= 1) return 0.01;
    return null;
  })();
  if (scale === null || !Number.isFinite(value)) return null;
  return clampNumber(spec, value * scale);
}
