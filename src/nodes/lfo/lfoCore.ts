/*
 * LFO core, shared by the `fm-lfo` AudioWorklet and unit tests. No Web Audio
 * or DOM dependencies.
 */
import { waveSample } from '../operator/operatorCore';

export const LFO_SHAPES = ['sine', 'triangle', 'sawtooth', 'square', 'sampleHold'] as const;
export type LfoShape = (typeof LFO_SHAPES)[number];
const SAMPLE_HOLD = LFO_SHAPES.indexOf('sampleHold');

export class LfoCore {
  private phase = 0;
  private held: number;
  private lastSync = 0;
  private readonly invSampleRate: number;
  private readonly random: () => number;

  /** `random` returns 0–1 (injectable so tests are deterministic). */
  constructor(sampleRate: number, random: () => number = Math.random) {
    this.invSampleRate = 1 / sampleRate;
    this.random = random;
    this.held = this.nextHeld();
  }

  /**
   * One sample (−1…1) of shape `shape` (an index into LFO_SHAPES) at `rate`
   * Hz. A rising edge on `sync` (crossing 0.5) restarts the cycle.
   */
  step(rate: number, sync: number, shape: number): number {
    if (sync >= 0.5 && this.lastSync < 0.5) {
      this.phase = 0;
      this.held = this.nextHeld();
    }
    this.lastSync = sync;
    const value = shape === SAMPLE_HOLD ? this.held : waveSample(shape, this.phase, 0);
    if (rate > 0) this.phase += rate * this.invSampleRate;
    if (this.phase >= 1) {
      this.phase -= Math.floor(this.phase);
      this.held = this.nextHeld();
    }
    return value;
  }

  private nextHeld(): number {
    return this.random() * 2 - 1;
  }
}
