/*
 * ADSR envelope AudioWorklet. Input 0 carries three channels: gate,
 * retrigger and velocity. Bundled separately by Vite (`?worker&url`); never
 * import this file from main-thread code.
 */
import { ENVELOPE_PROCESSOR } from './constants';
import { EnvelopeCore, GATE_THRESHOLD } from './envelopeCore';

// AudioWorkletGlobalScope members (not part of the DOM lib).
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;

function anyAbove(samples: Float32Array | undefined, threshold: number): boolean {
  if (!samples) return false;
  for (let i = 0; i < samples.length; i++) if (samples[i]! > threshold) return true;
  return false;
}

class AdsrProcessor extends AudioWorkletProcessor {
  // All settings are k-rate AudioParams rather than port messages, so changes
  // land at a deterministic render time (port messages can arrive late).
  static get parameterDescriptors() {
    const param = (name: string, defaultValue: number, maxValue = 1) => ({
      name,
      defaultValue,
      minValue: 0,
      maxValue,
      automationRate: 'k-rate',
    });
    return [
      param('attack', 0.01, 60),
      param('decay', 0.2, 60),
      param('sustain', 0.7),
      param('release', 0.5, 60),
      param('velocitySens', 0.5),
      /** 0 = exponential, 1 = linear. */
      param('linear', 0),
      /** 1 when the Velocity input is wired; otherwise velocity counts as full. */
      param('velocityConnected', 0),
    ];
  }

  private readonly core = new EnvelopeCore(sampleRate);
  private alive = true;
  private wasIdle = true;

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<{ type: string }>) => {
      if (event.data.type === 'dispose') this.alive = false;
    };
  }

  process(
    inputs: Float32Array[][],
    outputs: Float32Array[][],
    parameters: Record<string, Float32Array>,
  ): boolean {
    const [gate, retrigger, velocity] = inputs[0] ?? [];
    const out = outputs[0]?.[0];
    if (!out) return this.alive;
    if (this.core.isIdle && !anyAbove(gate, GATE_THRESHOLD)) {
      // Idle with the gate low all block (free voices): nothing can change.
      out.fill(this.core.output);
      return this.alive;
    }
    const value = (name: string) => parameters[name]![0]!;
    this.core.curve = value('linear') >= 0.5 ? 'linear' : 'exponential';
    this.core.velocitySens = value('velocitySens');
    const velocityConnected = value('velocityConnected') >= 0.5;
    this.core.prepare({
      attack: value('attack'),
      decay: value('decay'),
      sustain: value('sustain'),
      release: value('release'),
    });
    for (let i = 0; i < out.length; i++) {
      out[i] = this.core.step(
        gate?.[i] ?? 0,
        retrigger?.[i] ?? 0,
        velocityConnected ? (velocity?.[i] ?? 0) : 1,
      );
    }
    if (this.core.isIdle !== this.wasIdle) {
      this.wasIdle = this.core.isIdle;
      this.port.postMessage({ type: 'idle', idle: this.wasIdle });
    }
    return this.alive;
  }
}

registerProcessor(ENVELOPE_PROCESSOR, AdsrProcessor);
