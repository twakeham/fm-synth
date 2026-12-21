import { disconnectAll, numberParam, smoothParam, stringParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';

/** Reference pitch used in ratio mode when nothing is connected to the pitch input. */
export const DEFAULT_PITCH_HZ = 440;

const WAVEFORMS = new Set<OscillatorType>(['sine', 'triangle', 'sawtooth', 'square']);
const toWaveform = (v: string): OscillatorType =>
  WAVEFORMS.has(v as OscillatorType) ? (v as OscillatorType) : 'sine';

/**
 * Operator: oscillator → level gain.
 * Ratio mode: frequency = pitch × ratio, where pitch is the summed pitch input
 * (or DEFAULT_PITCH_HZ when unconnected). Fixed mode: frequency = `frequency` Hz.
 * FM and the `frequency` modulation input add Hz to the oscillator frequency.
 */
export const createOperatorAudio: AudioFactory = ({ ctx }, params) => {
  const values = {
    mode: stringParam(params['mode'], 'ratio'),
    ratio: numberParam(params['ratio'], 1),
    frequency: numberParam(params['frequency'], 440),
  };

  const osc = new OscillatorNode(ctx, {
    type: toWaveform(stringParam(params['waveform'], 'sine')),
    frequency: 0,
    detune: numberParam(params['detune'], 0),
  });
  const pitchIn = new GainNode(ctx, { gain: 1 });
  const defaultPitch = new ConstantSourceNode(ctx, { offset: DEFAULT_PITCH_HZ });
  const ratio = new GainNode(ctx, { gain: 0 });
  const level = new GainNode(ctx, { gain: numberParam(params['level'], 1) });

  pitchIn.connect(ratio).connect(osc.frequency);
  osc.connect(level);
  let defaultPitchConnected = true;
  defaultPitch.connect(pitchIn);

  const applyMode = (immediate: boolean) => {
    const fixed = values.mode === 'fixed';
    const ratioGain = fixed ? 0 : values.ratio;
    const baseFrequency = fixed ? values.frequency : 0;
    if (immediate) {
      ratio.gain.value = ratioGain;
      osc.frequency.value = baseFrequency;
    } else {
      smoothParam(ratio.gain, ratioGain, ctx);
      smoothParam(osc.frequency, baseFrequency, ctx);
    }
  };
  applyMode(true);

  defaultPitch.start();
  osc.start();

  return {
    inputs: {
      pitch: pitchIn,
      fm: osc.frequency,
      ratio: ratio.gain,
      frequency: osc.frequency,
      detune: osc.detune,
      level: level.gain,
    },
    outputs: { out: level },
    setParam: (id, value) => {
      switch (id) {
        case 'waveform':
          osc.type = toWaveform(stringParam(value, 'sine'));
          break;
        case 'mode':
          values.mode = stringParam(value, 'ratio');
          applyMode(false);
          break;
        case 'ratio':
          values.ratio = numberParam(value, 1);
          applyMode(false);
          break;
        case 'frequency':
          values.frequency = numberParam(value, 440);
          applyMode(false);
          break;
        case 'detune':
          smoothParam(osc.detune, numberParam(value, 0), ctx);
          break;
        case 'level':
          smoothParam(level.gain, numberParam(value, 1), ctx);
          break;
      }
    },
    onInputsChanged: (connected) => {
      // The default reference pitch only plays while no pitch source is connected.
      const wantDefault = !connected.has('pitch');
      if (wantDefault === defaultPitchConnected) return;
      if (wantDefault) defaultPitch.connect(pitchIn);
      else defaultPitch.disconnect();
      defaultPitchConnected = wantDefault;
    },
    dispose: () => {
      osc.stop();
      defaultPitch.stop();
      disconnectAll(osc, defaultPitch, pitchIn, ratio, level);
    },
  };
};
