/*
 * LFO AudioWorklet. Input 0: sync (a rising edge restarts the cycle).
 * Bundled separately by Vite (`?worker&url`); never import this file from
 * main-thread code.
 */
import { LFO_PROCESSOR } from './constants';
import { LfoCore } from './lfoCore';

// AudioWorkletGlobalScope members (not part of the DOM lib).
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;

class LfoProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rate', defaultValue: 2, minValue: 0, automationRate: 'a-rate' },
      { name: 'depth', defaultValue: 1, automationRate: 'a-rate' },
      /** Index into LFO_SHAPES. */
      { name: 'shape', defaultValue: 0, minValue: 0, maxValue: 4, automationRate: 'k-rate' },
      /** 1: −depth…+depth; 0: 0…depth. */
      { name: 'bipolar', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  private readonly core = new LfoCore(sampleRate);
  private alive = true;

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
    const sync = inputs[0]?.[0];
    const rate = parameters['rate']!;
    const depth = parameters['depth']!;
    const shape = Math.round(parameters['shape']![0]!);
    const bipolar = parameters['bipolar']![0]! >= 0.5;
    const at = (values: Float32Array, i: number) => (values.length > 1 ? values[i]! : values[0]!);
    for (let i = 0; i < out.length; i++) {
      const value = this.core.step(at(rate, i), sync ? sync[i]! : 0, shape);
      out[i] = (bipolar ? value : (value + 1) / 2) * at(depth, i);
    }
    return this.alive;
  }
}

registerProcessor(LFO_PROCESSOR, LfoProcessor);
