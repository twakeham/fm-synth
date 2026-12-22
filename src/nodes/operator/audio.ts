import { disconnectAll, numberParam, smoothParam, stringParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';
import { OPERATOR_PROCESSOR } from './constants';
import { WAVEFORMS } from './operatorCore';

/** Reference pitch used in ratio mode when nothing is connected to the pitch input. */
export const DEFAULT_PITCH_HZ = 440;

const waveformIndex = (value: string) => Math.max(0, WAVEFORMS.indexOf(value as never));

/**
 * Operator: the `fm-operator` worklet → level gain.
 * Ratio mode: frequency = pitch × ratio (pitch defaults to 440 Hz when
 * unconnected). Fixed mode: frequency = `frequency` Hz. The FM input is phase
 * modulation in radians (the wire's index scales the modulator), the
 * Frequency socket adds Hz, Detune cents, Feedback self-modulation.
 */
export const createOperatorAudio: AudioFactory = ({ ctx }, params) => {
  const values = {
    mode: stringParam(params['mode'], 'ratio'),
    frequency: numberParam(params['frequency'], 440),
  };
  const fixed = () => values.mode === 'fixed';

  const worklet = new AudioWorkletNode(ctx, OPERATOR_PROCESSOR, {
    numberOfInputs: 2,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    channelCount: 1,
    channelCountMode: 'explicit',
    parameterData: {
      ratio: numberParam(params['ratio'], 1),
      frequency: fixed() ? values.frequency : 0,
      detune: numberParam(params['detune'], 0),
      feedback: numberParam(params['feedback'], 0),
      fixed: fixed() ? 1 : 0,
      waveform: waveformIndex(stringParam(params['waveform'], 'sine')),
    },
  });
  // Taps so edges can connect to the worklet's two inputs.
  const pitchIn = new GainNode(ctx, { channelCount: 1, channelCountMode: 'explicit' });
  const fmIn = new GainNode(ctx, { channelCount: 1, channelCountMode: 'explicit' });
  pitchIn.connect(worklet, 0, 0);
  fmIn.connect(worklet, 0, 1);
  const level = new GainNode(ctx, { gain: numberParam(params['level'], 1) });
  worklet.connect(level);
  // The reference pitch only plays while nothing is connected to Pitch.
  const defaultPitch = new ConstantSourceNode(ctx, { offset: DEFAULT_PITCH_HZ });
  defaultPitch.start();
  defaultPitch.connect(pitchIn);
  let defaultPitchConnected = true;

  const param = (id: string) => worklet.parameters.get(id)!;
  const setNow = (id: string, value: number) => param(id).setValueAtTime(value, ctx.currentTime);
  const applyMode = () => {
    setNow('fixed', fixed() ? 1 : 0);
    smoothParam(param('frequency'), fixed() ? values.frequency : 0, ctx);
  };

  return {
    inputs: {
      pitch: pitchIn,
      fm: fmIn,
      ratio: param('ratio'),
      frequency: param('frequency'),
      detune: param('detune'),
      level: level.gain,
      feedback: param('feedback'),
    },
    outputs: { out: level },
    setParam: (id, value) => {
      switch (id) {
        case 'waveform':
          setNow('waveform', waveformIndex(stringParam(value, 'sine')));
          break;
        case 'mode':
          values.mode = stringParam(value, 'ratio');
          applyMode();
          break;
        case 'frequency':
          values.frequency = numberParam(value, 440);
          if (fixed()) smoothParam(param('frequency'), values.frequency, ctx);
          break;
        case 'ratio':
        case 'detune':
        case 'feedback':
          smoothParam(param(id), numberParam(value, id === 'ratio' ? 1 : 0), ctx);
          break;
        case 'level':
          smoothParam(level.gain, numberParam(value, 1), ctx);
          break;
      }
    },
    onInputsChanged: (connected) => {
      const wantDefault = !connected.has('pitch');
      if (wantDefault === defaultPitchConnected) return;
      if (wantDefault) defaultPitch.connect(pitchIn);
      else defaultPitch.disconnect();
      defaultPitchConnected = wantDefault;
    },
    dispose: () => {
      worklet.port.postMessage({ type: 'dispose' });
      defaultPitch.stop();
      disconnectAll(defaultPitch, pitchIn, fmIn, worklet, level);
    },
  };
};
