/*
 * Phase-modulation operator core, shared by the `fm-operator` AudioWorklet
 * and unit tests. No Web Audio or DOM dependencies.
 *
 * Like the DX7, "FM" here is phase modulation: the modulation input (in
 * radians) is added to the oscillator's phase, so a modulator's output × the
 * FM wire's index gives a modulation index that is the same at every pitch.
 */

export const WAVEFORMS = ['sine', 'triangle', 'sawtooth', 'square'] as const;
export type Waveform = (typeof WAVEFORMS)[number];

const TWO_PI = 2 * Math.PI;
const INV_TWO_PI = 1 / TWO_PI;
/**
 * Feedback 1 → this many radians of self-modulation: a bright, saw-like tone.
 * Above ~2.2 rad the loop breaks into period-2 chaos (harsh Nyquist noise).
 */
export const MAX_FEEDBACK_RADIANS = 2;

/**
 * PolyBLEP residual: subtracting it at a waveform's jumps removes most of the
 * aliasing a naive saw or square would have. `t` is the phase (0–1) since the
 * jump, `dt` the phase increment per sample.
 */
export function polyBlep(t: number, dt: number): number {
  if (dt <= 0) return 0;
  if (t < dt) {
    const x = t / dt;
    return x + x - x * x - 1;
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt;
    return x * x + x + x + 1;
  }
  return 0;
}

const wrap = (x: number) => x - Math.floor(x);

const SINE_SIZE = 8192;
/** One sine cycle plus a guard point, for linear interpolation (error < 1e-7). */
const SINE_TABLE = Float64Array.from({ length: SINE_SIZE + 1 }, (_, i) =>
  Math.sin((TWO_PI * i) / SINE_SIZE),
);

/** sin(2π·t) for any `t` (in cycles), by table lookup: several times faster than Math.sin. */
export function sine(t: number): number {
  const x = (t - Math.floor(t)) * SINE_SIZE;
  const i = x | 0;
  const a = SINE_TABLE[i]!;
  return a + (x - i) * (SINE_TABLE[i + 1]! - a);
}

/**
 * One sample of `waveform` at phase `t` (0–1, where 0 is the sine's upward
 * zero crossing), band-limited for a phase increment of `dt` per sample.
 */
export function waveSample(waveform: number, t: number, dt: number): number {
  switch (waveform) {
    case 1: {
      // Triangle (harmonics fall as 1/n², so naive aliasing is negligible).
      const x = wrap(t + 0.75);
      return 4 * Math.abs(x - 0.5) - 1;
    }
    case 2: {
      // Sawtooth rising through zero at t = 0, jumping at t = 0.5.
      const x = wrap(t + 0.5);
      return 2 * x - 1 - polyBlep(x, dt);
    }
    case 3:
      return (t < 0.5 ? 1 : -1) + polyBlep(t, dt) - polyBlep(wrap(t + 0.5), dt);
    default:
      return sine(t);
  }
}

export class OperatorCore {
  private phase = 0;
  private previousTotal = 0;
  private y1 = 0;
  private y2 = 0;
  private readonly invSampleRate: number;

  constructor(sampleRate: number) {
    this.invSampleRate = 1 / sampleRate;
  }

  /**
   * Advances one sample. `hz` is the oscillator frequency, `pm` the phase
   * modulation in radians, `feedback` 0–1.
   */
  step(hz: number, pm: number, feedback: number, waveform: number): number {
    const fb = feedback > 0 ? feedback * MAX_FEEDBACK_RADIANS * 0.5 * (this.y1 + this.y2) : 0;
    const total = this.phase + (pm + fb) * INV_TWO_PI;
    let y: number;
    if (waveform === 0) {
      y = sine(total);
    } else {
      // The actual phase step this sample (frequency plus any modulation),
      // wrapped to ±half a cycle, for band-limiting.
      const step = total - this.previousTotal;
      const dt = Math.min(0.5, Math.abs(step - Math.round(step)));
      y = waveSample(waveform, wrap(total), dt);
    }
    this.previousTotal = total;
    this.y2 = this.y1;
    this.y1 = y;
    let phase = this.phase + hz * this.invSampleRate;
    if (phase >= 1 || phase < 0) phase -= Math.floor(phase);
    this.phase = phase;
    return y;
  }
}
