/*
 * Sample-accurate ADSR state machine, shared by the envelope AudioWorklet and
 * unit tests. No Web Audio or DOM dependencies.
 *
 * Times are in seconds. With the exponential curve, decay and release times
 * are the time to fall within -60 dB of their target, and the attack is an
 * analogue-style concave rise towards an overshoot target that reaches 1.0 in
 * exactly the attack time. Restarts (new note or retrigger) continue from the
 * current output level, so there are no clicks.
 */

export type EnvelopeCurve = 'exponential' | 'linear';
export type EnvelopeStage = 'idle' | 'attack' | 'decay' | 'sustain' | 'release';

export interface EnvelopeParams {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

const MIN_TIME = 0.0005;
export const GATE_THRESHOLD = 0.5;
/** Output below this (−80 dB) at the end of a release counts as silent. */
export const IDLE_LEVEL = 1e-4;
const ATTACK_TARGET = 1.2;
const LN_ATTACK = Math.log(ATTACK_TARGET / (ATTACK_TARGET - 1));
const LN_60DB = Math.log(1000);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export class EnvelopeCore {
  curve: EnvelopeCurve = 'exponential';
  /** 0: velocity ignored; 1: output fully proportional to velocity. */
  velocitySens = 0.5;

  private stageValue: EnvelopeStage = 'idle';
  private level = 0;
  private gain = 1;
  private gateHigh = false;
  private retriggerHigh = false;
  private sustainLevel = 0.7;
  private releaseStart = 0;
  private attackCoef = 0;
  private decayCoef = 0;
  private releaseCoef = 0;
  private attackStep = 0;
  private decaySamples = 1;
  private decayFrom = 1;
  private releaseSamples = 1;
  private readonly sampleRate: number;

  constructor(sampleRate: number) {
    this.sampleRate = sampleRate;
    this.prepare({ attack: 0.01, decay: 0.2, sustain: 0.7, release: 0.5 });
  }

  get stage(): EnvelopeStage {
    return this.stageValue;
  }

  get output(): number {
    return this.level * this.gain;
  }

  get isIdle(): boolean {
    return this.stageValue === 'idle';
  }

  /** Recomputes per-sample coefficients; call once per processing block. */
  prepare(params: EnvelopeParams): void {
    const samples = (t: number) => Math.max(MIN_TIME, t) * this.sampleRate;
    const attack = samples(params.attack);
    this.decaySamples = samples(params.decay);
    this.sustainLevel = clamp01(params.sustain);
    this.releaseSamples = samples(params.release);
    this.attackCoef = Math.exp(-LN_ATTACK / attack);
    this.decayCoef = Math.exp(-LN_60DB / this.decaySamples);
    this.releaseCoef = Math.exp(-LN_60DB / this.releaseSamples);
    this.attackStep = 1 / attack;
  }

  /** Advances one sample and returns the envelope output. */
  step(gate: number, retrigger = 0, velocity = 1): number {
    const gateHigh = gate > GATE_THRESHOLD;
    const retriggerHigh = retrigger > GATE_THRESHOLD;
    if (gateHigh && (!this.gateHigh || (retriggerHigh && !this.retriggerHigh))) {
      this.start(velocity);
    } else if (!gateHigh && this.gateHigh && this.stageValue !== 'idle') {
      this.stageValue = 'release';
      this.releaseStart = this.level;
    }
    this.gateHigh = gateHigh;
    this.retriggerHigh = retriggerHigh;
    this.advance();
    return this.level * this.gain;
  }

  private start(velocity: number): void {
    const gain = 1 - this.velocitySens * (1 - clamp01(velocity));
    // Continue from the current output under the new velocity gain. A softer
    // note over a louder tail leaves level > 1, which skips straight to a
    // smooth decay instead of jumping down.
    if (gain > 0) this.level = (this.level * this.gain) / gain;
    this.gain = gain;
    this.stageValue = 'attack';
  }

  private advance(): void {
    const exp = this.curve === 'exponential';
    switch (this.stageValue) {
      case 'attack':
        if (this.level < 1) {
          this.level = exp
            ? ATTACK_TARGET - (ATTACK_TARGET - this.level) * this.attackCoef
            : this.level + this.attackStep;
          if (this.level >= 1 - 1e-9) this.level = 1;
        }
        if (this.level >= 1) {
          this.stageValue = 'decay';
          this.decayFrom = this.level;
        }
        break;
      case 'decay':
        if (exp) {
          this.level = this.sustainLevel + (this.level - this.sustainLevel) * this.decayCoef;
          if (Math.abs(this.level - this.sustainLevel) < IDLE_LEVEL) this.stageValue = 'sustain';
        } else {
          this.level -= (this.decayFrom - this.sustainLevel) / this.decaySamples;
          if (this.level <= this.sustainLevel) this.stageValue = 'sustain';
        }
        if (this.stageValue === 'sustain') this.level = this.sustainLevel;
        break;
      case 'sustain':
        this.level = this.sustainLevel;
        break;
      case 'release':
        this.level = exp
          ? this.level * this.releaseCoef
          : this.level - this.releaseStart / this.releaseSamples;
        if (this.level * this.gain <= IDLE_LEVEL) {
          this.level = 0;
          this.stageValue = 'idle';
        }
        break;
      case 'idle':
        break;
    }
  }
}
