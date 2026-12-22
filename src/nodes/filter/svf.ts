/*
 * State-variable filter (Andrew Simper's trapezoidal "TPT" SVF), shared by
 * the `fm-filter` AudioWorklet and unit tests. Stable under audio-rate
 * cutoff and Q modulation, with the same Q meaning for every type.
 */

export const FILTER_MODES = ['lowpass', 'highpass', 'bandpass', 'notch'] as const;
export type FilterMode = (typeof FILTER_MODES)[number];

export const MIN_CUTOFF_HZ = 10;
export const MIN_Q = 0.1;
export const MAX_Q = 40;

export class Svf {
  private ic1 = 0;
  private ic2 = 0;
  private cutoff = -1;
  private q = -1;
  private k = 0;
  private a1 = 0;
  private a2 = 0;
  private a3 = 0;
  private readonly sampleRate: number;

  constructor(sampleRate: number) {
    this.sampleRate = sampleRate;
  }

  /** Filters one sample; `mode` is an index into FILTER_MODES. */
  process(x: number, cutoff: number, q: number, mode: number): number {
    if (cutoff !== this.cutoff || q !== this.q) this.update(cutoff, q);
    const v3 = x - this.ic2;
    const v1 = this.a1 * this.ic1 + this.a2 * v3;
    const v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    switch (mode) {
      case 1:
        return x - this.k * v1 - v2;
      case 2:
        // Scaled by k so the peak gain is 1 at any Q.
        return this.k * v1;
      case 3:
        return x - this.k * v1;
      default:
        return v2;
    }
  }

  reset(): void {
    this.ic1 = 0;
    this.ic2 = 0;
  }

  private update(cutoff: number, q: number): void {
    this.cutoff = cutoff;
    this.q = q;
    const fc = Math.min(Math.max(cutoff, MIN_CUTOFF_HZ), this.sampleRate * 0.49);
    const g = Math.tan((Math.PI * fc) / this.sampleRate);
    this.k = 1 / Math.min(Math.max(q, MIN_Q), MAX_Q);
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }
}
