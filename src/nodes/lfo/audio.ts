import { disconnectAll, numberParam, smoothParam, stringParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';
import type { ParamValue } from '@/model/types';
import { LFO_PROCESSOR } from './constants';
import { LFO_SHAPES } from './lfoCore';

const shapeIndex = (value: ParamValue | undefined) =>
  Math.max(0, LFO_SHAPES.indexOf(stringParam(value, 'sine') as never));
const bipolarValue = (value: ParamValue | undefined) => (value === false ? 0 : 1);

/** LFO: the `fm-lfo` worklet, with Sync (gate), Rate and Depth inputs. */
export const createLfoAudio: AudioFactory = ({ ctx }, params) => {
  const worklet = new AudioWorkletNode(ctx, LFO_PROCESSOR, {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    channelCount: 1,
    channelCountMode: 'explicit',
    parameterData: {
      rate: numberParam(params['rate'], 2),
      depth: numberParam(params['depth'], 1),
      shape: shapeIndex(params['shape']),
      bipolar: bipolarValue(params['bipolar']),
    },
  });
  const syncIn = new GainNode(ctx, { channelCount: 1, channelCountMode: 'explicit' });
  syncIn.connect(worklet);
  const param = (id: string) => worklet.parameters.get(id)!;

  return {
    inputs: { sync: syncIn, rate: param('rate'), depth: param('depth') },
    outputs: { out: worklet },
    setParam: (id, value) => {
      switch (id) {
        case 'shape':
          param('shape').setValueAtTime(shapeIndex(value), ctx.currentTime);
          break;
        case 'bipolar':
          param('bipolar').setValueAtTime(bipolarValue(value), ctx.currentTime);
          break;
        case 'rate':
          smoothParam(param('rate'), numberParam(value, 2), ctx);
          break;
        case 'depth':
          smoothParam(param('depth'), numberParam(value, 1), ctx);
          break;
      }
    },
    dispose: () => {
      worklet.port.postMessage({ type: 'dispose' });
      disconnectAll(syncIn, worklet);
    },
  };
};
