/*
 * FM operator AudioWorklet. Input 0: pitch in Hz (the main thread supplies
 * 440 Hz while nothing is connected). Input 1: phase modulation in radians
 * (FM wires carry the modulator × index). Bundled separately by Vite
 * (`?worker&url`); never import this file from main-thread code.
 */
import { OPERATOR_PROCESSOR } from './constants';
import { OperatorCore } from './operatorCore';

// AudioWorkletGlobalScope members (not part of the DOM lib).
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;

class FmOperatorProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'ratio', defaultValue: 1, automationRate: 'a-rate' },
      /** Fixed mode: the frequency. Ratio mode: 0, plus any Hz modulation. */
      { name: 'frequency', defaultValue: 0, automationRate: 'a-rate' },
      { name: 'detune', defaultValue: 0, automationRate: 'a-rate' },
      { name: 'feedback', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'a-rate' },
      /** 1 in fixed mode: the pitch input is ignored. */
      { name: 'fixed', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      /** Index into WAVEFORMS. */
      { name: 'waveform', defaultValue: 0, minValue: 0, maxValue: 3, automationRate: 'k-rate' },
    ];
  }

  private readonly core = new OperatorCore(sampleRate);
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
    const pitch = inputs[0]?.[0];
    const pm = inputs[1]?.[0];
    const ratio = parameters['ratio']!;
    const frequency = parameters['frequency']!;
    const detune = parameters['detune']!;
    const feedback = parameters['feedback']!;
    const fixed = parameters['fixed']![0]! >= 0.5;
    const waveform = Math.round(parameters['waveform']![0]!);
    const at = (values: Float32Array, i: number) => (values.length > 1 ? values[i]! : values[0]!);
    // Detune is usually constant over a block: avoid a pow() per sample.
    const constantDetune = detune.length === 1 ? 2 ** (detune[0]! / 1200) : 0;

    for (let i = 0; i < out.length; i++) {
      const base = fixed ? 0 : (pitch ? pitch[i]! : 0) * at(ratio, i);
      const cents = constantDetune || 2 ** (at(detune, i) / 1200);
      const hz = (base + at(frequency, i)) * cents;
      out[i] = this.core.step(hz, pm ? pm[i]! : 0, at(feedback, i), waveform);
    }
    return this.alive;
  }
}

registerProcessor(OPERATOR_PROCESSOR, FmOperatorProcessor);
