import { disconnectAll, numberParam, smoothParam, stringParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';
import type { ParamValue } from '@/model/types';
import { FILTER_PROCESSOR } from './constants';
import { FILTER_MODES } from './svf';

const modeIndex = (value: ParamValue | undefined) =>
  Math.max(0, FILTER_MODES.indexOf(stringParam(value, 'lowpass') as never));

/** Filter: the `fm-filter` state-variable worklet; Cutoff (Hz) and Q are modulatable. */
export const createFilterAudio: AudioFactory = ({ ctx }, params) => {
  const worklet = new AudioWorkletNode(ctx, FILTER_PROCESSOR, {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    channelCount: 1,
    channelCountMode: 'explicit',
    parameterData: {
      cutoff: numberParam(params['cutoff'], 2000),
      q: numberParam(params['q'], 0.707),
      mode: modeIndex(params['mode']),
    },
  });
  const param = (id: string) => worklet.parameters.get(id)!;

  return {
    inputs: { in: worklet, cutoff: param('cutoff'), q: param('q') },
    outputs: { out: worklet },
    setParam: (id, value) => {
      switch (id) {
        case 'mode':
          param('mode').setValueAtTime(modeIndex(value), ctx.currentTime);
          break;
        case 'cutoff':
          smoothParam(param('cutoff'), numberParam(value, 2000), ctx);
          break;
        case 'q':
          smoothParam(param('q'), numberParam(value, 0.707), ctx);
          break;
      }
    },
    dispose: () => {
      worklet.port.postMessage({ type: 'dispose' });
      disconnectAll(worklet);
    },
  };
};
