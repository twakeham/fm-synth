/*
 * Filter AudioWorklet: a state-variable filter. Input 0: audio.
 * Bundled separately by Vite (`?worker&url`); never import this file from
 * main-thread code.
 */
import { FILTER_PROCESSOR } from './constants';
import { Svf } from './svf';

// AudioWorkletGlobalScope members (not part of the DOM lib).
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;

class FilterProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'cutoff', defaultValue: 2000, automationRate: 'a-rate' },
      { name: 'q', defaultValue: 0.707, automationRate: 'a-rate' },
      /** Index into FILTER_MODES. */
      { name: 'mode', defaultValue: 0, minValue: 0, maxValue: 3, automationRate: 'k-rate' },
    ];
  }

  private readonly svf = new Svf(sampleRate);
  private alive = true;
  private silent = true;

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
    const out = outputs[0]?.[0];
    if (!out) return this.alive;
    const input = inputs[0]?.[0];
    if (!input) {
      // Nothing connected: let the state ring out once, then stay silent cheaply.
      if (this.silent) return this.alive;
    }
    const cutoff = parameters['cutoff']!;
    const q = parameters['q']!;
    const mode = Math.round(parameters['mode']![0]!);
    const at = (values: Float32Array, i: number) => (values.length > 1 ? values[i]! : values[0]!);
    let energy = 0;
    for (let i = 0; i < out.length; i++) {
      const y = this.svf.process(input ? input[i]! : 0, at(cutoff, i), at(q, i), mode);
      out[i] = y;
      energy += Math.abs(y);
    }
    this.silent = !input && energy < 1e-6;
    if (this.silent) this.svf.reset();
    return this.alive;
  }
}

registerProcessor(FILTER_PROCESSOR, FilterProcessor);
