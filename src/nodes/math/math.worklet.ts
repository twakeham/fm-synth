/*
 * Math AudioWorklet: out = op(A, B) × scale + offset. Inputs 0/1: A and B
 * (unconnected = 0). Bundled separately by Vite (`?worker&url`); never
 * import this file from main-thread code.
 */
import { MATH_PROCESSOR } from './constants';
import { applyMath } from './mathOps';

// AudioWorkletGlobalScope members (not part of the DOM lib).
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;

class MathProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'scale', defaultValue: 1, automationRate: 'a-rate' },
      { name: 'offset', defaultValue: 0, automationRate: 'a-rate' },
      /** Index into MATH_OPS. */
      { name: 'op', defaultValue: 0, minValue: 0, maxValue: 5, automationRate: 'k-rate' },
    ];
  }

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
    const a = inputs[0]?.[0];
    const b = inputs[1]?.[0];
    const scale = parameters['scale']!;
    const offset = parameters['offset']!;
    const op = Math.round(parameters['op']![0]!);
    const at = (values: Float32Array, i: number) => (values.length > 1 ? values[i]! : values[0]!);
    for (let i = 0; i < out.length; i++) {
      out[i] = applyMath(op, a ? a[i]! : 0, b ? b[i]! : 0) * at(scale, i) + at(offset, i);
    }
    return this.alive;
  }
}

registerProcessor(MATH_PROCESSOR, MathProcessor);
