import { disconnectAll, numberParam, smoothParam, stringParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';
import type { ParamValue } from '@/model/types';
import { ENVELOPE_PROCESSOR } from './constants';

const CHANNELS = ['gate', 'retrigger', 'velocity'] as const;
/** Worklet params that are also modulatable input sockets. */
const MODULATABLE = ['attack', 'decay', 'sustain', 'release'] as const;
const DEFAULTS: Record<(typeof MODULATABLE)[number], number> = {
  attack: 0.01,
  decay: 0.2,
  sustain: 0.7,
  release: 0.5,
};

const isLinear = (value: ParamValue | undefined) =>
  stringParam(value, 'exponential') === 'linear' ? 1 : 0;

/**
 * ADSR envelope backed by an AudioWorklet. Gate, retrigger and velocity each
 * feed one channel of a merger into the worklet; the time/level params are
 * worklet AudioParams, so their sockets accept modulation.
 */
export const createEnvelopeAudio: AudioFactory = ({ ctx }, params) => {
  const merger = new ChannelMergerNode(ctx, { numberOfInputs: CHANNELS.length });
  const taps = CHANNELS.map((_, i) => {
    const tap = new GainNode(ctx, { channelCount: 1, channelCountMode: 'explicit' });
    tap.connect(merger, 0, i);
    return tap;
  });
  const worklet = new AudioWorkletNode(ctx, ENVELOPE_PROCESSOR, {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    channelCount: CHANNELS.length,
    channelCountMode: 'explicit',
    channelInterpretation: 'discrete',
    parameterData: {
      ...Object.fromEntries(MODULATABLE.map((id) => [id, numberParam(params[id], DEFAULTS[id])])),
      velocitySens: numberParam(params['velocitySens'], 0.5),
      linear: isLinear(params['curve']),
      velocityConnected: 0,
    },
  });
  merger.connect(worklet);

  let idle = true;
  worklet.port.onmessage = (event: MessageEvent<{ type: string; idle?: boolean }>) => {
    if (event.data.type === 'idle') idle = event.data.idle ?? idle;
  };

  const param = (id: string) => worklet.parameters.get(id)!;
  const setNow = (id: string, value: number) => param(id).setValueAtTime(value, ctx.currentTime);

  return {
    inputs: {
      gate: taps[0]!,
      retrigger: taps[1]!,
      velocity: taps[2]!,
      ...Object.fromEntries(MODULATABLE.map((id) => [id, param(id)])),
    },
    outputs: { out: worklet },
    setParam: (id, value) => {
      if (id in DEFAULTS) smoothParam(param(id), numberParam(value, 0), ctx);
      else if (id === 'curve') setNow('linear', isLinear(value));
      else if (id === 'velocitySens') setNow('velocitySens', numberParam(value, 0.5));
    },
    onInputsChanged: (connected) => setNow('velocityConnected', connected.has('velocity') ? 1 : 0),
    isIdle: () => idle,
    dispose: () => {
      worklet.port.postMessage({ type: 'dispose' });
      worklet.port.onmessage = null;
      disconnectAll(merger, worklet, ...taps);
    },
  };
};
